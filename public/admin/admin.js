import { english } from '../js/preferences.js';
// Trang quản trị. Sửa trên bản nháp trong bộ nhớ; chỉ khi bấm "Lưu thay đổi" mới gửi lên server.
const app = document.getElementById('app');
const money = (n) => `${Math.round(n).toLocaleString('vi-VN')} đ`;

const root = document.documentElement;
const THEME_KEY = 'admin-theme';
try {
  root.dataset.theme = localStorage.getItem(THEME_KEY) || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
} catch {
  root.dataset.theme = 'light';
}

const state = { saved: null, draft: null, quotes: [], quoteFilter: '', page: 'quotes', animatePage: false, open: null, menuOpen: false, message: ['', ''] };

// ---------- Tiện ích ----------
function h(tag, props, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props ?? {})) {
    if (value == null || value === false) continue;
    if (key.startsWith('on')) node.addEventListener(key.slice(2), value);
    else if (key in node && key !== 'list') node[key] = value;
    else node.setAttribute(key, value === true ? '' : value);
  }
  node.append(...children.flat().filter((c) => c != null && c !== false));
  return node;
}

async function api(path, { method = 'GET', body, raw } = {}) {
  let response;
  try {
    response = await fetch(`/api/admin${path}`, {
      method,
      headers: raw ? { 'Content-Type': raw.type } : body ? { 'Content-Type': 'application/json' } : {},
      body: raw ?? (body && JSON.stringify(body)),
    });
  } catch {
    throw new Error('Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại.');
  }
  if (response.headers.get('content-type')?.includes('text/html')) return response.text();
  const data = await response.json().catch(() => ({}));
  if (response.status === 401 && path !== '/login') {
    showLogin(data.error, Boolean(state.draft));
  }
  if (!response.ok) throw new Error(data.error ?? 'Máy chủ gặp lỗi. Thử lại sau ít phút.');
  return data;
}

async function downloadExcel(path, fallbackName, body) {
  let response;
  try {
    response = await fetch(`/api/admin${path}`, body && {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    });
  } catch {
    throw new Error('Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại.');
  }
  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    if (response.status === 401) showLogin(data.error, Boolean(state.draft));
    throw new Error(data.error ?? 'Không xuất được file Excel. Thử lại sau ít phút.');
  }
  const disposition = response.headers.get('content-disposition') ?? '';
  const filename = /filename="([^"]+)"/i.exec(disposition)?.[1] || fallbackName;
  const url = URL.createObjectURL(await response.blob());
  const link = h('a', { href: url, download: filename, hidden: true });
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return filename;
}

function exportButton(label, path, { fallbackName, small = false, disabled = false, warnDirty = false, title } = {}) {
  const text = h('span', {}, label);
  const button = h(
    'button',
    {
      type: 'button',
      className: small ? 'button small' : 'button',
      disabled,
      title: title || label,
      onclick: async () => {
        button.disabled = true;
        text.textContent = 'Đang xuất…';
        try {
          await downloadExcel(path, fallbackName);
          state.message = [
            warnDirty && isDirty()
              ? 'Đã xuất Excel từ dữ liệu đã lưu. Bấm "Lưu thay đổi" để xuất kèm chỉnh sửa mới.'
              : 'Đã tải xuống file Excel.',
            'good',
          ];
          renderSaveBar();
        } catch (error) {
          state.message = [error.message, 'bad'];
          if (saveBox?.isConnected) renderSaveBar();
        } finally {
          button.disabled = disabled;
          text.textContent = label;
        }
      },
    },
    glyph('download'),
    text,
  );
  return button;
}

function pageHeader(title, hint, ...actions) {
  return h(
    'header',
    { className: actions.length ? 'page-head' : '' },
    h('div', { className: 'page-head-copy' }, h('h1', {}, title), hint && h('p', { className: 'hint' }, hint)),
    actions.length > 0 && h('div', { className: 'page-actions' }, ...actions),
  );
}

const isDirty = () => JSON.stringify(state.draft) !== JSON.stringify(state.saved);

function touch() {
  state.message = ['', ''];
  renderSaveBar();
}

// ---------- Ô nhập ----------
function field(label, target, key, { span = 3, type = 'text', rows, hint, max, step, options, onchange } = {}) {
  const set = (value) => {
    target[key] = value;
    touch();
    onchange?.(value);
  };
  let control;
  if (options) {
    control = h('select', { onchange: (e) => set(e.target.value) }, options.map(([value, text]) => h('option', { value, selected: String(target[key]) === String(value) }, text)));
  } else if (rows) {
    control = h('textarea', { rows, maxLength: max ?? 1000, value: target[key], oninput: (e) => set(e.target.value) });
  } else if (type === 'number') {
    control = h('input', { type, min: 0, step: step ?? 'any', value: target[key], inputMode: 'decimal', oninput: (e) => set(e.target.value === '' ? '' : Number(e.target.value)) });
  } else {
    control = h('input', { type, value: target[key], ...(type === 'color' ? {} : { maxLength: max ?? 200 }), oninput: (e) => set(e.target.value) });
  }
  return h('label', { className: `f s${span}` }, label, control, hint && h('small', {}, hint));
}

const toggle = (label, target, key, onchange) =>
  h('label', { className: 'check' }, h('input', { type: 'checkbox', checked: target[key], onchange: (e) => { target[key] = e.target.checked; touch(); onchange?.(); } }), label);

const grid = (...children) => h('div', { className: 'grid' }, ...children);
const panel = (title, ...children) => h('section', { className: 'panel' }, h('h2', {}, title), ...children);

// Bấm lần đầu để hỏi lại, bấm lần hai mới xóa.
function removeButton(label, onremove) {
  const button = h('button', { type: 'button', className: 'button small danger' }, label);
  let armed = false;
  button.addEventListener('click', () => {
    if (armed) return onremove();
    armed = true;
    button.textContent = 'Bấm lần nữa để xóa';
    setTimeout(() => {
      armed = false;
      button.textContent = label;
    }, 3500);
  });
  return button;
}

// Nhấn giữ đủ thời gian mới xóa, tránh bấm nhầm.
function holdRemoveButton(label, onremove, duration = 500) {
  const button = h(
    'button',
    { type: 'button', className: 'button small danger hold', title: 'Nhấn giữ để xóa', style: `--hold-ms:${duration}ms` },
    h('span', { className: 'hold-label' }, label),
  );
  const text = button.firstChild;
  let timer = 0;
  let hintTimer = 0;
  let holding = false;
  let fired = false;

  const stop = (showHint = false) => {
    if (!holding) return;
    holding = false;
    clearTimeout(timer);
    timer = 0;
    button.classList.remove('holding');
    if (fired) return;
    if (showHint) {
      text.textContent = 'Giữ để xóa';
      clearTimeout(hintTimer);
      hintTimer = setTimeout(() => { text.textContent = label; }, 1600);
    } else {
      text.textContent = label;
    }
  };

  const start = () => {
    if (holding || fired || button.disabled) return;
    holding = true;
    clearTimeout(hintTimer);
    text.textContent = 'Giữ để xóa…';
    button.classList.add('holding');
    timer = setTimeout(() => {
      fired = true;
      holding = false;
      button.classList.remove('holding');
      button.disabled = true;
      text.textContent = 'Đang xóa…';
      Promise.resolve(onremove()).finally(() => {
        fired = false;
        if (button.isConnected) {
          button.disabled = false;
          text.textContent = label;
        }
      });
    }, duration);
  };

  button.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    start();
  });
  button.addEventListener('pointerup', () => stop(true));
  button.addEventListener('pointerleave', () => stop(false));
  button.addEventListener('pointercancel', () => stop(false));
  button.addEventListener('blur', () => stop(false));
  button.addEventListener('contextmenu', (e) => e.preventDefault());
  button.addEventListener('keydown', (e) => {
    if (e.key === ' ' || e.key === 'Enter') {
      e.preventDefault();
      if (!e.repeat) start();
    }
  });
  button.addEventListener('keyup', (e) => {
    if (e.key === ' ' || e.key === 'Enter') {
      e.preventDefault();
      stop(true);
    }
  });
  return button;
}

