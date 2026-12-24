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

const state = { saved: null, draft: null, quotes: [], page: 'quotes', open: null, menuOpen: false, message: ['', ''] };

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
    control = h('select', { onchange: (e) => set(e.target.value) }, options.map(([value, text]) => h('option', { value, selected: target[key] === value }, text)));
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

function moveButtons(list, index) {
  const move = (step) => () => {
    [list[index], list[index + step]] = [list[index + step], list[index]];
    touch();
    renderMain();
  };
  return [
    h('button', { type: 'button', className: 'icon', ariaLabel: 'Đưa lên trên', title: 'Đưa lên trên', disabled: index === 0, onclick: move(-1) }, '↑'),
    h('button', { type: 'button', className: 'icon', ariaLabel: 'Đưa xuống dưới', title: 'Đưa xuống dưới', disabled: index === list.length - 1, onclick: move(1) }, '↓'),
  ];
}

function entry({ key, media, title, subtitle, list, index, body }) {
  const open = state.open === key;
  const item = list[index];
  return h(
    'div',
    { className: 'entry' },
    h(
      'div',
      { className: 'head' },
      media,
      h('button', { type: 'button', className: 'title', ariaExpanded: String(open), onclick: () => { state.open = open ? null : key; renderMain(); } }, h('b', {}, title), h('span', {}, subtitle)),
      item.visible === false && h('span', { className: 'tag' }, 'Đang ẩn'),
      ...moveButtons(list, index),
    ),
    open && h('div', { className: 'body' }, ...body()),
  );
}

// Thu nhỏ ảnh ngay trên máy người dùng trước khi tải lên.
async function shrinkImage(file) {
  const bitmap = await createImageBitmap(file).catch(() => null);
  if (!bitmap) throw new Error('Không đọc được ảnh này. Chọn ảnh PNG, JPG hoặc WebP.');
  const scale = Math.min(1, 1000 / Math.max(bitmap.width, bitmap.height));
  const canvas = h('canvas', { width: Math.round(bitmap.width * scale), height: Math.round(bitmap.height * scale) });
  const g = canvas.getContext('2d');
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, canvas.width, canvas.height);
  g.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  const encode = (type) => new Promise((resolve) => canvas.toBlob(resolve, type, 0.86));
  const webp = await encode('image/webp');
  return webp?.type === 'image/webp' ? webp : encode('image/jpeg');
}

function imageField(product) {
  const message = h('p', { className: 'message bad', role: 'status' });
  const preview = h('img', { className: 'thumb big', src: product.image || '/img/icon.svg', alt: '' });
  const input = h('input', {
    type: 'file',
    accept: 'image/png,image/jpeg,image/webp,image/avif',
    hidden: true,
    onchange: async () => {
      const [file] = input.files;
      if (!file) return;
      message.textContent = 'Đang tải ảnh lên…';
      try {
        const { url } = await api('/upload', { method: 'POST', raw: await shrinkImage(file) });
        product.image = url;
        preview.src = url;
        message.textContent = '';
        touch();
      } catch (error) {
        message.textContent = error.message;
      }
      input.value = '';
    },
  });
  return h('div', { className: 'row' }, preview, h('div', {}, h('button', { type: 'button', className: 'button small', onclick: () => input.click() }, 'Đổi ảnh'), input, h('p', { className: 'hint' }, 'Ảnh vuông là đẹp nhất. Ảnh lớn được tự thu nhỏ.'), message));
}

// ---------- Các trang ----------
const STATUS = { new: 'Mới', contacted: 'Đã gọi', done: 'Xong' };

function quotesPage() {
  const list = state.quotes.map((q) => {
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
      { className: 'panel quote' },
      h('div', { className: 'row end' }, h('div', { className: 'row' }, h('h2', {}, q.name), q.status === 'new' && h('span', { className: 'tag new' }, 'Mới')), h('span', { className: 'hint' }, new Date(q.createdAt).toLocaleString('vi-VN', { dateStyle: 'short', timeStyle: 'short' }))),
      h('p', {}, h('a', { href: `tel:${q.phone.replace(/[^\d+]/g, '')}` }, q.phone), q.address ? `, ${q.address}` : ''),
      q.note && h('p', {}, `Ghi chú: ${q.note}`),
      q.items.length > 0 &&
        h('div', { className: 'scroll' }, h('table', {}, h('thead', {}, h('tr', {}, ['Mặt hàng', 'Số lượng', 'Tạm tính'].map((t) => h('th', { scope: 'col' }, t)))), h('tbody', {}, q.items.map((i) => h('tr', {}, h('td', {}, i.label), h('td', {}, i.quantity), h('td', {}, money(i.total)))), h('tr', {}, h('th', { scope: 'row', colSpan: 2 }, 'Tổng tạm tính'), h('th', {}, money(q.total)))))),
      h('div', { className: 'row end', style: 'margin-top:16px' }, h('label', { className: 'row' }, 'Trạng thái', select), removeButton('Xóa yêu cầu', async () => {
        try {
          await api(`/quotes/${q.id}`, { method: 'DELETE' });
          state.quotes = state.quotes.filter((x) => x !== q);
        } catch (error) {
          state.message = [error.message, 'bad'];
        }
        render();
      })),
    );
  });
  return [
    h('header', {}, h('h1', {}, 'Yêu cầu báo giá'), h('p', { className: 'hint' }, 'Khách gửi từ trang web sẽ hiện ở đây, mới nhất ở trên.')),
    ...(list.length ? list : [h('div', { className: 'panel' }, h('p', {}, 'Chưa có yêu cầu nào. Gửi thử một yêu cầu trên trang web để xem nó hiện ra thế nào.'))]),
  ];
}

