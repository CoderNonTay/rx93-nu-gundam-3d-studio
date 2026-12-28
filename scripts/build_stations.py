#!/usr/bin/env python3
"""
Generate the physically feasible 21-Station Cut-and-Snap ("Cắt Là Lắp Liền + Kệ 2 Tầng")
workflow dataset and embed it cleanly into src/kit_complete.json.

Core ergonomics solved:
1. Never dumps 50-80 unmarked loose parts into a big shared tray.
2. Permanent Tier-1 Hub (G1-G6) keeps the 6 small universal detail/joint runners
   standing upright within arm's reach so they are never dug out of the box repeatedly.
3. 21 tight Micro-Stations (ST-01..ST-21, ~10-15 min each):
   - Each station groups 3-7 tightly coupled steps forming one solid physical sub-unit.
   - Cutting mat uses 1 tiny numbered slot per step (max 3-14 part codes/slot -> 0% mix-up!).
   - Each runner needed by the station is picked up ONCE, cut into the station's step slots,
     and ALL steps in that station are immediately snap-assembled into a solid sub-unit.
   - Optimal station ordering keeps shared runners right on the desk ("GIỮ TRÊN BÀN"),
     minimizing box digging from 271 step-pickups (347 switches) down to 67 box fetches (-75.3% / -80.7%).
"""

import json
from pathlib import Path

KIT_PATH = Path('/home/antigravity/src/kit_complete.json')

HUB_RUNNERS = ['G1', 'G2', 'G3', 'G4', 'G5', 'G6']
HUB_SET = set(HUB_RUNNERS)

PHASE_META = {
    1: {
        'phase': 1,
        'title': 'Giai Đoạn 1 — Thân Trên (Đầu • Ngực • Hai Tay • Vai)',
        'summary': 'Dựng 6 trạm thân trên liên hoàn; giữ nguyên bộ khung A5, A6, A8, E5 từ Cánh Tay sang Giáp Vai rồi hợp thể thân trên ở Bước 3-16.'
    },
    2: {
        'phase': 2,
        'title': 'Giai Đoạn 2 — Thân Dưới (Eo • Đôi Chân • Đại Hợp Thể MS)',
        'summary': 'Hoàn thiện cụm eo trước rồi giữ liên tiếp bộ vỉ chân B1–B4 xuyên suốt 4 trạm chân đến Đại Hợp Thể Mobile Suit (5-14), vứt sạch B2, B3, B4.'
    },
    3: {
        'phase': 3,
        'title': 'Giai Đoạn 3 — Vũ Khí & Backpack (Thứ Tự Trùng Vỉ Tối Ưu)',
        'summary': 'Lắp theo chuỗi Khiên → Súng Trường/Kiếm → Backpack → Bazooka để truyền trực tiếp các vỉ C5 → A7/A9/C4 → D2/E4 ngay trên bàn mà không cần lục hộp.'
    },
    4: {
        'phase': 4,
        'title': 'Giai Đoạn 4 — Dây Chuyền 12 Double Fin Funnel & Đế Action Base',
        'summary': '12 cánh Fin Funnel gồm các chi tiết giống hệt nhau (×12 / ×24) nên cắt dây chuyền siêu nhanh, sau đó dựng đế bát giác Action Base và tổng hợp thể Full-Loadout (12-3).'
    }
}

