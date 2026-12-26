# Nâng cấp giao diện trang khách hàng APEC

Đã duyệt ngày 25/12/2026.

## Mục tiêu
Thợ điện và nhà thầu tin tưởng, chọn đúng mã và gửi báo giá nhanh hơn. (Đây là cách hiểu của người thiết kế, chủ trang không phản đối.)

## Cách làm
- **Đã chọn:** làm tiếp trên mã hiện có (render phía server, CSS thuần, phần tách trang chưa commit).
- **Đã loại:** chỉ đổi màu (không sửa được luồng chọn hàng); viết lại bằng framework (tốn công, không thêm lợi ích cho khách).

## Thiết kế
- **Màu:** nền trắng sạch, navy là màu chính, xanh ngọc cho nút và trạng thái chọn, vàng chỉ để nhấn. Bớt bóng đổ, viền kép. Chế độ tối đổi theo.
- **Trang chủ:** giữ mô hình 3D, thêm chọn nhanh cỡ ống ở đầu trang.
- **Danh mục:** ảnh cùng khung và nền. Thẻ có nút chọn cỡ, giá đổi theo cỡ, ô số lượng và một nút Thêm. Thẻ gọn trên điện thoại.
- **Chi tiết:** thêm số lượng, tạm tính, ảnh công trình, phụ kiện liên quan.
- **Báo giá:** biểu mẫu đầy đủ chỉ ở `/` và `/bao-gia`. Trang khác có dải gọn hiện số món đã chọn và nút gửi. Lề thẳng với các phần khác.

## Ràng buộc
- Giữ nguyên nội dung, giá, song ngữ Việt/Anh, trang quản trị và API.
- Dòng ống 3D (khi bật trong quản trị) vẫn chạy.
- Không tắt JavaScript thì mọi chức năng đủ; tắt JavaScript vẫn xem được mọi cỡ và giá.
- Tương phản chữ đạt WCAG AA ở cả hai chế độ; thao tác được bằng bàn phím; tôn trọng giảm chuyển động.

## Người làm tự quyết
Mã màu cụ thể, khoảng cách, kích thước chữ, cách bố trí trong thẻ.

## Bổ sung cùng ngày
Chủ trang thấy bản đầu còn đơn điệu. Phần hình ảnh đổi như sau, luồng chọn hàng giữ nguyên:
- **Chi tiết nhận diện:** bó ống trắng song song (`src/render/conduit.js`). Ở đầu trang, bó ống vòng dưới khối chọn cỡ như vượt dầm; mỗi trang con có một kiểu uốn. Khi bật dòng ống 3D thì đầu trang không vẽ bó ống này.
- **Chữ tiêu đề:** Archivo bản hẹp, đậm, cỡ lớn. Bỏ nhãn nhỏ trên tiêu đề và số 01/02/03 ở phần Thi công.
- **Nhịp màu:** đầu trang navy, danh mục xám nhạt, ảnh công trình tràn viền, hỏi đáp nền vàng (chế độ tối: xanh ngọc đậm), báo giá navy.
- **Danh mục trên màn hình rộng:** hai cột, thẻ nằm ngang với ảnh lớn.

## Bố cục chịu được nội dung quản trị thêm vào
- **Gom sản phẩm** (`src/product.js`): cùng tên, khác cỡ thì chung một thẻ. Cỡ thiếu ảnh hoặc mô tả mượn của cỡ khác. Cỡ luôn xếp từ nhỏ đến lớn. Từ 7 cỡ, ô chọn chỉ ghi cỡ.
- **Trang chủ có giới hạn:** 6 thẻ và 6 câu hỏi đầu, phần còn lại qua nút "Xem tất cả". Nhóm hàng dẫn sang `/phu-kien?loai=…`.
- **Tiêu đề dài** tự thu nhỏ qua biến `--fit`. Tên trong thẻ tối đa 3 dòng, mô tả 3 dòng.
- **Ảnh thi công** từ 1 đến 6 ảnh luôn lấp kín hàng. Sản phẩm không có ảnh hiện biểu tượng APEC.
- **Trên 2 dòng ống** thì menu gộp thành "Dòng ống".
- **Liên hệ:** nút tròn xanh ngọc biểu tượng tai nghe, ghim góc dưới bên phải mọi trang; thanh đầu trang không còn nút Liên hệ. Khi dải báo giá bám đáy thì nút đứng phía trên dải.

## Bảng màu hiện hành: xanh lá + vàng (chủ trang chọn trong bốn bộ)
Giá trị nằm ở đầu `public/css/site.css` và khối `.dark` trong `public/css/preferences.css`, tên biến theo vai trò.
- **Nền trang chủ:** đầu trang xanh lá, danh mục vàng chanh nhạt, thi công và chân trang xanh nhạt, hỏi đáp cam đào, báo giá xanh rêu đậm.
- **Nền trang con:** Phụ kiện xanh lá, Thi công vàng, Hỏi đáp cam đào, Báo giá xanh rêu đậm.
- **Nút:** hành động chính màu vàng; nút Báo giá và nút liên hệ xanh rêu đậm.
- Đổi màu đầu trang thì dựng lại ảnh chia sẻ `public/img/apec/chia-se.jpg` cho khớp.

## SEO
Thẻ trong `<head>`, dữ liệu có cấu trúc, sitemap và robots nằm ở `src/render/seo.js`. Chỉ khai báo thông tin có thật trên trang.
