import * as T from '../vendor/three.js';
import { collarGeometry, mesh, pipeGeometry } from './pipeline/parts.js';
import { studioEnvironment } from './pipeline/materials.js';

// Dựng hai nửa đối xứng. Các cung tròn tiếp tuyến với đoạn thẳng ở đầu nong.
function fitting(index, pvc, inside, trim, print) {
  const model = new T.Group();
  const offset = index === 2;
  const radius = offset ? 1.42 : 2.5;
  const turn = [Math.PI / 4, Math.PI / 6, Math.PI / 3][index];
  const r = offset ? 0.42 : 0.57;
  const length = offset ? 0.85 : 1.55;
  const rise = radius * (1 - Math.cos(turn));
  for (const side of [-1, 1]) {
    const half = new T.Group();
    half.scale.x = side;
    model.add(half);
    const arc = new T.TorusGeometry(radius, r, 40, 48, turn);
    const bend = mesh(arc, pvc);
    bend.rotation.z = Math.PI / 2 - turn;
    bend.position.y = -radius;
    half.add(bend);
    const reach = radius * Math.sin(turn);
    const lining = mesh(new T.TorusGeometry(radius, r * 0.86, 32, 44, turn), inside);
    lining.rotation.copy(bend.rotation);
    lining.position.copy(bend.position);
    half.add(lining);
    if (offset) {
      for (const part of [bend, lining]) {
        const back = part.clone();
        back.rotation.z = -Math.PI / 2 - turn;
        back.position.set(2 * reach, radius - 2 * rise, 0);
        half.add(back);
      }
    }
    const end = new T.Group();
    end.position.set(offset ? 2 * reach : reach, offset ? -2 * rise : -rise, 0);
    end.rotation.z = -Math.PI / 2 - (offset ? 0 : turn);
    half.add(end);
    const sleeve = 2.1 * r;
    const lip = length + sleeve;
    for (const [geometry, material, y] of [
      [pipeGeometry(r, length), pvc, length / 2],
      [collarGeometry(r * 1.17, sleeve, { inner: r }), pvc, length + sleeve / 2],
      [collarGeometry(r * 1.19, r * 0.085, { inner: r }), trim, length + r * 0.32],
      [collarGeometry(r * 1.19, r * 0.18, { inner: r }), pvc, lip - r * 0.2],
      [pipeGeometry(r, sleeve), inside, length + sleeve / 2],
      [pipeGeometry(r * 0.86, length), inside, length / 2],
      [new T.RingGeometry(r * 0.86, r, 48), inside, length],
    ]) {
      const part = mesh(geometry, material);
      if (geometry.type === 'RingGeometry') part.rotation.x = -Math.PI / 2;
      part.position.y = y;
      end.add(part);
    }
    if (side === 1) {
      const stamp = mesh(new T.CylinderGeometry(r * 1.174, r * 1.174, r * 1.23, 36, 1, true, -0.55, 0.65), print);
      stamp.position.y = length + 1.14 * r;
      end.add(stamp);
    }
    half.position.y = offset ? rise : (rise + lip * Math.sin(turn)) / 2;
  }
  return model;
}

export function createViewer(canvas) {
  const context = canvas.getContext('webgl2', { alpha: true, antialias: true });
  if (!context) return null;
  const renderer = new T.WebGLRenderer({ canvas, context, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.toneMapping = T.NeutralToneMapping;
  const camera = new T.PerspectiveCamera(32, 1, 0.1, 60);
  const scene = new T.Scene();
  scene.environment = studioEnvironment(renderer);
  scene.environmentIntensity = 0.78;
  const light = new T.DirectionalLight(0xffffff, 2.15);
  light.position.set(-3.8, 7, 4.5);
  const rim = new T.DirectionalLight(0x9fb8d4, 2.25);
  rim.position.set(4.5, 1.5, -3.5);
  const fill = new T.DirectionalLight(0x7c8fa6, 0.55);
  fill.position.set(0, -5.5, 2);
  scene.add(light, rim, fill);
  const pvc = new T.MeshStandardMaterial({ color: 0xf6f6f3, roughness: 0.24, metalness: 0.03 });
  const inside = new T.MeshStandardMaterial({ color: 0x192330, side: T.DoubleSide, roughness: 0.76 });
  const trim = new T.MeshStandardMaterial({ color: 0xc8963e, metalness: 0.85, roughness: 0.24 });
  const label = document.createElement('canvas');
  label.width = 128;
  label.height = 256;
  const ink = label.getContext('2d');
  ink.translate(64, 128);
  ink.rotate(-Math.PI / 2);
  ink.fillStyle = '#fff';
  ink.font = '900 84px Arial';
  ink.textAlign = 'center';
  ink.fillText('APEC', 0, 30);
  const print = new T.MeshBasicMaterial({ map: new T.CanvasTexture(label), color: 0x0a4264, transparent: true });
  const models = [0, 1, 2].map((index) => fitting(index, pvc, inside, trim, print));
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let model, frame, drag;
  let yaw, pitch, start;

  function render(now) {
    if (canvas.hidden || !model) return;
    const t = reduced.matches ? 1 : Math.min(1, (now - start) / 950);
    const remaining = (1 - t) ** 3;
    model.rotation.set(pitch, yaw + remaining * 0.8, -0.36 + remaining * 0.28);
    // Thu nhỏ khi đầu ống quay lên trên hoặc xuống dưới để tránh cắt mép.
    const vertical = Math.abs(Math.sin(pitch) * Math.sin(yaw));
    model.scale.setScalar(1 - Math.max(0, vertical - 0.25) * 0.5);
    renderer.render(scene, camera);
    if (t < 1) frame = requestAnimationFrame(render);
  }
  function draw() {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(render);
  }
  function resize() {
    const { clientWidth: width, clientHeight: height } = canvas;
    if (!width || !height) return;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.position.z = Math.max(10, 18 / camera.aspect);
    camera.updateProjectionMatrix();
    draw();
  }
  new ResizeObserver(resize).observe(canvas);
  canvas.addEventListener('pointerdown', (event) => {
    if (!event.isPrimary) return;
    canvas.setPointerCapture(event.pointerId);
    drag = { x: event.clientX, y: event.clientY, pitch, yaw };
  });
  canvas.addEventListener('lostpointercapture', () => { drag = null; });
  canvas.addEventListener('pointermove', (event) => {
    if (!drag || !event.isPrimary) return;
    yaw = drag.yaw + (event.clientX - drag.x) * 0.012;
    pitch = drag.pitch + (event.clientY - drag.y) * 0.012;
    draw();
  });
  canvas.addEventListener('keydown', (event) => {
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) return;
    event.preventDefault();
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') yaw += event.key === 'ArrowLeft' ? -0.2 : 0.2;
    else pitch += event.key === 'ArrowUp' ? -0.2 : 0.2;
    draw();
  });
  return (index) => {
    if (model) scene.remove(model);
    model = models[index];
    scene.add(model);
    pitch = -0.45;
    yaw = -0.56;
    start = performance.now();
    resize();
  };
}
