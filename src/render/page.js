import { decimal, money, textColorOn } from './format.js';
import { html, jsonBlock } from './html.js';

const HERO_BLUE = '#eef1f6';
const zone = (background) => `--bg:${background};--fg:${textColorOn(background)}`;
// 0900000000 -> 0900 000 000
const spacePhone = (digits) => digits.replace(/^(\d{4})(\d{3})(\d{3})$/, '$1 $2 $3');
const telHref = (phone) => `tel:${phone.replace(/[^\d+]/g, '')}`;

const logo = html`<span class="apec-logo"><img src="/img/apec/logo.png" alt="APEC Technology" /></span>`;

const icon = (name) => html`<svg class="ui-icon" aria-hidden="true"><use href="/img/phosphor.svg#${name}" /></svg>`;
const contactIcon = (name) => html`<img src="/img/${name}.svg" alt="" width="28" height="28" />`;
const ICONS = {
  next: icon('arrow-right'),
  list: icon('clipboard-text'),
  phone: contactIcon('google-phone'),
  mail: contactIcon('gmail'),
  pin: contactIcon('google-maps'),
  clock: contactIcon('hours'),
  zalo: contactIcon('zalo'),
  tiktok: html`<img class="tiktok-icon" src="/img/tiktok.svg" alt="" width="24" height="24" />`,
};

// Mục nào để trống trong trang quản trị thì không hiện.
function contactMenu(site) {
  const rows = [
    [site.phone, 'Gọi điện', ICONS.phone, telHref(site.phone)],
    [spacePhone(site.zalo), 'Nhắn Zalo', ICONS.zalo, `https://zalo.me/${site.zalo}`, true],
    [site.email, 'Gửi email', ICONS.mail, `mailto:${site.email}`],
    [site.address, 'Chỉ đường', ICONS.pin, `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(site.address)}`, true],
    [site.hours, 'Giờ mở cửa', ICONS.clock],
  ].filter(([value]) => value);

  return html`<details class="contact-menu" data-contact-menu>
    <summary>${icon('phone-call')}Liên hệ${icon('caret-down')}</summary>
    <div class="contact-popover">
      <div class="contact-heading">
        <span>APEC Technology</span>
        <strong>Liên hệ tư vấn</strong>
        <canvas width="168" height="100" aria-hidden="true"></canvas>
      </div>
      <ul class="contact-panel">
      ${rows.map(([value, label, symbol, href, newTab]) => {
        const body = html`${symbol}<span><b>${label}</b>${value}</span>`;
        if (!href) return html`<li><div>${body}</div></li>`;
        return html`<li><a href="${href}"${newTab && html` target="_blank" rel="noopener"`}>${body}${icon(newTab ? 'arrow-square-out' : 'caret-right')}</a></li>`;
      })}
      </ul>
    </div>
  </details>`;
}

function header({ site, lines, steps, faq, shop, products }) {
  return html`<header class="bar">
    <div class="wrap bar-row">
      <a class="logo" href="#dau-trang">${logo}<span>${site.name}</span></a>
      <nav class="bar-nav" aria-label="Điều hướng">
        <a href="#dau-trang">Trang chủ</a>
        ${lines.map((l) => html`<a href="#${l.id}">${l.name}</a>`)}
        ${shop.visible && products.length > 0 && html`<a href="#phu-kien">Phụ kiện</a>`}
        ${steps.visible && steps.items.length > 0 && html`<a href="#thi-cong">Thi công</a>`}
        ${faq.visible && faq.items.length > 0 && html`<a href="#hoi-dap">Hỏi đáp</a>`}
      </nav>
      <div class="preferences">
        <button type="button" data-language role="switch" aria-label="Tiếng Anh" aria-checked="false">
          <svg aria-hidden="true" viewBox="0 0 30 20">
            <rect width="30" height="20" fill="#da251d"/>
            <path fill="#ff0" d="M15 3.5 19 15.8 8.5 8.2h13L11 15.8Z"/>
          </svg>
          <svg aria-hidden="true" viewBox="0 0 30 20">
            <rect width="30" height="20" fill="#012169"/>
            <path stroke="white" stroke-width="5" d="m0 0 30 20M30 0 0 20"/>
            <path stroke="#c8102e" stroke-width="2" d="m0 0 30 20M30 0 0 20"/>
            <path stroke="white" stroke-width="7" d="M15 0v20M0 10h30"/>
            <path stroke="#c8102e" stroke-width="4" d="M15 0v20M0 10h30"/>
          </svg>
        </button>
        <button type="button" data-theme role="switch" aria-label="Chế độ tối" aria-checked="false">
          <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round">
            <circle cx="12" cy="12" r="4"/>
            <path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.4 1.4m11.2 11.2L19 19M5 19l1.4-1.4M17.6 6.4 19 5"/>
          </svg>
          <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round">
            <path d="M21 13A9 9 0 0 1 11 3a9 9 0 1 0 10 10Z"/>
          </svg>
        </button>
      </div>
      ${contactMenu(site)}
      <a class="button button-ink" href="#bao-gia">${ICONS.list}Báo giá<span class="count" data-count hidden></span></a>
    </div>
  </header>`;
}

