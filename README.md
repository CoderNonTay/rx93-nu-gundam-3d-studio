# Multi-Kit Mecha Studio — Xưởng Lắp Ráp 3D & Bản Vẽ 2D Đa Hãng

Nền tảng web tương tác hỗ trợ lắp ráp mô hình Mecha đa hãng theo phong cách **Industrial Mecha Precision** (`suite.vita.day × Siêu Mecha Cơ Khí`, hỗ trợ song song **Titanium Matte Light `#F2F3F5`** & **Graphite Dark `#111317`** đồng bộ 100%).

- **URL trực tuyến (Google Cloud Run):** https://rx93-3d-studio-ric3662jta-el.a.run.app
- **Bộ kit nạp động qua `public/kits/index.json` (6 hãng mẫu sẵn sàng cắm thêm không cần sửa code):**
  - Farmer's Creation — **RX-93 ν Gundam Double Fin Funnel** (`rx93-nu-verka`, 96 bước, 37 vỉ + 3 phụ kiện, 37 trang scan gốc)
  - Bandai — **RX-78-2 Beyond Global** (`rx78-beyond-global`, 24 bước, 6 vỉ)
  - Motor Nuclear — **MNQ-XH05 Ao Bing** (`mnq-xh05-aobing`, 28 bước, 12 vỉ)
  - In Era+ — **Ruling Type 01** (`inera-ruling-type01`, 24 bước, 10 vỉ)
  - SNAA — **YR-04 Lancelot** (`snaa-yr04-lancelot`, 20 bước, 8 vỉ)
  - Kotobukiya — **Stylet XF-3** (`koto-fa001-stylet-xf3`, 22 bước, 9 vỉ)

---

## Tính năng chính

1. **Hangar Catalog (`/`)**
   - Header tối giản `56px` (tìm kiếm, lọc tỷ lệ, chuyển giao diện Sáng/Tối, đăng nhập Google).
   - Lưới Bento Split Showcase theo hãng với thanh tiến độ cá nhân từng bộ kit và 1 nút `Vào Xưởng`.
2. **Xưởng Lắp (`/kit/:kitId`) — Top bar 1 hàng `52px`, đúng 3 tab (`Xưởng 3D`, `Sách 2D`, `Kho Vỉ (N)`)**
   - **Xưởng 3D (Three.js WebGL 2.0):** Engine đa kit động ([kit3dRegistry.js](src/kit3dRegistry.js) + [sculptParts.js](src/sculptParts.js)), thanh timeline thống nhất ở đáy (`Phát/Dừng`, thanh tua, tốc độ, `[Bước này | Toàn bộ]`, `Cắt vỉ`, xuất `.webm`), Drawer lộ trình bước thu gọn theo cụm lắp ráp không cắt chữ, camera chuẩn CAD và cách ly lỗi WebGL an toàn.
   - **Sách 2D:** Bản vẽ SVG kỹ thuật đồng bộ 2 theme qua hệ 12 token `--bp-*` (không nền trắng chói ở Dark Mode), mỗi mảnh chỉ nằm ở **1 khay chi tiết + checklist duy nhất**, 1 công tắc Decal đồng bộ 3D và modal `Xem ảnh gốc đối chiếu` (`#origRefModal`).
   - **Kho Vỉ:** 1 dãy chip lọc ngang gọn, tìm mã vỉ & mã mảnh (hỗ trợ cả số tròn `A1⑦`), thẻ ảnh vỉ hài hòa theme không đè nhãn lên ảnh vỉ (`A8`).
3. **Lưu tiến độ offline & đồng bộ Cloud theo từng `kitId`**
   - Tự động lưu `localStorage` và hỗ trợ đăng nhập Google đồng bộ Firestore (`rx93-studio-db`, `firestore.rules` hỗ trợ cả `rx93_<uid>` cũ lẫn `<kitSlug>_<uid>` đa kit).

---

## Cấu trúc mã nguồn

```text
.
├── public/
│   ├── index.html          # Khung SPA Multi-Kit Mecha Studio (Light/Dark)
│   ├── kits/
│   │   ├── index.json      # Danh mục bộ kit nạp động (cắm thêm kit không sửa code)
│   │   └── <kitId>/kit.json # Dữ liệu bước, vỉ, màu sắc & bản vẽ của từng bộ kit
│   ├── styles/             # CSS tách module (tokens, hangar, shell-3d, docs-runners, motion)
│   ├── bundle.js           # Bundle frontend gọn ~1.60 MiB (esbuild, 0 base64 WebP)
│   └── manuals/*.webp      # 37 trang sách scan gốc của RX-93 dạng WebP
├── src/
│   ├── client.js           # SPA router (/ & /kit/:kitId), Xưởng 3 tab, WebGL isolation
│   ├── kitLoader.js        # Nạp động catalog & kit JSON kèm cache/AbortSignal
│   ├── kit3dRegistry.js    # Engine 3D Three.js đa kit & đồng bộ ánh sáng Light/Dark
│   ├── sculptParts.js      # Engine 3D chi tiết RX-93 (329 part, 12 Fin Funnel, sprue, decal)
│   ├── manual2d.js         # Engine vẽ SVG 2D đa kit (--bp-* tokens) & thẻ Kho Vỉ sạch
│   ├── ui/                 # Module Hangar Catalog, Studio 3D IBL & Docs/Runners helpers
│   └── firebaseClient.js   # Kết nối Firebase Auth + Firestore đa kit theo kitId
├── scripts/                # Script sinh dữ liệu đa kit & cắt trang sách
├── tests/
│   ├── unit/               # Unit tests (Bun test — 139/139 PASS)
│   └── e2e/                # Playwright WebGL 2.0 E2E (319/319 PASS) & chụp ảnh 1440×900
├── server.js               # Express static + SPA fallback (/kit/:kitId) + /api/health
├── firestore.rules         # Quy tắc bảo mật Firestore (hỗ trợ rx93 & đa kit)
├── package.json
├── .gcloudignore           # Danh sách loại trừ khi deploy Cloud Run
├── DESIGN_SPEC.md          # Đặc tả hệ thống thiết kế
└── PLATFORM_ROADMAP.md     # Kiến trúc mở rộng Open-Core Web SaaS đa kit & AI pipeline
```

