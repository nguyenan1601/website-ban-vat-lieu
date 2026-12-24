import { startShop } from './shop.js';

const data = JSON.parse(document.getElementById('site-data').textContent);
const shop = startShop(data);

function hasWebGL() {
  try {
    return Boolean(document.createElement('canvas').getContext('webgl2'));
  } catch {
    return false;
  }
}

async function startPipes() {
  const { startPipeline } = await import('./pipeline/index.js');
  const button = document.querySelector('[data-valve]');
  const label = document.querySelector('[data-valve-label]');
  const pipeline = startPipeline({
    canvas: document.getElementById('pipes'),
    data,
    sizes: shop.selectedSizes(),
    onValve(open) {
      button.setAttribute('aria-pressed', String(open));
      label.textContent = open ? 'Đóng van' : 'Mở van';
    },
  });
  button.hidden = false;
  button.addEventListener('click', pipeline.toggleValve);
  shop.onSize(pipeline.setSize);
}

if (hasWebGL()) {
  startPipes().catch((error) => {
    console.error(error);
    document.documentElement.classList.add('no-3d');
  });
} else {
  document.documentElement.classList.add('no-3d');
}
