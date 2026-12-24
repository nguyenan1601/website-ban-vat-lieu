# Website bán ống nước và vật liệu nước

Trang giới thiệu có đường ống 3D chạy dọc trang, kèm trang quản trị để tự sửa nội dung, giá, ảnh và xem yêu cầu báo giá.

Tên cửa hàng, giá, số điện thoại và địa chỉ hiện là **dữ liệu mẫu**. Sửa trong trang quản trị ở `/admin/`.

## Có gì trong trang

- Đường ống 3D bám theo bố cục trang. Bấm **Mở van** thì nước chảy theo ống, xuống tới vòi ở cuối trang.
- Ba dòng ống PVC-U, PPR, HDPE. Chọn cỡ nào thì ống 3D to nhỏ theo cỡ đó, kèm giá và số cây cần mua.
- Phụ kiện có lọc theo nhóm, danh sách báo giá, biểu mẫu gửi yêu cầu.
- Trang quản trị: yêu cầu báo giá, dòng ống và bảng giá, phụ kiện và ảnh, nội dung trang, thông tin cửa hàng, đổi mật khẩu. Có xem trước khi lưu.

## Chạy trên máy cá nhân

Cần Node.js 22.13 trở lên.

```sh
npm install
npm start
```

Lần chạy đầu, mật khẩu quản trị được in ra màn hình một lần. Trang web ở <http://localhost:3000>, quản trị ở <http://localhost:3000/admin/>.

`npm test` để chạy kiểm thử.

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

## Chuyển sang VPS

1. Chép mã nguồn lên VPS, chạy `npm install --omit=dev`, chép `.env.example` thành `.env` và bật `BEHIND_HTTPS_PROXY=1`.
2. Muốn mang dữ liệu từ Cloudflare về, xuất ra file rồi nạp vào **trước khi chạy lần đầu**:

   ```sh
   npx wrangler d1 export DB --remote --output site.sql
   mkdir -p data && sqlite3 data/site.db < site.sql
   ```

3. Chạy `npm start` dưới systemd hoặc pm2, đặt sau Nginx hoặc Caddy có HTTPS. Proxy phải giữ nguyên header `Host` và gửi `X-Forwarded-For`.

Sao lưu chỉ cần chép thư mục `data/`.

## Mã nguồn

| Đường dẫn | Nội dung |
| --- | --- |
| `src/app.js` | Các địa chỉ web và API, dùng chung cho Cloudflare và VPS |
| `src/worker.js`, `src/node/` | Điểm vào riêng cho Cloudflare và cho Node |
| `src/store.js`, `migrations/` | Dữ liệu (Cloudflare D1 hoặc SQLite) |
| `src/schema.js` | Kiểm tra nội dung trước khi lưu |
| `src/render/` | Dựng HTML phía server |
| `public/js/pipeline/` | Hình 3D: `parts.js` chi tiết ống, `route.js` đường đi, `materials.js` chất liệu và nước |
| `public/admin/` | Trang quản trị |
| `seed/content.json` | Nội dung mẫu ban đầu |

`public/vendor/three.js` là bản Three.js rút gọn. Muốn dùng thêm thành phần thì sửa `tools/three-entry.js` rồi chạy `npm run build:three`.