STATIONS_SPEC = [
    # Phase 1: Thân Trên
    ('ST-01', 1, 'Đầu RX-93 ν Gundam (Lõi Sọ → Mũ Giáp → V-Fin)',
     'Trạm khởi động gọn nhẹ chỉ 13 part chia 3 ô. Cắt xong 3 ô là ráp thành nguyên cụm Đầu hoàn chỉnh ngay.',
     ['1-1', '1-2', '1-3'], False),
    ('ST-02', 1, 'Khung Cột Sống, Buồng Lái & Lồng Ngực',
     'Giữ nguyên A1, A2 vừa dùng từ Trạm 01, chỉ rút thêm A3 và A6 để dựng trọn khung lõi thân trên.',
     ['2-1', '2-2', '2-3', '2-4', '2-5'], False),
    ('ST-03', 1, 'Khớp Vai Kéo Mở, Giáp Ngực Navy & Hốc Vàng',
     'Giữ sẵn A2, A3 trên bàn để đóng kín giáp ngực xanh đen và cặp hốc tản nhiệt vàng.',
     ['2-6', '2-7', '2-8', '2-9', '2-10'], False),
    ('ST-04', 1, 'Khung Xương & Giáp Hai Cánh Tay (×2)',
     'Mỗi ô là 1 cụm khớp đôi (×2) — nhớ tách trái/phải ngay trong ô trước khi bóp khớp.',
     ['3-2', '3-3', '3-4', '3-5', '3-6'], False),
    ('ST-05', 1, 'Cụm Giáp Vai Đa Lớp GK (×2)',
     'Mẹo tối ưu lớn: lắp Giáp Vai ngay sau Cánh Tay để giữ nguyên 4 vỉ A5, A6, A8, E5 trên bàn và vứt sạch vỏ A8 ngay!',
     ['3-12', '3-13', '3-14', '3-15'], False),
    ('ST-06', 1, 'Bao Beam Saber, 4 Cặp Bàn Tay & Hợp Thể Thân Trên (3-16)',
     'Hoàn thiện giáp chuyên biệt cẳng tay Trái/Phải, 4 bộ bàn tay rồi lắp liền Đầu + Ngực + 2 Tay + 2 Vai thành bán thân hoàn chỉnh.',
     ['3-7', '3-8', '3-9', '3-10', '3-11', '3-16'], False),

    # Phase 2: Thân Dưới
    ('ST-07', 2, 'Khung Xương Chậu, Trục Háng & Giáp Háng',
     'Giữ A1 trên bàn, rút thêm A4 để đóng cứng khung hông chịu tải toàn bộ thân trên.',
     ['4-1', '4-2', '4-3', '4-4'], False),
    ('ST-08', 2, '6 Mảng Giáp Váy & Hợp Thể Cụm Eo (4-10)',
     'Cắt riêng từng ô váy sau Phải / Trái để không bao giờ lộn đối xứng, ráp xong vứt sạch vỏ A1!',
     ['4-5', '4-6', '4-7', '4-8', '4-9', '4-10'], False),
    ('ST-09', 2, 'Khớp Gối Kép & Khung/Giáp Đùi (×2)',
     'Giữ sẵn B3, B4 từ Trạm 08, rút thêm B1, B2 mở màn chuỗi 4 trạm chân liền mạch.',
     ['5-1', '5-2', '5-3'], False),
    ('ST-10', 2, 'Xương Ống Chân, Piston & Phản Lực Bắp Chân (×2)',
     'Giữ trọn B2, B3, B4 trên bàn, chỉ rút thêm đúng 1 vỉ A6 để dựng khung chân chịu lực.',
     ['5-4', '5-5', '5-6'], False),
    ('ST-11', 2, 'Giáp Bắp Chân Ngoài & Ống Quyển (×2)',
     'Tiếp tục dùng B2, B4 trên bàn để bọc lớp giáp trắng phân mảng GK sắc nét cho cả hai ống chân.',
     ['5-7', '5-8', '5-9'], False),
    ('ST-12', 2, 'Đôi Bàn Chân, Cổ Chân & Đại Hợp Thể Mobile Suit (5-14)',
     'Lắp xong đôi bàn chân, hợp thể nguyên thân RX-93 đứng vững rồi vứt gọn 3 vỏ lớn B2, B3, B4!',
     ['5-10', '5-11', '5-12', '5-13', '5-14'], False),

    # Phase 3: Vũ Khí & Backpack
    ('ST-13', 3, 'Khung Lõi & Mặt Giáp Trước Khiên GK',
     'Khởi động nhóm vũ khí bằng nửa trước Khiên GK — xong 3 ô vứt ngay 2 vỏ A4 và C3.',
     ['10-1', '10-2', '10-3'], False),
    ('ST-14', 3, 'Pháo Beam, 4 Tên Lửa Chống Hạm & Ngàm Treo Khiên',
     '0 lượt rút hộp! Toàn bộ vỉ C2, C4, C5 đã nằm sẵn trên bàn; ráp xong Khiên hoàn chỉnh và vứt C2, G5.',
     ['10-4', '10-5', '10-6', '10-7'], False),
    ('ST-15', 3, 'Súng Trường Beam Rifle & Kiếm Beam Saber',
     'Giữ C5 từ Khiên sang cắt liền súng trường & chuôi kiếm; xong trạm vứt sạch 3 vỏ A2, C1, G6.',
     ['8-1', '8-2', '8-3', '8-4', '8-5', '8-6', '9-1'], False),
    ('ST-16', 3, 'Khung Lõi Backpack & 2 Buồng Đẩy Động Cơ',
     'Giữ nguyên 3 vỉ A7, A9, C5 vừa cầm từ Beam Rifle, chỉ rút thêm C4; xong trạm vứt A9.',
     ['6-1', '6-2', '6-3', '6-4', '6-5', '6-6'], False),
    ('ST-17', 3, '4 Chuông Vernier, Giá Treo Funnel & Hoàn Thiện Backpack',
     'Giữ A7, C4, C5 trên bàn, lắp đủ 4 chuông phản lực và giá cánh rồi vứt đồng loạt 5 vỏ A5, A6, A7, C4, C5!',
     ['6-7', '6-8', '6-9', '6-10', '6-11', '6-12'], False),
    ('ST-18', 3, 'Nòng, Thân & Băng Đạn New Hyper Bazooka',
     'Giữ sẵn D2, E4 từ Backpack, chỉ rút thêm D1, D3 dựng lõi súng phóng lựu; xong trạm vứt G2.',
     ['7-1', '7-2', '7-3', '7-4'], False),
    ('ST-19', 3, 'Loa Thoát Khí, Nòng Kéo Dài & Ngàm Treo Bazooka',
     '0 lượt rút hộp! Toàn bộ D1, D2, D3, E4 đang sẵn trên bàn — hoàn thiện Bazooka và vứt đồng loạt 5 vỏ D1, D2, D3, G1, G3!',
     ['7-5', '7-6', '7-7', '7-8'], False),

    # Phase 4: 12 Fin Funnel & Base
    ('ST-20', 4, 'Trạm Sạc 6 Khoang & Dây Chuyền 12 Double Fin Funnel',
     'Trạm duy nhất cắt dây chuyền vì các lá cánh & bản lề lặp lại ×12 / ×24 giống hệt nhau (không thể nhầm part). Xong trạm vứt sạch 8 vỏ B1, C6, E1–E6!',
     ['11-1', '11-2', '11-3', '11-4', '11-5', '11-6', '11-7'], True),
    ('ST-21', 4, 'Đế Action Base Bát Giác & Tổng Hợp Thể Full-Loadout (12-3)',
     'Giữ F2 trên bàn, dựng đế trưng bày chịu lực, treo trọn 12 cánh Thiên Thần + vũ khí và dọn sạch 5 vỏ cuối cùng!',
     ['12-1', '12-2', '12-3'], False),
]


