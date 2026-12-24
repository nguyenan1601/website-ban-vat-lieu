import { decimal, money, textColorOn } from './format.js';
import { html, jsonBlock } from './html.js';

const HERO_BLUE = '#0f52c4';
const zone = (background) => `--bg:${background};--fg:${textColorOn(background)}`;
// 0900000000 -> 0900 000 000
const spacePhone = (digits) => digits.replace(/^(\d{4})(\d{3})(\d{3})$/, '$1 $2 $3');
const telHref = (phone) => `tel:${phone.replace(/[^\d+]/g, '')}`;

const logo = html`<svg class="logo-mark" viewBox="0 0 40 40" aria-hidden="true">
  <path d="M4 12h15a9 9 0 0 1 9 9v15" fill="none" stroke="currentColor" stroke-width="9" />
  <path d="M10 5v14M21 30h14" fill="none" stroke="currentColor" stroke-width="4.5" stroke-linecap="round" />
</svg>`;

const icon = (paths) => html`<svg viewBox="0 0 24 24" aria-hidden="true">${paths}</svg>`;
const ICONS = {
  phone: icon(html`<path d="M5 4h4l1.6 4.4-2.2 1.7a12 12 0 0 0 5.5 5.5l1.7-2.2L20 15v4a1.6 1.6 0 0 1-1.7 1.6A15.6 15.6 0 0 1 3.4 5.7 1.6 1.6 0 0 1 5 4z" />`),
  chat: icon(html`<path d="M4 5h16v11H11l-4.5 4v-4H4z" /><path d="M8 9h8M8 12h5" />`),
  mail: icon(html`<path d="M3 6h18v12H3z" /><path d="m3.5 7 8.5 6.5L20.5 7" />`),
  pin: icon(html`<path d="M12 21s-7-6.2-7-11.3a7 7 0 0 1 14 0C19 14.8 12 21 12 21z" /><circle cx="12" cy="9.7" r="2.5" />`),
  clock: icon(html`<circle cx="12" cy="12" r="8.5" /><path d="M12 7v5.3l3.4 2" />`),
};

// Mục nào để trống trong trang quản trị thì không hiện.
function contactMenu(site) {
  const rows = [
    [site.phone, 'Gọi điện', ICONS.phone, telHref(site.phone)],
    [spacePhone(site.zalo), 'Nhắn Zalo', ICONS.chat, `https://zalo.me/${site.zalo}`, true],
    [site.email, 'Gửi email', ICONS.mail, `mailto:${site.email}`],
    [site.address, 'Chỉ đường', ICONS.pin, `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(site.address)}`, true],
    [site.hours, 'Giờ mở cửa', ICONS.clock],
  ].filter(([value]) => value);

  return html`<details class="contact-menu" data-contact-menu>
    <summary>Liên hệ<svg viewBox="0 0 12 8" aria-hidden="true"><path d="m1.5 1.5 4.5 4.5 4.5-4.5" /></svg></summary>
    <ul class="contact-panel">
      ${rows.map(([value, label, symbol, href, newTab]) => {
        const body = html`${symbol}<span><b>${label}</b>${value}</span>`;
        if (!href) return html`<li><div>${body}</div></li>`;
        return html`<li><a href="${href}"${newTab && html` target="_blank" rel="noopener"`}>${body}</a></li>`;
      })}
    </ul>
  </details>`;
}

function header({ site, lines }) {
  return html`<header class="bar">
    <div class="wrap bar-row">
      <a class="logo" href="#dau-trang">${logo}<span>${site.name}</span></a>
      <nav class="bar-nav" aria-label="Các dòng ống">
        ${lines.map((l) => html`<a href="#${l.id}">${l.name}</a>`)}
        <a href="#phu-kien">Phụ kiện</a>
      </nav>
      ${contactMenu(site)}
      <a class="button button-ink" href="#bao-gia">Báo giá<span class="count" data-count hidden></span></a>
    </div>
  </header>`;
}

