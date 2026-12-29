# RX-93 ν Gundam Double Fin Funnel — 3D & 2D Assembly Workshop Studio

Ứng dụng web tương tác hỗ trợ lắp ráp mô hình **Farmer's Creation (Fortune Meow GK) 1/100 MG RX-93 ν Gundam Double Fin Funnel** gồm **12 mục, 96 bước lắp ráp (`1-1` → `12-3`), 37 vỉ nhựa Runner (`A1` → `G6`, 1.037 mảnh)** kèm Đế Bát Giác (`BASE`), Photo-Etch (`PE A47`) và tờ Decal nước (`1–181`).

- **URL trực tuyến (Google Cloud Run):** https://rx93-3d-studio-ric3662jta-el.a.run.app

---

## Tính năng chính

1. **Xưởng 3D (Three.js WebGL 2.0)**
   - **Tối ưu giảm 63.5% lượt đổi vỉ** (chế độ `96 Bước Ít Đổi Vỉ`) hoặc xem theo thứ tự `Sách Gốc`.
   - **Thanh điều khiển tinh gọn 1 hàng trên + 1 thanh dưới:** 4 chế độ chính (`Lắp từng bước`, `Phim 3D`, `Full Kit`, `Decal 1 lượt`) + 1 popover **`Hiển thị`** gom toàn bộ tùy chọn chỉnh 1 lần (`Sơn GK / Xám CAD`, `X-Ray Đủ / Mờ / Khung`, `Decal Theo bước / Ko Decal / Dán 1 lượt`, `Chỉ hiện cụm đang lắp`, `Soi riêng bước này`, `Nhãn Part`, `12 Fin Funnel`, `Cảnh cắt vỉ trong Phim 3D`).
   - **Phim 3D Full 96 bước** có cảnh tách vỉ trên giá treo bên hông (Hangar Side-Rack) + cho phép xoay tự do góc nhìn & xuất video `.webm` từ menu phụ ở thanh dưới.
   - **Camera chuẩn CAD** (`zoomToCursor`, tâm xoay tự bám cụm part đang lắp, quỹ đạo cầu không xuyên thân khi đảo `Trước ↔ Sau`, nhấp đúp khóa tâm chi tiết).
   - **Tiện ích lắp rảnh tay:** thu gọn 2 cột trái/phải để phóng to khung 3D, phím tắt (`←`/`→` chuyển bước, `Space` phát/dừng, `Enter` đánh dấu **Đã lắp + Bước tiếp theo**, `Esc` đóng khung phụ), và **Xem nhanh (Slide-over / Split View)** `Sách 2D Bước này` & `Sách Gốc Scan` ngay cạnh mô hình 3D mà không mất góc camera.
   - **Cách ly lỗi WebGL:** luồng khởi tạo giao diện và các tab tĩnh tách khỏi WebGL (`try/catch` + `webglcontextlost`), nên nếu thiết bị không bật WebGL sẽ hiện thông báo rõ ràng kèm nút thử lại trong khi `Sách 2D`, `Sách Gốc` và `37 Runner` vẫn dùng bình thường.
2. **Sách 2D (96 Bước + Phụ lục `#97`)**
   - Bản vẽ SVG kỹ thuật tinh gọn (không còn danh sách checkbox cắt từng part rườm rà), hiển thị dải chip vật tư `Giữ / +Hộp / Vứt vỏ`.
   - 3 chế độ Decal đồng bộ tức thì với 3D (`Theo bước`, `Ko Decal`, `Dán 1 lượt cuối` — tự động giữ cảnh báo dán mắt lõi kín `#181` ở Bước `1-1` + Phụ lục `#97` 10 vùng dán `DZ-01` → `DZ-10`).
3. **Sách Gốc Scan (37 trang)**
   - Toàn bộ 37 trang sách hướng dẫn đã cắt phẳng, khử nền tối, có mục lục và khung phóng to.
4. **37 Runner (Trạm kiểm hộp 40 mục)**
   - Ảnh scan cắt nét từng vỉ (`A1`–`G6` + `BASE`, `PE A47`, `DECAL`), tick kiểm hộp độc lập với tiến độ cắt vỉ.
   - **Tìm kiếm theo tên vỉ hoặc mã part** (ví dụ gõ `B12`, `B1-12`, `G1-26` sẽ chỉ đúng vỉ chứa part đó và liệt kê các bước lắp có dùng để nhảy thẳng vào 3D/2D).
5. **Lưu tiến độ offline & đồng bộ Cloud**
   - Tự động lưu tức thì vào `localStorage` và hỗ trợ đăng nhập Google để đồng bộ qua Firestore.

---

## Cấu trúc mã nguồn

```text
.
├── public/
│   ├── index.html          # Khung giao diện chính (v3.0 Dark Shell)
│   ├── styles/             # CSS tách module (tokens, shell-3d, docs-runners, motion)
│   ├── bundle.js           # Bundle frontend (esbuild từ src/client.js)
│   └── manuals/*.webp      # 37 trang sách scan gốc dạng WebP
├── src/
│   ├── client.js           # Entrypoint frontend, UI state, WebGL isolation, tabs, search
│   ├── sculptParts.js      # Engine 3D Three.js (329 part, 12 Fin Funnel, sprue, decal)
│   ├── manual2d.js         # Engine vẽ SVG 2D, 40 ảnh cắt vỉ Runner, 10 vùng Decal
│   ├── ui/                 # Module UI mở rộng (Studio IBL/3D HUD & Blueprint/Runner gallery)
│   ├── firebaseClient.js   # Kết nối Firebase Auth + Firestore
│   ├── kit_complete.json   # Dữ liệu chuẩn 96 bước & 37 vỉ
│   └── manualPack.json     # Dữ liệu nhúng ảnh sách scan
├── scripts/                # Script Python xử lý dữ liệu kit & cắt trang sách
├── tests/
│   ├── unit/               # Unit tests (Bun test — 47/47 PASS)
│   └── e2e/                # Playwright WebGL 2.0 E2E tests (190 bài, Desktop & Mobile)
├── server.js               # Express static server + anti-cache headers + /api/health
├── firestore.rules         # Quy tắc bảo mật Firestore (9 khóa hợp lệ)
├── package.json
├── .gcloudignore           # Danh sách loại trừ khi deploy Cloud Run
├── DESIGN_SPEC.md          # Đặc tả hệ thống thiết kế v3.0 (tokens, wireframe, 3D playbook)
├── PLATFORM_ROADMAP.md     # Kiến trúc mở rộng Open-Core Web SaaS đa kit & AI pipeline
└── UX_OVERHAUL_PLAN.md     # Tài liệu đặc tả tối ưu UX v2.1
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
