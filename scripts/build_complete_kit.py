#!/usr/bin/env python3
"""
RX-93 ν Gundam (Double Fin Funnel Custom Ver.) — 100% Lossless Complete Kit Builder
Generates `/home/antigravity/src/kit_complete.json` containing:
  - All 12 sections & all 96 authentic numbered manual steps (ZERO merged/skipped steps)
  - Exact microSteps (① → ② → ③) verified against original printed manual pages
  - Complete 37-runner metadata & 4-wave straggler-retirement metadata
  - Re-Engineered Runner-First Instruction Book (`newBook`) with 4 Chapters,
    optimal runner pickup ordering, tray drops, straggler pre-cuts, immediate
    same-runner/wave sub-assemblies, and unlockedStepsNow per pickup.
"""

import json
import os
from collections import Counter, defaultdict

KIT_NAME = "RX-93 ν Gundam (Double Fin Funnel Custom Ver.)"

RUNNERS = {
    "A1": {"color": "#f1f5f9", "name": "Trắng Giáp Chính", "mat": "armor"},
    "A2": {"color": "#1e293b", "name": "Xanh Đen Ngực", "mat": "navy"},
    "A3": {"color": "#64748b", "name": "Xám Khung Thân", "mat": "frame"},
    "A4": {"color": "#233047", "name": "Xanh Đen Eo", "mat": "navy"},
    "A5": {"color": "#cbd5e1", "name": "Xám Sáng Phân Mảng", "mat": "armor"},
    "A6": {"color": "#2c3a52", "name": "Xanh Đậm Viền Vai", "mat": "navy"},
    "A7": {"color": "#1b2538", "name": "Xanh Đen Backpack", "mat": "navy"},
    "A8": {"color": "#475569", "name": "Gunmetal Khung Tay", "mat": "frame"},
    "A9": {"color": "#3f4957", "name": "Gunmetal Bàn Tay", "mat": "frame"},
    "B1": {"color": "#f3f6fa", "name": "Trắng Giáp Chân", "mat": "armor"},
    "B2": {"color": "#d5dde7", "name": "Xám Lạnh Giáp Đùi", "mat": "armor"},
    "B3": {"color": "#4b5563", "name": "Gunmetal Khung Chân", "mat": "frame"},
    "B4": {"color": "#1f2a3d", "name": "Xanh Đen Bàn Chân", "mat": "navy"},
    "C1": {"color": "#434c59", "name": "Gunmetal Thân Súng", "mat": "frame"},
    "C2": {"color": "#f1f5f9", "name": "Trắng Mặt Khiên", "mat": "armor"},
    "C3": {"color": "#1e293b", "name": "Xanh Đen Giữa Khiên", "mat": "navy"},
    "C4": {"color": "#24324a", "name": "Xanh Đen Hốc Đẩy", "mat": "navy"},
    "C5": {"color": "#586374", "name": "Xám Chi Tiết Vũ Khí", "mat": "frame"},
    "C6": {"color": "#525b69", "name": "Xám Khớp Vòng & Đế", "mat": "frame"},
    "D1": {"color": "#424a57", "name": "Xám Đậm Thân Bazooka", "mat": "frame"},
    "D2": {"color": "#e5eaf0", "name": "Trắng Nòng Bazooka", "mat": "armor"},
    "D3": {"color": "#373f4b", "name": "Gunmetal Ống Phóng", "mat": "frame"},
    "E1": {"color": "#38414e", "name": "Xám Lõi Fin Funnel", "mat": "frame"},
    "E2": {"color": "#f4f7fb", "name": "Trắng Cánh Fin Funnel", "mat": "armor"},
    "E3": {"color": "#555f6e", "name": "Xám Bản Lề Funnel", "mat": "frame"},
    "E4": {"color": "#eab308", "name": "Vàng Cam Lõi Đẩy", "mat": "gold"},
    "E5": {"color": "#f59e0b", "name": "Vàng Giáp Phản Lực", "mat": "gold"},
    "E6": {"color": "#333b47", "name": "Đen Khóa Đầu Funnel", "mat": "frame"},
    "F1": {"color": "#272e38", "name": "Đen Trụ Action Base", "mat": "navy"},
    "F2": {"color": "#323a46", "name": "Đen Tay Đỡ Đế", "mat": "navy"},
    "F3": {"color": "#7dd3fc", "name": "Trong Suốt Thanh Bay", "mat": "clear_cyan"},
    "G1": {"color": "#facc15", "name": "Vàng V-Fin & Khe Gió", "mat": "gold"},
    "G2": {"color": "#94a3b8", "name": "Bạc Kim Loại Vernier", "mat": "metal"},
    "G3": {"color": "#52525b", "name": "Xám Khớp Trục Chịu Lực", "mat": "frame"},
    "G4": {"color": "#64748b", "name": "Xám Khớp Cầu & Kẹp", "mat": "frame"},
    "G5": {"color": "#10b981", "name": "Xanh Lục Psycho/Mắt", "mat": "clear_green"},
    "G6": {"color": "#ec4899", "name": "Hồng Trong Beam Saber", "mat": "clear_pink"},
}

WAVES = [
    {
        "wave": 1,
        "code": "WAVE-1",
        "title": "Đợt 1: Cắt Gom Cụm Thân Trên & Eo (Đầu + Ngực + 2 Tay/Vai + Eo)",
        "trays": [
            "Khay 1: Đầu",
            "Khay 2: Ngực",
            "Khay 3L/3R: Tay & Vai",
            "Khay 4: Eo & Váy",
            "Túi Phụ: Part Lẻ Đợt Sau",
        ],
        "retire": ["A1", "A2", "A3", "A4", "A8", "A9", "G6"],
        "stragglers": [
            {"runner": "A2", "parts": "A2⑰, A2⑱ (2 part)", "dest": "Túi Súng Rifle (Sec 8)"},
            {"runner": "A3", "parts": "A3⑤ (1 part)", "dest": "Túi Đế Action Base (Sec 12)"},
            {"runner": "A4", "parts": "A4⑭ (1 part)", "dest": "Túi Khiên (Sec 10)"},
            {"runner": "A9", "parts": "A9⑨, A9⑩ (2 part)", "dest": "Túi Backpack & Rifle (Sec 6, 8)"},
            {"runner": "G6", "parts": "G6① lưỡi kiếm (1 part)", "dest": "Túi Vũ Khí (Sec 9)"},
        ],
        "summary": "Cầm mỗi runner đúng 1 lần theo thứ tự mở khóa Đầu → Ngực → Eo → 2 Tay/Vai, phân vào 4 khay bộ phận. Cắt luôn 7 part lẻ cuối khung bỏ sang Túi Phụ để VỨT NGAY 7 VỎ RUNNER LỚN (A1, A2, A3, A4, A8, A9, G6)!",
    },
    {
        "wave": 2,
        "code": "WAVE-2",
        "title": "Đợt 2: Cắt Gom Đôi Chân & Hợp Thể Mobile Suit (Legs & Feet ×2)",
        "trays": [
            "Khay 5L/5R: Đôi Chân",
            "Túi Phụ: Part Lẻ Đợt Sau",
        ],
        "retire": ["A6", "B1", "B2", "B3", "B4"],
        "stragglers": [
            {"runner": "A6", "parts": "A6⑬ ×2 (2 part)", "dest": "Túi Backpack (Sec 6)"},
            {"runner": "B1", "parts": "B1⑤ ×2, B1⑬ ×2 (4 part)", "dest": "Túi Giá Đỡ Funnel (Sec 11)"},
        ],
        "summary": "Chỉ đụng đúng 10 runner chân (B3, B2, B1, G5, B4, G2, A6, E5, G1, G4). Chia đều 2 khay Chân Trái / Chân Phải. Cắt luôn 6 part lẻ trên A6 & B1 để VỨT SẠCH 5 VỎ RUNNER (A6, B1, B2, B3, B4) — xong đợt này RX-93 ν Gundam đứng hoàn chỉnh!",
    },
    {
        "wave": 3,
        "code": "WAVE-3",
        "title": "Đợt 3: Cắt Gom Backpack & Kho Vũ Khí (Bazooka + Rifle + Saber + Khiên)",
        "trays": [
            "Khay 6: Backpack",
            "Khay 7: Bazooka",
            "Khay 8-9: Rifle & Saber",
            "Khay 10: Khiên",
        ],
        "retire": ["A5", "A7", "C1", "C2", "C3", "C4", "C5", "D1", "D2", "D3", "G1", "G2", "G3", "G5"],
        "stragglers": [],
        "summary": "Không cần đụng lại A2, A4, A6, A9, G6 vì part lẻ đã nằm sẵn trong Túi Phụ! Cắt gọn 16 runner theo dây chuyền Backpack → Bazooka → Rifle & Saber → Khiên, VỨT THÊM 14 VỎ RUNNER — bàn làm việc trống tới 70%!",
    },
    {
        "wave": 4,
        "code": "WAVE-4",
        "title": "Đợt 4: Dây Chuyền Công Nghiệp 12 Thanh Double Fin Funnel & Đế Action Base",
        "trays": [
            "Khay 11: 12 Fin Funnel",
            "Khay 12: Action Base",
        ],
        "retire": ["C6", "E1", "E2", "E3", "E4", "E5", "E6", "F1", "F2", "F3", "G4"],
        "stragglers": [],
        "summary": "Không cần đụng lại A3, B1 vì đã cắt sẵn! Cắt sạch 11 vỏ runner cuối cùng (C6, E1→E6, F1→F3, G4) rồi trải 24 lõi E1① ra bàn lắp dây chuyền hàng loạt nhanh gấp 3 lần và hoàn tất Full-Loadout!",
    },
]

SECTION_TRAY_MAP = {
    1: "Khay 1: Đầu",
    2: "Khay 2: Ngực",
    3: "Khay 3L/3R: Tay & Vai",
    4: "Khay 4: Eo & Váy",
    5: "Khay 5L/5R: Đôi Chân",
    6: "Khay 6: Backpack",
    7: "Khay 7: Bazooka",
    8: "Khay 8-9: Rifle & Saber",
    9: "Khay 8-9: Rifle & Saber",
    10: "Khay 10: Khiên",
    11: "Khay 11: 12 Fin Funnel",
    12: "Khay 12: Action Base",
}

STRAGGLER_TRAY = "Túi Phụ: Part Lẻ Đợt Sau"


def ms(order, label, parts):
    return {"order": order, "label": label, "parts": [[r, p, q] for (r, p, q) in parts]}


def make_step(
    step,
    title,
    pageKey,
    diagramKind,
    desc,
    microSteps,
    qtyMult="",
    lr_warning=False,
    isCombineStep=False,
    axis=None,
    prereqSteps=None,
):
    """Build step object and derive exact canonical `parts` from `microSteps` (100% lossless)."""
    if axis is None:
        axis = [0, 1, 0]
    # Preserve order of first appearance while aggregating duplicate (runner, num) across microSteps
    part_order = []
    part_counts = {}
    for m in microSteps:
        for r, p, q in m["parts"]:
            key = (r, str(p))
            if key not in part_counts:
                part_order.append(key)
                part_counts[key] = 0
            part_counts[key] += q
    parts = [[r, p, part_counts[(r, p)]] for (r, p) in part_order]
    obj = {
        "step": step,
        "title": title,
        "qtyMult": qtyMult,
        "lr_warning": lr_warning,
        "isCombineStep": isCombineStep,
        "pageKey": pageKey,
        "desc": desc,
        "diagramKind": diagramKind,
        "axis": axis,
        "microSteps": microSteps,
        "parts": parts,
    }
    if prereqSteps:
        obj["prereqSteps"] = prereqSteps
    return obj


