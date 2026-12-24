// Màn mở đầu: bay trong lòng ống, lần lượt qua từng loại ống đang bán, rồi lao ra trang chủ.
// Đầu ống bên kia để trong suốt nên thấy trang web hiện dần ra.
import * as T from '../../vendor/three.js';
import { waterMaterial } from './materials.js';

const LENGTH = 27;
const SECONDS = 1.7;
const WATER = 0.52; // mặt nước thấp hơn tâm ống bao nhiêu so với bán kính

// `linings` là vật liệu của các đoạn ống, theo thứ tự bay qua: [{ map, accent }].
export function createTunnel(environment, linings) {
  const scene = new T.Scene();
  scene.environment = environment;
  scene.environmentIntensity = 0.62;
  const camera = new T.PerspectiveCamera(82, 1, 0.05, 80);

  const pipe = new T.Group();
  pipe.rotation.x = Math.PI / 2; // trục Y của ống quay về phía người xem
  pipe.position.z = -LENGTH / 2;
  const span = LENGTH / linings.length;
  linings.forEach(({ map, accent }, i) => {
    const middle = LENGTH / 2 - span * (i + 0.5);
    const lining = new T.MeshStandardMaterial({ map, roughness: 0.2, side: T.BackSide });
    const wall = new T.Mesh(new T.CylinderGeometry(1, 1, span, 80, 1, true), lining);
    wall.position.y = middle;
    pipe.add(wall);
    const ringMaterial = new T.MeshStandardMaterial({ color: accent, roughness: 0.25, side: T.DoubleSide });
    // Mối nối: gờ dày ở đầu mỗi đoạn, vòng mảnh ở giữa.
    const rings = [[span / 2 - 0.3, 0.6, 0.9], [span / 2 - span / 3, 0.09, 0.97], [span / 2 - (span * 2) / 3, 0.09, 0.97]];
    for (const [at, depth, radius] of rings) {
      const ring = new T.Mesh(new T.CylinderGeometry(radius, radius, depth, 80, 1, true), ringMaterial);
      const lip = new T.Mesh(new T.RingGeometry(radius, 1, 80), ringMaterial);
      ring.position.y = middle + at;
      lip.position.y = middle + at + depth / 2;
      lip.rotation.x = Math.PI / 2;
      pipe.add(ring, lip);
    }
  });
  const width = Math.sqrt(1 - WATER ** 2) * 2;
  const water = new T.Mesh(new T.PlaneGeometry(width, LENGTH), waterMaterial(LENGTH * 100, 0, { always: true }));
  water.position.z = WATER;
  pipe.add(water);
  scene.add(pipe);

  const exit = new T.PointLight(0xffffff, 26, 16, 1.7);
  exit.position.z = -LENGTH + 0.6;
  const lamp = new T.PointLight(0xffffff, 7, 10, 1.5);
  scene.add(exit, lamp);

  let time = 0;
  let speed = 1;
  const pose = () => {
    const t = Math.min(1, time / SECONDS);
    const e = 0.3 * t + 0.7 * t ** 2.4;
    camera.position.set(Math.sin(t * 6) * 0.2 * (1 - t), 0.1 + Math.cos(t * 5) * 0.1 * (1 - t), -0.6 - (LENGTH - 0.4) * e);
    camera.rotation.z = Math.sin(t * Math.PI * 1.5 + 0.6) * 0.42 * (1 - t);
    lamp.position.copy(camera.position);
  };
  pose();

  return {
    scene,
    camera,
    get progress() {
      return Math.min(1, time / SECONDS);
    },
    step(dt) {
      time += dt * speed;
      pose();
    },
    hurry() {
      speed = 4;
    },
    dispose() {
      pipe.traverse((o) => {
        o.geometry?.dispose();
        o.material?.dispose();
      });
    },
  };
}
