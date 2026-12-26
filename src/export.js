import { slugify } from './schema.js';
import { colLetter, createWorkbook, STYLE } from './xlsx.js';

export const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

const STATUS_LABELS = { new: 'Mới', contacted: 'Đã gọi', done: 'Xong' };
const STATUS_STYLES = { new: STYLE.badgeRed, contacted: STYLE.badgeBlue, done: STYLE.badgeGreen };
const FITTING_LABELS = { socket: 'Dán keo', weld: 'Hàn nhiệt', compression: 'Siết ren' };

const VN_DATETIME = new Intl.DateTimeFormat('vi-VN', {
  timeZone: 'Asia/Ho_Chi_Minh',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
});

const VN_DATE_PARTS = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Ho_Chi_Minh',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

function formatDateTime(value) {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return VN_DATETIME.format(date).replace(',', '');
}

export function dateStamp(date = new Date()) {
  return VN_DATE_PARTS.format(date);
}

export function exportFilename(prefix, label = '', now = new Date()) {
  const slug = slugify(label).slice(0, 40);
  return `${prefix}${slug ? `-${slug}` : ''}-${dateStamp(now)}.xlsx`;
}

const formatMoneyText = (n) => `${Math.round(n).toLocaleString('vi-VN')} đ`;
const cell = (value, style) => ({ value, style });
const padCells = (count, style = STYLE.plain) => Array.from({ length: count }, () => cell('', style));

function mergedBannerRows(title, subtitle, colCount) {
  const end = colLetter(colCount - 1);
  return {
    merges: [`A1:${end}1`, `A2:${end}2`],
    rows: [
      { height: 30, cells: [cell(title, STYLE.title), ...padCells(colCount - 1)] },
      { height: 20, cells: [cell(subtitle, STYLE.subtitle), ...padCells(colCount - 1)] },
      { height: 10, cells: [] },
    ],
  };
}

function headerRow(defs) {
  const styleFor = (align) =>
    align === 'right' ? STYLE.headerRight : align === 'center' ? STYLE.headerCenter : STYLE.headerLeft;
  return {
    height: 28,
    cells: defs.map(([label, , align = 'left']) => cell(label, styleFor(align))),
  };
}

function priceCell(amount) {
  return amount > 0 ? cell(Math.round(amount), STYLE.int) : cell('Liên hệ', STYLE.mutedRight);
}

function visibilityCell(visible) {
  return visible !== false ? cell('Đang hiện', STYLE.badgeGreen) : cell('Đang ẩn', STYLE.badgeRed);
}

function quoteHasPricedTotal(quote) {
  return Array.isArray(quote.items) && quote.items.length > 0 && quote.items.every((i) => i.total > 0);
}

