import * as T from '../../vendor/three.js';

// Môi trường ánh sáng kiểu xưởng chụp: vài tấm đèn lớn trong phòng xám, tạo vệt sáng dài trên thân ống.
export function studioEnvironment(renderer, { stripLight = false } = {}) {
  const scene = new T.Scene();
  scene.background = new T.Color(0x8b959c);
  const panel = (w, h, x, y, z, strength) => {
    const m = new T.Mesh(
      new T.PlaneGeometry(w, h),
      new T.MeshBasicMaterial({ color: new T.Color(strength, strength, strength), side: T.DoubleSide }),
    );
    m.position.set(x, y, z);
    m.lookAt(0, 0, 0);
    scene.add(m);
  };
  panel(5, 9, -7, 2.5, 4.5, 7);
  panel(9, 3, 0, 8, 2, 5);
  panel(2, 9, 8, 0, 3, 3);
  panel(14, 5, 0, -8, 1, 0.35);
  if (stripLight) panel(15, 0.8, 0, 7, 5, 16);
  const pmrem = new T.PMREMGenerator(renderer);
  const target = pmrem.fromScene(scene, 0.02);
  pmrem.dispose();
  return target.texture;
}

const plastic = (color, options) => new T.MeshStandardMaterial({ color, roughness: 0.36, metalness: 0, ...options });

export const sharedMaterials = () => ({
  handle: plastic('#e02b20', { roughness: 0.3 }),
  metal: new T.MeshStandardMaterial({ color: '#c9d0d4', roughness: 0.26, metalness: 1 }),
  brass: new T.MeshStandardMaterial({ color: '#d9ab52', roughness: 0.24, metalness: 1 }),
});

const isDark = (color) => {
  const { r, g, b } = new T.Color(color);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b < 0.18;
};

const AROUND = 512;

function surface() {
  const map = new T.CanvasTexture(document.createElement('canvas'));
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.offset.x = 0.5; // giữa ảnh nằm ở mặt trước ống
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 8;
  return map;
}

function drawSurface(map, { pipeColor, stripeColor }, along) {
  const canvas = map.image;
  if (canvas.width !== AROUND || canvas.height !== along) {
    canvas.width = AROUND;
    canvas.height = along;
    map.dispose();
  }
  const g = canvas.getContext('2d');
  g.fillStyle = pipeColor;
  g.fillRect(0, 0, AROUND, along);
  if (stripeColor) {
    g.fillStyle = stripeColor;
    for (const at of [0.155, 0.345, 0.655, 0.845]) g.fillRect((at - 0.016) * AROUND, 0, 0.032 * AROUND, along);
  }
  map.needsUpdate = true;
  return g;
}

// Bộ vật liệu của một dòng ống, tính từ màu ống và màu sọc trong trang quản trị.
export function lineMaterials({ pipeColor, stripeColor }, shared) {
  const base = new T.Color(pipeColor);
  const dark = isDark(pipeColor);
  const map = surface();
  const plainMap = surface();
  drawSurface(plainMap, { pipeColor, stripeColor }, 8);
  return {
    ...shared,
    map,
    pipe: plastic('#ffffff', { map }),
    plain: plastic('#ffffff', { map: plainMap }),
    solid: plastic(base),
    bore: plastic(base.clone().multiplyScalar(dark ? 1.8 : 0.72), { side: T.BackSide, roughness: 0.6 }),
    fitting: plastic(base.clone().multiplyScalar(dark ? 1.25 : 0.97)),
    fittingDark: plastic(base.clone().multiplyScalar(dark ? 1.7 : 0.7)),
    accent: plastic(stripeColor || base.clone().multiplyScalar(0.7)),
  };
}

const PRINT_FONT = '640 100px Archivo, sans-serif';
const PRINT_SIZE = 0.074; // cỡ chữ so với chu vi ống
let ruler;

// Chiều dài dòng chữ in trên ống có bán kính cho trước.
export function printLength(label, radius) {
  ruler ??= document.createElement('canvas').getContext('2d');
  ruler.font = PRINT_FONT;
  return (ruler.measureText(label).width / 100) * PRINT_SIZE * 2 * Math.PI * radius;
}

