// Chạy trước khi trang vẽ lần đầu, nên phải nhỏ và không dùng module.
(function () {
  var root = document.documentElement;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  root.classList.add('motion');
})();
