#!/usr/bin/env python3
"""
Compute the dependency-valid, minimum-runner-swap 96-step sequence (`stepWorkflow`)
and embed it losslessly into src/kit_complete.json so Sách 2D and Xưởng 3D share
the EXACT SAME 96-step 1-to-1 order!

Core ergonomics:
- Every step is 1 self-contained cut-and-snap unit (zero confusing multi-step trays!).
- Maximizes consecutive-step runner continuity: if Step #k uses Runner A3, Step #(k+1)
  keeps holding A3 whenever physically valid until A3 is retired!
- Uses a 5-runner active desk tray model ("Đang cầm từ bước trước" + "Nằm sẵn trên bàn")
  so box digging drops dramatically while keeping Sách 2D dead simple to read.
"""

import json
import itertools
from pathlib import Path

KIT_PATH = Path('/home/antigravity/src/kit_complete.json')

# Physical sub-assembly chains (each chain's internal steps stay strictly sequential)
# Within each era, independent chains can be permuted freely to maximize runner continuity!
ERA_SPECS = [
    # Era 1: Head & Torso (1-1..1-3 -> 2-1..2-10)
    ('Giai Đoạn 1: Đầu & Thân Trên (Ngực • Hai Tay • Vai)', [
        # Fixed prefix: Head -> Torso (keeps A1, A2 right from Head into Torso!)
        [['1-1', '1-2', '1-3']],
        [['2-1', '2-2', '2-3', '2-4', '2-5', '2-6', '2-7', '2-8', '2-9', '2-10']],
        # Independent arm/shoulder/hand branches before 3-10 & 3-16
        [
            ['3-2', '3-3', '3-4', '3-5', '3-6'],
            ['3-12', '3-13', '3-14', '3-15'],
            ['3-7', '3-8'],
            ['3-9'],
            ['3-11'],
        ],
        [['3-10', '3-16']],
    ]),
    # Era 2: Waist & Legs (4-1..4-10 -> 5-1..5-14)
    ('Giai Đoạn 2: Eo, Đôi Chân & Đại Hợp Thể Mobile Suit', [
        [['4-1', '4-2', '4-3', '4-4']],
        # Independent waist skirt sets before 4-10 combine
        [
            ['4-5', '4-6', '4-7'],
            ['4-8'],
            ['4-9'],
        ],
        [['4-10']],
        # Legs + Feet before 5-14 combine
        [
            ['5-1', '5-2', '5-3', '5-4', '5-5', '5-6', '5-7', '5-8', '5-9'],
            ['5-10', '5-11', '5-12', '5-13'],
        ],
        [['5-14']],
    ]),
    # Era 3: Completely Independent Weapons, Shield & Backpack before final docking!
    ('Giai Đoạn 3: Vũ Khí, Khiên GK & Backpack (Chuỗi Trùng Vỉ)', [
        [
            ['6-1', '6-2', '6-3', '6-4', '6-5', '6-6', '6-7', '6-8', '6-9', '6-10', '6-11', '6-12'],
            ['7-1', '7-2', '7-3', '7-4', '7-5', '7-6', '7-7', '7-8'],
            ['8-1', '8-2', '8-3', '8-4', '8-5', '8-6'],
            ['9-1'],
            ['10-1', '10-2', '10-3', '10-4', '10-5', '10-6', '10-7'],
        ],
    ]),
    # Era 4: 12 Double Fin Funnel & Action Base Full-Loadout
    ('Giai Đoạn 4: 12 Double Fin Funnel & Đế Action Base', [
        [
            ['11-1', '11-2', '11-3', '11-4', '11-5', '11-6', '11-7'],
            ['12-1'],
        ],
        [['12-2', '12-3']],
    ]),
]


def evaluate_order(step_ids, step_runners):
    """Score a 96-step ordering: lower box_fetches and lower immediate_swaps is better."""
    last_idx = {}
    for i, sid in enumerate(step_ids):
        for r in step_runners[sid]:
            last_idx[r] = i

    prev_runners = set()
    desk_lru = []  # Up to 6 active runners kept right beside the cutting mat
    direct_keep = 0
    desk_hits = 0
    box_fetches = 0

    for i, sid in enumerate(step_ids):
        rs = step_runners[sid]
        for r in rs:
            if r in prev_runners:
                direct_keep += 1
            elif r in desk_lru:
                desk_hits += 1
            else:
                box_fetches += 1

        # Update desk LRU (keep non-retired runners recently used)
        for r in rs:
            if r in desk_lru:
                desk_lru.remove(r)
            if last_idx[r] > i:
                desk_lru.insert(0, r)
        # Drop any retired runners and keep top 6 active runners on desk
        desk_lru = [r for r in desk_lru if last_idx[r] > i][:6]
        if rs:
            prev_runners = {r for r in rs if last_idx[r] > i}

    # Primary objective: minimize box_fetches, secondary: maximize direct consecutive keep!
    return (box_fetches * 10 - direct_keep * 3 - desk_hits, box_fetches, direct_keep, desk_hits)


def optimize_era_order(step_runners):
    """Exact permutation search within each independent branch group."""
    best_prefix = []
    for _era_title, groups in ERA_SPECS:
        for grp in groups:
            if len(grp) == 1:
                best_prefix.extend(grp[0])
            else:
                best_perm = None
                best_score = None
                for perm in itertools.permutations(grp):
                    cand = best_prefix + [sid for chain in perm for sid in chain]
                    sc = evaluate_order(cand, step_runners)[0]
                    if best_score is None or sc < best_score:
                        best_score = sc
                        best_perm = perm
                for chain in best_perm:
                    best_prefix.extend(chain)
    return best_prefix


