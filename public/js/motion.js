// Hiệu ứng ngoài phần 3D. Mọi thứ ở đây tự tắt khi người xem chọn giảm chuyển động.
const root = document.documentElement;
const lively = () => root.classList.contains('motion') && !matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---------- Chữ và khối nội dung hiện ra khi cuộn tới ----------
const HEADINGS = 'h1, h2';
const BLOCKS = '.hero-copy > :not(h1), .line-copy > :not(h2, .picker), .picker .quote-row, .shop-head .lead, .filters, .faq details, .contact-copy > :not(h2)';
const POPS = '.size';

function revealOnScroll(alreadyVisible) {
  const watch = (elements, className, margin) => {
    const observer = new IntersectionObserver(
      (entries) => {
        for (const { isIntersecting, target } of entries) {
          if (!isIntersecting) continue;
          observer.unobserve(target);
          target.classList.add('shown');
          // Gỡ lớp hiệu ứng khi xong để không ảnh hưởng bố cục về sau.
          target.addEventListener('animationend', (e) => e.target === target && target.classList.remove(className, 'shown'));
        }
      },
      { rootMargin: `0px 0px ${margin} 0px` },
    );
    for (const element of elements) {
      if (alreadyVisible && element.getBoundingClientRect().top < innerHeight) continue;
      element.classList.add(className);
      element.style.setProperty('--i', [...element.parentElement.children].indexOf(element));
      observer.observe(element);
    }
  };
  watch(document.querySelectorAll(HEADINGS), 'fill', '-14%');
  watch(document.querySelectorAll(BLOCKS), 'flow-in', '-8%');
  watch(document.querySelectorAll(POPS), 'pop', '-8%');
  watch(document.querySelectorAll('.item'), 'drop', '-4%');
}

// ---------- Mép nước giữa các vùng màu ----------
const EDGE = 72;

function waterline(width, level, swell, time) {
  const step = 60;
  let d = `M0 ${EDGE}`;
  let previous;
  for (let x = 0; x <= width + step; x += step) {
    const wave = Math.sin(x * 0.0085 + time * 1.5) * 0.6 + Math.sin(x * 0.019 - time * 2.1) * 0.4;
    const y = EDGE - level - wave * swell;
    if (!previous) d += `L${x} ${y.toFixed(1)}`;
    else d += `C${previous.x + step / 2} ${previous.y.toFixed(1)} ${x - step / 2} ${y.toFixed(1)} ${x} ${y.toFixed(1)}`;
    previous = { x, y };
  }
  return `${d}V${EDGE}Z`;
}

function waterEdges() {
  const visible = new Set();
  const observer = new IntersectionObserver((entries) => {
    for (const { target, isIntersecting } of entries) visible[isIntersecting ? 'add' : 'delete'](target);
    if (visible.size && !running) requestAnimationFrame(frame);
  });
  for (const section of document.querySelectorAll('.line, .shop, .contact, .pool')) {
    const edge = document.createElement('i');
    edge.className = 'edge';
    edge.setAttribute('aria-hidden', 'true');
    section.prepend(edge);
    observer.observe(edge);
  }

  let running = false;
  let energy = 0;
  let lastY = scrollY;
  let lastTime = 0;
  function frame(now) {
    running = visible.size > 0;
    if (!running) return;
    requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;
    // Cuộn càng nhanh sóng càng cao, rồi lặng dần.
    energy += Math.min(26, Math.abs(scrollY - lastY) * 0.45);
    energy = Math.min(26, energy * Math.exp(-dt * 2.6));
    lastY = scrollY;
    const swell = 5 + energy;
    const path = `path("${waterline(root.clientWidth, swell + 2, swell, now / 1000)}")`;
    for (const edge of visible) edge.style.clipPath = path;
  }
}

