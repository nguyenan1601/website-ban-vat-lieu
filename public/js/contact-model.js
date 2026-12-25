import * as T from '../vendor/three.js';
import { collarGeometry, mesh, pipeGeometry } from './pipeline/parts.js';

export function mountConduits(menu) {
  const canvas = menu.querySelector('canvas');
  const context = canvas.getContext('webgl2', { alpha: true, antialias: true });
  if (!context) return;
  const renderer = new T.WebGLRenderer({ canvas, context, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.setSize(168, 100, false);
  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(32, 1.68, 0.1, 30);
  camera.position.z = 10.6;
  const model = new T.Group();
  model.position.set(-0.4, -0.35, 0);
  const key = new T.DirectionalLight(0xffffff, 3.6);
  key.position.set(3, 6, 5);
  const rim = new T.DirectionalLight(0x94dbff, 2.6);
  rim.position.set(-4, -2, 1);
  scene.add(model, key, rim);

  const pvc = new T.MeshStandardMaterial({ color: 0xf7f8fa, roughness: 0.22, metalness: 0.03 });
  const band = new T.MeshStandardMaterial({ color: 0xd9a448, metalness: 0.84, roughness: 0.22 });
  const bore = new T.MeshBasicMaterial({ color: 0x121821 });
  const tube = pipeGeometry(0.305, 2.2);
  const socket = collarGeometry(0.375, 0.74);
  const stripe = collarGeometry(0.385, 0.11);
  const opening = new T.CylinderGeometry(0.28, 0.28, 0.04, 32);

  for (const radius of [1, 1.92, 2.84]) {
    const bend = mesh(new T.TorusGeometry(radius, 0.305, 24, 36, Math.PI / 2), pvc);
    bend.rotation.z = Math.PI / 2;
    bend.position.set(1, -1, 0);
    model.add(bend);
    for (const horizontal of [false, true]) {
      const end = new T.Group();
      end.position.set(horizontal ? 1 : 1 - radius, horizontal ? radius - 1 : -1, 0);
      end.rotation.z = horizontal ? -Math.PI / 2 : Math.PI;
      for (const [geometry, material, offset] of [
        [tube, pvc, 1.1], [socket, pvc, 2.2], [stripe, band, 1.98], [opening, bore, 2.54],
      ]) {
        const part = mesh(geometry, material);
        part.position.y = offset;
        end.add(part);
      }
      model.add(end);
    }
  }

  let frame = 0;
  function tilt(x, y) {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => {
      if (!menu.open) return;
      model.rotation.set(-0.16 + y * 0.28, -0.6 + x * 0.42, -0.16);
      renderer.render(scene, camera);
    });
  }
  const panel = menu.querySelector('.contact-popover');
  panel.addEventListener('pointermove', (event) => {
    const rect = panel.getBoundingClientRect();
    tilt((event.clientX - rect.left) / rect.width - 0.5, (event.clientY - rect.top) / rect.height - 0.5);
  });
  panel.addEventListener('pointerleave', () => tilt(0, 0));
  menu.addEventListener('toggle', () => tilt(0, 0));
  tilt(0, 0);
}
