// Chọn cỡ ống, danh sách báo giá, lọc phụ kiện và gửi yêu cầu.
import { isEnglish, t } from './preferences.js';
import { dropIntoCart, rearrange } from './motion.js';

const STORAGE_KEY = 'bao-gia-v1';
const MAX_QTY = 1_000_000;

const money = (value) => t(`${Math.round(value).toLocaleString('vi-VN')} đ`);
const decimal = (value) => isEnglish() ? String(value) : String(value).replace('.', ',');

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
    return product && { name: t(product.name), detail: `${item.qty} ${product.unit}`, total: item.qty * product.price };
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
  const emptyMessage = cartBox?.firstElementChild;
  const strip = document.querySelector('[data-quote-strip]');
  const quoteForm = document.querySelector('[data-quote-form]');
  const minimumHint = quoteForm?.querySelector('[data-min-order]');
  const submit = quoteForm?.querySelector('[type=submit]');
  let sending = false;

  function updateMinimum() {
    const minimum = Number(minimumHint.dataset.minOrder);
    const shortages = [];
    const groups = new Map();
    for (const item of cart) {
      const line = item.type === 'line' && lines.get(item.id);
      const product = products.get(item.id);
      const key = line ? `line:${line.id}` : product.groupKey;
      if (!groups.has(key)) groups.set(key, {
        name: t(line ? line.name : product.groupName),
        unit: line ? line.unitName : product.unit, quantity: 0,
      });
      groups.get(key).quantity += line ? Math.ceil(item.qty / line.unitLength) : Number(item.qty);
    }
    for (const { name, unit, quantity } of groups.values()) {
      if (quantity >= minimum) continue;
      shortages.push(isEnglish() ? `${name}: add ${minimum - quantity} more.`
        : `${name}: cần thêm ${minimum - quantity} ${unit}.`);
    }
    minimumHint.hidden = !shortages.length;
    minimumHint.textContent = !shortages.length ? '' : isEnglish()
      ? `Minimum order is ${minimum} units per product line. Please adjust your order: ${shortages.join(' ')}`
      : `Đặt tối thiểu ${minimum} cái cho mỗi dòng sản phẩm. Vui lòng tăng số lượng để đặt lại: ${shortages.join(' ')}`;
    submit.disabled = sending || !cart.length || shortages.length > 0 || !!cartBox.querySelector('input:invalid');
  }

  window.addEventListener('pageshow', (event) => {
    if (event.persisted) {
      cart = load();
      renderCart();
    }
  });

  function storeCart() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(cart));
    } catch {
      // Trình duyệt chặn lưu trữ: danh sách vẫn dùng được đến khi đóng trang.
    }
  }

  function saveCart() {
    storeCart();
    renderCart();
  }

  function renderCart() {
    for (const badge of document.querySelectorAll('[data-count]')) {
      badge.textContent = cart.length;
      badge.hidden = !cart.length;
      badge.setAttribute('aria-label', isEnglish() ? `${cart.length} items` : `${cart.length} mặt hàng`);
    }
    const rows = cart.map((item) => ({ item, ...describe(item) }));
    const total = () => (rows.every((r) => r.total) ? money(rows.reduce((acc, r) => acc + r.total, 0)) : t('Giá liên hệ'));
    // Nút Báo giá trên thanh đầu trang luôn cho biết tổng tiền hiện tại.
    const showTotal = () => {
      const label = document.querySelector('[data-cart-total]');
      label.textContent = cart.length ? total() : '';
      label.hidden = !cart.length;
    };
    showTotal();
    if (strip) {
      const count = cart.length;
      strip.classList.toggle('has-items', count > 0);
      strip.querySelector('[data-strip-count]').textContent = !count ? t('Cần báo giá số lượng lớn?')
        : isEnglish() ? `${count} ${count > 1 ? 'items' : 'item'} selected` : `Đã chọn ${count} mặt hàng`;
      strip.querySelector('[data-strip-total]').textContent = count ? (rows.every((r) => r.total) ? `${t('Tổng tiền')}: ` : '') + total()
        : t('Liên hệ hotline và Zalo để nhận giá tốt nhất.');
    }
    if (!cartBox) return;
    if (!cart.length) {
      cartBox.replaceChildren(emptyMessage);
      return updateMinimum();
    }
    const sum = el('span', { ariaLive: 'polite' });
    const updateSum = () => {
      sum.textContent = total();
      showTotal();
    };
    const list = el(
      'ul',
      {},
      ...rows.map((row) => {
        const { item, name, detail } = row;
        const remove = el('button', { type: 'button', ariaLabel: isEnglish() ? `Remove ${name}` : `Bỏ ${name} khỏi danh sách` }, document.getElementById('remove-icon').content.cloneNode(true));
        remove.addEventListener('click', () => {
          cart = cart.filter((i) => i !== item);
          saveCart();
        });
        const amount = el('output', { textContent: row.total ? money(row.total) : t('Liên hệ') });
        const info = el('span', { textContent: detail });
        if (item.type === 'product') {
          const product = products.get(item.id);
          const qty = el('input', {
            type: 'number', min: 1, max: MAX_QTY, required: true, inputMode: 'numeric',
            value: item.qty, ariaLabel: isEnglish() ? `Quantity for ${name}` : `Số lượng ${name}`,
          });
          qty.addEventListener('input', () => {
            if (!qty.validity.valid) return;
            item.qty = qty.valueAsNumber;
            row.total = item.qty * product.price;
            amount.textContent = row.total ? money(row.total) : t('Liên hệ');
            updateSum();
            storeCart();
          });
          info.replaceChildren(qty, ' ' + t(product.unit));
        }
        return el('li', {}, el('div', {}, el('b', { textContent: name }), info), amount, remove);
      }),
    );
    updateSum();
    cartBox.replaceChildren(list, el('p', { className: 'cart-total' }, el('span', { textContent: t('Tổng tiền') }), sum));
    updateMinimum();
  }

  function addToCart(item) {
    const same = cart.find((i) => i.type === item.type && i.id === item.id && i.d === item.d);
    if (same) same.qty = Math.min(MAX_QTY, same.qty + item.qty);
    else cart.push(item);
    saveCart();
  }

  function confirmOn(button, text) {
    const label = button.closest('.item') ? 'Thêm' : 'Thêm vào báo giá';
    button.firstChild.data = text;
    button.classList.add('added');
    clearTimeout(button.timer);
    button.timer = setTimeout(() => {
      button.firstChild.data = t(label);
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
      find('price').textContent = size.price ? money(size.price) : t('Giá liên hệ');
      find('spec').textContent = `Ø${size.d}, ${isEnglish() ? 'wall' : 'dày'} ${decimal(size.wall)} mm, PN${decimal(size.pn)}`;
      const wanted = Number(meters.value);
      if (!(wanted >= 1)) return find('estimate').replaceChildren(t('Nhập số mét để xem tổng tiền.'));
      const units = Math.ceil(wanted / line.unitLength);
      find('estimate').replaceChildren(
        `${units} ${line.unitName} ${decimal(line.unitLength)} m, ${isEnglish() ? 'approx.' : 'khoảng'} `,
        el('strong', { textContent: money(units * line.unitLength * size.price) }),
      );
    };
    selected[line.id] = pick();
    refresh();
    document.addEventListener('localechange', refresh);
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
      confirmOn(form.querySelector('[type=submit]'), t('Đã thêm'));
      dropIntoCart(form.querySelector('[type=submit]'));
    });
  }

  // ---------- Phụ kiện: chọn cỡ, số lượng rồi thêm ----------
  const readQty = (input) => (input.validity.valid ? input.valueAsNumber : NaN);
  for (const form of document.querySelectorAll('[data-buy]')) {
    const { qty } = form.elements;
    const button = form.querySelector('[data-add]');
    const error = form.querySelector('[data-buy-error]');
    const [less, more] = form.querySelectorAll('[data-step]');
    // Đổi cỡ ở trang chi tiết là sang trang khác, nên số lượng đi theo địa chỉ.
    const sizeLinks = form.closest('.item, .product-detail').querySelectorAll('[data-detail], .size-links a');
    const refresh = () => {
      const option = form.querySelector('[name=product]:checked');
      if (option) {
        button.dataset.add = option.value;
        form.querySelector('[data-code]').textContent = option.dataset.code;
      }
      const product = products.get(button.dataset.add);
      const count = readQty(qty);
      button.setAttribute('aria-label', isEnglish() ? `Add ${t(product.name)} to quote` : `Thêm ${product.name} vào báo giá`);
      form.querySelector('[data-subtotal-label]').hidden = !product.price;
      form.querySelector('[data-subtotal]').textContent = !product.price ? t('Giá liên hệ') : count ? money(count * product.price) : '–';
      less.disabled = count <= 1;
      more.disabled = count >= MAX_QTY;
      for (const link of sizeLinks) {
        if (link.matches('[data-detail]')) link.pathname = `/phu-kien/${product.id}`;
        link.search = count > 1 ? `?sl=${count}` : '';
      }
    };
    const clearError = () => {
      qty.removeAttribute('aria-invalid');
      error.textContent = '';
    };
    for (const step of [less, more]) {
      step.addEventListener('click', () => {
        const next = (readQty(qty) || 0) + Number(step.dataset.step);
        qty.value = Math.min(MAX_QTY, Math.max(1, next));
        clearError();
        refresh();
      });
    }
    form.addEventListener('input', () => {
      clearError();
      refresh();
    });
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      const count = readQty(qty);
      if (!count) {
        qty.setAttribute('aria-invalid', 'true');
        qty.focus();
        error.textContent = t('Nhập số lượng nguyên từ 1 đến 1.000.000.');
        return;
      }
      const id = button.dataset.add;
      addToCart({ type: 'product', id, qty: count });
      const inCart = cart.find((i) => i.type === 'product' && i.id === id).qty;
      confirmOn(button, isEnglish() ? `${inCart} added` : `Có ${inCart}`);
      dropIntoCart(button);
    });
    if (form.closest('.product-detail')) {
      const carried = new URLSearchParams(location.search).get('sl');
      if (/^\d{1,7}$/.test(carried) && carried >= 1 && carried <= MAX_QTY) qty.value = carried;
    }
    document.addEventListener('localechange', () => {
      clearError();
      refresh();
    });
    refresh();
  }

  const clip = document.querySelector('.clip-dialog');
  if (clip) {
    const tabs = document.querySelectorAll('[data-gallery]');
    const grid = document.querySelector('.gallery-grid');
    const more = document.querySelector('[data-gallery-more]');
    const videos = grid.querySelectorAll('.clips');
    const photos = grid.querySelectorAll('li:not(.clips)');
    photos.forEach((photo, index) => videos[index]?.after(photo));
    let active = 'all';
    function showGallery(type, expanded = false) {
      active = type;
      for (const tab of tabs) tab.setAttribute('aria-pressed', String(tab.dataset.gallery === type));
      let count = 0;
      for (const item of grid.children) {
        const matches = type === 'all' || type === (item.dataset.galleryType || 'anh-cong-trinh');
        if (matches) count++;
        item.hidden = !matches || (!expanded && count > 8);
      }
      more.hidden = count <= 8;
      more.setAttribute('aria-expanded', String(expanded));
      more.firstElementChild.hidden = expanded;
      more.lastElementChild.hidden = !expanded;
    }
    for (const tab of tabs) tab.addEventListener('click', () => showGallery(tab.dataset.gallery));
    more.addEventListener('click', () => showGallery(active, more.getAttribute('aria-expanded') !== 'true'));
    showGallery([...tabs].find(tab => '#' + tab.dataset.gallery === location.hash)?.dataset.gallery || 'all');

    const video = clip.querySelector('video');
    for (const button of document.querySelectorAll('[data-video]')) {
      button.addEventListener('click', () => {
        clip.querySelector('p').textContent = button.querySelector('.clip-title').textContent;
        video.poster = button.querySelector('img').src;
        video.src = button.dataset.video;
        clip.showModal();
        video.play().catch(() => {}); // Có thể phát thủ công khi trình duyệt chặn tự phát.
      });
    }
    clip.addEventListener('click', event => { if (event.target === clip) clip.close(); });
    clip.addEventListener('close', () => {
      video.pause();
      video.removeAttribute('src');
      video.load();
    });
  }

  const dialog = document.querySelector('dialog[aria-labelledby="photo-caption"]');
  for (const button of document.querySelectorAll('.site-photo, button.item-photo')) {
    button.addEventListener('click', () => {
      const photo = button.querySelector('img');
      dialog.querySelector('img').src = button.dataset.full || photo.src;
      dialog.querySelector('p').textContent = photo.alt;
      dialog.showModal();
    });
  }
  dialog?.addEventListener('click', (event) => {
    if (event.target === dialog) dialog.close();
  });

  const filters = [...document.querySelectorAll('[data-filter]')];
  for (const button of filters) {
    button.addEventListener('click', () => {
      for (const other of filters) other.setAttribute('aria-pressed', String(other === button));
      const items = [...document.querySelectorAll('.shelf .item')];
      rearrange(items, () => {
        for (const item of items) {
          const size = button.dataset.filter;
          const option = [...item.querySelectorAll('[data-category]')].find((o) => o.dataset.category === size);
          item.hidden = Boolean(size) && !option;
          if (!option) continue;
          option.checked = true;
          option.dispatchEvent(new Event('input', { bubbles: true }));
        }
      });
    });
  }

  // Chọn cỡ ngay đầu trang thì danh mục bên dưới lọc sẵn cỡ đó.
  // Danh mục dài thì đường dẫn sang trang Phụ kiện kèm nhóm hàng cần lọc.
  const wanted = new URLSearchParams(location.search).get('loai');
  if (wanted) filters.find((f) => f.dataset.filter === wanted)?.click();
  for (const link of document.querySelectorAll('[data-size][href^="#"]')) {
    link.addEventListener('click', () => filters.find((f) => f.dataset.filter === link.dataset.size)?.click());
  }

  // ---------- Nút Liên hệ: bấm ra ngoài, chọn một mục hoặc nhấn Esc thì đóng ----------
  const menu = document.querySelector('[data-contact-menu]');
  document.addEventListener('click', (event) => {
    // Bấm vào phần nền tối (thuộc chính thẻ details) cũng là bấm ra ngoài.
    if (!menu.contains(event.target) || event.target === menu || event.target.closest('a')) menu.open = false;
  });
  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || !menu.open) return;
    menu.open = false;
    menu.querySelector('summary').focus();
  });

  document.addEventListener('localechange', () => {
    renderCart();
    for (const button of document.querySelectorAll('button.added')) {
      clearTimeout(button.timer);
      button.classList.remove('added');
    }
  });
  saveCart();
  if (quoteForm) startQuoteForm(quoteForm);

  // ---------- Gửi yêu cầu ----------
  function startQuoteForm(form) {
    const message = form.querySelector('[data-form-message]');
    const say = (text, tone) => {
      message.dataset.original = text;
      message.textContent = t(text);
      message.className = `form-message ${tone}`;
    };
    const fail = (field, text) => {
      field.setAttribute('aria-invalid', 'true');
      field.focus();
      say(text, 'bad');
    };
    form.addEventListener('input', (event) => {
      if (cartBox.contains(event.target)) updateMinimum();
      event.target.removeAttribute('aria-invalid');
      say('', '');
    });
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      const { name, phone, address, note, website } = form.elements;
      const invalidQty = cartBox.querySelector('input:invalid');
      if (invalidQty) return fail(invalidQty, 'Nhập số lượng nguyên từ 1 đến 1.000.000.');
      if (submit.disabled) return;
      if (!name.value.trim()) return fail(name, 'Nhập tên để cửa hàng biết gọi cho ai.');
      if (!/^\d{9,12}$/.test(phone.value.replace(/\D/g, ''))) return fail(phone, 'Nhập số điện thoại có 9 đến 12 chữ số.');
      sending = true;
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
        say('Đã gửi. APEC sẽ liên hệ với bạn để xác nhận.', 'good');
      } catch (error) {
        say(error instanceof TypeError ? 'Không kết nối được. Kiểm tra mạng rồi gửi lại.' : error.message, 'bad');
      } finally {
        sending = false;
        updateMinimum();
      }
    });
    document.addEventListener('localechange', () => {
      message.textContent = t(message.dataset.original ?? '');
    });
  }

  return {
    selectedSizes: () => ({ ...selected }),
    onSize: (listener) => sizeListeners.push(listener),
  };
}
