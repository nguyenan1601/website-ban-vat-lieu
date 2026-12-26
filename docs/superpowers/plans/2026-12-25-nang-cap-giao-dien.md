# Nâng cấp giao diện APEC – kế hoạch thực hiện

**Bản thiết kế:** `docs/superpowers/specs/2026-12-25-nang-cap-giao-dien-design.md`
**Cách làm:** thực hiện tuần tự trong một phiên, viết kiểm thử trước cho phần có hành vi. Không commit khi chủ trang chưa yêu cầu.

- [x] **1. HTML phía server** (`src/render/page.js`, `test/api.test.js`)
  - Thẻ sản phẩm là `form[data-buy]`: radio theo từng mã (nhãn có cỡ và giá), ô `name=qty`, nút `data-add`, `[data-subtotal]`.
  - Đầu trang: `a[data-size]` trỏ tới `#phu-kien`. Trang chi tiết: `form[data-buy]`, ảnh công trình, phụ kiện liên quan.
  - `[data-quote-form]` chỉ có ở `/` và `/bao-gia`; trang khác có `[data-quote-strip]`. Chân trang tách thành `footer(site)`.
  - Kiểm thử: đúng một h1 mỗi trang, biểu mẫu hoặc dải gọn đúng trang, sản phẩm liên quan không gồm mã bị ẩn.
- [x] **2. Hành vi** (`public/js/shop.js`, `public/js/preferences.js`)
  - Đổi cỡ hoặc số lượng thì tạm tính đổi; bộ lọc chọn sẵn đúng cỡ; danh sách giữ qua các trang; bản dịch tiếng Anh đủ.
- [x] **3. Giao diện** (`public/css/site.css`, `public/css/preferences.css`, `public/img/phosphor.svg`)
  - Biến màu navy / xanh ngọc / vàng cho cả sáng và tối; bớt bóng và viền kép.
- [x] **4. Kiểm tra trên trình duyệt**

## Cần để ý
- Số lượng trống, 0, số lẻ hoặc quá 1.000.000: không thêm vào danh sách, báo ngay tại ô.
- Giá 0: hiện "Liên hệ", không hiện "0 đ".
- Lọc cỡ rồi bấm Thêm: phải thêm đúng cỡ đang lọc.
- Đổi cỡ ở trang chi tiết: giữ số lượng đã nhập.
- Bật dòng ống 3D trong quản trị: trang chủ vẫn chạy.
