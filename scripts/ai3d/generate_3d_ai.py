#!/usr/bin/env python3
"""
Unified, Hardened AI 3D Mesh Generation CLI for Mecha Studio (Headless Linux).

Replaces hand-coded procedural geometry with genuine cloud Image-to-3D /
Mesh-to-Parts AI models:
  - tripo          : Tripo3D OpenAPI v2 (default) & v3 (TRIPO_API_KEY)
  - fal            : fal.ai Queue API multi-model gateway (FAL_KEY)
                       - fal-ai/trellis-2
                       - fal-ai/hunyuan3d/v2 (+ /multi-view)
                       - tripo3d/tripo/v2.5/image-to-3d (+ multiview-to-3d)
                       - fal-ai/hyper3d/rodin/v2.5
  - rodin          : Hyper3D Rodin v2 Direct API (RODIN_API_KEY / HYPER3D_API_KEY)
  - meshy          : Meshy OpenAPI v1 image-to-3d / multi-image-to-3d (MESHY_API_KEY)
  - trellis2       : microsoft/TRELLIS.2 on HF Spaces (HF_SPACES_TOKEN only)
  - hunyuan3d2mv   : tencent/Hunyuan3D-2mv on HF Spaces (HF_SPACES_TOKEN only)
  - hunyuan3d-part : tencent/Hunyuan3D-Part 3D mesh-to-parts (HF_SPACES_TOKEN only)

Zero external dependencies required for commercial providers and --dry-run
(pure Python 3.12 stdlib; gradio_client is imported lazily inside live HF Spaces
functions only).
"""

from __future__ import annotations

import argparse
import base64
from dataclasses import dataclass
import email.utils
import json
import os
from pathlib import Path
import secrets
import shutil
import struct
import sys
import time
from typing import Any, Mapping
import urllib.error
import urllib.parse
import urllib.request

USER_AGENT = "MechaStudio-AI3D/2.0 (Python-urllib)"

PROVIDERS = (
    "auto",
    "tripo",
    "fal",
    "rodin",
    "meshy",
    "trellis2",
    "hunyuan3d2mv",
    "hunyuan3d-part",
)

TRIPO_MODEL_VERSIONS = (
    "v3.1-20260211",
    "v3.0-20250812",
    "v2.5-20250123",
)

FAL_MODELS = (
    "fal-ai/trellis-2",
    "fal-ai/hunyuan3d/v2",
    "tripo3d/tripo/v2.5/image-to-3d",
    "fal-ai/hyper3d/rodin/v2.5",
)

FAL_MODEL_ALIASES = {
    "fal-ai/trellis-2": "fal-ai/trellis-2",
    "trellis-2": "fal-ai/trellis-2",
    "fal-ai/hunyuan3d/v2": "fal-ai/hunyuan3d/v2",
    "hunyuan3d/v2": "fal-ai/hunyuan3d/v2",
    "tripo3d/tripo/v2.5/image-to-3d": "tripo3d/tripo/v2.5/image-to-3d",
    "tripo": "tripo3d/tripo/v2.5/image-to-3d",
    "fal-ai/hyper3d/rodin/v2.5": "fal-ai/hyper3d/rodin/v2.5",
    "rodin": "fal-ai/hyper3d/rodin/v2.5",
}

RODIN_TIERS = (
    "Gen-2.5-Extreme-Low",
    "Gen-2.5-Low",
    "Gen-2.5-Medium",
    "Gen-2.5-High",
    "Gen-2.5-Extreme-High",
    "Gen-2.5-Max",
    "Gen-2",
    "Regular",
)

SECRET_ENV_VARS = (
    "TRIPO_API_KEY",
    "FAL_KEY",
    "RODIN_API_KEY",
    "HYPER3D_API_KEY",
    "MESHY_API_KEY",
    "HF_SPACES_TOKEN",
    "HF_TOKEN",
    "HUGGINGFACE_HUB_TOKEN",
)

MESH_EXTENSIONS = {".glb", ".obj", ".ply"}
MIN_GLB_BYTES = 1024  # Strict > 1024 bytes required


@dataclass(frozen=True)
class ImageInfo:
    path: str
    mime: str
    format_type: str
    size_bytes: int
    upload_filename: str
    extension_matches: bool


def redact_secrets(text: str, env: Mapping[str, str] | None = None) -> str:
    """Strip any active secret env values from output/error strings."""
    if not text:
        return text
    source = os.environ if env is None else env
    redacted = text
    secret_vals = []
    for var in SECRET_ENV_VARS:
        val = source.get(var)
        if isinstance(val, str):
            val_stripped = val.strip()
            if len(val_stripped) >= 4:
                secret_vals.append(val_stripped)
                if val != val_stripped:
                    secret_vals.append(val)
    # Longest first so partial overlaps don't leave fragments behind
    for secret in sorted(set(secret_vals), key=len, reverse=True):
        redacted = redacted.replace(secret, "<REDACTED>")
    return redacted


def detect_image_format(image_path: str | Path) -> ImageInfo:
    """Detect real JPEG/PNG/WebP image format strictly from binary magic bytes."""
    p = Path(image_path)
    if not p.is_file():
        raise ValueError(f"Image file does not exist or is not a regular file: {p}")
    size_bytes = p.stat().st_size
    if size_bytes < 12:
        raise ValueError(
            f"Image file is empty or truncated ({size_bytes} bytes < 12 bytes): {p}"
        )
    with p.open("rb") as f:
        header = f.read(16)

    if len(header) >= 3 and header[:3] == b"\xff\xd8\xff":
        mime = "image/jpeg"
        format_type = "jpg"
        valid_suffixes = {".jpg", ".jpeg"}
    elif len(header) >= 8 and header[:8] == b"\x89PNG\r\n\x1a\n":
        mime = "image/png"
        format_type = "png"
        valid_suffixes = {".png"}
    elif len(header) >= 12 and header[:4] == b"RIFF" and header[8:12] == b"WEBP":
        mime = "image/webp"
        format_type = "webp"
        valid_suffixes = {".webp"}
    else:
        raise ValueError(
            f"Unsupported or invalid image magic bytes in {p}: expected JPEG, PNG, or WebP"
        )

    extension_matches = p.suffix.lower() in valid_suffixes
    upload_filename = p.name if extension_matches else f"{p.stem}.{format_type}"
    return ImageInfo(
        path=str(p),
        mime=mime,
        format_type=format_type,
        size_bytes=size_bytes,
        upload_filename=upload_filename,
        extension_matches=extension_matches,
    )


def detect_image_mime(image_path: str | Path) -> tuple[str, str]:
    """Alias returning (mime, format_type) detected strictly from magic bytes."""
    info = detect_image_format(image_path)
    return info.mime, info.format_type


def validate_glb_header(header12: bytes, *, min_bytes: int = MIN_GLB_BYTES) -> tuple[int, int]:
    """Validate 12-byte glTF 2.0 binary header (b'glTF', version=2, length > min_bytes)."""
    if len(header12) != 12:
        raise RuntimeError(f"Invalid GLB header length: expected 12 bytes, got {len(header12)}")
    if header12[:4] != b"glTF":
        raise RuntimeError(f"Invalid GLB magic bytes: expected b'glTF', got {header12[:4]!r}")
    version, declared_length = struct.unpack("<II", header12[4:12])
    if version != 2:
        raise RuntimeError(f"Unsupported GLB version: expected 2, got {version}")
    if declared_length <= min_bytes:
        raise RuntimeError(
            f"GLB declared length too small ({declared_length} bytes <= {min_bytes} bytes)"
        )
    return version, declared_length