// ---------- Chuyển cảnh: nước tràn qua màn hình rồi rút đi ở mục mới ----------
function floodNavigation() {
  const flood = document.createElement('div');
  flood.className = 'flood';
  flood.setAttribute('aria-hidden', 'true');
  flood.append(document.createElement('i'), document.createElement('i'));
  document.body.append(flood);
  const [lead, body] = flood.children;
  let busy = false;

  const sweep = (from, to, easing) =>
    Promise.all(
      [lead, body].map((layer, i) => {
        // Lớp nước sáng đi trước khi dâng lên, và đi sau khi rút.
        const delay = from > 0 ? i * 100 : (1 - i) * 100;
        return layer.animate({ transform: [`translateY(${from}%)`, `translateY(${to}%)`] }, { duration: 480, delay, easing, fill: 'both' }).finished;
      }),
    );

  document.addEventListener('click', async (event) => {
    const link = event.target.closest('a[href^="#"]');
    if (!link || link.classList.contains('skip') || event.defaultPrevented || event.button || event.ctrlKey || event.metaKey || event.shiftKey) return;
    const target = document.getElementById(link.hash.slice(1));
    if (!target || busy || !lively()) return;
    if (Math.abs(target.getBoundingClientRect().top) < innerHeight * 1.1) return; // gần thì cuộn mượt là đủ
    event.preventDefault();
    busy = true;
    body.style.background = getComputedStyle(target).getPropertyValue('--bg') || getComputedStyle(root).backgroundColor;
    flood.classList.add('on');
    try {
      await sweep(125, 0, 'cubic-bezier(.5, 0, .3, 1)');
      if (self === top) history.pushState(null, '', link.hash); // khung xem trước không có địa chỉ riêng
      target.tabIndex = -1;
      target.focus({ preventScroll: true });
      target.scrollIntoView({ behavior: 'instant', block: 'start' });
      await new Promise((done) => setTimeout(done, 40));
      await sweep(0, -125, 'cubic-bezier(.6, 0, .3, 1)');
    } finally {
      flood.classList.remove('on');
      busy = false;
    }
  });
}

// ---------- Ảnh phụ kiện nghiêng theo con trỏ ----------
function tiltPhotos() {
  if (!matchMedia('(hover: hover) and (pointer: fine)').matches) return;
  for (const photo of document.querySelectorAll('.item-photo')) {
    photo.addEventListener('pointermove', (event) => {
      const box = photo.getBoundingClientRect();
      const x = (event.clientX - box.left) / box.width - 0.5;
      const y = (event.clientY - box.top) / box.height - 0.5;
      photo.style.transform = `perspective(700px) rotateX(${(-y * 14).toFixed(1)}deg) rotateY(${(x * 14).toFixed(1)}deg) scale(1.03)`;
    });
    photo.addEventListener('pointerleave', () => {
      photo.style.transform = '';
    });
  }
}

// Giọt nước bay từ nút vừa bấm lên số đếm của danh sách báo giá.
export function dropIntoCart(button) {
  if (!lively()) return;
  const badge = [...document.querySelectorAll('[data-count]')].find((b) => b.offsetParent);
  if (!badge) return;
  const from = button.getBoundingClientRect();
  const to = badge.getBoundingClientRect();
  const start = { x: from.left + from.width / 2, y: from.top + from.height / 2 };
  const end = { x: to.left + to.width / 2, y: to.top + to.height / 2 };
  const peak = Math.min(start.y, end.y) - 60;
  const drop = document.createElement('i');
  drop.className = 'cart-drop';
  document.body.append(drop);
  const frames = Array.from({ length: 13 }, (_, i) => {
    const t = i / 12;
    const x = start.x + (end.x - start.x) * t;
    const y = (1 - t) ** 2 * start.y + 2 * (1 - t) * t * peak + t ** 2 * end.y;
    return { transform: `translate(${x}px, ${y}px) scale(${1.1 - t * 0.6})` };
  });
  drop.animate(frames, { duration: 680, easing: 'cubic-bezier(.45, .05, .7, .6)' }).finished.finally(() => {
    drop.remove();
    badge.animate({ transform: ['scale(1)', 'scale(1.35)', 'scale(.9)', 'scale(1)'] }, { duration: 420, easing: 'ease-out' });
  });
}

