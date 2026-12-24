// Chạy trước khi trang vẽ lần đầu, nên phải nhỏ và không dùng module.
// Màn mở đầu chỉ chạy một lần mỗi phiên. Không chạy khi khách vào thẳng một mục (#ong-ppr)
// hoặc khi trang nằm trong khung xem trước của trang quản trị.
(function () {
  var root = document.documentElement;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  root.classList.add('motion');
  try {
    if (self !== top || location.hash || sessionStorage.getItem('da-xem-mo-dau')) return;
    sessionStorage.setItem('da-xem-mo-dau', '1');
    root.classList.add('intro');
  } catch (error) {
    // Trình duyệt chặn lưu trữ: bỏ màn mở đầu để khỏi lặp lại mỗi lần tải trang.
  }
})();
