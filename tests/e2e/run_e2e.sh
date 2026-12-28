#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

# 1. Strict Disk Hygiene: NEVER write to /tmp or create .pytest_cache / __pycache__ in workspace
SCRATCH_BASE="/home/antigravity/.gemini/jetski/scratch/teamwork_tmp"
E2E_RUN_TMP="${SCRATCH_BASE}/rx93_e2e_run_$$"
mkdir -p "${E2E_RUN_TMP}/tmp" "${E2E_RUN_TMP}/pytest_tmp"

PYTEST_PID=""

sweep_run_processes() {
  local env_file pid i still_alive
  local tag="TMPDIR=${E2E_RUN_TMP}/tmp"

  for env_file in /proc/[0-9]*/environ; do
    [[ -r "${env_file}" ]] || continue
    pid="${env_file#/proc/}"
    pid="${pid%/environ}"
    [[ "${pid}" == "$$" || "${pid}" == "${BASHPID:-$$}" ]] && continue
    if grep -Fqa "${tag}" "${env_file}" 2>/dev/null && [[ -d "/proc/${pid}" ]]; then
      kill -TERM "${pid}" 2>/dev/null || true
    fi
  done

  for i in 1 2 3 4 5 6 7 8 9 10; do
    still_alive=0
    for env_file in /proc/[0-9]*/environ; do
      [[ -r "${env_file}" ]] || continue
      pid="${env_file#/proc/}"
      pid="${pid%/environ}"
      [[ "${pid}" == "$$" || "${pid}" == "${BASHPID:-$$}" ]] && continue
      if grep -Fqa "${tag}" "${env_file}" 2>/dev/null && [[ -d "/proc/${pid}" ]]; then
        still_alive=1
        break
      fi
    done
    [[ "${still_alive}" -eq 0 ]] && break
    sleep 0.05
  done

  if [[ "${still_alive:-0}" -eq 1 ]]; then
    for env_file in /proc/[0-9]*/environ; do
      [[ -r "${env_file}" ]] || continue
      pid="${env_file#/proc/}"
      pid="${pid%/environ}"
      [[ "${pid}" == "$$" || "${pid}" == "${BASHPID:-$$}" ]] && continue
      if grep -Fqa "${tag}" "${env_file}" 2>/dev/null && [[ -d "/proc/${pid}" ]]; then
        kill -KILL "${pid}" 2>/dev/null || true
      fi
    done
  fi
}

cleanup() {
  trap - EXIT INT TERM
  if [[ -n "${PYTEST_PID}" ]] && kill -0 "${PYTEST_PID}" 2>/dev/null; then
    kill -TERM "${PYTEST_PID}" 2>/dev/null || true
    local w
    for w in 1 2 3 4 5 6 7 8 9 10 11 12 13 14 15 16 17 18 19 20; do
      kill -0 "${PYTEST_PID}" 2>/dev/null || break
      sleep 0.05
    done
    wait "${PYTEST_PID}" 2>/dev/null || true
  fi
  sweep_run_processes
  rm -rf "${E2E_RUN_TMP}" 2>/dev/null || true
}

on_int() {
  cleanup
  exit 130
}

on_term() {
  cleanup
  exit 143
}

trap cleanup EXIT
trap on_int INT
trap on_term TERM

export TMPDIR="${E2E_RUN_TMP}/tmp"
export TEMP="${E2E_RUN_TMP}/tmp"
export TMP="${E2E_RUN_TMP}/tmp"
export PYTHONDONTWRITEBYTECODE=1
export PLAYWRIGHT_BROWSERS_PATH="${PLAYWRIGHT_BROWSERS_PATH:-/opt/ms-playwright}"

# 2. Bridge pyenv Python 3.12 site-packages (playwright, Pillow) into pipx pytest
PYENV_SITE="/opt/pyenv/versions/3.12.16/lib/python3.12/site-packages"
if [[ -d "${PYENV_SITE}" ]]; then
  export PYTHONPATH="${SCRIPT_DIR}:${PYENV_SITE}${PYTHONPATH:+:${PYTHONPATH}}"
else
  export PYTHONPATH="${SCRIPT_DIR}${PYTHONPATH:+:${PYTHONPATH}}"
fi

PYTEST_BIN="/opt/pipx/bin/pytest"
if [[ ! -x "${PYTEST_BIN}" ]]; then
  PYTEST_BIN="$(command -v pytest)"
fi

validate_tier() {
  local val="$1"
  case "${val}" in
    1|2|3|4)
      return 0
      ;;
    *)
      echo "ERROR: Invalid --tier value '${val}'. Expected 1, 2, 3, or 4." >&2
      exit 2
      ;;
  esac
}

# 3. Parse --tier <1|2|3|4> (or --tier=<1|2|3|4>) and detect explicit positional targets
MARKER_ARGS=()
EXTRA_ARGS=()
HAS_POSITIONAL_TARGET=0

while [[ $# -gt 0 ]]; do
  case "$1" in
    --tier)
      shift
      if [[ $# -eq 0 ]]; then
        echo "ERROR: --tier requires an argument (1, 2, 3, or 4)." >&2
        exit 2
      fi
      validate_tier "$1"
      MARKER_ARGS=(-m "tier$1")
      shift
      ;;
    --tier=*)
      VAL="${1#*=}"
      validate_tier "${VAL}"
      MARKER_ARGS=(-m "tier${VAL}")
      shift
      ;;
    --)
      EXTRA_ARGS+=("$1")
      shift
      if [[ $# -gt 0 ]]; then
        HAS_POSITIONAL_TARGET=1
        while [[ $# -gt 0 ]]; do
          EXTRA_ARGS+=("$1")
          shift
        done
      fi
      ;;
    -k|-m|-o|-c|-p|-W|-r|--basetemp|--maxfail|--tb|--durations|--durations-min|--rootdir|--confcutdir|--capture|--log-level|--log-format|--log-date-format|--log-cli-level|--log-cli-format|--log-file|--log-file-level|--color|--import-mode|--junitxml|--junit-xml|--deselect|--ignore|--ignore-glob)
      EXTRA_ARGS+=("$1")
      shift
      if [[ $# -gt 0 ]]; then
        EXTRA_ARGS+=("$1")
        shift
      fi
      ;;
    -*)
      EXTRA_ARGS+=("$1")
      shift
      ;;
    *)
      HAS_POSITIONAL_TARGET=1
      EXTRA_ARGS+=("$1")
      shift
      ;;
  esac
done

TARGET_ARGS=()
if [[ "${HAS_POSITIONAL_TARGET}" -eq 0 ]]; then
  TARGET_ARGS=("${SCRIPT_DIR}")
fi

# 4. Run pytest in background + `wait` so Bash dispatches INT/TERM traps immediately
set +e
"${PYTEST_BIN}" \
  -c "${SCRIPT_DIR}/pytest.ini" \
  --basetemp="${E2E_RUN_TMP}/pytest_tmp" \
  "${MARKER_ARGS[@]}" \
  "${EXTRA_ARGS[@]}" \
  "${TARGET_ARGS[@]}" &
PYTEST_PID=$!
wait "${PYTEST_PID}"
PYTEST_EXIT_CODE=$?
set -e

exit "${PYTEST_EXIT_CODE}"
