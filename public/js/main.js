import { startPreferences, t } from './preferences.js';
import { startMotion } from './motion.js';
import { startShop } from './shop.js';

const root = document.documentElement;
const data = JSON.parse(document.getElementById('site-data').textContent);
startPreferences();
const shop = startShop(data);

const showcase = document.querySelector('.showcase');
if (showcase) {
  const photos = [...showcase.querySelectorAll('img')];
  const canvas = showcase.querySelector('canvas');
  const toggle = showcase.querySelector('[data-photo]');
  const hint = showcase.querySelector('.viewer-tools span');
  let slide = 0;
  let showModel;
  function update() {
    photos.forEach((photo, index) => { photo.hidden = index !== slide || !canvas.hidden; });
    showcase.querySelector('strong').textContent = photos[slide].alt;
    showcase.querySelector('small').textContent = `0${slide + 1} / 0${photos.length}`;
    toggle.textContent = t(canvas.hidden ? 'Xem 3D' : 'Xem ảnh thật');
    hint.textContent = t(canvas.hidden ? 'Ảnh sản phẩm' : '3D minh họa · Kéo để xoay');
    if (!canvas.hidden) showModel?.(slide);
  }
  document.addEventListener('localechange', update);
  for (const button of showcase.querySelectorAll('[data-slide]')) {
    button.addEventListener('click', () => {
      slide = (slide + Number(button.dataset.slide) + photos.length) % photos.length;
      update();
    });
  }
  toggle.addEventListener('click', () => {
    canvas.hidden = !canvas.hidden;
    update();
  });
  function usePhotos() {
    canvas.hidden = true;
    showcase.querySelector('.viewer-tools').hidden = true;
    update();
  }
  canvas.addEventListener('webglcontextlost', usePhotos);
  import('./showcase.js').then(({ createViewer }) => {
    showModel = createViewer(canvas);
    if (!showModel) return;
    showcase.querySelector('.viewer-tools').hidden = false;
    canvas.hidden = false;
    update();
  }).catch(usePhotos);
}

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
  });
  shop.onSize(pipeline.setSize);
  if (!intro) endIntro();
}

// Phần 3D tải lâu thì các hiệu ứng còn lại không chờ nó.
const fallback = setTimeout(endIntro, Math.max(0, COVER_OPENS - performance.now()));
if (!root.classList.contains('intro')) endIntro();
if (document.getElementById('pipes') && hasWebGL()) {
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
