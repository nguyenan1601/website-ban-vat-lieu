// Giọt nước bắn ra khi mở van và khi dòng nước chạm mặt hồ cuối trang.
import * as T from '../../vendor/three.js';

const COUNT = 90;
const GRAVITY = 1500;

export function createSplash() {
  const mesh = new T.InstancedMesh(
    new T.SphereGeometry(1, 12, 8),
    new T.MeshStandardMaterial({ color: '#8fdcff', roughness: 0.08 }),
    COUNT,
  );
  mesh.frustumCulled = false;
  const matrix = new T.Matrix4();
  const drops = Array.from({ length: COUNT }, (_, i) => {
    mesh.setMatrixAt(i, matrix.makeScale(0, 0, 0));
    return { life: 0 };
  });
  let next = 0;

  return {
    mesh,
    burst(x, y, z, count, { up = 420, spread = 260, size = 5, floor = -Infinity } = {}) {
      for (let i = 0; i < count; i += 1) {
        const angle = Math.random() * Math.PI * 2;
        const push = spread * (0.3 + Math.random() * 0.7);
        Object.assign(drops[next], {
          x, y, z, floor,
          vx: Math.cos(angle) * push,
          vy: up * (0.35 + Math.random() * 0.65),
          vz: Math.abs(Math.sin(angle)) * push,
          size: size * (0.4 + Math.random() * 0.8),
          age: 0,
          life: 0.55 + Math.random() * 0.5,
        });
        next = (next + 1) % COUNT;
      }
    },
    // Trả về true khi còn giọt đang bay.
    step(dt) {
      let alive = false;
      drops.forEach((d, i) => {
        if (!d.life) return;
        d.age += dt;
        if (d.age >= d.life || (d.vy < 0 && d.y < d.floor)) {
          d.life = 0;
          matrix.makeScale(0, 0, 0);
        } else {
          alive = true;
          d.vy -= GRAVITY * dt;
          d.x += d.vx * dt;
          d.y += d.vy * dt;
          d.z += d.vz * dt;
          const s = d.size * Math.min(1, (1 - d.age / d.life) * 2.5);
          matrix.makeScale(s, s * 1.15, s).setPosition(d.x, d.y, d.z);
        }
        mesh.setMatrixAt(i, matrix);
        mesh.instanceMatrix.needsUpdate = true;
      });
      return alive;
    },
  };
}