function moveButtons(list, index) {
  const move = (step) => () => {
    [list[index], list[index + step]] = [list[index + step], list[index]];
    touch();
    renderMain();
  };
  return [
    h('button', { type: 'button', className: 'icon', ariaLabel: 'Đưa lên trên', title: 'Đưa lên trên', disabled: index === 0, onclick: move(-1) }, glyph('up')),
    h('button', { type: 'button', className: 'icon', ariaLabel: 'Đưa xuống dưới', title: 'Đưa xuống dưới', disabled: index === list.length - 1, onclick: move(1) }, glyph('down')),
  ];
}

function entry({ key, media, title, subtitle, list, index, body }) {
  const open = state.open === key;
  const item = list[index];
  return h(
    'div',
    { className: open ? 'entry open' : 'entry' },
    h(
      'div',
      { className: 'head' },
      media,
      h('button', { type: 'button', className: 'title', ariaExpanded: String(open), onclick: () => { state.open = open ? null : key; renderMain(); } }, h('span', { className: 'title-copy' }, h('b', {}, title), h('span', {}, subtitle)), glyph('chevron')),
      item.visible === false && h('span', { className: 'tag' }, 'Đang ẩn'),
      ...moveButtons(list, index),
    ),
    open && h('div', { className: 'body' }, ...body()),
  );
}

// Thu nhỏ ảnh ngay trên máy người dùng trước khi tải lên.
let pendingUploads = 0;

async function shrinkImage(file, transparent) {
  const bitmap = await createImageBitmap(file).catch(() => null);
  if (!bitmap) throw new Error('Không đọc được ảnh này. Chọn ảnh PNG, JPG hoặc WebP.');
  const scale = Math.min(1, 1000 / Math.max(bitmap.width, bitmap.height));
  const canvas = h('canvas', { width: Math.round(bitmap.width * scale), height: Math.round(bitmap.height * scale) });
  const g = canvas.getContext('2d');
  g.fillStyle = '#ffffff';
  if (!transparent) g.fillRect(0, 0, canvas.width, canvas.height);
  g.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  const encode = (type) => new Promise((resolve) => canvas.toBlob(resolve, type, 0.86));
  const webp = await encode('image/webp');
  return webp?.type === 'image/webp' ? webp : encode('image/jpeg');
}

function imageField(product, key = 'image', label = 'Đổi ảnh', optional = false) {
  const message = h('p', { className: 'message bad', role: 'status' });
  const preview = h('img', { className: 'thumb big', src: product[key] || '/img/icon.svg', alt: '' });
  const input = h('input', {
    type: 'file',
    accept: 'image/png,image/jpeg,image/webp,image/avif',
    hidden: true,
    onchange: async () => {
      const [file] = input.files;
      if (!file) return;
      message.textContent = 'Đang tải ảnh lên…';
      pendingUploads++;
      input.disabled = true;
      try {
        const { url } = await api('/upload', { method: 'POST', raw: await shrinkImage(file, key !== 'image') });
        product[key] = url;
        if (key === 'image' && product.thumb?.startsWith('/gallery/')) product.thumb = '';
        preview.src = url;
        message.textContent = '';
        touch();
      } catch (error) {
        message.textContent = error.message;
      }
      pendingUploads--;
      input.disabled = false;
      input.value = '';
    },
  });
  return h('div', { className: 'row' }, preview, h('div', {}, h('button', { type: 'button', className: 'button small', onclick: () => input.click() }, label), input,
    optional && h('button', {className:'button small',onclick:()=>{product[key]=''; touch(); renderMain();}}, 'Mặc định'), h('p', { className: 'hint' }, 'Ảnh lớn được tự thu nhỏ.'), message));
}

// ---------- Các trang ----------
const STATUS = { new: 'Mới', contacted: 'Đã gọi', done: 'Xong' };