export function buildQuotesWorkbook(quotes, site = {}, { now = new Date(), statusFilter = '' } = {}) {
  const storeName = site.name || 'Cửa hàng';
  const pricedTotal = quotes.reduce((sum, q) => sum + (quoteHasPricedTotal(q) ? q.total : 0), 0);
  const totalItems = quotes.reduce((sum, q) => sum + (q.items?.length ?? 0), 0);
  const filterNote = statusFilter && STATUS_LABELS[statusFilter] ? ` · Lọc trạng thái: ${STATUS_LABELS[statusFilter]}` : '';

  const summaryCols = [
    ['STT', 6, 'center'],
    ['Thời gian', 18, 'center'],
    ['Trạng thái', 13, 'center'],
    ['Khách hàng', 22, 'left'],
    ['Số điện thoại', 16, 'left'],
    ['Địa chỉ', 28, 'left'],
    ['Ghi chú', 28, 'left'],
    ['Số mặt hàng', 13, 'right'],
    ['Chi tiết mặt hàng', 40, 'left'],
    ['Tổng tạm tính (đ)', 19, 'right'],
  ];
  const summaryBanner = mergedBannerRows(
    `${storeName} — DANH SÁCH YÊU CẦU BÁO GIÁ`,
    `Ngày xuất: ${formatDateTime(now)} · Tổng số: ${quotes.length} yêu cầu${filterNote} · Tổng tạm tính (đủ giá): ${formatMoneyText(pricedTotal)}`,
    summaryCols.length,
  );
  const summaryRows = [...summaryBanner.rows, headerRow(summaryCols)];
  const summaryMerges = [...summaryBanner.merges];

  quotes.forEach((q, idx) => {
    const itemsText = (q.items ?? []).map((i) => `${i.label} — ${i.quantity}`).join('\n');
    const total = quoteHasPricedTotal(q)
      ? cell(Math.round(q.total), STYLE.int)
      : cell(q.items?.length ? 'Liên hệ' : '', STYLE.mutedRight);
    summaryRows.push({
      cells: [
        cell(idx + 1, STYLE.center),
        cell(formatDateTime(q.createdAt), STYLE.center),
        cell(STATUS_LABELS[q.status] ?? q.status, STATUS_STYLES[q.status] ?? STYLE.center),
        cell(q.name, STYLE.text),
        cell(q.phone, STYLE.text),
        cell(q.address || '', STYLE.text),
        cell(q.note || '', STYLE.text),
        cell(q.items?.length ?? 0, STYLE.int),
        cell(itemsText, STYLE.text),
        total,
      ],
    });
  });

  if (quotes.length > 0) {
    const totalRowNum = summaryRows.length + 1;
    summaryMerges.push(`A${totalRowNum}:G${totalRowNum}`);
    summaryRows.push({
      height: 26,
      cells: [
        cell('Tổng cộng', STYLE.totalLabel),
        ...padCells(6, STYLE.totalLabel),
        cell(totalItems, STYLE.totalInt),
        cell(`${quotes.length} yêu cầu`, STYLE.totalText),
        cell(Math.round(pricedTotal), STYLE.totalInt),
      ],
    });
  }

  const detailCols = [
    ['STT', 6, 'center'],
    ['Phiếu #', 10, 'center'],
    ['Thời gian', 18, 'center'],
    ['Trạng thái', 13, 'center'],
    ['Khách hàng', 22, 'left'],
    ['Số điện thoại', 16, 'left'],
    ['Mặt hàng', 36, 'left'],
    ['Số lượng', 18, 'left'],
    ['Tạm tính (đ)', 18, 'right'],
  ];
  const detailItems = [];
  quotes.forEach((q, qIdx) => {
    for (const item of q.items ?? []) detailItems.push({ q, qNum: qIdx + 1, item });
  });
  const detailTotal = detailItems.reduce((sum, { item }) => sum + (item.total > 0 ? item.total : 0), 0);
  const detailBanner = mergedBannerRows(
    `${storeName} — CHI TIẾT MẶT HÀNG BÁO GIÁ`,
    `Ngày xuất: ${formatDateTime(now)} · Tổng số: ${detailItems.length} dòng hàng${filterNote}`,
    detailCols.length,
  );
  const detailRows = [...detailBanner.rows, headerRow(detailCols)];
  const detailMerges = [...detailBanner.merges];

  detailItems.forEach(({ q, qNum, item }, idx) => {
    detailRows.push({
      cells: [
        cell(idx + 1, STYLE.center),
        cell(`#${qNum}`, STYLE.center),
        cell(formatDateTime(q.createdAt), STYLE.center),
        cell(STATUS_LABELS[q.status] ?? q.status, STATUS_STYLES[q.status] ?? STYLE.center),
        cell(q.name, STYLE.text),
        cell(q.phone, STYLE.text),
        cell(item.label, STYLE.text),
        cell(item.quantity, STYLE.text),
        priceCell(item.total),
      ],
    });
  });

  if (detailItems.length > 0) {
    const totalRowNum = detailRows.length + 1;
    detailMerges.push(`A${totalRowNum}:H${totalRowNum}`);
    detailRows.push({
      height: 26,
      cells: [
        cell('Tổng tạm tính (các mục đã có giá)', STYLE.totalLabel),
        ...padCells(7, STYLE.totalLabel),
        cell(Math.round(detailTotal), STYLE.totalInt),
      ],
    });
  }

  return createWorkbook([
    {
      name: 'Tổng hợp báo giá',
      columns: summaryCols.map(([, width]) => ({ width })),
      freezeRow: 4,
      merges: summaryMerges,
      rows: summaryRows,
    },
    {
      name: 'Chi tiết mặt hàng',
      columns: detailCols.map(([, width]) => ({ width })),
      freezeRow: 4,
      merges: detailMerges,
      rows: detailRows,
    },
  ]);
}

