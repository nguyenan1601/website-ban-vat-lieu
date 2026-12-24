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
    sectionTop: rect(el.closest('section')).top,
    ...rect(el),
  }));
  const steps = [...document.querySelectorAll('[data-step]')].map((el) => rect(el));
  const pool = document.querySelector('.pool');
  const mobile = W <= MOBILE;
  return {
    W,
    mobile,
    scale: mobile ? Math.min(0.8, Math.max(0.62, W / 560)) : Math.min(1.12, Math.max(0.68, W / 1440)),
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

  let x = hero.x;
  if (mobile) {
    x = hero.x + hero.width * 0.12;
    add(W + OFF, hero.top + 62, main, { kind: 'end' });
    add(x, hero.top + 62, main, { stage: hero });
  } else {
    add(x, hero.top - OFF, main, { kind: 'end', stage: hero });
  }

  // Rẽ ngang ngay ranh giới hai vùng; đổi loại ống ở giữa đoạn ngang.
  let spec = main;
  let side = -1;
  const turn = (y, nextX, nextSpec) => {
    add(x, y, spec);
    if (nextSpec !== spec) add((Math.max(0, Math.min(W, x)) + Math.max(0, Math.min(W, nextX))) / 2, y, nextSpec, { kind: 'reducer' });
    x = nextX;
    spec = nextSpec;
  };

  if (mobile) {
    turn(hero.bottom - 64, -OFF, main);
    add(x, hero.bottom - 64, main);
    for (const s of lines) {
      const y = (s.top + s.bottom) / 2 + 14;
      add(x, y, s.line, { stage: s });
      spec = s.line;
      x = side < 0 ? W + OFF : -OFF;
      side = -side;
      add(x, y, spec);
    }
  } else {
    for (const s of lines) {
      turn(s.top, s.x, s.line);
      add(s.x, s.top, s.line, { stage: s });
    }
  }

  const leave = (y, toX) => {
    if (x !== toX) {
      add(x, y, spec);
      x = toX;
      add(x, y, spec);
    }
  };
  const last = lines.at(-1) ?? hero;
  if (rail) {
    if (!mobile) leave(last.bottom, -OFF);
    else if (x > 0) leave(rail.sectionTop, -OFF); // băng qua khoảng trống giữa hai mục, tránh kệ hàng
    spec = main;
    const y = mobile ? (rail.top + rail.bottom) / 2 - 10 : rail.top + (rail.bottom - rail.top) * 0.36;
    add(x, y, main, { stage: rail });
    x = W + OFF;
    add(x, y, main);
  } else {
    leave(last.bottom, W + OFF);
    spec = main;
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
