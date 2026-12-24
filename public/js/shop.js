// Chọn cỡ ống, danh sách báo giá, lọc phụ kiện và gửi yêu cầu.
import { dropIntoCart, rearrange } from './motion.js';

const STORAGE_KEY = 'bao-gia-v1';

const money = (value) => `${Math.round(value).toLocaleString('vi-VN')} đ`;
const decimal = (value) => String(value).replace('.', ',');

function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}

export function startShop(data) {
  const lines = new Map(data.lines.map((l) => [l.id, l]));
  const products = new Map(data.products.map((p) => [p.id, p]));
  const selected = {};
  const sizeListeners = [];

  // ---------- Danh sách báo giá ----------
  const describe = (item) => {
    if (item.type === 'line') {
      const line = lines.get(item.id);
      const size = line?.sizes.find((s) => s.d === item.d);
      if (!size) return null;
      const units = Math.ceil(item.qty / line.unitLength);
      return {
        name: `${line.name} Ø${size.d}`,
        detail: `${item.qty} m, ${units} ${line.unitName} ${decimal(line.unitLength)} m`,
        total: units * line.unitLength * size.price,
      };
    }
    const product = products.get(item.id);
    return product && { name: product.name, detail: `${item.qty} ${product.unit}`, total: item.qty * product.price };
  };

  function load() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
      return Array.isArray(saved) ? saved.filter((i) => i?.qty > 0 && describe(i)) : [];
    } catch {
      return [];
    }
  }

  let cart = load();
  const cartBox = document.querySelector('[data-cart]');
  const emptyMessage = cartBox.firstElementChild;

  function saveCart() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(cart));
    } catch {
      // Trình duyệt chặn lưu trữ: danh sách vẫn dùng được đến khi đóng trang.
    }
    for (const badge of document.querySelectorAll('[data-count]')) {
      badge.textContent = cart.length;
      badge.hidden = !cart.length;
      badge.setAttribute('aria-label', `${cart.length} mặt hàng`);
    }
    if (!cart.length) return cartBox.replaceChildren(emptyMessage);
    const rows = cart.map((item) => ({ item, ...describe(item) }));
    const list = el(
      'ul',
      {},
      ...rows.map(({ item, name, detail, total }) => {
        const remove = el('button', { type: 'button', textContent: '×', ariaLabel: `Bỏ ${name} khỏi danh sách` });
        remove.addEventListener('click', () => {
          cart = cart.filter((i) => i !== item);
          saveCart();
        });
        return el('li', {}, el('div', {}, el('b', { textContent: name }), el('span', { textContent: detail })), el('output', { textContent: total ? money(total) : 'Liên hệ' }), remove);
      }),
    );
    const sum = rows.reduce((acc, r) => acc + r.total, 0);
    cartBox.replaceChildren(list, el('p', { className: 'cart-total' }, el('span', { textContent: 'Tạm tính' }), el('span', { textContent: money(sum) })));
  }

  function addToCart(item) {
    const same = cart.find((i) => i.type === item.type && i.id === item.id && i.d === item.d);
    if (same) same.qty += item.qty;
    else cart.push(item);
    saveCart();
  }

  function confirmOn(button, text) {
    button.dataset.label ??= button.textContent;
    button.textContent = text;
    button.classList.add('added');
    clearTimeout(button.timer);
    button.timer = setTimeout(() => {
      button.textContent = button.dataset.label;
      button.classList.remove('added');
    }, 1600);
  }

  // ---------- Chọn cỡ ống ----------
  for (const form of document.querySelectorAll('[data-picker]')) {
    const line = lines.get(form.dataset.picker);
    const meters = form.elements.meters;
    const find = (name) => form.querySelector(`[data-${name}]`);
    const pick = () => {
      const d = Number(form.querySelector('input[type=radio]:checked')?.value);
      return line.sizes.find((s) => s.d === d) ?? line.sizes[0];
    };
    const refresh = () => {
      const size = pick();
      find('price').textContent = size.price ? money(size.price) : 'Giá liên hệ';
      find('spec').textContent = `Ø${size.d}, dày ${decimal(size.wall)} mm, PN${decimal(size.pn)}`;
      const wanted = Number(meters.value);
      if (!(wanted >= 1)) return find('estimate').replaceChildren('Nhập số mét để xem tạm tính.');
      const units = Math.ceil(wanted / line.unitLength);
      find('estimate').replaceChildren(
        `${units} ${line.unitName} ${decimal(line.unitLength)} m, khoảng `,
        el('strong', { textContent: money(units * line.unitLength * size.price) }),
      );
    };
    selected[line.id] = pick();
    refresh();
    form.addEventListener('input', () => {
      refresh();
      const size = pick();
      if (size === selected[line.id]) return;
      selected[line.id] = size;
      for (const listener of sizeListeners) listener(line.id, size);
    });
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      addToCart({ type: 'line', id: line.id, d: pick().d, qty: Math.ceil(Number(meters.value)) });
      confirmOn(form.querySelector('[type=submit]'), 'Đã thêm');
      dropIntoCart(form.querySelector('[type=submit]'));
    });
  }

  // ---------- Phụ kiện ----------
  for (const button of document.querySelectorAll('[data-add]')) {
    button.addEventListener('click', () => {
      addToCart({ type: 'product', id: button.dataset.add, qty: 1 });
      const { qty } = cart.find((i) => i.type === 'product' && i.id === button.dataset.add);
      confirmOn(button, `Có ${qty}`);
      dropIntoCart(button);
    });
  }

  const filters = [...document.querySelectorAll('[data-filter]')];
  for (const button of filters) {
    button.addEventListener('click', () => {
      for (const other of filters) other.setAttribute('aria-pressed', String(other === button));
      const items = [...document.querySelectorAll('[data-category]')];
      rearrange(items, () => {
        for (const item of items) item.hidden = Boolean(button.dataset.filter) && item.dataset.category !== button.dataset.filter;
      });
    });
  }

  // ---------- Nút Liên hệ: bấm ra ngoài, chọn một mục hoặc nhấn Esc thì đóng ----------
  const menu = document.querySelector('[data-contact-menu]');
  document.addEventListener('click', (event) => {
    if (!menu.contains(event.target) || event.target.closest('a')) menu.open = false;
  });
  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || !menu.open) return;
    menu.open = false;
    menu.querySelector('summary').focus();
  });

  // ---------- Gửi yêu cầu ----------
  const form = document.querySelector('[data-quote-form]');
  const message = form.querySelector('[data-form-message]');
  const say = (text, tone) => {
    message.textContent = text;
    message.className = `form-message ${tone}`;
  };
  const fail = (field, text) => {
    field.setAttribute('aria-invalid', 'true');
    field.focus();
    say(text, 'bad');
  };
  form.addEventListener('input', (event) => {
    event.target.removeAttribute('aria-invalid');
    say('', '');
  });
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const { name, phone, address, note, website } = form.elements;
    if (!name.value.trim()) return fail(name, 'Nhập tên để cửa hàng biết gọi cho ai.');
    if (!/^\d{9,12}$/.test(phone.value.replace(/\D/g, ''))) return fail(phone, 'Nhập số điện thoại có 9 đến 12 chữ số.');
    if (!cart.length && !note.value.trim()) return fail(note, 'Danh sách đang trống. Chọn hàng ở trên hoặc ghi thứ bạn cần vào đây.');

    const submit = form.querySelector('[type=submit]');
    submit.disabled = true;
    say('Đang gửi…', '');
    try {
      const response = await fetch('/api/quotes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: name.value, phone: phone.value, address: address.value, note: note.value, website: website.value, items: cart }),
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(body.error ?? 'Máy chủ chưa nhận được yêu cầu. Thử gửi lại.');
      cart = [];
      saveCart();
      form.reset();
      say('Đã gửi. Cửa hàng sẽ gọi lại trong ngày làm việc.', 'good');
    } catch (error) {
      say(error instanceof TypeError ? 'Không kết nối được. Kiểm tra mạng rồi gửi lại.' : error.message, 'bad');
    } finally {
      submit.disabled = false;
    }
  });

  saveCart();
  return {
    selectedSizes: () => ({ ...selected }),
    onSize: (listener) => sizeListeners.push(listener),
  };
}
