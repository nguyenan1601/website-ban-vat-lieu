const ENTITIES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => ENTITIES[c]);

class SafeHtml {
  constructor(value) {
    this.value = value;
  }
  toString() {
    return this.value;
  }
}

const toHtml = (value) => {
  if (value == null || value === false) return '';
  if (Array.isArray(value)) return value.map(toHtml).join('');
  return value instanceof SafeHtml ? value.value : escapeHtml(value);
};

// Mọi giá trị chèn vào html`...` đều được escape, trừ kết quả của một html`...` khác.
export const html = (strings, ...values) =>
  new SafeHtml(strings.reduce((out, part, i) => out + toHtml(values[i - 1]) + part));

// Nhúng dữ liệu cho trình duyệt đọc mà không thể thoát ra khỏi thẻ <script>.
export const jsonBlock = (id, data, type = 'application/json') =>
  new SafeHtml(
    `<script type="${type}" id="${id}">${JSON.stringify(data).replace(/</g, '\\u003c')}</script>`,
  );