// Chỉ xuống dòng giữa các vế câu khi còn đủ chỗ, để tiêu đề không bị ngắt giữa cụm từ.
const phrases = (title) =>
  title.split(/(?<=[,.;:])\s+/).map((part) => html`<span class="phrase">${part}</span> `);

function hero({ hero: h, site, lines }) {
  const target = lines[0]?.id ?? 'bao-gia';
  return html`<section class="zone hero" id="dau-trang" style="${zone(HERO_BLUE)}">
    <div class="wrap hero-grid">
      <div class="hero-copy">
        <h1>${phrases(h.title)}</h1>
        <p class="lead">${h.text}</p>
        <div class="actions">
          <a class="button button-fg" href="#${target}">${h.cta}</a>
          <a class="button button-line" href="${telHref(site.phone)}">Gọi ${site.phone}</a>
        </div>
      </div>
      <div class="stage stage-hero" data-stage="valve">
        <button class="valve-button" type="button" data-valve aria-pressed="false" hidden>
          <span class="valve-dot"></span><span data-valve-label>Mở van</span>
        </button>
      </div>
    </div>
  </section>`;
}

// Mặt cắt ống vẽ theo tỉ lệ thật giữa đường kính và độ dày.
function ring(size, maxDiameter) {
  const outer = 14 + (size.d / maxDiameter) * 54;
  const wall = Math.max(3.5, (outer * size.wall) / size.d);
  const box = outer + 4;
  return html`<svg class="ring" width="${box.toFixed(1)}" height="${box.toFixed(1)}" viewBox="0 0 ${box.toFixed(1)} ${box.toFixed(1)}" aria-hidden="true">
    <circle class="ring-water" cx="${(box / 2).toFixed(1)}" cy="${(box / 2).toFixed(1)}" r="${(outer / 2 - wall).toFixed(1)}" />
    <circle class="ring-wall" cx="${(box / 2).toFixed(1)}" cy="${(box / 2).toFixed(1)}" r="${(outer / 2 - wall / 2).toFixed(1)}" stroke-width="${wall.toFixed(1)}" />
    <circle class="ring-edge" cx="${(box / 2).toFixed(1)}" cy="${(box / 2).toFixed(1)}" r="${(outer / 2).toFixed(1)}" />
  </svg>`;
}

export const defaultSizeIndex = (sizes) => Math.floor(sizes.length / 2);

function lineSection(line, index) {
  const max = line.sizes.at(-1).d;
  const picked = line.sizes[defaultSizeIndex(line.sizes)];
  const meters = line.unitLength * 5;
  const facts = [
    ['Dùng cho', line.use],
    ['Nhiệt độ nước', line.temp],
    ['Cách nối', line.joint],
    ['Tiêu chuẩn', line.standard],
  ].filter(([, value]) => value);

  return html`<section class="zone line ${index % 2 ? 'line-flip' : ''}" id="${line.id}" data-line="${line.id}" style="${zone(line.background)};--pipe:${line.pipeColor}">
    <div class="wrap line-grid">
      <div class="stage stage-line" data-stage="line" data-stage-line="${line.id}"></div>
      <div class="line-copy">
        <h2>${line.name}</h2>
        <p class="lead">${line.summary}</p>
        <dl class="facts">${facts.map(([k, v]) => html`<div><dt>${k}</dt><dd>${v}</dd></div>`)}</dl>

        <form class="picker" data-picker="${line.id}">
          <fieldset>
            <legend>Chọn cỡ ống, đường kính ngoài tính bằng mm</legend>
            <div class="sizes">
              ${line.sizes.map(
                (s) => html`<label class="size">
                  <input type="radio" name="size-${line.id}" value="${s.d}" ${s === picked ? html`checked` : ''} />
                  <span class="size-ring">${ring(s, max)}</span>
                  <span class="size-name">Ø${s.d}</span>
                </label>`,
              )}
            </div>
          </fieldset>
          <div class="quote-row">
            <p class="unit-price">
              <strong data-price>${money(picked.price)}</strong> mỗi mét
              <span data-spec>Ø${picked.d}, dày ${decimal(picked.wall)} mm, PN${decimal(picked.pn)}</span>
            </p>
            <label class="meters">Số mét cần
              <input type="number" name="meters" min="1" max="100000" step="1" value="${meters}" inputmode="numeric" />
            </label>
            <p class="estimate" data-estimate aria-live="polite">5 ${line.unitName} ${decimal(line.unitLength)} m, khoảng <strong>${money(meters * picked.price)}</strong></p>
            <button class="button button-fg" type="submit">Thêm vào báo giá</button>
          </div>
        </form>

        <details class="price-table">
          <summary>Xem bảng giá ${line.name}</summary>
          <table>
            <thead><tr><th scope="col">Cỡ</th><th scope="col">Độ dày</th><th scope="col">Áp suất</th><th scope="col">Giá mỗi mét</th></tr></thead>
            <tbody>${line.sizes.map(
              (s) => html`<tr><th scope="row">Ø${s.d}</th><td>${decimal(s.wall)} mm</td><td>PN${decimal(s.pn)}</td><td>${money(s.price)}</td></tr>`,
            )}</tbody>
          </table>
        </details>
      </div>
    </div>
  </section>`;
}

