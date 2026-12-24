// Các chi tiết ống dựng bằng hình học, không cần file mô hình 3D.
// Quy ước: trục ống nằm dọc trục Y, mặt nhìn về người xem là +Z, đơn vị là pixel trên trang.
import * as T from '../../vendor/three.js';

const TAU = Math.PI * 2;

export function mesh(geometry, material) {
  const m = new T.Mesh(geometry, material);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

export function group(...children) {
  const g = new T.Group();
  for (const child of children) if (child) g.add(child);
  return g;
}

export function disposeTree(object) {
  object.traverse((o) => o.geometry?.dispose());
  object.removeFromParent();
}

// Xoay một biên dạng quanh trục Y. Chèn thêm điểm sát mỗi góc để cạnh nhìn sắc, không bị bầu.
function lathe(points, segments = 64) {
  const out = [];
  points.forEach(([x, y], i) => {
    const next = points[i + 1];
    out.push(new T.Vector2(x, y));
    if (!next) return;
    for (const t of [0.03, 0.97]) out.push(new T.Vector2(x + (next[0] - x) * t, y + (next[1] - y) * t));
  });
  return new T.LatheGeometry(out, segments);
}

export function collarGeometry(r, len, { inner = r * 0.7, bevel = Math.min(r * 0.07, len * 0.2) } = {}) {
  const h = len / 2;
  return lathe([
    [inner, -h],
    [r - bevel, -h],
    [r, -h + bevel],
    [r, h - bevel],
    [r - bevel, h],
    [inner, h],
  ]);
}

// Vành có gân để tay siết, dùng cho rắc co và khớp nối HDPE.
export function nutGeometry(r, len, ribs = 14, depth = 0.07) {
  const geometry = lathe(
    [
      [r * 0.7, -len / 2],
      [r * 0.93, -len / 2],
      [r, -len / 2 + r * 0.09],
      [r, len / 2 - r * 0.09],
      [r * 0.93, len / 2],
      [r * 0.7, len / 2],
    ],
    ribs * 10,
  );
  const p = geometry.attributes.position;
  for (let i = 0; i < p.count; i += 1) {
    const x = p.getX(i);
    const z = p.getZ(i);
    if (Math.hypot(x, z) < r * 0.9) continue;
    const wave = Math.max(-0.4, Math.min(0.4, Math.cos(Math.atan2(x, z) * ribs))) / 0.4;
    const k = 1 + (wave * depth) / 2;
    p.setX(i, x * k);
    p.setZ(i, z * k);
  }
  geometry.computeVertexNormals();
  return geometry;
}

export const pipeGeometry = (r, len) => new T.CylinderGeometry(r, r, len, 56, 1, true);

// Đoạn ống cắt mở phía trước để thấy thành ống và nước bên trong.
export function cutaway(r, wall, len, { plain, solid, bore, water }) {
  const half = 1.08;
  const centre = -0.16;
  const start = centre + half;
  const sweep = TAU - half * 2;
  const ri = r - wall;

  const outer = new T.CylinderGeometry(r, r, len, 56, 1, true, start, sweep);
  const uv = outer.attributes.uv;
  for (let i = 0; i < uv.count; i += 1) uv.setX(i, (start + uv.getX(i) * sweep) / TAU);

  const parts = [mesh(outer, plain), mesh(new T.CylinderGeometry(ri, ri, len, 56, 1, true, start, sweep), bore)];
  for (const angle of [start, start + sweep]) {
    const face = mesh(new T.PlaneGeometry(wall, len), solid);
    const mid = ri + wall / 2;
    face.position.set(Math.sin(angle) * mid, 0, Math.cos(angle) * mid);
    face.rotation.y = angle - Math.PI / 2;
    parts.push(face);
  }
  for (const side of [1, -1]) {
    const lip = mesh(new T.RingGeometry(ri, r, 40, 1, centre - half - Math.PI / 2, half * 2), solid);
    lip.rotation.x = Math.PI / 2;
    lip.position.y = (side * len) / 2;
    parts.push(lip);
  }
  if (water) {
    const core = new T.Mesh(new T.CylinderGeometry(ri * 0.97, ri * 0.97, len, 48, 1, true), water);
    core.rotation.y = Math.PI; // giấu đường nối của họa tiết nước ra phía sau
    core.receiveShadow = false;
    parts.push(core);
  }
  return group(...parts);
}

// Đầu nối ở miệng phụ kiện: dán keo, hàn nhiệt hoặc siết ren.
function mouth(kind, R, len, mat) {
  if (kind === 'compression') {
    return group(mesh(nutGeometry(R * 1.62, len * 1.1, 12, 0.09), mat.accent), mesh(collarGeometry(R * 1.3, len * 1.45), mat.fitting));
  }
  const socket = mesh(collarGeometry(R * 1.24, len), mat.fitting);
  if (kind === 'weld') {
    const bead = mesh(new T.TorusGeometry(R * 1.03, R * 0.085, 10, 48), mat.fitting);
    bead.rotation.x = Math.PI / 2;
    bead.position.y = len / 2 + R * 0.05;
    return group(socket, bead);
  }
  const lip = mesh(collarGeometry(R * 1.34, len * 0.26), mat.fitting);
  lip.position.y = len / 2 - len * 0.13;
  return group(socket, lip);
}

export function coupling(kind, R, mat) {
  const len = R * 1.25;
  const top = mouth(kind, R, len, mat);
  const bottom = mouth(kind, R, len, mat);
  top.position.y = len / 2;
  bottom.position.y = -len / 2;
  bottom.rotation.x = Math.PI;
  const waist = mesh(collarGeometry(kind === 'compression' ? R * 1.36 : R * 1.2, R * 0.5), mat.fitting);
  if (kind === 'compression') {
    top.position.y = len * 0.85;
    bottom.position.y = -len * 0.85;
  }
  return group(top, bottom, waist);
}

// Khoảng từ góc cút tới miệng nối. Đai siết HDPE to hơn nên cần chỗ rộng hơn.
export const elbowReach = (kind, R) => R * (kind === 'compression' ? 1.85 : 1.3);

// Cút 90°: góc tại gốc tọa độ, một miệng hướng +Y, một miệng hướng +X.
export function elbow(kind, R, mat) {
  const b = elbowReach(kind, R);
  const len = R * 1.15;
  const bend = mesh(new T.TorusGeometry(b, R * 1.17, 40, 28, Math.PI / 2), mat.fitting);
  bend.rotation.z = Math.PI;
  bend.position.set(b, b, 0);
  const up = mouth(kind, R, len, mat);
  up.position.y = b + len / 2;
  const right = mouth(kind, R, len, mat);
  right.rotation.z = -Math.PI / 2;
  right.position.x = b + len / 2;
  return group(bend, up, right);
}

// Tê: ống chính dọc trục Y, nhánh hướng +X.
export function tee(kind, R, mat) {
  const len = R * 1.05;
  const reach = kind === 'compression' ? R * 1.8 : R * 1.3;
  const run = mesh(collarGeometry(R * 1.18, reach * 2 + R * 0.1), mat.fitting);
  const top = mouth(kind, R, len, mat);
  top.position.y = reach + len / 2;
  const bottom = mouth(kind, R, len, mat);
  bottom.position.y = -top.position.y;
  bottom.rotation.x = Math.PI;
  const neck = mesh(new T.CylinderGeometry(R * 1.17, R * 1.17, reach + R * 0.1, 48, 1, true), mat.fitting);
  neck.rotation.z = -Math.PI / 2;
  neck.position.x = reach / 2;
  const branch = mouth(kind, R, len, mat);
  branch.rotation.z = -Math.PI / 2;
  branch.position.x = reach + len / 2;
  return group(run, top, bottom, neck, branch);
}

// Côn thu: đầu -Y khớp ống bán kính a, đầu +Y khớp ống bán kính b.
export function reducer(a, b, mat) {
  const big = Math.max(a, b);
  const la = a * 1.2;
  const lb = b * 1.2;
  const cone = big * 0.75;
  const geometry = lathe([
    [a * 0.8, -cone / 2 - la],
    [a * 1.27, -cone / 2 - la],
    [a * 1.27, -cone / 2 - la * 0.72],
    [a * 1.2, -cone / 2 - la * 0.7],
    [a * 1.2, -cone / 2],
    [b * 1.2, cone / 2],
    [b * 1.2, cone / 2 + lb * 0.7],
    [b * 1.27, cone / 2 + lb * 0.72],
    [b * 1.27, cone / 2 + lb],
    [b * 0.8, cone / 2 + lb],
  ]);
  return group(mesh(geometry, mat.fitting));
}

// Kẹp giữ ống vào tường. `depth` là khoảng cách từ tâm ống tới mặt tường.
export function clamp(R, depth, metal) {
  const band = mesh(collarGeometry(R * 1.07, R * 0.42, { inner: R * 0.98, bevel: R * 0.02 }), metal);
  const post = mesh(new T.CylinderGeometry(R * 0.14, R * 0.14, Math.max(1, depth - R), 16), metal);
  post.rotation.x = Math.PI / 2;
  post.position.z = -(depth + R) / 2;
  const ears = [1, -1].map((side) => {
    const ear = mesh(new T.BoxGeometry(R * 0.34, R * 0.42, R * 0.2), metal);
    ear.position.set(side * R * 1.2, 0, 0);
    const screw = mesh(new T.CylinderGeometry(R * 0.1, R * 0.1, R * 0.12, 12), metal);
    screw.rotation.x = Math.PI / 2;
    screw.position.set(side * R * 1.22, 0, R * 0.14);
    return group(ear, screw);
  });
  return group(band, post, ...ears);
}

function leverGeometry(R, { w = R * 0.42, L = R * 3.7, depth = R * 0.26 } = {}) {
  const s = new T.Shape();
  s.moveTo(0, -w * 1.25);
  s.quadraticCurveTo(R * 1.1, -w * 0.72, L * 0.55, -w * 0.86);
  s.lineTo(L - w, -w);
  s.absarc(L - w, 0, w, -Math.PI / 2, Math.PI / 2, false);
  s.lineTo(L * 0.55, w * 0.86);
  s.quadraticCurveTo(R * 1.1, w * 0.72, 0, w * 1.25);
  s.absarc(0, 0, w * 1.25, Math.PI / 2, -Math.PI / 2, false);
  return new T.ExtrudeGeometry(s, {
    depth,
    bevelEnabled: true,
    bevelThickness: R * 0.09,
    bevelSize: R * 0.09,
    bevelSegments: 5,
    curveSegments: 24,
  });
}

// Van bi tay gạt. Trả về cả tay gạt để quay: 0 là đóng (ngang ống), -90° là mở (dọc ống).
export function ballValve(R, mat) {
  const profile = Array.from({ length: 41 }, (_, i) => {
    const t = i / 20 - 1;
    return new T.Vector2(R * (1.3 + 0.36 * Math.cos((t * Math.PI) / 2) ** 0.8), t * R * 1.5);
  });
  const body = mesh(new T.LatheGeometry(profile, 64), mat.fitting);
  const ends = [1, -1].map((side) => {
    const nut = mesh(nutGeometry(R * 1.72, R * 1.05, 14), mat.fittingDark);
    nut.position.y = side * R * 1.86;
    const socket = mesh(collarGeometry(R * 1.28, R * 1.1), mat.fitting);
    socket.position.y = side * R * 2.75;
    return group(nut, socket);
  });
  const stem = mesh(new T.CylinderGeometry(R * 0.6, R * 0.7, R * 1.1, 40), mat.fitting);
  stem.rotation.x = Math.PI / 2;
  stem.position.z = R * 1.75;

  const lever = mesh(leverGeometry(R), mat.handle);
  const hub = mesh(new T.CylinderGeometry(R * 0.5, R * 0.56, R * 0.3, 40), mat.handle);
  hub.rotation.x = Math.PI / 2;
  hub.position.z = R * 0.5;
  const spine = mesh(leverGeometry(R, { w: R * 0.13, L: R * 2, depth: R * 0.16 }), mat.handle);
  spine.position.z = R * 0.3;
  const ribs = [0, 1, 2, 3, 4].map((i) => {
    const rib = mesh(new T.CylinderGeometry(R * 0.07, R * 0.07, R * 0.52, 12), mat.handle);
    rib.position.set(R * (2.25 + i * 0.27), 0, R * 0.36);
    return rib;
  });
  const handle = group(lever, spine, hub, ...ribs);
  handle.position.z = R * 2.34;
  return { object: group(body, ...ends, stem, handle), handle, halfLength: R * 3.3 };
}

// Vòi nước: đầu nối hướng +X (vào từ bên phải), nước chảy xuống. Miệng vòi ở `outlet`.
export function tap(R, mat) {
  const flat = (geometry, x, material = mat.brass) => {
    const m = mesh(geometry, material);
    m.rotation.z = Math.PI / 2;
    m.position.x = x;
    return m;
  };
  const r = R * 0.86;
  const hex = mesh(nutGeometry(R * 1.25, R * 0.7, 6, 0.12), mat.brass);
  hex.rotation.z = Math.PI / 2;
  hex.position.x = -R * 0.5;
  const body = flat(collarGeometry(r, R * 3.4), -R * 2.3);
  const belly = mesh(new T.SphereGeometry(R * 1.12, 40, 28), mat.brass);
  belly.scale.set(1.12, 1, 1);
  belly.position.x = -R * 2.2;
  const neck = mesh(collarGeometry(R * 0.62, R * 1.2), mat.brass);
  neck.position.set(-R * 2.2, R * 1.35, 0);
  const cap = mesh(nutGeometry(R * 0.8, R * 0.55, 6, 0.1), mat.brass);
  cap.position.set(-R * 2.2, R * 1.75, 0);

  const handle = group(mesh(leverGeometry(R * 0.82), mat.handle));
  handle.rotation.x = -Math.PI / 2;
  handle.rotation.z = Math.PI * 0.92;
  handle.position.set(-R * 2.2, R * 2.05, 0);

  const b = R * 1.5;
  const bend = mesh(new T.TorusGeometry(b, r, 32, 28, Math.PI / 2), mat.brass);
  bend.rotation.z = Math.PI / 2;
  bend.position.set(-R * 4, -b, 0);
  const spout = mesh(collarGeometry(r, R * 0.9), mat.brass);
  spout.position.set(-R * 4 - b, -b - R * 0.45, 0);
  const lip = mesh(nutGeometry(r * 1.16, R * 0.34, 20, 0.04), mat.brass);
  lip.position.set(-R * 4 - b, -b - R * 0.95, 0);

  return {
    object: group(hex, body, belly, neck, cap, handle, bend, spout, lip),
    outlet: { x: -R * 4 - b, y: -b - R * 1.12, radius: r * 0.78 },
  };
}