function openApecQuote(quote) {
  const dialog = h('dialog', { className: 'apec', 'aria-label': 'Báo giá APEC', onclose: () => dialog.remove() });
  const customer = h('input', { required: true, maxLength: 150, value: quote?.name || 'Quý khách hàng' });
  const date = h('input', { type: 'date', required: true, value: new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date()) });
  const reference = h('input', { maxLength: 32, placeholder: '01', value: '01' });
  const total = h('strong', { 'aria-live': 'polite' });
  const error = h('p', { role: 'alert' });
  const submit = h('button', { type: 'submit', className: 'button' }, glyph('download'), 'Tải Excel');
  const order = [20, 25, 32].flatMap(size => [1, 2, 3].map(n => `ap0${n}-${size}`));
  const products = state.saved.products.filter(p => p.visible).map(p => {
    const size = p.category.match(/^[dø]\s*(\d+)$/i);
    const label = size && !/[dø]\s*\d+$/i.test(p.name) ? `${p.name} D${size[1]}` : p.name;
    const index = order.indexOf(p.id);
    return { id: p.id, label, unit: p.unit, price: p.price, quantity: 0, rank: index < 0 ? order.length : index };
  }).sort((a, b) => a.rank - b.rank);
  const missing = [];
  for (const item of quote?.items || []) {
    const match = item.quantity.match(/^(\d+) (.+)$/);
    if (!match || !item.productId && item.quantity.includes(' m (')) {
      missing.push(item.label);
      continue;
    }
    const qty = Number(match[1]);
    let row = products.find(p => item.productId ? p.id === item.productId : p.label === item.label);
    if (!row) {
      row = { id: item.productId, quantity: 0 };
      products.push(row);
    }
    // Dùng tên, đơn vị và đơn giá đã chốt khi khách gửi yêu cầu.
    row.label = item.label;
    row.unit = match[2];
    row.quantity += qty;
    row.price = item.total / qty;
  }
  function readPrice(input) {
    const value = Number(input.value.replaceAll(',', ''));
    return input.validity.valid ? value : 0;
  }
  function formatPrice({ target }) {
    const digits = target.value.replaceAll(',', '');
    const valid = !target.value || (/^[0-9]+$/.test(digits) && Number(digits) >= 1 && Number(digits) <= 1e10);
    target.setCustomValidity(valid ? '' : 'Nhập đơn giá nguyên từ 1 đến 10,000,000,000.');
    if (!digits || !valid) return;
    const right = target.value.slice(target.selectionStart).replaceAll(',', '').length;
    target.value = Number(digits).toLocaleString('en-US');
    const cursor = Math.max(0, target.value.length - right - Math.floor(right / 3));
    target.setSelectionRange(cursor, cursor);
  }
  const rows = products.map(({ id, label, unit, quantity, price }) => {
    const name = order.includes(id) ? label.replace(/^(Cút 90|Chếch 120)° D/, '$1 độ có đầu nong D')
      .replace(/^Ống tránh D/, 'Ống tránh có đầu nong D') : label;
    return { name, unit: unit === 'cái' ? 'Cái' : unit,
      quantity: h('input', { type: 'number', inputMode: 'numeric', 'aria-label': `Số lượng ${label}`, value: quantity || '', min: 0, max: 1e6 }),
      price: h('input', { inputMode: 'numeric', 'aria-label': `Đơn giá ${label}`, value: price ? price.toLocaleString('en-US') : '', oninput: formatPrice }),
      amount: h('output'),
      note: h('input', { maxLength: 80, 'aria-label': `Ghi chú ${label}` }) };
  });
  // Tọa độ theo bản in Excel của sheet BG, kích thước 744 × 470 điểm.
  const sheet = h('div', { className: 'apec-sheet' });
  const preview = h('img', { src: '/api/admin/export/apec/preview', alt: 'Đơn đặt hàng phụ kiện APEC',
    onerror: () => { error.textContent = 'Không tải được mẫu. Hãy mở lại phiếu.'; submit.disabled = true; } });
  // Giữ đầu và cuối bản in, thay phần thân bằng các dòng phụ kiện đã lưu.
  const head = h('div', { className: 'apec-head' }, preview,
    h('span', { className: 'apec-customer-label' }, 'Khách hàng :'),
    h('span', { className: 'apec-reason-label' }, 'Lý do :'));
  const foot = h('div', { className: 'apec-foot' }, preview.cloneNode(),
    h('span', { className: 'apec-vat' }, 'Đơn giá đã bao gồm thuế VAT'));
  function place(node, x, y, width, label) {
    node.setAttribute('aria-label', label);
    Object.assign(node.style, { left: x / 744 * 100 + '%', top: y / 188 * 100 + '%', width: width / 744 * 100 + '%' });
    head.append(node);
  }
  place(h('strong', { className: 'apec-title' }, 'ĐƠN ĐẶT HÀNG'), 564, 16, 168, 'Đơn đặt hàng');
  place(date, 597, 40, 132, 'Ngày đặt hàng');
  place(reference, 598, 55, 131, 'Số phiếu');
  place(h('span', { className: 'apec-cover', 'aria-hidden': 'true' }), 598, 70, 131, '');
  place(customer, 155, 85.5, 463, 'Khách hàng');
  const sumCell = h('output');
  const line = (...values) => h('div', { className: 'apec-line' }, values.map(v => h('div', {}, v)));
  const columns = line('STT', 'Tên nhãn hiệu, quy cách, phẩm chất\nvật tư (sản phẩm, hàng hoá)',
    'Đơn vị\ntính', 'Số lượng', 'Đơn giá', 'Thành tiền', 'Ghi chú');
  columns.classList.add('apec-columns');
  sheet.append(head, columns, ...rows.map((r, i) => line(i + 1, r.name, r.unit, r.quantity, r.price, r.amount, r.note)),
    line('III', 'Tổng cộng', '', '', '', sumCell, ''), foot);
  function recalculate() {
    let sum = 0;
    let unpriced = 0;
    for (const row of rows) {
      const qty = Number(row.quantity.value);
      const amount = qty * readPrice(row.price);
      row.price.required = qty > 0;
      if (qty && !amount) unpriced++;
      row.amount.textContent = amount ? amount.toLocaleString('en-US') : qty ? 'Chưa có giá' : '-';
      sum += amount;
    }
    sumCell.textContent = unpriced ? 'Thiếu giá' : sum.toLocaleString('en-US');
    total.textContent = unpriced ? `Cần nhập đơn giá cho ${unpriced} dòng` : `Tổng đã bao gồm VAT · ${money(sum)}`;
    if (!rows.length) {
      error.textContent = 'Chưa có phụ kiện đang hiển thị. Hãy thêm sản phẩm và lưu trước khi xuất.';
      submit.disabled = true;
    }
  }
  recalculate();
  const form = h('form', {
    oninput: recalculate,
    onsubmit: async event => {
      event.preventDefault();
      submit.disabled = true;
      try {
        await downloadExcel('/export/apec', 'bao-gia-apec.xlsx', {
          customer: customer.value, date: date.value, reference: reference.value,
          rows: rows.map(r => ({ name: r.name, unit: r.unit, quantity: Number(r.quantity.value), price: readPrice(r.price), note: r.note.value })),
        });
        dialog.close();
      } catch (e) {
        error.textContent = e.message;
      } finally {
        submit.disabled = false;
      }
    },
  },
  h('div', { className: 'row' }, h('strong', {}, 'Nhập vào các ô màu xanh. Để trống số lượng nếu chỉ báo đơn giá.'),
    exportButton('Tải mẫu gốc', '/export/apec', { small: true, fallbackName: 'bang-bao-phu-kien-ong-pvc.xlsx' })),
  missing.length > 0 && h('label', { className: 'check' }, h('input', { type: 'checkbox', required: true }),
    `Tôi đồng ý xuất thiếu các mặt hàng ngoài mẫu hoặc chưa có giá: ${missing.join(', ')}`),
  missing.length > 0 && exportButton('Tải phiếu đầy đủ tất cả mặt hàng', `/export/quotes/${quote.id}`, {
    small: true, fallbackName: 'phieu-bao-gia.xlsx',
  }),
  h('div', { className: 'scroll' }, sheet),
  error, h('div', { className: 'row' }, total,
    h('button', { type: 'button', className: 'button', onclick: () => dialog.close() }, 'Đóng'), submit));
  dialog.append(form);
  document.body.append(dialog);
  dialog.showModal();
}

function quotesPage() {
  const visibleQuotes = state.quoteFilter
    ? state.quotes.filter((q) => q.status === state.quoteFilter)
    : state.quotes;
  const filterSelect = h(
    'select',
    {
      className: 'filter-select',
      ariaLabel: 'Lọc yêu cầu theo trạng thái',
      onchange: () => {
        state.quoteFilter = filterSelect.value;
        renderMain();
      },
    },
    [['', 'Tất cả trạng thái'], ...Object.entries(STATUS)].map(([value, label]) =>
      h('option', { value, selected: state.quoteFilter === value }, label),
    ),
  );
  const exportPath = state.quoteFilter ? `/export/quotes?status=${encodeURIComponent(state.quoteFilter)}` : '/export/quotes';

  const list = visibleQuotes.map((q) => {
    const select = h(
      'select',
      {
        ariaLabel: `Trạng thái của ${q.name}`,
        onchange: async () => {
          const before = q.status;
          try {
            await api(`/quotes/${q.id}`, { method: 'PATCH', body: { status: select.value } });
            q.status = select.value;
          } catch (error) {
            select.value = before;
            state.message = [error.message, 'bad'];
          }
          render();
        },
      },
      Object.entries(STATUS).map(([value, text]) => h('option', { value, selected: q.status === value }, text)),
    );
    return h(
      'article',
      { className: 'panel quote', 'data-status': q.status },
      h('div', { className: 'row end' }, h('div', { className: 'row' }, h('h2', {}, q.name), h('span', { className: `tag status-${q.status}` }, STATUS[q.status] ?? q.status)), h('span', { className: 'hint' }, new Date(q.createdAt).toLocaleString('vi-VN', { dateStyle: 'short', timeStyle: 'short' }))),
      h('p', {}, h('a', { href: `tel:${q.phone.replace(/[^\d+]/g, '')}` }, q.phone), q.address ? `, ${q.address}` : ''),
      q.note && h('p', {}, `Ghi chú: ${q.note}`),
      q.items.length > 0 &&
        h('div', { className: 'scroll' }, h('table', {}, h('thead', {}, h('tr', {}, ['Mặt hàng', 'Số lượng', 'Tổng tiền'].map((t) => h('th', { scope: 'col' }, t)))), h('tbody', {}, q.items.map((i) => h('tr', {}, h('td', {}, i.label), h('td', {}, i.quantity), h('td', {}, i.total ? money(i.total) : 'Liên hệ'))), h('tr', {}, h('th', { scope: 'row', colSpan: 2 }, 'Tổng tiền'), h('th', {}, q.items.every((i) => i.total) ? money(q.total) : 'Liên hệ'))))),
      h(
        'div',
        { className: 'row end', style: 'margin-top:16px' },
        h('label', { className: 'row' }, 'Trạng thái', select),
        h(
          'div',
          { className: 'row' },
          h('button', {
            type: 'button', className: 'button small', onclick: () => openApecQuote(q),
            title: `Xuất báo giá của ${q.name} theo mẫu APEC`,
          }, glyph('download'), 'Xuất Excel'),
          holdRemoveButton('Xóa yêu cầu', async () => {
            try {
              await api(`/quotes/${q.id}`, { method: 'DELETE' });
              state.quotes = state.quotes.filter((x) => x !== q);
            } catch (error) {
              state.message = [error.message, 'bad'];
            }
            render();
          }),
        ),
      ),
    );
  });
  return [
    pageHeader(
      'Yêu cầu báo giá',
      'Khách gửi từ trang web sẽ hiện ở đây, mới nhất ở trên.',
      state.quotes.length > 0 && filterSelect,
      h('button', { className: 'button', onclick: () => openApecQuote() }, 'Lập báo giá APEC'),
      exportButton('Xuất danh sách Excel', exportPath, {
        fallbackName: 'yeu-cau-bao-gia.xlsx',
        disabled: visibleQuotes.length === 0,
        title: visibleQuotes.length === 0 ? 'Chưa có yêu cầu báo giá để xuất' : 'Xuất danh sách yêu cầu báo giá ra Excel',
      }),
    ),
    ...(list.length
      ? list
      : [
          h(
            'div',
            { className: 'panel empty' },
            glyph('quotes'),
            h('h2', {}, state.quoteFilter ? 'Không có yêu cầu ở trạng thái này' : 'Chưa có yêu cầu báo giá'),
            h(
              'p',
              { className: 'hint' },
              state.quoteFilter ? 'Chọn "Tất cả trạng thái" để xem toàn bộ yêu cầu.' : 'Bạn có thể gửi thử một yêu cầu từ trang web.',
            ),
          ),
        ]),
  ];
}