def validate_glb_file(path: str | Path, *, min_bytes: int = MIN_GLB_BYTES) -> dict[str, Any]:
    """Validate a complete GLB file on disk (magic, v2, exact byte size, JSON chunk 0)."""
    p = Path(path)
    if not p.is_file():
        raise RuntimeError(f"GLB file does not exist: {p}")
    actual_size = p.stat().st_size
    if actual_size <= min_bytes:
        raise RuntimeError(
            f"GLB file too small ({actual_size} bytes <= {min_bytes} bytes): {p}"
        )
    with p.open("rb") as f:
        head20 = f.read(20)
    if len(head20) < 20:
        raise RuntimeError(f"GLB file truncated before chunk 0 header ({len(head20)} bytes): {p}")
    version, declared_length = validate_glb_header(head20[:12], min_bytes=min_bytes)
    if actual_size != declared_length:
        raise RuntimeError(
            f"GLB byte length mismatch: actual={actual_size} != declared={declared_length} ({p})"
        )
    chunk0_len, chunk0_type = struct.unpack("<I4s", head20[12:20])
    if chunk0_type != b"JSON":
        raise RuntimeError(f"GLB chunk 0 is not JSON: got {chunk0_type!r}")
    if 20 + chunk0_len > declared_length:
        raise RuntimeError(
            f"GLB JSON chunk overflows file bounds (20 + {chunk0_len} > {declared_length})"
        )
    return {
        "path": str(p),
        "bytes": actual_size,
        "version": version,
        "declared_length": declared_length,
        "chunk0_type": "JSON",
        "chunk0_length": chunk0_len,
    }


def validate_mesh_input(mesh_path: str | Path) -> dict[str, Any]:
    """Validate a 3D mesh input (.glb/.obj/.ply) for hunyuan3d-part; reject 2D images."""
    p = Path(mesh_path)
    if not p.is_file():
        raise ValueError(f"3D mesh file does not exist: {p}")
    size_bytes = p.stat().st_size
    if size_bytes < 12:
        raise ValueError(f"3D mesh file is empty or too small ({size_bytes} bytes): {p}")
    with p.open("rb") as f:
        head = f.read(16)

    is_2d_image_magic = (
        head[:3] == b"\xff\xd8\xff"
        or head[:8] == b"\x89PNG\r\n\x1a\n"
        or (len(head) >= 12 and head[:4] == b"RIFF" and head[8:12] == b"WEBP")
    )
    ext = p.suffix.lower()
    if is_2d_image_magic or ext not in MESH_EXTENSIONS:
        raise ValueError(
            f"Provider 'hunyuan3d-part' (tencent/Hunyuan3D-Part) requires an existing 3D mesh "
            f"(.glb/.obj/.ply) produced by an Image-to-3D provider first, not a 2D image ({p.name}). "
            f"Pass a 3D mesh via --mesh <model.glb> or --image <model.glb>."
        )

    if ext == ".glb":
        info = validate_glb_file(p, min_bytes=MIN_GLB_BYTES)
        info["format"] = "glb"
        return info

    return {
        "path": str(p),
        "bytes": size_bytes,
        "format": ext.lstrip("."),
    }


def _validate_download_url(url: str, *, allow_http_localhost: bool) -> str:
    """Enforce strict HTTPS (or localhost-only HTTP when allow_http_localhost=True)."""
    if not isinstance(url, str) or not url.strip():
        raise ValueError("Invalid GLB download URL (empty)")
    parsed = urllib.parse.urlsplit(url)
    scheme = parsed.scheme.lower()
    host = parsed.hostname.lower() if parsed.hostname else None
    if not parsed.netloc or not host:
        raise ValueError(f"Invalid GLB download URL (missing host): {redact_secrets(url)}")
    if scheme == "https":
        return url
    if scheme == "http" and allow_http_localhost and host in ("127.0.0.1", "localhost", "::1"):
        return url
    raise ValueError(
        f"Refusing non-HTTPS GLB download URL (scheme={scheme!r}, host={parsed.hostname!r})"
    )


class _ValidatingRedirectHandler(urllib.request.HTTPRedirectHandler):
    """HTTPRedirectHandler that validates every redirect hop against the strict URL policy."""

    max_repeats = 2
    max_redirections = 5

    def __init__(self, *, allow_http_localhost: bool = False, max_redirects: int = 5) -> None:
        super().__init__()
        self.allow_http_localhost = allow_http_localhost
        self.max_redirections = max(1, int(max_redirects))
        self._hops = 0

    def redirect_request(self, req, fp, code, msg, headers, newurl):
        _validate_download_url(newurl, allow_http_localhost=self.allow_http_localhost)
        new_req = super().redirect_request(req, fp, code, msg, headers, newurl)
        if new_req is not None:
            for hdr_map in (new_req.headers, new_req.unredirected_hdrs):
                for key in list(hdr_map.keys()):
                    if key.lower() == "authorization":
                        del hdr_map[key]
            if not new_req.has_header("User-agent"):
                new_req.add_header("User-Agent", USER_AGENT)
        return new_req

    def http_error_302(self, req, fp, code, msg, headers):
        if "location" in headers:
            raw_location = headers["location"]
        elif "uri" in headers:
            raw_location = headers["uri"]
        else:
            return None

        resolved = urllib.parse.urljoin(req.full_url, str(raw_location).strip())
        try:
            _validate_download_url(resolved, allow_http_localhost=self.allow_http_localhost)
        except ValueError:
            try:
                fp.close()
            except Exception:
                pass
            raise

        self._hops += 1
        if self._hops > self.max_redirections:
            try:
                fp.close()
            except Exception:
                pass
            raise RuntimeError(
                f"GLB download exceeded maximum redirects ({self.max_redirections})"
            )

        return super().http_error_302(req, fp, code, msg, headers)

    http_error_301 = http_error_303 = http_error_307 = http_error_308 = http_error_302


def download_glb(
    url: str,
    out_path: str | Path,
    *,
    timeout: float = 120.0,
    min_bytes: int = MIN_GLB_BYTES,
    max_bytes: int = 512 * 1024 * 1024,
    allow_http_localhost: bool = False,
) -> dict[str, Any]:
    """
    Safely download a GLB file without Authorization headers, validating scheme/host
    on the initial URL and every redirect hop, GLB v2 header, size > min_bytes,
    exact length, JSON chunk 0, and atomic swap.
    """
    _validate_download_url(url, allow_http_localhost=allow_http_localhost)

    out = Path(out_path)
    out.parent.mkdir(parents=True, exist_ok=True)
    tmp = out.with_name(f".{out.name}.part.{os.getpid()}.{secrets.token_hex(4)}")

    req = urllib.request.Request(
        url,
        headers={"User-Agent": USER_AGENT},
        method="GET",
    )
    opener = urllib.request.build_opener(
        _ValidatingRedirectHandler(allow_http_localhost=allow_http_localhost, max_redirects=5)
    )
    try:
        try:
            with opener.open(req, timeout=timeout) as resp:
                final_url = resp.geturl()
                if final_url:
                    _validate_download_url(final_url, allow_http_localhost=allow_http_localhost)
                status = getattr(resp, "status", 200)
                if status is not None and not (200 <= int(status) < 300):
                    raise RuntimeError(f"GLB download failed with HTTP {status}")

                header12 = resp.read(12)
                _, declared_length = validate_glb_header(header12, min_bytes=min_bytes)
                if declared_length > max_bytes:
                    raise RuntimeError(
                        f"GLB declared length ({declared_length} bytes) exceeds max_bytes ({max_bytes})"
                    )

                bytes_written = 0
                with tmp.open("wb") as f:
                    f.write(header12)
                    bytes_written += len(header12)
                    while True:
                        chunk = resp.read(65536)
                        if not chunk:
                            break
                        bytes_written += len(chunk)
                        if bytes_written > max_bytes:
                            raise RuntimeError(
                                f"GLB download exceeded max_bytes ({max_bytes})"
                            )
                        f.write(chunk)
        except urllib.error.HTTPError as e:
            detail = ""
            try:
                detail = e.read().decode("utf-8", errors="replace")[:400]
            except Exception:
                pass
            raise RuntimeError(
                redact_secrets(f"GLB download failed with HTTP {e.code} from {url}: {detail}")
            ) from None
        except urllib.error.URLError as e:
            raise RuntimeError(
                redact_secrets(f"GLB download network error for {url}: {e.reason}")
            ) from None

        meta = validate_glb_file(tmp, min_bytes=min_bytes)
        os.replace(tmp, out)
        meta["path"] = str(out)
        return meta
    except BaseException:
        tmp.unlink(missing_ok=True)
        raise


def download_and_validate_glb(
    url: str,
    out_glb: str | Path,
    timeout: float = 120.0,
    min_bytes: int = MIN_GLB_BYTES,
    *,
    allow_http_localhost: bool = False,
) -> Path:
    """Wrapper around download_glb returning Path(out_glb)."""
    effective_min = min_bytes - 1 if min_bytes == 1025 else min_bytes
    download_glb(
        url,
        out_glb,
        timeout=timeout,
        min_bytes=effective_min,
        allow_http_localhost=allow_http_localhost,
    )
    return Path(out_glb)


