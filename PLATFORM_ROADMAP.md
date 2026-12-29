# PLATFORM_ROADMAP.md — Bản Thiết Kế Kiến Trúc & Chiến Lược Sản Phẩm Open-Core Web SaaS

> **Dự án gốc (Seed Product):** RX-93 ν Gundam — 3D Studio *(Farmer's Creation 1/100 MG Double Fin Funnel)*  
> **Định hướng mở rộng:** Nền tảng **Open-Core Web SaaS** hướng dẫn lắp ráp 3D/2D tương tác & tối ưu công thái học cho mọi dòng mô hình lắp ráp vật lý (**Gunpla • LEGO/Technic • Resin GK • Mô hình Quân sự**) — tên mã kiến trúc: **KitForge Studio** *(working title)*  
> **Vai trò tác giả:** Principal Platform Architect (Round 5 — Milestone `R5-M5`)  
> **Ngày lập:** 2026-12-29 | **Trạng thái:** Kiến trúc mục tiêu sẵn sàng triển khai ngay sau Round 5

---

## Mục Lục

- [0. Tóm Tắt Điều Hành & Kiểm Toán Hiện Trạng (Executive Summary & Baseline Audit)](#0-tóm-tắt-điều-hành--kiểm-toán-hiện-trạng-executive-summary--baseline-audit)
- [1. Phần 1 — Tách Dữ Liệu Khỏi Mã Nguồn (Data-Driven Multi-Kit Architecture)](#1-phần-1--tách-dữ-liệu-khỏi-mã-nguồn-data-driven-multi-kit-architecture)
- [2. Phần 2 — Luồng AI Tự Động Hóa Từ Video / Sách Scan (Ingestion Pipeline)](#2-phần-2--luồng-ai-tự-động-hóa-từ-video--sách-scan-ingestion-pipeline)
- [3. Phần 3 — Chiến Lược Open-Core (SaaS + Community Skill trên GitHub + MCP)](#3-phần-3--chiến-lược-open-core-saas--community-skill-trên-github--mcp)
- [4. Phần 4 — Hạ Tầng Triển Khai & Chi Phí Vận Hành (Cloud Architecture & Unit Economics)](#4-phần-4--hạ-tầng-triển-khai--chi-phí-vận-hành-cloud-architecture--unit-economics)
- [5. Phần 5 — Lộ Trình 3 Giai Đoạn (MVP 4 Tuần → Community Beta → Thương Mại Hóa B2C & B2B)](#5-phần-5--lộ-trình-3-giai-đoạn-mvp-4-tuần--community-beta--thương-mại-hóa-b2c--b2b)

---

## 0. Tóm Tắt Điều Hành & Kiểm Toán Hiện Trạng (Executive Summary & Baseline Audit)

### 0.1 Luận điểm sản phẩm & Lợi thế cạnh tranh (Startup Thesis)

Ứng dụng **RX-93 ν Gundam — 3D Studio** hiện tại đã chứng minh thành công **Product-Market Fit ở cấp độ nguyên mẫu đơn lẻ**: giải quyết trọn vẹn 4 nỗi đau thực sự của người chơi mô hình lắp ráp phức tạp mà sách giấy truyền thống không bao giờ làm được:
1. **Giảm mệt mỏi lục hộp đổi vỉ:** Thuật toán sắp xếp trình tự lắp hợp lệ theo đồ thị phụ thuộc (DAG) cắt giảm lượt rút vỉ từ `271` xuống `99` (`-63.5%` ở chế độ từng bước) và xuống `67` (`-75.3%` ở chế độ 21 trạm cắt-lắp).
2. **Kiểm kê chống thiếu/lỗi đúc ngay lúc khui hộp:** Bảng kiểm kê trực quan 40 mục (37 vỉ nhựa + Đế Base + Photo-Etch A47 + Tờ Decal) tách bạch hoàn toàn khỏi trạng thái vứt vỏ khi lắp.
3. **Hướng dẫn 3D + 2D đồng bộ 3 chế độ Decal:** Giải quyết triệt để quy trình lắp thô sạch rồi dán decal 1 lượt (`batch_end`) kèm cảnh báo bẫy decal lõi kín (`#181`).
4. **Trải nghiệm xưởng kỹ thuật mượt trên cả Desktop lẫn Mobile** với khả năng xuất video timelapse `.webm`.

Tuy nhiên, để trở thành **sản phẩm đầu tay khởi nghiệp SaaS**, nền tảng không thể chỉ là một "3D viewer gắn cứng cho 1 mẫu Gundam". Giá trị doanh nghiệp (defensible moat) của **KitForge Studio** nằm ở **bộ ba tích hợp**:

> **Chuẩn dữ liệu mở (`kit-manifest.json`)** + **Pipeline AI số hóa sách/video có đối soát kho vỉ chống bịa part (HITL)** + **Động cơ tối ưu công thái học lắp ráp đa ngành**

### 0.2 Kiểm toán định lượng hiện trạng Codebase RX-93 (Verified Baseline Audit)

Mọi quyết định tái kiến trúc trong tài liệu này đều neo chặt vào các số liệu đo đạc trực tiếp từ kho mã nguồn `/home/antigravity` trước thời điểm tách nền tảng:

| Hạng mục / Tệp nguồn | Số liệu đo thực tế | Nút thắt kiến trúc đơn-kit (Single-Kit Coupling) | Tác động khi mở rộng lên 1.000+ kit |
|---|---|---|---|
| `public/bundle.js` | **`3,759,374` bytes (`3.59 MB`)** | `src/client.js:4–5` nhúng tĩnh `kit_complete.json` (`955 KB`) + `manualPack.json` (`1.95 MB`) — **`~77.2%` (`2.90 MB`) là dữ liệu cứng của riêng RX-93**. Phần code ứng dụng + Three.js `0.173.0` + Firebase SDK chỉ chiếm `~858 KB`. | Không thể thêm kit thứ 2 vào bundle tĩnh; tốc độ tải trang đầu (TTI) trên 4G bị nghẽn do phải tải & parse gần 3 MB dữ liệu trước khi render. |
| `src/manualPack.json` vs `public/manuals/*.webp` | **`1,945,389` B** (base64) vs **`1,457,918` B** (`37` file WebP) | Lưu trùng lặp 100% 37 trang scan dưới dạng base64 bên trong JS bundle (phình thêm `+33.4%` overhead mã hóa base64) trong khi bản WebP gốc vẫn nằm trên đĩa. | Lãng phí băng thông, bộ nhớ RAM trình duyệt tăng vọt trên thiết bị di động (iOS Safari dễ crash WebGL). |
| `src/sculptParts.js` | **`4,392` dòng (`197.2 KB`)** | Dựng hình 3D thủ tục (procedural Three.js) cứng cho `329` cụm part RX-93, `VERIFIED_RUNNER_OVERRIDES`, `POST_ASSEMBLY_DECAL_ZONES` (`DZ-01..DZ-10`), `SECTION_WORKBENCH_CENTERS`, `COMBINE_ANIMATIONS`. | Mỗi bộ kit mới đòi hỏi viết tay hàng nghìn dòng code Three.js — không thể scale theo mô hình SaaS. |
| `src/manual2d.js` | **`3,979` dòng (`221.0 KB`)** | Hardcode `DEFAULT_RUNNERS_META`, template vẽ SVG 2D theo `diagramKind`, `MASTER_DECAL_ZONES`, `RUNNER_VISUAL_CROPS` (`40` tọa độ cắt của `runners_a..d.webp`) và `RUNNER_FALLBACK_PARTS`. | Khó bảo trì; tọa độ cắt ảnh runner và sơ đồ decal bị trói vào code thay vì dữ liệu manifest. |
| `src/client.js` | **`6,264` dòng (`261.6 KB`)** | Hardcode `ORIG_PAGES_MANIFEST` (`37` trang), `STORAGE_KEY_V3 = 'rx93_studio_state_v3'`, cùng giải pháp tình thế nhồi state UI vào chuỗi `<!--rx93:{...}-->` trong trường `notes` (`<= 1000` ký tự). | Ràng buộc chặt vòng đời UI với RX-93; giới hạn `1000` ký tự `notes` sẽ tràn ngay với kit > 150 bước hoặc > 40 vùng decal. |
| `firestore.rules` & `src/firebaseClient.js` | **`123` dòng** rules + **`189` dòng** client | Khóa cứng document ID `/buildSessions/rx93_${uid}`, đúng **`9` trường cố định**, danh sách tĩnh `validStepIds()` (`100` ID) & `validRunnerIds()` (`37` vỉ `A1..G6`) viết cứng trong security rules. | Không thể lưu tiến độ cho bất kỳ bộ kit nào khác ngoài RX-93 nếu không viết lại schema và quyền truy cập cơ sở dữ liệu. |
| 5 Kịch bản Python nội bộ (`scripts/*.py` + root) | **`3,563` dòng** (`204.5 KB`) | Gồm: `crop_all_manual_pages.py` (`519` dòng, Pillow), `optimize_96_steps.py` (`279` dòng), `build_stations.py` (`311` dòng), `build_complete_kit.py` (`2,170` dòng), `build_kit_data.py` (`284` dòng) + nguồn video `VID_20261226_211506.mp4` (`67.9 MB`). | **Tài sản lõi quý giá:** Đã chứng minh hoàn chỉnh thuật toán làm phẳng sách, tối ưu DAG và kiểm toán bảo toàn 100% part — sẵn sàng công nghiệp hóa thành Pipeline AI tự động! |
| Hạ tầng Cloud Run hiện tại | `rx93-3d-studio` (`asia-south1`, Starter Tier) | Express `server.js` (`49` dòng) stateless, `--max=1 --no-cpu-boost`, không có Object Storage CDN riêng, không có Async Queue/Worker cho tác vụ AI nặng. | Đủ cho demo 1 kit tĩnh, chưa chịu được tải upload video/PDF, AI worker chạy dài phút và lưu trữ hàng nghìn gói GLB/WebP. |

---

## 1. Phần 1 — Tách Dữ Liệu Khỏi Mã Nguồn (Data-Driven Multi-Kit Architecture)

### 1.1 Kiến trúc Universal Multi-Kit Runtime

Nguyên tắc kiến trúc cốt lõi của Phần 1 là **đảo ngược sự phụ thuộc (Inversion of Control)**: mã nguồn ứng dụng (`Viewer Shell + Engine`) hoàn toàn **mù về bộ kit cụ thể (kit-agnostic)**; toàn bộ danh tính bộ kit, danh mục vỉ/túi, tọa độ cắt ảnh, đồ thị lắp ráp, vị trí decal, bảng màu vật liệu và đường dẫn asset 2D/3D đều được mô tả bởi một hợp đồng bất biến duy nhất: **`kit-manifest.json` (v1.0)**.

```mermaid
flowchart LR
    subgraph CDN["Edge CDN (Cloudflare R2 + Cache)"]
        M["kits/{slug}/kit-manifest.json\n(~80-120 KB gzip)"]
        W["manuals/*.webp + runners/*.webp\n(Lazy per-step & ±2 prefetch)"]
        G["models/*.glb\n(Draco + Meshopt + KTX2)"]
    end

    subgraph Runtime["Universal KitForge Web Runtime (~850 KB raw / ~245 KB Brotli)"]
        L["KitLoader & Schema Validator"]
        A["Category Domain Adapter\n(Gunpla | LEGO | Resin GK | Military)"]
        R2D["2D Blueprint & Hotspot Engine\n(Scan Overlay + Parametric SVG)"]
        R3D["3D Studio Engine (Three.js)\n(GLB Loader | Proxy Blockout | Legacy Procedural)"]
        WF["Workflow & Search Engine\n(Low-Swap Steps | Stations | Part Search)"]
        ST["Persistence Adapter\n(IndexedDB Offline + Cloud Sync API)"]
    end

    M --> L
    L --> A
    A --> R2D
    A --> R3D
    A --> WF
    W -. "On-demand fetch" .-> R2D
    G -. "Progressive LOD stream" .-> R3D
    WF <--> ST
```

### 1.2 Ma trận tổng quát hóa đa thể loại mô hình (Cross-Category Domain Mapping)

Thay vì dùng tên khái niệm đóng cứng vào Gunpla (`runner`), lược đồ v1.0 chuẩn hóa trừu tượng **`supplyUnits`** cùng trường `category` để một engine duy nhất phục vụ tự nhiên cả 4 thị trường mô hình lớn:

| Khái niệm trong `kit-manifest.json` | Gunpla / Mecha (`gunpla_mecha`) | LEGO / Technic (`brick_technic`) | Resin Garage Kit (`resin_gk`) | Mô hình Quân sự (`military_scale`) |
|---|---|---|---|---|
| **Đơn vị cung ứng (`supplyUnits[].kind`)** | `runner` (Vỉ nhựa `A1..G6`) + `accessory` (`PE_A47`, `DECAL`, `BASE`) | `bag` (Túi số `BAG-1..BAG-12`) hoặc `color_bin` (Khay màu) | `resin_bag` / `cast_gate` (Túi chi tiết resin đúc, chi tiết kim loại) | `sprue` (`A, B, C`), `photo_etch` (`PE-A`), `track_link` (Xích rời) |
| **Định danh mảnh (`partCode`)** | `A1-7` (Vỉ + số trên vỉ) | `3001-DBG` (Design ID + Color ID) | `HEAD-04` hoặc `R3-12` | `B14`, `PE-7`, `TRK-L` |
| **Cơ chế chế tác (`stepFlags` / `prepTags`)** | `under_gate`, `lr_mirror`, `internal_decal_trap`, `clear_part` | `submodel_callout`, `gear_mesh_check`, `axle_length_1:1` | `wash_mold_release`, `brass_pinning`, `heat_straighten`, `putty_seam` | `cement_required`, `fold_photo_etch`, `variant_early_late`, `paint_before_glue` |
| **Chế độ màu 3D (`materialModes`)** | `verified_gk` (Sơn chuẩn), `primer_cad` (Xám lót), `xray_ghost`, `frame_only` | `official_brick`, `color_coded_by_bag`, `xray_technic_gears` | `resin_ivory` (Màu nhựa đúc thô), `primer_cad`, `painted_master` | `bare_plastic`, `primer_cad`, `camo_scheme_a/b` (Ngụy trang lịch sử) |
| **Mục tiêu tối ưu thứ tự (`workflows`)** | Giảm lượt rút vỉ từ hộp (Desk LRU 6 slot + Hub `G1..G6`) | Gom bước dùng chung nhóm gạch hiếm & sub-module đối xứng | Gom công đoạn cắt cổng đúc (pour stub) → khoan chốt đồng → sơn lót | Gom chi tiết cùng màu sơn nội thất/ngoại thất trước khi dán kín thân |

### 1.3 Đặc tả trường chuẩn `kit-manifest.json` v1.0 (Schema Field Reference)

| Nhóm trường | Đường dẫn | Kiểu dữ liệu | Bắt buộc | Mô tả & Quy tắc kiểm duyệt |
|---|---|---|---|---|
| **Định danh & Phiên bản** | `manifestVersion`, `kitId`, `slug`, `category`, `brand`, `scale` | `string` (SemVer, slug kebab-case, enum) | Có | `manifestVersion` cố định `"1.0.0"`. `kitId` bất biến toàn cục (ví dụ `"rx93-fc-mg-dff"`). `category` ∈ `["gunpla_mecha", "brick_technic", "resin_gk", "military_scale", "other"]`. |
| **Siêu dữ liệu & Pháp lý** | `metadata` (`title`, `i18n`, `grade`, `pieceCount`, `estimatedHours`, `licenseType`, `contentHash`) | `object` | Có | `licenseType` ∈ `["private_byo", "clean_room_community", "official_oem"]` dùng làm cổng kiểm soát bản quyền tự động tại CDN & Catalog. |
| **Tài nguyên CDN** | `assets` (`cdnBaseUrl`, `manuals[]`, `runnerSheets{}`, `models`, `decals{}`) | `object` | Có | Mọi đường dẫn là relative path ghép với `cdnBaseUrl`. `models` hỗ trợ 3 tầng: `fidelityLevel` (`1 \| 2 \| 3`), `compression: ["draco", "meshopt", "ktx2"]`, `chunks[]` tải theo Section, và `fallbackProceduralHints` (giữ tương thích adapter RX-93). |
| **Vỉ & Phụ kiện** | `supplyUnits[]` (`id`, `kind`, `label`, `colorHex`, `materialClass`, `expectedParts[]`, `visualCrop`) | `array<object>` | Có | **`expectedParts`** là danh sách chân lý (source of truth) mọi mã part tồn tại trên vỉ (kèm `qty`) dùng để chặn đứng AI bịa part. `visualCrop` lưu đồng thời pixel gốc (`sheet`, `sheetW`, `sheetH`, `x`, `y`, `w`, `h`) và tỷ lệ chuẩn hóa `[0..1]` (`normBox`). |
| **Mục & Bước lắp (DAG)** | `sections[]` → `steps[]` | `array<object>` | Có | Mỗi bước có `stepId`, `prereqSteps[]` (đảm bảo DAG không chu trình), `parts[]` (`{ unitId, partNum, qty }`), `microSteps[]`, `axis` (`[x,y,z]` vector nổ 3D), `cameraPreset`, `meshBindings[]` (tên node trong GLB), `hotspots2d[]` (tọa độ chuẩn hóa trên trang scan), `decals[]`, `warnings[]`. |
| **Hệ thống Decal** | `masterDecalZones[]` | `array<object>` | Tùy chọn | Thống nhất `MASTER_DECAL_ZONES` (2D) và `POST_ASSEMBLY_DECAL_ZONES` (3D) về một nguồn duy nhất: `id`, `title`, `stepRefs[]`, `decalIds[]`, `hasInternalTrap`, `cameraPreset`, `teardownTip`, `sheetRef`. |
| **Luồng công việc tối ưu** | `workflows` (`stepWorkflow`, `stationWorkflow`) | `object` | Có | Kết quả tiền tính toán (precomputed, deterministic) của Optimizer Engine: thứ tự bước giảm rút hộp, trạng thái `keep/desk/pick/retire` từng bước, danh sách `hubUnits[]` và micro-stations. |
| **Cấu hình mặc định Viewer** | `viewerDefaults` | `object` | Có | Camera khởi đầu, preset ánh sáng IBL (`studio_neutral`, `hangar_dark`), `defaultColorMode`, `defaultDecalMode`, `colorModes[]`, `decalModes[]`, `unitScaleMm`. |

### 1.4 Ví dụ đầy đủ `kit-manifest.json` v1.0 (Hợp lệ 100% cú pháp JSON)

#### Ví dụ A — Kit #001: RX-93 ν Gundam (`rx93-fc-mg-dff`, Gunpla/GK — trích đoạn chuẩn hóa đầy đủ từ codebase)

> *Ghi chú:* Ví dụ dưới đây hợp lệ 100% cú pháp JSON & khóa ngoại nội bộ (trích gọn `SEC-01` bước `1-1..1-2` cùng 7 đơn vị vỉ/phụ kiện đại diện; bản đầy đủ 96 bước / 40 mục của Kit #001 được sinh tự động bởi `scripts/export_rx93_manifest.py`).

```json
{
  "manifestVersion": "1.0.0",
  "kitId": "rx93-fc-mg-dff",
  "slug": "rx93-fc-mg-dff",
  "category": "gunpla_mecha",
  "brand": "Farmer's Creation (Fortune Meow GK Style)",
  "scale": "1/100",
  "metadata": {
    "title": "RX-93 ν Gundam (Double Fin Funnel Custom Ver.)",
    "shortTitle": "RX-93 ν Gundam",
    "grade": "MG / GK 1/100",
    "releaseYear": 2025,
    "difficulty": 5,
    "estimatedBuildHours": 28,
    "totals": {
      "pieces": 1037,
      "supplyUnits": 40,
      "plasticRunners": 37,
      "accessories": 3,
      "sections": 12,
      "steps": 96,
      "decalZones": 10,
      "decalMeshes3d": 44
    },
    "i18n": {
      "defaultLocale": "vi",
      "supportedLocales": ["vi", "en"]
    },
    "license": {
      "visibility": "private_byo",
      "manualScanOwnership": "user_supplied_private",
      "meshOrigin": "original_procedural_and_glb",
      "attribution": "KitForge Studio Reference Kit #001"
    },
    "contentHash": "sha256:8f41c92a7b0e4c1d9e8a6f5b4c3d2e1f0a9b8c7d6e5f4a3b2c1d0e9f8a7b6c5d",
    "updatedAt": "2026-12-29T02:45:00Z"
  },
  "assets": {
    "cdnBaseUrl": "https://assets.kitforge.io/kits/rx93-fc-mg-dff/v1",
    "thumbnails": {
      "cover": "thumbnails/cover_640.webp",
      "hero": "manuals/cover.webp"
    },
    "manuals": [
      {
        "pageKey": "cover",
        "pageNumber": 1,
        "group": "runners",
        "groupLabel": "Bìa & Sơ Đồ Runner",
        "title": "Bìa Kit Màu — Farmer's Creation 1/100 RX-93 Double Fin Funnel",
        "path": "manuals/cover.webp",
        "width": 620,
        "height": 877,
        "colorSpace": "srgb",
        "firstStep": "12-3",
        "isCover": true
      },
      {
        "pageKey": "runners_a",
        "pageNumber": 2,
        "group": "runners",
        "groupLabel": "Bìa & Sơ Đồ Runner",
        "title": "Sơ Đồ Khung Nhựa Runner (Trang 1: A1 – B2)",
        "path": "manuals/runners_a.webp",
        "width": 544,
        "height": 727,
        "colorSpace": "grayscale",
        "firstStep": "1-1",
        "isCover": false
      },
      {
        "pageKey": "runners_b",
        "pageNumber": 3,
        "group": "runners",
        "groupLabel": "Bìa & Sơ Đồ Runner",
        "title": "Sơ Đồ Khung Nhựa Runner (Trang 2: B3 – D3)",
        "path": "manuals/runners_b.webp",
        "width": 594,
        "height": 719,
        "colorSpace": "grayscale",
        "firstStep": "2-1",
        "isCover": false
      },
      {
        "pageKey": "runners_d",
        "pageNumber": 5,
        "group": "runners",
        "groupLabel": "Bìa & Sơ Đồ Runner",
        "title": "Sơ Đồ Runner G3–G6, Đế Base, Photo-Etch A47 & Tờ Decal 1–181",
        "path": "manuals/runners_d.webp",
        "width": 655,
        "height": 864,
        "colorSpace": "srgb",
        "firstStep": "11-1",
        "isCover": false
      },
      {
        "pageKey": "sec1",
        "pageNumber": 6,
        "group": "body",
        "groupLabel": "Mục 1–5: Cơ Thể Mobile Suit",
        "title": "Mục 1: Đầu RX-93 ν Gundam (Bước 1-1 → 1-3)",
        "path": "manuals/sec1.webp",
        "width": 620,
        "height": 860,
        "colorSpace": "grayscale",
        "firstStep": "1-1",
        "isCover": false
      }
    ],
    "models": {
      "fidelityLevel": 3,
      "engineMode": "glb_with_procedural_fallback",
      "compression": ["draco", "meshopt", "ktx2"],
      "dracoDecoderPath": "/vendor/draco/",
      "ktx2TranscoderPath": "/vendor/basis/",
      "heroPreviewGlb": "models/hero_lod0.glb",
      "sectionChunks": [
        {
          "sectionId": 1,
          "code": "SEC-01",
          "glbPath": "models/sec01_head.glb",
          "sizeBytes": 312400,
          "triangleCount": 14200,
          "sha256": "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"
        }
      ],
      "fallbackProceduralHints": {
        "adapterId": "legacy-rx93-sculpt-v2",
        "lazyModuleChunk": "/chunks/adapter-rx93-sculpt.js",
        "floorOffsetY": 0.0,
        "supportsSprueRack": true,
        "supportsFunnelDeployment": true,
        "funnelUnitCount": 12
      }
    },
    "decals": {
      "sheetPath": "manuals/runners_d.webp",
      "totalDecalIds": 181,
      "supportsBatchEndPass": true
    }
  },
  "supplyUnits": [
    {
      "id": "A1",
      "kind": "runner",
      "label": "Trắng Giáp Chính",
      "colorHex": "#e7ecf3",
      "materialClass": "armor",
      "isHubCandidate": false,
      "sheetDuplicateCount": 1,
      "expectedTotalPieces": 24,
      "expectedParts": [
        { "partNum": "1", "qty": 1 },
        { "partNum": "2", "qty": 1 },
        { "partNum": "3", "qty": 1 },
        { "partNum": "4", "qty": 1 },
        { "partNum": "6", "qty": 1 },
        { "partNum": "7", "qty": 1 },
        { "partNum": "8", "qty": 1 },
        { "partNum": "9", "qty": 1 },
        { "partNum": "13", "qty": 1 },
        { "partNum": "14", "qty": 1 }
      ],
      "visualCrop": {
        "sheet": "runners_a",
        "sheetW": 544,
        "sheetH": 727,
        "x": 44,
        "y": 62,
        "w": 148,
        "h": 162,
        "normBox": [0.0809, 0.0853, 0.2721, 0.2228],
        "note": "Trang 1 H1-C1 • Giáp trắng chính (24 mảnh / 24 mã)"
      }
    },
    {
      "id": "A2",
      "kind": "runner",
      "label": "Xanh Đen Ngực",
      "colorHex": "#1e232c",
      "materialClass": "navy",
      "isHubCandidate": false,
      "sheetDuplicateCount": 1,
      "expectedTotalPieces": 17,
      "expectedParts": [
        { "partNum": "6", "qty": 1 },
        { "partNum": "7", "qty": 1 },
        { "partNum": "15", "qty": 1 },
        { "partNum": "16", "qty": 1 }
      ],
      "visualCrop": {
        "sheet": "runners_a",
        "sheetW": 544,
        "sheetH": 727,
        "x": 192,
        "y": 48,
        "w": 126,
        "h": 163,
        "normBox": [0.3529, 0.066, 0.2316, 0.2242],
        "note": "Trang 1 H1-C2 • Giáp xanh đen ngực (17 mảnh / 17 mã)"
      }
    },
    {
      "id": "C3",
      "kind": "runner",
      "label": "Xanh Đen Giữa Khiên",
      "colorHex": "#1e232c",
      "materialClass": "navy",
      "isHubCandidate": false,
      "sheetDuplicateCount": 1,
      "expectedTotalPieces": 8,
      "expectedParts": [
        { "partNum": "8", "qty": 1 }
      ],
      "visualCrop": {
        "sheet": "runners_b",
        "sheetW": 594,
        "sheetH": 719,
        "x": 215,
        "y": 161,
        "w": 153,
        "h": 72,
        "normBox": [0.362, 0.2239, 0.2576, 0.1001],
        "note": "Trang 2 H1-Giữa dưới • Sống xanh đen giữa Khiên (8 mảnh / 8 mã)"
      }
    },
    {
      "id": "G5",
      "kind": "runner",
      "label": "Xanh Lục Psycho/Mắt",
      "colorHex": "#10b981",
      "materialClass": "clear_green",
      "isHubCandidate": true,
      "sheetDuplicateCount": 1,
      "expectedTotalPieces": 15,
      "expectedParts": [
        { "partNum": "6", "qty": 1 }
      ],
      "visualCrop": {
        "sheet": "runners_d",
        "sheetW": 655,
        "sheetH": 864,
        "x": 409,
        "y": 34,
        "w": 112,
        "h": 118,
        "normBox": [0.6244, 0.0394, 0.171, 0.1366],
        "note": "Trang 4 H1-C3 • Nhựa trong xanh lục mắt kép & cảm biến Psycho"
      }
    },
    {
      "id": "G6",
      "kind": "runner",
      "label": "Hồng Trong Beam Saber",
      "colorHex": "#fb7185",
      "materialClass": "clear_pink",
      "isHubCandidate": true,
      "sheetDuplicateCount": 1,
      "expectedTotalPieces": 7,
      "expectedParts": [
        { "partNum": "4", "qty": 1 }
      ],
      "visualCrop": {
        "sheet": "runners_d",
        "sheetW": 655,
        "sheetH": 864,
        "x": 538,
        "y": 36,
        "w": 90,
        "h": 126,
        "normBox": [0.8214, 0.0417, 0.1374, 0.1458],
        "note": "Trang 4 H1-C4 • Nhựa trong hồng tia hiệu ứng Beam Saber"
      }
    },
    {
      "id": "PE_A47",
      "kind": "accessory",
      "label": "Tấm Kim Loại Photo-Etch A47",
      "colorHex": "#d4af37",
      "materialClass": "photo_etch",
      "isHubCandidate": false,
      "sheetDuplicateCount": 1,
      "expectedTotalPieces": 24,
      "expectedParts": [
        { "partNum": "A", "qty": 1 },
        { "partNum": "B", "qty": 1 }
      ],
      "visualCrop": {
        "sheet": "runners_d",
        "sheetW": 655,
        "sheetH": 864,
        "x": 242,
        "y": 215,
        "w": 266,
        "h": 122,
        "normBox": [0.3695, 0.2488, 0.4061, 0.1412],
        "note": "Trang 4 H2-C2 • Tấm kim loại khắc axit vàng đồng Photo-Etch A47"
      }
    },
    {
      "id": "DECAL",
      "kind": "accessory",
      "label": "Tờ Decal Nước 1–181",
      "colorHex": "#38bdf8",
      "materialClass": "decal_sheet",
      "isHubCandidate": false,
      "sheetDuplicateCount": 1,
      "expectedTotalPieces": 181,
      "expectedParts": [],
      "visualCrop": {
        "sheet": "runners_d",
        "sheetW": 655,
        "sheetH": 864,
        "x": 30,
        "y": 426,
        "w": 240,
        "h": 286,
        "normBox": [0.0458, 0.4931, 0.3664, 0.331],
        "note": "Trang 4 H3-C1 • Tờ Decal nước Water-slide GK & sticker mắt kim loại (#1–#181)"
      }
    }
  ],
  "sections": [
    {
      "id": 1,
      "code": "SEC-01",
      "name": "Đầu (Head Unit)",
      "zone": "head",
      "workbenchCenter": [0.0, 8.5, 0.0],
      "declaredSupplyUnits": ["A1", "A2", "C3", "G1", "G3", "G5", "G6"],
      "steps": [
        {
          "stepId": "1-1",
          "title": "Lõi sọ độc lập & cụm khuôn mặt cảm biến kép",
          "qtyMult": 1,
          "lrMirror": false,
          "isCombineStep": false,
          "pageKey": "sec1",
          "diagramKind": "head_core",
          "desc": "Ghép cảm biến sau G6④ vào lõi mắt xanh G5⑥ (dán decal mắt #181), ốp mặt nạ trắng A1⑦ tạo cụm mặt; đồng thời kẹp 2 nửa lõi sọ A2⑦ & A2⑥ ôm quanh vòng trán chữ U C3⑧.",
          "prereqSteps": [],
          "axis": [0.0, 0.0, 1.0],
          "cameraPreset": {
            "target": [0.0, 8.52, 0.12],
            "position": [0.55, 8.75, 2.25]
          },
          "parts": [
            { "unitId": "G6", "partNum": "4", "qty": 1 },
            { "unitId": "G5", "partNum": "6", "qty": 1 },
            { "unitId": "A1", "partNum": "7", "qty": 1 },
            { "unitId": "A2", "partNum": "7", "qty": 1 },
            { "unitId": "C3", "partNum": "8", "qty": 1 },
            { "unitId": "A2", "partNum": "6", "qty": 1 }
          ],
          "microSteps": [
            {
              "order": 1,
              "label": "Ghép cảm biến sau G6④ vào lõi mắt G5⑥ và dán sticker mắt kép #181",
              "parts": [
                { "unitId": "G6", "partNum": "4", "qty": 1 },
                { "unitId": "G5", "partNum": "6", "qty": 1 }
              ]
            },
            {
              "order": 2,
              "label": "Ốp mặt nạ trắng A1⑦ vào mặt trước G5⑥",
              "parts": [
                { "unitId": "A1", "partNum": "7", "qty": 1 }
              ]
            },
            {
              "order": 3,
              "label": "Kẹp 2 nửa lõi sọ A2⑦ (trái) và A2⑥ (phải) ôm quanh vòng trán C3⑧",
              "parts": [
                { "unitId": "A2", "partNum": "7", "qty": 1 },
                { "unitId": "C3", "partNum": "8", "qty": 1 },
                { "unitId": "A2", "partNum": "6", "qty": 1 }
              ]
            }
          ],
          "meshBindings": [
            { "nodeName": "STEP_1-1__G6_4__01", "unitId": "G6", "partNum": "4", "seqOrder": 1, "explodeAxis": [0.0, 0.0, -0.6] },
            { "nodeName": "STEP_1-1__G5_6__01", "unitId": "G5", "partNum": "6", "seqOrder": 1, "explodeAxis": [0.0, 0.0, 0.4] },
            { "nodeName": "STEP_1-1__A1_7__01", "unitId": "A1", "partNum": "7", "seqOrder": 2, "explodeAxis": [0.0, -0.1, 0.8] },
            { "nodeName": "STEP_1-1__A2_7__01", "unitId": "A2", "partNum": "7", "seqOrder": 3, "explodeAxis": [-0.6, 0.0, 0.0] },
            { "nodeName": "STEP_1-1__C3_8__01", "unitId": "C3", "partNum": "8", "seqOrder": 3, "explodeAxis": [0.0, 0.5, 0.0] },
            { "nodeName": "STEP_1-1__A2_6__01", "unitId": "A2", "partNum": "6", "seqOrder": 3, "explodeAxis": [0.6, 0.0, 0.0] }
          ],
          "hotspots2d": [
            { "unitId": "G5", "partNum": "6", "normBox": [0.22, 0.19, 0.14, 0.11] },
            { "unitId": "A1", "partNum": "7", "normBox": [0.38, 0.24, 0.12, 0.09] }
          ],
          "decals": [
            {
              "decalId": "#181",
              "zoneId": "DZ-01",
              "kind": "foil_sticker",
              "isInternalTrap": true,
              "warning": "Bắt buộc dán ngay trước khi đóng vỏ mũ đầu ở Bước 1-2."
            }
          ],
          "warnings": ["internal_decal_trap"],
          "aiConfidence": 0.99
        },
        {
          "stepId": "1-2",
          "title": "Ốp vỏ mũ giáp đầu hai bên & khóa hàm",
          "qtyMult": 1,
          "lrMirror": false,
          "isCombineStep": false,
          "pageKey": "sec1",
          "diagramKind": "head_helmet",
          "desc": "Kẹp 2 nửa vỏ mũ giáp trắng A1⑬ và A1⑭ ôm trọn cụm lõi sọ & khuôn mặt từ Bước 1-1.",
          "prereqSteps": ["1-1"],
          "axis": [1.0, 0.0, 0.0],
          "cameraPreset": {
            "target": [0.0, 8.55, 0.1],
            "position": [1.2, 8.85, 2.1]
          },
          "parts": [
            { "unitId": "A1", "partNum": "13", "qty": 1 },
            { "unitId": "A1", "partNum": "14", "qty": 1 }
          ],
          "microSteps": [
            {
              "order": 1,
              "label": "Đóng kín hai nửa vỏ mũ A1⑬ (trái) và A1⑭ (phải)",
              "parts": [
                { "unitId": "A1", "partNum": "13", "qty": 1 },
                { "unitId": "A1", "partNum": "14", "qty": 1 }
              ]
            }
          ],
          "meshBindings": [
            { "nodeName": "STEP_1-2__A1_13__01", "unitId": "A1", "partNum": "13", "seqOrder": 1, "explodeAxis": [-0.8, 0.1, 0.0] },
            { "nodeName": "STEP_1-2__A1_14__01", "unitId": "A1", "partNum": "14", "seqOrder": 1, "explodeAxis": [0.8, 0.1, 0.0] }
          ],
          "hotspots2d": [
            { "unitId": "A1", "partNum": "13", "normBox": [0.54, 0.21, 0.15, 0.13] }
          ],
          "decals": [],
          "warnings": [],
          "aiConfidence": 0.98
        }
      ]
    }
  ],
  "masterDecalZones": [
    {
      "id": "DZ-01",
      "code": "HEAD_OPTICS",
      "title": "Cụm Đầu & Lõi Mắt Kép",
      "stepRefs": ["1-1"],
      "decalIds": ["#181", "#179", "#180"],
      "hasInternalTrap": true,
      "meshCount": 4,
      "sheetRef": "runners_d",
      "manualScanPage": "sec1",
      "cameraPreset": {
        "target": [0.0, 8.52, 0.18],
        "position": [0.34, 8.46, 1.88]
      },
      "teardownTip": "NGOẠI LỆ LÕI KÍN: Sticker mắt kép ánh kim #181 nằm chìm trong mặt nạ A1⑦ & vỏ mũ A1⑬/⑭ nên PHẢI dán ngay từ Bước 1-1; #179/#180 dán ngoài nắp mào A1⑨."
    }
  ],
  "workflows": {
    "stepWorkflow": {
      "algorithm": "dag-chain-lru6-v1",
      "deskSlotLimit": 6,
      "stats": {
        "totalSteps": 96,
        "totalPieces": 1037,
        "totalSupplyUnits": 37,
        "naiveUnitUses": 271,
        "origBoxFetches": 106,
        "optBoxFetches": 99,
        "directKeepHits": 117,
        "deskReuseHits": 55,
        "reductionVsNaivePct": 63.5
      },
      "eras": [
        { "era": 1, "title": "Giai Đoạn 1: Đầu & Thân Trên (Ngực • Hai Tay • Vai)" },
        { "era": 2, "title": "Giai Đoạn 2: Eo, Đôi Chân & Đại Hợp Thể Mobile Suit" },
        { "era": 3, "title": "Giai Đoạn 3: Vũ Khí, Khiên GK & Backpack (Chuỗi Trùng Vỉ)" },
        { "era": 4, "title": "Giai Đoạn 4: 12 Double Fin Funnel & Đế Action Base" }
      ],
      "order": ["1-1", "1-2"],
      "steps": [
        {
          "seq": 1,
          "stepId": "1-1",
          "secId": 1,
          "era": 1,
          "keepUnits": [],
          "deskUnits": [],
          "pickUnits": ["A1", "A2", "C3", "G5", "G6"],
          "retireUnits": []
        },
        {
          "seq": 2,
          "stepId": "1-2",
          "secId": 1,
          "era": 1,
          "keepUnits": ["A1"],
          "deskUnits": [],
          "pickUnits": [],
          "retireUnits": []
        }
      ]
    },
    "stationWorkflow": {
      "algorithm": "hub-microstation-v1",
      "hubUnits": ["G1", "G2", "G3", "G4", "G5", "G6"],
      "stats": {
        "totalStations": 21,
        "stationBoxFetches": 67,
        "reductionVsNaivePct": 75.3
      },
      "stations": [
        {
          "stationId": "ST-01",
          "phase": 1,
          "title": "Đầu RX-93 ν Gundam (Lõi Sọ → Mũ Giáp → V-Fin)",
          "stepIds": ["1-1", "1-2"],
          "isBatchAssembly": false,
          "pickUnits": ["A1", "A2", "C3"],
          "retireUnits": []
        }
      ]
    }
  },
  "viewerDefaults": {
    "unitScaleMm": 10.0,
    "camera": {
      "fov": 38,
      "initialTarget": [0.0, 5.2, 0.0],
      "initialPosition": [6.4, 7.8, 12.6],
      "dampingFactor": 0.13,
      "zoomToCursor": true
    },
    "lighting": {
      "iblPreset": "room_environment_pmrem",
      "exposure": 1.05,
      "backgroundHex": "#090B10"
    },
    "defaultColorMode": "verified",
    "defaultDecalMode": "step",
    "colorModes": [
      { "id": "verified", "label": "Sơn GK Chuẩn (7 Tông)", "description": "Bảng màu chuẩn Fortune Meow GK: Trắng ngọc, Xám resin, Xanh than, Vàng cam, Gunmetal." },
      { "id": "gray_cad", "label": "Xám Sơn Lót Primer CAD", "description": "Chuyển toàn bộ giáp sang 4 tông xám sơn lót Mr. Surfacer để soi rõ mặt vát và đường chia mảng." }
    ],
    "decalModes": ["step", "none", "batch_end"]
  }
}
```

#### Ví dụ B — Kiểm chứng tính đa ngành: Mô hình Quân sự (`tamiya-35374-panzer-iv`, 1/35 Scale Armor) dùng chung cùng Schema v1.0

```json
{
  "manifestVersion": "1.0.0",
  "kitId": "tamiya-35374-panzer-iv-f",
  "slug": "tamiya-35374-panzer-iv-f",
  "category": "military_scale",
  "brand": "Tamiya",
  "scale": "1/35",
  "metadata": {
    "title": "German Panzerkampfwagen IV Ausf.F",
    "shortTitle": "Panzer IV Ausf.F",
    "grade": "1/35 Military Miniature",
    "releaseYear": 2021,
    "difficulty": 3,
    "estimatedBuildHours": 14,
    "totals": {
      "pieces": 312,
      "supplyUnits": 9,
      "plasticRunners": 7,
      "accessories": 2,
      "sections": 6,
      "steps": 32,
      "decalZones": 4,
      "decalMeshes3d": 12
    },
    "i18n": { "defaultLocale": "en", "supportedLocales": ["en", "vi"] },
    "license": {
      "visibility": "clean_room_community",
      "manualScanOwnership": "none_clean_room_svg",
      "meshOrigin": "parametric_blockout_level2",
      "attribution": "Community Contributor @ScaleArmorVN"
    },
    "contentHash": "sha256:1a2b3c4d5e6f7a8b9c0d1e2f3a4b5c6d7e8f9a0b1c2d3e4f5a6b7c8d9e0f1a2b",
    "updatedAt": "2026-12-29T02:45:00Z"
  },
  "assets": {
    "cdnBaseUrl": "https://assets.kitforge.io/kits/tamiya-35374-panzer-iv-f/v1",
    "thumbnails": { "cover": "thumbnails/cover_640.webp", "hero": "thumbnails/hero_1280.webp" },
    "manuals": [],
    "models": {
      "fidelityLevel": 2,
      "engineMode": "glb_blockout",
      "compression": ["draco", "ktx2"],
      "heroPreviewGlb": "models/hull_turret_blockout.glb",
      "sectionChunks": []
    },
    "decals": { "sheetPath": "decals/markings_cleanroom.svg", "totalDecalIds": 18, "supportsBatchEndPass": true }
  },
  "supplyUnits": [
    {
      "id": "A",
      "kind": "sprue",
      "label": "German Grey Lower Hull & Road Wheels",
      "colorHex": "#4b5563",
      "materialClass": "armor",
      "isHubCandidate": true,
      "sheetDuplicateCount": 2,
      "expectedTotalPieces": 96,
      "expectedParts": [
        { "partNum": "1", "qty": 16 },
        { "partNum": "2", "qty": 16 }
      ],
      "visualCrop": null
    },
    {
      "id": "PE_MESH",
      "kind": "photo_etch",
      "label": "Engine Deck Grille Mesh",
      "colorHex": "#b45309",
      "materialClass": "photo_etch",
      "isHubCandidate": false,
      "sheetDuplicateCount": 1,
      "expectedTotalPieces": 4,
      "expectedParts": [{ "partNum": "1", "qty": 4 }],
      "visualCrop": null
    }
  ],
  "sections": [
    {
      "id": 1,
      "code": "SEC-01",
      "name": "Lower Hull & Leaf-Spring Suspension",
      "zone": "chassis",
      "workbenchCenter": [0.0, 1.2, 0.0],
      "declaredSupplyUnits": ["A"],
      "steps": [
        {
          "stepId": "1-1",
          "title": "Assemble 8x Bogie Suspension Units",
          "qtyMult": 8,
          "lrMirror": true,
          "isCombineStep": false,
          "pageKey": null,
          "diagramKind": "symmetric_bogie",
          "desc": "Cement A1 & A2 bogie halves (x8); paint Tamiya XF-63 German Grey before mounting tracks.",
          "prereqSteps": [],
          "axis": [1.0, 0.0, 0.0],
          "cameraPreset": { "target": [0.0, 0.8, 0.0], "position": [3.2, 1.8, 4.1] },
          "parts": [
            { "unitId": "A", "partNum": "1", "qty": 8 },
            { "unitId": "A", "partNum": "2", "qty": 8 }
          ],
          "microSteps": [
            { "order": 1, "label": "Cement A1 + A2 pairs (x8)", "parts": [{ "unitId": "A", "partNum": "1", "qty": 8 }, { "unitId": "A", "partNum": "2", "qty": 8 }] }
          ],
          "meshBindings": [],
          "hotspots2d": [],
          "decals": [],
          "warnings": ["cement_required", "paint_before_glue"],
          "aiConfidence": 1.0
        }
      ]
    }
  ],
  "masterDecalZones": [],
  "workflows": {
    "stepWorkflow": {
      "algorithm": "dag-chain-lru6-v1",
      "deskSlotLimit": 6,
      "stats": { "totalSteps": 32, "totalPieces": 312, "totalSupplyUnits": 7, "naiveUnitUses": 84, "origBoxFetches": 39, "optBoxFetches": 26, "directKeepHits": 41, "deskReuseHits": 17, "reductionVsNaivePct": 69.0 },
      "eras": [{ "era": 1, "title": "Phase 1: Chassis & Running Gear" }],
      "order": ["1-1"],
      "steps": [{ "seq": 1, "stepId": "1-1", "secId": 1, "era": 1, "keepUnits": [], "deskUnits": [], "pickUnits": ["A"], "retireUnits": [] }]
    },
    "stationWorkflow": { "algorithm": "hub-microstation-v1", "hubUnits": ["A"], "stats": { "totalStations": 6, "stationBoxFetches": 18, "reductionVsNaivePct": 78.6 }, "stations": [] }
  },
  "viewerDefaults": {
    "unitScaleMm": 10.0,
    "camera": { "fov": 36, "initialTarget": [0.0, 1.4, 0.0], "initialPosition": [4.8, 3.2, 6.2], "dampingFactor": 0.13, "zoomToCursor": true },
    "lighting": { "iblPreset": "studio_neutral", "exposure": 1.0, "backgroundHex": "#090B10" },
    "defaultColorMode": "camo_dunkelgrau",
    "defaultDecalMode": "batch_end",
    "colorModes": [
      { "id": "camo_dunkelgrau", "label": "XF-63 Dunkelgrau (1941)", "description": "Màu sơn xám Đức chuẩn mặt trận Đông Âu." },
      { "id": "primer_cad", "label": "Xám Sơn Lót Primer", "description": "Kiểm tra mối nối và chi tiết Photo-Etch trước khi sơn." }
    ],
    "decalModes": ["step", "none", "batch_end"]
  }
}
```

### 1.5 Cấu trúc thư mục Asset Pack chuẩn & Chiến lược Lazy-Loading

Mỗi bộ kit (dù nằm trên Cloudflare R2 CDN hay repo cộng đồng) tuân thủ cấu trúc bất biến có gắn phiên bản (`v1/`, `v2/` hoặc content hash) để bật HTTP Immutable Caching `1 năm`:

```text
kits/
└── rx93-fc-mg-dff/
    └── v1/
        ├── kit-manifest.json          # ~420 KB raw / ~85 KB Brotli (duy nhất 1 file cần tải trước)
        ├── checksums.sha256           # Kiểm toàn vẹn mọi asset khi tải Offline Pack
        ├── thumbnails/
        │   └── cover_640.webp         # ~28 KB (dùng cho Catalog Grid)
        ├── manuals/                   # 37 trang WebP phẳng (~1.39 MB tổng; ~38 KB/trang)
        │   ├── cover.webp
        │   ├── sec1.webp
        │   └── ...
        ├── runners/                   # Hoặc tham chiếu trực tiếp sheets runners_a..d.webp (~208 KB tổng)
        │   ├── runners_a.webp
        │   ├── runners_b.webp
        │   ├── runners_c.webp
        │   └── runners_d.webp
        ├── models/                    # 3D GLB nén Draco + Meshopt + KTX2 (chia chunk theo Section)
        │   ├── hero_lod0.glb          # ~1.4 MB (hiển thị tổng thể tức thì trong < 1.2s)
        │   ├── sec01_head.glb         # ~310 KB
        │   ├── sec02_torso.glb        # ~680 KB
        │   └── ...
        └── decals/
            └── sheet_01.webp          # Texture/scan tờ decal độ phân giải cao cho chế độ Zoom
```

#### Hiệu quả cắt giảm Bundle & Chiến lược Streaming (Đo trực tiếp từ RX-93 Baseline)

| Thành phần tải trang đầu (First Paint → Interactive) | Hiện trạng RX-93 (Monolithic Bundle) | Kiến trúc mới (Data-Driven + Lazy Streaming) | Mức cải thiện |
|---|---|---|---|
| `public/bundle.js` (raw / Brotli) | **`3,759 KB`** raw / `~1,080 KB` gzip | **`~850 KB`** raw / **`~245 KB`** Brotli *(tách code-splitting Three.js riêng cho tab 3D)* | **`-77.4%` JS payload** |
| Dữ liệu kit (`kit_complete.json` → `kit-manifest.json`) | Nhúng cứng `955 KB` vào JS | Fetch động **`~85 KB`** Brotli (cache IndexedDB) | Không khóa Main Thread parse JS |
| Ảnh sách gốc (`manualPack.json` base64) | Nhúng cứng **`1,945 KB`** vào JS (tải hết 37 trang ngay lập tức!) | **`0 KB`** lúc khởi động; chỉ fetch trang hiện tại (`~38 KB`) + prefetch `±2` bước kề (`~114 KB`) | **`-92%` băng thông ảnh lúc mở app** |
| Hình học 3D (`sculptParts.js` → Chunked GLB) | `197 KB` code dựng cứng 329 part 1 lần | Stream `hero_lod0.glb` (`~1.2 MB`) hoặc chỉ chunk Section đang lắp (`~300–650 KB`), giải nén bằng Web Worker (`DRACOLoader` + `MeshoptDecoder`) | Không giật khung hình (zero jank) |

### 1.6 Chiến lược Migration tương thích ngược cho RX-93 (`rx93-fc-mg-dff`) thành Kit #001

Để quá trình chuyển đổi sang Multi-Kit **không làm vỡ bất kỳ tính năng hay 190 test E2E nào** của RX-93:

1. **Script xuất chuẩn không mất mát (`scripts/export_rx93_manifest.py`):** Đọc đồng thời `src/kit_complete.json` + xuất cấu trúc tĩnh từ `src/manual2d.js` (`RUNNER_VISUAL_CROPS`, `MASTER_DECAL_ZONES`) + `src/sculptParts.js` (`VERIFIED_RUNNER_OVERRIDES`, `POST_ASSEMBLY_DECAL_ZONES`) + `ORIG_PAGES_MANIFEST` → phát sinh `public/kits/rx93-fc-mg-dff/v1/kit-manifest.json` và xóa bỏ hoàn toàn `src/manualPack.json` (dùng thẳng `public/manuals/*.webp`).
2. **Adapter 3D chuyển tiếp (`ProceduralEngineAdapter`):** Trong 4 tuần MVP, chưa cần dựng lại 329 part RX-93 bằng Blender ngay lập tức. `src/sculptParts.js` được tách thành **dynamic ES chunk** (`/chunks/adapter-rx93-sculpt.js`) chỉ nạp động khi `manifest.assets.models.engineMode === 'glb_with_procedural_fallback'` và chưa có file GLB thay thế. Toàn bộ các kit mới chạy qua `UniversalGlbEngine` (Level 2/3) hoặc `Interactive2DStudio` (Level 1).
3. **Định tuyến URL & Tương thích dữ liệu người dùng cũ:**
   - Route `/` tự động redirect (hoặc render mặc định) tới `/kit/rx93-fc-mg-dff` trong giai đoạn alpha, đồng thời mở trang `/catalog` làm cổng chọn kit.
   - `localStorage`: bộ đọc tự động migrate khóa cũ `rx93_studio_state_v3` → `kitforge_state_v4:rx93-fc-mg-dff` (giữ nguyên 100% `completedSteps`, `inspectedRunners`, `decalZonesDone`).
   - Cloud Sync: Khi người dùng RX-93 đăng nhập Google vào hệ thống mới, một migration hook chạy đúng 1 lần đọc bản ghi cũ từ Firestore `/buildSessions/rx93_${uid}` (tách cả payload JSON trong `<!--rx93:{...}-->`) và chép sạch sang bảng mới `user_kit_sessions` trên Postgres.

---

## 2. Phần 2 — Luồng AI Tự Động Hóa Từ Video / Sách Scan (Ingestion Pipeline)

Trái tim tăng trưởng nguồn cung của SaaS nằm ở việc biến **1 video mở hộp 60 giây hoặc 1 tệp PDF sách hướng dẫn 40 trang** thành một bộ **`kit-manifest.json` đã kiểm chứng 0% part ảo** trong dưới **15 phút** (5 phút AI xử lý bất đồng bộ + < 10 phút người dùng rà soát trên HITL Editor).

Kiến trúc 5 giai đoạn dưới đây công nghiệp hóa trực tiếp 5 kịch bản Python đang chạy thực tế trong `/home/antigravity/scripts/`.

```mermaid
flowchart TD
    IN["Người dùng Upload\n(PDF Scan | Ảnh chụp ĐT | Video lật sách .mp4)"] --> R2RAW["Raw Upload Bucket\n(Signed URL, TTL xóa sau 24h)"]
    R2RAW --> Q["Cloud Tasks / PubSub Queue\n(ingestion_jobs)"]

    subgraph S1["Giai đoạn 1: Preprocessing Worker (Cloud Run Job)"]
        P1["PDF Rasterize (PyMuPDF 250 DPI)\nhoặc Video Keyframe + pHash Dedup (FFmpeg)"]
        P2["Neural Page Quad Detect & Deskew\nRolling-Ball Illumination + Thumb Erase\n(Nâng cấp crop_all_manual_pages.py)"]
        P1 --> P2
    end

    subgraph S2["Giai đoạn 2: Vision AI + Constrained OCR"]
        V1["Page Classifier\n(cover | runner_chart | step | decal)"]
        V2["Runner Chart Detector\nSinh visualCrop + validPartUniverse"]
        V3["Constrained Step OCR + DAG Extractor\n(Bắt buộc khớp grammar mã vỉ từ V2)"]
        V4["Pass-2 Verifier & Inventory Auditor\nGán confidence [0..1] + gắn cờ part bất hợp lệ"]
        V1 --> V2 --> V3 --> V4
    end

    subgraph S3["Giai đoạn 3: Assembly Order Optimizer"]
        O1["Generalized DAG Chain Solver\n(Branch&Bound / OR-Tools CP-SAT)\nNâng cấp optimize_96_steps.py & build_stations.py"]
    end

    subgraph S4["Giai đoạn 4: HITL Studio Editor (Web UI)"]
        H1["3-Pane Review: Scan gốc ↔ Manifest ↔ Kho Vỉ\nKhóa nút Publish nếu còn Part Ma / Chu trình DAG"]
    end

    subgraph S5["Giai đoạn 5: Progressive 2D/3D Binding"]
        D1["Level 1: Instant 2D SVG + Scan Hotspots (0s)"]
        D2["Level 2: Parametric Proxy 3D + Axis Explode (<60s)"]
        D3["Level 3: Blender/Meshy GLB + Draco/KTX2 (Pro/MCP)"]
    end

    Q --> S1 --> S2 --> S3 --> S4
    H1 -- "Pass 7 Validation Gates" --> S5 --> PUB["Publish lên R2 CDN + Catalog DB"]
```

### 2.1 Giai đoạn 1 — Tiền xử lý hình ảnh & video (Preprocessing Worker)

Kế thừa thuật toán làm phẳng sách xuất sắc từ `scripts/crop_all_manual_pages.py` (`estimate_paper_illumination` rolling-ball 4× downscale + `MaxFilter(9)` + `divide_illumination` + `BW_SCAN_LUT` + `erase_outer_dark_artifacts`), nhưng **loại bỏ 100% việc nhập tọa độ góc `PAGE_SPECS` và `EXTRA_CORNER_CLEAN` bằng tay**:

1. **Đầu vào PDF (`application/pdf`):** Rasterize bằng `PyMuPDF (fitz)` ở `250 DPI` (đủ đọc rõ chữ số khoanh tròn `①–㊿` cỡ 5pt của Bandai/GK). Tự động phát hiện trang đôi (aspect ratio `w/h > 1.25`) và tách đôi theo đường gáy sách (vertical intensity valley projection + seam shadow detector).
2. **Đầu vào Video lật sách / mở hộp (`.mp4`, `.mov`, như `VID_20261226_211506.mp4`):**
   - Trích mẫu `2 fps` bằng FFmpeg, tính **Optical Flow magnitude** giữa khung liền kề để chỉ giữ các khoảng dừng tĩnh (`motion < threshold` tối thiểu `0.4s`).
   - Trong mỗi khoảng dừng, chọn khung hình sắc nét nhất theo **Laplacian Variance** (chống nhòe tay rung) và loại khung trùng lặp bằng **Perceptual Hash (`dHash` / Hamming distance `<= 6`)**.
   - Chạy mô hình nhẹ nhận diện bàn tay (`MediaPipe Hands` / segmentation mask) loại bỏ khung bị tay che chữ; nếu chỉ có ngón cái ở mép trắng, giữ lại để inpainting xóa mép.
3. **Tự động định vị góc trang, khử nghiêng & chuẩn hóa phẳng:**
   - Dùng mô hình định vị 4 góc tài liệu nhẹ (DocAligner / ONNX UVDoc chạy CPU `< 120ms/trang`) thay thế tuple `quad` nhập tay → `cv2.warpPerspective`.
   - Chạy **Rolling-Ball Division** (bản vector hóa NumPy/OpenCV của `crop_all_manual_pages.py` nhanh gấp `15×` pure Pillow) để triệt tiêu bóng đèn vàng, bóng gáy sách và độ lóa giấy bóng.
   - Xuất 2 biến thể WebP: `ai_hires` (`1600px`, lossless/q=90 cho Vision AI) và `web_clean` (`840px` cho nét rõ trên màn Retina, `q=78` cho trang đen trắng / `q=82` cho trang màu).

### 2.2 Giai đoạn 2 — Vision AI + OCR có ràng buộc ngữ pháp (Constrained Multimodal Extraction)

Lỗi chí mạng nhất khi đưa sách Gunpla/GK cho LLM thông thường là **AI tự bịa mã part** (ví dụ đọc nhầm chữ mờ `A1(17)` thành `A1-77`, hoặc tạo vỉ `H3` không hề có trong hộp). Pipeline xử lý triệt để bằng kiến trúc **4 bước ràng buộc hai vòng (2-Pass Grammar-Constrained Extraction)**:

1. **Bước 2A — Phân loại trang & Tách khung bước (Layout Detection):**
   - Phân loại trang: `cover | runner_chart | assembly_steps | decal_guide | paint_guide`.
   - Trên trang `assembly_steps`, phát hiện khung từng bước (`1-1`, `1-2`, `1-3`) để cắt crop từng bước độc lập, giúp Vision Model nhìn ở độ phân giải cực cận thay vì cố đọc 6 bước nhỏ xíu trên cùng 1 trang A4.
2. **Bước 2B — Bóc tách Sơ đồ Vỉ Runner (`validPartUniverse`) TRƯỚC khi đọc bước lắp:**
   - Chạy nhận diện đối tượng trên tất cả các trang `runner_chart` (`runners_a..d.webp`) để sinh tự động `visualCrop { x, y, w, h, normBox }` cho từng vỉ và phụ kiện (`PE`, `DECAL`, `BASE`).
   - Đọc bảng chữ cái vỉ hợp lệ (`A1..G6`), số lượng vỉ trùng (`×2`, `×4`), và danh sách mã số lớn nhất/cụ thể trên từng vỉ (kể cả ký hiệu gạch chéo `×` đánh dấu part thừa không dùng). Kết quả tạo ra từ điển **`validPartUniverse`** làm khung kiểm chuẩn.
3. **Bước 2C — Constrained OCR cho từng Bước lắp & Đồ thị phụ thuộc (DAG):**
   - Gọi Multimodal LLM (mặc định **Gemini 2.5 Flash** với Structured Output JSON Schema; tự động escalate lên **Gemini 2.5 Pro / Claude Sonnet** nếu trang dày đặc hoặc confidence `< 0.85`).
   - Đưa `validPartUniverse` trực tiếp vào system prompt + JSON Schema enum cho trường `unitId` (chỉ cho phép các mã vỉ thực sự tồn tại trong hộp!).
   - Trích xuất đồng thời: `stepId`, `qtyMult`, `lrMirror`, danh sách `parts`, phân rã `microSteps`, biểu tượng đặc biệt (`#181` decal, `cut`, `cement`, `no_glue`), hướng mũi tên lắp ráp chuẩn hóa sang vector 3D `axis`, và `prereqSteps` (dựa trên hình ảnh khối sub-assembly được mang từ bước trước sang).
4. **Bước 2D — Multi-Pass Cross-Verification & Inventory Scoring:**
   - Chạy bộ kiểm toán logic xác định (deterministic auditor):
     - **Kiểm tra tồn tại:** `(unitId, partNum)` có thuộc `validPartUniverse` không?
     - **Kiểm tra cân bằng số lượng:** Tổng `qty` dùng qua 96 bước có vượt quá `expectedParts[partNum].qty × sheetDuplicateCount` không?
     - **Kiểm tra đồ thị:** `prereqSteps` có tạo chu trình (cycle) hoặc tham chiếu tới bước không tồn tại không?
     - **Kiểm tra nhất quán microSteps:** Tổng part trong `microSteps` có bằng `step.parts` 100% không (kế thừa trực tiếp từ `scripts/build_complete_kit.py:2041-2051`)?
   - Mọi trường bị sai lệch hoặc có độ tin cậy `< 0.85` được gửi chạy Pass-2 crop siêu cận (`2× zoom`), nếu vẫn lệch sẽ gắn cờ **Amber / Red** đẩy sang Màn hình HITL Editor.

### 2.3 Giai đoạn 3 — Động cơ tối ưu thứ tự lắp ráp (Generalized Assembly Order Optimizer)

Kế thừa `scripts/optimize_96_steps.py` (hiện đang hardcode `ERA_SPECS` và dùng `itertools.permutations` vốn sẽ bùng nổ tổ hợp $n!$ khi có `> 8` nhánh song song) và `scripts/build_stations.py` (hardcode `STATIONS_SPEC` & `HUB_RUNNERS`), bản microservice tổng quát vận hành cho **bất kỳ đồ thị DAG nào**:

1. **Tự động phát hiện chuỗi & phân vùng DAG (Automatic Chain Decomposition):**
   - Rút gọn các đoạn tuyến tính (`in_degree == 1 && out_degree == 1`) thành *Super-Chains* không thể tách rời.
   - Xác định các nút hội tụ (`isCombineStep` hoặc `in_degree >= 2`) để chia DAG thành các *Era / Layer* tự nhiên mà không cần con người viết tay `ERA_SPECS`.
2. **Hàm mục tiêu đa tiêu chí cấu hình theo thể loại kit:**
   $$\text{Cost}(\pi) = w_{\text{fetch}} \cdot N_{\text{box\_fetch}}(\pi) - w_{\text{keep}} \cdot N_{\text{direct\_keep}}(\pi) - w_{\text{desk}} \cdot N_{\text{desk\_reuse}}(\pi) + w_{\text{span}} \cdot \sum_{u \in U} \text{ActiveSpan}(u, \pi) + w_{\text{batch}} \cdot N_{\text{color\_switch}}(\pi)$$
   - Trong đó $\text{ActiveSpan}(u, \pi) = \text{lastStep}(u) - \text{firstStep}(u)$ thúc đẩy **vứt vỏ sớm nhất có thể** (giải phóng không gian bàn làm việc), còn $N_{\text{color\_switch}}$ phục vụ mô hình quân sự / sơn màu theo mẻ.
3. **Bộ giải thích ứng theo kích thước đồ thị (Deterministic Hybrid Solver):**
   - **Cụm nhỏ ($\le 8$ nhánh độc lập):** Exact Dynamic Programming theo bitmask $O(k \cdot 2^k)$ (thay cho $k!$, chạy `< 5ms` ra nghiệm tối ưu toàn cục).
   - **Kit siêu lớn (PG / 2.000+ mảnh, $> 8$ nhánh song song):** **Beam Search (`beam=64`)** làm nghiệm khởi tạo + **Simulated Annealing / Google OR-Tools CP-SAT** tinh chỉnh cục bộ trong giới hạn thời gian `2.0s` với fixed RNG seed → đảm bảo **100% deterministic**.
4. **Tự động sinh `stationWorkflow` & Phát hiện Hub Units:**
   - Tự động chọn **Tier-1 Hub Units** (tối đa 6 vỉ kích thước nhỏ có chỉ số phân tán `sectionCoverage >= 40%` và `avgPartsPerStep <= 3` — đúng quy luật của `G1..G6` trên RX-93).
   - Gom các bước liên tiếp trong cùng chuỗi thành các **Micro-Stations** ràng buộc: mỗi trạm có `3–7` bước, tối đa `<= 15` mã part/ô (chống trộn lẫn chi tiết trên thảm cắt) và tự động gắn cờ `isBatchAssembly: true` khi phát hiện bước lặp số lượng lớn (`qtyMult >= 6`, như 12 cánh Fin Funnel hoặc 8 cụm bánh xích xe tăng).

### 2.4 Giai đoạn 4 — Màn hình Human-in-the-loop (HITL) Editor

Mục tiêu thiết kế của HITL Editor không phải là bắt người dùng nhập lại từ đầu, mà là **chỉ bắt họ duyệt đúng 5–15 điểm AI không chắc chắn** và dùng **hàng rào đối soát toán học** để khóa chết mọi khả năng phát hành part ảo.

```text
+---------------------------------------------------------------------------------------------------+
| KITFORGE HITL STUDIO  |  Kit: MG Barbatos Lupus (Draft v0.4)  |  Lỗi cứng: 1 Đỏ • Cảnh báo: 4 Vàng|
| [Bộ lọc: Chỉ hiện lỗi & Tin cậy < 0.85 (5)]   [Lịch sử Diff]   [Xem trước 2D/3D]  [🔒 PUBLISH]    |
+-------------------------------+-----------------------------------+-------------------------------+
|  1. BẢN SCAN GỐC (Interactive)|  2. BIÊN TẬP BƯỚC (Structured)    |  3. ĐỐI SOÁT KHO VỈ (Live)    |
|  Trang: sec3_arms.webp (150%) |  Bước: [3-4]  Hệ số: [×2] [L/R✓]  |  Trạng thái kiểm toán kho:    |
|  +-------------------------+  |  Tiêu đề: Khung khuỷu tay kép     |  ✓ A1: 24/24 mảnh khớp 100%   |
|  |   ┌───────────────┐     |  |  Phụ thuộc (DAG): [3-3]           |  ✓ A2: 17/17 mảnh khớp 100%   |
|  |   │ [🔴 A1-99]    │     |  |                                   |  🔴 A1-99: KHÔNG TỒN TẠI!     |
|  |   │  (conf 0.42)  │     |  |  Danh sách Part bước 3-4:         |     Gợi ý OCR gần nhất:       |
|  |   └───────────────┘     |  |  • [A3] - [12]  SL:[2]  (0.99 🟢) |     → [A1-19] (còn dư 1 trên  |
|  |       ↗ [A3-12]         |  |  • [A1] - [99]  SL:[1]  (0.42 🔴) |       vỉ A1)  [Áp dụng nhanh] |
|  |                         |  |    ↳ Sửa nhanh: [A1-19 ↵]         |  🟡 E4-08: Dùng 9 > kho 8     |
|  +-------------------------+  |  • [G3] - [04]  SL:[2]  (0.81 🟡) |     (Bấm để nhảy tới Bước 6-2)|
|  Công cụ: [Zoom] [Kéo Crop]   |                                   |                               |
|  [Đặt Hotspot] [Soi Vỉ A1]    |  Hướng nổ 3D: [X:0 Y:1 Z:0]       |  CỔNG DUYỆT PUBLISH (6/7):    |
|                               |  Decal bước này: [#42] [Kín: ☐]   |  ✅ Schema v1.0 hợp lệ        |
|  Phím tắt: Tab=Lỗi tiếp theo  |                                   |  ❌ 1 mã part ma (A1-99)      |
|  Enter=Chấp nhận gợi ý OCR    |  [< Bước trước]  [Bước tiếp >]    |  ✅ DAG không chu trình       |
+-------------------------------+-----------------------------------+-------------------------------+
```

**5 cơ chế kỹ thuật cốt lõi trong HITL Editor:**
1. **Confidence Triage & One-Key Fixing:** Nhấn `Tab` nhảy thẳng qua từng ô màu đỏ/vàng hổ phách; hệ thống tự zoom bản scan gốc vào đúng tọa độ bounding-box của mã part đó để mắt người xác nhận trong 2 giây.
2. **OCR Confusion Autocomplete:** Bảng gợi ý sửa lỗi ưu tiên những mã part **đang còn dư chưa dùng** trong `validPartUniverse` có khoảng cách nhầm lẫn thị giác gần nhất (`1↔7`, `3↔8`, `5↔6`, `0↔O`, `A1-99` → `A1-19`).
3. **Interactive Runner Crop Box Editor:** Cho phép kéo thả trực tiếp các khung hình chữ nhật `visualCrop` trên trang `runners_*.webp` với tính năng *edge-snap* và xem trước thẻ vỉ thời gian thực (giải quyết triệt để lỗi cắt lệch như trường hợp thẻ `A8` hay trang `runners_d.webp`).
4. **Audit Trail bằng RFC 6902 JSON Patch:** Mọi thao tác sửa lưu diff nhỏ gọn (`{ op: "replace", path: "/sections/2/steps/3/parts/1/partNum", value: "19" }`), vừa giúp hoàn tác tức thì, vừa tạo tập dữ liệu huấn luyện (ground-truth flywheel) cải thiện độ chính xác cho Vision AI vòng sau.
5. **Strict Publish Validation Gate (7 chốt chặn bắt buộc):** Nút **Publish** bị vô hiệu hóa ở cả Frontend lẫn Backend API nếu vi phạm bất kỳ điều kiện nào: (1) Sai JSON Schema v1.0, (2) Còn part không có trong `expectedParts` hoặc vượt số lượng, (3) `microSteps` không khớp `step.parts`, (4) Có chu trình DAG, (5) Có asset thiếu file/sai SHA-256, (6) `visualCrop` tràn ngoài kích thước ảnh, (7) Thiếu khai báo pháp lý `license.visibility`.

### 2.5 Giai đoạn 5 — Tự động dựng & gán hoạt ảnh lắp ráp 2D & 3D (3-Tier Progressive Strategy)

Sai lầm phổ biến nhất của các startup 3D là cố đợi tạo xong mô hình 3D hoàn mỹ mới cho người dùng sử dụng. **KitForge Studio** triển khai kiến trúc **3 Tầng Lũy Tiến (3-Tier Progressive Fidelity)** để mang lại giá trị **tức thì ở phút thứ 5**, và nâng cấp dần lên 3D chuẩn Studio:

| Tầng (Tier) | Thời gian sẵn sàng sau HITL | Công nghệ dựng hình & Hoạt ảnh | Trải nghiệm người dùng nhận được | Đối tượng áp dụng |
|---|---|---|---|---|
| **Level 1 — Instant Interactive 2D Studio** | **Tức thì (`0 giây`)** | Trang scan phẳng + lớp phủ **SVG Hotspots** tương tác + Sơ đồ 2D tối ưu ít đổi vỉ + Trạm kiểm kê 40 vỉ + Phụ lục Decal. | Click trực tiếp vào mã part trên bản vẽ gốc để soi ảnh vỉ tương ứng; theo dõi tiến độ, rút hộp `-63.5%`, chế độ dán decal 1 lượt. **Đạt ~80% giá trị thực chiến ngay lập tức.** | 100% mọi bộ kit tải lên (Free & Pro BYO-Manual). |
| **Level 2 — Parametric / Proxy Blockout 3D** | **Tự động (`30–60 giây`)** | Tự động trích xuất đường viền (contour extrusion) + kích thước khối từ bản vẽ 2D (hoặc nạp trực tiếp thư viện hình học mở **LDraw** cho LEGO/Technic) → dựng scene graph phân cấp trong Three.js + tự gán vật liệu PBR theo `materialClass` + gán hoạt ảnh bay/nổ dọc vector `axis` + keyframe camera theo bounding-sphere. | Có ngay không gian 3D xoay 360°, xem thứ tự lắp khớp bay vào nhau, chế độ X-Ray/Primer CAD và xuất video `.webm` cho mọi kit. | Tự động cho LEGO/Technic & gói **Builder Pro**. |
| **Level 3 — High-Craft Studio 3D GLB** | **Bán tự động (`2–8 giờ` qua MCP/Blender)** | Dựng Hard-Surface chi tiết bằng **Headless Blender** hoặc **AI Image-to-3D (Meshy/Hunyuan3D)** + retopology/tách khớp theo quy trình skill **`blender-web-3d`** & **`threejs-asset-pipeline`** đã cài trong dự án. Nén bắt buộc bằng `gltf-transform`: **Draco** (hoặc **Meshopt**) + **KTX2/Basis** + **InstancedMesh** cho chi tiết lặp lại. | Đạt độ sắc nét chuẩn flagship RX-93: chamfers, bevels, nội khung Gunmetal, 44+ decal nước gắn trên bề mặt mesh, IBL `RoomEnvironment`, chạy mượt 60 FPS trên mobile (`<= 12 MB` tổng GLB). | Flagship Catalog, Community Verified Creators (MCP), **Khách hàng OEM B2B**. |

#### Quy ước tự động gán hoạt ảnh từ file GLB (Zero-Code Auto-Rigging Contract)

Để engine 3D có thể phát hoạt ảnh cắt vỉ, nổ khớp theo `microSteps`, bật X-Ray, đổi màu Primer CAD và chiếu đèn vùng Decal cho **bất kỳ file `.glb` nào mà không cần viết thêm 1 dòng code JS**, mọi file GLB Level 2/3 tuân thủ chuẩn đặt tên & metadata `gltf.extras`:
- **Tên node:** `STEP_<stepId>__<unitId>_<partNum>__<instanceIdx>` (ví dụ: `STEP_1-1__A1_7__01`, `STEP_11-5__E2_1__12`).
- **Node decal:** `DECAL_<zoneId>__<decalId>__<idx>` kèm `extras: { isDecal: true, decalZoneId: "DZ-01", isInternalFoil: true }`.
- **Custom properties (`mesh.userData` từ `gltf.extras`):** `{ stepId, unitId, partNum, seqOrder, materialClass, explodeAxis: [dx, dy, dz], explodeDist: 1.2, pivotOffset: [0,0,0] }`.
- Khi `UniversalGlbEngine` nạp GLB, nó tự động lập chỉ mục `Map<stepId, Mesh[]>`, liên kết 1-1 với `kit-manifest.json`, và kích hoạt toàn bộ hệ thống Cinema 96 bước, Side-Rack Sprue, Ghost X-Ray và Master Decal Pass mà không cần viết bất kỳ mã riêng nào cho bộ kit đó.

---

## 3. Phần 3 — Chiến Lược Open-Core (SaaS + Community Skill trên GitHub + MCP)

### 3.1 Ma trận phân định ranh giới Open-Core (Open-Core Boundary Matrix)

Chiến lược Open-Core được thiết kế theo nguyên tắc **Linux / Supabase / Obsidian**: *mở hoàn toàn chuẩn dữ liệu và công cụ cho cộng đồng sáng tạo để chiếm lĩnh tiêu chuẩn ngành, giữ kín hạ tầng AI/Cloud vận hành phức tạp để thu phí bền vững*.

| Thành phần hệ thống | Phân loại & Giấy phép | Phạm vi cụ thể | Lý do chiến lược (Moat & Distribution) |
|---|---|---|---|
| **Đặc tả `kit-manifest.json` & JSON Schema** | **Open-Source (MIT)** | `schemas/kit-manifest.v1.schema.json`, TypeScript types, tài liệu chuẩn hóa 4 thể loại kit. | Tạo hiệu ứng mạng lưới (network effect): càng nhiều tool & creator dùng chung chuẩn này, KitForge càng trở thành "glTF của sách hướng dẫn lắp ráp". |
| **CLI Validator & Local Previewer (`@kitforge/cli`)** | **Open-Source (MIT)** | `kitforge validate`, `kitforge optimize-local` (bản cơ bản), `kitforge preview`, kiểm tra ngân sách GLB. | Cho phép lập trình viên và AI Agent đóng góp kit mới cục bộ không cần tài khoản trả phí, nâng chất lượng PR lên 100% trước khi chạm server. |
| **Embeddable Core Viewer SDK (`@kitforge/viewer`)** | **Open-Source (Apache-2.0)** | Component nhúng xem 2D/3D cơ bản (tải từ 1 URL `kit-manifest.json` công khai, không kèm Cloud Sync/AI/Cinema Export). | Cho phép blog review Gunpla, diễn đàn và shop bán lẻ nhúng trực tiếp viewer vào bài viết kèm badge *"Powered by KitForge"* → kênh SEO & kéo traffic miễn phí. |
| **Community Creator Skill Pack trên GitHub** | **Open-Source (MIT)** | `.agents/skills/kit-creator/` + templates + GitHub Actions CI kiểm duyệt kit cộng đồng. | Biến hàng chục nghìn người dùng AI Coding Agents (Antigravity, Claude Code, Cursor) thành đội ngũ sản xuất nội dung bán tự động cho kho kit. |
| **5-Stage AI Ingestion Pipeline & Vision Orchestrator** | **Proprietary (Cloud Run / SaaS)** | Video keyframe extractor, neural deskew, 2-pass grammar-constrained Vision/OCR, anti-hallucination engine. | Chi phí R&D, prompt engineering, eval datasets và hạ tầng GPU/API orchestration là giá trị cốt lõi người dùng sẵn sàng trả tiền mỗi tháng. |
| **Web HITL Studio Editor & Collaborative Diff** | **Proprietary (SaaS)** | Giao diện 3 cột duyệt lỗi confidence, kéo thả crop vỉ, đối soát kho trực tiếp, quản lý phiên bản nhóm. | Trải nghiệm năng suất cao (workflow lock-in) cho cả Builder Pro lẫn đội ngũ kỹ thuật của hãng sản xuất B2B. |
| **Advanced Optimizer & Paint/Decal Batch Solver** | **Proprietary (SaaS API)** | Bộ giải CP-SAT/OR-Tools đa mục tiêu cho kit > 1.000 mảnh, tối ưu mẻ sơn, phát hiện bẫy decal kín tự động. | Tính năng khác biệt tạo lý do nâng cấp Pro & bán giải pháp OEM. |
| **Multi-Tenant Cloud Sync, Private Vault, Analytics & B2B White-Label** | **Proprietary (SaaS)** | Auth, đồng bộ đa thiết bị, kho sách cá nhân mã hóa (BYO-Manual), gói Offline PWA, xuất video HD, QR White-Label cho hãng kit. | Nguồn doanh thu định kỳ (MRR/ARR) với biên lợi nhuận gộp `> 75%`. |

### 3.2 Kiến trúc Community Creator Skill trên GitHub & Luồng PR tự động

Để cộng đồng (và chính các AI coding agent của họ) có thể đóng góp bộ kit mới đạt chất lượng thương mại mà **tuyệt đối không lọt part ảo hay ảnh vi phạm bản quyền**, tổ chức kho mở `github.com/kitforge-studio/community-kits` gồm 2 thành phần:

#### A. Cấu trúc gói Skill `.agents/skills/kit-creator/`

```text
.agents/skills/kit-creator/
├── SKILL.md                          # Hướng dẫn từng bước cho AI Agent & Creator authoring kit-manifest.json
├── references/
│   ├── manifest-v1-spec.md           # Quy tắc schema, DAG, naming GLB, visualCrop
│   ├── gunpla-gk-guide.md            # Quy ước runner A1..G6, bẫy decal lõi kín, L/R mirror
│   ├── lego-ldraw-guide.md           # Chuyển đổi file .ldr/.mpd/.io sang kit-manifest.json + GLB
│   ├── military-scale-guide.md       # Sprue, Photo-Etch, mã sơn XF/Mr.Color, biến thể lịch sử
│   └── cleanroom-ip-policy.md        # Ranh giới pháp lý bắt buộc cho đóng góp công khai
├── scripts/
│   ├── validate_manifest.py          # Kiểm 7 cổng: Schema, Zero-Unknown-Part, Acyclic DAG, Parity
│   ├── check_glb_budget.mjs          # Kiểm tra Draco/KTX2, <= 150K tris, node naming STEP_*
│   └── run_local_optimizer.py        # Chạy bộ tối ưu cơ bản tạo stepWorkflow
└── templates/
    └── kit-manifest.starter.json
```

#### B. Luồng GitHub Actions PR Verification Pipeline

```mermaid
sequenceDiagram
    actor Creator as Creator / AI Agent
    participant GH as GitHub Repo (community-kits)
    participant CI as GitHub Actions CI
    participant CD as KitForge Catalog CD & R2

    Creator->>GH: Mở PR thêm kits/<brand>-<slug>/ (kit-manifest.json + clean-room SVG/GLB)
    GH->>CI: Trigger Workflow (pr-kit-gate.yml)
    CI->>CI: Gate 1: JSON Schema v1.0 + Zero-Unknown-Part + Acyclic DAG
    CI->>CI: Gate 2: Clean-Room Copyright Check (chặn scan sách gốc không phép)
    CI->>CI: Gate 3: GLB Budget & Draco/KTX2 + STEP_* Node Binding Check
    CI->>CI: Gate 4: Headless Playwright WebGL Preview + Chụp 4 góc ảnh QA
    CI-->>GH: Comment bảng báo cáo + Link Preview tương tác + 4 ảnh chụp vào PR
    Note over GH: Maintainer / Verified Reviewer duyệt & Merge PR
    GH->>CD: Trigger Release Sync
    CD->>CD: Hash tài sản → Push R2 CDN → Cập nhật Supabase Public Catalog
    CD-->>Creator: Cấp huy hiệu Verified Creator + Cộng Creator Credits / Revenue-Share
```

**Cơ chế khuyến khích cộng đồng (Creator Flywheel):**
- **Attribution minh bạch:** Hiển thị tên tác giả, link GitHub/Instagram/YouTube ngay trên header thông tin kit.
- **Creator Credits:** Mỗi kit Level 1/2 được merge tặng 1 tháng **Builder Pro**; mỗi kit Level 3 GLB chuẩn Studio tặng 3 tháng **Creator Studio**.
- **Revenue-Share (Giai đoạn 3):** Khi người dùng trả phí mở khóa gói 3D Pro/Offline của một kit do cộng đồng tạo dựng (hoặc mua sản phẩm qua affiliate từ trang kit đó), Creator nhận **`20–30%` doanh thu ròng** phân bổ theo lượt sử dụng thực tế.

### 3.3 Vai trò của MCP (Model Context Protocol) trong sản xuất Kit 3D chất lượng cao

Trong sản xuất kit **Level 3 (High-Craft 3D GLB)**, nút thắt cổ chai không nằm ở viết code web mà nằm ở **khối lượng công việc dựng, tách khớp, đặt pivot, nén GLB và kiểm tra va chạm 3D**. **MCP (Model Context Protocol)** giải quyết bài toán này bằng cách biến AI Agent (đã trang bị các skill `blender-web-3d`, `threejs-asset-pipeline`, `hard-surface`, `asset-optimization`) thành một **kỹ sư 3D tự vận hành có công cụ xác thực vật lý khép kín**:

```mermaid
flowchart LR
    Agent["AI 3D Production Agent\n(Trang bị skill blender-web-3d\n& threejs-asset-pipeline)"]

    subgraph MCP["4 MCP Servers Chuyên Dụng"]
        M1["1. kit-manifest-mcp\n• Đọc/ghi kit-manifest.json\n• Tra cứu parts & step DAG\n• Sinh khung tên STEP_*"]
        M2["2. blender-headless-mcp\n• Dựng Hard-Surface Python API\n• Đặt Pivot khớp & Explode Axis\n• Gán PBR + gltf.extras\n• Xuất GLB theo từng Section"]
        M3["3. glb-optimize-mcp\n• gltf-transform Draco/Meshopt\n• Nén KTX2/Basis texture\n• Instancing + LOD0/LOD1\n• Kiểm tra ngân sách VRAM/Tris"]
        M4["4. visual-qa-mcp\n• Nạp GLB vào Playwright WebGL\n• Chụp Trước/45°/Sau/X-Ray/Nổ\n• Kiểm tra xuyên mesh & chìm sàn\n• Đo FPS & Draw Calls"]
    end

    Agent <--> M1
    Agent <--> M2
    Agent <--> M3
    Agent <--> M4
    M2 --> M3 --> M4
    M4 -. "Phản hồi lỗi va chạm / lệch màu\nđể Agent tự sửa vòng lặp" .-> Agent
```

**Giá trị thực tế của vòng lặp khép kín MCP:**
- **Loại bỏ lỗi hình học cổ điển:** `visual-qa-mcp` tự động kiểm tra bounding-box trên sàn (`minY >= -0.02`, chặn triệt để lỗi chìm đế Action Base như `WAIST_SEAT_DY` từng xảy ra ở RX-93 Mục 11) và kiểm tra va chạm giữa vỉ sprue với thân robot ở góc sau.
- **Năng suất tăng `5×–10×`:** Thay vì một nghệ sĩ 3D mất 2 tuần để cắt tách thủ công 300 part, gán metadata và nén GLB từng phần, một kỹ sư vận hành hệ 4 MCP Servers chỉ cần dẫn dắt AI dựng & kiểm duyệt các khối trọng yếu trong **1–2 ngày/kit** (áp dụng cực kỳ hiệu quả cho dịch vụ số hóa **B2B OEM**).

### 3.4 Quản trị rủi ro pháp lý & bản quyền (Legal / IP Risk Mitigation)

Ngành mô hình có đặc thù nhạy cảm cao về sở hữu trí tuệ (Bandai Namco, LEGO Group, Tamiya bảo vệ rất chặt bản quyền hình ảnh sách hướng dẫn in ấn và thiết kế sản phẩm). Kiến trúc phải thiết kế **tường lửa bản quyền ngay từ tầng dữ liệu (Compliance by Design)**:

1. **Tường lửa 2 Luồng Tài sản (Dual-Track IP Firewall):**
   - **Luồng 1 — Private BYO-Manual Vault (`visibility: "private_byo"`):** Người dùng tự tải lên ảnh/video/PDF cuốn sách giấy mà họ đã mua hợp pháp. Toàn bộ ảnh scan nằm trong phân vùng lưu trữ **riêng tư mã hóa theo tài khoản**, chỉ truy cập qua Signed URL hết hạn sau `15 phút`, **tuyệt đối không chia sẻ công khai, không thể tìm kiếm giữa các user, không cho bot Google đánh chỉ mục**. Điều này tương đồng mô hình pháp lý của các công cụ số hóa cá nhân (Adobe Scan, Notion, Plex).
   - **Luồng 2 — Clean-Room Public Catalog (`visibility: "clean_room_community"` hoặc `"official_oem"`):**
     - **Nghiêm cấm tuyệt đối** lưu trữ hoặc phân phối công khai ảnh chụp/scan sách hướng dẫn gốc của hãng thứ ba khi chưa có hợp đồng cấp phép.
     - Kho công khai chỉ chứa: (a) dữ liệu có cấu trúc dạng bảng & đồ thị tối ưu (danh sách mã vỉ/mã part/thứ tự tối ưu — mang tính dữ liệu kỹ thuật/fact), (b) **Bản vẽ vector 2D SVG Clean-Room** do engine tự sinh lại, (c) **Mô hình 3D gốc (Original Sculpt / Parametric Blockout)** do cộng đồng tự dựng không trích xuất từ file CAD rò rỉ, và (d) **Tài liệu chính thức có bản quyền từ các hãng đối tác OEM**.
2. **Cơ chế DMCA / Notice-and-Takedown tốc độ cao:**
   - Cung cấp trang tiếp nhận khiếu nại bản quyền minh bạch kèm mã định danh `kitId`.
   - Nút **Global Soft-Takedown** trong Admin Console vô hiệu hóa toàn bộ truy cập công khai và gọi API **Cloudflare Cache Purge** trong `< 15 phút`, đồng thời lưu mã băm thị giác (`pHash`) vào danh sách chặn tự động chống tải lại.
3. **Lộ trình hợp tác cấp phép (Publisher Licensing Path — đi từ "dễ tới lớn"):**
   - **Giai đoạn đầu:** Tiếp cận các hãng kit nhựa/GK độc lập tại châu Á (Trung Quốc, Nhật Bản indie, Đài Loan, Đông Nam Á như SNAA, In Era+, Hemoxian, Motor Nuclear, Farmer's Creation, xưởng Resin GK). Họ đang rất khát công cụ nâng cao trải nghiệm lắp ráp để cạnh tranh với Bandai và cực kỳ cởi mở cấp phép sách gốc để nhúng mã QR 3D Studio.
   - **Giai đoạn trưởng thành:** Khi đã có cộng đồng hàng trăm nghìn builder và số liệu chứng minh tăng tỷ lệ hoàn thiện kit + doanh số phụ kiện, tiếp cận các hãng lớn qua chương trình đối tác chính thức (tương tự cách LEGO hợp tác với các nền tảng BrickLink / Builder 3D).

---

## 4. Phần 4 — Hạ Tầng Triển Khai & Chi Phí Vận Hành (Cloud Architecture & Unit Economics)

### 4.1 Kiến trúc Đám mây tối ưu chi phí (Recommended Cloud Stack)

```mermaid
flowchart TB
    User["Người dùng Web / Mobile\n(Desktop 1440px • Mobile 390px • PWA Offline)"]

    subgraph Edge["Cloudflare Edge Layer"]
        CF["Cloudflare DNS + WAF + CDN\n(Zero-Egress Asset Delivery)"]
        R2["Cloudflare R2 Object Storage\n• Public Catalog Packs (WebP + GLB)\n• Private BYO-Manual Vault (Signed URL)\n• Raw Upload Scratch (TTL 24h)"]
    end

    subgraph GCP["Google Cloud Platform (Region: asia-southeast1 Singapore)"]
        CRWeb["Cloud Run: Web & API Gateway\n(Node.js 22 / Express • Scale-to-Zero)"]
        CTask["Cloud Tasks + Pub/Sub\n(Retry + Rate-Limit + DLQ)"]
        Job1["Cloud Run Job: preprocess-worker\n(Python 3.12 • FFmpeg • OpenCV • Pillow)"]
        Job2["Cloud Run Job: vision-opt-worker\n(Gemini 2.5 Flash/Pro • OR-Tools Optimizer)"]
        Job3["Cloud Run Job: blender-glb-worker\n(On-Demand • Blender 4.x • gltf-transform)"]
    end

    subgraph Data["Supabase Managed Platform (Region: ap-southeast-1)"]
        Auth["Supabase Auth\n(Google OAuth • Email • GitHub)"]
        PG[("PostgreSQL 16 + RLS + JSONB GIN\n• kits & kit_versions\n• user_kit_sessions\n• ingestion_jobs & hitl_patches\n• subscriptions & creator_credits")]
    end

    User --> CF
    CF -- "Static Assets / WebP / GLB" --> R2
    CF -- "App HTML / API / HITL" --> CRWeb
    CRWeb <--> Auth
    CRWeb <--> PG
    CRWeb -- "Generate Signed Upload URL" --> R2
    CRWeb -- "Enqueue Async Job" --> CTask
    CTask --> Job1 --> Job2
    Job2 -. "Optional Level-3 Pro" .-> Job3
    Job1 & Job2 & Job3 <--> R2
    Job1 & Job2 & Job3 --> PG
```

**Điểm nhấn tối ưu hạ tầng:**
1. **Chuyển vùng triển khai chính sang `asia-southeast1` (Singapore):** Hiện tại RX-93 chạy ở `asia-south1` (Mumbai, Starter Tier); khi thương mại hóa, đặt Cloud Run + Supabase tại Singapore giảm độ trễ xuống `~25–40ms` cho Việt Nam và toàn bộ thị trường cốt lõi Đông Nam Á + Đông Á (Nhật, Đài Loan, Hồng Kông, Hàn Quốc), trong khi Cloudflare Edge phục vụ tài sản tĩnh ở gần người dùng toàn cầu (Mỹ/Âu/Á) với độ trễ `< 30ms`.
2. **Tại sao bắt buộc dùng Cloudflare R2 thay vì GCS + Cloud CDN cho tài sản media:** Một bộ kit Level 3 gồm 37 trang WebP (`1.4 MB`) + GLB chunk (`8 MB`) ≈ `~10 MB/kit`. Ở quy mô `50,000` MAU, mỗi người xem trung bình 3 kit/tháng với cache miss + tải Offline Pack sẽ phát sinh `1.5–4 TB` egress/tháng. Trên GCS/Cloud CDN con số này tốn **`$180–$480/tháng` chỉ riêng tiền băng thông** và tăng tuyến tính khi có video viral; trên **Cloudflare R2 phí egress là `$0` vĩnh viễn**!
3. **Tự động dọn rác Video thô (`Lifecycle Rule 24h`):** Video người dùng quay mở hộp nặng `50–150 MB` (`VID_20261226_211506.mp4` là `67.9 MB`). Ngay khi `preprocess-worker` trích xuất xong 37 ảnh WebP (`~1.4 MB`), file video thô bị gắn chính sách tự xóa sau `24 giờ` — cắt giảm **98% chi phí lưu trữ rác**.

### 4.2 Quyết định Cơ sở dữ liệu: Supabase PostgreSQL vs Multi-Kit Firestore

Hiện trạng `firestore.rules` (123 dòng) đang khóa cứng duy nhất RX-93 (`/buildSessions/rx93_${uid}`, 9 trường cố định, danh sách `validStepIds()` & `validRunnerIds()` viết tay, phải nhồi state phụ vào chuỗi `<!--rx93:{...}-->` bên trong `notes`). Khi nâng cấp lên nền tảng đa-kit, ta đứng trước 2 lựa chọn:

| Tiêu chí kiến trúc | Phương án A: **Supabase PostgreSQL + Auth + RLS** | Phương án B: **Multi-Kit Firebase Auth + Firestore** |
|---|---|---|
| **Mô hình dữ liệu Catalog, Tìm kiếm & Billing** | **Xuất sắc.** Quan hệ chuẩn hóa (`kits`, `kit_versions`, `ingestion_jobs`, `hitl_patches`, `user_kit_sessions`, `subscriptions`), hỗ trợ JOIN, full-text search + chỉ mục `GIN` trên `jsonb` tìm mã part xuyên 2.500 kit trong `< 15ms`. | **Yếu.** Không hỗ trợ full-text search gốc (phải mua thêm Algolia/Typesense), khó truy vấn tổng hợp (creator payout, analytics, filter đa điều kiện) và tốn nhiều lượt đọc trùng lặp. |
| **Bảo mật & Kiểm soát cấu trúc dữ liệu** | **Row-Level Security (RLS)** + `CHECK` constraint + Foreign Key trực tiếp trong SQL. Dễ kiểm soát multi-tenant (`owner_id = auth.uid()` cho private BYO kit) mà không cần hardcode danh sách step ID vào rules. | Firestore Rules viết phức tạp, giới hạn kích thước rule & số lần `get()` trong rule; phải giữ dữ liệu lỏng hoặc đẩy toàn bộ quyền ghi qua backend API (làm mất ưu thế ghi trực tiếp của Firestore). |
| **Tương thích chiến lược Open-Core** | **100% Open-Source (PostgreSQL + Supabase self-hostable).** Phù hợp khách hàng B2B Enterprise yêu cầu triển khai riêng hoặc xuất dữ liệu chuẩn SQL. | **Vendor lock-in chặt với Google Cloud.** Khó cung cấp tùy chọn self-host cho Open-Core. |
| **Chi phí ở quy mô 50K MAU** | **Dự đoán được và rất thấp:** Gói Pro `$25/tháng` + mở rộng compute nhỏ (`$50–$120/tháng`) xử lý thoải mái hàng chục triệu truy vấn. | Dễ tăng vọt bất ngờ theo số lượt `document reads/writes` nếu người dùng tick liên tục từng bước/từng vỉ trên realtime listener. |
| **Độ mượt chuyển đổi từ RX-93 hiện tại** | Trung bình (cần 2 ngày thay `firebaseClient.js` bằng `@supabase/supabase-js` + script migrate 1 lần các bản ghi RX-93 cũ). | Nhanh hơn trong tuần đầu (vì đã có sẵn dự án `pioneering-principle-z3zd3`). |

> **QUYẾT ĐỊNH KIẾN TRÚC DỨT KHOÁT (Architecture Decision Record — ADR-001):**  
> Chọn **Supabase PostgreSQL + Auth + Row-Level Security (RLS)** làm hệ cơ sở dữ liệu & xác thực chính thức ngay từ **Tuần 2 của MVP**. Lý do: chi phí chuyển đổi hiện tại cực nhỏ (chỉ có 1 file `src/firebaseClient.js` dài 189 dòng và lượng user ban đầu còn ít), trong khi lợi ích dài hạn về **truy vấn Catalog/Part-Search, quản lý Ingestion Job State, HITL Patch History, Billing và khả năng Open-Core** vượt trội hoàn toàn so với việc cố vá lại Firestore.

#### Lược đồ bảng lõi trên PostgreSQL (Core Relational Schema)

- `kits (id, slug, category, brand, scale, title, visibility, owner_id, active_version_id, piece_count, fidelity_level, created_at)`
- `kit_versions (id, kit_id, version_num, manifest_url, content_hash, status ['draft'|'review'|'published'|'takedown'], stats_jsonb, published_at)`
- `ingestion_jobs (id, kit_id, owner_id, input_type ['pdf'|'images'|'video'], raw_r2_key, stage ['queued'|'preprocess'|'vision'|'optimize'|'hitl_ready'|'failed'], progress_pct, confidence_summary_jsonb, cost_usd_cents, error_log, created_at, completed_at)`
- `hitl_patches (id, kit_version_id, editor_id, rfc6902_patch_jsonb, created_at)`
- `user_kit_sessions (user_id, kit_id, route_mode, current_step_id, decal_mode, color_mode, xray_mode, completed_steps_jsonb, inspected_units_jsonb, decal_zones_done_jsonb, notes, updated_at)` — *Loại bỏ hoàn toàn giới hạn 9 trường và chuỗi hack `<!--rx93:{...}-->`!*
- `subscriptions` & `creator_attributions` — Quản lý quota AI scan/tháng và doanh thu chia sẻ cộng đồng.

### 4.3 Bảng ước tính chi phí vận hành hàng tháng theo 3 quy mô (Monthly Operating Cost)

Giả định chuẩn hóa: 1 bộ kit trung bình tương đương RX-93 (`37` trang sách hướng dẫn, `~15 MB` tổng asset WebP + GLB Level 2/3, trung bình 20% lượt ingestion dùng thêm Level-3 Blender/AI ở Tier 2–3).

| Hạng mục hạ tầng | Tier 1: Bootstrap / MVP<br>`100` MAU • `10` kits • `20` AI ingestions/tháng | Tier 2: Community Growth<br>`5,000` MAU • `250` kits • `300` AI ingestions/tháng | Tier 3: Commercial Scale<br>`50,000` MAU • `2,500` kits • `2,000` AI ingestions/tháng |
|---|---|---|---|
| **Cloud Run (Web + API Gateway)** | `$0 – $5` *(Nằm gọn trong Free Tier 2M req/tháng, scale-to-zero)* | `$18 – $35` *(1–2 instance giờ cao điểm, min-instances=0/1)* | `$140 – $260` *(Auto-scale 2–8 instances, min-instances=1 chống cold start)* |
| **Cloudflare R2 Storage + CDN** | `$0` *(Free Tier 10 GB lưu trữ + `$0` egress)* | `$2 – $5` *(~4 GB public + ~15 GB private vault + `$0` egress)* | `$15 – $35` *(~40 GB public + ~250 GB private vault + `$0` egress)* |
| **Supabase (Postgres + Auth + RLS)** | `$0 – $25` *(Free Tier lúc alpha; Pro `$25` khi chạy thật không pause)* | `$25 – $45` *(Pro `$25` + Small Compute addon)* | `$120 – $220` *(Pro/Team + Medium/Large Compute + Read Replica)* |
| **Cloud Tasks / PubSub + Cloud Run Jobs (CPU Preprocessing & Optimizer)** | `$0 – $2` *(~30 phút CPU/tháng — trong Free Tier)* | `$12 – $25` *(~7.5 giờ CPU + Blender on-demand)* | `$95 – $180` *(~55 giờ CPU + Blender headless bursts)* |
| **Vision AI + OCR API (Hybrid Gemini 2.5 Flash + Pro fallback)** | `$5 – $9` *(`20` kits × `$0.25–$0.45`)* | `$75 – $135` *(`300` kits × `$0.25–$0.45`)* | `$460 – $820` *(`2,000` kits × `$0.23–$0.41` tối ưu batch/cache)* |
| **Optional Level-3 AI 3D Compute (Meshy/GPU — 10–20% job Pro/Studio)** | `$0` *(Chưa bật ở MVP)* | `$45 – $70` *(~40 kit Level-3)* | `$260 – $360` *(~250 kit Level-3)* |
| **Domain, Email Transactional, Error Tracking (Sentry/PostHog)** | `$2 – $5` *(Tên miền + gói Free Sentry/PostHog)* | `$18 – $25` *(Resend + PostHog/Sentry starter)* | `$60 – $75` *(Observability & Alerting đầy đủ)* |
| **TỔNG CHI PHÍ VẬN HÀNH / THÁNG** | **`$7 – $46 / tháng`** *(Thực tế MVP: `~$32/tháng`)* | **`$195 – $340 / tháng`** | **`$1,150 – $1,950 / tháng`** |

### 4.4 Kinh tế học đơn vị (Unit Economics — COGS & Biên lợi nhuận gộp)

#### A. Chi phí biến đổi trên mỗi bộ sách hướng dẫn được số hóa (Benchmark 1 kit = 37 trang / 96 bước như RX-93)

| Công đoạn xử lý | Định mức tài nguyên tiêu thụ | Chi phí ước tính (USD) |
|---|---|---|
| Stage 1: Preprocessing (Video `68 MB` hoặc PDF `37` trang → `37` WebP) | Cloud Run Job 2 vCPU / 4 GB RAM × `90 giây` | `$0.006` |
| Stage 2A–2C: Vision AI + Constrained OCR (Pass 1 — Gemini 2.5 Flash) | 37 ảnh (`~48K` input tokens) + `~18K` output JSON | `$0.065` |
| Stage 2D: Pass 2 Escalation (20% trang dày đặc/confidence `< 0.85` → Gemini 2.5 Pro) | 8 ảnh crop độ nét cao (`~15K` in / `~6K` out) | `$0.145` |
| Stage 3: DAG Optimizer Engine (OR-Tools / Branch & Bound) | Cloud Run Job 1 vCPU × `2 giây` | `$0.001` |
| Stage 5 (Level 1–2): Hotspot SVG + Parametric Proxy GLB | Compute CPU `25 giây` + lưu R2 (`15 MB` × 12 tháng, `$0` egress) | `$0.005` |
| **TỔNG COGS / 1 BỘ KIT (LEVEL 1–2)** | **Hoàn thiện sẵn sàng đưa vào HITL Editor** | **`$0.222` *(biên an toàn: `$0.25 – $0.38`)* ** |
| *Phụ phí tùy chọn Level 3 (Blender MCP / Image-to-3D API cho cụm chính)* | *Chỉ tính khi user dùng credit Creator Studio* | *`+$0.80 – $1.50 / kit`* |

#### B. Phân tích Biên lợi nhuận gộp theo gói cước (Gross Margin)

- **Gói Builder Pro (`$8/tháng`):**
  - Doanh thu ròng sau phí cổng thanh toán Stripe/Paddle (~`6.5%` = `$0.52`): **`$7.48`**.
  - Mức sử dụng thực tế trung bình: `1.5` bộ kit AI scan/tháng (`$0.45`) + chi phí Cloud Sync/Hosting phân bổ/user (`$0.08`) = **Tổng COGS `~$0.53/tháng`** (kể cả kịch bản power-user dùng hết trần 5 kit/tháng, COGS cũng chỉ `~$1.60`).
  - **Biên lợi nhuận gộp (Gross Margin): `84% – 93%` trung bình (`78%` worst-case)** — chuẩn biên lợi nhuận vàng của SaaS.
- **Gói Creator Studio (`$24/tháng`):**
  - Doanh thu ròng sau phí thanh toán (`$1.35`): **`$22.65`**.
  - Mức sử dụng trung bình: `8` kit Level 1–2 (`$2.40`) + `2` kit Level 3 compute (`$2.60`) + hosting (`$0.25`) = **`$5.25/tháng`**.
  - **Biên lợi nhuận gộp (Gross Margin): `~76.8%`**.
- **Điểm hòa vốn hạ tầng (Infra Break-even):** Ở quy mô Tier 2 (`5,000` MAU, chi phí `~$270/tháng`), chỉ cần **tỷ lệ chuyển đổi `0.8%` (`40` khách hàng Builder Pro)** hoặc **1 hợp đồng B2B OEM nhỏ** là đã dư thừa trang trải toàn bộ hạ tầng vận hành!

---

## 5. Phần 5 — Lộ Trình 3 Giai Đoạn (MVP 4 Tuần → Community Beta → Thương Mại Hóa B2C & B2B)

### 5.1 Giai đoạn 1 — MVP (4 Tuần: Tách nền tảng & Kiểm chứng đa thể loại)

Mục tiêu duy nhất của 4 tuần MVP là **chứng minh toàn trình (end-to-end)** khả năng nạp động từ `kit-manifest.json` và biến sách giấy/video thành trải nghiệm 2D/3D tối ưu cho **3 bộ kit thuộc 3 thể loại khác nhau**, đưa vào tay 30–50 builder thật để kiểm nghiệm.

| Tuần | Mục tiêu Sprint | Đầu ra kỹ thuật bàn giao (Shippable Deliverables) | Tiêu chí nghiệm thu (Definition of Done) |
|---|---|---|---|
| **Tuần 1**<br>*Data-Driven Refactor* | Tách dữ liệu RX-93 khỏi mã nguồn | • Chốt `schemas/kit-manifest.v1.schema.json`.<br>• Viết `scripts/export_rx93_manifest.py` xuất Kit #001 (`rx93-fc-mg-dff`).<br>• Gỡ static imports `kit_complete.json` & `manualPack.json` khỏi `src/client.js`; tách `src/sculptParts.js` thành lazy chunk `ProceduralEngineAdapter`.<br>• Xây `KitLoader` nạp động qua URL `/kit/:slug`. | • `public/bundle.js` giảm từ `3.59 MB` xuống `<= 900 KB`.<br>• `100%` bài unit test & E2E của RX-93 vượt qua không hồi quy.<br>• Xóa hoàn toàn `src/manualPack.json` base64 khỏi build. |
| **Tuần 2**<br>*Multi-Kit Cloud & CDN* | Thay thế `firestore.rules` cứng & đưa asset lên CDN | • Khởi tạo **Cloudflare R2** + Custom Domain CDN (`assets.<domain>`), tải gói `rx93-fc-mg-dff/v1/` lên R2.<br>• Khởi tạo **Supabase Postgres + Google OAuth + RLS** (`kits`, `kit_versions`, `user_kit_sessions`, `ingestion_jobs`).<br>• Thay `src/firebaseClient.js` bằng `src/cloudSync.js` đa-kit + migrator tự động từ `rx93_studio_state_v3` & Firestore cũ.<br>• Tạo trang `/catalog` liệt kê bộ kit. | • 1 tài khoản Google lưu đồng thời tiến độ độc lập cho `>= 2` kit khác nhau không đụng schema.<br>• Thời gian tải đầu tiên (TTI) trên Fast 3G giảm `>= 50%`.<br>• Không còn dùng chuỗi hack `<!--rx93:{...}-->`. |
| **Tuần 3**<br>*AI Pipeline V1 + HITL* | Công nghiệp hóa 5 script Python + xây HITL Editor | • Đóng gói `preprocess-worker` (PDF/Video → WebP deskew) & `vision-opt-worker` (Gemini 2.5 Flash/Pro 2-pass + Generalized DAG Optimizer) chạy trên Cloud Run Jobs + Cloud Tasks.<br>• Xây **HITL Studio Editor V1**: 3 cột (Scan ↔ Manifest ↔ Đối soát kho vỉ), lọc confidence `< 0.85`, kéo khung `visualCrop`, khóa Publish khi còn part ma. | • Upload 1 PDF/video sách mới → AI tự sinh bản nháp `kit-manifest.json` trong `< 6 phút`.<br>• Độ chính xác đọc mã part đạt `>= 93%` trước HITL và `100%` sau HITL (0 part ma lọt qua Publish Gate). |
| **Tuần 4**<br>*Dogfood 3 Kit & Private Alpha* | Kiểm chứng chéo 3 thể loại & ra mắt Alpha kín | • Dogfood nạp thật **3 bộ kit**: (1) Gunpla/GK `RX-93 ν Gundam` (Level 3), (2) LEGO Technic `~600 mảnh` (Level 2 LDraw/GLB), (3) Mô hình quân sự `Tamiya 1/35` (Level 1 Instant 2D + Hotspots + Optimizer).<br>• Mở **Private Alpha** cho 30–50 builder nòng cốt (VN Gunpla/Scale Model groups) kèm feedback widget gắn sẵn trong app. | • Cả 3 kit hoạt động trơn tru trên cùng 1 runtime không có `if (kitId === ...)` hardcode.<br>• Thu thập `>= 20` phiên lắp thật từ người dùng Alpha; thời gian duyệt HITL trung bình `< 15 phút/kit`. |

### 5.2 Giai đoạn 2 — Community Beta (Tháng 2–4: Mở Open-Core & Bánh Đà Cộng Đồng)

1. **Tháng 2 — Công bố Open-Core & Community Creator Skill trên GitHub:**
   - Phát hành công khai 3 repo: `kitforge-manifest-spec` (MIT), `@kitforge/viewer` (Apache-2.0) và `community-kits` tích hợp **`.agents/skills/kit-creator/`** + GitHub Actions PR Preview Pipeline (tự động kiểm tra schema, clean-room IP và chụp screenshot WebGL vào mỗi PR).
   - Tổ chức chiến dịch *"Build-a-Kit Hackathon"* mời cộng đồng AI/Gunpla/LEGO đóng góp 20 bộ kit đầu tiên (tặng huy hiệu Founder Contributor + gói Pro 1 năm).
2. **Tháng 3 — Ra mắt bộ 4 MCP Servers cho sản xuất 3D Level 3:**
   - Phát hành `kit-manifest-mcp`, `blender-headless-mcp`, `glb-optimize-mcp`, `visual-qa-mcp` kết nối với bộ skill `blender-web-3d` & `threejs-asset-pipeline`.
   - Nâng cấp bộ giải Optimizer lên **OR-Tools CP-SAT** hỗ trợ tối ưu mẻ sơn/decal và kit siêu lớn (`2.000+` mảnh).
   - Thêm tính năng **Chia sẻ Timelapse `.webm` kèm khung thông số kit** (tự động gắn logo nhỏ KitForge ở góc → thúc đẩy lan truyền tự nhiên trên TikTok / YouTube Shorts / Facebook Reels).
3. **Tháng 4 — Hoàn thiện Public Beta & Đo lường Tăng trưởng:**
   - Mở rộng lên **50+ kit cộng đồng đã xác thực** (trải đều Gunpla clean-room, indie GK, LEGO Technic, Military), **5,000 MAU**, bảng xếp hạng Creator Leaderboard.
   - **Chỉ số North-Star & Ngưỡng chuyển sang Thương mại hóa (Exit Criteria):**
     - **Activation Rate:** `>= 45%` người dùng mới hoàn thành `>= 5` bước hoặc tích kiểm kê `>= 5` vỉ trong phiên đầu tiên.
     - **D30 Retention:** `>= 25%` *(đặc thù vàng của ngành mô hình: 1 bộ MG/PG/GK lắp kéo dài 2–6 tuần nên người chơi quay lại đều đặn hằng tuần)*.
     - **AI Extraction Accuracy:** `>= 96%` part-code precision trước HITL; thời gian người dùng duyệt HITL giảm xuống `< 10 phút/kit`.
     - **Willingness to Pay:** `>= 100` builder đăng ký waitlist trả phí cho tính năng Private BYO-Manual Scan & Offline Pack.

### 5.3 Giai đoạn 3 — Thương Mại Hóa B2C & B2B (Tháng 5–12: Doanh Thu Đa Tầng)

#### A. Mô hình B2C SaaS (Recurring Subscription — Tự phục vụ)

| Gói cước | Mức giá đề xuất | Quyền lợi cốt lõi | Tệp khách hàng mục tiêu |
|---|---|---|---|
| **Free Builder** | **`$0 / tháng`** | Xem không giới hạn kho kit công khai (Level 1–3), tối ưu thứ tự ít đổi vỉ, kiểm kê vỉ, tìm mã part, lưu cục bộ + tối đa **`2` kit Cloud Sync**, **`1` lượt dùng thử** AI Scan sách cá nhân. | Người chơi mới, cộng đồng thử nghiệm từ mạng xã hội & embed widget. |
| **Builder Pro** | **`$8 / tháng`**<br>*(hoặc `$69 / năm`, ~`149K–199K VNĐ/tháng` giá địa phương VN)* | **Không giới hạn** Cloud Sync đa thiết bị, **`8` lượt AI Scan/tháng** (PDF/Ảnh/Video mở hộp → Private BYO Vault bảo mật), tải **Offline PWA Pack** dùng không cần mạng ở bàn cắt, xuất video `.webm / MP4 1080p` không watermark, Paint & Decal Batch Planner. | Người chơi Gunpla/GK/Military/LEGO thường xuyên (mua `1–3` hộp mô hình/tháng). |
| **Creator Studio** | **`$24 / tháng`**<br>*(hoặc `$219 / năm`)* | **`30` lượt AI Scan/tháng**, quyền dùng **Cloud MCP + Level-3 Blender/AI 3D Pipeline** (`5` kit 3D/tháng), HITL Editor cộng tác nhóm, thống kê lượt xem, quyền tham gia **Creator Revenue-Share (`25%`)**. | Reviewer YouTube/TikTok, nghệ sĩ dựng GK/MOC LEGO, tác giả kho kit cộng đồng. |

#### B. 3 Kênh Doanh Thu B2B (Động Lực Tăng Trưởng ARR & Moat Bền Vững)

1. **Kênh B2B #1 (Ưu tiên cao nhất) — OEM White-Label Digital Manual (Mã QR trong từng hộp kit):**
   - **Khách hàng:** Các hãng sản xuất plastic model thứ 3 & xưởng Resin GK (châu Á & toàn cầu).
   - **Sản phẩm:** Hãng in **1 mã QR duy nhất** trên bìa sách hoặc mặt trong nắp hộp. Khách mua hộp quét mã → mở ngay **3D/2D Studio mang thương hiệu & tên miền riêng của hãng** (có sẵn kiểm kê vỉ chống khiếu nại thiếu mảnh, hướng dẫn 3D góc khó, phụ lục dán decal nước).
   - **Định giá:** Phí dịch vụ số hóa Level-3 3D trọn gói **`$1,500 – $5,000 / mẫu kit`** *(tối ưu biên lợi nhuận nhờ pipeline 4 MCP Servers)* + phí duy trì SaaS **`$299 – $999 / tháng / thương hiệu`** kèm dashboard phân tích ẩn danh bước nào khách hay kẹt nhất để cải tiến khuôn đúc đời sau.
2. **Kênh B2B #2 — Hobby Retail Affiliate & Replacement-Part Integration:**
   - **Khách hàng:** Hệ thống shop bán mô hình & dụng cụ (Gunpla, sơn Mr.Hobby/Tamiya, kìm GodHand, decal nước).
   - **Sản phẩm:** Nút ***"Đặt mua mảnh bị gãy / thiếu vỉ"*** (trỏ thẳng đúng mã vỉ & mã part) và ***"Bộ sơn & dụng cụ chuẩn cho kit này"*** nhúng trong tab Runner/Decal; đồng thời cung cấp widget `@kitforge/viewer` nhúng vào trang chi tiết sản phẩm của shop (Shopify/Haravan/WooCommerce) để tăng tỷ lệ chốt đơn.
   - **Định giá:** Hoa hồng affiliate **`5% – 10%`** hoặc gói SaaS shop **`$49 – $149 / tháng`**.
3. **Kênh B2B #3 — Giáo Dục STEM & Học Viện Robotics / LEGO:**
   - **Khách hàng:** Trung tâm STEM, CLB Robotics trường học tự thiết kế mô hình từ bộ LEGO Spike / Technic / VEX.
   - **Sản phẩm:** Giáo viên tải file `.io/.ldr` hoặc ảnh chụp → tự động ra giáo trình lắp ráp 3D tương tác từng bước chia theo cấp độ lớp học, tích hợp bảng theo dõi tiến độ học sinh thời gian thực.
   - **Định giá:** **`$99 – $299 / tháng / cơ sở đào tạo`** (theo số lượng lớp/học viên).

---

### 5.4 Danh Sách Việc Cần Làm Ngay Sau Đợt Đại Cải Tổ UI/UX Round 5 (Immediate Next-Steps Checklist)

Ngay khi Agent 4 và Cổng nghiệm thu Round 5 chốt xanh 100% và xuất bản thành công bản UI/UX mới của RX-93, đội ngũ sáng lập triển khai tuần tự **12 đầu việc ưu tiên** dưới đây bắt đầu từ **Ngày 1**:

#### Nhóm P0 — Khóa nền móng & Cắt đứt hardcode (Ngày 1 → Ngày 5)
- [ ] **P0.1 — Khóa bản phát hành Round 5 & vệ sinh kho mã nguồn:** Xác nhận `.gcloudignore` đã loại trừ `/DESIGN_SPEC.md`, `/PLATFORM_ROADMAP.md`, `/.agents/`, `/tests/`; đồng bộ bản hoàn thiện sang repo GitHub `CoderNonTay/rx93-nu-gundam-3d-studio` và gắn tag `v2.5.0-rx93-baseline` làm mốc ổn định.
- [ ] **P0.2 — Tạo JSON Schema chính thức `schemas/kit-manifest.v1.schema.json`:** Định nghĩa bộ validator bằng `ajv` (Node/Bun) và `pydantic` (Python) cho toàn bộ cấu trúc manifest ở Phần 1.3.
- [ ] **P0.3 — Viết `scripts/export_rx93_manifest.py`:** Tổng hợp `src/kit_complete.json`, `RUNNER_VISUAL_CROPS`, `MASTER_DECAL_ZONES`, `POST_ASSEMBLY_DECAL_ZONES`, `VERIFIED_RUNNER_OVERRIDES` và `ORIG_PAGES_MANIFEST` thành tệp `public/kits/rx93-fc-mg-dff/v1/kit-manifest.json` + kiểm tra 100% bảo toàn dữ liệu (`1,037` mảnh, `96` bước, `40` crop, `10` vùng decal).
- [ ] **P0.4 — Gỡ tĩnh `kit_complete.json` & xóa `manualPack.json` khỏi `src/client.js`:** Chuyển sang `KitLoader` (`fetch('/kits/<slug>/v1/kit-manifest.json')`), dùng trực tiếp `public/manuals/*.webp` với lazy-load + prefetch `±2` bước, tách `src/sculptParts.js` thành dynamic chunk (`import()`), đưa `public/bundle.js` từ `3.59 MB` về `~850 KB`.

#### Nhóm P1 — Hạ tầng Multi-Kit & AI Pipeline V1 (Ngày 6 → Ngày 12)
- [ ] **P1.1 — Dựng Cloudflare R2 + Custom Domain CDN:** Tải gói `rx93-fc-mg-dff/v1/` lên R2, cấu hình CORS + header `Cache-Control: public, max-age=31536000, immutable` và Lifecycle Rule xóa thư mục `raw-uploads/` sau 24 giờ.
- [ ] **P1.2 — Khởi tạo Supabase Project (`ap-southeast-1`) & Migrator:** Áp dụng SQL migration cho 6 bảng cốt lõi + chính sách RLS, thay `src/firebaseClient.js` bằng `src/cloudSync.js` đa-kit, viết script đọc fallback dữ liệu cũ từ Firestore `rx93-studio-db` để không mất tiến độ người dùng RX-93.
- [ ] **P1.3 — Tổng quát hóa `scripts/optimize_96_steps.py` & `scripts/build_stations.py`:** Loại bỏ `ERA_SPECS` và `STATIONS_SPEC` hardcode, chuyển thành module Python `kitforge_optimizer` nhận đầu vào là bất kỳ `manifest.sections` DAG nào (dùng DP bitmask + fallback CP-SAT).
- [ ] **P1.4 — Chuyển hóa `scripts/crop_all_manual_pages.py` thành Cloud Run Job `preprocess-worker`:** Bổ sung PyMuPDF rasterize + FFmpeg keyframe dedup + neural page-corner deskew tự động (bỏ bảng tọa độ `PAGE_SPECS` nhập tay).
- [ ] **P1.5 — Dựng nguyên mẫu Pipeline Vision/OCR 2-Pass & HITL Editor V1:** Triển khai màn hình 3 cột duyệt lỗi confidence `< 0.85` với thanh khóa nút Publish khi còn part ma, test trực tiếp trên video `VID_20261226_211506.mp4` (`67.9 MB`) và đối chiếu kết quả tự động với dữ liệu chuẩn RX-93 để đo F1-score thực tế!

#### Nhóm P2 — Kiểm chứng thị trường & Chuẩn bị Open-Core (Ngày 13 → Ngày 21)
- [ ] **P2.1 — Dogfood 2 kit mới ngoài RX-93:** Dùng chính Pipeline V1 + HITL Editor nhập 1 bộ LEGO Technic (Level 2) và 1 bộ Tamiya 1/35 (Level 1) để phát hiện sớm mọi giả định ẩn còn sót lại của Gunpla trong UI/UX.
- [ ] **P2.2 — Phát hành Landing Page Waitlist & Chia sẻ Demo RX-93 Round 5:** Quay 1 video 45 giây khoe luồng Xưởng 3D + Sách 2D tối ưu `-63.5%` lượt rút hộp + Dán Decal 1 Lượt của bản Round 5, đăng vào 3–5 cộng đồng Gunpla/GK/Scale Model để tuyển **50 người dùng Private Alpha** và phỏng vấn trực tiếp 10 chủ shop/xưởng GK về nhu cầu mã QR B2B.
- [ ] **P2.3 — Đóng gói bản nháp `.agents/skills/kit-creator/` & `kit-manifest-mcp`:** Dựa trên bài học thực tế khi nạp 3 bộ kit đầu tiên, hoàn thiện tài liệu skill và bộ validator CLI sẵn sàng công khai trên GitHub vào đầu Tháng 2.

---

*Tài liệu này là bản thiết kế kiến trúc gốc cho lộ trình phát triển sản phẩm sau Round 5. Mọi thông số kỹ thuật hiện trạng đều được đối chiếu trực tiếp từ mã nguồn `/home/antigravity`.*