# ==============================================================================
# ALL 12 SECTIONS & ALL 96 AUTHENTIC NUMBERED MANUAL STEPS (100% VERIFIED)
# ==============================================================================
SECTIONS = [
    # --------------------------------------------------------------------------
    # SECTION 1: HEAD (3 steps: 1-1 .. 1-3)
    # --------------------------------------------------------------------------
    {
        "id": 1,
        "code": "SEC-01",
        "name": "Đầu (Head Unit)",
        "wave": 1,
        "zone": "head",
        "declared_runners": ["A1", "A2", "C3", "G1", "G3", "G5", "G6"],
        "steps": [
            make_step(
                "1-1",
                "Lõi sọ độc lập & cụm khuôn mặt cảm biến kép",
                "sec1",
                "head_core",
                "Ghép cảm biến sau G6④ vào lõi mắt xanh G5⑥ (dán decal mắt 181), ốp mặt nạ trắng A1⑦ tạo cụm mặt; đồng thời kẹp 2 nửa lõi sọ A2⑦ & A2⑥ ôm quanh vòng trán chữ U C3⑧ tạo lõi đầu độc lập (chưa gắn vỏ mũ).",
                [
                    ms(1, "Bước ①: Ghép cảm biến sau G6④ vào lõi mắt G5⑥ (dán decal mắt 181)", [("G6", "4", 1), ("G5", "6", 1)]),
                    ms(2, "Bước ②: Ốp mặt nạ trắng A1⑦ vào mặt trước G5⑥ tạo cụm khuôn mặt độc lập", [("A1", "7", 1)]),
                    ms(3, "Bước ③: Kẹp 2 nửa lõi sọ A2⑦ (trái) và A2⑥ (phải) ôm quanh vòng trán chữ U C3⑧ tạo lõi đầu độc lập (chưa có vỏ mũ!)", [("A2", "7", 1), ("C3", "8", 1), ("A2", "6", 1)]),
                ],
                axis=[0, 0, 1],
            ),
            make_step(
                "1-2",
                "Vỏ mũ giáp trái/phải, kính camera đỉnh & khớp cổ bi",
                "sec1",
                "head_shell",
                "Đặt kính camera đỉnh G6⑧ lên nửa vỏ mũ trái A1⑬, đưa cụm mặt và lõi sọ 1-1 vào khoang trong, lắp khớp cầu cổ G3③ từ đáy lên rồi đóng nửa vỏ mũ phải A1⑭ khóa kín vỏ đầu.",
                [
                    ms(1, "Bước ①: Đặt cụm kính camera đỉnh G6⑧ vào rãnh trên nửa vỏ mũ trái A1⑬", [("G6", "8", 1), ("A1", "13", 1)]),
                    ms(2, "Bước ②: Đưa cụm mặt 1-1 từ dưới lên và lồng lõi sọ 1-1 vào khoang trong A1⑬", []),
                    ms(3, "Bước ③: Lắp khớp cổ bi G3③ từ đáy lên rồi đóng nửa vỏ mũ phải A1⑭ khóa kín vỏ đầu!", [("G3", "3", 1), ("A1", "14", 1)]),
                ],
                axis=[0, 1, 0],
                prereqSteps=["1-1"],
            ),
            make_step(
                "1-3",
                "Sừng V-Fin vàng 4 lưỡi, khóa trán & nắp sống đỉnh đầu",
                "sec1",
                "head_vfin",
                "Dán decal cảm biến 179/180; gắn sừng V-Fin vàng 4 lưỡi G1㉖ vào rãnh trán, chốt viên khóa hình thoi A2⑤ rồi đậy nắp đỉnh mào A1⑨ khóa sống đầu hoàn chỉnh.",
                [
                    ms(1, "Bước ①: Dán decal 179/180; gắn sừng vàng 4 lưỡi G1㉖ vào rãnh trán", [("G1", "26", 1)]),
                    ms(2, "Bước ②: Chốt viên khóa trán hình thoi A2⑤ xuyên qua lỗ giữa V-Fin", [("A2", "5", 1)]),
                    ms(3, "Bước ③: Đậy nắp đỉnh mào A1⑨ từ trên xuống khóa sống đầu", [("A1", "9", 1)]),
                ],
                axis=[0, 0.4, 1],
                prereqSteps=["1-2"],
            ),
        ],
    },
    # --------------------------------------------------------------------------
    # SECTION 2: TORSO (10 steps: 2-1 .. 2-10)
    # --------------------------------------------------------------------------
    {
        "id": 2,
        "code": "SEC-02",
        "name": "Ngực & Thân Trên (Chest & Torso)",
        "wave": 1,
        "zone": "torso",
        "declared_runners": ["A1", "A2", "A3", "A6", "C3", "G1", "G3", "G4", "G5", "G6"],
        "steps": [
            make_step(
                "2-1",
                "Trục khớp bụng cầu & khung cột sống lưng",
                "sec2_01_03",
                "torso_spine",
                "Lắp chốt A3㉔ vào trụ khớp cầu G3⑦ rồi khóa vào bệ bụng A1⑧ + nắp A3㉓; song song ghép hai nửa khung cột sống A3⑯ và A3⑮ qua 2 thanh chốt ngang A3⑧ ×2.",
                [
                    ms(1, "Bước ①: Luồn chốt A3㉔ xuyên ngang trục cầu bụng G3⑦", [("A3", "24", 1), ("G3", "7", 1)]),
                    ms(2, "Bước ②: Đặt cụm trục cầu G3⑦ vào đế A1⑧ và chụp nắp khóa A3㉓ từ trên xuống", [("A1", "8", 1), ("A3", "23", 1)]),
                    ms(3, "Bước ③: Cắm 2 chốt trụ A3⑧ ×2 kết nối hai nửa hộp cột sống A3⑯ và A3⑮", [("A3", "16", 1), ("A3", "8", 2), ("A3", "15", 1)]),
                ],
                axis=[0, 1, 0],
            ),
            make_step(
                "2-2",
                "Khung buồng lái trung tâm, vòng vai trên & ngàm hông L/R",
                "sec2_01_03",
                "torso_core",
                "Lồng trục bụng 2-1, thanh ngang A3㉗ và vách A1㉑ vào giữa hộp cột sống; cài hai vòng treo trên A3②(L) / A3①(R) và lắp 2 cụm ngàm hông đối xứng A1④+A2① (Trái) và A1③+A2② (Phải).",
                [
                    ms(1, "Bước ①: Kẹp cụm trục bụng 2-1, thanh nóc A3㉗ và tấm chặn A1㉑ vào giữa hộp cột sống", [("A3", "27", 1), ("A1", "21", 1)]),
                    ms(2, "Bước ②: Cài hai vòng gài vai A3② (Trái) và A3① (Phải) lên hai góc trên thân", [("A3", "2", 1), ("A3", "1", 1)]),
                    ms(3, "Bước ③: Ráp 2 cụm ngàm hông L/R: A1④+A2① (Trái) và A1③+A2② (Phải) rồi ấn vào hai sườn", [("A1", "4", 1), ("A2", "1", 1), ("A1", "3", 1), ("A2", "2", 1)]),
                ],
                lr_warning=True,
                axis=[0, 0, 1],
                prereqSteps=["2-1"],
            ),
            make_step(
                "2-3",
                "Giáp bụng phân tầng & mảng sườn đối xứng L/R",
                "sec2_01_03",
                "torso_armor",
                "Ốp hai mảng giáp bụng dưới A1㉕, A1㉔; cài khóa hông A6⑧+A3④ & A6⑩+A3③ (①), ốp hai vách sườn A1② & A1① (②) rồi đóng mảng giáp bụng trước A1⑥ (③).",
                [
                    ms(1, "Bước ①: Gắn giáp bụng trước dưới A1㉕ và A1㉔; ghép 2 chốt hông A6⑧+A3④ và A6⑩+A3③ cài vào sườn", [("A1", "25", 1), ("A1", "24", 1), ("A6", "8", 1), ("A3", "4", 1), ("A6", "10", 1), ("A3", "3", 1)]),
                    ms(2, "Bước ②: Ốp hai mảng giáp sườn đối xứng A1② (Trái) và A1① (Phải) lên thân", [("A1", "2", 1), ("A1", "1", 1)]),
                    ms(3, "Bước ③: Đóng tấm giáp bụng trước A1⑥ khóa mặt trước khoang bụng", [("A1", "6", 1)]),
                ],
                lr_warning=True,
                axis=[1, 0, 0],
                prereqSteps=["2-2"],
            ),
            make_step(
                "2-4",
                "Cửa buồng lái Psycho-Frame & bệ cổ áo",
                "sec2_04_08",
                "torso_core",
                "Ráp cụm cửa buồng lái từ cảm biến xanh G5④ + lõi A2⑩ + chốt A3⑥/⑨/⑩; ốp khung A1㉓ rồi lắp cửa buồng lái vào trước ngực; đồng thời ghép bệ cổ A3⑰ + nắp trắng A1⑯.",
                [
                    ms(1, "Bước ①: Ghép cảm biến xanh G5④ cùng A3⑥, A3⑨, A3⑩ vào khung cửa buồng lái A2⑩", [("G5", "4", 1), ("A2", "10", 1), ("A3", "6", 1), ("A3", "9", 1), ("A3", "10", 1)]),
                    ms(2, "Bước ②: Lắp tấm đỡ A1㉓ lên ngực rồi gài cụm cửa buồng lái vào rãnh trước", [("A1", "23", 1)]),
                    ms(3, "Bước ③: Chụp nắp cổ trắng A1⑯ lên bệ cổ xám A3⑰ tạo cụm cổ độc lập", [("A3", "17", 1), ("A1", "16", 1)]),
                ],
                axis=[0, 0, 1],
                prereqSteps=["2-3"],
            ),
            make_step(
                "2-5",
                "Khung xương lồng ngực Trái / Phải & khóa bệ cổ",
                "sec2_04_08",
                "torso_armor",
                "Luồn nửa khung lồng ngực Phải A3⑬ (①), đặt bệ cổ 2-4 từ trên xuống (②) rồi đóng nửa khung lồng ngực Trái A3⑭ (③) khóa chặt toàn bộ lõi thân trên.",
                [
                    ms(1, "Bước ①: Lồng nửa khung lồng ngực Phải A3⑬ vào sườn phải lõi thân 2-4", [("A3", "13", 1)]),
                    ms(2, "Bước ②: Đặt cụm bệ cổ 2-4 từ trên xuống đúng rãnh định vị đỉnh ngực", []),
                    ms(3, "Bước ③: Đóng nửa khung lồng ngực Trái A3⑭ khóa kín hai bên xương sườn", [("A3", "14", 1)]),
                ],
                lr_warning=True,
                axis=[1, 0, 0],
                prereqSteps=["2-4"],
            ),
            make_step(
                "2-6",
                "Cặp khớp bả vai kéo mở chịu lực (×2 L/R)",
                "sec2_04_08",
                "torso_spine",
                "Ráp 2 cụm trục vai kéo mở từ G4⑩ + G3④ + chốt G4⑦ (×2). CHÚ Ý xoay chốt G4⑦ ngược chiều cho vai Trái (左) và vai Phải (右)!",
                [
                    ms(1, "Bước ①: Cắm trụ G4⑩ vào đế xoay G3④ (làm 2 bộ)", [("G4", "10", 2), ("G3", "4", 2)]),
                    ms(2, "Bước ②: Gắn 2 chốt vai G4⑦ theo đúng ký hiệu chiều Trái (左) và Phải (右)", [("G4", "7", 2)]),
                ],
                qtyMult="x2",
                lr_warning=True,
                axis=[0, 1, 0],
            ),
            make_step(
                "2-7",
                "Cắm khớp vai, tấm lưng & cụm thanh tản nhiệt vàng",
                "sec2_04_08",
                "torso_vents",
                "Cắm 2 khớp vai 2-6 vào đỉnh thân và ốp tấm lưng A2⑪; lắp 2 thanh vàng G1⑯+A3⑫ và G1⑮+A3⑪ vào khung ngực A2⑨ (①) rồi bấm thanh đáy A3②② từ dưới lên (②, hơi uốn nhẹ).",
                [
                    ms(1, "Bước ①: Cắm 2 cụm khớp vai 2-6 vào đỉnh lồng ngực và ốp tấm lưng xanh đen A2⑪", [("A2", "11", 1)]),
                    ms(2, "Bước ②: Ghép 2 cụm piston vàng A3⑫+G1⑯ (Phải) và A3⑪+G1⑮ (Trái) cài vào khung A2⑨", [("A3", "12", 1), ("G1", "16", 1), ("G1", "15", 1), ("A3", "11", 1), ("A2", "9", 1)]),
                    ms(3, "Bước ③: Bấm nhẹ thanh khóa đáy A3㉒ từ dưới lên vào A2⑨ (chú ý hơi uốn nhẹ 轻微挤压形变)", [("A3", "22", 1)]),
                ],
                lr_warning=True,
                axis=[0, 0, -1],
                prereqSteps=["2-5", "2-6"],
            ),
            make_step(
                "2-8",
                "Lắp khung ngực trước & cụm giáp cổ cảm biến",
                "sec2_04_08",
                "torso_armor",
                "Đặt cụm ngực trước 2-7 lên thân; ghép sống cổ A3㉘ vào giáp A2⑬; lắp cảm biến hồng trong G6⑤ vào A3⑦ (①) + nắp A2④ (②) rồi gắn lên khung giáp A2⑫.",
                [
                    ms(1, "Bước ①: Hạ cụm khung ngực 2-7 xuống khóa mặt trước thân trên", []),
                    ms(2, "Bước ②: Cài chốt sống cổ A3㉘ lên nửa viền cổ Phải A2⑬", [("A3", "28", 1), ("A2", "13", 1)]),
                    ms(3, "Bước ③: Gắn kính cảm biến G6⑤ vào A3⑦ + nắp A2④ rồi lắp lên viền cổ Trái A2⑫", [("G6", "5", 1), ("A3", "7", 1), ("A2", "4", 1), ("A2", "12", 1)]),
                ],
                axis=[0, 1, 0],
                prereqSteps=["2-7"],
            ),
            make_step(
                "2-9",
                "Giáp ngực ngoài Midnight Navy Trái / Phải",
                "sec2_09_10_sec3_02",
                "torso_armor",
                "Chụp cụm viền cổ 2-8 lên 2 mảnh vỏ ngực xanh đen A2⑮ (Phải) và A2⑯ (Trái), dán tấm kim loại PE 22 rồi ốp khóa từ hai bên vào lồng ngực.",
                [
                    ms(1, "Bước ①: Ghép cụm cổ A2⑬ (2-8) vào vỏ ngực Phải A2⑮ và cụm cảm biến A2⑫ (2-8) vào vỏ ngực Trái A2⑯", [("A2", "15", 1), ("A2", "16", 1)]),
                    ms(2, "Bước ②: Dán chi tiết kim loại PE 22 rồi kẹp chặt hai mảng vỏ ngực xanh đen từ hai bên vào thân", []),
                ],
                lr_warning=True,
                axis=[1, 0, 0],
                prereqSteps=["2-8"],
            ),
            make_step(
                "2-10",
                "Hốc gió vàng trước ngực & nắp mũi ngực",
                "sec2_09_10_sec3_02",
                "torso_vents",
                "Gắn 2 viền hốc gió vàng G1⑩ (Phải) / G1⑪ (Trái) và nắp trên C3⑦ vào mũi ngực A2⑧, dán PE 3 rồi ấn vào chính giữa ngực hoàn thiện Section 2.",
                [
                    ms(1, "Bước ①: Lắp 2 viền khe gió vàng G1⑩ (R), G1⑪ (L) và nắp nóc C3⑦ vào khối mũi ngực A2⑧", [("G1", "10", 1), ("G1", "11", 1), ("C3", "7", 1), ("A2", "8", 1)]),
                    ms(2, "Bước ②: Dán kim loại PE 3 trên cổ ngực rồi ấn cụm mũi ngực A2⑧ khóa kín mặt trước thân trên", []),
                ],
                lr_warning=True,
                axis=[0, 0, 1],
                prereqSteps=["2-9"],
            ),
        ],
    },
    # --------------------------------------------------------------------------
    # SECTION 3: ARMS & SHOULDERS (15 steps: 3-2 .. 3-16)
    # --------------------------------------------------------------------------
    {
        "id": 3,
        "code": "SEC-03",
        "name": "Hai Cánh Tay & Giáp Vai (Arms & Shoulders)",
        "wave": 1,
        "zone": "arms",
        "declared_runners": [
            "A1", "A2", "A3", "A5", "A6", "A8", "A9", "B2", "B3",
            "C5", "C6", "E4", "E5", "G1", "G2", "G3", "G4", "G5", "G6",
        ],
        "steps": [
            make_step(
                "3-2",
                "Khung bắp tay trên, khớp khuỷu & vòng xoay L/R (×2)",
                "sec2_09_10_sec3_02",
                "arm_frame",
                "Ráp 2 khung bắp tay trên G4⑨ + A8⑨ + A8⑤ + A8⑩ + khớp khuỷu G3⑭, bọc giáp xám sáng A5⑯, rồi ghép cặp vòng xoay đối xứng A6⑦/A6⑥ + B3⑭ + C6①.",
                [
                    ms(1, "Bước ①: Kẹp khớp khuỷu G3⑭, trục xoay G4⑨ và lõi A8⑤ vào hai nửa khung bắp tay A8⑨ & A8⑩ (×2)", [("G4", "9", 2), ("A8", "9", 2), ("A8", "5", 2), ("A8", "10", 2), ("G3", "14", 2)]),
                    ms(2, "Bước ②: Ốp giáp bắp tay A5⑯ bọc ngoài khung bắp tay (×2)", [("A5", "16", 2)]),
                    ms(3, "Bước ③: Ráp 2 vòng khuỷu L/R: B3⑭ (①) + C6① (②) vào A6⑦ (Trái) và A6⑥ (Phải)", [("A6", "7", 1), ("A6", "6", 1), ("B3", "14", 2), ("C6", "1", 2)]),
                ],
                qtyMult="x2",
                lr_warning=True,
                axis=[0, 1, 0],
            ),
            make_step(
                "3-3",
                "Khung cẳng tay, khớp cổ tay & cảm biến Psycho xanh (×2)",
                "sec3_03_07",
                "arm_frame",
                "Nối bắp tay 3-2 và vòng xoay vào khung cẳng tay A8⑫ cùng thanh vàng E5⑥ + khớp cổ tay G3⑬; cài cảm biến xanh G5① vào chốt A8④ rồi cắm lên mặt sau cẳng tay (×2).",
                [
                    ms(1, "Bước ①: Gắn khớp cổ tay G3⑬ và thanh vàng E5⑥ vào khung cẳng tay A8⑫, kết nối cụm bắp tay 3-2 (×2)", [("A8", "12", 2), ("E5", "6", 2), ("G3", "13", 2)]),
                    ms(2, "Bước ②: Lồng cảm biến xanh G5① vào vỏ A8④ rồi gài vào thân cẳng tay (×2)", [("A8", "4", 2), ("G5", "1", 2)]),
                ],
                qtyMult="x2",
                axis=[0, 1, 0],
                prereqSteps=["3-2"],
            ),
            make_step(
                "3-4",
                "Ốp khuỷu tay & hai má giáp cẳng tay đa lớp (×2)",
                "sec3_03_07",
                "arm_gauntlet",
                "Gắn giáp khuỷu B2⑰ vào khung 3-3; ráp hai má giáp cẳng tay đa lớp: E4②+A8⑰ vào A5⑭ (cắt bỏ mấu thừa đánh dấu X) và E4③+A8⑯ vào A5⑮ (×2).",
                [
                    ms(1, "Bước ①: Gắn miếng giáp khuỷu tay B2⑰ vào phía sau khuỷu 3-3 (×2)", [("B2", "17", 2)]),
                    ms(2, "Bước ②: Gắn chi tiết vàng E4② và khung A8⑰ (cắt sạch mấu thừa X) lên má giáp ngoài A5⑭ (×2)", [("E4", "2", 2), ("A8", "17", 2), ("A5", "14", 2)]),
                    ms(3, "Bước ③: Gắn chi tiết vàng E4③ và khung A8⑯ lên má giáp trong A5⑮ (×2)", [("E4", "3", 2), ("A8", "16", 2), ("A5", "15", 2)]),
                ],
                qtyMult="x2",
                lr_warning=True,
                axis=[1, 0, 0],
                prereqSteps=["3-3"],
            ),
            make_step(
                "3-5",
                "Khóa sống cẳng tay & ép kín hai má giáp (×2)",
                "sec3_03_07",
                "arm_gauntlet",
                "Ghép chốt sống tay A8⑬ + A5⑫ gắn vào mặt trong má A5⑭, rồi kẹp hai má giáp 3-4 ôm kín quanh khung cẳng tay 3-4 (×2).",
                [
                    ms(1, "Bước ①: Ghép A8⑬ vào A5⑫ và cài lên mặt trong má giáp A5⑭ (×2)", [("A8", "13", 2), ("A5", "12", 2)]),
                    ms(2, "Bước ②: Kẹp đồng thời hai má giáp A5⑭ và A5⑮ ôm kín khung cẳng tay 3-4 (×2)", []),
                ],
                qtyMult="x2",
                axis=[1, 0, 0],
                prereqSteps=["3-4"],
            ),
            make_step(
                "3-6",
                "Lắp vòng giáp cổ tay Midnight Navy (×2)",
                "sec3_03_07",
                "arm_gauntlet",
                "Đưa vòng cổ tay xanh đậm A6⑨ từ dưới lên chốt kín đầu cổ tay cho cả hai cánh tay (×2).",
                [
                    ms(1, "Bước ①: Kiểm tra độ kín hai má giáp cẳng tay 3-5 ở đầu cổ tay", []),
                    ms(2, "Bước ②: Chụp vòng giáp cổ tay A6⑨ từ đáy lên khóa đầu cẳng tay (×2)", [("A6", "9", 2)]),
                ],
                qtyMult="x2",
                axis=[0, -1, 0],
                prereqSteps=["3-5"],
            ),
            make_step(
                "3-7",
                "Bao chứa Beam Saber cẳng tay Trái (Lõi kiếm & vỏ)",
                "sec3_03_07",
                "arm_gauntlet",
                "CHỈ DÀNH CHO TAY TRÁI: Lồng chuôi Beam Saber C5⑳ vào ống trượt A3⑱ đặt vào vỏ xanh đen A2⑭; gắn chi tiết hồng trong G6⑥ lên vách A3㉑ rồi úp khóa nắp sau.",
                [
                    ms(1, "Bước ①: Luồn chuôi Beam Saber C5⑳ vào ống giữ A3⑱ rồi đặt vào khoang vỏ A2⑭", [("C5", "20", 1), ("A3", "18", 1), ("A2", "14", 1)]),
                    ms(2, "Bước ②: Cài kính hồng trong G6⑥ vào nắp lưng A3㉑ rồi đậy khóa lên A2⑭", [("G6", "6", 1), ("A3", "21", 1)]),
                ],
                lr_warning=True,
                axis=[0, 0, 1],
            ),
            make_step(
                "3-8",
                "Nắp chụp vàng đuôi bao Beam Saber tay Trái",
                "sec3_08_11",
                "arm_gauntlet",
                "CHỈ DÀNH CHO TAY TRÁI: Lắp khối nắp vàng G1㉟ vào đáy cụm bao chứa Beam Saber 3-7.",
                [
                    ms(1, "Bước ①: Định vị đầu dưới cụm bao chứa Beam Saber 3-7", []),
                    ms(2, "Bước ②: Ấn nắp chụp vàng G1㉟ từ dưới lên khóa đuôi bao kiếm tay Trái", [("G1", "35", 1)]),
                ],
                lr_warning=True,
                axis=[0, -1, 0],
                prereqSteps=["3-7"],
            ),
            make_step(
                "3-9",
                "Cụm giáp trắng tăng cường cẳng tay Phải",
                "sec3_08_11",
                "arm_gauntlet",
                "CHỈ DÀNH CHO TAY PHẢI: Lồng chi tiết hồng G6⑦ vào thanh vàng G1㉗ cài lên khung A9⑲, rồi kẹp giữa hai mảng giáp trắng A1⑲ và A1⑮.",
                [
                    ms(1, "Bước ①: Lắp kính hồng G6⑦ vào thanh vàng G1㉗ rồi cài vào khung trong A9⑲", [("G6", "7", 1), ("G1", "27", 1), ("A9", "19", 1)]),
                    ms(2, "Bước ②: Kẹp hai nửa vỏ giáp trắng A1⑲ và A1⑮ bọc kín khung A9⑲ cho tay Phải", [("A1", "19", 1), ("A1", "15", 1)]),
                ],
                lr_warning=True,
                axis=[0, 0, 1],
            ),
            make_step(
                "3-10",
                "Hợp thể giáp chuyên biệt lên hai cẳng tay Trái & Phải",
                "sec3_08_11",
                "arm_gauntlet",
                "BƯỚC HỢP THỂ (0 part mới): Gắn bao chứa Beam Saber 3-8 lên cẳng tay Trái và gắn cụm giáp trắng 3-9 lên cẳng tay Phải (cả hai cụm 3-6).",
                [
                    ms(1, "Bước ①: Trượt cụm bao Beam Saber 3-8 (màu xanh đen) gắn vào mặt ngoài cẳng tay Trái", []),
                    ms(2, "Bước ②: Trượt cụm giáp trắng 3-9 gắn vào mặt ngoài cẳng tay Phải", []),
                ],
                lr_warning=True,
                isCombineStep=True,
                axis=[1, 0, 0],
                prereqSteps=["3-6", "3-8", "3-9"],
            ),
            make_step(
                "3-11",
                "Bộ 4 cặp bàn tay thao tác (Mở, Nắm đấm, Cầm súng, Cầm kiếm)",
                "sec3_08_11",
                "arm_hands",
                "Ráp đầy đủ bộ bàn tay thay thế với khớp cầu G4⑬ ×4, mu bàn tay xám trắng B2⑤ ×4 và các bộ ngón L/R trên runner A9 (chú ý ký hiệu nửa đen/trắng phân biệt Trái/Phải).",
                [
                    ms(1, "Bước ①: Ráp bàn tay mở ngón (A9⑮/A9⑯) + bàn tay nắm đấm (A9①/A9② + A9⑤/A9⑥) với G4⑬ & B2⑤", [("G4", "13", 2), ("B2", "5", 2), ("A9", "15", 1), ("A9", "16", 1), ("A9", "1", 1), ("A9", "2", 1), ("A9", "5", 1), ("A9", "6", 1)]),
                    ms(2, "Bước ②: Ráp bàn tay cầm súng Rifle/Bazooka (A9③/A9④ + A9⑦/A9⑧) và cầm Beam Saber (A9⑪/A9⑫) với G4⑬ & B2⑤", [("G4", "13", 2), ("B2", "5", 2), ("A9", "3", 1), ("A9", "4", 1), ("A9", "7", 1), ("A9", "8", 1), ("A9", "11", 1), ("A9", "12", 1)]),
                ],
                lr_warning=True,
                axis=[0, -1, 0],
            ),
            make_step(
                "3-12",
                "Vỏ giáp vai trước/sau & chóp đỉnh vai phản lực (×2)",
                "sec3_12_15",
                "shoulder_pauldron",
                "Ghép vạt giáp vai trước A6⑪+G2⑦+A5⑦+A5⑩ (PE 8) và vạt sau A6⑫+G2⑦+A5⑨+A5⑧ (PE 9); đồng thời ráp chóp đỉnh vai E5⑨+E5③+A5⑪+G1⑫ lên A8⑭ (×2).",
                [
                    ms(1, "Bước ①: Ráp vạt giáp vai trước: A6⑪ + ống bạc G2⑦ (PE 8) + A5⑦ + A5⑩ (×2)", [("A6", "11", 2), ("G2", "7", 2), ("A5", "7", 2), ("A5", "10", 2)]),
                    ms(2, "Bước ②: Ráp vạt giáp vai sau: A6⑫ + ống bạc G2⑦ (PE 9) + A5⑨ + A5⑧ (×2)", [("A6", "12", 2), ("G2", "7", 2), ("A5", "9", 2), ("A5", "8", 2)]),
                    ms(3, "Bước ③: Ráp chóp đỉnh vai: E5⑨ + E5③ + A5⑪ + chốt vàng G1⑫ lên khung A8⑭ (×2)", [("E5", "9", 2), ("E5", "3", 2), ("A5", "11", 2), ("A8", "14", 2), ("G1", "12", 2)]),
                ],
                qtyMult="x2",
                lr_warning=True,
                axis=[1, 0, 0],
            ),
            make_step(
                "3-13",
                "Khung sàn lõi vai & cụm phản lực hông vai kim loại (×2)",
                "sec3_12_15",
                "shoulder_pauldron",
                "Gắn bản lề gập A8⑪ lên khung lõi vai A8⑮; lắp 2 ống phun bạc G2① ×2 vào giá A5② rồi đóng lên tấm giáp hông vai A5③ (×2).",
                [
                    ms(1, "Bước ①: Gắn chốt bản lề A8⑪ vào khung đế lõi vai A8⑮ (×2)", [("A8", "11", 2), ("A8", "15", 2)]),
                    ms(2, "Bước ②: Gắn cặp ống phun bạc G2① ×2 vào đế A5② rồi ép lên vỏ hông vai A5③ (×2)", [("G2", "1", 4), ("A5", "2", 2), ("A5", "3", 2)]),
                ],
                qtyMult="x2",
                axis=[1, 0, 0],
            ),
            make_step(
                "3-14",
                "Khớp treo lõi vai, hốc gió vàng & đóng kín lõi vai (×2)",
                "sec3_12_15",
                "shoulder_pauldron",
                "Ráp hốc gió vàng G1⑳/⑲+A8③+A5① (PE 6) và cụm khớp tròn G3⑯+A8②+A8①+A8⑧; lắp theo thứ tự ①→②→③→④→⑤ gom toàn bộ 3-12/3-13/A8⑥ vào lõi vai (×2).",
                [
                    ms(1, "Bước ①: Gắn hốc gió vàng G1⑳/G1⑲ vào A8③ (PE 6) rồi chụp nắp A5① (×2)", [("G1", "20", 2), ("G1", "19", 2), ("A8", "3", 2), ("A5", "1", 2)]),
                    ms(2, "Bước ②: Luồn trụ G3⑯ vào A8②, khóa bằng A8① và vòng treo vai A8⑧ (×2)", [("G3", "16", 2), ("A8", "2", 2), ("A8", "1", 2), ("A8", "8", 2)]),
                    ms(3, "Bước ③: Gắn khớp treo (①), úp chóp đỉnh 3-12 (②), gài A8⑥ (③), ốp phản lực hông 3-13 (④) và hốc gió đáy A5① (⑤) vào lõi vai 3-13 (×2)", [("A8", "6", 2)]),
                ],
                qtyMult="x2",
                lr_warning=True,
                axis=[1, 0, 0],
                prereqSteps=["3-12", "3-13"],
            ),
            make_step(
                "3-15",
                "Ốp hai vạt giáp vai trước & sau lên lõi vai (×2)",
                "sec3_12_15",
                "shoulder_pauldron",
                "BƯỚC HỢP THỂ (0 part mới): Cài hai vạt giáp vai trước và sau (3-12) vào hai mặt bên của lõi vai 3-14 tạo 2 giáp vai hoàn chỉnh (×2).",
                [
                    ms(1, "Bước ①: Cài vạt giáp vai trước (A6⑪ từ 3-12) vào rãnh trước lõi vai 3-14 (×2)", []),
                    ms(2, "Bước ②: Cài vạt giáp vai sau (A6⑫ từ 3-12) vào rãnh sau lõi vai 3-14 khóa kín giáp vai (×2)", []),
                ],
                qtyMult="x2",
                lr_warning=True,
                isCombineStep=True,
                axis=[1, 0, 0],
                prereqSteps=["3-12", "3-14"],
            ),
            make_step(
                "3-16",
                "HỢP THỂ THÂN TRÊN: Đầu + Ngực + 2 Vai + 2 Tay + Bàn Tay!",
                "sec3_16_sec4_01",
                "upper_combine",
                "Ráp cặp vòng khớp nối nách A6③/A6② + B3⑪ ×2 + C6②, luồn vào 2 giáp vai 3-15, rồi kết nối Đầu (1-3) + Ngực (2-10) + 2 Vai (3-15) + 2 Cánh Tay (3-10) + Bàn Tay (3-11) thành Thân Trên hoàn chỉnh!",
                [
                    ms(1, "Bước ①: Ráp khớp nối bả vai đối xứng từ A6③, B3⑪ ×2, C6② và A6② (cắt bỏ mấu thừa X trên B3⑪)", [("A6", "3", 1), ("A6", "2", 1), ("B3", "11", 2), ("C6", "2", 1)]),
                    ms(2, "Bước ②: Lồng 2 khớp nối vai vào đáy giáp vai 3-15 rồi cắm 2 vai và 2 cánh tay 3-10 vào trục vai thân trên 2-10", []),
                    ms(3, "Bước ③: Cắm cụm Đầu (1-3) lên khớp cổ và gắn cặp bàn tay (3-11) vào cổ tay hoàn thiện 100% Thân Trên!", []),
                ],
                lr_warning=True,
                isCombineStep=True,
                axis=[1, 0, 0],
                prereqSteps=["1-3", "2-10", "3-10", "3-11", "3-15"],
            ),
        ],
    },
    # --------------------------------------------------------------------------
    # SECTION 4: WAIST & SKIRT ARMOR (10 steps: 4-1 .. 4-10)
    # --------------------------------------------------------------------------
    {
        "id": 4,
        "code": "SEC-04",
        "name": "Eo & Giáp Váy (Waist & Skirt Armor)",
        "wave": 1,
        "zone": "waist",
        "declared_runners": ["A1", "A3", "A4", "A5", "B3", "B4", "E5", "G1", "G2", "G3", "G4", "G5", "G6"],
        "steps": [
            make_step(
                "4-1",
                "Đế hông & cơ cấu tay đòn khớp háng trượt L/R",
                "sec3_16_sec4_01",
                "waist_frame",
                "Ráp 2 tay đòn khớp háng đối xứng A4①+G3⑥+G4⑫+A4⑱ (Phải) và A4②+G3⑨+G4⑫+A4⑰ (Trái), rồi kẹp vào giữa hai tấm sàn khung chậu A4⑪ (trên) và A4⑧ (dưới).",
                [
                    ms(1, "Bước ①: Ráp tay đòn khớp háng Phải: kẹp G3⑥ + khớp cầu G4⑫ giữa A4① và A4⑱", [("A4", "1", 1), ("G3", "6", 1), ("G4", "12", 1), ("A4", "18", 1)]),
                    ms(2, "Bước ②: Ráp tay đòn khớp háng Trái: kẹp G3⑨ + khớp cầu G4⑫ giữa A4② và A4⑰", [("A4", "2", 1), ("G3", "9", 1), ("G4", "12", 1), ("A4", "17", 1)]),
                    ms(3, "Bước ③: Đặt 2 tay đòn trượt vào giữa tấm trần A4⑪ và tấm đáy A4⑧ khóa khung đế hông", [("A4", "11", 1), ("A4", "8", 1)]),
                ],
                lr_warning=True,
                axis=[0, 1, 0],
            ),
            make_step(
                "4-2",
                "Hai vách xương chậu & trục đùi chịu lực L/R",
                "sec4_02_04",
                "waist_frame",
                "Gắn kính hồng G6③, trục đùi G4⑪, chốt hãm A4⑳ và đĩa cam A4⑲ lên vách chậu Trái A4⑨; lắp trục đùi G4⑪ thứ hai lên vách chậu Phải A4⑩.",
                [
                    ms(1, "Bước ①: Lắp kính G6③, trục đùi G4⑪, khóa A4⑳ và đĩa cam A4⑲ vào vách chậu Trái A4⑨", [("A4", "9", 1), ("G6", "3", 1), ("G4", "11", 1), ("A4", "20", 1), ("A4", "19", 1)]),
                    ms(2, "Bước ②: Luồn trục đùi G4⑪ thứ hai vào vách chậu Phải A4⑩", [("G4", "11", 1), ("A4", "10", 1)]),
                ],
                lr_warning=True,
                axis=[1, 0, 0],
            ),
            make_step(
                "4-3",
                "Kẹp khóa lõi xương chậu trung tâm",
                "sec4_02_04",
                "waist_frame",
                "BƯỚC HỢP THỂ (0 part mới): Lồng cụm đế hông 4-1 vào giữa hai vách xương chậu Trái/Phải 4-2 và ép chặt thành khối chậu vững chắc.",
                [
                    ms(1, "Bước ①: Đặt cụm đế hông 4-1 vào đúng rãnh khớp bên trong vách Trái A4⑨ (4-2)", []),
                    ms(2, "Bước ②: Ép vách Phải A4⑩ (4-2) đóng kín hộp xương chậu trung tâm", []),
                ],
                isCombineStep=True,
                axis=[1, 0, 0],
                prereqSteps=["4-1", "4-2"],
            ),
            make_step(
                "4-4",
                "Giáp háng trước/sau & cảm biến trung tâm eo",
                "sec4_02_04",
                "waist_frame",
                "Gắn nắp đáy A1⑳ (①), cảm biến xanh G5⑤ + tấm đáy A4⑬ (②), sống trước A4⑦ + khung chữ U sau G3⑧ (③), rồi ốp giáp trắng trước A1⑩ và giáp sau A1㉒.",
                [
                    ms(1, "Bước ①: Gắn nắp đáy trước A1⑳, cảm biến xanh G5⑤ và tấm đáy A4⑬ lên lõi chậu 4-3", [("A1", "20", 1), ("G5", "5", 1), ("A4", "13", 1)]),
                    ms(2, "Bước ②: Gắn sống háng trước A4⑦ và thanh khớp chữ U sau G3⑧", [("A4", "7", 1), ("G3", "8", 1)]),
                    ms(3, "Bước ③: Ốp giáp trắng chữ V trước A1⑩ và giáp mông sau A1㉒ khóa kín khối trung tâm eo", [("A1", "10", 1), ("A1", "22", 1)]),
                ],
                axis=[0, 0, 1],
                prereqSteps=["4-3"],
            ),
            make_step(
                "4-5",
                "Giáp váy sau bên Phải (Right Rear Skirt)",
                "sec4_05_08",
                "waist_skirts",
                "CHỈ BÊN PHẢI: Ghép G1⑰+A4④ và A3㉖+G1⑭ (PE 13) vào vỏ trắng A1⑱; cài khớp treo G3⑮ rồi úp khung lót A4⑮ khóa kín váy sau Phải.",
                [
                    ms(1, "Bước ①: Lắp 2 cụm chi tiết vàng G1⑰+A4④ và A3㉖+G1⑭ (dán PE 13) vào mặt trong vỏ trắng A1⑱", [("G1", "17", 1), ("A4", "4", 1), ("A3", "26", 1), ("G1", "14", 1), ("A1", "18", 1)]),
                    ms(2, "Bước ②: Gắn khớp treo G3⑮ lên đỉnh và ép tấm lót xanh đen A4⑮ khóa váy sau Phải", [("G3", "15", 1), ("A4", "15", 1)]),
                ],
                lr_warning=True,
                axis=[0, 0, -1],
            ),
            make_step(
                "4-6",
                "Giáp váy sau bên Trái (Left Rear Skirt)",
                "sec4_05_08",
                "waist_skirts",
                "CHỈ BÊN TRÁI (đối xứng 4-5): Ghép A4③+G1⑱ và G1⑬+A3㉕ (PE 13) vào vỏ trắng A1⑰; cài khớp treo G3⑮ rồi úp khung lót A4⑯ khóa kín váy sau Trái.",
                [
                    ms(1, "Bước ①: Lắp 2 cụm chi tiết vàng A4③+G1⑱ và G1⑬+A3㉕ (dán PE 13) vào mặt trong vỏ trắng A1⑰", [("A1", "17", 1), ("A4", "3", 1), ("G1", "18", 1), ("G1", "13", 1), ("A3", "25", 1)]),
                    ms(2, "Bước ②: Gắn khớp treo G3⑮ lên đỉnh và ép tấm lót xanh đen A4⑯ khóa váy sau Trái", [("G3", "15", 1), ("A4", "16", 1)]),
                ],
                lr_warning=True,
                axis=[0, 0, -1],
            ),
            make_step(
                "4-7",
                "Hốc phản lực viền vàng cho cả 2 váy sau",
                "sec4_05_08",
                "waist_skirts",
                "Dán tấm kim loại PE 4 & PE 14 lên hai giáp váy sau (4-5, 4-6), rồi bấm cặp hốc gió vàng G1⑨+A4㉑ (Phải) và G1⑧+A4㉒ (Trái).",
                [
                    ms(1, "Bước ①: Dán chi tiết kim loại PE 4 và PE 14 vào hốc trên hai mảnh váy sau 4-5 & 4-6", []),
                    ms(2, "Bước ②: Ghép viền vàng G1⑨+A4㉑ bấm vào váy sau Phải và G1⑧+A4㉒ bấm vào váy sau Trái", [("G1", "9", 1), ("A4", "21", 1), ("A4", "22", 1), ("G1", "8", 1)]),
                ],
                lr_warning=True,
                axis=[0, 0, -1],
                prereqSteps=["4-5", "4-6"],
            ),
            make_step(
                "4-8",
                "Cặp giáp váy trước bất đối xứng Phải / Trái",
                "sec4_05_08",
                "waist_skirts",
                "Váy trước Phải: ghép G1⑥+A4⑥ vào vỏ trắng A1⑪ (①) rồi khóa lót A3⑳ (②). Váy trước Trái: ghép G1⑦+A4⑤ vào vỏ trắng A1⑫ (①) rồi khóa lót A3⑲ (②).",
                [
                    ms(1, "Bước ①: Váy trước Phải — lắp G1⑥+A4⑥ vào mặt trong A1⑪ rồi đóng khung lót A3⑳", [("G1", "6", 1), ("A4", "6", 1), ("A1", "11", 1), ("A3", "20", 1)]),
                    ms(2, "Bước ②: Váy trước Trái — lắp G1⑦+A4⑤ vào mặt trong A1⑫ rồi đóng khung lót A3⑲", [("G1", "7", 1), ("A4", "5", 1), ("A1", "12", 1), ("A3", "19", 1)]),
                ],
                lr_warning=True,
                axis=[0, 0, 1],
            ),
            make_step(
                "4-9",
                "Cặp giáp váy hông phản lực kim loại (×2)",
                "sec4_09_10_sec5_01_02",
                "waist_skirts",
                "Lắp 2 hốc vàng G1㉞ ×2, khớp G3⑮, khung B3⑤ và viền B4① (PE 20) vào vỏ E5②; ghép cụm phản lực đỉnh A5⑬+G2④ (PE 15)+G2⑧ gắn lên trên (×2).",
                [
                    ms(1, "Bước ①: Gắn 2 khe vàng G1㉞ ×2, khớp G3⑮, khung B3⑤ và viền B4① (PE 20) vào vỏ giáp hông E5② (×2)", [("G1", "34", 4), ("G3", "15", 2), ("B3", "5", 2), ("E5", "2", 2), ("B4", "1", 2)]),
                    ms(2, "Bước ②: Ráp cụm phản lực đỉnh A5⑬ + ống bạc G2④ (PE 15) + vòng G2⑧ rồi chụp lên đầu giáp hông (×2)", [("A5", "13", 2), ("G2", "4", 2), ("G2", "8", 2)]),
                ],
                qtyMult="x2",
                axis=[1, 0, 0],
            ),
            make_step(
                "4-10",
                "HỢP THỂ EO: Treo toàn bộ 6 mảng giáp váy lên khung chậu!",
                "sec4_09_10_sec5_01_02",
                "waist_skirts",
                "BƯỚC HỢP THỂ (0 part mới): Bấm toàn bộ 2 giáp váy trước (4-8), 2 giáp váy hông (4-9) và 2 giáp váy sau (4-7) vào các khớp cầu xung quanh lõi eo 4-4!",
                [
                    ms(1, "Bước ①: Gắn cặp giáp váy trước (4-8) và cặp giáp váy sau (4-7) vào khớp cầu trước/sau của khung chậu 4-4", []),
                    ms(2, "Bước ②: Gắn cặp giáp váy hông (4-9) vào hai trục bên hông hoàn thiện 100% cụm Eo & Váy!", []),
                ],
                isCombineStep=True,
                axis=[0, 0, 1],
                prereqSteps=["4-4", "4-7", "4-8", "4-9"],
            ),
        ],
    },
    # --------------------------------------------------------------------------
    # SECTION 5: LEGS & FEET x2 (14 steps: 5-1 .. 5-14)
    # --------------------------------------------------------------------------
    {
        "id": 5,
        "code": "SEC-05",
        "name": "Đôi Chân & Bàn Chân (Legs & Feet ×2)",
        "wave": 2,
        "zone": "legs",
        "declared_runners": ["A6", "B1", "B2", "B3", "B4", "E5", "G1", "G2", "G3", "G4", "G5"],
        "steps": [
            make_step(
                "5-1",
                "Khớp gối kép chịu lực (×2)",
                "sec4_09_10_sec5_01_02",
                "leg_knee",
                "Cài thanh nối gối B3② vào má khung B3⑬ (①), đóng má đối diện B3⑫ (②) rồi chụp đĩa khóa trục gối B2② (×2).",
                [
                    ms(1, "Bước ①: Móc thanh nối khớp gối B3② vào má trong B3⑬ rồi kẹp má ngoài B3⑫ (×2)", [("B3", "13", 2), ("B3", "2", 2), ("B3", "12", 2)]),
                    ms(2, "Bước ②: Bấm đĩa khóa mặt bên khớp gối B2② (×2)", [("B2", "2", 2)]),
                ],
                qtyMult="x2",
                axis=[0, 1, 0],
            ),
            make_step(
                "5-2",
                "Trống khớp háng & hộp khung đùi piston xanh (×2)",
                "sec4_09_10_sec5_01_02",
                "leg_thigh",
                "Ráp trống cầu háng B2⑲+B1⑯+B1⑳+B1⑮+B2⑲; ghép piston G5⑦+B2③; đặt lần lượt gối 5-1 (①), piston (②), thanh xanh G5⑧ (③), trống háng (④) vào giữa hộp đùi B1③ & B1④ (⑤) (×2).",
                [
                    ms(1, "Bước ①: Ráp trống khớp háng: kẹp lõi B1⑳ vào giữa B1⑯ & B1⑮ rồi bấm 2 vòng đệm B2⑲ ×2 ở hai đầu (×2)", [("B2", "19", 4), ("B1", "16", 2), ("B1", "20", 2), ("B1", "15", 2)]),
                    ms(2, "Bước ②: Lồng thanh trượt B2③ vào vỏ piston xanh G5⑦ (×2)", [("G5", "7", 2), ("B2", "3", 2)]),
                    ms(3, "Bước ③: Xếp gối 5-1, piston G5⑦+B2③, thanh Psycho G5⑧ và trống háng vào khung đùi B1③ rồi khóa vỏ B1④ (×2)", [("B1", "3", 2), ("G5", "8", 2), ("B1", "4", 2)]),
                ],
                qtyMult="x2",
                axis=[0, 1, 0],
                prereqSteps=["5-1"],
            ),
            make_step(
                "5-3",
                "Giáp đùi 4 mặt & mũi giáp đầu gối trượt (×2)",
                "sec5_03_05",
                "leg_thigh",
                "Ốp 4 mặt giáp đùi B2⑪ (①), B2⑭/B2⑬ (②), B2⑩ (③) quanh khung 5-2; đồng thời ráp mũi giáp gối trượt G2⑱+B3⑧+B2⑯+B4⑤+B2④ (×2).",
                [
                    ms(1, "Bước ①: Ốp lần lượt 4 mảnh giáp đùi B2⑪ (trước), B2⑭ & B2⑬ (hai bên) và B2⑩ (sau) lên đùi 5-2 (×2)", [("B2", "11", 2), ("B2", "14", 2), ("B2", "13", 2), ("B2", "10", 2)]),
                    ms(2, "Bước ②: Xếp tầng cụm mũi giáp đầu gối: lỗ phun bạc G2⑱ + khung B3⑧ + giáp B2⑯ + viền B4⑤ + chóp B2④ (×2)", [("G2", "18", 2), ("B3", "8", 2), ("B2", "16", 2), ("B4", "5", 2), ("B2", "4", 2)]),
                ],
                qtyMult="x2",
                lr_warning=True,
                axis=[0, 0, 1],
                prereqSteps=["5-2"],
            ),
            make_step(
                "5-4",
                "Khung bắp chân trong, piston & nắp khoeo gối sau (×2)",
                "sec5_03_05",
                "leg_calf",
                "Gắn mũi giáp gối 5-3 lên đùi; ghép cụm nắp sau gối B4⑥+G2⑱+B2⑫ (PE 16); đặt piston bạc G2⑯ (①), lắp khung đùi-gối (②, PE 17) và nắp khoeo (③) lên nửa khung bắp chân B3⑨ (×2).",
                [
                    ms(1, "Bước ①: Cắm mũi giáp đầu gối 5-3 vào trục gối và ráp cụm nắp khoeo sau B4⑥ + G2⑱ + B2⑫ (PE 16) (×2)", [("B4", "6", 2), ("G2", "18", 2), ("B2", "12", 2)]),
                    ms(2, "Bước ②: Cài piston bạc G2⑯ vào nửa khung bắp chân B3⑨, lồng cụm đùi-gối (PE 17) và móc nắp khoeo sau (×2)", [("B3", "9", 2), ("G2", "16", 2)]),
                ],
                qtyMult="x2",
                lr_warning=True,
                axis=[0, 0, -1],
                prereqSteps=["5-3"],
            ),
            make_step(
                "5-5",
                "Khối phản lực bắp chân & đóng kín khung xương chân (×2)",
                "sec5_03_05",
                "leg_calf",
                "Ráp cụm phản lực sau B3⑦+G2⑤+G2⑲ gài vào bắp chân; ghép cụm phản lực trên G2⑮+B4② (PE 2) + chi tiết G2⑰ đặt vào lòng khung rồi đóng nửa khung bắp chân ngoài B3⑩ (×2).",
                [
                    ms(1, "Bước ①: Gắn 2 đầu phun bạc G2⑤ & G2⑲ lên khối B3⑦ rồi cài vào mặt sau khung bắp chân 5-4 (×2)", [("B3", "7", 2), ("G2", "5", 2), ("G2", "19", 2)]),
                    ms(2, "Bước ②: Ghép G2⑮+B4② (PE 2) cùng thanh bạc G2⑰ đặt vào rãnh rồi ép đóng nửa khung bắp chân B3⑩ (×2)", [("G2", "15", 2), ("B4", "2", 2), ("G2", "17", 2), ("B3", "10", 2)]),
                ],
                qtyMult="x2",
                lr_warning=True,
                axis=[1, 0, 0],
                prereqSteps=["5-4"],
            ),
            make_step(
                "5-6",
                "Giáp che bên đầu gối & cụm đĩa xoay cổ chân/gối (×2)",
                "sec5_06_08",
                "leg_calf",
                "Ốp hai má bảo vệ đầu gối B4⑬ (PE 10) & B4⑫ (PE 1); lắp cặp đĩa tròn A6①+B2① ×2 ở hai bên khớp gối, cặp đầu phun bạc G2⑩ (PE 7) / G2⑪ và ngàm trước B2㉑ (×2).",
                [
                    ms(1, "Bước ①: Ốp hai má bảo vệ đầu gối xanh đen B4⑬ (PE 10) và B4⑫ (PE 1) vào hai bên khung 5-5 (×2)", [("B4", "13", 2), ("B4", "12", 2)]),
                    ms(2, "Bước ②: Gắn 2 bộ đĩa tròn A6①+B2① ×2, 2 họng phun bạc G2⑩ (PE 7) & G2⑪ và vòng trước B2㉑ lên hai bên bắp chân (×2)", [("A6", "1", 4), ("B2", "1", 4), ("G2", "10", 2), ("G2", "11", 2), ("B2", "21", 2)]),
                ],
                qtyMult="x2",
                lr_warning=True,
                axis=[1, 0, 0],
                prereqSteps=["5-5"],
            ),
            make_step(
                "5-7",
                "Giáp trắng bắp chân 4 mảnh & nắp phản lực vàng sau (×2)",
                "sec5_06_08",
                "leg_calf",
                "Ốp 4 mảnh giáp trắng hai bên bắp chân B1⑪, B1⑩, B1⑫, B1⑨; rồi gắn nắp phản lực vàng E5⑧ (①) và giáp bắp sau B2⑱ (②) (×2).",
                [
                    ms(1, "Bước ①: Ốp 4 mảnh giáp trắng thân dưới B1⑪, B1⑩ (bên trái) và B1⑫, B1⑨ (bên phải) lên khung 5-6 (×2)", [("B1", "11", 2), ("B1", "10", 2), ("B1", "12", 2), ("B1", "9", 2)]),
                    ms(2, "Bước ②: Gắn cụm phản lực vàng E5⑧ vào mặt sau bắp chân rồi ốp tấm giáp B2⑱ ngay phía dưới (×2)", [("E5", "8", 2), ("B2", "18", 2)]),
                ],
                qtyMult="x2",
                lr_warning=True,
                axis=[1, 0, 0],
                prereqSteps=["5-6"],
            ),
            make_step(
                "5-8",
                "Vạt giáp loe cổ chân hai bên & chóp ống quyển trước (×2)",
                "sec5_06_08",
                "leg_calf",
                "Ghép 2 cụm vạt loe cổ chân E5⑤+B4⑪ và E5④+B4⑩ bấm vào 2 bên đáy chân (①) rồi chụp nắp B2⑦ & B2⑥ (②); đồng thời ghép sẵn chóp ống quyển E5⑦+B4⑨ cho bước 5-9 (×2).",
                [
                    ms(1, "Bước ①: Ghép 2 vạt phản lực cổ chân E5⑤+B4⑪ và E5④+B4⑩ rồi gắn hai bên mắt cá (×2)", [("E5", "5", 2), ("B4", "11", 2), ("E5", "4", 2), ("B4", "10", 2)]),
                    ms(2, "Bước ②: Chụp 2 miếng ốp cổ chân B2⑦ & B2⑥ phía trên vạt loe (×2)", [("B2", "7", 2), ("B2", "6", 2)]),
                    ms(3, "Bước ③: Ghép sẵn cụm chóp cổ chân trước E5⑦+B4⑨ để dùng ngay ở bước 5-9 (×2)", [("E5", "7", 2), ("B4", "9", 2)]),
                ],
                qtyMult="x2",
                lr_warning=True,
                axis=[1, 0, 0],
                prereqSteps=["5-7"],
            ),
            make_step(
                "5-9",
                "Giáp ống quyển trước & cặp vây cánh hai bên bắp chân (×2)",
                "sec5_09_12",
                "leg_calf",
                "Gắn chóp E5⑦+B4⑨ (5-8) vào đáy tấm ống quyển B2⑮ (①) rồi ốp lên mặt trước cẳng chân (②); chốt cặp vây khí động học B2⑧ & B2⑨ hai bên (×2).",
                [
                    ms(1, "Bước ①: Gắn chóp 5-8 vào tấm giáp ống quyển B2⑮ rồi ấn khóa mặt trước ống chân (×2)", [("B2", "15", 2)]),
                    ms(2, "Bước ②: Cắm cặp vây cánh bên B2⑧ và B2⑨ vào hai hông bắp chân hoàn tất thân chân (×2)", [("B2", "8", 2), ("B2", "9", 2)]),
                ],
                qtyMult="x2",
                lr_warning=True,
                axis=[0, 0, 1],
                prereqSteps=["5-8"],
            ),
            make_step(
                "5-10",
                "Khung xương bàn chân & đế giày hai đoạn (×2)",
                "sec5_09_12",
                "leg_foot",
                "Lắp chốt mũi B4⑦ và khối gót B4⑧ vào lõi bàn chân B3⑥; rồi bấm đế mũi giày B4③ và tấm đế sau B3③ từ dưới lên (×2).",
                [
                    ms(1, "Bước ①: Gắn khớp gập mũi B4⑦ và khối gót B4⑧ vào thân lõi bàn chân B3⑥ (×2)", [("B3", "6", 2), ("B4", "7", 2), ("B4", "8", 2)]),
                    ms(2, "Bước ②: Bấm đế mũi B4③ và đế gót B3③ từ đáy lên khóa mặt đế bàn chân (×2)", [("B4", "3", 2), ("B3", "3", 2)]),
                ],
                qtyMult="x2",
                axis=[0, -1, 0],
            ),
            make_step(
                "5-11",
                "Mu bàn chân viền vàng & ống phản lực đáy đế (×2)",
                "sec5_09_12",
                "leg_foot",
                "Gắn miếng vàng G1㉔ lên mu bàn chân trắng B1⑦ rồi chụp lên khung 5-10; ghép chuông phản lực B1⑥ + lõi bạc G2⑳ bấm vào hốc dưới đế giày (×2).",
                [
                    ms(1, "Bước ①: Gắn chi tiết vàng G1㉔ vào mu bàn chân trắng B1⑦ rồi úp lên khung bàn chân 5-10 (×2)", [("G1", "24", 2), ("B1", "7", 2)]),
                    ms(2, "Bước ②: Lồng lõi bạc G2⑳ vào chuông phản lực B1⑥ rồi ấn chặt vào đáy đế bàn chân (×2)", [("B1", "6", 2), ("G2", "20", 2)]),
                ],
                qtyMult="x2",
                axis=[0, -1, 0],
                prereqSteps=["5-10"],
            ),
            make_step(
                "5-12",
                "Giáp mũi, gót & viền hông bàn chân hoàn thiện (×2)",
                "sec5_09_12",
                "leg_foot",
                "Ốp hai thanh viền hông B1⑲ & B1⑱, cổ mũi B1② và gót B1① quanh bàn chân 5-11; rồi chốt chóp mũi trắng B1⑧ cùng mũi vàng G1㉘ (×2).",
                [
                    ms(1, "Bước ①: Ốp 2 thanh viền hông B1⑲, B1⑱, cổ mũi B1② và ốp gót B1① lên bàn chân 5-11 (×2)", [("B1", "19", 2), ("B1", "18", 2), ("B1", "2", 2), ("B1", "1", 2)]),
                    ms(2, "Bước ②: Gắn giáp mũi trắng B1⑧ và chi tiết vàng đầu mũi G1㉘ hoàn thiện đôi giày (×2)", [("B1", "8", 2), ("G1", "28", 2)]),
                ],
                qtyMult="x2",
                lr_warning=True,
                axis=[0, 0, 1],
                prereqSteps=["5-11"],
            ),
            make_step(
                "5-13",
                "Khớp cầu cổ chân chịu tải & giáp cổ chân (×2)",
                "sec5_13_14",
                "leg_foot",
                "Kẹp khớp trục G4⑤ giữa cặp đĩa tròn B3① ×2; ốp miếng che cổ chân B2⑳ (PE 11) và cắm cụm khớp cổ chân vào sau gót bàn chân 5-12 (×2).",
                [
                    ms(1, "Bước ①: Kẹp khớp cầu cổ chân G4⑤ vào giữa cặp ổ đĩa tròn B3① ×2 (×2)", [("B3", "1", 4), ("G4", "5", 2)]),
                    ms(2, "Bước ②: Dán PE 11, chụp giáp cổ chân B2⑳ rồi cắm cụm khớp cổ chân vào bàn chân 5-12 (×2)", [("B2", "20", 2)]),
                ],
                qtyMult="x2",
                axis=[0, 1, 0],
                prereqSteps=["5-12"],
            ),
            make_step(
                "5-14",
                "ĐẠI HỢP THỂ MOBILE SUIT: 2 Chân + Eo + Thân Trên đứng vững!",
                "sec5_13_14",
                "ms_combine",
                "BƯỚC ĐẠI HỢP THỂ (0 part mới): Cắm 2 Bàn Chân (5-13) vào 2 Đùi/Cẳng Chân (5-9), cắm Đôi Chân lên 2 trục háng của Eo (4-10), rồi cắm Thân Trên (3-16) xuống Eo — RX-93 ν Gundam chính thức đứng hiên ngang!",
                [
                    ms(1, "Bước ①: Cắm cặp Bàn Chân (5-13) vào đáy hai Cẳng Chân (5-9) thành Đôi Chân hoàn chỉnh", []),
                    ms(2, "Bước ②: Đẩy Đôi Chân vào hai trục đùi của cụm Eo & Giáp Váy (4-10)", []),
                    ms(3, "Bước ③: Cắm cụm Thân Trên hoàn chỉnh (3-16) xuống trục bụng Eo — hoàn thiện Mobile Suit đứng vững!", []),
                ],
                isCombineStep=True,
                axis=[0, 1, 0],
                prereqSteps=["3-16", "4-10", "5-9", "5-13"],
            ),
        ],
    },
    # --------------------------------------------------------------------------
    # SECTION 6: BACKPACK & FUNNEL RACKS (12 steps: 6-1 .. 6-12)
    # --------------------------------------------------------------------------
    {
        "id": 6,
        "code": "SEC-06",
        "name": "Backpack & Giá Treo Funnel Kép",
        "wave": 3,
        "zone": "backpack",
        "declared_runners": ["A5", "A6", "A7", "A9", "C4", "C5", "D2", "E4", "G1", "G2", "G4"],
        "steps": [
            make_step(
                "6-1",
                "Khung sống chính Backpack & ngàm lưng trung tâm",
                "sec6_01_05",
                "backpack_core",
                "Lắp khung trong A9⑩ và 2 chốt vàng G1③/G1② vào vỏ sống chữ V A7⑩; rồi bấm khối cắm lưng C4㉕ cùng cặp nắp đáy phản lực C4⑨ & C4⑩.",
                [
                    ms(1, "Bước ①: Gắn khung chốt A9⑩ (từ Túi Phụ Đợt 1) và 2 mấu vàng G1③, G1② vào khung chữ V A7⑩", [("A7", "10", 1), ("A9", "10", 1), ("G1", "3", 1), ("G1", "2", 1)]),
                    ms(2, "Bước ②: Gắn khối cắm lưng C4㉕ và 2 tấm lót ống đẩy dưới C4⑨, C4⑩", [("C4", "25", 1), ("C4", "9", 1), ("C4", "10", 1)]),
                ],
                axis=[0, 0, -1],
            ),
            make_step(
                "6-2",
                "Lõi buồng đẩy động cơ bên Phải",
                "sec6_01_05",
                "backpack_core",
                "CHỈ BÊN PHẢI: Ghép khối nhỏ C4⑥+C5⑩ cài lên C4④; đồng thời bấm thanh ngàm bạc G2⑫ vào má vỏ A7③.",
                [
                    ms(1, "Bước ①: Lắp C4⑥ cùng C5⑩ ghép vào hộp đệm C4④", [("C4", "4", 1), ("C4", "6", 1), ("C5", "10", 1)]),
                    ms(2, "Bước ②: Gắn thanh móc bạc G2⑫ vào mặt dưới nắp động cơ A7③", [("A7", "3", 1), ("G2", "12", 1)]),
                ],
                lr_warning=True,
                axis=[1, 0, 0],
            ),
            make_step(
                "6-3",
                "Lõi buồng đẩy động cơ bên Trái",
                "sec6_01_05",
                "backpack_core",
                "CHỈ BÊN TRÁI (đối xứng 6-2): Ghép khối nhỏ C4⑤+C5⑪ cài lên C4③; đồng thời bấm thanh ngàm bạc G2⑫ vào má vỏ A7④.",
                [
                    ms(1, "Bước ①: Lắp C4⑤ cùng C5⑪ ghép vào hộp đệm C4③", [("C4", "3", 1), ("C4", "5", 1), ("C5", "11", 1)]),
                    ms(2, "Bước ②: Gắn thanh móc bạc G2⑫ vào mặt dưới nắp động cơ A7④", [("A7", "4", 1), ("G2", "12", 1)]),
                ],
                lr_warning=True,
                axis=[-1, 0, 0],
            ),
            make_step(
                "6-4",
                "Đóng vỏ buồng đẩy động cơ Phải",
                "sec6_01_05",
                "backpack_core",
                "Đặt lõi động cơ Phải 6-2 vào nửa khung C4⑲ (①), đóng nửa khung C4⑳ (②) rồi cài nắp bạc đỉnh G2⑨ (③).",
                [
                    ms(1, "Bước ①: Đặt lõi động cơ 6-2 vào vách khung Phải C4⑲ rồi đóng vách đối diện C4⑳", [("C4", "19", 1), ("C4", "20", 1)]),
                    ms(2, "Bước ②: Cài viền họng gió bạc G2⑨ khóa đỉnh buồng đẩy Phải", [("G2", "9", 1)]),
                ],
                lr_warning=True,
                axis=[1, 0, 0],
                prereqSteps=["6-2"],
            ),
            make_step(
                "6-5",
                "Đóng vỏ buồng đẩy động cơ Trái",
                "sec6_01_05",
                "backpack_core",
                "Đặt lõi động cơ Trái 6-3 vào nửa khung C4⑮ (①), đóng nửa khung C4⑯ (②) rồi cài nắp bạc đỉnh G2⑨ (③).",
                [
                    ms(1, "Bước ①: Đặt lõi động cơ 6-3 vào vách khung Trái C4⑮ rồi đóng vách đối diện C4⑯", [("C4", "15", 1), ("C4", "16", 1)]),
                    ms(2, "Bước ②: Cài viền họng gió bạc G2⑨ khóa đỉnh buồng đẩy Trái", [("G2", "9", 1)]),
                ],
                lr_warning=True,
                axis=[-1, 0, 0],
                prereqSteps=["6-3"],
            ),
            make_step(
                "6-6",
                "Gắn 2 buồng đẩy lên khung Backpack & ốp giáp sườn Phải",
                "sec6_06_09",
                "backpack_core",
                "BƯỚC HỢP THỂ: Dán PE 5, lắp 2 buồng đẩy 6-4 & 6-5 lên khung chính 6-1; sau đó ốp hai mảng giáp xanh đen A7⑥ & A7⑦ vào sườn Phải.",
                [
                    ms(1, "Bước ①: Dán kim loại PE 5 và ấn chặt hai buồng đẩy 6-4 (Phải) & 6-5 (Trái) vào khung chính 6-1", []),
                    ms(2, "Bước ②: Ốp hai tấm giáp hông sườn Phải A7⑥ (trên) và A7⑦ (dưới) lên thân Backpack", [("A7", "6", 1), ("A7", "7", 1)]),
                ],
                lr_warning=True,
                isCombineStep=True,
                axis=[0, 0, -1],
                prereqSteps=["6-1", "6-4", "6-5"],
            ),
            make_step(
                "6-7",
                "Ốp giáp sườn Trái & 4 Chuông Phản Lực Vernier Đa Lớp (×4)",
                "sec6_06_09",
                "backpack_verniers",
                "Ốp giáp sườn Trái A7⑨ & A7⑧ lên Backpack; đồng thời lắp dây chuyền 4 chuông phản lực Vernier gồm lõi bạc G2⑥+vàng E4① lồng trong vỏ E4④+A5④/A5⑤+E4⑧ (×4).",
                [
                    ms(1, "Bước ①: Ốp hai tấm giáp sườn Trái A7⑨ (trên) và A7⑧ (dưới) lên Backpack 6-6", [("A7", "9", 1), ("A7", "8", 1)]),
                    ms(2, "Bước ②: Ghép 4 lõi vòi phun bạc G2⑥ vào vành vàng E4① (×4)", [("G2", "6", 4), ("E4", "1", 4)]),
                    ms(3, "Bước ③: Xếp tầng 4 vỏ chuông E4④ + A5④ + A5⑤ + vành vàng E4⑧ rồi lồng 4 lõi vòi phun vào trong (×4)", [("E4", "4", 4), ("A5", "4", 4), ("A5", "5", 4), ("E4", "8", 4)]),
                ],
                qtyMult="x4",
                axis=[0, -1, -0.5],
                prereqSteps=["6-6"],
            ),
            make_step(
                "6-8",
                "Gắn 4 Chuông Vernier & ráp cặp yếm chắn khí động L/R",
                "sec6_06_09",
                "backpack_verniers",
                "Dán 4 vòng kim loại PE A vào miệng 4 chuông phản lực 6-7 rồi cắm lên đáy Backpack; đồng thời ráp cặp yếm chắn bên A7⑱+C4⑧ (Trái) và A7⑰+C4⑦ (Phải).",
                [
                    ms(1, "Bước ①: Dán vòng kim loại PE A ×4 vào miệng chuông và cắm cả 4 chuông Vernier 6-7 lên đáy Backpack", []),
                    ms(2, "Bước ②: Ráp hai cụm yếm chắn hông A7⑱+C4⑧ (Trái) và A7⑰+C4⑦ (Phải)", [("A7", "18", 1), ("C4", "8", 1), ("A7", "17", 1), ("C4", "7", 1)]),
                ],
                lr_warning=True,
                axis=[1, 0, 0],
                prereqSteps=["6-7"],
            ),
            make_step(
                "6-9",
                "Cặp thanh dẫn năng lượng trắng & hoàn thiện hai bên hông Backpack",
                "sec6_06_09",
                "backpack_hangers",
                "Ráp thanh dẫn trắng D2④ + C4⑫ + vàng G1㉑ (Trái) và D2⑤ + C4⑰ + vàng G1㉜ (Phải), ghép cùng yếm chắn 6-8 rồi ốp khóa hai bên hông Backpack.",
                [
                    ms(1, "Bước ①: Ráp thanh dẫn hông Trái: C4⑫ + dây trắng D2④ + chốt vàng G1㉛", [("C4", "12", 1), ("D2", "4", 1), ("G1", "31", 1)]),
                    ms(2, "Bước ②: Ráp thanh dẫn hông Phải: C4⑰ + dây trắng D2⑤ + chốt vàng G1㉜ rồi gắn cả 2 cùng yếm 6-8 lên hai bên Backpack", [("C4", "17", 1), ("D2", "5", 1), ("G1", "32", 1)]),
                ],
                lr_warning=True,
                axis=[1, 0, 0],
                prereqSteps=["6-8"],
            ),
            make_step(
                "6-10",
                "Cặp giá treo Double Fin Funnel trên đỉnh Backpack",
                "sec6_10_12",
                "backpack_hangers",
                "Lấy cặp ngàm A6⑬ ×2 (đã cắt sẵn trong Túi Phụ Đợt 2!) cắm thẳng lên 2 đỉnh buồng đẩy Backpack để chuẩn bị treo 12 cánh Double Fin Funnel.",
                [
                    ms(1, "Bước ①: Lấy sẵn cặp ngàm treo Funnel A6⑬ ×2 từ Túi Phụ Đợt 2", []),
                    ms(2, "Bước ②: Bấm chặt 2 ngàm treo A6⑬ ×2 lên hai đỉnh Backpack 6-9", [("A6", "13", 2)]),
                ],
                axis=[0, 1, 0],
                prereqSteps=["6-9"],
            ),
            make_step(
                "6-11",
                "Giá cài Beam Saber sau lưng (tùy chọn cấu hình đơn)",
                "sec6_10_12",
                "backpack_hangers",
                "Lắp C5㉓ (①), C4② (②), C5⑲ (③) vào bệ gá A7②; ghép chuôi kiếm dài C5㉑+C5⑱ và gài vào giá (dùng nếu muốn trưng bày 1 cánh Funnel + 1 Saber trên lưng).",
                [
                    ms(1, "Bước ①: Lắp chốt C5㉓, khớp C4② và nắp C5⑲ vào bệ đỡ A7②", [("A7", "2", 1), ("C5", "23", 1), ("C4", "2", 1), ("C5", "19", 1)]),
                    ms(2, "Bước ②: Ghép chuôi Beam Saber lưng C5㉑ + ngàm C5⑱ rồi gài vào bệ A7②", [("C5", "21", 1), ("C5", "18", 1)]),
                ],
                axis=[0, 1, 0],
            ),
            make_step(
                "6-12",
                "Khóa nắp trên/lưng Backpack & chọn cấu hình Double Fin Funnel",
                "sec6_10_12",
                "backpack_hangers",
                "Gắn 2 nắp đỉnh C4② & C4① cùng 2 khung nắp sau C4⑪ ×2 khóa lưng Backpack; chọn cắm 2 ngàm Funnel 6-10 (Double Fin Funnel) hoặc thay 1 bên bằng Saber 6-11.",
                [
                    ms(1, "Bước ①: Gắn cặp khóa đỉnh C4②, C4① và 2 khung nắp lưng C4⑪ ×2 lên mặt sau Backpack", [("C4", "2", 1), ("C4", "1", 1), ("C4", "11", 2)]),
                    ms(2, "Bước ②: Kiểm tra độ chắc chắn của cặp ngàm treo Double Fin Funnel trên đỉnh — hoàn thiện Section 6!", []),
                ],
                axis=[0, 0, -1],
                prereqSteps=["6-10", "6-11"],
            ),
        ],
    },
    # --------------------------------------------------------------------------
    # SECTION 7: NEW HYPER BAZOOKA (8 steps: 7-1 .. 7-8)
    # --------------------------------------------------------------------------
    {
        "id": 7,
        "code": "SEC-07",
        "name": "Súng Phóng Lựu (New Hyper Bazooka)",
        "wave": 3,
        "zone": "bazooka",
        "declared_runners": ["D1", "D2", "D3", "E4", "G1", "G2", "G3"],
        "steps": [
            make_step(
                "7-1",
                "Nòng trong trắng & hai nửa thân hộp súng Bazooka",
                "sec7_01_02",
                "bazooka",
                "Ghép hai nửa nòng trong trắng D2⑯ & D2⑮ thành ống trụ, rồi kẹp vào giữa hai nửa khung thân gunmetal D3④ & D3③.",
                [
                    ms(1, "Bước ①: Ép kín hai nửa ống nòng trong trắng D2⑯ và D2⑮", [("D2", "16", 1), ("D2", "15", 1)]),
                    ms(2, "Bước ②: Đặt ống nòng vào giữa hai nửa thân hộp súng D3④ và D3③ ép chặt", [("D3", "4", 1), ("D3", "3", 1)]),
                ],
                axis=[1, 0, 0],
            ),
            make_step(
                "7-2",
                "Giáp thân xám đậm, thanh vàng & sống ngắm Bazooka",
                "sec7_01_02",
                "bazooka",
                "Gắn sống trên D2①, 2 chốt D1⑯/⑰ và nắp D2⑲; cài 2 thanh vàng G1㉒/㉓ (①), kẹp 2 ốp sườn D1⑤/D1④ (②) rồi bấm thanh đáy trắng D2⑦ (③).",
                [
                    ms(1, "Bước ①: Lắp thanh ngắm D2①, 2 chốt hông D1⑯/D1⑰ và nút đầu D2⑲ lên thân 7-1", [("D2", "1", 1), ("D1", "16", 1), ("D1", "17", 1), ("D2", "19", 1)]),
                    ms(2, "Bước ②: Gắn 2 nẹp vàng G1㉒, G1㉓ vào rãnh hông rồi ốp 2 vỏ sườn D1⑤ và D1④", [("G1", "22", 1), ("G1", "23", 1), ("D1", "5", 1), ("D1", "4", 1)]),
                    ms(3, "Bước ③: Bấm thanh lót gầm trắng D2⑦ khóa phía dưới thân súng", [("D2", "7", 1)]),
                ],
                axis=[1, 0, 0],
                prereqSteps=["7-1"],
            ),
            make_step(
                "7-3",
                "Hộp đạn đuôi Bazooka & cặp vây tản nhiệt vàng",
                "sec7_03_05",
                "bazooka",
                "Ráp nắp tròn D3⑥+D3⑨ và hộp đạn D3⑩+D3⑧+D3⑪ thả vào đỉnh khoang đuôi; ốp 2 thanh trắng D2③/D2② và 2 lá vàng cam E4⑪ ×2 hai bên.",
                [
                    ms(1, "Bước ①: Ghép nắp tròn D3⑥+D3⑨ và hộp băng đạn D3⑩+D3⑧+D3⑪ thả vào đỉnh đuôi súng", [("D3", "6", 1), ("D3", "9", 1), ("D3", "10", 1), ("D3", "8", 1), ("D3", "11", 1)]),
                    ms(2, "Bước ②: Gắn 2 thanh trắng D2③, D2② và cặp cánh tản nhiệt vàng E4⑪ ×2 vào hai bên hộp đạn", [("D2", "3", 1), ("D2", "2", 1), ("E4", "11", 2)]),
                ],
                axis=[0, 1, 0],
                prereqSteps=["7-2"],
            ),
            make_step(
                "7-4",
                "Ốp hông trắng, ốc bạc & cụm tay cầm gập Bazooka",
                "sec7_03_05",
                "bazooka",
                "Cắm chốt G3② (①), gắn 2 ốp hông trắng D2⑨/D2⑩, 2 ốc bạc G2② ×2 và tấm lưng D3⑦ (②); đồng thời ráp tay cầm gập D1⑥+D1⑦ (①) + cần gập D1⑮ (②).",
                [
                    ms(1, "Bước ①: Gắn chốt G3②, cặp ốc bạc G2② ×2, hai ốp trắng D2⑨/D2⑩ và tấm lưng D3⑦ lên thân 7-3", [("G3", "2", 1), ("G2", "2", 2), ("D2", "9", 1), ("D2", "10", 1), ("D3", "7", 1)]),
                    ms(2, "Bước ②: Ráp cụm tay cầm gập rời: ghép đế D1⑥ vào D1⑦ rồi cắm trục tay cầm D1⑮", [("D1", "6", 1), ("D1", "7", 1), ("D1", "15", 1)]),
                ],
                axis=[1, 0, 0],
                prereqSteps=["7-3"],
            ),
            make_step(
                "7-5",
                "Loa thoát khí sau & lắp tay cầm gập vào bầu súng",
                "sec7_03_05",
                "bazooka",
                "Xếp tầng loa phụt G1④→D3①→D1②→D2⑫ lồng vào bầu D3⑤+D2⑬+D3②; kẹp 2 thanh vàng E4⑨ ×2 (①) rồi cắm đế tay cầm gập 7-4 từ dưới lên (②).",
                [
                    ms(1, "Bước ①: Xếp tầng vòng vàng G1④ → D3① → D1② → D2⑫ và ghép bầu trụ D3⑤ → D2⑬ → D3② lồng vào nhau", [("G1", "4", 1), ("D3", "1", 1), ("D1", "2", 1), ("D2", "12", 1), ("D3", "5", 1), ("D2", "13", 1), ("D3", "2", 1)]),
                    ms(2, "Bước ②: Cài cặp nẹp vàng cam E4⑨ ×2 hai bên bầu trụ rồi cắm cụm tay cầm gập 7-4 vào đáy", [("E4", "9", 2)]),
                ],
                axis=[0, 1, 0],
                prereqSteps=["7-4"],
            ),
            make_step(
                "7-6",
                "Ốp đôi bầu súng & thanh ngắm trắng đầu nòng",
                "sec7_06_08",
                "bazooka",
                "Ráp hai bên vỏ ốp D1⑬+D2⑥+D1① (Trái) và D1③+D2⑥+D1⑩ (Phải) kẹp quanh bầu súng 7-5; rồi gắn thanh ngắm trắng D2⑧ lên sống trên.",
                [
                    ms(1, "Bước ①: Ghép cụm ốp Trái (D1⑬+D2⑥+D1①) và Phải (D1③+D2⑥+D1⑩) bấm hai bên bầu 7-5", [("D1", "13", 1), ("D2", "6", 2), ("D1", "1", 1), ("D1", "3", 1), ("D1", "10", 1)]),
                    ms(2, "Bước ②: Bấm thanh ngắm trắng D2⑧ lên mặt trên cụm bầu súng", [("D2", "8", 1)]),
                ],
                axis=[1, 0, 0],
                prereqSteps=["7-5"],
            ),
            make_step(
                "7-7",
                "Nòng trắng kéo dài Telescoping & bản lề gập thân súng",
                "sec7_06_08",
                "bazooka",
                "Kẹp 2 nửa vỏ nòng trắng D2⑭ & D2⑰ quanh lõi D2⑪ (①) + chụp vành miệng D2⑱ (②); dán PE 21 và luồn nòng vào bầu 7-6; đồng thời ghép bản lề gập D1⑨+D1⑧.",
                [
                    ms(1, "Bước ①: Kẹp vỏ nòng D2⑭ & D2⑰ quanh lõi D2⑪ rồi chụp vòng miệng nòng D2⑱", [("D2", "14", 1), ("D2", "11", 1), ("D2", "17", 1), ("D2", "18", 1)]),
                    ms(2, "Bước ②: Dán PE 21 lên bầu 7-6, luồn nòng trắng vào bầu và ghép rời cặp bản lề D1⑨+D1⑧", [("D1", "9", 1), ("D1", "8", 1)]),
                ],
                axis=[0, 0, 1],
                prereqSteps=["7-6"],
            ),
            make_step(
                "7-8",
                "Ngàm treo Backpack & hợp thể hoàn thiện New Hyper Bazooka",
                "sec7_06_08",
                "bazooka",
                "BƯỚC HỢP THỂ: Ráp cụm móc treo lưng D1⑱+G3①+D1⑭+D1⑪, sau đó nối cụm nòng trước (7-7) + móc treo + bản lề D1⑨/⑧ vào thân sau (7-4) hoàn thiện siêu đại bác Bazooka!",
                [
                    ms(1, "Bước ①: Ráp cụm ngàm treo Backpack từ D1⑱, chốt trục G3①, D1⑭ và D1⑪", [("D1", "18", 1), ("G3", "1", 1), ("D1", "14", 1), ("D1", "11", 1)]),
                    ms(2, "Bước ②: Kết nối nòng trước 7-7, móc treo và bản lề gập vào thân sau 7-4 hoàn tất New Hyper Bazooka!", []),
                ],
                isCombineStep=True,
                axis=[0, 0, 1],
                prereqSteps=["7-4", "7-7"],
            ),
        ],
    },
    # --------------------------------------------------------------------------
    # SECTION 8: BEAM RIFLE (6 steps: 8-1 .. 8-6)
    # --------------------------------------------------------------------------
    {
        "id": 8,
        "code": "SEC-08",
        "name": "Súng Trường Laser (Beam Rifle)",
        "wave": 3,
        "zone": "rifle",
        "declared_runners": ["A2", "A7", "A9", "C1", "C5", "G1", "G2", "G3"],
        "steps": [
            make_step(
                "8-1",
                "Hai nửa khung súng Beam Rifle & chi tiết nạp năng lượng",
                "sec8_01_03",
                "rifle",
                "Gắn chốt G3① + chi tiết C5⑬ lên nửa thân Trái C1②; gắn C5⑥ + 2 mấu vàng G1①/G1㉗ + ốp C5⑫ lên nửa thân Phải C1③.",
                [
                    ms(1, "Bước ①: Gắn chốt trục G3① và miếng C5⑬ vào nửa khung súng Trái C1②", [("C1", "2", 1), ("G3", "1", 1), ("C5", "13", 1)]),
                    ms(2, "Bước ②: Gắn C5⑥, 2 chi tiết vàng G1① & G1㉗ cùng C5⑫ vào nửa khung súng Phải C1③", [("C1", "3", 1), ("C5", "6", 1), ("G1", "1", 1), ("G1", "37", 1), ("C5", "12", 1)]),
                ],
                axis=[1, 0, 0],
            ),
            make_step(
                "8-2",
                "Ép kín thân súng Beam Rifle & chốt đuôi",
                "sec8_01_03",
                "rifle",
                "Ép chặt hai nửa thân súng 8-1 (C1② & C1③) với nhau rồi đóng hai nút khóa C5③ & C5④ ở đuôi và báng súng.",
                [
                    ms(1, "Bước ①: Ép khít hai nửa thân súng 8-1 (C1② và C1③) tạo thân Beam Rifle liền khối", []),
                    ms(2, "Bước ②: Bấm hai nút khóa đuôi C5③ và C5④ chốt kín báng súng", [("C5", "3", 1), ("C5", "4", 1)]),
                ],
                axis=[1, 0, 0],
                prereqSteps=["8-1"],
            ),
            make_step(
                "8-3",
                "Sống lưng xanh đen, vòng vàng ống phóng lựu & thanh đáy",
                "sec8_01_03",
                "rifle",
                "Ghép quai xách A7⑪ lên sống lưng A2⑱ (từ Túi Phụ Đợt 1!) úp lên nóc súng; ấn vòng vàng G1㉙ vào đầu ống phóng lựu và bấm thanh đáy C5⑯.",
                [
                    ms(1, "Bước ①: Ghép tay xách A7⑪ lên thanh sống lưng xanh đen A2⑱ (Túi Phụ Đợt 1) rồi úp xuống nóc súng 8-2", [("A7", "11", 1), ("A2", "18", 1)]),
                    ms(2, "Bước ②: Bấm vòng miệng vàng G1㉙ vào đầu ống phóng dưới và gài thanh ray gầm C5⑯", [("G1", "29", 1), ("C5", "16", 1)]),
                ],
                axis=[0, 1, 0],
                prereqSteps=["8-2"],
            ),
            make_step(
                "8-4",
                "Kính ngắm trên & cặp giáp sườn súng dài L/R",
                "sec8_04_06_sec9",
                "rifle",
                "Gắn kính ngắm C1① (dán PE 18) + nắp C5⑨ lên đỉnh súng, rồi ốp hai thanh giáp sườn dài C5① (Trái) và C5② (Phải) bọc hai bên thân súng.",
                [
                    ms(1, "Bước ①: Gắn cụm kính ngắm C1① (PE 18) và nắp chốt C5⑨ lên sống trên Beam Rifle", [("C1", "1", 1), ("C5", "9", 1)]),
                    ms(2, "Bước ②: Ốp hai thanh giáp sườn đối xứng C5① (Trái) và C5② (Phải) dọc hai bên thân súng", [("C5", "1", 1), ("C5", "2", 1)]),
                ],
                lr_warning=True,
                axis=[1, 0, 0],
                prereqSteps=["8-3"],
            ),
            make_step(
                "8-5",
                "Đầu nòng loa che lửa kép, cảm biến & hốc bạc hông súng",
                "sec8_04_06_sec9",
                "rifle",
                "Ráp đầu nòng chính A2⑰ (Túi Phụ Đợt 1) + C1④ + vòng vàng G1㉖ và nòng dưới C5⑦ + A9⑨ (Túi Phụ Đợt 1) cắm phía trước; gắn C5⑧ và 2 khe bạc G2③ ×2 hai bên đuôi.",
                [
                    ms(1, "Bước ①: Ráp nòng laser chính A2⑰ (Túi Phụ) + C1④ + vòng vàng G1㉖ và đầu nòng dưới C5⑦ + A9⑨ (Túi Phụ) cắm vào mũi súng", [("A2", "17", 1), ("C1", "4", 1), ("G1", "36", 1), ("C5", "7", 1), ("A9", "9", 1)]),
                    ms(2, "Bước ②: Gắn chi tiết đuôi C5⑧ và cặp hốc tản nhiệt bạc G2③ ×2 lên hai bên báng súng", [("C5", "8", 1), ("G2", "3", 2)]),
                ],
                axis=[0, 0, 1],
                prereqSteps=["8-4"],
            ),
            make_step(
                "8-6",
                "Gắn bàn tay cầm súng vào tay nắm Beam Rifle",
                "sec8_04_06_sec9",
                "rifle",
                "BƯỚC HỢP THỂ (0 part mới): Tháo tách bàn tay cầm súng đã ráp ở bước 3-11 (A9③/④ + A9⑦/⑧ + B2⑤ + G4⑬) kẹp chặt vào tay cầm Beam Rifle 8-5.",
                [
                    ms(1, "Bước ①: Tách phần ngón cái/ngón trỏ của bàn tay cầm vũ khí (đã ráp ở 3-11) luồn vào vòng cò súng 8-5", []),
                    ms(2, "Bước ②: Đóng kín mu bàn tay B2⑤ khóa chặt Beam Rifle sẵn sàng gắn lên tay phải Gundam!", []),
                ],
                isCombineStep=True,
                axis=[0, -1, 0],
                prereqSteps=["3-11", "8-5"],
            ),
        ],
    },
    # --------------------------------------------------------------------------
    # SECTION 9: BEAM SABER (1 step: 9-1)
    # --------------------------------------------------------------------------
    {
        "id": 9,
        "code": "SEC-09",
        "name": "Thanh Kiếm Năng Lượng (Beam Saber)",
        "wave": 3,
        "zone": "saber",
        "declared_runners": ["C5", "G6"],
        "steps": [
            make_step(
                "9-1",
                "Cắm lưỡi kiếm hồng trong suốt Beam Saber",
                "sec8_04_06_sec9",
                "saber",
                "Lấy lưỡi năng lượng hồng trong suốt G6① (đã cắt sẵn trong Túi Phụ Đợt 1!) cắm thẳng vào đầu chuôi kiếm C5⑳ tạo thanh Beam Saber phát sáng.",
                [
                    ms(1, "Bước ①: Chuẩn bị chuôi kiếm C5⑳ và lấy lưỡi kiếm hồng trong G6① từ Túi Phụ Đợt 1", [("C5", "20", 1)]),
                    ms(2, "Bước ②: Cắm chốt lưỡi kiếm G6① thẳng vào đầu chuôi C5⑳ hoàn thiện Beam Saber", [("G6", "1", 1)]),
                ],
                axis=[0, 0, 1],
            ),
        ],
    },
    # --------------------------------------------------------------------------
    # SECTION 10: SHIELD SYSTEM (7 steps: 10-1 .. 10-7)
    # --------------------------------------------------------------------------
    {
        "id": 10,
        "code": "SEC-10",
        "name": "Khiên Chắn & Tên Lửa (Shield System)",
        "wave": 3,
        "zone": "shield",
        "declared_runners": ["A4", "C2", "C3", "C4", "C5", "G1", "G3", "G4", "G5"],
        "steps": [
            make_step(
                "10-1",
                "Lõi sống lưng khiên & viền khung xanh đen/vàng",
                "sec10_01_03",
                "shield",
                "Cài khóa C4⑬ (①), lõi tròn C2① (②) vào thân trắng C2③ rồi úp lưng xanh đen A4⑭ (Túi Phụ Đợt 1, ③); gắn cặp nẹp C4㉒/㉓ và chi tiết vàng G1⑤/㉑.",
                [
                    ms(1, "Bước ①: Gắn chốt C4⑬ và trụ C2① lên thân trắng C2③ rồi úp tấm lưng A4⑭ (từ Túi Phụ Đợt 1)", [("C4", "13", 1), ("C2", "3", 1), ("C2", "1", 1), ("A4", "14", 1)]),
                    ms(2, "Bước ②: Gắn 2 mấu vàng G1⑤, G1㉑ và 2 sống sườn xanh đen C4㉒, C4㉓ dọc lõi khiên", [("G1", "5", 1), ("G1", "21", 1), ("C4", "22", 1), ("C4", "23", 1)]),
                ],
                axis=[0, 0, 1],
            ),
            make_step(
                "10-2",
                "Mặt khiên phân mảng trắng & giáp giữa Midnight Navy",
                "sec10_01_03",
                "shield",
                "Gắn khóa đỉnh C4㉔ + 2 viền trắng C2⑪/C2⑩; ốp mảng xanh đen bên Phải C3①+C3② rồi ốp mảng bên Trái C3④+C3③ cùng tấm đỉnh trắng C2⑯.",
                [
                    ms(1, "Bước ①: Gắn chốt đỉnh C4㉔ và cặp viền mép trắng C2⑪, C2⑩ lên lõi 10-1", [("C4", "24", 1), ("C2", "11", 1), ("C2", "10", 1)]),
                    ms(2, "Bước ②: Ốp 2 mảnh xanh đen bên Phải C3①, C3② vào mặt trước khiên", [("C3", "1", 1), ("C3", "2", 1)]),
                    ms(3, "Bước ③: Ốp 2 mảnh xanh đen bên Trái C3④, C3③ và tấm chóp trắng C2⑯", [("C3", "4", 1), ("C3", "3", 1), ("C2", "16", 1)]),
                ],
                lr_warning=True,
                axis=[0, 0, 1],
                prereqSteps=["10-1"],
            ),
            make_step(
                "10-3",
                "Cánh viền mặt ngoài hai bên & chóp đỉnh khiên",
                "sec10_01_03",
                "shield",
                "Ghép 2 dải viền hai màu C3⑤+C2⑬ và C3⑥+C2⑫; ốp hai mép trắng C2⑰/C2⑱ cùng 2 dải viền lên hai cạnh khiên, rồi bấm chi tiết đỉnh C5⑤.",
                [
                    ms(1, "Bước ①: Ghép cặp thanh viền hai màu C3⑤+C2⑬ (trên) và C3⑥+C2⑫ (dưới)", [("C3", "5", 1), ("C2", "13", 1), ("C3", "6", 1), ("C2", "12", 1)]),
                    ms(2, "Bước ②: Gắn 2 mép trắng C2⑰, C2⑱ và bấm cả hai thanh viền hai màu dọc cạnh khiên 10-2", [("C2", "17", 1), ("C2", "18", 1)]),
                    ms(3, "Bước ③: Bấm chi tiết chóp đầu khiên C5⑤ hoàn thiện mặt trước", [("C5", "5", 1)]),
                ],
                lr_warning=True,
                axis=[1, 0, 0],
                prereqSteps=["10-2"],
            ),
            make_step(
                "10-4",
                "Cụm pháo Beam Cannon đỉnh khiên & sống gầm",
                "sec10_04_07",
                "shield",
                "Ráp cụm đầu pháo C5⑮+C5㉒+G1㉚+C2④, ghép C5⑰+vàng G1㉝ trượt lên chóp khiên; lật mặt sau lắp đầu vàng G1㉕, thanh sống trắng C2⑭ và khối C4㉖.",
                [
                    ms(1, "Bước ①: Ráp cụm đầu pháo khiên từ C5⑮, C5㉒ và cặp G1㉚+C2④", [("C5", "15", 1), ("C5", "22", 1), ("G1", "30", 1), ("C2", "4", 1)]),
                    ms(2, "Bước ②: Cài C5⑰ + đầu vàng G1㉝ và đẩy đầu pháo vào mũi trên mặt khiên 10-3", [("C5", "17", 1), ("G1", "33", 1)]),
                    ms(3, "Bước ③: Lật mặt sau lắp mấu vàng G1㉕, thanh sống C2⑭ và khung gầm C4㉖", [("G1", "25", 1), ("C2", "14", 1), ("C4", "26", 1)]),
                ],
                axis=[0, 0, -1],
                prereqSteps=["10-3"],
            ),
            make_step(
                "10-5",
                "Khung xương mặt sau, cảm biến xanh & cánh đuôi khiên",
                "sec10_04_07",
                "shield",
                "Dán PE 19, lắp C5㉔/㉕ + C2⑦/⑥; gắn chốt C2⑤ + cặp khung tăng cứng C4⑱/㉑; bấm 2 mắt xanh G5②/③ và cặp lưỡi đuôi trắng C2⑨/⑧.",
                [
                    ms(1, "Bước ①: Dán kim loại PE 19, gắn C5㉔, C5㉕ và cặp giáp dưới C2⑦, C2⑥ lên mặt sau khiên 10-4", [("C5", "24", 1), ("C5", "25", 1), ("C2", "7", 1), ("C2", "6", 1)]),
                    ms(2, "Bước ②: Gắn khóa C2⑤ và cặp sườn tăng cứng xanh đen C4⑱, C4㉑", [("C2", "5", 1), ("C4", "18", 1), ("C4", "21", 1)]),
                    ms(3, "Bước ③: Bấm 2 cảm biến xanh G5②, G5③ và 2 cánh đuôi trắng C2⑨, C2⑧ khóa đuôi khiên", [("G5", "2", 1), ("G5", "3", 1), ("C2", "9", 1), ("C2", "8", 1)]),
                ],
                lr_warning=True,
                axis=[0, 0, -1],
                prereqSteps=["10-4"],
            ),
            make_step(
                "10-6",
                "Ổ phóng 4 quả tên lửa chống hạm mặt trong khiên",
                "sec10_04_07",
                "shield",
                "Nạp 4 đầu đạn tên lửa xanh G5⑨ ×4 vào bệ phóng C2②, khóa nắp C2⑮ rồi bấm vào mặt trong phía dưới khiên 10-5.",
                [
                    ms(1, "Bước ①: Nạp 4 quả tên lửa xanh G5⑨ ×4 vào giá giữ C2② và chốt đuôi C2⑮", [("C2", "2", 1), ("G5", "9", 4), ("C2", "15", 1)]),
                    ms(2, "Bước ②: Bấm cụm ổ phóng 4 tên lửa vào rãnh mặt trong đuôi khiên 10-5", []),
                ],
                axis=[0, 0, -1],
                prereqSteps=["10-5"],
            ),
            make_step(
                "10-7",
                "Khớp tay đòn treo khiên & gắn lên cẳng tay Trái",
                "sec10_04_07",
                "shield",
                "BƯỚC HỢP THỂ: Ráp cụm khớp đa trục G4⑥+G3⑫/⑪+G4⑧+G3⑩, bấm vào lưng khiên 10-6 rồi kẹp chắc lên cẳng tay Trái RX-93 ν Gundam!",
                [
                    ms(1, "Bước ①: Ráp tay đòn nối khiên từ G4⑥, G3⑫, G3⑪, chốt G4⑧ và ngàm kẹp G3⑩", [("G4", "6", 1), ("G3", "12", 1), ("G3", "11", 1), ("G4", "8", 1), ("G3", "10", 1)]),
                    ms(2, "Bước ②: Cắm khớp nối vào giữa lưng khiên 10-6 rồi kẹp lên mặt ngoài cẳng tay Trái hoàn tất Section 10!", []),
                ],
                isCombineStep=True,
                axis=[0, 0, -1],
                prereqSteps=["10-6"],
            ),
        ],
    },
    # --------------------------------------------------------------------------
    # SECTION 11: 12 DOUBLE FIN FUNNELS & RACK (7 steps: 11-1 .. 11-7)
    # --------------------------------------------------------------------------
    {
        "id": 11,
        "code": "SEC-11",
        "name": "12 Thanh Double Fin Funnel & Trạm Sạc",
        "wave": 4,
        "zone": "funnels",
        "declared_runners": ["B1", "C6", "E1", "E2", "E3", "E4", "E5", "E6", "F2", "G4"],
        "steps": [
            make_step(
                "11-1",
                "6 Bộ ngàm kẹp trạm sạc Fin Funnel (×6)",
                "sec11_01_03",
                "funnel_dock",
                "Ghép cặp má kẹp E3④ ×2 vào đế giữ C6③ từ hai bên — sản xuất đồng loạt 6 bộ ngàm kẹp (E3④ ×12, C6③ ×6).",
                [
                    ms(1, "Bước ①: Xếp sẵn 6 đế C6③ thành hàng ngang trên bàn làm việc", [("C6", "3", 6)]),
                    ms(2, "Bước ②: Bấm cặp má kẹp E3④ ×2 từ hai bên vào mỗi đế C6③ tạo 6 bộ ngàm trạm sạc (×6)", [("E3", "4", 12)]),
                ],
                qtyMult="x6",
                axis=[1, 0, 0],
            ),
            make_step(
                "11-2",
                "2 Thanh ray trạm sạc 6 khoang (×2)",
                "sec11_01_03",
                "funnel_dock",
                "Đặt 3 bộ ngàm 11-1 lên thanh ngang B1⑤ (từ Túi Phụ Đợt 2!), rồi bấm 3 chốt sau C6④ ×3 và 3 chốt trước C6⑤ ×3 khóa khoang (×2).",
                [
                    ms(1, "Bước ①: Đặt 3 bộ ngàm 11-1 lên mỗi thanh ray trắng B1⑤ (Túi Phụ Đợt 2) (×2)", [("B1", "5", 2)]),
                    ms(2, "Bước ②: Bấm 3 vách sau C6④ ×3 và 3 vách trước C6⑤ ×3 khóa chặt hai bên mỗi thanh ray (×2)", [("C6", "4", 6), ("C6", "5", 6)]),
                ],
                qtyMult="x2",
                axis=[0, 1, 0],
                prereqSteps=["11-1"],
            ),
            make_step(
                "11-3",
                "Chốt đầu nối ray & trụ đứng trạm sạc",
                "sec11_01_03",
                "funnel_dock",
                "Gắn 2 đầu nối trắng B1⑬ ×2 (từ Túi Phụ Đợt 2!) vào đầu mỗi thanh ray 11-2 (①, ②) và chuẩn bị trụ đứng trung tâm F2③.",
                [
                    ms(1, "Bước ①: Cài 2 ngàm nối B1⑬ ×2 (Túi Phụ Đợt 2) vào đầu trong của hai thanh ray 11-2", [("B1", "13", 2)]),
                    ms(2, "Bước ②: Chuẩn bị trụ đứng trung tâm F2③ để lắp hai cánh trạm sạc ở bước 11-4", [("F2", "3", 1)]),
                ],
                axis=[1, 0, 0],
                prereqSteps=["11-2"],
            ),
            make_step(
                "11-4",
                "Hợp thể Trạm Sạc & Đế trưng bày 12 Fin Funnel",
                "sec11_04_06",
                "funnel_dock",
                "BƯỚC HỢP THỂ: Cắm hai cánh ray 11-3 vào hai bên trụ đứng F2③ rồi cắm trụ đứng xuống tấm đế chữ nhật F2① hoàn thiện trạm trưng bày Funnel.",
                [
                    ms(1, "Bước ①: Cắm hai cánh thanh ray 11-3 vào hai hốc ngang trên đỉnh trụ F2③", []),
                    ms(2, "Bước ②: Ấn trụ F2③ thẳng xuống tấm đế chữ nhật F2① khóa chặt trạm sạc", [("F2", "1", 1)]),
                ],
                isCombineStep=True,
                axis=[0, 1, 0],
                prereqSteps=["11-3"],
            ),
            make_step(
                "11-5",
                "DÂY CHUYỀN 24 LÁ CÁNH FIN FUNNEL (×24 — Lắp hàng loạt!)",
                "sec11_04_06",
                "funnel_blade",
                "SẢN XUẤT DÂY CHUYỀN 24 LÁ CÁNH: Trải 24 lõi E1① ra bàn → gắn đầu vàng E4⑤ + 48 chốt trắng E2① + sống E3① → ốp 2 vỏ trắng E2③ & E2② → bấm mảng vàng E5① (①) & chốt vàng cam E4⑦ (②) (×24)!",
                [
                    ms(1, "Bước ①: Trải 24 lõi E1① ra bàn; gắn đồng loạt đầu vàng E4⑤ ×24, cặp chốt trắng E2① ×48 và thanh sống E3① ×24", [("E1", "1", 24), ("E4", "5", 24), ("E2", "1", 48), ("E3", "1", 24)]),
                    ms(2, "Bước ②: Ốp đồng loạt 24 vỏ trắng trên E2③ ×24 và 24 vỏ trắng dưới E2② ×24 bọc thân lá cánh", [("E2", "3", 24), ("E2", "2", 24)]),
                    ms(3, "Bước ③: Bấm đồng loạt 24 tấm giáp vàng E5① ×24 (①) rồi khóa 24 chốt vàng cam E4⑦ ×24 (②)", [("E5", "1", 24), ("E4", "7", 24)]),
                ],
                qtyMult="x24",
                axis=[0, 1, 0],
            ),
            make_step(
                "11-6",
                "DÂY CHUYỀN 12 KHỚP BẢN LỀ TRUNG TÂM FIN FUNNEL (×12)",
                "sec11_04_06",
                "funnel_hinge",
                "Xếp tầng 12 cụm lõi bản lề E3③ → E6② → E4⑥ → E3②; ghép 12 bộ chốt E3⑤+E3⑥ kẹp hai đầu và dán tấm kim loại PE B ×12 (×12).",
                [
                    ms(1, "Bước ①: Xếp tầng 12 cụm lõi bản lề theo thứ tự E3③ → E6② → vàng cam E4⑥ → E3② (×12)", [("E3", "3", 12), ("E6", "2", 12), ("E4", "6", 12), ("E3", "2", 12)]),
                    ms(2, "Bước ②: Ghép 12 bộ đầu khớp E3⑤ + E3⑥ cài hai đầu bản lề và dán chi tiết kim loại PE B ×12 (×12)", [("E3", "5", 12), ("E3", "6", 12)]),
                ],
                qtyMult="x12",
                axis=[1, 0, 0],
            ),
            make_step(
                "11-7",
                "HỢP THỂ 12 THANH FIN FUNNEL & KẾT NỐI ĐÔI CÁNH 6+6 (×12)",
                "sec11_07",
                "funnel_stack",
                "BƯỚC ĐẠI HỢP THỂ: Cắm từng cặp 2 lá cánh 11-5 vào mỗi bản lề 11-6 tạo 12 thanh Fin Funnel, chốt khóa đen E6① ×24 hai bên bản lề; liên kết thành 2 bộ cánh 6+6 bằng lược nối G4① ×5 & G4② ×5!",
                [
                    ms(1, "Bước ①: Cắm 24 lá cánh 11-5 thành 12 cặp vào 12 bản lề 11-6 rồi bấm 24 chốt khóa đen E6① ×24 giữ chặt hai bên khớp gập", [("E6", "1", 24)]),
                    ms(2, "Bước ②: Gài 5 lược nối G4① ×5 và 5 lược nối G4② ×5 liên kết 12 thanh thành Đôi Cánh 6 Trái + 6 Phải (hoặc cắm trưng bày lên trạm 11-4!)", [("G4", "1", 5), ("G4", "2", 5)]),
                ],
                qtyMult="x12",
                isCombineStep=True,
                axis=[1, 0, 0],
                prereqSteps=["11-4", "11-5", "11-6"],
            ),
        ],
    },
    # --------------------------------------------------------------------------
    # SECTION 12: ACTION BASE & FULL-LOADOUT GRAND FINALE (3 steps: 12-1 .. 12-3)
    # --------------------------------------------------------------------------
    {
        "id": 12,
        "code": "SEC-12",
        "name": "Đế Action Base & Tổng Hợp Thể Full-Loadout",
        "wave": 4,
        "zone": "stand_final",
        "declared_runners": ["A3", "F1", "F2", "F3", "G4"],
        "steps": [
            make_step(
                "12-1",
                "Đế trưng bày Action Base chịu lực khóa cóc",
                "sec12_01",
                "action_base",
                "Ráp thanh răng F1①+F1④+F1⑤+F1⑩ và thanh chống F2④+F2⑦, kẹp cùng chốt F1② vào giữa vỏ trụ F2⑤ & F2⑥; gắn khóa chân F1③+F1⑦ và 2 ray đáy F1⑧/⑨ (①) khóa xuống tấm Base Plate lớn (②).",
                [
                    ms(1, "Bước ①: Kẹp khóa cóc F1④ & F1⑤ vào giữa hai thanh răng nâng hạ F1① và F1⑩", [("F1", "1", 1), ("F1", "4", 1), ("F1", "5", 1), ("F1", "10", 1)]),
                    ms(2, "Bước ②: Ghép thanh chống chéo F2④+F2⑦, đặt cùng cụm thanh răng và chốt F1② vào giữa vỏ trụ F2⑤ & F2⑥", [("F2", "4", 1), ("F2", "7", 1), ("F1", "2", 1), ("F2", "5", 1), ("F2", "6", 1)]),
                    ms(3, "Bước ③: Gắn chân gài F1③+F1⑦ vào đuôi thanh chống, kẹp 2 thanh ray đáy F1⑧ & F1⑨ (①) rồi cắm khóa xuống tấm Base Plate (②)", [("F1", "3", 1), ("F1", "7", 1), ("F1", "8", 1), ("F1", "9", 1)]),
                ],
                axis=[0, 1, 0],
            ),
            make_step(
                "12-2",
                "HỢP THỂ BACKPACK LÊN LƯNG & CẮM TRỤ ACTION BASE",
                "sec12_02",
                "action_base",
                "BƯỚC HỢP THỂ: Gắn Backpack hoàn chỉnh (6-12) lên lưng RX-93 ν Gundam (5-14); lấy đầu nối A3⑤ (đã cắt sẵn trong Túi Phụ Đợt 1!) cắm đỉnh trụ Action Base 12-1 rồi treo Gundam vững chãi lên đế!",
                [
                    ms(1, "Bước ①: Ấn chặt cụm Backpack (6-12) vào khoang chốt sau lưng RX-93 ν Gundam (5-14)", []),
                    ms(2, "Bước ②: Lấy chốt chuyển A3⑤ (Túi Phụ Đợt 1) cắm lên đỉnh trụ Action Base 12-1 rồi gài đáy Backpack lên trụ đế", [("A3", "5", 1)]),
                ],
                isCombineStep=True,
                axis=[0, 0, -1],
                prereqSteps=["5-14", "6-12", "12-1"],
            ),
            make_step(
                "12-3",
                "TỔNG HỢP THỂ FULL-LOADOUT: 12 Double Fin Funnel, Bazooka, Rifle, Shield & Thanh Bay!",
                "sec12_03",
                "final_loadout",
                "BƯỚC HOÀN THIỆN CUỐI CÙNG: Gắn cặp ngàm G4④ ×2 treo Đôi Cánh 12 Fin Funnel (11-7) lên Backpack, gập gá New Hyper Bazooka (7-8) sau lưng, cầm Beam Rifle (8-6) + Shield (10-7), rồi lắp 2 thanh đỡ trong suốt F3③+F3①×3+F3② (×2) chống cánh!",
                [
                    ms(1, "Bước ①: Gắn cặp ngàm treo G4④ ×2 lên hai bộ cánh 6+6 Fin Funnel (11-7) và móc cân đối lên hai đỉnh Backpack", [("G4", "4", 2)]),
                    ms(2, "Bước ②: Gập New Hyper Bazooka (7-8) gài sau lưng Backpack (hoặc cầm tay); trang bị Beam Rifle (8-6) tay Phải & Khiên (10-7) tay Trái", []),
                    ms(3, "Bước ③: Nối 2 bộ thanh chống bay trong suốt F3③ → F3①×3 → F3② (×2) cắm xuống đế Action Base đỡ trọng lượng 12 Double Fin Funnel — HOÀN TẤT KIỆT TÁC!", [("F3", "3", 2), ("F3", "1", 6), ("F3", "2", 2)]),
                ],
                isCombineStep=True,
                axis=[0, 0, -1],
                prereqSteps=["7-8", "8-6", "10-7", "11-7", "12-2"],
            ),
        ],
    },
]