def _env_value(env: Mapping[str, str], name: str) -> str | None:
    val = env.get(name)
    if isinstance(val, str):
        stripped = val.strip()
        if stripped:
            return stripped
    return None


def _get_hf_spaces_token(env: Mapping[str, str] | None = None) -> str | None:
    """Return ONLY HF_SPACES_TOKEN; NEVER fall back to HF_TOKEN or HUGGINGFACE_HUB_TOKEN."""
    source = os.environ if env is None else env
    return _env_value(source, "HF_SPACES_TOKEN")


def resolve_provider(env: Mapping[str, str] | None = None) -> tuple[str, str]:
    """
    Resolve provider strictly in priority order:
      TRIPO_API_KEY -> FAL_KEY -> RODIN_API_KEY (or HYPER3D_API_KEY)
      -> MESHY_API_KEY -> HF_SPACES_TOKEN.
    Explicitly refuses HF_TOKEN-only environments!
    """
    source = os.environ if env is None else env
    if _env_value(source, "TRIPO_API_KEY"):
        return "tripo", "TRIPO_API_KEY"
    if _env_value(source, "FAL_KEY"):
        return "fal", "FAL_KEY"
    if _env_value(source, "RODIN_API_KEY"):
        return "rodin", "RODIN_API_KEY"
    if _env_value(source, "HYPER3D_API_KEY"):
        return "rodin", "HYPER3D_API_KEY"
    if _env_value(source, "MESHY_API_KEY"):
        return "meshy", "MESHY_API_KEY"
    if _env_value(source, "HF_SPACES_TOKEN"):
        return "trellis2", "HF_SPACES_TOKEN"

    if _env_value(source, "HF_TOKEN") or _env_value(source, "HUGGINGFACE_HUB_TOKEN"):
        raise RuntimeError(
            "No valid AI-3D API credential found for --provider auto. "
            "Detected HF_TOKEN, which is scoped to huggingface.co only and is NOT valid "
            "for *.hf.space ZeroGPU Spaces (will NOT select trellis2). "
            "Set one of: TRIPO_API_KEY, FAL_KEY, RODIN_API_KEY (or HYPER3D_API_KEY), "
            "MESHY_API_KEY, or HF_SPACES_TOKEN."
        )
    raise RuntimeError(
        "No AI-3D API credential found for --provider auto. "
        "Set one of: TRIPO_API_KEY, FAL_KEY, RODIN_API_KEY (or HYPER3D_API_KEY), "
        "MESHY_API_KEY, or HF_SPACES_TOKEN."
    )


def resolve_auto_provider(env: Mapping[str, str] | None = None) -> str:
    """Alias returning just the resolved provider name."""
    provider, _ = resolve_provider(env)
    return provider


def normalize_fal_model(model: str) -> str:
    key = model.strip()
    if key in FAL_MODEL_ALIASES:
        return FAL_MODEL_ALIASES[key]
    raise argparse.ArgumentTypeError(
        f"Unsupported --fal-model {model!r}. Choose from: {', '.join(FAL_MODELS)}"
    )


def _image_to_data_uri(info: ImageInfo, *, redact_payload: bool = False) -> str:
    if redact_payload:
        return f"data:{info.mime};base64,<BASE64_OMITTED:{info.size_bytes}_bytes>"
    b64 = base64.b64encode(Path(info.path).read_bytes()).decode("ascii")
    return f"data:{info.mime};base64,{b64}"


def _build_multipart_body(
    fields: list[tuple[str, str]],
    files: list[tuple[str, ImageInfo]],
) -> tuple[bytes, str]:
    boundary = f"----MechaStudioAI3D{secrets.token_hex(12)}"
    chunks: list[bytes] = []
    for name, value in fields:
        chunks.append(
            f"--{boundary}\r\n"
            f'Content-Disposition: form-data; name="{name}"\r\n\r\n'
            f"{value}\r\n".encode("utf-8")
        )
    for field_name, info in files:
        raw = Path(info.path).read_bytes()
        chunks.append(
            f"--{boundary}\r\n"
            f'Content-Disposition: form-data; name="{field_name}"; filename="{info.upload_filename}"\r\n'
            f"Content-Type: {info.mime}\r\n\r\n".encode("utf-8")
        )
        chunks.append(raw)
        chunks.append(b"\r\n")
    chunks.append(f"--{boundary}--\r\n".encode("utf-8"))
    return b"".join(chunks), f"multipart/form-data; boundary={boundary}"


def _http_json(
    url: str,
    *,
    method: str = "GET",
    auth_header: str | None = None,
    content_type: str | None = None,
    body: bytes | None = None,
    timeout: float = 60.0,
    env: Mapping[str, str] | None = None,
) -> dict[str, Any]:
    headers = {"User-Agent": USER_AGENT}
    if content_type:
        headers["Content-Type"] = content_type
    req = urllib.request.Request(url, data=body, headers=headers, method=method)
    if auth_header:
        req.add_unredirected_header("Authorization", auth_header)
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            raw = resp.read().decode("utf-8", errors="replace")
            return json.loads(raw) if raw.strip() else {}
    except urllib.error.HTTPError as e:
        detail = ""
        try:
            detail = e.read().decode("utf-8", errors="replace")[:800]
        except Exception:
            pass
        msg = redact_secrets(f"HTTP {e.code} from {url}: {detail}", env)
        err = RuntimeError(msg)
        setattr(err, "http_status", e.code)
        setattr(err, "retry_after", e.headers.get("Retry-After") if e.headers else None)
        raise err from None
    except urllib.error.URLError as e:
        raise RuntimeError(redact_secrets(f"Network error calling {url}: {e}", env)) from None


def _parse_retry_after(header_val: str | None, default_wait: float) -> float:
    if not header_val:
        return default_wait
    try:
        return max(1.0, min(60.0, float(header_val)))
    except ValueError:
        try:
            dt = email.utils.parsedate_to_datetime(header_val)
            delta = dt.timestamp() - time.time()
            return max(1.0, min(60.0, delta))
        except Exception:
            return default_wait


def _extract_filepath(result: Any) -> str | None:
    if isinstance(result, str) and os.path.exists(result):
        return result
    if isinstance(result, dict):
        for k in ("path", "value", "name"):
            v = result.get(k)
            if isinstance(v, str) and os.path.exists(v):
                return v
    if isinstance(result, (list, tuple)):
        for item in result:
            fp = _extract_filepath(item)
            if fp and fp.lower().endswith((".glb", ".gltf", ".obj", ".ply")):
                return fp
        for item in result:
            fp = _extract_filepath(item)
            if fp:
                return fp
    return None


def _atomic_copy_validated_glb(src: str | Path, out_glb: str | Path) -> dict[str, Any]:
    out = Path(out_glb)
    out.parent.mkdir(parents=True, exist_ok=True)
    tmp = out.with_name(f".{out.name}.part.{os.getpid()}.{secrets.token_hex(4)}")
    try:
        shutil.copy2(src, tmp)
        meta = validate_glb_file(tmp, min_bytes=MIN_GLB_BYTES)
        os.replace(tmp, out)
        meta["path"] = str(out)
        return meta
    except BaseException:
        tmp.unlink(missing_ok=True)
        raise


def _resolve_views(
    image: str | None,
    front: str | None,
    back: str | None,
    left: str | None,
    right: str | None,
) -> dict[str, ImageInfo]:
    if image and front:
        if Path(image).resolve() != Path(front).resolve():
            raise ValueError(
                f"Conflicting primary image flags: --image ({image}) and --front ({front}) "
                f"point to different files. Pass only one or identical paths."
            )
    primary = front or image
    if not primary:
        raise ValueError("Missing required input image: pass --image <path> or --front <path>.")

    views: dict[str, ImageInfo] = {"front": detect_image_format(primary)}
    for slot, p in (("back", back), ("left", left), ("right", right)):
        if p:
            views[slot] = detect_image_format(p)
    return views


