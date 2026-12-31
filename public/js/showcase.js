import * as T from '../vendor/three.js';
import { studioEnvironment } from './pipeline/materials.js';

// Các tỷ lệ đo từ ảnh sản phẩm, lấy đường kính ống thẳng làm đơn vị.
// Độ dài hai nhánh tính từ mép ngoài của đầu nong.
const layouts = [
  { radius: 4.4, turn: Math.PI / 4, lead: .06, roll: Math.PI / 4,
    lengths: [8.45, 8.45] },
  { radius: 4.45, turn: Math.PI / 6, lead: 1.05, roll: -Math.PI / 3,
    lengths: [8.5, 8.45] },
  { radius: 2.3, turn: .84, lead: .42, roll: 0,
    lengths: [8.5, 8.5] },
];

function bendPath({ radius, turn }, offset) {
  const path = [];
  // Mỗi nửa ống tránh bắt đầu bằng một đoạn thẳng ở đáy, rồi hai cung ngược chiều.
  const flat = offset ? .93 : 0;
  if (flat) path.push([0, 0, 0]);
  const steps = 32;
  for (let i = 0; i <= steps; i++) {
    const a = turn * i / steps;
    path.push([flat + radius * Math.sin(a), radius * (Math.cos(a) - 1), a]);
  }
  if (offset) {
    const [x, y] = path.at(-1);
    for (let i = steps - 1; i >= 0; i--) {
      const [px, py, a] = path[i + 1];
      path.push([2 * x - px, 2 * y - py, a]);
    }
  }
  return path;
}

// Mỗi hàng là [khoảng cách từ vai nong, bán kính, độ sáng].
// Khe hẹp dưới mép nong tạo bóng trên đoạn ống lắp vào.
const joint = [
  [0, .5, .94], [.04, .502, .92], [.10, .53, 1], [.16, .552, 1],
  [.22, .555, 1], [1.025, .555, 1], [1.045, .553, 1], [1.05, .546, 1],
  [1.05, .508, .84], [1.04, .501, .38], [1.04, .5, .21],
  [1.067, .5, .48], [1.11, .5, .81], [1.22, .5, .94],
];
const mouth = [
  [-.055, .5, .96], [-.008, .5, .96], [0, .494, 1], [0, .44, 1],
  [-.006, .434, .87], [-.04, .434, .72], [-.16, .434, .48],
  [-.42, .434, .24], [-.95, .434, .05], [-2, .434, .008],
];

function fitting(index, materials, lengthPercent) {
  const layout = layouts[index];
  const offset = index === 2;
  const arc = bendPath(layout, offset);
  const [x, y, angle] = arc.at(-1);
  const along = d => [x + d * Math.cos(angle), y - d * Math.sin(angle), angle];
  const model = new T.Group();
  const outline = [];
  const segments = 48;

  function halfGeometry(length) {
    const end = layout.lead + 1.05 + length;
    const profile = [
      ...arc.map(point => [...point, .5, 1]),
      ...joint.map(([d, r, light]) => [...along(layout.lead + d), r, light]),
      ...mouth.map(([d, r, light]) => [...along(end + d), r, light]),
      ...arc.slice().reverse().map(point => [...point, .434, .006]),
    ];
    const positions = [], colors = [], indices = [];
    for (const [cx, cy, a, radius, light] of profile) {
      const base = positions.length / 3;
      for (let j = 0; j < segments; j++) {
        const theta = j * 2 * Math.PI / segments;
        const normal = Math.cos(theta);
        const radial = radius * normal;
        positions.push(cx + radial * Math.sin(a), cy + radial * Math.cos(a), radius * Math.sin(theta));
        colors.push(light, light, light);
        if (!base) continue;
        const u = base + j, v = base + (j + 1) % segments;
        indices.push(u - segments, v - segments, u, u, v - segments, v);
      }
    }
    const geometry = new T.BufferGeometry();
    geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
    geometry.setIndex(indices);
    const innerStart = (arc.length + joint.length + 3) * segments * 6;
    geometry.addGroup(0, innerStart, 0);
    geometry.addGroup(innerStart, indices.length - innerStart, 1);
    geometry.computeVertexNormals();
    const normals = geometry.getAttribute('normal');
    for (let j = 0; j < segments; j++) {
      normals.setX(j, 0);
      normals.setX(normals.count - 1 - j, 0);
    }
    geometry.normalizeNormals();
    return geometry;
  }

  const [left, right] = layout.lengths.map(length => length * lengthPercent / 100);
  const center = -(y - (layout.lead + 1.05 + Math.max(left, right)) * Math.sin(angle)) / 2;
  const leftGeometry = halfGeometry(left);
  const rightGeometry = left === right ? leftGeometry : halfGeometry(right);
  for (const side of [-1, 1]) {
    const half = new T.Mesh(side === 1 ? rightGeometry : leftGeometry, materials);
    half.scale.set(side, offset ? -1 : 1, 1);
    half.position.y = half.scale.y * center;
    model.add(half);
    half.updateMatrix();
    // Lấy mẫu các vòng ngoài để giữ ống trong khung khi xoay.
    const vertices = half.geometry.getAttribute('position');
    for (let i = 0; i < half.geometry.groups[0].count / 6; i += 6) {
      outline.push(new T.Vector3().fromBufferAttribute(vertices, i).applyMatrix4(half.matrix));
    }
  }
  model.userData = { outline, roll: layout.roll };
  return model;
}

