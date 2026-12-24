import * as T from '../../vendor/three.js';
import { flow, lineMaterials, printLength, printPipe, sharedMaterials, studioEnvironment, waterMaterial } from './materials.js';
import {
  ballValve, clamp, collarGeometry, coupling, cutaway, disposeTree, elbow, elbowReach, group, mesh, pipeGeometry, reducer, tap, tee,
} from './parts.js';
import { buildRoute, measure, pipeRadius } from './route.js';
import { createSplash } from './splash.js';
import { createTunnel } from './tunnel.js';

const FOV = 24;
const FLOW_SPEED = 1500;
const HERO_SIZE = 82;
const RAIL_SIZE = 34;
const UP = new T.Vector3(0, 1, 0);

const easeOut = (t) => 1 - (1 - t) ** 4;
// Mỗi loại chi tiết bay vào chỗ của nó theo một cách riêng: ống trượt tới, phụ kiện xoáy vào khớp.
const ENTRANCES = {
  pipe: { side: 240, forward: 620, spin: -0.9, delay: 0, seconds: 0.95 },
  fitting: { side: 90, forward: 1050, spin: 2.8, delay: 0.16, seconds: 1.05 },
  branch: { side: 760, forward: 0, spin: 0, delay: 0.3, seconds: 0.95 },
  clamp: { side: 0, forward: 700, spin: 0, delay: 0.42, seconds: 0.7 },
};

const LANDING = 0.8; // phần còn lại của màn mở đầu dùng để lắp cụm van

const clamp01 = (t) => Math.min(1, Math.max(0, t));