# ==============================================================================
# OPTIMAL RUNNER PICKUP ORDER PER CHAPTER (RE-ENGINEERED RUNNER-FIRST BOOK)
# ==============================================================================
# Engineered so:
#  - Wave 1 unlocks Head (Pickups 1..7) -> Torso (8..10) -> Waist (11) -> Arms/Shoulders (12..22),
#    retiring 7 huge frames (A1, A2, A3, A4, A8, A9, G6) with 7 stragglers pre-cut!
#  - Wave 2 unlocks Legs in strict bottom-up/frame-first flow (5-1 -> 5-2 -> 5-10 -> 5-3..5-5 -> 5-6 -> 5-7..5-8 -> 5-11..5-14),
#    retiring 5 leg frames (A6, B1, B2, B3, B4) with 6 stragglers pre-cut!
#  - Wave 3 skips already-retired A2, A4, A6, A9, G6 and cascades Backpack -> Bazooka -> Rifle & Saber -> Shield,
#    retiring 14 weapon/backpack runners!
#  - Wave 4 skips already-retired A3, B1 and cascades Funnel Rack -> x24 Blades -> x12 Hinges -> 6+6 Wings -> Action Base -> Grand Finale,
#    retiring all 11 remaining runners!
WAVE_RUNNER_ORDER = {
    1: [
        "G5", "G6", "A1", "A2", "C3", "G3", "G1",   # Head unlocks 1-1 -> 1-2 -> 1-3! (Retires G6, A1, A2)
        "A3", "G4", "A6",                            # Torso 2-1..2-10 100% unlocked! (Retires A3)
        "A4",                                        # Waist 4-1..4-8 100% unlocked! (Retires A4)
        "A8", "A5", "B3", "C6", "E5", "B2", "A9", "E4", "C5", "G2", "B4",  # Arms & Waist skirts! (Retires A8, A9)
    ],
    2: [
        "B3", "B2", "B1", "G5", "B4", "G2", "A6", "E5", "G1", "G4",
    ],
    3: [
        "A7", "C4", "C5", "G1", "G2", "A5", "E4", "D2",   # Backpack + Saber complete!
        "D3", "D1", "G3",                                  # New Hyper Bazooka complete!
        "C1",                                              # Beam Rifle complete!
        "C2", "C3", "G5", "G4",                            # Shield complete!
    ],
    4: [
        "C6", "E3", "F2",                                  # Funnel display rack 11-1..11-4!
        "E1", "E2", "E4", "E5",                            # x24 Funnel blades 11-5!
        "E6", "G4",                                        # x12 Hinges 11-6 & 6+6 Wings 11-7!
        "F1", "F3",                                        # Action Base 12-1..12-2 & Grand Finale 12-3!
    ],
}