function shop({ shop: s, products }) {
  if (!s.visible || !products.length) return '';
  const categories = [...new Set(products.map((p) => p.category))];
  return html`<section class="shop" id="phu-kien">
    <div class="wrap">
      <div class="shop-head">
        <h2>${s.title}</h2>
        <p class="lead">${s.text}</p>
      </div>
      <div class="filters" role="group" aria-label="Lọc theo nhóm hàng">
        <button type="button" data-filter="" aria-pressed="true">Tất cả</button>
        ${categories.map((c) => html`<button type="button" data-filter="${c}" aria-pressed="false">${c}</button>`)}
      </div>
      <ul class="shelf">
        ${products.map(
          (p) => html`<li class="item" data-category="${p.category}">
            <div class="item-photo">${
              p.image && html`<img src="${p.image}" alt="" width="480" height="480" loading="lazy" decoding="async" />`
            }</div>
            <h3>${p.name}</h3>
            <p>${p.description}</p>
            <div class="item-foot">
              <span><strong>${p.price ? money(p.price) : 'Giá liên hệ'}</strong>${p.price ? ` / ${p.unit}` : ''}</span>
              <button type="button" data-add="${p.id}" aria-label="Thêm ${p.name} vào báo giá">Thêm</button>
            </div>
          </li>`,
        )}
      </ul>
    </div>
  </section>`;
}

function steps({ steps: s }) {
  if (!s.visible || !s.items.length) return '';
  return html`<section class="steps" id="giao-hang">
    <div class="wrap"><h2>${s.title}</h2></div>
    <div class="stage stage-rail" data-stage="rail"></div>
    <ol class="wrap step-list" style="--n:${s.items.length}">
      ${s.items.map((i) => html`<li data-step><h3>${i.title}</h3><p>${i.text}</p></li>`)}
    </ol>
  </section>`;
}

function faq({ faq: f }) {
  if (!f.visible || !f.items.length) return '';
  return html`<section class="faq" id="hoi-dap">
    <div class="wrap faq-grid">
      <h2>${f.title}</h2>
      <div>${f.items.map((i) => html`<details><summary>${i.q}</summary><p>${i.a}</p></details>`)}</div>
    </div>
  </section>`;
}