function linesPage() {
  const { lines } = state.draft;
  const savedLinesCount = state.saved.lines.length;
  return [
    pageHeader(
      'Dòng ống',
      'Mỗi dòng là một vùng màu trên trang. Ống 3D lấy màu, cỡ và kiểu mối nối từ đây.',
      exportButton('Xuất Excel', '/export/lines', {
        fallbackName: 'danh-sach-dong-ong.xlsx',
        disabled: savedLinesCount === 0,
        warnDirty: true,
        title: savedLinesCount === 0 ? 'Chưa có dòng ống đã lưu để xuất' : 'Xuất danh sách dòng ống và bảng cỡ ống ra Excel',
      }),
    ),
    ...lines.map((line, index) =>
      entry({
        key: line,
        media: h('span', { className: 'swatch', style: `border-color:${line.pipeColor};background:${line.background}` }),
        title: line.name || 'Dòng ống chưa đặt tên',
        subtitle: `${line.sizes.length} cỡ`,
        list: lines,
        index,
        body: () => [
          grid(
            field('Tên hiển thị', line, 'name', { max: 60 }),
            field('Mã in trên thân ống', line, 'code', { max: 30 }),
            field('Mô tả', line, 'summary', { span: 6, rows: 3, max: 500 }),
            field('Dùng cho', line, 'use', { max: 160 }),
            field('Nhiệt độ nước', line, 'temp', { max: 80 }),
            field('Cách nối', line, 'joint', { max: 80 }),
            field('Tiêu chuẩn', line, 'standard', { max: 80 }),
            field('Bán theo', line, 'unitName', { max: 20, hint: 'Ví dụ: cây, cuộn' }),
            field('Số mét mỗi cây hoặc cuộn', line, 'unitLength', { type: 'number' }),
          ),
          h('h2', {}, 'Hình 3D và màu'),
          grid(
            field('Kiểu mối nối', line, 'fitting', { span: 6, options: [['socket', 'Dán keo'], ['weld', 'Hàn nhiệt'], ['compression', 'Siết ren']] }),
            field('Màu ống', line, 'pipeColor', { span: 2, type: 'color' }),
            field('Màu nền vùng', line, 'background', { span: 2, type: 'color' }),
            h('div', { className: 'f s2' }, 'Màu sọc', h('div', { className: 'row' },
              line.stripeColor && h('input', { type: 'color', ariaLabel: 'Màu sọc', value: line.stripeColor, oninput: (e) => { line.stripeColor = e.target.value; touch(); } }),
              h('button', { type: 'button', className: 'button small', onclick: () => { line.stripeColor = line.stripeColor ? '' : '#2f7de1'; touch(); renderMain(); } }, line.stripeColor ? 'Bỏ sọc' : 'Thêm sọc'))),
          ),
          h('h2', {}, 'Cỡ ống và giá'),
          sizesTable(line),
          h('div', { className: 'row end' }, toggle('Hiện trên trang', line, 'visible', renderMain), removeButton('Xóa dòng ống này', () => { lines.splice(index, 1); touch(); renderMain(); })),
        ],
      }),
    ),
    h('button', { type: 'button', className: 'button new', onclick: () => {
      const line = { id: '', name: 'Dòng ống mới', code: '', visible: false, summary: '', use: '', temp: '', joint: '', standard: '', unitName: 'cây', unitLength: 4, fitting: 'socket', pipeColor: '#e8762d', stripeColor: '', background: '#e4eaec', sizes: [{ d: 60, wall: 3, pn: 6, price: 0 }] };
      lines.push(line);
      state.open = line;
      touch();
      renderMain();
    } }, 'Thêm dòng ống'),
  ];
}

function sizesTable(line) {
  const columns = [['d', 'Đường kính (mm)'], ['wall', 'Độ dày (mm)'], ['pn', 'Áp suất PN'], ['price', 'Giá mỗi mét (đ)']];
  return h('div', {},
    h('div', { className: 'scroll' }, h('table', {},
      h('thead', {}, h('tr', {}, columns.map(([, text]) => h('th', { scope: 'col' }, text)), h('th', {}))),
      h('tbody', {}, line.sizes.map((size, i) => h('tr', {},
        columns.map(([key, text]) => h('td', {}, h('input', { type: 'number', min: 0, step: 'any', value: size[key], ariaLabel: `${text}, dòng ${i + 1}`, oninput: (e) => { size[key] = e.target.value === '' ? '' : Number(e.target.value); touch(); } }))),
        h('td', {}, h('button', { type: 'button', className: 'icon', ariaLabel: `Xóa cỡ ${size.d}`, title: 'Xóa cỡ này', disabled: line.sizes.length === 1, onclick: () => { line.sizes.splice(i, 1); touch(); renderMain(); } }, glyph('close')))))))),
    h('button', { type: 'button', className: 'button small', style: 'margin-top:12px', onclick: () => {
      const last = line.sizes.at(-1);
      line.sizes.push({ d: '', wall: last.wall, pn: last.pn, price: '' });
      touch();
      renderMain();
    } }, 'Thêm cỡ'));
}

function productsPage() {
  const { products, shop } = state.draft;
  const savedProductsCount = state.saved.products.length;
  return [
    pageHeader(
      'Phụ kiện',
      'Dùng file .xlsx theo mẫu Xuất Excel. Mã trùng sẽ cập nhật, giá 0 hiển thị Giá liên hệ.',
      importButton(products),
      exportButton('Xuất Excel', '/export/products', {
        fallbackName: 'danh-sach-phu-kien.xlsx',
        disabled: savedProductsCount === 0,
        warnDirty: true,
        title: savedProductsCount === 0 ? 'Chưa có phụ kiện đã lưu để xuất' : 'Xuất danh sách phụ kiện ra Excel',
      }),
    ),
    panel('Phần mở đầu', grid(field('Tiêu đề', shop, 'title', { max: 120 }), field('Dòng giới thiệu', shop, 'text', { max: 300 })), toggle('Hiện phần phụ kiện trên trang', shop, 'visible')),
    h('div', { className: 'row', style: 'margin-bottom:14px' }, h('button', { type: 'button', className: 'button new', onclick: () => {
      const product = { id: '', name: 'Sản phẩm mới', category: products[0]?.category ?? '', description: '', unit: 'cái', price: 0, image: '', visible: true };
      products.unshift(product);
      state.open = product;
      touch();
      renderMain();
    } }, 'Thêm sản phẩm')),
    ...products.map((p, index) =>
      entry({
        key: p,
        media: h('img', { className: 'thumb', src: p.image || '/img/icon.svg', alt: '' }),
        title: p.name || 'Sản phẩm chưa đặt tên',
        subtitle: `${p.category || 'Chưa có nhóm'}, ${p.price ? `${money(p.price)} / ${p.unit}` : 'giá liên hệ'}`,
        list: products,
        index,
        body: () => [
          imageField(p),
          grid(
            field('Tên', p, 'name', { span: 6, max: 100, hint: 'Cùng tên, khác cỡ sẽ nằm chung một thẻ. Ví dụ: Cút 90° D20, Cút 90° D25.' }),
            field('Nhóm hàng', p, 'category', { max: 50, hint: 'Phụ kiện theo cỡ ống thì ghi D20, D25… Các loại khác ghi tên nhóm để lọc chung.' }),
            field('Đơn vị', p, 'unit', { max: 20 }),
            field('Giá (đ)', p, 'price', { type: 'number', step: 1 }),
            field('Mô tả', p, 'description', { span: 6, rows: 2, max: 300 }),
          ),
          h('div', { className: 'row end' }, toggle('Hiện trên trang', p, 'visible', renderMain), removeButton('Xóa sản phẩm', () => { products.splice(index, 1); touch(); renderMain(); })),
        ],
      }),
    ),
  ];
}

