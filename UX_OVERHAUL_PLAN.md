# UX Overhaul & Technical Resilience Plan — RX-93 ν Gundam 3D & 2D Studio

Tài liệu đặc tả các điểm cần khắc phục và nâng cấp tiếp theo cho ứng dụng **RX-93 ν Gundam Double Fin Funnel (Farmer's Creation 1/100 MG)**, được tổng hợp trực tiếp từ phản hồi UX dưới góc nhìn người chơi Gunpla lắp kit thật.

---

## 0. Kiến trúc mã nguồn hiện tại & Lệnh phát triển

- **Frontend HTML/CSS**: `public/index.html` (giao diện 4 tab: `Xưởng 3D`, `Sách 2D`, `Sách Gốc`, `37 Runner`)
- **Frontend Entrypoint & State/UI**: `src/client.js` (bundle ra `public/bundle.js` bằng esbuild)
- **3D Engine (Three.js)**: `src/sculptParts.js` (96 bước lắp ráp, 12 Fin Funnel, giá treo vỉ Hangar Side-Rack, 44 decal nước 3D, X-Ray, chế độ màu GK / Xám Primer CAD)
- **2D Manual & Runner Checklist Engine**: `src/manual2d.js` (96 bước SVG 2D tinh gọn, 3 chế độ Decal, Phụ lục `#97` 10 vùng dán `DZ-01..DZ-10`, 40 thẻ kiểm hộp Runner kèm ảnh cắt từ `public/manuals/runners_*.webp`)
- **Dữ liệu Kit**: `src/kit_complete.json`, `src/manualPack.json`
- **Backend Server (Cloud Run)**: `server.js` (Express + compression, anti-cache headers cho HTML/API, `/api/health`)
- **Kiểm thử**:
  - Unit tests (46 tests): `bun test tests/unit/`
  - Build bundle: `npm run build` (hoặc `bun run build`) — yêu cầu cài devDependencies (`esbuild`, `three`, `firebase`)
  - E2E Playwright WebGL 2.0 (190 tests): `bash tests/e2e/run_e2e.sh`

---

## 1. Ưu tiên số 0 (Bắt buộc làm trước): Cách ly lỗi WebGL/JS khỏi toàn bộ ứng dụng

### Vấn đề hiện tại
Khi WebGL/Three.js không khởi tạo được (thiết bị yếu, trình duyệt tắt hardware acceleration, mất WebGL context), toàn bộ khung 3D chỉ hiển thị màn hình đen không có thông báo tải/lỗi, đồng thời làm chết luôn luồng khởi tạo JS khiến các tab tài liệu tĩnh (`Sách 2D`, `Sách Gốc`, `37 Runner`) bị liệt hoàn toàn.

### Yêu cầu kỹ thuật
1. **Tách biệt hoàn toàn luồng khởi tạo UI & Tab tĩnh khỏi WebGL** trong `src/client.js`:
   - Gắn event listener cho thanh điều hướng 4 tab, đọc/lưu `localStorage`, render `Sách 2D`, `Sách Gốc`, `37 Runner` và đồng bộ Firestore **trước tiên và độc lập**.
   - Khởi tạo Three.js (`WebGLRenderer`, scene, camera, sculptParts) chạy sau trong khối `try { ... } catch (err) { ... }` riêng biệt.
2. **Trạng thái tải & báo lỗi rõ ràng trong khung 3D**:
   - Hiển thị trạng thái đang tải (loading state) trong lúc dựng scene 3D.
   - Nếu khởi tạo WebGL thất bại hoặc gặp sự kiện `webglcontextlost`: hiển thị panel thông báo lỗi thân thiện tiếng Việt (kèm nút **Thử khởi tạo lại 3D** và nút chuyển nhanh sang **Mở Sách 2D / Sách Gốc**), không để màn hình đen trống.
   - Bảo vệ toàn bộ các hàm điều khiển 3D (chuyển bước, đổi màu, X-Ray, camera, Cinema) bằng guard kiểm tra `renderer`/`scene` sẵn sàng để tương tác trên UI không bao giờ ném uncaught exception khi đang chạy ở chế độ fallback không có WebGL.

---

## 2. Rút gọn cột giữa `Xưởng 3D` từ 4 hàng nút → 1 thanh trên + 1 thanh dưới

### Vấn đề hiện tại
- Phía trên khung 3D đang xếp chồng 4 hàng công cụ (`Chế độ sân khấu` → `Màu / X-Ray` → `Chế độ Decal` → `Cụm Lắp, Soi Bước, Nhãn Part, 12 Funnel, Cắt Vỉ`) cộng thêm thanh giải thích cố định `STAGE • 01` (`#workshopExplainBar`), chiếm quá nhiều chiều cao màn hình và thu hẹp không gian xem mô hình 3D.
- Nhiều chức năng bị lặp lại ở nhiều nơi (`Decal`, `Cắt Vỉ`, góc camera `360°` / `Căn tâm`), khiến người mới bối rối không biết bấm ở đâu.

### Thiết kế mới cần triển khai
1. **Thanh trên khung 3D (chỉ 1 hàng duy nhất):**
   - **Bên trái**: Giữ đúng 4 chế độ chính: `Lắp từng bước`, `Phim 3D`, `Full Kit`, `Decal 1 lượt`.
   - **Bên phải**: 1 nút **`Hiển thị`** mở popover/dropdown cài đặt hiển thị.
   - **Gỡ bỏ thanh mô tả `STAGE • 01` cố định**: Chuyển giải thích chế độ sang tooltip khi di chuột (hover/focus) hoặc gợi ý ngắn xuất hiện lần đầu truy cập (có thể đóng gọn), không chiếm chiều cao cố định của khung 3D.
2. **Popover `Hiển thị` (gom toàn bộ thiết lập chỉnh 1 lần dùng cả buổi):**
   - Màu mô hình: `Sơn GK` / `Xám CAD` (kèm chú thích ngắn 1 dòng).
   - `X-Ray`: `Tắt` / `Ghost` / `Khung xương`.
   - Chế độ `Decal`: `Theo bước` / `Không Decal` / `Dán 1 lượt` (đồng bộ với Sách 2D).
   - Các công tắc hiển thị: `Nhãn Part`, `12 Funnel`, `Cắt Vỉ`, `Cụm Lắp / Soi Bước`.
   - Loại bỏ toàn bộ các nút lặp lại ngoài popover (không lặp lại nút `Decal`, `Cắt Vỉ`, `360°`, `Căn tâm` ở nhiều thanh khác nhau; mỗi công cụ chỉ có 1 vị trí rõ ràng nhất).
3. **Thanh dưới khung 3D (chỉ giữ điều khiển cốt lõi):**
   - Giữ: `Trước`, `Chạy / Dừng`, `Tiếp`, thanh tiến độ bước (scrubber), nút tốc độ `1.0×`.
   - Gom các lệnh **`Quay & Tải Video (.webm)`** (và cài đặt xuất video) vào 1 nút menu phụ gọn gàng ở cuối thanh.

---

## 3. Chế độ Xem nhanh (Split View / Slide-over Modal) cho `Sách 2D` & `Sách Gốc Scan`

### Vấn đề hiện tại
Khi đang ở một bước trong `Xưởng 3D`, bấm `Sách 2D Bước này` hoặc `Sách Gốc Scan` ở cột phải sẽ nhảy hẳn sang tab khác, làm người chơi bị mất góc nhìn 3D đang soi.

### Thiết kế mới cần triển khai
- Khi bấm **`Sách 2D Bước này`** hoặc **`Sách Gốc Scan`** từ cột phải của `Xưởng 3D`, mở ngay bản vẽ / trang scan của đúng bước hiện tại dưới dạng **ngăn trượt đè lên (Slide-over Drawer / Modal)** hoặc **chế độ chia đôi màn hình (Split View)** trên màn hình lớn (có nút chuyển nhanh sang xem toàn tab nếu muốn).
- Đóng ngăn trượt là quay lại đúng góc xoay camera 3D đang dừng trước đó, không làm mất mạch lắp.

---

## 4. Tiện ích thực chiến khi tay đang bận cầm kìm

1. **Thu gọn 2 cột trái / phải:**
   - Thêm nút thu gọn/mở rộng cho cột trái (danh sách 12 mục / 96 bước) và cột phải (chi tiết bước & vật tư) để phóng to tối đa khung 3D khi gặp khớp lắp khó.
2. **Phím tắt thao tác nhanh (không can thiệp khi đang gõ trong ô tìm kiếm / ghi chú):**
   - `←` / `→`: Lùi / tiến bước.
   - `Space`: Phát / dừng hoạt ảnh lắp bước hoặc Phim 3D.
   - `Enter`: Đánh dấu bước hiện tại là **Đã lắp** và tự động chuyển sang bước tiếp theo.
3. **Nút hành động chính to, dễ bấm:**
   - Tăng kích thước, độ tương phản và vùng chạm của nút **`Đã lắp + Bước tiếp theo`** ở cột phải để dễ bấm 1 chạm trên iPad/máy tính đặt cạnh bàn làm việc.
4. **Tìm theo mã part trong tab `37 Runner`:**
   - Nâng cấp ô tìm kiếm ở tab `37 Runner` để ngoài tìm theo tên vỉ (`A1`, `B`, `G4`...), người dùng có thể gõ trực tiếp **mã part** (ví dụ `B12`, `A1-14`, `G1-26`, `PE A47`):
     - Lọc và làm nổi bật ngay đúng thẻ vỉ chứa part đó (ví dụ vỉ `B`).
     - Hiển thị danh sách **các bước lắp có dùng part đó** (kèm nút bấm nhảy thẳng tới bước lắp tương ứng trong Xưởng 3D hoặc Sách 2D).

---

## 5. Tiêu chí nghiệm thu khi hoàn thành bản nâng cấp

- [ ] Giả lập tắt WebGL (hoặc ném lỗi trong khởi tạo `WebGLRenderer`): khung 3D hiện thông báo rõ ràng, cả 3 tab `Sách 2D`, `Sách Gốc`, `37 Runner` vẫn mở, cuộn, lọc và xem bình thường (`0` uncaught error).
- [ ] Cột giữa `Xưởng 3D` chỉ còn đúng 1 thanh trên (4 chế độ + nút `Hiển thị`) và 1 thanh dưới (điều khiển phát + menu xuất video); chiều cao thực tế của canvas 3D tăng rõ rệt trên cả `1440×900` và `390×844`.
- [ ] Không còn trùng lặp nút `Decal`, `Cắt Vỉ`, `360°`, `Căn tâm` ở nhiều vị trí gây nhiễu.
- [ ] Bấm `Sách 2D Bước này` / `Sách Gốc Scan` từ cột phải mở ngay Split View / Slide-over đúng bước hiện tại mà không làm mất góc camera 3D.
- [ ] Hoạt động tốt thu gọn 2 cột bên, phím tắt (`←`, `→`, `Space`, `Enter`), nút `Đã lắp + Bước tiếp theo` lớn rõ, và tìm mã part (như `B12`) ra đúng vỉ + danh sách bước dùng part đó.
- [ ] Cập nhật và chạy xanh toàn bộ unit tests (`bun test tests/unit/`) và Playwright E2E suite.