// Chỉ xuống dòng giữa các vế câu khi còn đủ chỗ, để tiêu đề không bị ngắt giữa cụm từ.
const phrases = (title) =>
  title.split(/(?<=[,.;:])\s+/).map((part) => html`<span class="phrase">${part}</span> `);

function hero({ hero: h, site, lines, shop, products }) {
  const target = lines[0]?.id ?? (shop.visible && products.length ? 'phu-kien' : 'bao-gia');
  return html`<section class="zone hero" id="dau-trang" style="${zone(HERO_BLUE)}">
    <div class="wrap hero-grid">
      <div class="hero-copy">
        <p class="eyebrow">Cơ điện · APEC Technology</p>
        <h1>${phrases(h.title)}</h1>
        <p class="lead">${h.text}</p>
        <div class="actions">
          <a class="button button-fg" href="#${target}">${h.cta}${ICONS.next}</a>
          <a class="button button-line" href="${telHref(site.phone)}">${icon('phone-call')}${site.phone}</a>
        </div>
      </div>
      ${lines.length ? html`<div class="stage stage-hero" data-stage="valve"></div>`
        : html`<div class="showcase" role="group" aria-label="Khám phá phụ kiện">
          <div class="project-view">
            <img src="/img/apec/cut.webp" alt="Cút 90°" fetchpriority="high" />
            <img src="/img/apec/chech.webp" alt="Chếch 120°" hidden />
            <img src="/img/apec/tranh.webp" alt="Ống tránh" hidden />
            <canvas hidden aria-label="Mô hình minh họa. Kéo hoặc dùng phím mũi tên để xoay." tabindex="0"></canvas>
          </div>
          <div class="viewer-tools" hidden>
            <span>3D minh họa · Kéo để xoay</span>
            <button type="button" data-photo>Xem ảnh thật</button>
          </div>
          <div class="project-controls">
            <button type="button" aria-label="Mẫu trước" data-slide="-1">${icon('caret-right')}</button>
            <div aria-live="polite"><small>01 / 03</small><strong>Cút 90°</strong></div>
            <button type="button" aria-label="Mẫu sau" data-slide="1">${icon('caret-right')}</button>
          </div>
        </div>`}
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
  // Các mã cùng tên, ảnh và mô tả chỉ khác cỡ ống được đặt cạnh nhau.
  const groups = new Map();
  for (const p of products) {
    const sized = /^D\d+$/.test(p.category) && p.name.endsWith(' ' + p.category);
    const name = sized ? p.name.slice(0, -p.category.length - 1) : p.name;
    const [code, description] = sized && p.description.includes(' · ')
      ? [p.description.split(' · ')[0], p.description.slice(p.description.indexOf(' · ') + 3)]
      : ['', p.description];
    const key = sized ? JSON.stringify([name, p.image, description]) : p.id;
    if (!groups.has(key)) groups.set(key, { name, image: p.image, description, variants: [] });
    groups.get(key).variants.push({ ...p, code });
  }
  return html`<section class="shop" id="phu-kien">
    <div class="wrap">
      <div class="shop-head">
        <div><p class="eyebrow">Danh mục sản phẩm</p><h2>${s.title}</h2></div>
        <div class="filters" role="group" aria-label="Lọc theo nhóm hàng">
          <button type="button" data-filter="" aria-pressed="true">Tất cả</button>
          ${categories.map((c) => html`<button type="button" data-filter="${c}" aria-pressed="false">${c}</button>`)}
        </div>
      </div>
      <p class="shop-note">${s.text}</p>
      <ul class="shelf">
        ${[...groups.values()].map(({ name, image, description, variants }) => html`
          <li class="item">
            ${image ? html`<button type="button" class="item-photo" aria-label="Phóng to ảnh ${name}">
              <img src="${image}" alt="${name}" loading="lazy" />${icon('arrow-square-out')}
            </button>` : html`<div class="item-photo"></div>`}
            <h3>${name}</h3>
            <p>${description}</p>
            <div class="variants">
              ${variants.map((p) => html`<div class="item-foot" data-category="${p.category}">
                <span>${p.category}<small>${p.code}</small></span>
                <strong>${p.price ? money(p.price) : 'Liên hệ'}<small>${p.price ? '/ ' + p.unit : ''}</small></strong>
                <button type="button" data-add="${p.id}" aria-label="Thêm ${p.name} vào báo giá">Thêm</button>
              </div>`)}
            </div>
          </li>`)}
      </ul>
    </div>
  </section>`;
}

function steps({ steps: s, lines }) {
  if (!s.visible || !s.items.length) return '';
  return html`<section class="steps" id="thi-cong">
    <div class="wrap"><p class="eyebrow">Ứng dụng tại công trình</p><h2>${s.title}</h2></div>
    ${lines.length > 0 && html`<div class="stage stage-rail" data-stage="rail"></div>`}
    <ol class="wrap step-list" style="--n:${s.items.length}">
      ${s.items.map((i, index) => html`<li data-step>
        ${i.image && html`<button class="site-photo" type="button" aria-label="Phóng to ảnh ${i.title}">
          <img loading="lazy" src="${i.image}" alt="${i.title}" />
          ${icon('arrow-square-out')}
        </button>`}
        <div><small>0${index + 1}</small><h3>${i.title}</h3><p>${i.text}</p></div></li>`)}
    </ol>
  </section>`;
}

function faq({ faq: f }) {
  if (!f.visible || !f.items.length) return '';
  return html`<section class="faq" id="hoi-dap">
    <div class="wrap faq-grid">
      <h2>${f.title}</h2>
      <div>${f.items.map((i) => html`<details><summary>${i.q}${icon('plus-circle')}</summary><p>${i.a}</p></details>`)}</div>
    </div>
  </section>`;
}

function contact({ contact: c, site, lines }) {
  return html`<section class="zone contact" id="bao-gia" style="${zone(HERO_BLUE)}">
    <div class="wrap contact-grid">
      <div class="contact-copy">
        <h2>${c.title}</h2>
        <p class="lead">${c.text}</p>
        <form class="quote-form" data-quote-form novalidate>
          <template id="remove-icon">${icon('trash')}</template>
          <div class="cart" data-cart>
            <p class="cart-empty">Danh sách đang trống. Chọn phụ kiện ở trên hoặc ghi nhu cầu vào ô ghi chú.</p>
          </div>
          <div class="fields">
            <label>Tên của bạn<input name="name" autocomplete="name" maxlength="80" required /></label>
            <label>Số điện thoại<input name="phone" type="tel" autocomplete="tel" inputmode="tel" maxlength="30" required /></label>
            <label class="wide">Địa chỉ công trình<input name="address" autocomplete="street-address" maxlength="200" /></label>
            <label class="wide">Ghi chú<textarea name="note" rows="3" maxlength="1000"></textarea></label>
            <label class="trap" aria-hidden="true">Website<input name="website" tabindex="-1" autocomplete="off" /></label>
          </div>
          <p class="form-message" data-form-message role="status"></p>
          <button class="button button-ink" type="submit">Gửi yêu cầu báo giá ${icon('paper-plane-tilt')}</button>
        </form>
      </div>
      ${lines.length ? html`<div class="stage stage-tap" data-stage="tap"></div>`
        : html`<video class="work-video" controls playsinline preload="none" poster="/img/apec/goc.webp" aria-label="Video thi công ống điện trên trần" src="/img/apec/thi-cong.mp4"></video>`}
    </div>
    <footer class="pool" id="lien-he">
      <div class="wrap pool-grid">
        <div class="footer-brand">
          <a href="#dau-trang" aria-label="${site.name} – Trang chủ">${logo}</a>
          <p>${site.tagline}</p>
        </div>
        <address class="footer-info">
          <h3>Liên hệ tư vấn</h3>
          <a href="${telHref(site.phone)}">${ICONS.phone}Hotline ${site.phone}</a>
          ${site.zalo && html`<a href="https://zalo.me/${site.zalo}" rel="noopener">${ICONS.zalo}Zalo ${spacePhone(site.zalo)}</a>`}
          ${site.email && html`<a href="mailto:${site.email}">${ICONS.mail}${site.email}</a>`}
        </address>
        ${(site.address || site.hours) && html`<div class="footer-info">
          <h3>${site.address ? 'Văn phòng' : 'Giờ làm việc'}</h3>
          ${site.address && html`<p>${ICONS.pin}${site.address}</p>`}
          ${site.hours && html`<p>${ICONS.clock}${site.hours}</p>`}
          ${site.address && html`<a class="map-link" href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(site.address)}" target="_blank" rel="noopener">Xem bản đồ ${icon('arrow-square-out')}</a>`}
        </div>`}
        ${site.notice && html`<p class="notice">${site.notice}</p>`}
      </div>
      <div class="footer-base">
        <div class="wrap">
          <span>© ${site.name}</span>
          <a href="https://www.tiktok.com/@Phukienongdienpvc" rel="noopener">${ICONS.tiktok}TikTok @Phukienongdienpvc</a>
          <a href="#dau-trang">Về đầu trang ${icon('arrow-circle-up')}</a>
        </div>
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
  <link rel="icon" href="/img/icon.svg?v=apec" type="image/svg+xml" sizes="any" />
  <link rel="preload" href="/fonts/archivo-latin-wdth-normal.woff2" as="font" type="font/woff2" crossorigin />
  <link rel="preload" href="/fonts/archivo-vietnamese-wdth-normal.woff2" as="font" type="font/woff2" crossorigin />
  <link rel="stylesheet" href="/css/fonts.css" />
  <link rel="stylesheet" href="/css/site.css" />
  <link rel="stylesheet" href="/css/motion.css" />
  <link rel="stylesheet" href="/css/preferences.css" />
  <script src="/js/intro.js"></script>
</head>
<body>
  <a class="skip" href="#noi-dung">Đến nội dung chính</a>
  ${header(view)}
  ${view.lines.length > 0 && html`<canvas class="pipes" id="pipes" aria-hidden="true"></canvas>`}
  <main id="noi-dung">
    ${hero(view)}
    ${view.lines.map(lineSection)}
    ${shop(view)}
    ${steps(view)}
    ${faq(view)}
    ${contact(view)}
  </main>
  <dialog class="photo-dialog" aria-labelledby="photo-caption">
    <form method="dialog"><button aria-label="Đóng ảnh">×</button></form>
    <img alt="" /><p id="photo-caption"></p>
  </dialog>
  <nav class="dock" aria-label="Liên hệ nhanh">
    <a href="${telHref(site.phone)}">Gọi</a>
    ${site.zalo && html`<a href="https://zalo.me/${site.zalo}" rel="noopener">${ICONS.zalo}Zalo</a>`}
    <a href="#bao-gia">Báo giá<span class="count" data-count hidden></span></a>
  </nav>
  ${jsonBlock('site-data', clientData)}
  <script type="module" src="/js/main.js"></script>
</body>
</html>`.toString();
}