function listEditor(items, { fields, blank, addLabel, max }) {
  return h('div', {},
    items.map((item, i) => h('div', { className: 'row', style: 'align-items:start;margin-bottom:18px' },
      h('div', { style: 'flex:1;min-width:220px' }, 'image' in blank && imageField(item), grid(...fields.map(([label, key, options]) => field(label, item, key, { span: 6, ...options })))),
      h('div', { style: 'padding-top:28px' }, ...moveButtons(items, i), h('button', { type: 'button', className: 'icon', ariaLabel: 'Xóa mục này', title: 'Xóa', onclick: () => { items.splice(i, 1); touch(); renderMain(); } }, glyph('close'))))),
    items.length < max && h('button', { type: 'button', className: 'button small new', onclick: () => { items.push({ ...blank }); touch(); renderMain(); } }, addLabel));
}

function uploadVideo(item) {
  const status = h('p', { className: 'hint', role: 'status' });
  const input = h('input', {
    type: 'file',
    accept: 'video/mp4',
    hidden: true,
    onchange: async () => {
      const [file] = input.files;
      if (!file) return;
      input.value = '';
      if (file.size > 40000000) return (status.textContent = 'Video tối đa 40 MB.');
      const url = URL.createObjectURL(file);
      status.textContent = 'Đang xử lý video…';
      pendingUploads++;
      input.disabled = true;
      try {
        const player = h('video', { muted: true, preload: 'auto' });
        await new Promise((resolve, reject) => {
          player.onloadeddata = resolve;
          player.onerror = () => reject(new Error('Không đọc được video. Chọn MP4 mã hóa H.264.'));
          player.src = url;
        });
        const seconds = Math.round(player.duration);
        if (!player.videoWidth || !Number.isFinite(seconds)) throw new Error('Video không có hình hoặc thời lượng hợp lệ.');
        const width = Math.min(800, player.videoWidth);
        const canvas = h('canvas', { width, height: Math.round((width * player.videoHeight) / player.videoWidth) });
        canvas.getContext('2d').drawImage(player, 0, 0, canvas.width, canvas.height);
        const poster = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.8));
        const { url: src } = await api('/video', { method: 'POST', raw: file });
        const { url: image } = await api('/upload', { method: 'POST', raw: poster });
        Object.assign(item, { src, image, duration: Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0') });
        if (!item.title) item.title = file.name.replace(/\.mp4$/i, '').slice(0, 120);
        touch();
        renderMain();
      } catch (err) {
        status.textContent = err.message;
      } finally {
        pendingUploads--;
        input.disabled = false;
        URL.revokeObjectURL(url);
      }
    },
  });
  return h(
    'div',
    {},
    item.src && h('video', { controls: true, src: item.src, preload: 'metadata', poster: item.image, className: 'admin-video' }),
    h('button', { className: 'button small', onclick: () => input.click() }, 'Tải video MP4'),
    input,
    status,
  );
}

function collection(title, items, blank, max, fields) {
  const add = h(
    'button',
    {
      className: 'button small new',
      disabled: items.length >= max,
      onclick: () => {
        state.open = { ...blank, visible: true };
        items.unshift(state.open);
        touch();
        renderMain();
      },
    },
    'Thêm ' + title.toLowerCase(),
  );
  return [
    h('div', { className: 'row end collection-head' }, h('h2', {}, title + ' (' + items.length + ')'), add),
    ...items.map((item, index) =>
      entry({
        key: item,
        list: items,
        index,
        title: item.title || 'Chưa đặt tên',
        subtitle: item.duration || (item.home ? 'Hiện ở trang chủ' : item.id || item.text || ''),
        media:
          'image' in item &&
          h('img', { className: 'thumb', alt: '', src: item.thumb || item.image || '/img/icon.svg', loading: 'lazy' }),
        body: () => [
          field('Tiêu đề', item, 'title', { span: 6, max: 'model' in item ? 60 : 120 }),
          ...fields(item),
          h(
            'div',
            { className: 'row end' },
            toggle('Hiện trên trang', item, 'visible', renderMain),
            removeButton('Xóa mục', () => {
              items.splice(index, 1);
              state.open = null;
              touch();
              renderMain();
            }),
          ),
        ],
      }),
    ),
  ];
}

function galleryPage() {
  const { steps } = state.draft;
  const videos = state.media === 'videos';
  return [
    pageHeader('Thư viện thi công', 'Chọn một mục để chỉnh sửa. Dùng mũi tên để đổi thứ tự trong mỗi nhóm.'),
    panel('Hiển thị', field('Tiêu đề', steps, 'title', { max: 120 }), toggle('Hiện phần thi công', steps, 'visible')),
    h(
      'div',
      { className: 'row' },
      ...[
        ['photos', 'Ảnh công trình'],
        ['videos', 'Video thi công'],
      ].map(([key, label]) =>
        h(
          'button',
          {
            className: 'button ' + (videos === (key === 'videos') ? 'main' : ''),
            onclick: () => {
              state.media = key;
              renderMain();
            },
          },
          label,
        ),
      ),
    ),
    ...(videos
      ? collection('Video', steps.videos, { title: '', src: '', image: '', duration: '' }, 100, (item) => [
          h('p', { className: 'hint' }, 'MP4 tối đa 40 MB. Ảnh bìa được lấy từ video, có thể đổi bên dưới.'),
          uploadVideo(item),
          toggle('Xếp vào mục Hướng dẫn', item, 'guide'),
          imageField(item, 'image', 'Đổi ảnh bìa'),
          field('Thời lượng', item, 'duration', { span: 6, max: 10 }),
        ])
      : collection('Ảnh', steps.items, { title: '', image: '', thumb: '', text: '', home: false }, 300, (item) => [
          imageField(item),
          toggle('Hiện ở trang chủ (tối đa 6 ảnh đầu được chọn)', item, 'home'),
          field('Mô tả ở trang chủ', item, 'text', { span: 6, rows: 2, max: 240 }),
        ])),
  ];
}

function samplesPage() {
  return [
    pageHeader(
      'Ảnh và mẫu 3D',
      'Khi có dòng ống đang hiện, trang chủ ưu tiên mô hình dòng ống. Mỗi mẫu phụ kiện có ảnh thật và một kiểu 3D hoặc chỉ dùng ảnh.',
    ),
    ...collection(
      'Mẫu',
      state.draft.hero.samples,
      { title: '', model: -1, image: '', thumb: '', length: 100, color: '#e4ddcf' },
      12,
      (item) => [
        imageField(item, 'image', 'Đổi ảnh thật'),
        imageField(item, 'thumb', 'Đổi ảnh thu nhỏ', true),
        field('Kiểu hiển thị', item, 'model', {
          options: [
            [-1, 'Chỉ ảnh thật'],
            [0, 'Cút 90°'],
            [1, 'Chếch 120°'],
            [2, 'Ống tránh'],
          ],
        }),
        grid(
          field('Màu 3D', item, 'color', { type: 'color' }),
          field('Chiều dài nhánh (%)', item, 'length', { type: 'number', hint: 'Từ 40 đến 180, mặc định 100.' }),
        ),
      ],
    ),
  ];
}