---

## Chạy cục bộ (Local Development)

Yêu cầu: **Node.js 22+** (hoặc **Bun**).

```bash
# 1. Cài toàn bộ dependencies (gồm esbuild, three, firebase để build bundle)
npm install
# hoặc: bun install

# 2. Build lại public/bundle.js sau mỗi lần sửa code trong src/
npm run build
# hoặc: bun run build

# 3. Chạy server local tại http://localhost:8080
npm start
```

### Chạy kiểm thử

```bash
# Unit tests (Bun)
bun test tests/unit/

# E2E Playwright WebGL 2.0 (yêu cầu Python + Playwright Chromium)
bash tests/e2e/run_e2e.sh
```

---

## Hướng dẫn Deploy lên Google Cloud Run

Ứng dụng sử dụng **Node.js Express** (`server.js`), tự lắng nghe cổng `process.env.PORT` (mặc định `8080`, bind `0.0.0.0` khi chạy trên Cloud Run `K_SERVICE`).

### 1. Chuẩn bị môi trường `gcloud`

```bash
# Đăng nhập Google Cloud (trên máy cá nhân)
gcloud auth login

# Chọn GCP project đích
gcloud config set project pioneering-principle-z3zd3

# Bật các API cần thiết (chỉ cần chạy 1 lần cho project mới)
gcloud services enable run.googleapis.com cloudbuild.googleapis.com artifactregistry.googleapis.com
```

### 2. Build frontend & dọn sạch dependencies production trước khi deploy

> **Lưu ý quan trọng:** `esbuild`, `three`, `firebase` chỉ là `devDependencies` dùng lúc build `public/bundle.js`. Trước khi deploy source lên Cloud Run, hãy build `public/bundle.js` rồi cài sạch `--production` (hoặc `--omit=dev`) để gói upload nhẹ và tránh lỗi thiếu file trong `node_modules`.

```bash
# Bước A: Build bundle mới nhất từ src/client.js -> public/bundle.js
npm install
npm run build

# Bước B: Dọn sạch node_modules chỉ giữ dependencies chạy server (express, compression)
rm -rf node_modules
npm ci --omit=dev
# (hoặc nếu dùng Bun: bun install --production)
```

### 3. Deploy lên Google Cloud Run (trực tiếp từ source, không cần Dockerfile)

```bash
CLOUDSDK_CORE_INTERACTIVE_UX_STYLE=OFF gcloud alpha run deploy rx93-3d-studio \
  --project=pioneering-principle-z3zd3 \
  --billing-project=pioneering-principle-z3zd3 \
  --source . \
  --no-build \
  --base-image=nodejs22 \
  --run-upload \
  --region=asia-south1 \
  --allow-unauthenticated \
  --max=1 \
  --no-cpu-boost \
  --labels=managed-by=antigravity \
  --quiet
```

*(Với dự án Google Cloud trả phí thông thường không giới hạn Starter Tier, bạn có thể bỏ cờ `--max=1 --no-cpu-boost` và thay `--project` / `--billing-project` bằng Project ID của bạn.)*

### 4. Kiểm tra sau khi Deploy

```bash
# Lấy URL trực tuyến của service
SERVICE_URL=$(gcloud run services describe rx93-3d-studio \
  --region asia-south1 \
  --project pioneering-principle-z3zd3 \
  --format='value(status.url)')

# Kiểm tra health endpoint (kỳ vọng HTTP 200 {"ok":true,"service":"rx93-3d-studio"})
curl -fsS "$SERVICE_URL/api/health"
```

### 5. Cập nhật Firestore Rules (nếu chỉnh sửa `firestore.rules`)

```bash
# Triển khai rules mới lên database rx93-studio-db (cần Firebase CLI)
firebase deploy --only firestore:rules --project pioneering-principle-z3zd3
```

---

## Khắc phục sự cố thường gặp khi Deploy

- **Trình duyệt vẫn hiển thị giao diện cũ sau khi deploy:** `server.js` đã đặt `Cache-Control: no-store` cho `index.html`; chỉ cần tải lại cứng (`Ctrl+Shift+R` / `Cmd+Shift+R`) hoặc kiểm tra xem đã chạy `npm run build` trước khi deploy chưa.
- **Lỗi thiếu `esbuild` khi chạy `npm run build`:** Chạy lại `npm install` (hoặc `bun install`) để cài đủ `devDependencies`, sau đó mới chạy `npm run build`.
- **Cloud Run báo lỗi khởi động cổng:** Đảm bảo không sửa logic `const host = process.env.K_SERVICE ? '0.0.0.0' : '127.0.0.1'` và `process.env.PORT || 8080` trong `server.js`.
