import { html } from './html.js';

export const errors = {
  400: ['Yêu cầu không hợp lệ', 'Kiểm tra lại địa chỉ trang hoặc mở một liên kết khác.'],
  401: ['Bạn cần đăng nhập', 'Vui lòng đăng nhập bằng tài khoản được cấp để xem trang này.'],
  403: ['Bạn không có quyền truy cập', 'Nếu bạn cần xem trang này, hãy liên hệ với người quản lý website.'],
  404: ['Không tìm thấy trang này', 'Địa chỉ có thể đã đổi hoặc sản phẩm không còn bán.'],
  408: ['Yêu cầu đã hết thời gian chờ', 'Kiểm tra kết nối mạng rồi tải lại trang.'],
  429: ['Quá nhiều yêu cầu', 'Bạn vừa gửi nhiều yêu cầu liên tiếp. Vui lòng chờ một lát rồi thử lại.'],
  500: ['Máy chủ gặp lỗi', 'APEC chưa thể hiển thị trang này. Vui lòng thử lại sau ít phút.'],
  502: ['Lỗi kết nối máy chủ', 'Máy chủ nhận được phản hồi không hợp lệ từ dịch vụ phía sau. Vui lòng thử lại sau.'],
  503: ['Dịch vụ tạm gián đoạn', 'Website đang bảo trì hoặc quá tải. Vui lòng quay lại sau ít phút.'],
  504: ['Máy chủ phản hồi quá chậm', 'Một dịch vụ liên quan chưa phản hồi kịp. Vui lòng thử tải lại trang.'],
};

// Các nét uốn theo tim ống trên lưới 80 × 124.
const digits = {
  0: 'M40 0 Q80 0 80 40 V84 Q80 124 40 124 Q0 124 0 84 V40 Q0 0 40 0 Z',
  1: 'M12 27 L40 0 V124 M8 124 H72',
  2: 'M0 31 C0 -12 80 -12 80 32 C80 63 0 82 0 116 V124 H80',
  3: 'M0 0 H80 L32 55 H45 C94 55 94 124 45 124 H0',
  4: 'M43 0 L0 73 Q-4 82 7 82 H80 M60 44 V124',
  5: 'M80 0 H4 V54 H44 C94 54 94 124 44 124 H0',
  8: 'M40 60 C-10 60 -10 0 40 0 C90 0 90 60 40 60 C-13 60 -13 124 40 124 C93 124 93 60 40 60 Z',
  9: 'M80 36 C80 -12 0 -12 0 36 C0 84 80 84 80 36 V86 Q80 124 40 124 H12',
};

function pipeNumber(code) {
  return html`<svg class="error-number" viewBox="-16 -18 344 162" aria-hidden="true" fill="none" stroke-linejoin="round">
    ${[...code].map((digit, i) => html`<g transform="translate(${i * 116} 0)">
      <path d="${digits[digit]}" stroke="#051f3f" stroke-width="24" transform="translate(1 6)" />
      <path d="${digits[digit]}" stroke="#94adc7" stroke-width="22" />
      <path d="${digits[digit]}" stroke="#dfebf7" stroke-width="18" transform="translate(0 -2)" />
      <path d="${digits[digit]}" stroke="white" stroke-width="5" transform="translate(0 -6)" />
      <path d="${digits[digit]}" stroke="#ffb046" stroke-width="26" stroke-dasharray="6 94" pathLength="100" stroke-dashoffset="-22" />
    </g>`)}
  </svg>`;
}

export function errorPage(route, catalogVisible) {
  if (route === '/loi') {
    return {
      hidden: true, title: 'Các trang mã lỗi', description: 'Xem trước các trang mã lỗi của APEC.',
      body: html`<section class="wrap error-index">
        <h1>Các trang mã lỗi</h1>
        <ul>${Object.entries(errors).map(([code, [title]]) => html`<li>
          <a href="/loi/${code}"><b>${code}</b><span>${title}</span><span aria-hidden="true">→</span></a>
        </li>`)}</ul>
      </section>`,
    };
  }
  const code = route.split('/').at(-1);
  if (!Object.hasOwn(errors, code)) return;
  const [title, description] = errors[code];
  const retry = Number(code) >= 500 || code === '408' || code === '429';
  return {
    title, description, hidden: true, seoTitle: `${code} · ${title}`,
    body: html`<section class="error-page"><div class="wrap error-layout">
      <div>
        <p class="error-label"><span>Mã lỗi</span> ${code}</p>
        <h1>${title}</h1>
        <p class="lead">${description}</p>
        <div class="actions">
          <a class="button button-main" href="/">Về trang chủ</a>
          ${retry ? html`<a class="button button-line" href="">Tải lại trang</a>`
            : catalogVisible && html`<a class="button button-line" href="/phu-kien">Xem phụ kiện</a>`}
        </div>
        ${route.startsWith('/loi/') && html`<a class="error-back" href="/loi">Các trang mã lỗi</a>`}
      </div>
      ${pipeNumber(code)}
    </div></section>`,
  };
}