function policiesPage() {
  return [
    pageHeader('Chính sách', 'Trang đang hiện sẽ được liên kết ở chân website. Cách một dòng trống để chia đoạn.'),
    ...collection('Chính sách', state.draft.policies, { title: '', body: '', id: '' }, 30, (item) => [
      field('Đường dẫn sau /chinh-sach/', item, 'id', {
        span: 6,
        max: 60,
        hint: 'Để trống để tạo từ tiêu đề. Đổi đường dẫn sẽ làm liên kết cũ ngừng hoạt động.',
      }),
      field('Nội dung', item, 'body', { span: 6, rows: 12, max: 30000 }),
    ]),
  ];
}

function translationsPage() {
  const { translations, site, hero, shop, products, steps, faq, contact, policies } = state.draft;
  const phrases = [
    site.tagline,
    site.notice,
    site.hours,
    site.seoTitle,
    site.seoDescription,
    ...hero.title.split(/(?<=[,.;:])\s+/),
    hero.text,
    hero.cta,
    ...hero.samples.map((s) => s.title),
    shop.title,
    shop.text,
    ...products.flatMap((p) => [p.name, p.description, p.unit, p.category]),
    steps.title,
    ...steps.items.flatMap((i) => [i.title, i.text]),
    ...steps.videos.map((v) => v.title),
    faq.title,
    ...faq.items.flatMap((i) => [i.q, i.a]),
    contact.title,
    contact.text,
    ...contact.benefits,
    ...policies.flatMap((p) => [p.title, ...p.body.split(/\n\s*\n/)]),
  ]
    .filter(Boolean)
    .map((s) => s.trim());
  const search = h('input', { type: 'search', placeholder: 'Tìm câu tiếng Việt hoặc tiếng Anh', ariaLabel: 'Tìm bản dịch' });
  const results = h('div', { className: 'translation-list' });
  const show = () => {
    const lookup = new Map(translations.map((t) => [t.vi, t.en]));
    const keys = [...new Set([...lookup.keys(), ...phrases, ...Object.keys(english)])];
    const query = search.value.trim().toLowerCase();
    const fallback = (key) => (Object.hasOwn(english, key) ? english[key] : '');
    const matches = keys.filter((k) => (k + ' ' + (lookup.get(k) || fallback(k))).toLowerCase().includes(query));
    results.replaceChildren(
      ...matches.map((vi) => {
        const input = h('textarea', {
          rows: 2,
          value: lookup.get(vi) ?? fallback(vi),
          placeholder: 'Chưa dịch',
          maxLength: 30000,
          ariaLabel: vi,
          oninput: () => {
            const row = translations.find((t) => t.vi === vi);
            if (!input.value.trim()) {
              if (row) translations.splice(translations.indexOf(row), 1);
            } else if (row) row.en = input.value;
            else translations.push({ vi, en: input.value });
            touch();
          },
        });
        return h(
          'div',
          { className: 'translation-row' },
          h('span', {}, vi),
          input,
          h(
            'button',
            {
              className: 'button small',
              onclick: () => {
                const index = translations.findIndex((t) => t.vi === vi);
                if (index >= 0) translations.splice(index, 1);
                touch();
                show();
              },
            },
            Object.hasOwn(english, vi) ? 'Mặc định' : 'Xóa',
          ),
        );
      }),
    );
  };
  search.oninput = show;
  show();
  const vi = h('textarea', { placeholder: 'Nguyên văn tiếng Việt', rows: 2, maxLength: 30000 });
  const en = h('textarea', { placeholder: 'Bản tiếng Anh', rows: 2, maxLength: 30000 });
  return [
    pageHeader(
      'Nội dung tiếng Anh',
      'Bản dịch áp dụng cho các đoạn chữ trùng khớp. Các bản dịch tùy chỉnh được gửi tới trình duyệt, chỉ nhập nội dung công khai.',
    ),
    panel(
      'Thêm hoặc cập nhật bản dịch',
      h(
        'div',
        { className: 'translation-row' },
        vi,
        en,
        h(
          'button',
          {
            className: 'button small',
            onclick: () => {
              const key = vi.value.trim(),
                value = en.value.trim();
              if (!key || !value) return alert('Nhập đủ hai ngôn ngữ.');
              const row = translations.find((t) => t.vi === key);
              if (row) row.en = value;
              else translations.unshift({ vi: key, en: value });
              vi.value = en.value = search.value = '';
              touch();
              show();
            },
          },
          'Áp dụng',
        ),
      ),
    ),
    panel('Từ điển', h('label', { className: 'f' }, search), results),
  ];
}

function importButton(products) {
  const input = h('input', {
    type: 'file',
    hidden: true,
    accept: '.xlsx',
    onchange: async () => {
      const [file] = input.files;
      if (!file) return;
      input.value = '';
      try {
        const { readProducts } = await import('./import.js');
        const result = await readProducts(file, products);
        if (
          !confirm(
            `Thêm ${result.added} và cập nhật ${result.updated} phụ kiện theo mã? Ảnh hiện tại và sản phẩm ngoài bảng được giữ lại. Bấm Lưu thay đổi sau khi kiểm tra.`,
          )
        )
          return;
        state.draft.products = result.products;
        state.open = null;
        touch();
        renderMain();
      } catch (err) {
        alert(err.message);
      }
    },
  });
  return h('div', {}, input, h('button', { className: 'button', onclick: () => input.click() }, 'Nhập Excel'));
}

function backupPage() {
  const status = h('p', { role: 'status', className: 'message' });
  const download = h('button', { className: 'button main', onclick: () => run() }, 'Tải bản sao');
  const input = h('input', {
    type: 'file',
    hidden: true,
    accept: '.apec',
    onchange: () => {
      if (input.files[0]) run(input.files[0]);
      input.value = '';
    },
  });
  const restore = h('button', { className: 'button', onclick: () => input.click() }, 'Khôi phục từ tệp');
  async function run(file) {
    if (isDirty()) return (status.textContent = 'Lưu hoặc bỏ thay đổi trước khi tiếp tục.');
    download.disabled = restore.disabled = true;
    status.textContent = 'Đang đọc dữ liệu…';
    try {
      const { restoreBackup, downloadBackup } = await import('./backup.js');
      if (!file) return await downloadBackup(api, status);
      const result = await restoreBackup(api, file, status);
      if (!result) return (status.textContent = 'Đã hủy khôi phục.');
      state.message = [result, 'good'];
      state.draft = null;
      await start();
    } catch (err) {
      status.textContent = err.message;
    } finally {
      download.disabled = restore.disabled = false;
    }
  }
  return [
    pageHeader(
      'Sao lưu và khôi phục',
      'Chỉ sử dụng tệp từ nguồn tin cậy. Bản sao có thông tin khách hàng, cần lưu ở nơi riêng tư.',
    ),
    panel(
      'Dữ liệu website',
      h(
        'p',
        { className: 'hint' },
        'Bao gồm nội dung đã lưu, tệp đang được sử dụng do quản trị viên tải lên và các yêu cầu báo giá. Tệp đi kèm mã nguồn, mật khẩu và phiên đăng nhập không nằm trong bản sao.',
      ),
      h('div', { className: 'row' }, download, input, restore),
      status,
    ),
  ];
}

