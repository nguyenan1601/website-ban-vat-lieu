#!/usr/bin/env bash
# Dựng cả bộ Docker rồi kiểm tra như một khách thật. Xóa sạch dữ liệu thử khi xong.
# Đừng chạy trên VPS đang phục vụ khách: script cần cổng 80 và 443.
set -euo pipefail
cd "$(dirname "$0")/.."

export COMPOSE_PROJECT_NAME=vat-lieu-test ADMIN_PASSWORD=mat-khau-thu-docker SITE_ADDRESS=:80
dir=$(mktemp -d)
step() { echo "== $*"; current="$*"; }
finish() {
  code=$?
  if [ $code -ne 0 ]; then
    detail=$(docker compose logs --no-color --tail 25 2>&1 | tr '\n' '~' | sed 's/~/%0A/g')
    echo "::error title=Docker hỏng ở bước: $current::$detail"
  fi
  docker compose down --volumes --timeout 5 >/dev/null 2>&1 || true
  rm -rf "$dir"
  exit $code
}
trap finish EXIT

has() { # $1: chuỗi cần có, còn lại: tham số cho curl
  local want=$1; shift
  curl -fsSk -o "$dir/page" "$@"
  grep -q "$want" "$dir/page"
}

login() { # $1: địa chỉ gốc, in ra header trả về
  curl -skS -D - -o /dev/null -c "$dir/cookies" -H "Origin: $1" -H 'Content-Type: application/json' \
    -d "{\"username\":\"admin\",\"password\":\"$ADMIN_PASSWORD\"}" "$1/api/admin/login"
}

step 'build image'
docker compose build

step 'nạp dữ liệu từ Cloudflare trước lần chạy đầu'
{ cat migrations/0001_init.sql; echo "INSERT INTO quotes (id, created_at, data) VALUES ('q1', '2026-01-01T00:00:00Z', '{\"name\":\"Khách cũ\",\"phone\":\"0900000000\",\"items\":[],\"total\":0}');"; } > "$dir/site.sql"
docker compose run --rm -T --no-deps web node src/node/import.js < "$dir/site.sql"

step 'không ghi đè dữ liệu đang có'
if docker compose run --rm -T --no-deps web node src/node/import.js < "$dir/site.sql"; then exit 1; fi

step 'khởi động và chờ sẵn sàng'
docker compose up -d --wait --wait-timeout 90

step 'website chạy bằng tài khoản thường'
[ "$(docker compose exec -T web id -un)" = node ]

step 'trang chủ và file tĩnh qua cổng 80'
has 'APEC Technology' http://localhost/
has 'Quản trị website' http://localhost/admin/
curl -fsS -o /dev/null http://localhost/img/apec/cut.webp

step 'đăng nhập bằng HTTP khi chưa có tên miền'
login http://localhost > "$dir/http"
grep -q '^HTTP/1.1 200' "$dir/http"
if grep -Eqi '^set-cookie:.*; secure' "$dir/http"; then exit 1; fi

step 'dữ liệu đã nạp hiện trong trang quản trị'
has 'Khách cũ' -b "$dir/cookies" http://localhost/api/admin/quotes

step 'khách gửi yêu cầu báo giá'
curl -fsS -H 'Content-Type: application/json' -d '{"name":"Khách mới","phone":"0900000001","items":[{"type":"product","id":"ap01-20","qty":20}]}' http://localhost/api/quotes >/dev/null

step 'dừng êm, không bị buộc tắt'
docker compose stop --timeout 8 web
[ "$(docker inspect -f '{{.State.ExitCode}}' "$(docker compose ps -aq web)")" = 0 ]

step 'sao lưu theo lệnh trong README'
docker compose cp web:/app/data "$dir/sao-luu"
[ -s "$dir/sao-luu/site.db" ]

step 'dữ liệu còn nguyên sau khi xóa và dựng lại, chuyển sang HTTPS'
docker compose down
export SITE_ADDRESS=localhost
docker compose up -d --wait --wait-timeout 90
for _ in $(seq 20); do curl -skf -o /dev/null https://localhost/ && break; sleep 1; done
login https://localhost > "$dir/https"
grep -Eq '^HTTP/[0-9.]+ 200' "$dir/https"
grep -Eqi '^set-cookie:.*; secure' "$dir/https"
has 'Khách cũ' -b "$dir/cookies" https://localhost/api/admin/quotes
grep -q 'Khách mới' "$dir/page"

echo 'Tất cả đều đạt.'
