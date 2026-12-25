// Chạy trước khi trang vẽ lần đầu, nên phải nhỏ và không dùng module.
(function () {
  var root = document.documentElement;
  try {
    root.classList.toggle('dark', localStorage.getItem('theme') === 'dark');
    if (localStorage.getItem('language') === 'en') root.lang = 'en';
  } catch {
    // Storage may be disabled.
  }
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  root.classList.add('motion');
})();
