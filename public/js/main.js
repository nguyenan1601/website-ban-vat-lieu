import { startMotion } from './motion.js';
import { startShop } from './shop.js';

const root = document.documentElement;
const data = JSON.parse(document.getElementById('site-data').textContent);
const shop = startShop(data);

function hasWebGL() {
  try {
    return Boolean(document.createElement('canvas').getContext('webgl2'));
  } catch {
    return false;
  }
}

const COVER_OPENS = 3000; // khớp với thời gian tự mở của tấm che trong motion.css

let introEnded = false;
function endIntro() {
  if (introEnded) return;
  introEnded = true;
  // Chữ khách đã nhìn thấy rồi thì để yên, không ẩn đi để diễn lại.
  const alreadyVisible = !root.classList.contains('intro') || (performance.now() >= COVER_OPENS && !root.classList.contains('flying'));
  root.classList.remove('intro');
  startMotion({ alreadyVisible });
}

async function startPipes() {
  const { startPipeline } = await import('./pipeline/index.js');
  const button = document.querySelector('[data-valve]');
  const label = document.querySelector('[data-valve-label]');
  // Mạng chậm thì bỏ màn mở đầu: tấm che đã tự mở và khách đang đọc trang rồi.
  const intro = root.classList.contains('intro') && performance.now() < 2200;
  if (intro) {
    clearTimeout(fallback);
    root.classList.add('boarding'); // máy yếu dựng cảnh lâu: giữ tấm che tới khung hình đầu tiên
  }
  const pipeline = startPipeline({
    canvas: document.getElementById('pipes'),
    data,
    sizes: shop.selectedSizes(),
    intro,
    onIntro(stage) {
      root.classList.remove('boarding');
      root.classList.toggle('flying', stage !== 'done');
      if (stage !== 'flying') endIntro();
    },
    onValve(open) {
      button.setAttribute('aria-pressed', String(open));
      label.textContent = open ? 'Đóng van' : 'Mở van';
    },
  });
  button.hidden = false;
  button.addEventListener('click', pipeline.toggleValve);
  shop.onSize(pipeline.setSize);
  if (!intro) endIntro();
}

// Phần 3D tải lâu thì các hiệu ứng còn lại không chờ nó.
const fallback = setTimeout(endIntro, Math.max(0, COVER_OPENS - performance.now()));
if (!root.classList.contains('intro')) endIntro();
if (hasWebGL()) {
  startPipes().catch((error) => {
    console.error(error);
    root.classList.remove('boarding', 'flying');
    root.classList.add('no-3d');
    endIntro();
  });
} else {
  root.classList.add('no-3d');
  endIntro();
}