def compute_metrics_and_new_book():
    # Build lookup maps
    step_by_id = {}
    step_sec = {}
    for sec in SECTIONS:
        for st in sec["steps"]:
            step_by_id[st["step"]] = st
            step_sec[st["step"]] = sec

    # Retirement wave lookup from WAVES metadata
    retire_wave = {}
    for w in WAVES:
        for r in w["retire"]:
            retire_wave[r] = w["wave"]

    # 1) Authentic original manual metrics across ALL 96 steps
    total_pieces = 0
    runner_totals = Counter()
    orig_diagram_switches = 0
    orig_substep_pickups = 0
    prev_runner = None

    for sec in SECTIONS:
        for st in sec["steps"]:
            step_runners = []
            for r, p, qty in st["parts"]:
                total_pieces += qty
                runner_totals[r] += qty
                if r != prev_runner:
                    orig_diagram_switches += 1
                    prev_runner = r
                if r not in step_runners:
                    step_runners.append(r)
            orig_substep_pickups += len(step_runners)

    # 2) Simulate Re-Engineered Runner-First Instruction Book (4 Chapters, 59 Pickups)
    # Assign every step's part allocation `(step_id, runner, num, qty)` to the EXACT wave it is cut in:
    # - Normally cut in `sec["wave"]`
    # - EXCEPT if `retire_wave[runner] < sec["wave"]`, then it is a STRAGGLER pre-cut in `retire_wave[runner]`!
    cut_allocations = defaultdict(list)  # (cut_wave, runner) -> list of dicts
    straggler_total_pcs = 0

    for sec in SECTIONS:
        sec_wave = sec["wave"]
        for st in sec["steps"]:
            for r, p, qty in st["parts"]:
                rw = retire_wave[r]
                is_straggler = rw < sec_wave
                cut_wave = rw if is_straggler else sec_wave
                if is_straggler:
                    straggler_total_pcs += qty
                cut_allocations[(cut_wave, r)].append({
                    "secId": sec["id"],
                    "secCode": sec["code"],
                    "secWave": sec_wave,
                    "step": st["step"],
                    "stepTitle": st["title"],
                    "num": p,
                    "qty": qty,
                    "isStraggler": is_straggler,
                })

    # Track per-step cut parts & unlocked steps & snapped micro-steps
    step_cut_counts = defaultdict(Counter)  # step_id -> Counter[(runner, num)]
    unlocked_steps_set = set()
    executed_microsteps = set()  # (step_id, order)

    chapters = []
    pickup_counter = 0

    for wave_meta in WAVES:
        w = wave_meta["wave"]
        ordered_runners = WAVE_RUNNER_ORDER[w]

        # Sanity check that ordered_runners matches exact runners allocated to wave w
        allocated_runners_w = {r for (cw, r) in cut_allocations.keys() if cw == w}
        assert set(ordered_runners) == allocated_runners_w, (
            f"Wave {w} runner mismatch: ordered={sorted(ordered_runners)} vs allocated={sorted(allocated_runners_w)}"
        )

        chapter_pickups = []
        chapter_pieces = 0
        chapter_unlocked_total = 0

        for r in ordered_runners:
            pickup_counter += 1
            allocs = cut_allocations[(w, r)]
            total_cut_count = sum(a["qty"] for a in allocs)
            chapter_pieces += total_cut_count
            distinct_nums = sorted({a["num"] for a in allocs}, key=lambda x: int(x))
            is_final = (retire_wave[r] == w)

            # Group trayDrops by (isStraggler, secId, secCode, tray)
            drop_groups = defaultdict(list)
            for a in allocs:
                if a["isStraggler"]:
                    tray_name = STRAGGLER_TRAY
                else:
                    tray_name = SECTION_TRAY_MAP[a["secId"]]
                gkey = (a["isStraggler"], a["secId"], a["secCode"], tray_name)
                drop_groups[gkey].append({
                    "num": a["num"],
                    "qty": a["qty"],
                    "step": a["step"],
                    "stepTitle": a["stepTitle"],
                })

            tray_drops = []
            for (is_strag, sec_id, sec_code, tray_name) in sorted(drop_groups.keys()):
                parts_list = drop_groups[(is_strag, sec_id, sec_code, tray_name)]
                # Sort parts nicely by numeric part num then step order
                parts_list.sort(key=lambda x: (int(x["num"]), x["step"]))
                drop_obj = {
                    "tray": tray_name,
                    "secCode": sec_code,
                    "isStraggler": is_strag,
                    "parts": parts_list,
                }
                if is_strag:
                    drop_obj["targetTray"] = SECTION_TRAY_MAP[sec_id]
                tray_drops.append(drop_obj)

            # Apply cuts to per-step cut inventory
            for a in allocs:
                step_cut_counts[a["step"]][(r, a["num"])] += a["qty"]

            # Determine immediate snap-able micro-steps (`sameRunnerSubAssemblies`)
            # for steps in THIS wave `w` that touch runner `r` and now have ALL required pieces cut!
            same_runner_subs = []
            for sec in SECTIONS:
                if sec["wave"] != w:
                    continue
                for st in sec["steps"]:
                    sid = st["step"]
                    for m in st["microSteps"]:
                        mkey = (sid, m["order"])
                        if mkey in executed_microsteps:
                            continue
                        mparts = m["parts"]
                        if not mparts:
                            continue
                        # Check if all parts in this microStep are now cut for this step
                        all_ms_cut = all(
                            step_cut_counts[sid][(mr, mp)] >= mq
                            for (mr, mp, mq) in mparts
                        )
                        if not all_ms_cut:
                            continue
                        # Ensure earlier non-empty micro-steps of the same step are also ready
                        earlier_ok = all(
                            all(
                                step_cut_counts[sid][(er, ep)] >= eq
                                for (er, ep, eq) in prev_m["parts"]
                            )
                            for prev_m in st["microSteps"]
                            if prev_m["order"] < m["order"]
                        )
                        if not earlier_ok:
                            continue
                        # Check that this microStep genuinely uses runner `r` (or just became ready on `r`)
                        ms_runners = {mr for (mr, _, _) in mparts}
                        total_ms_qty = sum(mq for (_, _, mq) in mparts)
                        # Only show meaningful snap-together actions (>=2 pieces, or attaching to an earlier micro-step)
                        if total_ms_qty >= 2 or m["order"] > 1:
                            same_runner_only = (ms_runners == {r})
                            same_runner_subs.append({
                                "step": sid,
                                "stepTitle": st["title"],
                                "order": m["order"],
                                "label": m["label"],
                                "sameRunnerOnly": same_runner_only,
                                "parts": mparts,
                            })
                            executed_microsteps.add(mkey)

            # Determine newly unlocked steps (`unlockedStepsNow`)!
            # Loop to fixed point so chained combine steps (e.g. 5-13 -> 5-14, or 12-1 -> 12-2) unlock in exact order!
            unlocked_now = []
            changed = True
            while changed:
                changed = False
                for sec in SECTIONS:
                    # Only unlock steps belonging to waves <= current wave (and with prereqs satisfied)
                    if sec["wave"] > w:
                        continue
                    for st in sec["steps"]:
                        sid = st["step"]
                        if sid in unlocked_steps_set:
                            continue
                        # 1) All plastic parts for this step must be 100% cut
                        parts_ready = all(
                            step_cut_counts[sid][(pr, pp)] >= pq
                            for (pr, pp, pq) in st["parts"]
                        )
                        if not parts_ready:
                            continue
                        # 2) All prerequisite steps (for combine steps / straggler-only steps) must be unlocked
                        prereqs = st.get("prereqSteps", [])
                        if not all(pr_id in unlocked_steps_set for pr_id in prereqs):
                            continue
                        unlocked_steps_set.add(sid)
                        unlocked_now.append(sid)
                        changed = True

            chapter_unlocked_total += len(unlocked_now)
            rmeta = RUNNERS[r]
            chapter_pickups.append({
                "pickupNumber": pickup_counter,
                "wave": w,
                "runner": r,
                "runnerName": rmeta["name"],
                "color": rmeta["color"],
                "mat": rmeta["mat"],
                "isFinalPickup": is_final,
                "totalCutCount": total_cut_count,
                "distinctPartNumbers": distinct_nums,
                "trayDrops": tray_drops,
                "sameRunnerSubAssemblies": same_runner_subs,
                "unlockedStepsNow": unlocked_now,
            })

        chapters.append({
            "chapter": w,
            "wave": w,
            "code": wave_meta["code"],
            "title": wave_meta["title"],
            "summary": wave_meta["summary"],
            "trays": wave_meta["trays"],
            "retire": wave_meta["retire"],
            "stragglers": wave_meta["stragglers"],
            "pickupCount": len(chapter_pickups),
            "pieceCount": chapter_pieces,
            "unlockedStepCount": chapter_unlocked_total,
            "runnerPickups": chapter_pickups,
        })

    smart_wave_pickups = pickup_counter
    one_pass_pickups = len(runner_totals)
    total_steps = sum(len(s["steps"]) for s in SECTIONS)

    metrics = {
        "totalPieces": total_pieces,
        "distinctRunners": one_pass_pickups,
        "totalSteps": total_steps,
        "totalSections": len(SECTIONS),
        "origDiagramSwitches": orig_diagram_switches,
        "origSubstepPickups": orig_substep_pickups,
        "smartWavePickups": smart_wave_pickups,
        "onePassPickups": one_pass_pickups,
        "pickupReductionPct": round(100.0 * (1.0 - smart_wave_pickups / orig_substep_pickups), 1),
        "switchReductionPct": round(100.0 * (1.0 - smart_wave_pickups / orig_diagram_switches), 1),
    }

    new_book = {
        "title": "Sách Hướng Dẫn Tái Thiết Kế — Cắt Theo Runner (RX-93 ν Gundam Double Fin Funnel)",
        "subtitle": f"4 Chương Cắt Gom Thông Minh • {smart_wave_pickups} Lượt Cầm Runner • Cắt Trước {straggler_total_pcs} Part Lẻ • Vứt Sớm 12 Khung Ngay Nửa Đầu",
        "totalPickups": smart_wave_pickups,
        "totalStragglerPieces": straggler_total_pcs,
        "chapters": chapters,
    }

    return metrics, new_book