export function buildQuoteWorkbook(quote, site = {}, { now = new Date() } = {}) {
  const storeName = site.name || 'Cửa hàng';
  const contactLine = [site.phone && `ĐT: ${site.phone}`, site.email, site.address].filter(Boolean).join(' · ');
  const cols = [
    ['STT', 8, 'center'],
    ['Mặt hàng', 44, 'left'],
    ['Số lượng', 22, 'left'],
    ['Tạm tính (đ)', 20, 'right'],
  ];

  const rows = [];
  const merges = [];
  const pushMerged = (text, style, height = 22) => {
    const r = rows.length + 1;
    merges.push(`A${r}:D${r}`);
    rows.push({ height, cells: [cell(text, style), ...padCells(3, style)] });
  };

  pushMerged(storeName, STYLE.title, 30);
  if (contactLine) pushMerged(contactLine, STYLE.subtitle, 20);
  rows.push({ height: 10, cells: [] });
  pushMerged('PHIẾU YÊU CẦU BÁO GIÁ', STYLE.title, 28);

  const infoRow1 = rows.length + 1;
  merges.push(`A${infoRow1}:B${infoRow1}`, `C${infoRow1}:D${infoRow1}`);
  rows.push({
    height: 24,
    cells: [
      cell(`Khách hàng: ${quote.name}`, STYLE.metaValue),
      cell('', STYLE.metaValue),
      cell(`Trạng thái: ${STATUS_LABELS[quote.status] ?? quote.status}`, STYLE.metaValue),
      cell('', STYLE.metaValue),
    ],
  });

  const infoRow2 = rows.length + 1;
  merges.push(`A${infoRow2}:B${infoRow2}`, `C${infoRow2}:D${infoRow2}`);
  rows.push({
    height: 24,
    cells: [
      cell(`Số điện thoại: ${quote.phone}`, STYLE.metaValue),
      cell('', STYLE.metaValue),
      cell(`Thời gian gửi: ${formatDateTime(quote.createdAt)}`, STYLE.metaValue),
      cell('', STYLE.metaValue),
    ],
  });

  if (quote.address) {
    pushMerged(`Địa chỉ: ${quote.address}`, STYLE.metaValue, 24);
  }
  if (quote.note) {
    const lines = Math.max(1, quote.note.split('\n').length, Math.ceil(quote.note.length / 82));
    pushMerged(`Ghi chú: ${quote.note}`, STYLE.metaValue, Math.min(180, lines * 18 + 10));
  }

  rows.push({ height: 12, cells: [] });
  const headerRowNum = rows.length + 1;
  rows.push(headerRow(cols));

  const items = quote.items ?? [];
  if (items.length === 0) {
    pushMerged('Khách chưa chọn mặt hàng cụ thể.', STYLE.center, 26);
  } else {
    items.forEach((item, idx) => {
      rows.push({
        cells: [
          cell(idx + 1, STYLE.center),
          cell(item.label, STYLE.text),
          cell(item.quantity, STYLE.text),
          priceCell(item.total),
        ],
      });
    });
    const totalRowNum = rows.length + 1;
    merges.push(`A${totalRowNum}:C${totalRowNum}`);
    rows.push({
      height: 26,
      cells: [
        cell('Tổng tạm tính', STYLE.totalLabel),
        cell('', STYLE.totalLabel),
        cell('', STYLE.totalLabel),
        quoteHasPricedTotal(quote) ? cell(Math.round(quote.total), STYLE.totalInt) : cell('Liên hệ', STYLE.totalText),
      ],
    });
  }

  rows.push({ height: 10, cells: [] });
  pushMerged(`Ngày xuất: ${formatDateTime(now)}`, STYLE.subtitle, 20);

  return createWorkbook([
    {
      name: 'Phiếu báo giá',
      columns: cols.map(([, width]) => ({ width })),
      freezeRow: headerRowNum,
      merges,
      rows,
    },
  ]);
}

export function buildProductsWorkbook(products, site = {}, { now = new Date() } = {}) {
  const storeName = site.name || 'Cửa hàng';
  const visibleCount = products.filter((p) => p.visible !== false).length;
  const cols = [
    ['STT', 6, 'center'],
    ['Mã sản phẩm', 18, 'left'],
    ['Tên sản phẩm', 28, 'left'],
    ['Nhóm hàng', 14, 'center'],
    ['Đơn vị', 11, 'center'],
    ['Đơn giá (đ)', 16, 'right'],
    ['Mô tả', 46, 'left'],
    ['Trạng thái', 14, 'center'],
  ];

  const banner = mergedBannerRows(
    `${storeName} — DANH SÁCH PHỤ KIỆN`,
    `Ngày xuất: ${formatDateTime(now)} · Tổng số: ${products.length} sản phẩm (${visibleCount} đang hiện, ${products.length - visibleCount} đang ẩn)`,
    cols.length,
  );
  const rows = [...banner.rows, headerRow(cols)];

  products.forEach((p, idx) => {
    rows.push({
      cells: [
        cell(idx + 1, STYLE.center),
        cell(p.id, STYLE.text),
        cell(p.name, STYLE.text),
        cell(p.category, STYLE.center),
        cell(p.unit, STYLE.center),
        priceCell(p.price),
        cell(p.description || '', STYLE.text),
        visibilityCell(p.visible),
      ],
    });
  });

  return createWorkbook([
    {
      name: 'Danh sách phụ kiện',
      columns: cols.map(([, width]) => ({ width })),
      freezeRow: 4,
      merges: banner.merges,
      rows,
    },
  ]);
}