export function createViewer(canvas) {
  const context = canvas.getContext('webgl2', { alpha: true, antialias: true });
  if (!context) return null;
  const renderer = new T.WebGLRenderer({ canvas, context, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.toneMapping = T.NeutralToneMapping;
  const camera = new T.PerspectiveCamera(9, 1, 0.1, 500);
  const scene = new T.Scene();
  scene.environment = studioEnvironment(renderer, { stripLight: true });
  scene.environmentIntensity = 0.43;
  const light = new T.DirectionalLight(0xfffaf4, 1.87);
  light.position.set(-3.8, 7, 4.5);
  const rim = new T.DirectionalLight(0xb4d7ff, 2.5);
  rim.position.set(4.5, 1.5, -3.5);
  const fill = new T.DirectionalLight(0x7797c2, 0.34);
  fill.position.set(0, -5.5, 2);
  scene.add(light, rim, fill);
  const pvc = new T.MeshStandardMaterial({
    color: 0xe4ddcf, roughness: 0.29, vertexColors: true,
  });
  const bore = new T.MeshStandardMaterial({
    color: 0xa1a5ab, roughness: .85, vertexColors: true, envMapIntensity: .12,
  });
  const models = [];
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let model, frame, drag;
  let yaw, pitch, start;

  const point = new T.Vector3();
  const halfHeight = Math.tan(camera.fov * Math.PI / 360);
  function render(now) {
    if (canvas.hidden || !model) return;
    const t = reduced.matches ? 1 : Math.min(1, (now - start) / 950);
    const remaining = (1 - t) ** 3;
    model.rotation.set(pitch, yaw + remaining * .62, model.userData.roll + remaining * .12);
    // Tìm tâm và khoảng cách nhỏ nhất để toàn bộ ống nằm trong vùng nhìn.
    const h = halfHeight * .94, w = h * camera.aspect;
    let left = Infinity, right = -Infinity, top = -Infinity, bottom = Infinity;
    for (const sample of model.userData.outline) {
      point.copy(sample).applyQuaternion(model.quaternion);
      left = Math.min(left, point.x - w * point.z);
      right = Math.max(right, point.x + w * point.z);
      bottom = Math.min(bottom, point.y - h * point.z);
      top = Math.max(top, point.y + h * point.z);
    }
    const distance = Math.max((right - left) / (2 * w), (top - bottom) / (2 * h));
    camera.position.set((right + left) / 2, (top + bottom) / 2, distance);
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
  return (slide, index, {color, length}) => {
    if (model) scene.remove(model);
    pvc.color.set(color);
    model = models[slide] ??= fitting(index, [pvc, bore], Number(length));
    scene.add(model);
    pitch = -.14;
    yaw = -.12;
    start = performance.now();
    resize();
  };
}