def validate_dataset(data):
    """Strict engineering invariant suite — fails loudly on ANY violation."""
    expected_steps = [
        # Sec 1 (3)
        "1-1", "1-2", "1-3",
        # Sec 2 (10)
        "2-1", "2-2", "2-3", "2-4", "2-5", "2-6", "2-7", "2-8", "2-9", "2-10",
        # Sec 3 (15)
        "3-2", "3-3", "3-4", "3-5", "3-6", "3-7", "3-8", "3-9", "3-10",
        "3-11", "3-12", "3-13", "3-14", "3-15", "3-16",
        # Sec 4 (10)
        "4-1", "4-2", "4-3", "4-4", "4-5", "4-6", "4-7", "4-8", "4-9", "4-10",
        # Sec 5 (14)
        "5-1", "5-2", "5-3", "5-4", "5-5", "5-6", "5-7", "5-8", "5-9",
        "5-10", "5-11", "5-12", "5-13", "5-14",
        # Sec 6 (12)
        "6-1", "6-2", "6-3", "6-4", "6-5", "6-6", "6-7", "6-8", "6-9", "6-10", "6-11", "6-12",
        # Sec 7 (8)
        "7-1", "7-2", "7-3", "7-4", "7-5", "7-6", "7-7", "7-8",
        # Sec 8 (6)
        "8-1", "8-2", "8-3", "8-4", "8-5", "8-6",
        # Sec 9 (1)
        "9-1",
        # Sec 10 (7)
        "10-1", "10-2", "10-3", "10-4", "10-5", "10-6", "10-7",
        # Sec 11 (7)
        "11-1", "11-2", "11-3", "11-4", "11-5", "11-6", "11-7",
        # Sec 12 (3)
        "12-1", "12-2", "12-3",
    ]
    assert len(expected_steps) == 96, f"Expected 96 steps, got {len(expected_steps)}"
    assert len(data["sections"]) == 12, f"Expected 12 sections, got {len(data['sections'])}"
    assert len(data["runners"]) == 37, f"Expected 37 runners, got {len(data['runners'])}"

    actual_steps = []
    part_counter_new = Counter()
    step_wave_map = {}

    for sec in data["sections"]:
        for st in sec["steps"]:
            actual_steps.append(st["step"])
            step_wave_map[st["step"]] = sec["wave"]
            # Required keys check
            for key in ("step", "title", "qtyMult", "lr_warning", "isCombineStep", "pageKey", "desc", "diagramKind", "microSteps", "parts"):
                assert key in st, f"Step {st['step']} missing key {key}"
            assert 2 <= len(st["microSteps"]) <= 4, f"Step {st['step']} microSteps len={len(st['microSteps'])}"
            for idx, m in enumerate(st["microSteps"], 1):
                assert m["order"] == idx, f"Step {st['step']} microStep order mismatch"
                assert m["label"], f"Step {st['step']} empty microStep label"
            # Verify microSteps parts match step parts 100%
            ms_c = Counter()
            for m in st["microSteps"]:
                for r, p, q in m["parts"]:
                    assert r in data["runners"], f"Unknown runner {r} in {st['step']}"
                    ms_c[(r, p)] += q
            st_c = Counter()
            for r, p, q in st["parts"]:
                st_c[(r, p)] += q
                part_counter_new[(r, p)] += q
            assert ms_c == st_c, f"Step {st['step']} microSteps vs parts mismatch: {ms_c} != {st_c}"

    assert actual_steps == expected_steps, (
        f"Step ID mismatch!\nMissing: {set(expected_steps)-set(actual_steps)}\nExtra: {set(actual_steps)-set(expected_steps)}"
    )

    # Compare 100% lossless part parity against existing compact_data.json
    compact_path = "/home/antigravity/src/compact_data.json"
    if os.path.exists(compact_path):
        old = json.load(open(compact_path, encoding="utf-8"))
        part_counter_old = Counter()
        for sec in old["sections"]:
            for st in sec["steps"]:
                for r, p, q in st["parts"]:
                    part_counter_old[(r, p)] += q
        assert part_counter_new == part_counter_old, (
            f"LOSSLESS PARITY FAILURE vs compact_data.json!\n"
            f"New - Old: {part_counter_new - part_counter_old}\n"
            f"Old - New: {part_counter_old - part_counter_new}"
        )

    # Validate newBook invariants
    nb = data["newBook"]
    assert len(nb["chapters"]) == 4, "newBook must have exactly 4 chapters"
    total_book_cuts = 0
    all_unlocked = []
    final_retired_runners = []
    pickup_nums = []

    for ch in nb["chapters"]:
        w = ch["wave"]
        assert len(ch["runnerPickups"]) > 0, f"Chapter {w} has no runnerPickups"
        ch_retired = []
        for pk in ch["runnerPickups"]:
            pickup_nums.append(pk["pickupNumber"])
            for k in (
                "pickupNumber", "wave", "runner", "runnerName", "color", "mat",
                "isFinalPickup", "totalCutCount", "distinctPartNumbers",
                "trayDrops", "sameRunnerSubAssemblies", "unlockedStepsNow",
            ):
                assert k in pk, f"Pickup #{pk.get('pickupNumber')} missing key {k}"
            assert pk["wave"] == w
            assert pk["totalCutCount"] > 0
            assert len(pk["trayDrops"]) > 0
            drop_sum = sum(p["qty"] for td in pk["trayDrops"] for p in td["parts"])
            assert drop_sum == pk["totalCutCount"], (
                f"Pickup #{pk['pickupNumber']} ({pk['runner']}) drop_sum {drop_sum} != totalCutCount {pk['totalCutCount']}"
            )
            total_book_cuts += pk["totalCutCount"]
            if pk["isFinalPickup"]:
                ch_retired.append(pk["runner"])
                final_retired_runners.append(pk["runner"])
            for sid in pk["unlockedStepsNow"]:
                assert step_wave_map[sid] == w, (
                    f"Step {sid} belongs to Wave {step_wave_map[sid]} but unlocked in Wave {w}!"
                )
                all_unlocked.append(sid)
        assert sorted(ch_retired) == sorted(ch["retire"]), (
            f"Wave {w} retired mismatch: {sorted(ch_retired)} != {sorted(ch['retire'])}"
        )

    assert pickup_nums == list(range(1, len(pickup_nums) + 1)), "pickupNumber not sequential 1..N"
    assert total_book_cuts == data["metrics"]["totalPieces"], (
        f"newBook total cuts {total_book_cuts} != totalPieces {data['metrics']['totalPieces']}"
    )
    assert len(all_unlocked) == 96 and set(all_unlocked) == set(expected_steps), (
        f"newBook unlocked steps mismatch! count={len(all_unlocked)}, missing={set(expected_steps)-set(all_unlocked)}"
    )
    # Verify topological unlock ordering: every prereq step unlocked BEFORE or AT the same pickup!
    unlock_pos = {sid: idx for idx, sid in enumerate(all_unlocked)}
    for sec in data["sections"]:
        for st in sec["steps"]:
            for pre in st.get("prereqSteps", []):
                assert unlock_pos[pre] < unlock_pos[st["step"]], (
                    f"Topological order violation: {st['step']} unlocked before prereq {pre}!"
                )
    assert len(final_retired_runners) == 37 and set(final_retired_runners) == set(data["runners"].keys()), (
        f"Not every runner retired exactly once! {len(final_retired_runners)}"
    )

    print("ALL VALIDATION INVARIANTS PASSED 100%!")