// Khi lọc phụ kiện, các món còn lại trượt về chỗ mới thay vì nhảy.
export function rearrange(items, change) {
  if (!lively()) return change();
  // Chỉ món đang thấy trên màn hình mới trượt; món còn lại hiện ra ngay tại chỗ.
  const boxes = items.filter((i) => !i.hidden).map((i) => [i, i.getBoundingClientRect()]);
  const before = new Map(boxes.filter(([, box]) => box.top < innerHeight && box.bottom > 0));
  for (const item of items) item.classList.remove('drop', 'shown');
  change();
  items.filter((i) => !i.hidden).forEach((item, index) => {
    const old = before.get(item);
    const now = item.getBoundingClientRect();
    if (now.top > innerHeight * 1.5) return;
    const frames = old
      ? { transform: [`translate(${old.left - now.left}px, ${old.top - now.top}px)`, 'none'] }
      : { transform: ['translateY(40px) scale(.86)', 'none'], opacity: [0, 1] };
    item.animate(frames, { duration: 520, delay: old ? 0 : index * 30, easing: 'cubic-bezier(.2, .9, .25, 1)', fill: 'backwards' });
  });
}

// ---------- Chuyển trang dự phòng khi trình duyệt chưa hỗ trợ @view-transition ----------
function routeRank(pathname) {
  const path = pathname.replace(/\/+$/, '') || '/';
  if (path === '/') return 0;
  if (path === '/phu-kien') return 1;
  if (path.startsWith('/phu-kien/')) return 1.5;
  if (path === '/thi-cong') return 2;
  if (path === '/hoi-dap') return 3;
  if (path === '/bao-gia') return 4;
  return -1;
}

function pageTransitions() {
  let leaving = false;
  addEventListener('pageshow', (event) => {
    leaving = false;
    if (event.persisted || root.classList.contains('page-leave')) {
      root.classList.remove('page-leave', 'page-enter');
      delete root.dataset.navDir;
    }
  });

  if (root.classList.contains('page-enter')) {
    const main = document.querySelector('main');
    const done = () => {
      root.classList.remove('page-enter');
      delete root.dataset.navDir;
    };
    main?.addEventListener('animationend', (e) => e.target === main && done(), { once: true });
    setTimeout(done, 420);
  }

  // Trình duyệt có Cross-Document View Transitions tự xử lý qua @view-transition trong CSS.
  if ('onpagereveal' in window) return;

  document.addEventListener('click', (event) => {
    const link = event.target.closest('a[href]');
    if (
      !link ||
      leaving ||
      event.defaultPrevented ||
      event.button ||
      event.ctrlKey ||
      event.metaKey ||
      event.shiftKey ||
      event.altKey ||
      link.target ||
      link.hasAttribute('download') ||
      !lively()
    ) return;
    let url;
    try {
      url = new URL(link.href, location.href);
    } catch {
      return;
    }
    if (url.origin !== location.origin) return;
    if (url.pathname.startsWith('/admin') || url.pathname.startsWith('/api/')) return;
    // Cùng trang và chỉ đổi neo (#) thì để cuộn mượt hoặc floodNavigation xử lý.
    if (url.pathname === location.pathname && url.search === location.search) return;

    event.preventDefault();
    leaving = true;
    const from = routeRank(location.pathname);
    const to = routeRank(url.pathname);
    const dir = from >= 0 && to >= 0 && from !== to ? (to > from ? 'forward' : 'back') : 'fade';
    if (dir === 'forward' || dir === 'back') root.dataset.navDir = dir;
    try {
      sessionStorage.setItem('page-nav', `${dir}:${Date.now()}`);
    } catch {
      // Storage may be disabled.
    }
    root.classList.add('page-leave');
    setTimeout(() => location.assign(url.href), 170);
  });
}

export function startMotion({ alreadyVisible }) {
  if (!lively()) return;
  revealOnScroll(alreadyVisible);
  if (document.querySelector(".pipes")) {
    waterEdges();
    floodNavigation();
  }
  tiltPhotos();
  pageTransitions();
}