def _serialize_images(views: dict[str, ImageInfo]) -> tuple[dict[str, Any], list[dict[str, Any]]]:
    by_slot: dict[str, Any] = {}
    ordered_list: list[dict[str, Any]] = []
    for slot in ("front", "back", "left", "right"):
        if slot not in views:
            continue
        info = views[slot]
        entry = {
            "slot": slot,
            "path": info.path,
            "mime": info.mime,
            "format": info.format_type,
            "ext": info.format_type,
            "size_bytes": info.size_bytes,
            "bytes": info.size_bytes,
            "upload_filename": info.upload_filename,
            "extension_matches": info.extension_matches,
        }
        by_slot[slot] = entry
        ordered_list.append(entry)
    return by_slot, ordered_list


def build_provider_plan(
    *,
    provider: str,
    resolved_via: str,
    out_glb: str,
    views: dict[str, ImageInfo] | None = None,
    mesh_info: dict[str, Any] | None = None,
    model_version: str = "v3.0-20250812",
    tripo_api_version: str = "v2",
    fal_model: str = "fal-ai/trellis-2",
    rodin_tier: str = "Gen-2.5-Medium",
    part_mode: str = "generate",
    seed: int = 42,
    resolution: str = "1024",
    textured: bool = True,
    timeout: int = 600,
    env: Mapping[str, str] | None = None,
    redact_payload: bool = True,
) -> dict[str, Any]:
    """
    Single source of truth for provider endpoints, headers, MIME metadata,
    multi-view routing, and payloads. Used by BOTH --dry-run and live execution.
    """
    source = os.environ if env is None else env
    warnings: list[str] = []
    ignored_views: list[str] = []
    views = views or {}
    images_by_slot, images_list = _serialize_images(views)
    extra_views = [s for s in ("back", "left", "right") if s in views]
    is_multiview = len(extra_views) > 0

    upload_endpoint: str | None = None
    poll_endpoint: str | None = None
    download_endpoint: str | None = None
    upload_content_types = {slot: info.mime for slot, info in views.items()}
    upload_content_type = views["front"].mime if "front" in views else None
    mode = "multi_view" if is_multiview else "single_view"

    if provider == "tripo":
        auth_env_var = "TRIPO_API_KEY"
        auth_configured = bool(_env_value(source, auth_env_var))
        auth_header_scheme = "Bearer"
        headers = {
            "Authorization": "Bearer <REDACTED>",
            "Content-Type": "application/json",
            "User-Agent": USER_AGENT,
        }
        if tripo_api_version == "v3":
            base = "https://openapi.tripo3d.ai/v3"
            upload_endpoint = f"{base}/files"
            poll_endpoint = f"{base}/tasks/{{task_id}}"
            if is_multiview:
                endpoint = f"{base}/generation/multiview-to-model"
                inputs_4 = [
                    f"<file_token:{slot}>" if slot in views else None
                    for slot in ("front", "left", "back", "right")
                ]
                payload: dict[str, Any] = {
                    "inputs": inputs_4,
                    "model": model_version,
                    "texture": bool(textured),
                    "pbr": bool(textured),
                    "model_seed": int(seed),
                }
            else:
                endpoint = f"{base}/generation/image-to-model"
                payload = {
                    "input": "<file_token:front>",
                    "model": model_version,
                    "texture": bool(textured),
                    "pbr": bool(textured),
                    "model_seed": int(seed),
                }
        else:
            base = "https://api.tripo3d.ai/v2/openapi"
            upload_endpoint = f"{base}/upload"
            endpoint = f"{base}/task"
            poll_endpoint = f"{base}/task/{{task_id}}"
            if is_multiview:
                # Verified Tripo multiview order: [front, left, back, right], {} for omitted slots
                files_4 = [
                    {"type": views[slot].format_type, "file_token": f"<file_token:{slot}>"}
                    if slot in views
                    else {}
                    for slot in ("front", "left", "back", "right")
                ]
                payload = {
                    "type": "multiview_to_model",
                    "model_version": model_version,
                    "files": files_4,
                    "texture": bool(textured),
                    "pbr": bool(textured),
                    "model_seed": int(seed),
                }
            else:
                payload = {
                    "type": "image_to_model",
                    "model_version": model_version,
                    "file": {
                        "type": views["front"].format_type,
                        "file_token": "<file_token:front>",
                    },
                    "texture": bool(textured),
                    "pbr": bool(textured),
                    "model_seed": int(seed),
                }

    elif provider == "fal":
        canonical_fal = normalize_fal_model(fal_model)
        auth_env_var = "FAL_KEY"
        auth_configured = bool(_env_value(source, auth_env_var))
        auth_header_scheme = "Key"
        headers = {
            "Authorization": "Key <REDACTED>",
            "Content-Type": "application/json",
            "User-Agent": USER_AGENT,
        }
        effective_endpoint = canonical_fal

        if canonical_fal == "fal-ai/trellis-2":
            if extra_views:
                ignored_views.extend(extra_views)
                warnings.append(
                    f"fal-ai/trellis-2 is single-view only; ignoring extra views: {', '.join(extra_views)}"
                )
            mode = "single_view"
            payload = {
                "image_url": _image_to_data_uri(views["front"], redact_payload=redact_payload),
                "resolution": int(resolution),
                "texture_size": 2048,
                "decimation_target": 300000,
                "remesh": True,
                "seed": int(seed),
            }
        elif canonical_fal == "fal-ai/hunyuan3d/v2":
            if "back" in views and "left" in views:
                effective_endpoint = "fal-ai/hunyuan3d/v2/multi-view"
                mode = "multi_view"
                if "right" in views:
                    ignored_views.append("right")
                    warnings.append(
                        "fal-ai/hunyuan3d/v2/multi-view accepts front/back/left only; ignoring --right"
                    )
                payload = {
                    "front_image_url": _image_to_data_uri(views["front"], redact_payload=redact_payload),
                    "back_image_url": _image_to_data_uri(views["back"], redact_payload=redact_payload),
                    "left_image_url": _image_to_data_uri(views["left"], redact_payload=redact_payload),
                    "textured_mesh": bool(textured),
                    "octree_resolution": 384,
                    "num_inference_steps": 50,
                    "guidance_scale": 7.5,
                    "seed": int(seed),
                }
            else:
                if extra_views:
                    ignored_views.extend(extra_views)
                    warnings.append(
                        "fal-ai/hunyuan3d/v2/multi-view requires BOTH --back and --left; "
                        f"falling back to single-view and ignoring: {', '.join(extra_views)}"
                    )
                mode = "single_view"
                payload = {
                    "input_image_url": _image_to_data_uri(views["front"], redact_payload=redact_payload),
                    "textured_mesh": bool(textured),
                    "octree_resolution": 384,
                    "num_inference_steps": 50,
                    "guidance_scale": 7.5,
                    "seed": int(seed),
                }
        elif canonical_fal == "tripo3d/tripo/v2.5/image-to-3d":
            if is_multiview:
                effective_endpoint = "tripo3d/tripo/v2.5/multiview-to-3d"
                mode = "multi_view"
                payload = {
                    "front_image_url": _image_to_data_uri(views["front"], redact_payload=redact_payload),
                    "texture": "standard" if textured else "no",
                    "pbr": bool(textured),
                    "texture_alignment": "original_image",
                    "seed": int(seed),
                }
                for slot in ("back", "left", "right"):
                    if slot in views:
                        payload[f"{slot}_image_url"] = _image_to_data_uri(
                            views[slot], redact_payload=redact_payload
                        )
            else:
                mode = "single_view"
                payload = {
                    "image_url": _image_to_data_uri(views["front"], redact_payload=redact_payload),
                    "texture": "standard" if textured else "no",
                    "pbr": bool(textured),
                    "texture_alignment": "original_image",
                    "seed": int(seed),
                }
        elif canonical_fal == "fal-ai/hyper3d/rodin/v2.5":
            ordered_uris = [
                _image_to_data_uri(views[slot], redact_payload=redact_payload)
                for slot in ("front", "back", "left", "right")
                if slot in views
            ]
            payload = {
                "image_urls": ordered_uris,
                "geometry_file_format": "glb",
                "material": "PBR",
                "tier": rodin_tier,
                "quality_mesh_option": "Auto",
                "seed": int(seed) % 65536,
            }
        else:
            raise ValueError(f"Unsupported fal model: {canonical_fal}")

        endpoint = f"https://queue.fal.run/{effective_endpoint}"
        parts = effective_endpoint.split("/")
        base_app = f"{parts[0]}/{parts[1]}" if len(parts) >= 2 else effective_endpoint
        poll_endpoint = f"https://queue.fal.run/{base_app}/requests/{{request_id}}/status"
        download_endpoint = f"https://queue.fal.run/{base_app}/requests/{{request_id}}"

    elif provider == "rodin":
        if _env_value(source, "RODIN_API_KEY"):
            auth_env_var = "RODIN_API_KEY"
            auth_configured = True
        elif _env_value(source, "HYPER3D_API_KEY"):
            auth_env_var = "HYPER3D_API_KEY"
            auth_configured = True
        else:
            auth_env_var = "RODIN_API_KEY"
            auth_configured = False
        auth_header_scheme = "Bearer"
        endpoint = "https://api.hyper3d.com/api/v2/rodin"
        poll_endpoint = "https://api.hyper3d.com/api/v2/status"
        download_endpoint = "https://api.hyper3d.com/api/v2/download"
        headers = {
            "Authorization": "Bearer <REDACTED>",
            "Content-Type": "multipart/form-data",
            "User-Agent": USER_AGENT,
        }
        ordered_parts = [
            {
                "field": "images",
                "slot": slot,
                "filename": views[slot].upload_filename,
                "content_type": views[slot].mime,
                "size_bytes": views[slot].size_bytes,
            }
            for slot in ("front", "back", "left", "right")
            if slot in views
        ]
        payload = {
            "images": ordered_parts,
            "tier": rodin_tier,
            "geometry_file_format": "glb",
            "material": "PBR",
            "mesh_mode": "Raw",
            "quality": "medium",
            "seed": int(seed) % 65536,
            "status_method": "POST",
            "status_body_schema": {"subscription_key": "<subscription_key>"},
            "download_method": "POST",
            "download_body_schema": {"task_uuid": "<task_uuid>"},
        }

    elif provider == "meshy":
        auth_env_var = "MESHY_API_KEY"
        auth_configured = bool(_env_value(source, auth_env_var))
        auth_header_scheme = "Bearer"
        headers = {
            "Authorization": "Bearer <REDACTED>",
            "Content-Type": "application/json",
            "User-Agent": USER_AGENT,
        }
        if is_multiview:
            endpoint = "https://api.meshy.ai/openapi/v1/multi-image-to-3d"
            poll_endpoint = "https://api.meshy.ai/openapi/v1/multi-image-to-3d/{task_id}"
            ordered_uris = [
                _image_to_data_uri(views[slot], redact_payload=redact_payload)
                for slot in ("front", "back", "left", "right")
                if slot in views
            ]
            payload = {
                "image_urls": ordered_uris,
                "ai_model": "latest",
                "enable_pbr": bool(textured),
                "should_remesh": True,
                "should_texture": bool(textured),
                "target_formats": ["glb"],
            }
        else:
            endpoint = "https://api.meshy.ai/openapi/v1/image-to-3d"
            poll_endpoint = "https://api.meshy.ai/openapi/v1/image-to-3d/{task_id}"
            payload = {
                "image_url": _image_to_data_uri(views["front"], redact_payload=redact_payload),
                "ai_model": "latest",
                "enable_pbr": bool(textured),
                "should_remesh": True,
                "should_texture": bool(textured),
                "target_formats": ["glb"],
            }

    elif provider == "trellis2":
        auth_env_var = "HF_SPACES_TOKEN"
        auth_configured = bool(_get_hf_spaces_token(source))
        auth_header_scheme = "x-hf-authorization"
        endpoint = "https://huggingface.co/spaces/microsoft/TRELLIS.2"
        headers = {"x-hf-authorization": "Bearer <REDACTED>"}
        if extra_views:
            ignored_views.extend(extra_views)
            warnings.append(
                f"microsoft/TRELLIS.2 is single-view only; ignoring extra views: {', '.join(extra_views)}"
            )
        mode = "single_view"
        payload = {
            "space": "microsoft/TRELLIS.2",
            "api_names": ["/start_session", "/preprocess_image", "/generate_glb"],
            "image": views["front"].path,
            "seed": float(seed),
            "resolution": str(resolution),
            "decimation_target": 120000.0,
            "texture_size": 2048.0,
        }

    elif provider == "hunyuan3d2mv":
        auth_env_var = "HF_SPACES_TOKEN"
        auth_configured = bool(_get_hf_spaces_token(source))
        auth_header_scheme = "x-hf-authorization"
        endpoint = "https://huggingface.co/spaces/tencent/Hunyuan3D-2mv"
        headers = {"x-hf-authorization": "Bearer <REDACTED>"}
        payload = {
            "space": "tencent/Hunyuan3D-2mv",
            "api_name": "/generation_all" if textured else "/shape_generation",
            "image": views["front"].path,
            "mv_image_front": views["front"].path,
            "mv_image_back": views["back"].path if "back" in views else None,
            "mv_image_left": views["left"].path if "left" in views else None,
            "mv_image_right": views["right"].path if "right" in views else None,
            "steps": 20.0,
            "guidance_scale": 5.5,
            "seed": float(seed),
            "octree_resolution": 384.0,
            "check_box_rembg": True,
            "num_chunks": 8000,
            "randomize_seed": False,
        }

    elif provider == "hunyuan3d-part":
        if not mesh_info:
            raise ValueError("Missing validated 3D mesh for hunyuan3d-part")
        auth_env_var = "HF_SPACES_TOKEN"
        auth_configured = bool(_get_hf_spaces_token(source))
        auth_header_scheme = "x-hf-authorization"
        endpoint = "https://huggingface.co/spaces/tencent/Hunyuan3D-Part"
        headers = {"x-hf-authorization": "Bearer <REDACTED>"}
        mode = "mesh_to_parts"
        api_steps = ["/segment"] if part_mode == "segment" else ["/segment", "/generate"]
        payload = {
            "space": "tencent/Hunyuan3D-Part",
            "part_mode": part_mode,
            "api_names": api_steps,
            "mesh_path": mesh_info["path"],
            "postprocess": True,
            "postprocess_threshold": 0.95,
            "seed": float(seed),
        }
    else:
        raise ValueError(f"Unsupported provider: {provider}")

    return {
        "dry_run": True,
        "provider": provider,
        "resolved_via": resolved_via,
        "mode": mode,
        "endpoint": endpoint,
        "upload_endpoint": upload_endpoint,
        "poll_endpoint": poll_endpoint,
        "download_endpoint": download_endpoint,
        "auth_header_scheme": auth_header_scheme,
        "auth_env_var": auth_env_var,
        "credential_present": auth_configured,
        "auth_configured": auth_configured,
        "headers": headers,
        "upload_content_type": upload_content_type,
        "upload_content_types": upload_content_types,
        "images": images_by_slot,
        "images_list": images_list,
        "mesh": mesh_info,
        "payload": payload,
        "request": {
            "method": "POST",
            "endpoint": endpoint,
            "upload_endpoint": upload_endpoint,
            "poll_endpoint": poll_endpoint,
            "download_endpoint": download_endpoint,
            "upload_content_type": upload_content_type,
            "headers": headers,
            "payload": payload,
        },
        "out": out_glb,
        "timeout": int(timeout),
        "warnings": warnings,
        "ignored_views": ignored_views,
    }