def main():
    metrics, new_book = compute_metrics_and_new_book()
    data = {
        "kitName": KIT_NAME,
        "metrics": metrics,
        "runners": RUNNERS,
        "waves": WAVES,
        "sections": SECTIONS,
        "newBook": new_book,
    }
    validate_dataset(data)

    out_path = "/home/antigravity/src/kit_complete.json"
    with open(out_path, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=2)

    print(f"\nGenerated: {out_path} ({os.path.getsize(out_path):,} bytes)")
    print(f"Metrics: {json.dumps(metrics, ensure_ascii=False, indent=2)}")
    print("\nChapter Summary:")
    for ch in new_book["chapters"]:
        print(
            f"  Chapter {ch['chapter']} ({ch['code']}): {ch['pickupCount']} pickups, "
            f"{ch['pieceCount']} pcs cut, {ch['unlockedStepCount']} steps unlocked, "
            f"retires {len(ch['retire'])} runners: {ch['retire']}"
        )
        for pk in ch["runnerPickups"]:
            ret_tag = " [RETIRE!]" if pk["isFinalPickup"] else ""
            sub_cnt = len(pk["sameRunnerSubAssemblies"])
            print(
                f"    #{pk['pickupNumber']:02d} {pk['runner']:3s}{ret_tag:10s} | "
                f"cut={pk['totalCutCount']:3d} pcs ({len(pk['distinctPartNumbers']):2d} nums) | "
                f"subs={sub_cnt:2d} | unlocks={pk['unlockedStepsNow']}"
            )


if __name__ == "__main__":
    main()
