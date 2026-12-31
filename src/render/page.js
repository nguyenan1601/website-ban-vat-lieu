import { renderSVG } from 'uqr';
import { errorPage } from './errors.js';
import { decimal, money, textColorOn } from './format.js';
import { bypass, conduitShape } from './conduit.js';
import { html, jsonBlock } from './html.js';
import { categoriesOf, groupProducts, MIN_ORDER_QTY } from '../product.js';
import { clip, faqData, listData, productData, seoHead, sitemap } from './seo.js';

const HERO_BLUE = '#f3f6f9';
const zone = (background) => `--bg:${background};--fg:${textColorOn(background)}`;
// 0900000000 -> 0900 000 000
const spacePhone = (digits) => digits.replace(/^(\d{4})(\d{3})(\d{3})$/, '$1 $2 $3');
const telHref = (phone) => `tel:${phone.replace(/[^\d+]/g, '')}`;

const logo = site => site.logo ? html`<span class="apec-logo custom-logo"><img src="${site.logo}" alt="${site.name}" /></span>` : html`<span class="apec-logo"><img src="/img/apec/logo.webp" alt="APEC Technology" width="440" height="440" /></span>`;

const icon = (name) => html`<svg class="ui-icon" aria-hidden="true"><use href="/img/phosphor.svg?v=3#${name}" /></svg>`;
const contactIcon = (name) => html`<img src="/img/${name}.svg" alt="" width="28" height="28" />`;
const ICONS = {
  cart: html`<svg class="ui-icon" viewBox="0 0 24 24" aria-hidden="true">
    <path d="M2 3h2.5l3 12a2 2 0 0 0 2 1.5H19M5.4 6.5H22l-2.2 7H7.2" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>
    <circle cx="9.5" cy="20" r="1.6"/><circle cx="18.5" cy="20" r="1.6"/>
  </svg>`,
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
    <summary>${icon('headset')}<span class="sr-only">Liên hệ</span></summary>
    <div class="contact-popover">
      <ul class="contact-panel">
      ${rows.map(([value, label, symbol, href, newTab]) => {
        const body = html`${symbol}<span><b>${label}</b>${value}</span>`;
        if (!href) return html`<li><div>${body}</div></li>`;
        return html`<li><a href="${href}"${newTab && html` target="_blank" rel="noopener"`}>${body}</a></li>`;
      })}
      </ul>
    </div>
  </details>`;
}

function header({ site, lines, steps, faq, shop, products }, route) {
  const link = (href, label) => {
    const current = href === route ? 'page' : href === '/phu-kien' && route === '/phu-kien/:id' && 'true';
    return html`<a href="${href}"${current && html` aria-current="${current}"`}>${label}</a>`;
  };
  return html`<header class="bar">
    <div class="wrap bar-row">
      <a class="logo" href="/">${logo(site)}<span>${site.name}</span></a>
      <nav class="bar-nav" aria-label="Điều hướng">
        ${link('/', 'Trang chủ')}
        ${lines.length > 2 ? html`<a href="/#${lines[0].id}">Dòng ống</a>` : lines.map((l) => html`<a href="/#${l.id}">${l.name}</a>`)}
        ${shop.visible && products.length > 0 && link('/phu-kien', 'Phụ kiện')}
        ${steps.visible && (steps.items.length + steps.videos.length > 0) && link('/thi-cong', 'Ảnh công trình')}
        ${faq.visible && faq.items.length > 0 && link('/hoi-dap', 'Hỏi đáp')}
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
      <a class="button quote-button" href="/bao-gia">${ICONS.cart}<span class="quote-label">Giỏ hàng<small data-cart-total hidden></small></span><span class="count" data-count hidden></span></a>
    </div>
  </header>`;
}

// Chỉ xuống dòng giữa các vế câu khi còn đủ chỗ, để tiêu đề không bị ngắt giữa cụm từ.
const phrases = (title) =>
  title.split(/(?<=[,.;:])\s+/).map((part) => html`<span class="phrase">${part}</span> `);

const sizeHref = (view, category) => (view.groups.length > HOME_LIMIT ? `/phu-kien?loai=${encodeURIComponent(category)}` : '#phu-kien');

function hero(view) {
  const { hero: h, site, lines, shop, products, groups } = view;
  const samples = h.samples.filter(s => s.visible);
  const target = lines[0]?.id ?? (shop.visible && products.length ? 'phu-kien' : 'bao-gia');
  const { sizes } = categoriesOf(shop.visible ? groups : []);
  const quickSizes = sizes.length > 0 && html`<div class="quick-sizes">
    <span>Chọn nhanh cỡ ống</span>
    ${sizes.map((size) => html`<a href="${sizeHref(view, size)}" data-size="${size}">${size}</a>`)}
  </div>`;
  return html`<section class="zone hero" id="dau-trang" style="${zone(HERO_BLUE)}">
    <div class="wrap hero-grid">
      <div class="hero-copy">
        <h1${fit(h.title)}>${phrases(h.title)}</h1>
        <p class="lead">${h.text}</p>
        <div class="actions">
          <a class="button button-fg" href="#${target}">${h.cta}${icon('arrow-right')}</a>
          <a class="button button-line" href="${telHref(site.phone)}">${icon('phone-call')}${site.phone}</a>
        </div>
        ${lines.length > 0 && quickSizes}
      </div>
      ${lines.length ? html`<div class="stage stage-hero" data-stage="valve"></div>`
        : html`<div class="showcase" role="group" aria-label="Khám phá phụ kiện">
          <div class="viewer-tools" hidden>
            <span>3D minh họa · Kéo để xoay</span>
            <button type="button" data-photo>Xem ảnh thật</button>
          </div>
          <div class="project-view">
            ${samples.map(({ image, title, model, color, length }, index) => html`<img src="${image}" data-model="${model}" data-color="${color}" data-length="${length}" alt="${title}"${index ? html` hidden` : html` fetchpriority="high"`} />`)}
            <canvas hidden aria-label="Mô hình minh họa. Kéo hoặc dùng phím mũi tên để xoay." tabindex="0"></canvas>
          </div>
          <fieldset class="project-controls">
            <legend class="sr-only">Khám phá phụ kiện</legend>
            ${samples.map(({ image, thumb, title: name }, index) => html`<label>
              <input class="sr-only" type="radio" name="sample" value="${index}"${index === 0 && html` checked`} />
              <img src="${thumb || image}" alt="" width="160" height="102" />
              <span>${name}</span>
            </label>`)}
          </fieldset>
        </div>`}
      ${!lines.length && quickSizes && bypass(quickSizes)}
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

// Trang chủ chỉ giới thiệu phần đầu, danh sách đầy đủ nằm ở trang riêng.
const HOME_LIMIT = 6;

// Tiêu đề do quản trị nhập, dài tới 120 ký tự: càng dài thì cỡ chữ càng nhỏ để không chiếm hết màn hình.
function fit(title) {
  const longest = Math.max(...title.split(/\s+/).map((word) => word.length));
  const scale = Math.min(title.length <= 36 ? 1 : Math.max(0.46, Math.sqrt(36 / title.length)), longest <= 14 ? 1 : 14 / longest);
  return scale < 1 && html` style="--fit:${scale.toFixed(2)}"`;
}

function heading(title, primary) {
  if (!title) return '';
  return primary ? html`<h1${fit(title)}>${title}</h1>` : html`<h2${fit(title)}>${title}</h2>`;
}

const price = (product) => (product.price ? money(product.price) : 'Liên hệ');

function photo(name, image, eager = false) {
  if (!image) return html`<div class="item-photo no-photo"><img src="/img/icon.svg" alt="" /></div>`;
  return html`<button type="button" class="item-photo" aria-label="Phóng to ảnh ${name}">
    <img src="${image}" alt="${name}" ${eager ? html`fetchpriority="high"` : html`loading="lazy"`} />${icon('magnifying-glass-plus')}
  </button>`;
}

// Số lượng, tổng tiền và nút thêm, dùng chung cho thẻ sản phẩm và trang chi tiết.
function buyRow(product, label) {
  return html`<p class="buy-total">
      <span data-code>${product.code}</span>
      <span data-subtotal-label${!product.price && html` hidden`}>Tổng tiền</span>
      <strong data-subtotal aria-live="polite">${product.price ? money(product.price) : 'Giá liên hệ'}</strong>
    </p>
    <div class="buy-row">
      <div class="stepper">
        <button type="button" data-step="-1" aria-label="Giảm số lượng">−</button>
        <input type="number" name="qty" min="1" max="1000000" step="1" value="1" required inputmode="numeric" autocomplete="off" aria-label="Số lượng" />
        <button type="button" data-step="1" aria-label="Tăng số lượng">+</button>
      </div>
      <button class="button button-main" type="submit" data-add="${product.id}">${label}</button>
    </div>
    <p class="buy-error" data-buy-error role="alert"></p>`;
}

function shop(view, primary = false) {
  const { shop: s, products, groups } = view;
  if (!s.visible || !products.length) return '';
  const { sizes, others } = categoriesOf(groups);
  const categories = [...sizes, ...others];
  const partial = !primary && groups.length > HOME_LIMIT;
  return html`<section class="shop" id="phu-kien">
    <div class="wrap">
      <div class="shop-head">
        ${primary ? html`<h2 class="sr-only">Danh sách phụ kiện</h2>` : html`<div>${heading(s.title)}<p class="shop-note">${s.text}</p></div>`}
        <div class="filters" role="group" aria-label="Lọc theo nhóm hàng">
          ${partial ? categories.map((c) => html`<a href="${sizeHref(view, c)}">${c}</a>`) : html`
          <button type="button" data-filter="" aria-pressed="true">Tất cả</button>
          ${categories.map((c) => html`<button type="button" data-filter="${c}" aria-pressed="false">${c}</button>`)}`}
        </div>
      </div>
      <ul class="shelf">
        ${(partial ? groups.slice(0, HOME_LIMIT) : groups).map(({ name, image, description, variants }) => html`<li class="item">
          ${photo(name, image)}
          <h3><a data-detail href="/phu-kien/${variants[0].id}">${name}${icon('arrow-right')}</a></h3>
          <p>${description}</p>
          <form class="buy" data-buy novalidate>
            <fieldset class="options">
              <legend class="sr-only">Cỡ ống</legend>
              ${variants.map((p, i) => html`<label class="option">
                <input type="radio" name="product" value="${p.id}" data-category="${p.category}" data-code="${p.code}"${i === 0 && html` checked`} />
                <b>${p.category}</b><small>${price(p)}</small>
              </label>`)}
            </fieldset>
            ${buyRow(variants[0], 'Thêm')}
          </form>
        </li>`)}
      </ul>
      ${partial && html`<a class="button button-line more" href="/phu-kien">Xem tất cả ${groups.length} phụ kiện</a>`}
    </div>
  </section>`;
}

const sitePhoto = (i, eager = false) => html`<button class="site-photo" type="button" data-full="${i.image}" aria-label="Phóng to ảnh ${i.title}">
          <img ${eager ? html`fetchpriority="high"` : html`loading="lazy"`} src="${i.thumb || i.image}" alt="${i.title}" />
          ${icon('magnifying-glass-plus')}
        </button>`;

function projectGallery({ items, videos }) {
  return html`<div class="wrap project-gallery">
    <ul class="gallery-grid">
        ${videos.map(({src, image, title, duration, guide}) => html`<li class="clips" data-gallery-type="${guide ? 'huong-dan' : 'video'}">
          <button type="button" data-video="${src}" aria-haspopup="dialog">
            <img loading="lazy" src="${image || '/img/icon.svg'}" alt="" />
            <span class="clip-time">${duration}</span><span class="clip-title">${title}</span>
          </button>
        </li>`)}
        ${items.filter(i => i.image).map((i, index) => html`<li data-step>${sitePhoto(i, index === 0)}</li>`)}
    </ul>
    <button type="button" class="button button-line" data-gallery-more hidden><span>Xem thêm</span><span hidden>Thu gọn</span></button>
    <dialog class="photo-dialog clip-dialog" aria-labelledby="clip-caption">
      <form method="dialog"><button aria-label="Đóng video">×</button></form>
      <video controls playsinline></video><p id="clip-caption"></p>
    </dialog>
  </div>`;
}

function steps({ steps: s, lines }, primary = false) {
  if (!s.visible || !(s.items.length + s.videos.length)) return '';
  return html`<section class="steps" id="thi-cong">
    ${primary ? html`<div class="wrap filters gallery-links">
      <button type="button" data-gallery="all" aria-pressed="true">Tất cả</button>
      ${s.videos.some(v => v.guide) && html`<button type="button" data-gallery="huong-dan" aria-pressed="false">Hướng dẫn</button>`}
      ${s.videos.some(v => !v.guide) && html`<button type="button" data-gallery="video" aria-pressed="false">Video thi công</button>`}
      ${s.items.some(i => i.image) && html`<button type="button" data-gallery="anh-cong-trinh" aria-pressed="false">Ảnh thi công</button>`}
    </div>`
      : html`<div class="wrap gallery-links">${s.title && heading(s.title)}<a href="/thi-cong">Xem ảnh và video${icon('arrow-right')}</a></div>`}
    ${lines.length > 0 && html`<div class="stage stage-rail" data-stage="rail"></div>`}
    ${primary ? projectGallery(s) : html`<ul class="step-list">
      ${s.items.filter(i => i.home).slice(0, 6).map(i => html`<li data-step>
        ${i.image && sitePhoto(i)}
        <div><h3>${i.title}</h3><p>${i.text}</p></div></li>`)}
    </ul>`}
  </section>`;
}

function faq({ faq: f }, primary = false) {
  if (!f.visible || !f.items.length) return '';
  const items = primary ? f.items : f.items.slice(0, HOME_LIMIT);
  return html`<section class="faq" id="hoi-dap">
    <div class="wrap faq-grid">
      ${!primary && html`<div>${heading(f.title)}</div>`}
      <div>${items.map((i) => html`<details><summary>${i.q}${icon('plus-circle')}</summary><p>${i.a}</p></details>`)}
        ${items.length < f.items.length && html`<a class="button button-line more" href="/hoi-dap">Xem tất cả câu hỏi</a>`}</div>
    </div>
  </section>`;
}

function footer(site) {
  return html`<footer class="pool" id="lien-he">
    <h2 class="sr-only">Thông tin liên hệ</h2>
    <div class="wrap pool-grid">
      <div class="footer-brand">
        <a href="/" aria-label="${site.name} – Trang chủ">${logo(site)}</a>
        <p>${site.tagline}</p>
      </div>
      <address class="footer-info">
        <h3>Liên hệ tư vấn</h3>
        <a href="${telHref(site.phone)}">${ICONS.phone}Hotline ${site.phone}</a>
        ${site.zalo && html`<a href="https://zalo.me/${site.zalo}" rel="noopener">${ICONS.zalo}Zalo ${spacePhone(site.zalo)}</a>`}
        ${site.email && html`<a href="mailto:${site.email}">${ICONS.mail}${site.email}</a>`}
        ${site.tiktok && html`<a href="${site.tiktok}" rel="noopener">${ICONS.tiktok}TikTok @${site.tiktok.split('@')[1].replace('/', '')}</a>`}
      </address>
      ${(site.address || site.hours) && html`<div class="footer-info">
        <h3>${site.address ? 'Xưởng sản xuất' : 'Giờ làm việc'}</h3>
        ${site.address && html`<p>${ICONS.pin}${site.address}</p>`}
        ${site.hours && html`<p>${ICONS.clock}${site.hours}</p>`}
        ${site.address && html`<a class="map-link" href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(site.address)}" target="_blank" rel="noopener">Xem bản đồ ${icon('arrow-square-out')}</a>`}
      </div>`}
      ${site.notice && html`<p class="notice">${site.notice}</p>`}
    </div>
    <div class="footer-base">
      <div class="wrap">
        <span>© ${site.name}</span>
        ${site.policies.map(p => html`<a href="/chinh-sach/${p.id}">${p.title}</a>`)}
        <a href="#dau-trang">Về đầu trang ${icon('arrow-circle-up')}</a>
      </div>
    </div>
  </footer>`;
}

// Các trang không có biểu mẫu báo giá dùng dải này để đi tới trang Báo giá.
function quoteStrip(site) {
  return html`<aside class="quote-strip" data-quote-strip aria-label="Báo giá">
    <div class="wrap">
      <p><strong data-strip-count>Cần báo giá số lượng lớn?</strong>
        <span data-strip-total>Liên hệ hotline và Zalo để nhận giá tốt nhất.</span></p>
      <a class="button button-line" href="${telHref(site.phone)}">${icon('phone-call')}${site.phone}</a>
    </div>
  </aside>`;
}

function quoteContact(site) {
  const zalo = `https://zalo.me/${site.zalo}`;
  return html`<aside class="quote-contact">
    <h3>Liên hệ nhanh</h3>
    <a href="${telHref(site.phone)}">${ICONS.phone}<span>Hotline<strong>${site.phone}</strong></span></a>
    ${site.zalo && html`<a href="${zalo}" target="_blank" rel="noopener">${ICONS.zalo}<span>Nhắn Zalo<strong>${spacePhone(site.zalo)}</strong></span>${icon('arrow-square-out')}</a>`}
    ${site.hours && html`<div>${ICONS.clock}<span>Giờ mở cửa<strong>${site.hours}</strong></span></div>`}
    ${site.zalo && html`<a class="quote-qr" href="${zalo}" target="_blank" rel="noopener">
      <img width="112" height="112" alt="" src="data:image/svg+xml,${encodeURIComponent(renderSVG(zalo, { border: 4 }))}" />
      <b>Quét mã để nhắn Zalo</b>
    </a>`}
  </aside>`;
}

function contact({ contact: c, site, lines, shop, products }, primary = false) {
  return html`<section class="zone contact" id="bao-gia" style="${zone(HERO_BLUE)}">
    <div class="wrap ${lines.length ? 'contact-grid' : 'contact-centered'}">
      <div class="contact-copy">
        ${heading(c.title, primary)}
        <p class="order-minimum">Đặt tối thiểu ${MIN_ORDER_QTY} cái cho mỗi dòng sản phẩm.</p>
        <form class="quote-form" data-quote-form novalidate>
          <template id="remove-icon">${icon('trash')}</template>
          <div class="cart" data-cart>
            <p class="cart-empty"><span>Danh sách đang trống.</span>
              ${shop.visible && products.length > 0 && html`<a href="/phu-kien">Chọn phụ kiện</a>`}</p>
          </div>
          <p data-min-order="${MIN_ORDER_QTY}" role="status" hidden></p>
          <div class="fields">
            <label>Tên của bạn<input name="name" autocomplete="name" maxlength="80" required /></label>
            <label>Số điện thoại<input name="phone" type="tel" autocomplete="tel" inputmode="tel" maxlength="30" required /></label>
            <label class="wide">Địa chỉ<input name="address" autocomplete="street-address" maxlength="200" /></label>
            <label class="wide">Ghi chú<textarea name="note" rows="3" maxlength="1000"></textarea></label>
            <label class="trap" aria-hidden="true">Website<input name="website" tabindex="-1" autocomplete="off" /></label>
          </div>
          <p class="form-message" data-form-message role="status"></p>
          <button class="button button-ink" type="submit" disabled>Gửi yêu cầu đặt hàng ${icon('paper-plane-tilt')}</button>
        </form>
        ${!lines.length && quoteContact(site)}
      </div>
      ${lines.length > 0 && html`<div class="stage stage-tap" data-stage="tap"></div>`}
    </div>
    ${footer(site)}
  </section>`;
}

function productDetail(view, group, product) {
  const { name, variants } = group;
  const { description, image } = product;
  const work = view.steps.visible ? view.steps.items.filter((i) => i.image).slice(0, 3) : [];
  const related = view.groups.filter((g) => g !== group).slice(0, 4)
    .map((g) => ({ ...g, pick: g.variants.find((p) => p.category === product.category) ?? g.variants[0] }));
  return html`<article class="wrap product-detail">
    ${image && photo(name, image, true)}
    <div>
      ${product.code && html`<p class="eyebrow">${product.code}</p>`}
      ${heading(product.name, true)}
      <p class="lead">${description}</p>
      <nav class="size-links" aria-label="Cỡ ống">
        ${variants.map((p) => html`<a href="/phu-kien/${p.id}"${p === product && html` aria-current="page"`}>${p.category}</a>`)}
      </nav>
      <p class="detail-price"><strong>${price(product)}</strong>
        ${product.price > 0 && html`<span>/ ${product.unit}</span>`}</p>
      <form class="buy" data-buy novalidate>${buyRow(product, 'Thêm vào báo giá')}</form>
    </div>
  </article>
  ${work.length > 0 && html`<section class="wrap in-use">
    <h2>${view.steps.title || CRUMBS['/thi-cong']}</h2>
    <ul>${work.map((i) => html`<li>${sitePhoto(i)}<p>${i.title}</p></li>`)}</ul>
  </section>`}
  ${related.length > 0 && html`<section class="related"><div class="wrap">
    <h2>Phụ kiện liên quan</h2>
    <ul>${related.map(({ name: title, image: src, pick }) => html`<li><a href="/phu-kien/${pick.id}">
      ${src ? html`<img src="${src}" alt="" loading="lazy" />` : html`<img class="no-photo" src="/img/icon.svg" alt="" />`}
      <span><b>${title}</b><small>${pick.category}</small> <small>${price(pick)}</small></span>
    </a></li>`)}</ul>
  </div></section>`}`;
}

const CRUMBS = { '/phu-kien': 'Phụ kiện', '/thi-cong': 'Thi công', '/hoi-dap': 'Hỏi đáp', '/bao-gia': 'Báo giá' };

// Mỗi trang con có một kiểu uốn ống riêng, theo đúng các loại phụ kiện.
const SHAPE_OF = { '/phu-kien': 'elbow', '/thi-cong': 'offset', '/hoi-dap': 'bend' };

function pageHead(page, route, id) {
  const shape = SHAPE_OF[route];
  return html`<div class="page-head">
    <div class="wrap">
      <nav class="crumbs" aria-label="Đường dẫn">
        <a href="/">Trang chủ</a>${icon('caret-right')}
        ${id && route === '/phu-kien/:id' && html`<a href="/phu-kien">Phụ kiện</a>${icon('caret-right')}`}
        <span aria-current="page">${id ? page.title : CRUMBS[route]}</span>
      </nav>
      ${shape && html`<div class="page-title">${heading(page.title, true)}${page.lead && html`<p class="lead">${page.lead}</p>`}</div>${conduitShape(shape)}`}
    </div>
  </div>`;
}

/** Nội dung và thông tin SEO của một trang con; undefined khi trang đang ẩn hoặc không có thật. */
function innerPage(view, route, id, origin) {
  const { site, groups, shop: catalog, products, steps: work, faq: questions, contact: quote } = view;
  if (route === '/loi' || route.startsWith('/loi/') || /^\/\d{3}$/.test(route)) return errorPage(route, catalog.visible && products.length);
  if (route === '/chinh-sach/:id') {
    const policy = site.policies.find(p => p.id === id);
    if (!policy) return;
    return { title: policy.title, description: clip(policy.body),
      body: html`<article class="wrap policy">${heading(policy.title, true)}${policy.body.split(/\n\s*\n/).map(p => html`<p>${p}</p>`)}</article>` };
  }
  if (route === '/bao-gia') return { title: quote.title, description: clip(quote.text || quote.title) };
  if (route === '/thi-cong' && work.visible && (work.items.length || work.videos.length)) {
    return {
      title: work.title || CRUMBS[route], image: work.items.find((i) => i.image)?.image, body: steps(view, true),
      description: clip(work.items.map((i) => i.text || i.title).join(' ')),
    };
  }
  if (route === '/hoi-dap' && questions.visible && questions.items.length) {
    return {
      title: questions.title || CRUMBS[route], body: faq(view, true), data: [faqData(questions.items)],
      description: clip(questions.items.map((i) => i.q).join(' ')),
    };
  }
  if (!catalog.visible || !products.length) return;
  if (route === '/phu-kien') {
    const { sizes } = categoriesOf(groups);
    return {
      title: catalog.title, lead: catalog.text, body: shop(view, true), data: [listData(origin, groups)],
      seoTitle: [catalog.title, sizes.slice(0, 4).join(', ')].filter(Boolean).join(' '),
      description: clip(`${groups.map((g) => g.name).slice(0, 5).join(', ')}. ${catalog.text}`),
    };
  }
  if (route === '/phu-kien/:id') {
    for (const group of groups) {
      const product = group.variants.find((p) => p.id === id);
      if (!product) continue;
      const cost = product.price > 0 && `Giá tham khảo ${money(product.price)}/${product.unit}.`;
      return {
        title: product.name, image: product.image, body: productDetail(view, group, product),
        seoTitle: [product.name, product.code].filter(Boolean).join(' '),
        description: clip([`${product.name}${product.code && ` (${product.code})`}.`, product.description, cost, site.tagline].filter(Boolean).join(' ')),
        data: [productData(origin, site, product, `/phu-kien/${id}`)],
      };
    }
  }
}

function viewOf(content) {
  const groups = groupProducts(content.products.filter((p) => p.visible));
  return {
    ...content,
    site: { ...content.site, policies: content.policies.filter(p => p.visible) },
    steps: { ...content.steps, items: content.steps.items.filter(i => i.visible), videos: content.steps.videos.filter(i => i.visible) },
    lines: content.lines.filter((l) => l.visible),
    groups,
    products: groups.flatMap((g) => g.variants),
  };
}

export function renderSitemap(content, origin) {
  const view = viewOf(content);
  const pages = ['/phu-kien', '/thi-cong', '/hoi-dap', '/bao-gia'].filter((route) => innerPage(view, route, null, origin));
  const products = view.shop.visible ? view.products : [];
  return sitemap(origin, [
    ...['/', ...pages].map((path) => ({ path })),
    ...view.site.policies.map(p => ({ path: `/chinh-sach/${p.id}` })),
    ...products.map((p) => ({ path: `/phu-kien/${p.id}`, images: p.image ? [p.image] : [] })),
  ]);
}

export function renderPage(content, route = '/', id, origin = '') {
  const view = viewOf(content);
  const { site } = view;
  const home = route === '/';
  const page = home ? null : innerPage(view, route, id, origin);
  if (!home && !page) return null;
  const path = id ? route.replace(':id', id) : route;
  const head = seoHead({
    origin, site, path,
    title: home ? site.seoTitle : `${page.seoTitle || page.title} | ${site.name}`,
    description: home ? site.seoDescription || clip(`${site.name}. ${site.tagline}. ${content.hero.text}`) : page.description,
    crumbs: !home && [['Trang chủ', '/'], ...(id && route === '/phu-kien/:id' ? [[CRUMBS['/phu-kien'], '/phu-kien']] : []), [id ? page.title : CRUMBS[route], path]],
    image: page?.image, data: page?.data, hidden: page?.hidden,
  });
  const clientData = {
    lines: view.lines.map(({ id, name, code, unitName, unitLength, fitting, pipeColor, stripeColor, background, sizes }) => ({
      id, name, code, unitName, unitLength, fitting, pipeColor, stripeColor, background, sizes,
    })),
    products: view.groups.flatMap(group => group.variants.map(({ id, name, unit, price }) =>
      ({ id, name, unit, price, groupKey: group.key, groupName: group.name }))),
    brand: site.name,
    translations: content.translations,
  };

  return html`<!doctype html>
<html lang="vi">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  ${head}
  <meta name="theme-color" content="#ffffff" />
  <link rel="icon" href="${site.favicon || '/img/icon.svg?v=apec'}" sizes="any" />
  <link rel="preload" href="/fonts/archivo-latin-wdth-normal.woff2" as="font" type="font/woff2" crossorigin />
  <link rel="preload" href="/fonts/archivo-vietnamese-wdth-normal.woff2" as="font" type="font/woff2" crossorigin />
  <link rel="stylesheet" href="/css/fonts.css" />
  <link rel="stylesheet" href="/css/site.css" />
  <link rel="stylesheet" href="/css/motion.css" />
  <link rel="stylesheet" href="/css/preferences.css" />
  <link rel="stylesheet" href="/css/apec.css" />
  <script src="/js/intro.js"></script>
</head>
<body${!home && html` id="dau-trang" class="inner-page"`}>
  <a class="skip" href="#noi-dung">Đến nội dung chính</a>
  ${header(view, route)}
  ${home && view.lines.length > 0 && html`<canvas class="pipes" id="pipes" aria-hidden="true"></canvas>`}
  <main id="noi-dung">
    ${home ? html`
      ${hero(view)}
      ${view.lines.map(lineSection)}
      ${shop(view)}
      ${steps(view)}
      ${faq(view)}
    ` : html`
      ${!page.hidden && pageHead(page, route, id)}
      ${page.body}
    `}
    ${home || route === '/bao-gia' ? contact(view, !home) : !page.hidden && quoteStrip(site)}
  </main>
  ${!home && route !== '/bao-gia' && footer(site)}
  ${contactMenu(site)}
  <dialog class="photo-dialog" aria-labelledby="photo-caption">
    <form method="dialog"><button aria-label="Đóng ảnh">×</button></form>
    <img alt="" /><p id="photo-caption"></p>
  </dialog>
  <nav class="dock" aria-label="Liên hệ nhanh">
    <a href="${telHref(site.phone)}">Gọi</a>
    ${site.zalo && html`<a href="https://zalo.me/${site.zalo}" rel="noopener">${ICONS.zalo}Zalo</a>`}
    <a href="/bao-gia">Báo giá<span class="count" data-count hidden></span></a>
  </nav>
  ${jsonBlock('site-data', clientData)}
  <script type="module" src="/js/main.js"></script>
</body>
</html>`.toString();
}