def main():
    data = json.loads(KIT_PATH.read_text(encoding='utf-8'))
    step_lookup = {}
    orig_order = []
    step_runners = {}

    for sec in data['sections']:
        for st in sec['steps']:
            sid = st['step']
            step_lookup[sid] = (sec, st)
            orig_order.append(sid)
            step_runners[sid] = sorted({p[0] for p in st['parts']})

    opt_order = optimize_era_order(step_runners)
    assert len(opt_order) == 96, f'Expected 96 steps, got {len(opt_order)}'
    assert set(opt_order) == set(orig_order), 'Optimized order mismatch!'

    _, orig_box, orig_keep, orig_desk = evaluate_order(orig_order, step_runners)
    _, opt_box, opt_keep, opt_desk = evaluate_order(opt_order, step_runners)

    # Also compute exact step-by-step metadata for Sách 2D (96 steps 1-to-1 with 3D!)
    last_idx = {}
    for i, sid in enumerate(opt_order):
        for r in step_runners[sid]:
            last_idx[r] = i

    prev_runners = set()
    desk_lru = []
    steps_out = []
    total_pcs = 0
    total_runner_uses = 0

    for i, sid in enumerate(opt_order):
        sec, st = step_lookup[sid]
        by_r = {}
        for r, num, qty in st['parts']:
            by_r.setdefault(r, []).append({'num': num, 'qty': qty})
            total_pcs += qty

        used = sorted(by_r.keys())
        total_runner_uses += len(used)
        keep_now = [r for r in used if r in prev_runners]
        desk_now = [r for r in used if r not in prev_runners and r in desk_lru]
        pick_now = [r for r in used if r not in prev_runners and r not in desk_lru]
        retire_now = [r for r in used if last_idx[r] == i]

        ordered_r = keep_now + desk_now + pick_now
        runners_breakdown = []
        for r in ordered_r:
            rm = data['runners'].get(r, {'name': r, 'color': '#cbd5e1'})
            status = 'keep' if r in keep_now else ('desk' if r in desk_now else 'pick')
            parts_list = by_r[r]
            runners_breakdown.append({
                'runner': r,
                'runnerName': rm['name'],
                'color': rm['color'],
                'status': status,  # 'keep' (vừa cầm bước trước) | 'desk' (sẵn trên bàn) | 'pick' (lấy từ hộp)
                'isRetire': r in retire_now,
                'totalCut': sum(p['qty'] for p in parts_list),
                'parts': parts_list,
            })

        # Update desk LRU
        for r in used:
            if r in desk_lru:
                desk_lru.remove(r)
            if last_idx[r] > i:
                desk_lru.insert(0, r)
        desk_lru = [r for r in desk_lru if last_idx[r] > i][:6]
        if used:
            prev_runners = {r for r in used if last_idx[r] > i}

        # Find era index
        era_num = 1
        if sec['id'] in (4, 5):
            era_num = 2
        elif sec['id'] in (6, 7, 8, 9, 10):
            era_num = 3
        elif sec['id'] in (11, 12):
            era_num = 4

        steps_out.append({
            'seq': i + 1,
            'step': sid,
            'secId': sec['id'],
            'secCode': sec['code'],
            'secTitle': sec.get('title') or sec.get('name') or sec['code'],
            'era': era_num,
            'title': st['title'],
            'totalPcs': sum(p[2] for p in st['parts']),
            'isCombineStep': bool(st.get('isCombineStep', False)),
            'keepRunners': keep_now,
            'deskRunners': desk_now,
            'pickRunners': pick_now,
            'retireRunners': retire_now,
            'runnersBreakdown': runners_breakdown,
        })

    assert total_pcs == 1037, f'Piece count mismatch: {total_pcs}'

    # Compute naive step-by-step box fetches (without optimization or desk continuity)
    naive_fetches = total_runner_uses  # 271 total runner uses across 96 steps

    data['stepWorkflow'] = {
        'order': opt_order,
        'eras': [
            {'era': 1, 'title': ERA_SPECS[0][0]},
            {'era': 2, 'title': ERA_SPECS[1][0]},
            {'era': 3, 'title': ERA_SPECS[2][0]},
            {'era': 4, 'title': ERA_SPECS[3][0]},
        ],
        'stats': {
            'totalSteps': 96,
            'totalPieces': total_pcs,
            'totalRunners': 37,
            'totalRunnerUses': total_runner_uses,
            'origBoxFetches': orig_box,
            'optBoxFetches': opt_box,
            'directKeepHits': opt_keep,
            'deskReuseHits': opt_desk,
            'reusedTotal': opt_keep + opt_desk,
            'reductionVsNaivePct': round((1 - opt_box / naive_fetches) * 100, 1),
            'savedVsOrigOrder': orig_box - opt_box,
        },
        'steps': steps_out,
    }

    KIT_PATH.write_text(json.dumps(data, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    print('=== 96-STEP CONTINUITY OPTIMIZATION RESULTS ===')
    print(f'Naive runner uses across 96 steps: {naive_fetches}')
    print(f'Original order (6-runner desk):    {orig_box} box fetches | {orig_keep} direct keeps | {orig_desk} desk hits')
    print(f'Optimized order (6-runner desk):   {opt_box} box fetches | {opt_keep} direct keeps | {opt_desk} desk hits')
    print(f'Reduction vs naive:                {data["stepWorkflow"]["stats"]["reductionVsNaivePct"]}%')
    # Show chain order preview
    sec_seq = []
    for sid in opt_order:
        s = sid.split('-')[0]
        if not sec_seq or sec_seq[-1] != s:
            sec_seq.append(s)
    print('Section traversal order:', ' -> '.join(sec_seq))


if __name__ == '__main__':
    main()