def main():
    data = json.loads(KIT_PATH.read_text(encoding='utf-8'))

    step_lookup = {}
    for sec in data['sections']:
        for st in sec['steps']:
            step_lookup[st['step']] = (sec, st)

    # Verify lossless 96 steps
    all_steps = [sid for spec in STATIONS_SPEC for sid in spec[4]]
    assert len(all_steps) == 96, f'Expected 96 steps, got {len(all_steps)}'
    assert len(set(all_steps)) == 96, 'Duplicate step found in STATIONS_SPEC'
    assert set(all_steps) == set(step_lookup.keys()), 'Step set mismatch with kit_complete.json'

    # Find last station index for each runner (for accurate retirement badges)
    last_station_for_runner = {}
    runner_station_count = {r: 0 for r in data['runners']}
    runner_box_fetches = {r: 0 for r in data['runners']}

    for idx, spec in enumerate(STATIONS_SPEC):
        used = {p[0] for sid in spec[4] for p in step_lookup[sid][1]['parts']}
        for r in used:
            last_station_for_runner[r] = idx

    assert len(last_station_for_runner) == 37, f'Expected 37 runners, got {len(last_station_for_runner)}'

    prev_desk = set()
    hub_fetched = set()
    total_station_pickups = 0
    total_box_fetches = 0
    total_pcs_check = 0
    max_non_line_slot_codes = 0
    max_non_line_slot_pcs = 0

    stations_out = []
    for idx, (st_id, phase, title, summary, step_ids, is_assembly_line) in enumerate(STATIONS_SPEC):
        # Gather step slots & runner cut lists
        step_slots = []
        by_runner = {}
        sec_ids = []
        total_pcs = 0
        distinct_codes = 0

        for sid in step_ids:
            sec, st = step_lookup[sid]
            if sec['id'] not in sec_ids:
                sec_ids.append(sec['id'])
            slot_pcs = sum(p[2] for p in st['parts'])
            total_pcs += slot_pcs
            distinct_codes += len(st['parts'])
            if not is_assembly_line:
                max_non_line_slot_codes = max(max_non_line_slot_codes, len(st['parts']))
                max_non_line_slot_pcs = max(max_non_line_slot_pcs, slot_pcs)

            step_slots.append({
                'step': sid,
                'secId': sec['id'],
                'secCode': sec['code'],
                'title': st['title'],
                'qtyMult': st.get('qtyMult', ''),
                'isCombineStep': bool(st.get('isCombineStep', False)),
                'lr_warning': bool(st.get('lr_warning', False)),
                'partCodesCount': len(st['parts']),
                'totalPcs': slot_pcs,
                'parts': [{'r': p[0], 'num': p[1], 'qty': p[2]} for p in st['parts']],
            })

            for r, num, qty in st['parts']:
                by_runner.setdefault(r, []).append({'num': num, 'qty': qty, 'step': sid})

        total_pcs_check += total_pcs
        used_runners = sorted(by_runner.keys())
        total_station_pickups += len(used_runners)

        non_hub = [r for r in used_runners if r not in HUB_SET]
        hub_used = [r for r in used_runners if r in HUB_SET]
        carryover = [r for r in non_hub if r in prev_desk]
        fetch_non_hub = [r for r in non_hub if r not in prev_desk]
        fetch_hub = [r for r in hub_used if r not in hub_fetched]

        for r in used_runners:
            runner_station_count[r] += 1
        for r in fetch_non_hub + fetch_hub:
            runner_box_fetches[r] += 1

        hub_fetched.update(fetch_hub)
        box_fetches_here = len(fetch_non_hub) + len(fetch_hub)
        total_box_fetches += box_fetches_here

        retire_here = [r for r in used_runners if last_station_for_runner[r] == idx]
        prev_desk = {r for r in non_hub if last_station_for_runner[r] > idx}

        # Order runner cut list intuitively: Carryover -> Fetch from Box -> Hub (G1-G6)
        ordered_runners = carryover + fetch_non_hub + hub_used
        runner_cut_list = []
        for r in ordered_runners:
            rm = data['runners'].get(r, {'name': r, 'color': '#cbd5e1'})
            cuts = by_runner[r]
            source = 'hub' if r in HUB_SET else ('carryover' if r in carryover else 'box')
            runner_cut_list.append({
                'runner': r,
                'runnerName': rm['name'],
                'color': rm['color'],
                'source': source,  # 'carryover' | 'box' | 'hub'
                'isFirstHubFetch': r in fetch_hub,
                'isRetire': r in retire_here,
                'totalCut': sum(c['qty'] for c in cuts),
                'distinctCodes': len(cuts),
                'cuts': cuts,
            })

        # Estimate realistic build time (minutes)
        est_min = 25 if is_assembly_line else max(6, min(18, round(len(step_ids) * 2.5 + distinct_codes * 0.25)))

        stations_out.append({
            'id': st_id,
            'stationNumber': idx + 1,
            'phase': phase,
            'phaseTitle': PHASE_META[phase]['title'],
            'secIds': sec_ids,
            'title': title,
            'summary': summary,
            'steps': step_ids,
            'stepSlots': step_slots,
            'runnersNeeded': used_runners,
            'carryoverRunners': carryover,
            'fetchFromBoxRunners': fetch_non_hub,
            'fetchHubFirstRunners': fetch_hub,
            'hubRunners': hub_used,
            'retireRunners': retire_here,
            'runnerCutList': runner_cut_list,
            'totalPcs': total_pcs,
            'distinctCodes': distinct_codes,
            'estMinutes': est_min,
            'isAssemblyLine': is_assembly_line,
            'boxFetches': box_fetches_here,
        })

    assert total_pcs_check == 1037, f'Expected 1037 pcs, got {total_pcs_check}'

    # Build runner lifecycle lookup (retire station number & box fetches)
    runner_station_lifecycle = {}
    for r in sorted(data['runners'].keys()):
        st_idx = last_station_for_runner[r]
        st_obj = stations_out[st_idx]
        first_idx = next(i for i, s in enumerate(stations_out) if r in s['runnersNeeded'])
        runner_station_lifecycle[r] = {
            'isHub': r in HUB_SET,
            'firstStation': first_idx + 1,
            'retireStation': st_idx + 1,
            'retireStationId': st_obj['id'],
            'retirePhase': st_obj['phase'],
            'stationPickups': runner_station_count[r],
            'boxFetches': runner_box_fetches[r],
        }

    orig_switches = data.get('metrics', {}).get('origRunnerSwitches', 347)
    orig_step_pickups = data.get('metrics', {}).get('origStepPickups', 271)

    data['stationWorkflow'] = {
        'hubRunners': HUB_RUNNERS,
        'phases': [PHASE_META[i] for i in (1, 2, 3, 4)],
        'stats': {
            'totalStations': len(stations_out),
            'totalSteps': 96,
            'totalPieces': total_pcs_check,
            'totalRunners': 37,
            'origSwitches': orig_switches,
            'origStepPickups': orig_step_pickups,
            'stationRunnerPickups': total_station_pickups,
            'stationBoxFetches': total_box_fetches,
            'reductionPickupsVsSwitchesPct': round((1 - total_station_pickups / orig_switches) * 100, 1),
            'reductionBoxVsStepPickupsPct': round((1 - total_box_fetches / orig_step_pickups) * 100, 1),
            'reductionBoxVsSwitchesPct': round((1 - total_box_fetches / orig_switches) * 100, 1),
            'maxNonLineSlotCodes': max_non_line_slot_codes,
            'maxNonLineSlotPcs': max_non_line_slot_pcs,
        },
        'runnerLifecycle': runner_station_lifecycle,
        'stations': stations_out,
    }

    KIT_PATH.write_text(json.dumps(data, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    print('SUCCESS! Wrote stationWorkflow into src/kit_complete.json:')
    print(json.dumps(data['stationWorkflow']['stats'], indent=2))


if __name__ == '__main__':
    main()