def generate_tripo(
    views: dict[str, ImageInfo],
    out_glb: str,
    *,
    model_version: str = "v3.0-20250812",
    tripo_api_version: str = "v2",
    seed: int = 42,
    textured: bool = True,
    timeout: int = 600,
) -> str:
    api_key = _env_value(os.environ, "TRIPO_API_KEY")
    if not api_key:
        raise RuntimeError("Missing TRIPO_API_KEY environment variable")

    plan = build_provider_plan(
        provider="tripo",
        resolved_via="live",
        out_glb=out_glb,
        views=views,
        model_version=model_version,
        tripo_api_version=tripo_api_version,
        seed=seed,
        textured=textured,
        timeout=timeout,
        redact_payload=False,
    )
    auth = f"Bearer {api_key}"

    # 1. Upload every provided view with real magic-detected MIME & normalized filename
    tokens: dict[str, str] = {}
    for slot in ("front", "left", "back", "right"):
        if slot not in views:
            continue
        info = views[slot]
        body, ctype = _build_multipart_body([], [("file", info)])
        up = _http_json(
            plan["upload_endpoint"],
            method="POST",
            auth_header=auth,
            content_type=ctype,
            body=body,
            timeout=60.0,
        )
        if up.get("code") not in (None, 0):
            raise RuntimeError(f"Tripo upload error for {slot}: {up}")
        data = up.get("data") or up
        tok = data.get("image_token") or data.get("file_token")
        if not tok:
            raise RuntimeError(f"Tripo upload did not return image/file token for {slot}: {up}")
        tokens[slot] = tok

    # 2. Substitute uploaded file tokens into shared plan payload
    payload = json.loads(json.dumps(plan["payload"]))
    if tripo_api_version == "v3":
        if plan["mode"] == "multi_view":
            payload["inputs"] = [tokens.get(slot) for slot in ("front", "left", "back", "right")]
        else:
            payload["input"] = tokens["front"]
    else:
        if plan["mode"] == "multi_view":
            payload["files"] = [
                {"type": views[slot].format_type, "file_token": tokens[slot]}
                if slot in views
                else {}
                for slot in ("front", "left", "back", "right")
            ]
        else:
            payload["file"]["file_token"] = tokens["front"]

    created = _http_json(
        plan["endpoint"],
        method="POST",
        auth_header=auth,
        content_type="application/json",
        body=json.dumps(payload).encode("utf-8"),
        timeout=60.0,
    )
    if created.get("code") not in (None, 0):
        raise RuntimeError(f"Tripo task submission error: {created}")
    task_id = (created.get("data") or created).get("task_id") or (created.get("data") or created).get("id")
    if not task_id:
        raise RuntimeError(f"Tripo task submission missing task_id: {created}")
    print(f"[tripo:{tripo_api_version}] Task submitted: {task_id} (model={model_version}, mode={plan['mode']})")

    # 3. Poll task
    poll_url = plan["poll_endpoint"].format(task_id=urllib.parse.quote(str(task_id), safe=""))
    deadline = time.monotonic() + timeout
    while time.monotonic() < deadline:
        time.sleep(4)
        res = _http_json(poll_url, method="GET", auth_header=auth, timeout=30.0)
        st = res.get("data") or res
        status = str(st.get("status") or "").lower()
        if status == "success":
            out_map = st.get("output") or {}
            glb_url = (
                out_map.get("pbr_model")
                or out_map.get("model")
                or out_map.get("model_url")
                or out_map.get("base_model")
            )
            if not glb_url:
                raise RuntimeError(f"Tripo task {task_id} succeeded without GLB URL: {out_map}")
            meta = download_glb(glb_url, out_glb, timeout=min(180.0, float(timeout)))
            print(f"[tripo] Saved validated GLB -> {out_glb} ({meta['bytes']:,} bytes)")
            return out_glb
        if status in ("failed", "cancelled", "banned", "expired", "unknown"):
            raise RuntimeError(f"Tripo task {task_id} ended with status={status!r}: {st}")
    raise TimeoutError(f"Tripo task {task_id} timed out after {timeout}s")