export function buildLinesWorkbook(lines, site = {}, { now = new Date() } = {}) {
  const storeName = site.name || 'Cửa hàng';
  const totalSizes = lines.reduce((sum, l) => sum + (l.sizes?.length ?? 0), 0);

  const lineCols = [
    ['STT', 6, 'center'],
    ['Mã dòng', 16, 'left'],
    ['Tên hiển thị', 22, 'left'],
    ['Mã in thân ống', 16, 'left'],
    ['Số cỡ', 10, 'right'],
    ['Đơn vị bán', 12, 'center'],
    ['Chiều dài (m)', 14, 'right'],
    ['Kiểu mối nối', 14, 'center'],
    ['Tiêu chuẩn', 18, 'left'],
    ['Nhiệt độ', 16, 'left'],
    ['Dùng cho', 26, 'left'],
    ['Cách nối', 20, 'left'],
    ['Trạng thái', 14, 'center'],
  ];
  const lineBanner = mergedBannerRows(
    `${storeName} — DANH SÁCH DÒNG ỐNG`,
    `Ngày xuất: ${formatDateTime(now)} · Tổng số: ${lines.length} dòng ống · ${totalSizes} cỡ ống`,
    lineCols.length,
  );
  const lineRows = [...lineBanner.rows, headerRow(lineCols)];

  lines.forEach((line, idx) => {
    lineRows.push({
      cells: [
        cell(idx + 1, STYLE.center),
        cell(line.id, STYLE.text),
        cell(line.name, STYLE.text),
        cell(line.code || '', STYLE.text),
        cell(line.sizes?.length ?? 0, STYLE.int),
        cell(line.unitName || 'cây', STYLE.center),
        cell(line.unitLength, STYLE.decimal),
        cell(FITTING_LABELS[line.fitting] ?? line.fitting ?? '', STYLE.center),
        cell(line.standard || '', STYLE.text),
        cell(line.temp || '', STYLE.text),
        cell(line.use || '', STYLE.text),
        cell(line.joint || '', STYLE.text),
        visibilityCell(line.visible),
      ],
    });
  });

  const sizeCols = [
    ['STT', 6, 'center'],
    ['Dòng ống', 22, 'left'],
    ['Mã in thân ống', 16, 'left'],
    ['Đường kính Ø (mm)', 18, 'right'],
    ['Độ dày (mm)', 14, 'right'],
    ['Áp suất PN', 13, 'right'],
    ['Đơn vị bán', 12, 'center'],
    ['Chiều dài (m)', 14, 'right'],
    ['Giá mỗi mét (đ)', 17, 'right'],
    ['Giá mỗi đơn vị (đ)', 19, 'right'],
    ['Trạng thái dòng', 15, 'center'],
  ];
  const sizeBanner = mergedBannerRows(
    `${storeName} — BẢNG CỠ ỐNG VÀ GIÁ`,
    `Ngày xuất: ${formatDateTime(now)} · Tổng số: ${totalSizes} cỡ ống`,
    sizeCols.length,
  );
  const sizeRows = [...sizeBanner.rows, headerRow(sizeCols)];

  let sizeIdx = 0;
  for (const line of lines) {
    for (const size of line.sizes ?? []) {
      sizeIdx += 1;
      const unitPrice = size.price > 0 ? Math.round(size.price * line.unitLength) : 0;
      sizeRows.push({
        cells: [
          cell(sizeIdx, STYLE.center),
          cell(line.name, STYLE.text),
          cell(line.code || '', STYLE.text),
          cell(size.d, STYLE.decimal),
          cell(size.wall, STYLE.decimal),
          size.pn > 0 ? cell(size.pn, STYLE.decimal) : cell('', STYLE.center),
          cell(line.unitName || 'cây', STYLE.center),
          cell(line.unitLength, STYLE.decimal),
          priceCell(size.price),
          priceCell(unitPrice),
          visibilityCell(line.visible),
        ],
      });
    }
  }

  return createWorkbook([
    {
      name: 'Tổng quan dòng ống',
      columns: lineCols.map(([, width]) => ({ width })),
      freezeRow: 4,
      merges: lineBanner.merges,
      rows: lineRows,
    },
    {
      name: 'Bảng cỡ ống và giá',
      columns: sizeCols.map(([, width]) => ({ width })),
      freezeRow: 4,
      merges: sizeBanner.merges,
      rows: sizeRows,
    },
  ]);
}