function linesPage() {
  const { lines } = state.draft;
  return [
    h('header', {}, h('h1', {}, 'Dòng ống'), h('p', { className: 'hint' }, 'Mỗi dòng là một vùng màu trên trang. Ống 3D lấy màu, cỡ và kiểu mối nối từ đây.')),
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
        h('td', {}, h('button', { type: 'button', className: 'icon', ariaLabel: `Xóa cỡ ${size.d}`, title: 'Xóa cỡ này', disabled: line.sizes.length === 1, onclick: () => { line.sizes.splice(i, 1); touch(); renderMain(); } }, '×'))))))),
    h('button', { type: 'button', className: 'button small', style: 'margin-top:12px', onclick: () => {
      const last = line.sizes.at(-1);
      line.sizes.push({ d: '', wall: last.wall, pn: last.pn, price: '' });
      touch();
      renderMain();
    } }, 'Thêm cỡ'));
}

function productsPage() {
  const { products, shop } = state.draft;
  return [
    h('header', {}, h('h1', {}, 'Phụ kiện'), h('p', { className: 'hint' }, 'Sản phẩm bán kèm ống. Để giá bằng 0 thì trang hiện "Giá liên hệ".')),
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
            field('Tên', p, 'name', { span: 6, max: 100 }),
            field('Nhóm hàng', p, 'category', { max: 50, hint: 'Các sản phẩm ghi cùng tên nhóm sẽ lọc chung với nhau.' }),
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
      h('div', { style: 'flex:1;min-width:220px' }, grid(...fields.map(([label, key, options]) => field(label, item, key, { span: 6, ...options })))),
      h('div', { style: 'padding-top:28px' }, ...moveButtons(items, i), h('button', { type: 'button', className: 'icon', ariaLabel: 'Xóa mục này', title: 'Xóa', onclick: () => { items.splice(i, 1); touch(); renderMain(); } }, '×')))),
    items.length < max && h('button', { type: 'button', className: 'button small new', onclick: () => { items.push({ ...blank }); touch(); renderMain(); } }, addLabel));
}

function contentPage() {
  const { hero, steps, faq, contact } = state.draft;
  return [
    h('header', {}, h('h1', {}, 'Nội dung trang'), h('p', { className: 'hint' }, 'Chữ ở đầu trang, phần giao hàng, hỏi đáp và phần nhận báo giá.')),
    panel('Đầu trang', grid(field('Tiêu đề lớn', hero, 'title', { span: 6, max: 120 }), field('Đoạn giới thiệu', hero, 'text', { span: 6, rows: 3, max: 400 }), field('Chữ trên nút chính', hero, 'cta', { max: 40 }))),
    panel('Các bước mua hàng', grid(field('Tiêu đề', steps, 'title', { span: 6, max: 120 })), toggle('Hiện trên trang', steps, 'visible'),
      listEditor(steps.items, { max: 6, addLabel: 'Thêm bước', blank: { title: '', text: '' }, fields: [['Tên bước', 'title', { max: 60 }], ['Mô tả', 'text', { rows: 2, max: 240 }]] })),
    panel('Hỏi đáp', grid(field('Tiêu đề', faq, 'title', { span: 6, max: 120 })), toggle('Hiện trên trang', faq, 'visible'),
      listEditor(faq.items, { max: 30, addLabel: 'Thêm câu hỏi', blank: { q: '', a: '' }, fields: [['Câu hỏi', 'q', { max: 200 }], ['Trả lời', 'a', { rows: 3, max: 1000 }]] })),
    panel('Nhận báo giá', grid(field('Tiêu đề', contact, 'title', { span: 6, max: 120 }), field('Dòng giới thiệu', contact, 'text', { span: 6, rows: 2, max: 300 }))),
  ];
}