function contentPage() {
  const { hero, faq, contact } = state.draft;
  return [
    h('header', {}, h('h1', {}, 'Nội dung trang'), h('p', { className: 'hint' }, 'Chữ ở đầu trang, hỏi đáp và phần nhận báo giá.')),
    panel('Đầu trang', grid(field('Tiêu đề lớn', hero, 'title', { span: 6, max: 120 }), field('Đoạn giới thiệu', hero, 'text', { span: 6, rows: 3, max: 400 }), field('Chữ trên nút chính', hero, 'cta', { max: 40 }))),
    panel('Hỏi đáp', grid(field('Tiêu đề', faq, 'title', { span: 6, max: 120 })), toggle('Hiện trên trang', faq, 'visible'),
      listEditor(faq.items, { max: 30, addLabel: 'Thêm câu hỏi', blank: { q: '', a: '' }, fields: [['Câu hỏi', 'q', { max: 200 }], ['Trả lời', 'a', { rows: 3, max: 1000 }]] })),
    panel('Nhận báo giá', grid(field('Tiêu đề', contact, 'title', { span: 6, max: 120 }), field('Dòng giới thiệu', contact, 'text', { span: 6, rows: 2, max: 300 }),
      ...[0,1,2].map(i=>field('Tiện ích ' + (i+1),contact.benefits,i,{span:2,max:100,hint:'Để trống để ẩn.'})))),
  ];
}

function sitePage() {
  const { site } = state.draft;
  return [
    h('header', {}, h('h1', {}, 'Thông tin cửa hàng'), h('p', { className: 'hint' }, 'Hiện khi khách bấm nút Liên hệ trên đầu trang, và ở cuối trang. Ô nào để trống thì không hiện.')),
    panel('Nhận diện',imageField(site,'logo','Đổi logo',true),imageField(site,'favicon','Đổi favicon',true)),
    panel('Liên hệ', grid(
      field('Liên kết TikTok', site, 'tiktok', { span:6, max:150, hint:'https://www.tiktok.com/@ten hoặc để trống để ẩn.' }),
      field('Tên cửa hàng', site, 'name', { max: 60 }), field('Dòng mô tả ngắn', site, 'tagline', { max: 100 }),
      field('Số điện thoại', site, 'phone', { type: 'tel', max: 30 }), field('Số Zalo', site, 'zalo', { type: 'tel', max: 30 }),
      field('Email', site, 'email', { type: 'email', max: 120 }), field('Giờ mở cửa', site, 'hours', { max: 120 }),
      field('Địa chỉ', site, 'address', { span: 6, max: 200 }),
      field('Ghi chú cuối trang', site, 'notice', { span: 6, max: 240 }))),
    panel('Hiển thị trên Google', grid(field('Tiêu đề trang', site, 'seoTitle', { span: 6, max: 120 }), field('Mô tả', site, 'seoDescription', { span: 6, rows: 3, max: 320 }))),
  ];
}

function accountPage() {
  const message = h('p', { className: 'message', role: 'status' });
  const input = (name, label, autocomplete) => h('label', { className: 'f s6' }, label, h('input', { type: 'password', name, autocomplete, required: true, minLength: name === 'current' ? 1 : 10, maxLength: 200 }));
  const form = h('form', { onsubmit: async (event) => {
    event.preventDefault();
    const { current, next, repeat } = form.elements;
    const say = (text, tone) => { message.textContent = text; message.className = `message ${tone}`; };
    if (next.value !== repeat.value) return say('Hai ô mật khẩu mới chưa giống nhau.', 'bad');
    try {
      await api('/password', { method: 'POST', body: { current: current.value, next: next.value } });
      form.reset();
      say('Đã đổi mật khẩu. Các máy khác đã bị đăng xuất.', 'good');
    } catch (error) {
      say(error.message, 'bad');
    }
  } }, h('div', { className: 'grid', style: 'max-width:440px;margin-bottom:18px' }, input('current', 'Mật khẩu hiện tại', 'current-password'), input('next', 'Mật khẩu mới, ít nhất 10 ký tự', 'new-password'), input('repeat', 'Nhập lại mật khẩu mới', 'new-password')), message, h('button', { className: 'button main', type: 'submit' }, 'Đổi mật khẩu'));
  return [h('header', {}, h('h1', {}, 'Tài khoản')), panel('Đổi mật khẩu', form)];
}

const PAGES = {
  gallery: ['Thư viện thi công',galleryPage],
  samples: ['Ảnh và mẫu 3D',samplesPage],
  policies: ['Chính sách',policiesPage],
  translations: ['Tiếng Anh',translationsPage],
  backup: ['Sao lưu',backupPage],
  quotes: ['Yêu cầu báo giá', quotesPage],
  lines: ['Dòng ống', linesPage],
  products: ['Phụ kiện', productsPage],
  content: ['Nội dung trang', contentPage],
  site: ['Thông tin cửa hàng', sitePage],
  account: ['Tài khoản', accountPage],
};
const NAV_GROUPS = [
  ['Vận hành', ['quotes']],
  ['Nội dung', ['lines', 'products', 'gallery', 'samples', 'content', 'policies', 'translations', 'site']],
  ['Hệ thống', ['backup', 'account']],
];

// ---------- Khung ----------
let mainBox;
let saveBox;

const paths = {
  gallery: 'M3 4h18v16H3z M3 16l6-6 4 4 3-3 5 5 M15 8h1',
  samples: 'M12 2l10 5v10l-10 5-10-5V7z M2 7l10 5 10-5 M12 12v10',
  policies: 'M12 2l9 4v6q0 6-9 10-9-4-9-10V6z M8 12l3 3 5-6',
  translations: 'M2 5h12M8 2v3M4 8l7 8M12 5Q10 14 2 18M12 21l5-13 5 13M14 17h6',
  backup: 'M4 9a9 9 0 1 1 1 9 M4 3v6h6M12 7v6l3 2',
  quotes: 'M3 13l3-9h12l3 9v7H3z M3 13h5l2 3h4l2-3h5',
  lines: 'M3 4h8a9 9 0 0 1 9 9v8h-7v-8a2 2 0 0 0-2-2H3z M6 4v7m7 7h7',
  products: 'M12 2l9 5v10l-9 5-9-5V7z M3 7l9 5 9-5m-9 5v10M7.5 4.5l9 5',
  content: 'M5 2h10l4 4v16H5z M14 2v5h5M9 12h6m-6 4h5',
  site: 'M3 10l2-7h14l2 7a3 3 0 0 1-6 0 3 3 0 0 1-6 0 3 3 0 0 1-6 0M5 13v8h14v-8m-9 8v-5h4v5',
  account: 'M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0M4 21a8 7 0 0 1 16 0',
  external: 'M14 3h7v7m0-7L11 13M10 5H4v15h15v-6',
  logout: 'M10 4H4v16h6m-1-8h12m-5-5 5 5-5 5',
  sun: 'M17 12a5 5 0 1 1-10 0 5 5 0 0 1 10 0M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5',
  moon: 'M21 13A9 9 0 0 1 11 3a9 9 0 1 0 10 10Z',
  up: 'M12 19V5m-6 6 6-6 6 6',
  down: 'M12 5v14m-6-6 6 6 6-6',
  close: 'M6 6l12 12M18 6 6 18',
  menu: 'M4 7h16M4 12h16M4 17h16',
  chevron: 'M6 9l6 6 6-6',
  download: 'M12 3v12m-4-4 4 4 4-4M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2',
};

function glyph(name) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('class', 'glyph');
  const path = document.createElementNS(ns, 'path');
  path.setAttribute('d', paths[name]);
  svg.append(path);
  return svg;
}