function contact({ contact: c, site }) {
  return html`<section class="zone contact" id="bao-gia" style="${zone(HERO_BLUE)}">
    <div class="wrap contact-grid">
      <div class="contact-copy">
        <h2>${c.title}</h2>
        <p class="lead">${c.text}</p>
        <form class="quote-form" data-quote-form novalidate>
          <div class="cart" data-cart>
            <p class="cart-empty">Danh sách đang trống. Chọn cỡ ống hoặc phụ kiện ở trên, hoặc ghi thẳng vào ô ghi chú.</p>
          </div>
          <div class="fields">
            <label>Tên của bạn<input name="name" autocomplete="name" maxlength="80" required /></label>
            <label>Số điện thoại<input name="phone" type="tel" autocomplete="tel" inputmode="tel" maxlength="30" required /></label>
            <label class="wide">Địa chỉ công trình<input name="address" autocomplete="street-address" maxlength="200" /></label>
            <label class="wide">Ghi chú<textarea name="note" rows="3" maxlength="1000"></textarea></label>
            <label class="trap" aria-hidden="true">Website<input name="website" tabindex="-1" autocomplete="off" /></label>
          </div>
          <p class="form-message" data-form-message role="status"></p>
          <button class="button button-ink" type="submit">Gửi yêu cầu báo giá</button>
        </form>
      </div>
      <div class="stage stage-tap" data-stage="tap"></div>
    </div>
    <footer class="pool">
      <div class="wrap pool-grid">
        <div><a class="logo" href="#dau-trang">${logo}<span>${site.name}</span></a><p>${site.tagline}</p></div>
        <address>
          <a href="${telHref(site.phone)}">${site.phone}</a>
          ${site.zalo && html`<a href="https://zalo.me/${site.zalo}" rel="noopener">Nhắn Zalo</a>`}
          ${site.email && html`<a href="mailto:${site.email}">${site.email}</a>`}
        </address>
        <p>${site.address}<br />${site.hours}</p>
        ${site.notice && html`<p class="notice">${site.notice}</p>`}
      </div>
    </footer>
  </section>`;
}

export function renderPage(content) {
  const { site } = content;
  const view = {
    ...content,
    lines: content.lines.filter((l) => l.visible),
    products: content.products.filter((p) => p.visible),
  };
  const clientData = {
    lines: view.lines.map(({ id, name, code, unitName, unitLength, fitting, pipeColor, stripeColor, background, sizes }) => ({
      id, name, code, unitName, unitLength, fitting, pipeColor, stripeColor, background, sizes,
    })),
    products: view.products.map(({ id, name, unit, price }) => ({ id, name, unit, price })),
    brand: site.name,
  };

  return html`<!doctype html>
<html lang="vi">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${site.seoTitle}</title>
  <meta name="description" content="${site.seoDescription}" />
  <meta property="og:type" content="website" />
  <meta property="og:locale" content="vi_VN" />
  <meta property="og:title" content="${site.seoTitle}" />
  <meta property="og:description" content="${site.seoDescription}" />
  <meta name="theme-color" content="#ffffff" />
  <link rel="icon" href="/img/icon.svg" type="image/svg+xml" />
  <link rel="preload" href="/fonts/archivo-latin-wdth-normal.woff2" as="font" type="font/woff2" crossorigin />
  <link rel="preload" href="/fonts/archivo-vietnamese-wdth-normal.woff2" as="font" type="font/woff2" crossorigin />
  <link rel="stylesheet" href="/css/fonts.css" />
  <link rel="stylesheet" href="/css/site.css" />
  <link rel="stylesheet" href="/css/motion.css" />
  <script src="/js/intro.js"></script>
</head>
<body>
  <a class="skip" href="#noi-dung">Đến nội dung chính</a>
  ${header(view)}
  <canvas class="pipes" id="pipes" aria-hidden="true"></canvas>
  <main id="noi-dung">
    ${hero(view)}
    ${view.lines.map(lineSection)}
    ${shop(view)}
    ${steps(view)}
    ${faq(view)}
    ${contact(view)}
  </main>
  <nav class="dock" aria-label="Liên hệ nhanh">
    <a href="${telHref(site.phone)}">Gọi</a>
    ${site.zalo && html`<a href="https://zalo.me/${site.zalo}" rel="noopener">Zalo</a>`}
    <a href="#bao-gia">Báo giá<span class="count" data-count hidden></span></a>
  </nav>
  ${jsonBlock('site-data', clientData)}
  <script type="module" src="/js/main.js"></script>
</body>
</html>`.toString();
}