def generate_fal(
    views: dict[str, ImageInfo],
    out_glb: str,
    *,
    fal_model: str = "fal-ai/trellis-2",
    rodin_tier: str = "Gen-2.5-Medium",
    seed: int = 42,
    resolution: str = "1024",
    textured: bool = True,
    timeout: int = 600,
) -> str:
    api_key = _env_value(os.environ, "FAL_KEY")
    if not api_key:
        raise RuntimeError("Missing FAL_KEY environment variable")

    plan = build_provider_plan(
        provider="fal",
        resolved_via="live",
        out_glb=out_glb,
        views=views,
        fal_model=fal_model,
        rodin_tier=rodin_tier,
        seed=seed,
        resolution=resolution,
        textured=textured,
        timeout=timeout,
        redact_payload=False,
    )
    for w in plan["warnings"]:
        print(f"[fal] WARNING: {w}", file=sys.stderr)

    auth = f"Key {api_key}"
    submitted = _http_json(
        plan["endpoint"],
        method="POST",
        auth_header=auth,
        content_type="application/json",
        body=json.dumps(plan["payload"]).encode("utf-8"),
        timeout=120.0,
    )
    request_id = submitted.get("request_id")
    if not request_id:
        raise RuntimeError(f"fal.ai queue submit did not return request_id: {submitted}")

    status_url = submitted.get("status_url") or plan["poll_endpoint"].format(
        request_id=urllib.parse.quote(str(request_id), safe="")
    )
    response_url = submitted.get("response_url") or plan["download_endpoint"].format(
        request_id=urllib.parse.quote(str(request_id), safe="")
    )
    print(f"[fal] Queued request_id={request_id} on {plan['endpoint']}")

    deadline = time.monotonic() + timeout
    while time.monotonic() < deadline:
        time.sleep(4)
        st = _http_json(status_url, method="GET", auth_header=auth, timeout=30.0)
        status = str(st.get("status") or "").upper()
        if status == "COMPLETED":
            result = _http_json(response_url, method="GET", auth_header=auth, timeout=60.0)
            glb_url = _extract_fal_glb_url(result)
            if not glb_url:
                raise RuntimeError(f"fal.ai request {request_id} completed without GLB URL: {result}")
            meta = download_glb(glb_url, out_glb, timeout=min(180.0, float(timeout)))
            print(f"[fal] Saved validated GLB -> {out_glb} ({meta['bytes']:,} bytes)")
            return out_glb
        if status in ("FAILED", "CANCELLED", "ERROR"):
            raise RuntimeError(f"fal.ai request {request_id} ended with status={status!r}: {st}")
    raise TimeoutError(f"fal.ai request {request_id} timed out after {timeout}s")


def _extract_fal_glb_url(result: dict[str, Any]) -> str | None:
    for key in ("model_glb", "pbr_model", "model_mesh", "base_model"):
        entry = result.get(key)
        if isinstance(entry, dict) and isinstance(entry.get("url"), str):
            return entry["url"]
        if isinstance(entry, str) and entry.startswith("https://"):
            return entry
    meshes = result.get("model_meshes")
    if isinstance(meshes, list):
        for item in meshes:
            if isinstance(item, dict):
                u = item.get("url")
                name = str(item.get("file_name") or item.get("name") or "").lower()
                if isinstance(u, str) and (name.endswith(".glb") or ".glb" in u.lower()):
                    return u
        for item in meshes:
            if isinstance(item, dict) and isinstance(item.get("url"), str):
                return item["url"]
    return None