// In thông số lên thân ống như ống thật.
export function printPipe(map, { pipeColor, stripeColor, label, radius, tile }) {
  const along = 2048;
  const g = drawSurface(map, { pipeColor, stripeColor }, along);
  const size = AROUND * PRINT_SIZE;
  g.save();
  g.translate(AROUND * 0.5, along * 0.5);
  g.rotate(Math.PI / 2);
  g.scale(((along / tile) * (2 * Math.PI * radius)) / AROUND, 1);
  g.scale(size / 100, size / 100);
  g.font = PRINT_FONT;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = isDark(pipeColor) ? '#ffffff' : '#173a5e';
  g.fillText(label, 0, 0);
  g.restore();
}

export const flow = { uTime: { value: 0 }, uHead: { value: 0 }, uTail: { value: 0 } };

// Nước trong ống. `from` và `to` là quãng đường dòng chảy tại hai đầu đoạn (đầu -Y và đầu +Y).
export function waterMaterial(from, to, { always = false } = {}) {
  return new T.ShaderMaterial({
    side: T.DoubleSide,
    uniforms: {
      uTime: flow.uTime,
      uHead: always ? { value: 1e9 } : flow.uHead,
      uTail: always ? { value: -1e9 } : flow.uTail,
      uFrom: { value: from },
      uTo: { value: to },
      uDeep: { value: new T.Color('#0a6fe0') },
      uLight: { value: new T.Color('#7fdcff') },
    },
    vertexShader: /* glsl */ `
      uniform float uFrom, uTo;
      varying vec3 vNormal, vView;
      varying float vS, vAngle;
      void main() {
        vec4 view = modelViewMatrix * vec4(position, 1.0);
        vNormal = normalize(normalMatrix * normal);
        vView = normalize(-view.xyz);
        vS = mix(uFrom, uTo, uv.y);
        vAngle = uv.x;
        gl_Position = projectionMatrix * view;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uTime, uHead, uTail;
      uniform vec3 uDeep, uLight;
      varying vec3 vNormal, vView;
      varying float vS, vAngle;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
      }
      void main() {
        float a = vAngle * 6.2832;
        float edge = (noise(vec2(a * 2.0, uTime * 6.0)) - 0.5) * 34.0;
        if (vS > uHead + edge || vS < uTail + edge) discard;
        vec2 p = vec2(a * 2.6, (vS - uTime * 210.0) / 74.0);
        float n1 = noise(p) * 0.65 + noise(p * vec2(2.3, 2.9) + 7.0) * 0.35;
        float n2 = noise(p * vec2(1.7, 1.3) + 19.0);
        vec3 n = normalize(vNormal * (gl_FrontFacing ? 1.0 : -1.0) + vec3(n1 - 0.5, n2 - 0.5, 0.0) * 0.75);
        float rim = pow(1.0 - max(dot(n, vView), 0.0), 1.6);
        vec3 h = normalize(normalize(vec3(-0.5, 0.75, 1.0)) + vView);
        float spec = pow(max(dot(n, h), 0.0), 46.0);
        vec3 color = mix(uDeep, uLight, clamp(rim * 0.55 + smoothstep(0.48, 0.86, n1) * 0.7, 0.0, 1.0));
        vec2 cell = vec2(a * 3.4, (vS - uTime * 290.0) / 26.0);
        vec2 id = floor(cell);
        float seed = hash(id);
        vec2 c = fract(cell) - 0.3 - 0.4 * vec2(hash(id + 3.0), hash(id + 5.0));
        float bubble = smoothstep(0.17, 0.09, length(c)) * step(0.82, seed);
        color *= mix(0.42, 1.0, smoothstep(0.05, 0.75, max(dot(normalize(vNormal) * (gl_FrontFacing ? 1.0 : -1.0), vView), 0.0)));
        color += spec * 0.85 + bubble * 0.45;
        gl_FragColor = vec4(color, 1.0);
        #include <colorspace_fragment>
      }`,
  });
}