export function startPipeline({ canvas, data, sizes, intro, onIntro, onValve }) {
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const renderer = new T.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance' });
  renderer.toneMapping = T.NeutralToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.VSMShadowMap;

  const scene = new T.Scene();
  scene.environment = studioEnvironment(renderer);
  scene.environmentIntensity = 0.85;
  const camera = new T.PerspectiveCamera(FOV, 1, 100, 6000);
  const sun = new T.DirectionalLight(0xffffff, 2.1);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.radius = 9;
  sun.shadow.blurSamples = 16;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 1.2;
  scene.add(sun, sun.target);
  const wall = new T.Mesh(new T.PlaneGeometry(1, 1), new T.ShadowMaterial({ color: 0x03182e, opacity: 0.23 }));
  wall.receiveShadow = true;
  scene.add(wall);

  const shared = sharedMaterials();
  const specs = new Map();
  const first = data.lines[0];
  const mainColor = { pipeColor: first?.pipeColor ?? '#a9b4bb', stripeColor: first?.stripeColor ?? '' };
  specs.set('main', { ...mainColor, fitting: 'socket', label: data.brand, size: null });
  for (const line of data.lines) {
    specs.set(line.id, { ...line, size: sizes[line.id], radius: 0 });
  }
  for (const spec of specs.values()) {
    spec.mat = lineMaterials(spec, shared);
    spec.group = group();
    scene.add(spec.group);
  }

  // Bay từ dòng ống cuối trang về dòng đầu tiên, để khớp với ống ở đầu trang khi ra tới nơi.
  const linings = () => {
    const order = data.lines.length ? data.lines.slice(0, 4).map((l) => l.id).reverse() : ['main'];
    return order.map((id) => ({ map: specs.get(id).mat.plain.map, accent: specs.get(id).mat.accent.color }));
  };
  const splash = createSplash();
  scene.add(splash.mesh);
  let tunnel = intro && !calm.matches ? createTunnel(scene.environment, linings()) : null;

  let layout;
  let points = [];
  let valve;
  let valveFlow = 0;
  let openness = 0;
  let open = false;
  let touched = false;
  let assembled = calm.matches ? 1 : 0;
  let assembling = [];
  let ripples = [];
  let lively = []; // các khoảng trên trang có nước chuyển động
  let outlet = null;
  let parts = []; // các chi tiết đang chờ hoặc đang bay vào chỗ
  const clocks = new Map(); // đã bay được bao lâu, giữ lại qua các lần dựng lại
  let reached; // mép dưới xa nhất người xem từng cuộn tới
  let spray = 0;
  let shake = 0;
  let dirty = true;
  const pointer = { x: 0, y: 0, tx: 0, ty: 0 };

  const depth = () => 92 * layout.scale;
  const world = (x, y, z = depth()) => new T.Vector3(x - layout.W / 2, -y, z);

  function labelOf(spec) {
    if (!spec.size) return spec.label;
    const { d, wall: w, pn } = spec.size;
    const vn = (n) => String(n).replace('.', ',');
    return `${spec.code}  Ø${d} × ${vn(w)}  PN${vn(pn)}`;
  }

  function radiusOf(key, points_) {
    const spec = specs.get(key);
    if (spec.size) return spec.radius;
    return pipeRadius(points_?.small ? RAIL_SIZE : HERO_SIZE, layout.scale);
  }

  // ---------- Dựng từng đoạn ống ----------
  function legsOf() {
    const legs = [];
    let travelled = 0;
    for (let i = 0; i < points.length - 1; i += 1) {
      const a = points[i];
      const b = points[i + 1];
      const length = Math.hypot(b.x - a.x, b.y - a.y);
      // Sau các dòng ống, đường ống chính nhỏ lại để dẫn qua phần giao hàng và ra vòi.
      const small = a.spec === 'main' && i > 0 && points.slice(0, i).some((p) => p.spec !== 'main');
      legs.push({ a, b, length, start: travelled, spec: a.spec, stage: a.stage, small, dir: { x: (b.x - a.x) / length, y: (b.y - a.y) / length } });
      travelled += length;
    }
    return legs;
  }

  const onLeg = (leg, at) => world(leg.a.x + leg.dir.x * at, leg.a.y + leg.dir.y * at);
  const isVertical = (leg) => Math.abs(leg.dir.y) > 0.5;

  function put(object, leg, at) {
    object.position.copy(onLeg(leg, at));
    if (!isVertical(leg)) object.rotation.z = Math.PI / 2;
    return object;
  }

  function pipe(leg, from, to, R, spec, tile) {
    if (to - from < 2) return null;
    const { mat } = spec;
    const printed = to - from > printLength(labelOf(spec), R) + R * 0.8;
    const geometry = pipeGeometry(R, to - from);
    const uv = geometry.attributes.uv;
    // Giữ chữ in đúng tỉ lệ dù đoạn ống dài ngắn khác nhau, và nằm giữa đoạn.
    for (let i = 0; i < uv.count; i += 1) uv.setY(i, ((uv.getY(i) - 0.5) * (to - from)) / tile + 0.5);
    return put(mesh(geometry, printed ? mat.pipe : mat.plain), leg, (from + to) / 2);
  }

  function windowPiece(leg, from, to, R, spec, always) {
    const ratio = spec.size ? spec.size.wall / spec.size.d : 0.045;
    const wallPx = Math.min(R * 0.34, Math.max(R * 0.1, R * 2 * ratio * 1.5));
    // Đầu +Y của đoạn cắt nằm phía trên (ống đứng) hoặc bên trái (ống ngang).
    const flowsToPlusY = isVertical(leg) ? leg.dir.y < 0 : leg.dir.x < 0;
    const s0 = leg.start + from;
    const s1 = leg.start + to;
    const water = waterMaterial(flowsToPlusY ? s0 : s1, flowsToPlusY ? s1 : s0, { always });
    const mid = onLeg(leg, (from + to) / 2);
    const half = isVertical(leg) ? (to - from) / 2 : R;
    lively.push({ key: leg.spec, top: -mid.y - half, bottom: -mid.y + half, always });
    return put(cutaway(R, wallPx, to - from, { ...spec.mat, water }), leg, (from + to) / 2);
  }

  function corner(point, before, after, R, kind, mat) {
    const toPrev = new T.Vector3(-before.dir.x, before.dir.y, 0);
    const toNext = new T.Vector3(after.dir.x, -after.dir.y, 0);
    if (Math.abs(toPrev.dot(toNext)) > 0.5) return null;
    const object = elbow(kind, R, mat);
    object.quaternion.setFromRotationMatrix(
      new T.Matrix4().makeBasis(toNext, toPrev, new T.Vector3().crossVectors(toNext, toPrev)),
    );
    object.position.copy(world(point.x, point.y));
    return object;
  }

  // Ống đứng: chữ in ở trên, rồi chỗ cắt, rồi tê. Ống quá to không đủ chỗ cho chữ thì cắt ngay từ trên.
  function uprightFeatures(R, spec, start, room) {
    const teeAt = start + room * 0.76;
    const limit = teeAt - R * (spec.fitting === 'compression' ? 2.85 : 2.35) - R * 0.5;
    const text = printLength(labelOf(spec), R) + R * 1.8;
    const from = start + (text < (limit - start) * 0.55 ? text : R * 0.3);
    const to = Math.min(limit, from + 360);
    const clamps = [start + room * 0.93];
    if (limit - to > R * 1.8) clamps.push((limit + to) / 2);
    return { windows: to - from > 40 ? [[from, to]] : [], tees: [teeAt], clamps };
  }

  // Trang trí riêng cho từng khung: chỗ cắt, khớp nối, kẹp.
  function features(leg, R, spec) {
    const { stage, length: L } = leg;
    const type = stage?.type;
    const reach = elbowReach(spec.fitting, R) + R * 1.15;
    if (type === 'line') {
      if (!layout.mobile) return uprightFeatures(R, spec, reach, L - reach * 2);
      const at = (t) => 320 + layout.W * t;
      return { windows: [[at(0.27), at(0.73)]], couplings: [at(0.09)], clamps: [at(0.86)] };
    }
    if (type === 'rail') {
      const xs = layout.mobile
        ? layout.steps.map((_, i) => ((i + 0.5) / layout.steps.length) * layout.W)
        : layout.steps.map((s) => s.x - s.width / 2 + R * 1.3);
      const at = (x) => x - leg.a.x;
      const gap = xs.length > 1 ? xs[1] - xs[0] : 300;
      return {
        drops: xs.map(at),
        windows: layout.mobile ? [] : xs.map((x) => [at(x) + gap * 0.32, at(x) + gap * 0.74]),
      };
    }
    return {};
  }

  function buildLeg(leg, i, legs) {
    const spec = specs.get(leg.spec);
    const R = radiusOf(leg.spec, leg);
    const { mat } = spec;
    const tile = 1080 * layout.scale;
    let count = 0;
    const add = (kind, object, top) => {
      if (!object) return;
      spec.group.add(object);
      enter(kind, object, leg.spec, `${i}:${kind}:${count++}`, top);
    };
    const topOf = (at) => leg.a.y + leg.dir.y * at;
    const trim = (p, neighbour) => {
      if (p.kind === 'reducer') return R * 0.4;
      return p.kind === 'corner' && neighbour ? elbowReach(spec.fitting, R) : 0;
    };
    const from = trim(leg.a, legs[i - 1]);
    const to = leg.length - trim(leg.b, legs[i + 1]);

    if (leg.stage?.type === 'valve') {
      buildHero(leg, from, to, R, spec, tile);
    } else {
      const f = features(leg, R, spec);
      const cuts = (f.windows ?? []).filter(([p, q]) => p > from && q < to);
      let cursor = from;
      for (const [p, q] of cuts) {
        add('pipe', pipe(leg, cursor, p, R, spec, tile), topOf(cursor));
        add('pipe', windowPiece(leg, p, q, R, spec), topOf(p));
        cursor = q;
      }
      add('pipe', pipe(leg, cursor, to, R, spec, tile), topOf(cursor));
      for (const at of f.couplings ?? []) add('fitting', put(coupling(spec.fitting, R, mat), leg, at));
      for (const at of f.clamps ?? []) add('clamp', put(clamp(R, depth(), shared.metal), leg, at));
      for (const at of f.tees ?? []) add('branch', branch(leg, at, R, spec), topOf(at));
      for (const at of f.drops ?? []) {
        const t = tee(spec.fitting, R, mat);
        t.rotation.z = -Math.PI / 2;
        t.position.copy(onLeg(leg, at));
        const plug = mesh(collarGeometry(R * 0.98, R * 0.7, { inner: 0, bevel: R * 0.12 }), mat.fittingDark);
        plug.rotation.z = Math.PI / 2;
        plug.position.x = R * 2.45;
        t.add(plug);
        add('fitting', t);
      }
    }

    const next = legs[i + 1];
    if (next && leg.b.kind === 'corner') add('fitting', corner(leg.b, leg, next, R, spec.fitting, mat));
    if (leg.stage?.type === 'tap') add('fitting', buildTap(leg, R, spec.group));
  }

  // Nhánh rẽ chạy ra mép màn hình gần nhất.
  function branch(leg, at, R, spec) {
    const object = tee(spec.fitting, R, spec.mat);
    const centre = onLeg(leg, at);
    object.position.copy(centre);
    const left = centre.x < 0;
    if (left) object.rotation.y = Math.PI;
    const length = layout.W / 2 - Math.abs(centre.x) + 60;
    const arm = mesh(pipeGeometry(R, length), spec.mat.solid);
    arm.rotation.z = Math.PI / 2;
    arm.position.x = (left ? -1 : 1) * (R * 1.8 + length / 2);
    const holder = group(object, arm);
    arm.position.add(centre);
    return holder;
  }

  function buildHero(leg, from, to, R, spec, tile) {
    const { mat } = spec;
    const { stage } = leg;
    const valveY = stage.top + (stage.bottom - stage.top) * (layout.mobile ? 0.44 : 0.46);
    const at = Math.abs(valveY - leg.a.y);
    valve = ballValve(R, mat);
    valveFlow = leg.start + at;
    const top = at - valve.halfLength + R * 0.3;
    const bottom = at + valve.halfLength - R * 0.3;
    const visibleFrom = layout.mobile ? from : leg.length - (stage.bottom - stage.top);
    const room = to - bottom;
    const above = top - visibleFrom;

    const upper = group();
    const w0 = visibleFrom + above * (layout.mobile ? 0.45 : 0.3);
    const w1 = visibleFrom + above * 0.82;
    if (w1 - w0 > 40) {
      upper.add(...[pipe(leg, from, w0, R, spec, tile), windowPiece(leg, w0, w1, R, spec, true), pipe(leg, w1, top, R, spec, tile)].filter(Boolean));
    } else upper.add(pipe(leg, from, top, R, spec, tile));

    const lower = group();
    const v0 = bottom + room * 0.12;
    const v1 = bottom + room * 0.72;
    if (v1 - v0 > 40) {
      lower.add(...[pipe(leg, bottom, v0, R, spec, tile), windowPiece(leg, v0, v1, R, spec), pipe(leg, v1, to, R, spec, tile)].filter(Boolean));
    } else lower.add(pipe(leg, bottom, to, R, spec, tile));

    const body = put(valve.object, leg, at);
    spec.group.add(upper, body, lower);
    assembling = [
      { object: upper, offset: new T.Vector3(0, 460, 0), delay: 0 },
      { object: body, offset: new T.Vector3(260, 40, 900), delay: 0.25, spin: -1.5 },
      { object: lower, offset: new T.Vector3(0, -620, 0), delay: 0.5 },
    ].map((part) => ({ ...part, home: part.object.position.clone(), turn: part.object.rotation.y }));
  }

  function buildTap(leg, R, holder) {
    const t = tap(R, shared);
    t.object.position.copy(world(leg.b.x, leg.b.y));
    const x = t.object.position.x + t.outlet.x;
    const y = t.object.position.y + t.outlet.y;
    const length = y + layout.poolTop;
    const s = leg.start + leg.length + R * 7;
    const geometry = new T.CylinderGeometry(t.outlet.radius, t.outlet.radius * 0.72, length, 32, 1, true);
    const stream = new T.Mesh(geometry, waterMaterial(s + length, s));
    outlet = { flow: s, length, stream, x };
    stream.position.set(x, y - length / 2, depth());
    lively.push({ key: leg.spec, top: -y, bottom: layout.poolTop + 40 });

    ripples = [0, 1, 2].map((i) => {
      const ring = new T.Mesh(
        new T.RingGeometry(0.9, 1, 64),
        new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false }),
      );
      ring.position.set(x, -layout.poolTop - 6, depth() + 4);
      ring.userData.phase = i / 3;
      return ring;
    });
    holder.add(stream, ...ripples);
    return t.object;
  }

  // ---------- Lắp ráp theo bước cuộn ----------
  function enter(kind, object, key, id, top = -object.position.y) {
    if (calm.matches) return;
    // Chi tiết đã ở phía trên chỗ người xem từng tới thì nằm sẵn vào vị trí.
    if (!clocks.has(id) && top < reached) return;
    const how = ENTRANCES[kind];
    const elapsed = clocks.get(id) ?? 0;
    if (elapsed >= how.delay + how.seconds) return;
    const side = (object.position.x < 0 ? -1 : 1) * how.side * layout.scale;
    const offset = new T.Vector3(side, 0, how.forward * layout.scale);
    const part = { object, key, id, top, how, elapsed, offset, home: object.position.clone(), turn: object.quaternion.clone() };
    if (kind === 'branch') part.offset.x = (layout.W / 2) * (object.children[0].position.x < 0 ? -1 : 1);
    parts.push(part);
    posePart(part);
  }

  function posePart({ object, how, elapsed, offset, home, turn }) {
    const e = easeOut(clamp01((elapsed - how.delay) / how.seconds));
    object.visible = elapsed > how.delay;
    object.position.copy(home).addScaledVector(offset, 1 - e);
    object.quaternion.copy(turn);
    if (how.spin) object.rotateY(how.spin * (1 - e));
  }

  function stepParts(dt, y, h) {
    const line = y + h + 20;
    let finished = false;
    for (const part of parts) {
      if (part.top > line) continue;
      // Người xem đã lướt qua rất nhanh thì không bắt họ chờ.
      part.elapsed = part.top < y - h * 1.5 ? 1e3 : part.elapsed + dt;
      clocks.set(part.id, part.elapsed);
      posePart(part);
      dirty = true;
      finished ||= part.elapsed >= part.how.delay + part.how.seconds;
    }
    if (finished) parts = parts.filter((p) => p.elapsed < p.how.delay + p.how.seconds);
    reached = Math.max(reached, line);
  }

  // ---------- Dựng lại ----------
  let legs = [];

  function clearGroup(g) {
    for (const child of [...g.children]) disposeTree(child);
  }

  function buildJoints(key) {
    // Côn thu thuộc về loại ống đứng sau nó.
    points.forEach((p, i) => {
      if (p.kind !== 'reducer' || p.spec !== key) return;
      const before = legs[i - 1];
      const after = legs[i];
      const a = radiusOf(before.spec, before);
      const b = radiusOf(after.spec, after);
      const object = reducer(a, b, specs.get(key).mat);
      object.quaternion.setFromUnitVectors(UP, new T.Vector3(after.dir.x, -after.dir.y, 0));
      object.position.copy(world(p.x, p.y));
      specs.get(key).group.add(object);
      enter('fitting', object, key, `j${i}`);
    });
  }

  function rebuildLine(key) {
    clearGroup(specs.get(key).group);
    parts = parts.filter((p) => p.key !== key);
    lively = lively.filter((r) => r.key !== key);
    legs.forEach((leg, i) => leg.spec === key && buildLeg(leg, i, legs));
    buildJoints(key);
  }

  function rebuildAll() {
    layout = measure();
    for (const spec of specs.values()) {
      clearGroup(spec.group);
      if (spec.size) spec.radius = pipeRadius(spec.size.d, layout.scale);
    }
    reached ??= scrollY - canvas.clientHeight * 0.2;
    parts = [];
    lively = [];
    ripples = [];
    outlet = null;
    points = buildRoute(layout);
    legs = legsOf();
    legs.forEach((leg, i) => buildLeg(leg, i, legs));
    for (const key of specs.keys()) buildJoints(key);
    for (const [key, spec] of specs) print(key, spec);
    resize();
    poseHero();
    poseValve();
    dirty = true;
  }

  function print(key, spec) {
    const radius = spec.size ? pipeRadius(spec.size.d, layout.scale) : pipeRadius(HERO_SIZE, layout.scale);
    printPipe(spec.mat.map, { ...spec, label: labelOf(spec), radius, tile: 1080 * layout.scale });
  }

  function resize() {
    const w = layout.W;
    const h = canvas.clientHeight;
    renderer.setPixelRatio(Math.min(devicePixelRatio, layout.mobile ? 1.75 : 2));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.position.z = h / 2 / Math.tan((FOV * Math.PI) / 360);
    camera.far = camera.position.z + 400;
    camera.near = Math.max(50, camera.position.z - 1400);
    camera.updateProjectionMatrix();
    if (tunnel) {
      tunnel.camera.aspect = w / h;
      tunnel.camera.updateProjectionMatrix();
    }
    wall.scale.set(w * 1.1, h * 1.2, 1);
    const reach = Math.hypot(w, h) * 0.62;
    Object.assign(sun.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 10, far: 4200 });
    sun.shadow.camera.updateProjectionMatrix();
    sun.userData.texel = (reach * 2) / 1024;
  }

  // ---------- Chuyển động ----------
  function poseHero() {
    for (const part of assembling) {
      const e = easeOut(clamp01((assembled * 1.7 - part.delay) / 1.2));
      part.object.position.copy(part.home).addScaledVector(part.offset, 1 - e);
      if (part.spin) part.object.rotation.y = part.turn + part.spin * (1 - e);
    }
  }

  function poseValve() {
    if (valve) valve.handle.rotation.z = -(Math.PI / 2) * openness;
  }

  function setValve(next, byUser = true) {
    touched ||= byUser;
    if (open === next) return;
    open = next;
    if (open) {
      flow.uHead.value = valveFlow;
      flow.uTail.value = valveFlow - 1e6;
    } else flow.uTail.value = valveFlow;
    if (calm.matches) {
      openness = open ? 1 : 0;
      if (open) flow.uHead.value = 1e8;
      else flow.uTail.value = 1e9;
      poseValve();
    }
    if (open && !calm.matches) {
      const { x, y, z } = valve.object.position;
      shake = 1;
      splash.burst(x, y - valve.halfLength * 1.15, z + 40 * layout.scale, 34, { up: 340, spread: 420, size: 7 * layout.scale });
    }
    dirty = true;
    onValve(open);
  }

  const tweens = new Map();
  function setSize(key, size) {
    const spec = specs.get(key);
    if (!spec) return;
    spec.size = size;
    const to = pipeRadius(size.d, layout.scale);
    tweens.set(key, { from: spec.radius, to, t: calm.matches ? 1 : 0 });
    dirty = true;
  }

  function stepTweens(dt) {
    for (const [key, tween] of tweens) {
      const spec = specs.get(key);
      tween.t = Math.min(1, tween.t + dt / 0.45);
      spec.radius = tween.from + (tween.to - tween.from) * easeOut(tween.t);
      if (tween.t === 1) {
        tweens.delete(key);
        print(key, spec);
      }
      rebuildLine(key);
      // Côn thu ở đầu dòng kế tiếp cũng nối vào ống này.
      const nextKey = points.find((p, i) => p.kind === 'reducer' && legs[i - 1]?.spec === key)?.spec;
      if (nextKey) rebuildLine(nextKey);
      dirty = true;
    }
  }

  let lastTime = performance.now();
  let lastScroll = -1;

  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;
    const y = scrollY;
    const h = canvas.clientHeight;
    if (y !== lastScroll) dirty = true;
    lastScroll = y;

    if (tunnel) stepIntro(dt);
    const started = !tunnel || tunnel.progress > LANDING;
    if (started && !calm.matches) stepParts(dt, y, h);

    if (!touched && !open && y > h * 0.3) setValve(true, false);

    if (started && assembled < 1) {
      assembled = Math.min(1, assembled + dt / 1.7);
      poseHero();
      dirty = true;
    }
    const target = open ? 1 : 0;
    if (Math.abs(target - openness) > 0.001) {
      openness += (target - openness) * Math.min(1, dt * 9);
      poseValve();
      dirty = true;
    }
    stepTweens(dt);

    if (!calm.matches) {
      flow.uTime.value = (flow.uTime.value + dt) % 600;
      if (open && openness > 0.4) flow.uHead.value += dt * FLOW_SPEED;
      else if (!open) flow.uTail.value += dt * FLOW_SPEED;
      // Người xem cuộn nhanh hơn dòng nước thì cho nước đuổi kịp.
      if (open) {
        const leg = legs.findLast((l) => Math.min(l.a.y, l.b.y) < y + h * (layout.mobile ? 0.85 : 0.4) && l.stage);
        if (leg) flow.uHead.value = Math.max(flow.uHead.value, leg.start - 200);
      }
      const running = open || flow.uTail.value < 3e4;
      if (lively.some((r) => (running || r.always) && r.bottom > y - 40 && r.top < y + h + 40)) dirty = true;
    }

    pointer.x += (pointer.tx - pointer.x) * Math.min(1, dt * 5);
    pointer.y += (pointer.ty - pointer.y) * Math.min(1, dt * 5);
    if (Math.abs(pointer.tx - pointer.x) + Math.abs(pointer.ty - pointer.y) > 0.004) dirty = true;

    const pouring = outlet && open && flow.uHead.value > outlet.flow + outlet.length;
    if (!calm.matches) {
      if (pouring && layout.poolTop > y && layout.poolTop < y + h) {
        spray += dt * 46;
        const drops = Math.floor(spray);
        spray -= drops;
        splash.burst(outlet.x, -layout.poolTop + 2, depth(), drops, { up: 330, spread: 150, size: 4.2 * layout.scale, floor: -layout.poolTop - 10 });
      }
      if (splash.step(dt)) dirty = true;
      if (shake > 0) {
        shake = Math.max(0, shake - dt * 1.8);
        specs.get('main').group.position.x = Math.sin(now * 0.075) * 4 * shake * shake;
        dirty = true;
      }
    }

    if (!dirty) return;
    dirty = false;

    if (outlet) outlet.stream.castShadow = Boolean(pouring);
    for (const ring of ripples) {
      const t = calm.matches ? ring.userData.phase : (flow.uTime.value * 0.55 + ring.userData.phase) % 1;
      const size = (30 + t * 130) * layout.scale;
      ring.scale.set(size, size * 0.2, 1);
      ring.material.opacity = pouring ? 0.55 * (1 - t) : 0;
    }

    const cy = -(y + h / 2);
    camera.position.y = cy;
    wall.position.y = cy;
    const snap = sun.userData.texel;
    const sy = Math.round(cy / snap) * snap;
    sun.target.position.set(0, sy, 0);
    sun.position.set(-780 - pointer.x * 420, sy + 1150 + pointer.y * 300, 1750);
    renderer.render(scene, camera);
    if (tunnel) {
      renderer.autoClear = false;
      renderer.clearDepth();
      renderer.render(tunnel.scene, tunnel.camera);
      renderer.autoClear = true;
      onIntro(tunnel.progress > LANDING ? 'landing' : 'flying');
    }
  }

  function stepIntro(dt) {
    dirty = true;
    tunnel.step(dt);
    if (tunnel.progress < 1) return;
    tunnel.dispose();
    tunnel = null;
    onIntro('done');
  }

  // ---------- Sự kiện ----------
  addEventListener(
    'pointermove',
    (e) => {
      if (e.pointerType !== 'mouse' || calm.matches) return;
      pointer.tx = (e.clientX / innerWidth) * 2 - 1;
      pointer.ty = 1 - (e.clientY / innerHeight) * 2;
    },
    { passive: true },
  );

  // Người xem không muốn chờ thì cuộn, chạm hoặc gõ phím để đi nhanh qua màn mở đầu.
  for (const type of ['wheel', 'pointerdown', 'keydown']) addEventListener(type, () => tunnel?.hurry(), { passive: true });

  const ray = new T.Raycaster();
  const hitsValve = (e) => {
    if (!valve || scrollY > layout.stages[0].bottom) return false;
    const p = new T.Vector2((e.clientX / layout.W) * 2 - 1, 1 - (e.clientY / canvas.clientHeight) * 2);
    ray.setFromCamera(p, camera);
    return ray.intersectObject(valve.object, true).length > 0;
  };
  const heroStage = document.querySelector('[data-stage="valve"]');
  heroStage.addEventListener('click', (e) => {
    if (!e.target.closest('button') && hitsValve(e)) setValve(!open);
  });
  heroStage.addEventListener('pointermove', (e) => {
    heroStage.style.cursor = hitsValve(e) ? 'pointer' : '';
  });

  let queued = 0;
  const queueRebuild = () => {
    cancelAnimationFrame(queued);
    queued = requestAnimationFrame(rebuildAll);
  };
  new ResizeObserver(queueRebuild).observe(document.body);
  addEventListener('resize', queueRebuild);
  document.fonts.ready.then(queueRebuild);

  rebuildAll();
  requestAnimationFrame((now) => {
    lastTime = now;
    frame(now);
  });

  return { toggleValve: () => setValve(!open), setSize };
}