function themeButton() {
  const button = h('button', {
    type: 'button',
    className: 'button theme-toggle',
  });
  function update() {
    const dark = root.dataset.theme === 'dark';
    button.title = dark ? 'Chuyển sang chế độ sáng' : 'Chuyển sang chế độ tối';
    button.setAttribute('aria-label', button.title);
    button.replaceChildren(glyph(dark ? 'sun' : 'moon'));
  }
  function toggle() {
    root.dataset.theme = root.dataset.theme === 'dark' ? 'light' : 'dark';
    try { localStorage.setItem(THEME_KEY, root.dataset.theme); } catch {}
    update();
  }
  button.onclick = () => {
    if (!document.startViewTransition || matchMedia('(prefers-reduced-motion: reduce)').matches) return toggle();
    const rect = button.getBoundingClientRect();
    root.style.setProperty('--origin', `${rect.left + rect.width / 2}px ${rect.top + rect.height / 2}px`);
    document.startViewTransition(toggle);
  };
  update();
  return button;
}

function render() {
  document.querySelector('link[rel="icon"]').href = state.saved.site.favicon || '/img/icon.svg?v=apec';
  const fresh = state.quotes.filter((q) => q.status === 'new').length;
  const entering = state.animatePage;
  state.animatePage = false;
  mainBox = h('main', { className: entering ? 'page page-switch' : 'page' });
  saveBox = h('div', {});
  const navButton = (id) => {
    const [label] = PAGES[id];
    return h('button', {
      type: 'button',
      'aria-current': id === state.page && 'page',
      onclick: () => {
        if (state.page !== id) state.animatePage = true;
        state.page = id; state.open = null; state.menuOpen = false; state.message = ['', '']; render(); scrollTo(0, 0);
      },
    }, glyph(id), label, id === 'quotes' && fresh > 0 && h('span', { className: 'badge' }, fresh));
  };
  app.replaceChildren(
    h('div', { className: 'shell' },
      h('nav', { className: `side${state.menuOpen ? ' open' : ''}`, ariaLabel: 'Quản trị' },
        h('div', { className: 'side-brand' },
          h('img', { src: state.saved.site.favicon || '/img/icon.svg', alt: '', width: 36, height: 36 }),
          h('div', {}, h('strong', {}, state.saved.site.name || 'Quản trị'), h('span', {}, 'Bảng quản trị'))),
        ...NAV_GROUPS.flatMap(([group, ids]) => [h('p', { className: 'side-group' }, group), ...ids.map(navButton)]),
        h('a', { className: 'push', href: '/', target: '_blank', rel: 'noopener' }, glyph('external'), 'Mở trang web'),
        h('button', { type: 'button', className: 'danger', onclick: async () => { await api('/logout', { method: 'POST' }).catch(() => {}); state.draft = null; state.saved = null; showLogin(); } }, glyph('logout'), 'Đăng xuất')),
      state.menuOpen && h('button', { type: 'button', className: 'scrim', ariaLabel: 'Đóng menu', onclick: () => { state.menuOpen = false; render(); } }),
      h('div', { className: 'content' },
        h('div', { className: 'topbar' },
          h('button', { type: 'button', className: 'icon menu-toggle', ariaLabel: 'Mở menu', onclick: () => { state.menuOpen = !state.menuOpen; render(); } }, glyph('menu')),
          h('p', { className: 'crumb' }, 'Quản trị', h('span', {}, ' / '), PAGES[state.page][0]),
          h('div', { className: 'topbar-actions' }, themeButton())),
        mainBox, saveBox)),
  );
  renderMain();
  renderSaveBar();
}

const renderMain = () => mainBox.replaceChildren(...PAGES[state.page][1]());

function renderSaveBar() {
  const dirty = isDirty();
  const [text, tone] = state.message;
  if (!dirty && !text) return saveBox.replaceChildren();
  const save = h('button', { type: 'button', className: 'button main', onclick: async () => {
    if (pendingUploads) return alert('Đợi tải xong ảnh và video trước khi lưu.');
    save.disabled = true;
    try {
      state.saved = await api('/content', { method: 'PUT', body: state.draft });
      state.draft = structuredClone(state.saved);
      state.open = null;
      state.message = ['Đã lưu. Trang web đã cập nhật.', 'good'];
      render();
    } catch (error) {
      state.message = [error.message, 'bad'];
      if (saveBox.isConnected) renderSaveBar();
    }
  } }, 'Lưu thay đổi');
  saveBox.replaceChildren(
    h('div', { className: 'savebar' },
      h('p', { className: `message ${tone}`, role: 'status' }, text || 'Có thay đổi chưa lưu.'),
      dirty && h('button', { type: 'button', className: 'button', onclick: () => { state.draft = structuredClone(state.saved); state.open = null; state.message = ['', '']; render(); } }, 'Bỏ thay đổi'),
      dirty && h('button', { type: 'button', className: 'button', onclick: preview }, 'Xem trước'),
      dirty && save),
  );
}

async function preview() {
  let page;
  try {
    const route = { gallery:'/thi-cong', products:'/phu-kien', policies:'/chinh-sach/:id' }[state.page] || '/';
    const params = new URLSearchParams({route});
    if (state.page === 'policies') {
      const policies = state.draft.policies;
      const chosen = policies.includes(state.open) ? state.open : policies.find(p => p.visible);
      params.set('policy', policies.indexOf(chosen));
    }
    page = await api('/preview?' + params, { method: 'POST', body: state.draft });
  } catch (error) {
    state.message = [error.message, 'bad'];
    return renderSaveBar();
  }
  const frame = h('iframe', { title: 'Xem trước trang web', srcdoc: page });
  const size = h('button', { type: 'button', className: 'button small', onclick: () => { size.textContent = frame.classList.toggle('phone') ? 'Xem cỡ máy tính' : 'Xem cỡ điện thoại'; } }, 'Xem cỡ điện thoại');
  const dialog = h('dialog', { className: 'preview', onclose: () => dialog.remove() },
    h('div', { className: 'frame' }, h('div', { className: 'row end' }, h('span', {}, 'Bản xem trước, chưa lưu'), h('div', { className: 'row' }, size, h('button', { type: 'button', className: 'button small', onclick: () => dialog.close() }, 'Đóng xem trước'))), frame));
  document.body.append(dialog);
  dialog.showModal();
}

// Khi phiên hết hạn giữa chừng, bản nháp vẫn được giữ để lưu tiếp sau khi đăng nhập lại.
function showLogin(notice = '', keepDraft = false) {
  const message = h('p', { className: 'message bad', role: 'status' }, keepDraft ? `${notice} Thay đổi chưa lưu vẫn còn.` : '');
  const form = h('form', { onsubmit: async (event) => {
    event.preventDefault();
    const button = form.querySelector('button');
    button.disabled = true;
    try {
      await api('/login', { method: 'POST', body: { username: form.elements.username.value, password: form.elements.password.value } });
      await start();
    } catch (error) {
      message.textContent = error.message;
      button.disabled = false;
    }
  } },
    h('div', { className: 'login-brand' }, h('img', { src: '/img/icon.svg', alt: '', width: 38, height: 38 }), h('span', {}, 'APEC Technology')),
    h('h1', {}, 'Quản trị website'),
    h('p', { className: 'hint' }, 'Đăng nhập để quản trị nội dung website.'),
    h('label', { className: 'f' }, 'Tên đăng nhập', h('input', { name: 'username', autocomplete: 'username', required: true, autocapitalize: 'none' })),
    h('label', { className: 'f' }, 'Mật khẩu', h('input', { name: 'password', type: 'password', autocomplete: 'current-password', required: true })),
    message,
    h('button', { className: 'button main', type: 'submit' }, 'Đăng nhập'));
  app.replaceChildren(h('div', { className: 'login' }, themeButton(), form));
  form.elements.username.focus();
}

async function start() {
  const [content, quotes] = await Promise.all([api('/content'), api('/quotes')]);
  state.saved = content;
  state.draft ??= structuredClone(content);
  state.quotes = quotes;
  render();
}

addEventListener('beforeunload', (event) => {
  if (pendingUploads || (state.draft && isDirty())) event.preventDefault();
});

start().catch((error) => {
  if (!app.childElementCount) app.replaceChildren(h('p', { className: 'panel' }, error.message));
});
