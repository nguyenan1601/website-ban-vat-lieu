import { html } from './html.js';

// Vẽ bó ống luồn dây chạy song song. Mọi ống trong bó uốn đồng tâm như khi thi công thật.
const COUNT = 5;
const PITCH = 17;
const SOCKET = 15;
const offsets = Array.from({ length: COUNT }, (_, i) => (i - (COUNT - 1) / 2) * PITCH);
const n = (value) => Number(value.toFixed(1));

function route(points, radius, offset) {
  const directions = points.slice(1).map(([x, y], i) => {
    const [px, py] = points[i];
    const length = Math.hypot(x - px, y - py);
    return [(x - px) / length, (y - py) / length];
  });
  const shift = ([x, y], [dx, dy], by) => [x - dy * by, y + dx * by];
  let path = `M${shift(points[0], directions[0], offset).map(n).join(' ')}`;
  let sockets = '';
  for (let i = 1; i < points.length - 1; i += 1) {
    const [a, b] = [directions[i - 1], directions[i]];
    const cross = a[0] * b[1] - a[1] * b[0];
    const half = Math.atan2(Math.abs(cross), a[0] * b[0] + a[1] * b[1]) / 2;
    const r = radius - Math.sign(cross) * offset;
    // Góc của đường song song nằm trên phân giác của góc gốc.
    const slide = -Math.sign(cross) * offset * Math.tan(half);
    const [cx, cy] = shift(points[i], a, offset);
    const corner = [cx + a[0] * slide, cy + a[1] * slide];
    const at = (d, by) => [n(corner[0] + d[0] * by), n(corner[1] + d[1] * by)].join(' ');
    const tangent = r * Math.tan(half);
    path += `L${at(a, -tangent)}A${n(r)} ${n(r)} 0 0 ${cross > 0 ? 1 : 0} ${at(b, tangent)}`;
    sockets += `M${at(a, -tangent - SOCKET)}L${at(a, -tangent)}M${at(b, tangent)}L${at(b, tangent + SOCKET)}`;
  }
  return [`${path}L${shift(points.at(-1), directions.at(-1), offset).map(n).join(' ')}`, sockets];
}

function conduit(className, [width, height], points, { radius = 52, fit = 'none' } = {}) {
  return html`<svg class="conduit ${className}" viewBox="0 0 ${width} ${height}" preserveAspectRatio="${fit}" aria-hidden="true">
    ${offsets.map((offset) => {
      const [path, sockets] = route(points, radius, offset);
      return html`<path class="rim" d="${path}" /><path class="body" d="${path}" />${sockets && html`<path class="rim socket" d="${sockets}" /><path class="body socket" d="${sockets}" />`}`;
    })}
  </svg>`;
}

const HIGH = 44;
const LOW = 164;
const BEND = [208, 208];

// Bó ống vượt qua khối nội dung như vai bò chữ U vượt dầm.
export const bypass = (block) => html`<div class="bypass">
  ${conduit('run', [100, BEND[1]], [[-1, HIGH], [101, HIGH]])}
  ${conduit('bend', BEND, [[-1, HIGH], [70, HIGH], [139, LOW], [209, LOW]])}
  <div class="beam">${block}${conduit('run', [100, BEND[1]], [[-1, LOW], [101, LOW]])}</div>
  ${conduit('bend', BEND, [[-1, LOW], [69, LOW], [138, HIGH], [209, HIGH]])}
  ${conduit('run', [100, BEND[1]], [[-1, HIGH], [101, HIGH]])}
</div>`;

const SHAPES = {
  elbow: [[2400, 80], [150, 80], [150, 900]],
  offset: [[-60, 60], [150, 60], [215, 172], [330, 172], [395, 60], [2400, 60]],
  bend: [[2400, 60], [260, 60], [-60, 614]],
};
export const conduitShape = (name) => conduit(`shape shape-${name}`, [560, 240], SHAPES[name], { radius: 84, fit: 'xMinYMin meet' });
