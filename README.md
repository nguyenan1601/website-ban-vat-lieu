# Website bán ống nước và vật liệu nước

Trang giới thiệu có đường ống 3D chạy dọc trang, kèm trang quản trị để tự sửa nội dung, giá, ảnh và xem yêu cầu báo giá.

Tên cửa hàng, giá, số điện thoại và địa chỉ hiện là **dữ liệu mẫu**. Sửa trong trang quản trị ở `/admin/`.

## Có gì trong trang

- Đường ống 3D bám theo bố cục trang. Bấm **Mở van** thì nước chảy theo ống, xuống tới vòi ở cuối trang.
- Màn mở đầu bay xuyên lòng ống, mỗi phiên một lần; cuộn, chạm hoặc gõ phím để đi nhanh qua. Cuộn tới đâu ống tự lắp tới đó, bấm menu thì nước tràn qua màn hình rồi rút đi ở mục mới. Máy bật chế độ giảm chuyển động sẽ không thấy các hiệu ứng này.
- Ba dòng ống PVC-U, PPR, HDPE. Chọn cỡ nào thì ống 3D to nhỏ theo cỡ đó, kèm giá và số cây cần mua.
- Phụ kiện có lọc theo nhóm, danh sách báo giá, biểu mẫu gửi yêu cầu.
- Trang quản trị: yêu cầu báo giá, dòng ống và bảng giá, phụ kiện và ảnh, nội dung trang, thông tin cửa hàng, đổi mật khẩu. Có xem trước khi lưu.

## Cập nhật website từ trang quản trị

Vào `/admin/`, chọn mục cần sửa rồi bấm **Xem trước** và **Lưu thay đổi**. Tải tệp lên chỉ tạo tài nguyên, nội dung mới xuất hiện sau khi lưu.

- **Thư viện thi công** quản lý cả ảnh và video đi kèm website. Có thể thêm, ẩn, xóa và đổi thứ tự trong từng nhóm. Trang chủ lấy tối đa 6 ảnh được đánh dấu. Video MP4 tối đa 40 MB mỗi tệp, nên dùng H.264. Xóa mục khỏi thư viện vẫn giữ tệp gốc để các liên kết cũ tiếp tục hoạt động.
- **Ảnh và mẫu 3D** quản lý ảnh thật, ảnh thu nhỏ, kiểu phụ kiện, màu và chiều dài nhánh. Chọn **Chỉ ảnh thật** khi không có kiểu phù hợp. Nếu bật dòng ống, trang chủ ưu tiên mô hình dòng ống.
- **Thông tin cửa hàng** quản lý logo, favicon và liên kết hồ sơ TikTok. Trong **Nội dung trang**, để trống tiện ích báo giá để ẩn dòng đó.
- **Tiếng Anh** cho phép sửa bản dịch theo từng đoạn văn bản. **Chính sách** tạo trang văn bản có liên kết ở chân trang. Chỉ nhập thông tin công khai vào từ điển.
- **Phụ kiện** cho phép nhập lại tệp `.xlsx` theo mẫu **Xuất Excel**. Dùng mã duy nhất gồm chữ thường, số và dấu gạch ngang. Mã trùng cập nhật sản phẩm cũ và giữ ảnh. Mã mới thêm sản phẩm. Dòng vắng trong bảng vẫn được giữ trên web.
- **Sao lưu** tải tệp `.apec` chứa nội dung, tệp tải lên đang được tham chiếu và các yêu cầu báo giá. Lưu tệp ở nơi riêng tư vì có dữ liệu khách hàng. Trước khi khôi phục, tải một bản sao mới. Khôi phục sẽ thay nội dung và chỉ thêm phiếu còn thiếu theo mã, kể cả phiếu đã xóa sau thời điểm sao lưu. Nếu bị gián đoạn, có thể chạy lại. Cần giữ riêng mã nguồn, tài nguyên tĩnh, mẫu Excel gốc và cấu hình đăng nhập.

## Chạy trên máy cá nhân

Cần Node.js 22.13 trở lên.

```sh
npm install
npm start
```

Lần chạy đầu, mật khẩu quản trị được in ra màn hình một lần. Trang web ở <http://localhost:3000>, quản trị ở <http://localhost:3000/admin/>.

`npm test` để chạy kiểm thử.

### Mẫu báo giá APEC

Khi cài đặt lần đầu, npm sao chép `src/apec-template.example.json` thành `src/apec-template.json` nếu chưa có tệp này. Mẫu công khai đã bỏ thông tin chuyển khoản. Trước khi triển khai từ máy mới, khôi phục `src/apec-template.json` từ bản sao riêng để dùng mẫu đầy đủ. Git bỏ qua tệp riêng này và thư mục `assets/` chứa tư liệu gốc. Thư viện trên web dùng các tệp trong `public/gallery/`.

## Triển khai lên Cloudflare

```sh
npx wrangler login
npm run cf:deploy
```

Nếu dùng tài khoản Cloudflare khác, tạo cơ sở dữ liệu mới bằng `npx wrangler d1 create website-ban-vat-lieu` rồi thay `database_id` trong `wrangler.jsonc`.

### Đặt mật khẩu quản trị

```sh
npx wrangler secret put ADMIN_PASSWORD
```

Tên đăng nhập là `admin`. Sau lần đổi mật khẩu đầu tiên trong trang quản trị, mật khẩu này không còn dùng nữa. Quên mật khẩu thì xóa tài khoản đã lưu rồi đặt lại secret ở trên:

```sh
npx wrangler d1 execute DB --remote --command "DELETE FROM settings WHERE key = 'admin'"
```

### Gắn tên miền

Khi tên miền đã nằm trong cùng tài khoản Cloudflare, thêm vào `wrangler.jsonc` rồi triển khai lại:

