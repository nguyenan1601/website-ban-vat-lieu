import { escapeHtml, html, jsonBlock } from './html.js';

const SHARE_IMAGE = '/img/apec/chia-se.jpg';
const TIKTOK = 'https://www.tiktok.com/@Phukienongdienpvc';

// Google cắt mô tả ở khoảng 160 ký tự; tự cắt ở ranh giới từ để câu không đứt giữa chừng.
export function clip(text, max = 160) {
  const flat = text.replace(/\s+/g, ' ').trim();
  return flat.length <= max ? flat : `${flat.slice(0, max - 1).replace(/\s+\S*$/, '').replace(/[\s,.;:]+$/, '')}…`;
}

const crumbList = (origin, crumbs) => ({
  '@type': 'BreadcrumbList',
  itemListElement: crumbs.map(([name, path], i) => ({ '@type': 'ListItem', position: i + 1, name, item: origin + path })),
});

const business = (origin, site) => ({
  '@type': 'LocalBusiness',
  '@id': `${origin}/#cua-hang`,
  name: site.name,
  description: site.seoDescription || site.tagline || undefined,
  url: `${origin}/`,
  logo: `${origin}/img/apec/logo.png`,
  image: origin + SHARE_IMAGE,
  telephone: site.phone,
  email: site.email || undefined,
  address: site.address ? { '@type': 'PostalAddress', streetAddress: site.address, addressCountry: 'VN' } : undefined,
  sameAs: [TIKTOK],
});

// Chỉ nêu những gì có thật trên trang: không tự thêm tồn kho, đánh giá hay khuyến mãi.
export const productData = (origin, site, product, path) => ({
  '@type': 'Product',
  name: product.name,
  sku: product.code || product.id,
  description: product.description || undefined,
  image: product.image ? origin + product.image : undefined,
  size: product.category,
  brand: { '@type': 'Brand', name: site.name },
  offers: product.price > 0
    ? { '@type': 'Offer', price: product.price, priceCurrency: 'VND', url: origin + path, seller: { '@id': `${origin}/#cua-hang` } }
    : undefined,
});

export const faqData = (items) => ({
  '@type': 'FAQPage',
  mainEntity: items.map((i) => ({ '@type': 'Question', name: i.q, acceptedAnswer: { '@type': 'Answer', text: i.a } })),
});

export const listData = (origin, groups) => ({
  '@type': 'ItemList',
  itemListElement: groups.map((g, i) => ({ '@type': 'ListItem', position: i + 1, name: g.name, url: `${origin}/phu-kien/${g.variants[0].id}` })),
});

/** Thẻ trong <head> dành cho máy tìm kiếm và mạng xã hội. Không có origin (bản xem trước) thì bỏ các địa chỉ tuyệt đối. */
export function seoHead({ origin, site, path, title, description, image, crumbs, data = [], hidden }) {
  const share = image || SHARE_IMAGE;
  const graph = origin && !hidden && [
    business(origin, site),
    path === '/' && { '@type': 'WebSite', name: site.name, url: `${origin}/`, inLanguage: 'vi', publisher: { '@id': `${origin}/#cua-hang` } },
    crumbs && crumbList(origin, crumbs),
    ...data,
  ].filter(Boolean);
  return html`<title>${title}</title>
  <meta name="description" content="${description}" />
  ${hidden && html`<meta name="robots" content="noindex" />`}
  ${origin && !hidden && html`<link rel="canonical" href="${origin + path}" />
  <meta property="og:url" content="${origin + path}" />
  <meta property="og:image" content="${origin + share}" />
  ${share === SHARE_IMAGE && html`<meta property="og:image:width" content="1200" />
  <meta property="og:image:height" content="630" />`}
  <meta property="og:image:alt" content="${title}" />`}
  <meta property="og:type" content="website" />
  <meta property="og:site_name" content="${site.name}" />
  <meta property="og:locale" content="vi_VN" />
  <meta property="og:title" content="${title}" />
  <meta property="og:description" content="${description}" />
  <meta name="twitter:card" content="summary_large_image" />
  ${graph && jsonBlock('du-lieu-cau-truc', { '@context': 'https://schema.org', '@graph': graph }, 'application/ld+json')}`;
}

export const sitemap = (origin, pages) => `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">
${pages.map(({ path, images = [] }) => `  <url><loc>${escapeHtml(origin + path)}</loc>${images.map((i) => `<image:image><image:loc>${escapeHtml(origin + i)}</image:loc></image:image>`).join('')}</url>`).join('\n')}
</urlset>
`;

export const robots = (origin) => `User-agent: *
Disallow: /api/

Sitemap: ${origin}/sitemap.xml
`;