def generate_rodin(
    views: dict[str, ImageInfo],
    out_glb: str,
    *,
    rodin_tier: str = "Gen-2.5-Medium",
    seed: int = 42,
    timeout: int = 600,
) -> str:
    api_key = _env_value(os.environ, "RODIN_API_KEY") or _env_value(os.environ, "HYPER3D_API_KEY")
    if not api_key:
        raise RuntimeError("Missing RODIN_API_KEY (or HYPER3D_API_KEY) environment variable")

    plan = build_provider_plan(
        provider="rodin",
        resolved_via="live",
        out_glb=out_glb,
        views=views,
        rodin_tier=rodin_tier,
        seed=seed,
        timeout=timeout,
        redact_payload=False,
    )
    auth = f"Bearer {api_key}"

    ordered_files = [
        ("images", views[slot])
        for slot in ("front", "back", "left", "right")
        if slot in views
    ]
    fields = [
        ("tier", str(plan["payload"]["tier"])),
        ("geometry_file_format", "glb"),
        ("material", "PBR"),
        ("mesh_mode", "Raw"),
        ("quality", "medium"),
        ("seed", str(plan["payload"]["seed"])),
    ]
    body, ctype = _build_multipart_body(fields, ordered_files)
    created = _http_json(
        plan["endpoint"],
        method="POST",
        auth_header=auth,
        content_type=ctype,
        body=body,
        timeout=90.0,
    )
    if created.get("error"):
        raise RuntimeError(f"Hyper3D Rodin submission error: {created}")
    task_uuid = created.get("uuid")
    subscription_key = (created.get("jobs") or {}).get("subscription_key")
    if not task_uuid or not subscription_key:
        raise RuntimeError(f"Hyper3D Rodin submission missing uuid/subscription_key: {created}")
    print(f"[rodin] Task submitted: uuid={task_uuid} (tier={rodin_tier}, images={len(ordered_files)})")

    # Official Hyper3D OpenAPI: BOTH /api/v2/status and /api/v2/download are POST JSON endpoints!
    wait_s = 5.0
    deadline = time.monotonic() + timeout
    while time.monotonic() < deadline:
        time.sleep(wait_s)
        try:
            st = _http_json(
                plan["poll_endpoint"],
                method="POST",
                auth_header=auth,
                content_type="application/json",
                body=json.dumps({"subscription_key": subscription_key}).encode("utf-8"),
                timeout=30.0,
            )
        except RuntimeError as e:
            if getattr(e, "http_status", None) == 429:
                wait_s = _parse_retry_after(getattr(e, "retry_after", None), min(15.0, wait_s + 5.0))
                continue
            raise

        if st.get("error"):
            raise RuntimeError(f"Hyper3D Rodin status error for {task_uuid}: {st}")
        jobs = st.get("jobs") or []
        statuses = [str(j.get("status") or "").lower() for j in jobs if isinstance(j, dict)]
        if any(s in ("failed", "canceled", "cancelled", "error") for s in statuses):
            raise RuntimeError(f"Hyper3D Rodin task {task_uuid} failed: {st}")
        if statuses and all(s == "done" for s in statuses):
            dl = _http_json(
                plan["download_endpoint"],
                method="POST",
                auth_header=auth,
                content_type="application/json",
                body=json.dumps({"task_uuid": task_uuid}).encode("utf-8"),
                timeout=30.0,
            )
            if dl.get("error"):
                raise RuntimeError(f"Hyper3D Rodin download error for {task_uuid}: {dl}")
            items = dl.get("list") or []
            glb_url = None
            for item in items:
                if not isinstance(item, dict):
                    continue
                name = str(item.get("name") or "").lower()
                u = item.get("url")
                if isinstance(u, str) and (name.endswith(".glb") or ".glb" in u.lower()):
                    glb_url = u
                    break
            if not glb_url and items and isinstance(items[0], dict):
                glb_url = items[0].get("url")
            if not glb_url:
                raise RuntimeError(f"Hyper3D Rodin task {task_uuid} returned no download URL: {dl}")
            meta = download_glb(glb_url, out_glb, timeout=min(180.0, float(timeout)))
            print(f"[rodin] Saved validated GLB -> {out_glb} ({meta['bytes']:,} bytes)")
            return out_glb

        wait_s = min(15.0, wait_s + 5.0)
    raise TimeoutError(f"Hyper3D Rodin task {task_uuid} timed out after {timeout}s")


def generate_meshy(
    views: dict[str, ImageInfo],
    out_glb: str,
    *,
    textured: bool = True,
    timeout: int = 600,
) -> str:
    api_key = _env_value(os.environ, "MESHY_API_KEY")
    if not api_key:
        raise RuntimeError("Missing MESHY_API_KEY environment variable")

    plan = build_provider_plan(
        provider="meshy",
        resolved_via="live",
        out_glb=out_glb,
        views=views,
        textured=textured,
        timeout=timeout,
        redact_payload=False,
    )
    auth = f"Bearer {api_key}"
    created = _http_json(
        plan["endpoint"],
        method="POST",
        auth_header=auth,
        content_type="application/json",
        body=json.dumps(plan["payload"]).encode("utf-8"),
        timeout=60.0,
    )
    task_id = created.get("result") or created.get("id")
    if not task_id:
        raise RuntimeError(f"Meshy task submission missing result/id: {created}")
    print(f"[meshy] Task submitted: {task_id} (mode={plan['mode']})")

    poll_url = plan["poll_endpoint"].format(task_id=urllib.parse.quote(str(task_id), safe=""))
    deadline = time.monotonic() + timeout
    while time.monotonic() < deadline:
        time.sleep(5)
        st = _http_json(poll_url, method="GET", auth_header=auth, timeout=30.0)
        status = str(st.get("status") or "").upper()
        if status == "SUCCEEDED":
            model_urls = ((st.get("output") or st).get("model_urls") or {})
            glb_url = model_urls.get("glb")
            if not glb_url:
                raise RuntimeError(f"Meshy task {task_id} succeeded without model_urls.glb: {st}")
            meta = download_glb(glb_url, out_glb, timeout=min(180.0, float(timeout)))
            print(f"[meshy] Saved validated GLB -> {out_glb} ({meta['bytes']:,} bytes)")
            return out_glb
        if status not in ("PENDING", "IN_PROGRESS"):
            raise RuntimeError(f"Meshy task {task_id} ended with status={status!r}: {st}")
    raise TimeoutError(f"Meshy task {task_id} timed out after {timeout}s")


def _import_gradio_client():
    try:
        from gradio_client import Client, handle_file
        return Client, handle_file
    except ImportError as e:
        raise RuntimeError(
            "gradio_client is not installed in this Python environment. "
            "Run HF Spaces providers via: uv run --with gradio_client python3 ..."
        ) from e


def generate_trellis2(
    views: dict[str, ImageInfo],
    out_glb: str,
    *,
    resolution: str = "1024",
    seed: int = 42,
    decimation: int = 120000,
    texture_size: int = 2048,
) -> str:
    token = _get_hf_spaces_token()
    if not token:
        raise RuntimeError(
            "Missing HF_SPACES_TOKEN environment variable for microsoft/TRELLIS.2 "
            "(HF_TOKEN is scoped to huggingface.co only and is NOT valid for *.hf.space)."
        )
    Client, handle_file = _import_gradio_client()

    front_path = views["front"].path
    print(f"[trellis2] Connecting to microsoft/TRELLIS.2 (res={resolution}, tex={texture_size})...")
    client = Client("microsoft/TRELLIS.2", token=token)
    try:
        client.predict(api_name="/start_session")
    except Exception as e:
        print(f"[trellis2] /start_session note: {redact_secrets(str(e))}")

    print(f"[trellis2] Preprocessing image: {front_path}")
    pre = client.predict(input=handle_file(front_path), api_name="/preprocess_image")
    pre_path = _extract_filepath(pre) or front_path

    print("[trellis2] Generating 3D GLB mesh + PBR texture...")
    res = client.predict(
        image=handle_file(pre_path),
        seed=float(seed),
        resolution=str(resolution),
        ss_guidance_strength=7.5,
        ss_guidance_rescale=0.7,
        ss_sampling_steps=12,
        ss_rescale_t=5.0,
        shape_slat_guidance_strength=7.5,
        shape_slat_guidance_rescale=0.5,
        shape_slat_sampling_steps=12,
        shape_slat_rescale_t=3.0,
        tex_slat_guidance_strength=1.0,
        tex_slat_guidance_rescale=0.0,
        tex_slat_sampling_steps=12,
        tex_slat_rescale_t=3.0,
        decimation_target=float(decimation),
        texture_size=float(texture_size),
        api_name="/generate_glb",
    )
    src = _extract_filepath(res)
    if not src:
        raise RuntimeError(f"TRELLIS.2 returned unexpected result (no file path): {res!r}")
    meta = _atomic_copy_validated_glb(src, out_glb)
    print(f"[trellis2] Saved validated GLB -> {out_glb} ({meta['bytes']:,} bytes)")
    return out_glb