function sitePage() {
  const { site } = state.draft;
  return [
    h('header', {}, h('h1', {}, 'Thông tin cửa hàng'), h('p', { className: 'hint' }, 'Hiện khi khách bấm nút Liên hệ trên đầu trang, và ở cuối trang. Ô nào để trống thì không hiện.')),
    panel('Liên hệ', grid(
      field('Tên cửa hàng', site, 'name', { max: 60 }), field('Dòng mô tả ngắn', site, 'tagline', { max: 100 }),
      field('Số điện thoại', site, 'phone', { type: 'tel', max: 30 }), field('Số Zalo', site, 'zalo', { type: 'tel', max: 30 }),
      field('Email', site, 'email', { type: 'email', max: 120 }), field('Giờ mở cửa', site, 'hours', { max: 120 }),
      field('Địa chỉ', site, 'address', { span: 6, max: 200 }),
      field('Ghi chú cuối trang', site, 'notice', { span: 6, max: 240, hint: 'Đang dùng để báo đây là dữ liệu mẫu. Xóa đi khi đã nhập thông tin thật.' }))),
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
  quotes: ['Yêu cầu báo giá', quotesPage],
  lines: ['Dòng ống', linesPage],
  products: ['Phụ kiện', productsPage],
  content: ['Nội dung trang', contentPage],
  site: ['Thông tin cửa hàng', sitePage],
  account: ['Tài khoản', accountPage],
};
const NAV_GROUPS = [
  ['Vận hành', ['quotes']],
  ['Nội dung', ['lines', 'products', 'content', 'site']],
  ['Hệ thống', ['account']],
];

// ---------- Khung ----------
let mainBox;
let saveBox;

function themeButton() {
  const label = () => (root.dataset.theme === 'dark' ? 'Tối' : 'Sáng');
  const button = h('button', {
    type: 'button',
    className: 'button small theme-toggle',
    title: 'Đổi giao diện sáng/tối',
    ariaLabel: 'Đổi giao diện sáng/tối',
    onclick: () => {
      const next = root.dataset.theme === 'dark' ? 'light' : 'dark';
      root.dataset.theme = next;
      try { localStorage.setItem(THEME_KEY, next); } catch {}
      button.textContent = label();
    },
  }, label());
  return button;
}

function render() {
  const fresh = state.quotes.filter((q) => q.status === 'new').length;
  mainBox = h('main', { className: 'page' });
  saveBox = h('div', {});
  const navButton = (id) => {
    const [label] = PAGES[id];
    return h('button', {
      type: 'button',
      'aria-current': id === state.page && 'page',
      onclick: () => { state.page = id; state.open = null; state.menuOpen = false; state.message = ['', '']; render(); scrollTo(0, 0); },
    }, label, id === 'quotes' && fresh > 0 && h('span', { className: 'badge' }, fresh));
  };
  app.replaceChildren(
    h('div', { className: 'shell' },
      h('nav', { className: `side${state.menuOpen ? ' open' : ''}`, ariaLabel: 'Quản trị' },
        h('div', { className: 'side-brand' },
          h('img', { src: '/img/icon.svg', alt: '', width: 36, height: 36 }),
          h('div', {}, h('strong', {}, state.saved.site.name || 'Quản trị'), h('span', {}, 'Bảng quản trị'))),
        ...NAV_GROUPS.flatMap(([group, ids]) => [h('p', { className: 'side-group' }, group), ...ids.map(navButton)]),
        h('a', { className: 'push', href: '/', target: '_blank', rel: 'noopener' }, 'Mở trang web'),
        h('button', { type: 'button', className: 'danger', onclick: async () => { await api('/logout', { method: 'POST' }).catch(() => {}); state.draft = null; state.saved = null; showLogin(); } }, 'Đăng xuất')),
      state.menuOpen && h('button', { type: 'button', className: 'scrim', ariaLabel: 'Đóng menu', onclick: () => { state.menuOpen = false; render(); } }),
      h('div', { className: 'content' },
        h('div', { className: 'topbar' },
          h('button', { type: 'button', className: 'icon menu-toggle', ariaLabel: 'Mở menu', onclick: () => { state.menuOpen = !state.menuOpen; render(); } }, '☰'),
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
    page = await api('/preview', { method: 'POST', body: state.draft });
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
    h('h1', {}, 'Quản trị website'),
    h('p', { className: 'hint' }, 'Đăng nhập để quản trị nội dung website.'),
    h('label', { className: 'f' }, 'Tên đăng nhập', h('input', { name: 'username', autocomplete: 'username', required: true, autocapitalize: 'none' })),
    h('label', { className: 'f' }, 'Mật khẩu', h('input', { name: 'password', type: 'password', autocomplete: 'current-password', required: true })),
    message,
    h('button', { className: 'button main', type: 'submit' }, 'Đăng nhập'));
  app.replaceChildren(h('div', { className: 'login' }, form));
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
  if (state.draft && isDirty()) event.preventDefault();
});

start().catch((error) => {
  if (!app.childElementCount) app.replaceChildren(h('p', { className: 'panel' }, error.message));
});
