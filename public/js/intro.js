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

  function routeRank(url) {
    try {
      var path = new URL(url, location.href).pathname.replace(/\/+$/, '') || '/';
      if (path === '/') return 0;
      if (path === '/phu-kien') return 1;
      if (path.indexOf('/phu-kien/') === 0) return 1.5;
      if (path === '/thi-cong') return 2;
      if (path === '/hoi-dap') return 3;
      if (path === '/bao-gia') return 4;
    } catch {
      // Ignore malformed URLs.
    }
    return -1;
  }

  function navDirection(fromUrl, toUrl) {
    var from = routeRank(fromUrl);
    var to = routeRank(toUrl);
    if (from < 0 || to < 0 || from === to) return '';
    return to > from ? 'forward' : 'back';
  }

  if ('onpagereveal' in window) {
    addEventListener('pageswap', function (event) {
      if (!event.viewTransition || !event.activation || !event.activation.from || !event.activation.entry) return;
      var dir = navDirection(event.activation.from.url, event.activation.entry.url);
      if (dir) root.dataset.navDir = dir;
      else delete root.dataset.navDir;
    });
    addEventListener('pagereveal', function (event) {
      if (!event.viewTransition) return;
      var act = window.navigation && window.navigation.activation;
      var dir = act && act.from && act.entry ? navDirection(act.from.url, act.entry.url) : '';
      if (dir) root.dataset.navDir = dir;
      else delete root.dataset.navDir;
      event.viewTransition.finished.finally(function () {
        delete root.dataset.navDir;
      });
    });
  } else {
    try {
      var raw = sessionStorage.getItem('page-nav');
      sessionStorage.removeItem('page-nav');
      if (raw) {
        var parts = raw.split(':');
        if (Date.now() - Number(parts[1]) < 4000) {
          if (parts[0] === 'forward' || parts[0] === 'back') root.dataset.navDir = parts[0];
          root.classList.add('page-enter');
        }
      }
    } catch {
      // Storage may be disabled.
    }
  }
})();