def generate_hunyuan3d2mv(
    views: dict[str, ImageInfo],
    out_glb: str,
    *,
    steps: int = 20,
    octree_res: int = 384,
    seed: int = 42,
    textured: bool = True,
) -> str:
    token = _get_hf_spaces_token()
    if not token:
        raise RuntimeError(
            "Missing HF_SPACES_TOKEN environment variable for tencent/Hunyuan3D-2mv "
            "(HF_TOKEN is scoped to huggingface.co only and is NOT valid for *.hf.space)."
        )
    Client, handle_file = _import_gradio_client()

    front_path = views["front"].path
    print(f"[hunyuan3d2mv] Connecting to tencent/Hunyuan3D-2mv (steps={steps}, octree={octree_res}, textured={textured})...")
    client = Client("tencent/Hunyuan3D-2mv", token=token)
    api = "/generation_all" if textured else "/shape_generation"
    # MV_MODE is True on tencent/Hunyuan3D-2mv, so mv_image_front MUST ALWAYS be passed!
    res = client.predict(
        caption=None,
        image=handle_file(front_path),
        mv_image_front=handle_file(front_path),
        mv_image_back=handle_file(views["back"].path) if "back" in views else None,
        mv_image_left=handle_file(views["left"].path) if "left" in views else None,
        mv_image_right=handle_file(views["right"].path) if "right" in views else None,
        steps=float(steps),
        guidance_scale=5.5,
        seed=float(seed),
        octree_resolution=float(octree_res),
        check_box_rembg=True,
        num_chunks=8000,
        randomize_seed=False,
        api_name=api,
    )
    src = None
    if textured and isinstance(res, (list, tuple)) and len(res) >= 2:
        src = _extract_filepath(res[1])
    if not src:
        src = _extract_filepath(res)
    if not src:
        raise RuntimeError(f"Hunyuan3D-2mv returned unexpected result: {res!r}")
    meta = _atomic_copy_validated_glb(src, out_glb)
    print(f"[hunyuan3d2mv] Saved validated GLB -> {out_glb} ({meta['bytes']:,} bytes)")
    return out_glb


def generate_hunyuan3d_part(
    mesh_info: dict[str, Any],
    out_glb: str,
    *,
    part_mode: str = "generate",
    seed: int = 42,
) -> str:
    token = _get_hf_spaces_token()
    if not token:
        raise RuntimeError(
            "Missing HF_SPACES_TOKEN environment variable for tencent/Hunyuan3D-Part "
            "(HF_TOKEN is scoped to huggingface.co only and is NOT valid for *.hf.space)."
        )
    Client, handle_file = _import_gradio_client()

    mesh_path = mesh_info["path"]
    print(f"[hunyuan3d-part] Connecting to tencent/Hunyuan3D-Part (mode={part_mode}, mesh={mesh_path})...")
    client = Client("tencent/Hunyuan3D-Part", token=token)
    seg_res = client.predict(
        mesh_path=handle_file(mesh_path),
        postprocess=True,
        postprocess_threshold=0.95,
        seed=float(seed),
        api_name="/segment",
    )
    src = None
    if part_mode == "generate":
        gen_res = client.predict(
            mesh_path=handle_file(mesh_path),
            seed=float(seed),
            api_name="/generate",
        )
        if isinstance(gen_res, (list, tuple)) and len(gen_res) >= 1:
            src = _extract_filepath(gen_res[0])
        if not src:
            src = _extract_filepath(gen_res)
    if not src:
        if isinstance(seg_res, (list, tuple)) and len(seg_res) >= 1:
            src = _extract_filepath(seg_res[0])
        if not src:
            src = _extract_filepath(seg_res)
    if not src:
        raise RuntimeError("Hunyuan3D-Part returned unexpected result (no output GLB file)")
    meta = _atomic_copy_validated_glb(src, out_glb)
    print(f"[hunyuan3d-part] Saved validated GLB -> {out_glb} ({meta['bytes']:,} bytes)")
    return out_glb


def build_arg_parser() -> argparse.ArgumentParser:
    p = argparse.ArgumentParser(
        description="Generate 3D GLB from reference images via hardened real AI 3D APIs"
    )
    p.add_argument("--provider", choices=PROVIDERS, default="auto")
    p.add_argument("--image", default=None, help="Primary/front reference image (or 3D mesh for hunyuan3d-part)")
    p.add_argument("--front", default=None, help="Front view image path (multi-view / alias for --image)")
    p.add_argument("--back", default=None, help="Optional back view image path")
    p.add_argument("--left", default=None, help="Optional left view image path")
    p.add_argument("--right", default=None, help="Optional right view image path")
    p.add_argument("--mesh", default=None, help="3D mesh path (.glb/.obj/.ply) for hunyuan3d-part")
    p.add_argument("--model-version", choices=TRIPO_MODEL_VERSIONS, default="v3.0-20250812")
    p.add_argument("--tripo-api-version", choices=("v2", "v3"), default="v2")
    p.add_argument(
        "--fal-model",
        type=normalize_fal_model,
        default="fal-ai/trellis-2",
        help=f"fal.ai endpoint model ({', '.join(FAL_MODELS)})",
    )
    p.add_argument("--rodin-tier", choices=RODIN_TIERS, default="Gen-2.5-Medium")
    p.add_argument("--part-mode", choices=("generate", "segment"), default="generate")
    p.add_argument("--out", required=True, help="Output GLB file path")
    p.add_argument(
        "--dry-run",
        action="store_true",
        help="Validate inputs/MIME/routing offline and print redacted JSON plan without network calls",
    )
    p.add_argument("--seed", type=int, default=42)
    p.add_argument("--resolution", choices=("512", "1024", "1536"), default="1024")
    p.add_argument("--textured", action=argparse.BooleanOptionalAction, default=True)
    p.add_argument("--timeout", type=int, default=600)
    return p


def main(argv: list[str] | None = None) -> int:
    parser = build_arg_parser()
    args = parser.parse_args(argv)

    try:
        if args.timeout <= 0:
            raise ValueError(f"--timeout must be >= 1 (got {args.timeout})")

        if args.provider == "auto":
            provider, env_key = resolve_provider(os.environ)
            resolved_via = f"auto:{env_key}"
        else:
            provider = args.provider
            resolved_via = "explicit"

        views: dict[str, ImageInfo] = {}
        mesh_info: dict[str, Any] | None = None

        if provider == "hunyuan3d-part":
            mesh_candidate = args.mesh or args.image
            if not mesh_candidate:
                raise ValueError(
                    "Provider 'hunyuan3d-part' requires an existing 3D mesh (.glb/.obj/.ply) via --mesh or --image."
                )
            mesh_info = validate_mesh_input(mesh_candidate)
        else:
            views = _resolve_views(args.image, args.front, args.back, args.left, args.right)

        if args.dry_run:
            plan = build_provider_plan(
                provider=provider,
                resolved_via=resolved_via,
                out_glb=args.out,
                views=views,
                mesh_info=mesh_info,
                model_version=args.model_version,
                tripo_api_version=args.tripo_api_version,
                fal_model=args.fal_model,
                rodin_tier=args.rodin_tier,
                part_mode=args.part_mode,
                seed=args.seed,
                resolution=args.resolution,
                textured=args.textured,
                timeout=args.timeout,
                env=os.environ,
                redact_payload=True,
            )
            serialized = redact_secrets(json.dumps(plan, indent=2), os.environ)
            print(serialized)
            return 0

        if provider == "tripo":
            generate_tripo(
                views,
                args.out,
                model_version=args.model_version,
                tripo_api_version=args.tripo_api_version,
                seed=args.seed,
                textured=args.textured,
                timeout=args.timeout,
            )
        elif provider == "fal":
            generate_fal(
                views,
                args.out,
                fal_model=args.fal_model,
                rodin_tier=args.rodin_tier,
                seed=args.seed,
                resolution=args.resolution,
                textured=args.textured,
                timeout=args.timeout,
            )
        elif provider == "rodin":
            generate_rodin(
                views,
                args.out,
                rodin_tier=args.rodin_tier,
                seed=args.seed,
                timeout=args.timeout,
            )
        elif provider == "meshy":
            generate_meshy(
                views,
                args.out,
                textured=args.textured,
                timeout=args.timeout,
            )
        elif provider == "trellis2":
            generate_trellis2(
                views,
                args.out,
                resolution=args.resolution,
                seed=args.seed,
            )
        elif provider == "hunyuan3d2mv":
            generate_hunyuan3d2mv(
                views,
                args.out,
                seed=args.seed,
                textured=args.textured,
            )
        elif provider == "hunyuan3d-part":
            assert mesh_info is not None
            generate_hunyuan3d_part(
                mesh_info,
                args.out,
                part_mode=args.part_mode,
                seed=args.seed,
            )
        return 0
    except (ValueError, RuntimeError, TimeoutError, OSError) as e:
        print(f"ERROR: {redact_secrets(str(e), os.environ)}", file=sys.stderr)
        return 2


if __name__ == "__main__":
    sys.exit(main())