```jsonc
"routes": [{ "pattern": "tenmien.vn", "custom_domain": true }]
```

## SEO

Trang tự tạo tiêu đề, mô tả, địa chỉ chuẩn, ảnh chia sẻ, dữ liệu có cấu trúc, `/robots.txt` và `/sitemap.xml` từ nội dung trong trang quản trị. Tiêu đề và mô tả của trang chủ sửa ở **Thông tin cửa hàng → Hiển thị trên Google**.

Khi đã có tên miền:

1. Khai báo tên miền chính để Google không coi các địa chỉ phụ là trang trùng. Trên Cloudflare, thêm `"vars": { "SITE_URL": "https://tenmien.vn" }` vào `wrangler.jsonc`. Trên VPS, đặt `SITE_URL=https://tenmien.vn` trong `.env`.
2. Thêm website vào [Google Search Console](https://search.google.com/search-console) rồi gửi `https://tenmien.vn/sitemap.xml`.

Ảnh hiện khi chia sẻ lên Zalo, Facebook là `public/img/apec/chia-se.jpg` (1200 × 630). Trang sản phẩm dùng ảnh của chính sản phẩm.

## Chạy trên VPS bằng Docker

VPS cần Docker kèm Docker Compose ([hướng dẫn cài](https://docs.docker.com/engine/install/)) và mở cổng 80, 443.

```sh
git clone https://github.com/nguyenan1601/website-ban-vat-lieu.git
cd website-ban-vat-lieu
cp .env.example .env
docker compose up -d --build
docker compose logs web
```

Lệnh cuối hiện mật khẩu quản trị nếu bạn không tự đặt `ADMIN_PASSWORD` trong `.env`. Vào trang web bằng địa chỉ IP của VPS.

### Gắn tên miền và HTTPS

1. Tạo bản ghi A trỏ tên miền về IP của VPS. Nếu tên miền nằm trên Cloudflare, chọn **DNS only** (đám mây xám). Bật đám mây cam thì website thấy IP của Cloudflare thay vì IP của khách, và giới hạn chống gửi dồn dập sẽ chặn nhầm nhiều khách cùng lúc.
2. Sửa `.env`: `SITE_ADDRESS=tenmien.vn, www.tenmien.vn`
3. Chạy `docker compose up -d`. Caddy tự xin và gia hạn chứng chỉ HTTPS.

Khi chưa có HTTPS, mật khẩu đi qua mạng không được mã hóa. Đổi mật khẩu quản trị sau khi gắn tên miền.

### Mang dữ liệu từ Cloudflare về

Làm **trước khi chạy website lần đầu** trên VPS. Trên máy đã đăng nhập Cloudflare:

```sh
npx wrangler d1 export DB --remote --output site.sql
```

Chép `site.sql` lên VPS rồi nạp vào:

```sh
docker compose run --build --rm -T --no-deps web node src/node/import.js < site.sql
```

File này chứa thông tin khách hàng, xóa đi sau khi nạp xong.

### Việc thường làm

| Việc | Lệnh |
| --- | --- |
| Cập nhật bản mới | `git pull && docker compose up -d --build` |
| Xem nhật ký | `docker compose logs -f web` |
| Dừng website | `docker compose down` |
| Sao lưu | `docker compose stop web && docker compose cp web:/app/data ./sao-luu; docker compose start web` |

Dữ liệu nằm trong volume `data` nên còn nguyên khi cập nhật. Đừng thêm `--volumes` vào lệnh `down`: tùy chọn đó xóa hết dữ liệu.

VPS đã có sẵn Nginx thì chỉ chạy `docker compose up -d --build web` rồi trỏ Nginx về `127.0.0.1:3000`, giữ header `Host` và gửi kèm `X-Forwarded-For`, `X-Forwarded-Proto`.

### Không dùng Docker

Cài Node.js 22.13 trở lên, chạy `npm install --omit=dev`, chép `.env.example` thành `.env`, bật `BEHIND_PROXY=1`, rồi chạy `npm start` dưới systemd hoặc pm2 sau Nginx hoặc Caddy. Nạp dữ liệu bằng `node src/node/import.js < site.sql`. Sao lưu bằng cách dừng website rồi chép thư mục `data/`.

## Mã nguồn

| Đường dẫn | Nội dung |
| --- | --- |
| `src/app.js` | Các địa chỉ web và API, dùng chung cho Cloudflare và VPS |
| `src/worker.js`, `src/node/` | Điểm vào riêng cho Cloudflare và cho Node |
| `Dockerfile`, `compose.yaml`, `Caddyfile` | Chạy trên VPS bằng Docker, kiểm tra bằng `test/docker.sh` |
| `src/email.js` | Email báo cửa hàng khi có yêu cầu báo giá mới (Resend). Cần `RESEND_API_KEY`, `QUOTE_EMAIL_FROM`, `QUOTE_EMAIL_TO` |
| `src/store.js`, `migrations/` | Dữ liệu (Cloudflare D1 hoặc SQLite) |
| `src/schema.js` | Kiểm tra nội dung trước khi lưu |
| `src/render/` | Dựng HTML phía server |
| `public/js/pipeline/` | Hình 3D: `parts.js` chi tiết ống, `route.js` đường đi, `materials.js` chất liệu và nước, `tunnel.js` màn mở đầu, `splash.js` giọt nước |
| `public/js/motion.js`, `public/css/motion.css` | Hiệu ứng ngoài phần 3D: chữ dâng nước, sóng giữa các mục, chuyển mục |
| `public/admin/` | Trang quản trị |
| `seed/content.json` | Nội dung mẫu ban đầu |

`public/vendor/three.js` là bản Three.js rút gọn. Muốn dùng thêm thành phần thì sửa `tools/three-entry.js` rồi chạy `npm run build:three`.
