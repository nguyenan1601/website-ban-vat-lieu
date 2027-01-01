// Báo cho cửa hàng qua email (Resend) khi có yêu cầu báo giá mới.
import { Resend } from 'resend';
import { money } from './render/format.js';
import { html } from './render/html.js';

const oneLine = (value) => String(value).replace(/\s+/g, ' ').trim();

export function quoteEmail(quote, adminUrl) {
  const contact = [
    ['Khách', quote.name],
    ['Điện thoại', quote.phone],
    ['Địa chỉ', quote.address],
    ['Ghi chú', quote.note],
  ].filter(([, value]) => value);
  return {
    subject: oneLine(`Đơn mới: ${quote.name} - ${quote.phone} - ${money(quote.total)}`),
    text: [
      ...contact.map(([label, value]) => `${label}: ${value}`),
      '',
      ...quote.items.map((item) => `- ${item.label}: ${item.quantity} = ${money(item.total)}`),
      '',
      `Tổng: ${money(quote.total)}`,
      `Xem đơn: ${adminUrl}`,
    ].join('\n'),
    html: String(html`<div style="font-family:Arial,sans-serif;font-size:15px;line-height:1.5;color:#0b2239">
<h2>Yêu cầu báo giá mới</h2>
${contact.map(([label, value]) => html`<p style="margin:4px 0;white-space:pre-line"><b>${label}:</b> ${value}</p>`)}
<table cellpadding="8" style="border-collapse:collapse;margin:16px 0">
<tr><th align="left">Mặt hàng</th><th align="left">Số lượng</th><th align="right">Thành tiền</th></tr>
${quote.items.map((item) => html`<tr style="border-top:1px solid #d5dde2"><td>${item.label}</td><td>${item.quantity}</td><td align="right">${money(item.total)}</td></tr>`)}
<tr style="border-top:2px solid #0b2239"><td colspan="2"><b>Tổng</b></td><td align="right"><b>${money(quote.total)}</b></td></tr>
</table>
<p><a href="${adminUrl}">Mở trang quản trị</a></p>
</div>`),
  };
}

/**
 * Không bao giờ ném lỗi: đơn đã được lưu nên email hỏng không được ảnh hưởng tới khách.
 * Mã đơn làm khóa chống trùng, nhờ vậy gửi lại không tạo ra hai email.
 */
export async function notifyQuote({ apiKey, from, to }, id, quote, adminUrl, delays = [1000, 3000]) {
  try {
    const resend = new Resend(apiKey);
    const message = { from, to: to.split(',').map((address) => address.trim()), ...quoteEmail(quote, adminUrl) };
    for (let attempt = 0; ; attempt += 1) {
      const { data, error } = await resend.emails.send(message, { idempotencyKey: `quote/${id}` });
      if (!error) return console.log(`Đã gửi email báo đơn ${id}: ${data.id}`);
      const temporary = !error.statusCode || error.statusCode === 429 || error.statusCode >= 500;
      if (!temporary || attempt >= delays.length) {
        return console.error(`Không gửi được email báo đơn ${id}: ${error.statusCode ?? ''} ${error.name}`);
      }
      await new Promise((resolve) => setTimeout(resolve, delays[attempt]));
    }
  } catch (error) {
    console.error(`Không gửi được email báo đơn ${id}: ${error.name}`);
  }
}
