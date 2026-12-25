// Đọc vị trí các khung [data-stage] trên trang rồi tính đường đi của ống. Tọa độ là pixel, gốc ở góc trên trái trang.

export const MOBILE = 820;
const OFF = 320; // ống đi ra ngoài mép màn hình bao xa trước khi rẽ

export function pipeRadius(d, scale) {
  return Math.max(9, 6.1 * Math.sqrt(d) * scale);
}

export function measure() {
  const W = document.documentElement.clientWidth;
  const rect = (el) => {
    const r = el.getBoundingClientRect();
    return { x: r.left + r.width / 2, top: r.top + scrollY, bottom: r.bottom + scrollY, width: r.width };
  };
  const stages = [...document.querySelectorAll('[data-stage]')].map((el) => ({
    type: el.dataset.stage,
    line: el.dataset.stageLine,
    ...rect(el),
  }));
  const steps = [...document.querySelectorAll('[data-step]')].map((el) => rect(el));
  const pool = document.querySelector('.pool');
  const mobile = W <= MOBILE;
  return {
    W,
    mobile,
    scale: mobile ? Math.min(0.72, W / 1050) : Math.min(1.12, Math.max(0.68, W / 1440)),
    stages,
    steps,
    poolTop: pool ? rect(pool).top : 0,
    height: document.documentElement.scrollHeight,
  };
}

/**
 * Trả về danh sách điểm. Mỗi điểm mang `spec` là loại ống của đoạn đi ra từ nó,
 * `kind` là cách nối tại điểm đó: corner (cút), reducer (côn thu), end.
 */
export function buildRoute(layout) {
  const { W, mobile, stages } = layout;
  const points = [];
  const add = (x, y, spec, extra) => points.push({ x, y, spec, kind: 'corner', ...extra });

  const hero = stages.find((s) => s.type === 'valve');
  const lines = stages.filter((s) => s.type === 'line');
  const rail = stages.find((s) => s.type === 'rail');
  const tap = stages.find((s) => s.type === 'tap');
  const main = 'main';

  const edge = lines[0]?.x ?? W * 0.12;
  let x = mobile && !lines.length && !rail ? W - edge : hero.x;
  add(x, hero.top - OFF, main, { kind: 'end', stage: hero });

  // Rẽ ngang ngay ranh giới hai vùng; đổi loại ống ở giữa đoạn ngang.
  let spec = main;
  const turn = (y, nextX, nextSpec) => {
    add(x, y, spec);
    if (nextSpec !== spec || nextSpec === main) add((x + nextX) / 2, y, nextSpec, { kind: 'reducer' });
    x = nextX;
    spec = nextSpec;
  };

  for (const s of lines) {
    turn(s.top, s.x, s.line);
    add(s.x, s.top, s.line, { stage: s });
  }

  const leave = (y, toX) => {
    if (x !== toX) {
      add(x, y, spec);
      x = toX;
      add(x, y, spec);
    }
  };
  const last = lines.at(-1) ?? hero;
  // Trên điện thoại, đi dọc lề tới phần giao hàng rồi sang phải tới vòi.
  if (mobile) {
    const nextX = rail ? edge : W - edge;
    if (Math.abs(x - nextX) < 1) {
      add(x, last.bottom, main, { kind: 'reducer' });
    } else {
      turn(last.bottom, nextX, main);
      add(x, last.bottom, main);
    }
  }
  if (rail) {
    if (!mobile) leave(last.bottom, -OFF);
    const y = mobile ? (rail.top + rail.bottom) / 2 - 10 : rail.top + (rail.bottom - rail.top) * 0.36;
    add(x, y, main, { stage: rail });
    x = mobile ? W - edge : W + OFF;
    add(x, y, main);
  } else if (!mobile) {
    leave(last.bottom, W + OFF);
  }
  if (tap) {
    const y = mobile ? tap.top + 96 : tap.top + Math.min(330, (tap.bottom - tap.top) * 0.36);
    add(x, y, main, { stage: tap });
    add(tap.x + (mobile ? 74 : 60) * layout.scale, y, main, { kind: 'end' });
  }

  // Bỏ các điểm trùng nhau.
  return points.filter((p, i) => {
    const q = points[i + 1];
    if (q && Math.abs(p.x - q.x) < 1 && Math.abs(p.y - q.y) < 1) {
      q.kind = p.kind === 'end' ? 'end' : q.kind;
      return false;
    }
    return true;
  });
}
