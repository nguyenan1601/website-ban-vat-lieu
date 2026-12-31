import template from './apec-template.json' with { type: 'json' };
import { unzipSync, strFromU8 } from 'fflate';
import { buildZip, escapeXml } from './xlsx.js';
import { ValidationError } from './schema.js';

// File Excel gốc và bản in sheet BG đã để trống các ô nhập liệu.
function orderFiles(count = 9) {
  const files = unzipSync(Uint8Array.from(atob(template.workbook), c => c.charCodeAt(0)));
  // Mẫu có một dòng trống ở cuối trang tính. Chỉ in đến hết phần ký tên.
  const area = `<definedNames><definedName name="_xlnm.Print_Area" localSheetId="1">BG!$A$1:$I$${count + 22}</definedName></definedNames>`;
  const workbook = 'xl/workbook.xml';
  files[workbook] = new TextEncoder().encode(strFromU8(files[workbook]).replace('</sheets>', '</sheets>' + area));
  const sheet = 'xl/worksheets/sheet2.xml';
  files[sheet] = new TextEncoder().encode(strFromU8(files[sheet])
    .replace('fitToPage="false"', 'fitToPage="true"')
    .replace('paperSize="1" scale="100"', 'paperSize="9"')
    .replace('horizontalCentered="false"', 'horizontalCentered="true"')
    .replace(/<c r="I5" s="(\d+)"[^>]*>.*?<\/c>/, '<c r="I5" s="$1"/>'));
  const strings = 'xl/sharedStrings.xml';
  files[strings] = new TextEncoder().encode(strFromU8(files[strings])
    .replace('BẢNG BÁO GIÁ', 'ĐƠN ĐẶT HÀNG')
    .replace('Khánh hàng :', 'Khách hàng :')
    .replace(/>Lý do\s*<\/t>/, '>Lý do :</t>')
    .replace('Đơn giá chưa bao gồm thuế VAT', 'Đơn giá đã bao gồm thuế VAT'));
  return files;
}
export const apecWorkbook = () => buildZip(Object.entries(orderFiles()).map(([name, data]) => ({ name, data })));
export const apecPreview = () => Uint8Array.from(atob(template.preview), c => c.charCodeAt(0));

// Mẫu BG có 9 dòng hàng (12–20). Nhân dòng 12, dịch phần cuối và các vùng gộp tương ứng.
function resizeSheet(xml, count) {
  const shift = count - 9;
  const line = xml.match(/<row r="12".*?<\/row>/s)[0];
  const lines = Array.from({ length: count }, (_, i) => {
    const n = i + 12;
    return line.replace(/r="([A-I]?)12"/g, `r="$1${n}"`).replace('E12*F12', `E${n}*F${n}`);
  });
  const merges = Array.from({ length: count }, (_, i) =>
    `<mergeCell ref="B${i + 12}:C${i + 12}"/><mergeCell ref="H${i + 12}:I${i + 12}"/>`);
  return xml
    .replace(/<row r="12".*?(?=<row r="21")/s, '')
    .replace(/<mergeCell ref="B12:C12".*?(?=<mergeCell ref="B21:C21")/s, '')
    .replace(/(r="|ref="|:)([A-I]?)(2[1-9]|3[01])(?=[":])/g, (_, prefix, col, n) => prefix + col + (Number(n) + shift))
    .replace(`<row r="${12 + count}"`, lines.join('') + `<row r="${12 + count}"`)
    .replace('</mergeCells>', merges.join('') + '</mergeCells>')
    .replace('<mergeCells count="35">', `<mergeCells count="${35 + 2 * shift}">`)
    .replace('SUM(G12:G20)', `SUM(G12:G${11 + count})`);
}

export function buildApecQuote({ customer, date, reference, rows }) {
  if (typeof customer !== 'string' || !customer.trim() || customer.length > 150 ||
      typeof reference !== 'string' || reference.length > 32 ||
      typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
      !Number.isFinite(Date.parse(date)) || new Date(date).toISOString().slice(0, 10) !== date) {
    throw new ValidationError('Kiểm tra tên khách hàng, ngày và số báo giá.');
  }
  if (!Array.isArray(rows) || !rows.length || rows.length > 600) throw new ValidationError('Số dòng báo giá không hợp lệ.');
  const cells = new Map([
    ['C6', customer.trim()], ['G3', date.split('-').reverse().join('/')],
  ]);
  if (reference.trim()) cells.set('I4', reference.trim());
  let total = 0;
  rows.forEach((row, index) => {
    const { quantity, price, name, unit } = row ?? {};
    if (typeof name !== 'string' || !name.trim() || name.length > 160 ||
        typeof unit !== 'string' || !unit.trim() || unit.length > 20) {
      throw new ValidationError(`Kiểm tra tên và đơn vị dòng ${index + 1}.`);
    }
    if (!Number.isInteger(quantity) || quantity < 0 || quantity > 1e6 ||
        !Number.isInteger(price) || price < 0 || price > 1e10 || (quantity && !price)) {
      throw new ValidationError(`Kiểm tra số lượng và đơn giá dòng ${index + 1}.`);
    }
    const n = 12 + index;
    cells.set('A' + n, index + 1);
    cells.set('B' + n, name);
    cells.set('D' + n, unit);
    if (row.note) {
      if (typeof row.note !== 'string' || row.note.length > 80) throw new ValidationError('Ghi chú không hợp lệ.');
      cells.set('H' + n, row.note);
    }
    if (quantity) cells.set('E' + n, quantity);
    cells.set('F' + n, price || null);
    cells.set('G' + n, quantity * price);
    total += quantity * price;
  });
  if (!Number.isSafeInteger(total)) throw new ValidationError('Tổng tiền vượt giới hạn tính toán.');
  cells.set('G' + (12 + rows.length), total);

  // Giữ kiểu ô và công thức gốc, cập nhật cả giá trị lưu sẵn cho trình xem Excel.
  const sheet = 'xl/worksheets/sheet2.xml';
  const files = orderFiles(rows.length);
  // Trong mẫu BG, chỉ các ô C6:I8 dùng viền mảnh dạng chấm.
  const styles = 'xl/styles.xml';
  files[styles] = new TextEncoder().encode(strFromU8(files[styles]).replaceAll(' style="hair"', ''));
  const xml = resizeSheet(strFromU8(files[sheet]), rows.length).replace(/<c r="(\w+)" s="(\d+)"(?: t="\w+")?(?:\/>|>(.*?)<\/c>)/gs,
    (original, ref, style) => {
      if (!cells.has(ref)) return original;
      const value = cells.get(ref);
      const tag = `<c r="${ref}" s="${style}"`;
      if (value === null) return `${tag}/>`;
      if (typeof value === 'string') return `${tag} t="inlineStr"><is><t>${escapeXml(value)}</t></is></c>`;
      if (ref.startsWith('G')) return original.replace('<v>0</v>', `<v>${value}</v>`);
      return `${tag} t="n"><v>${value}</v></c>`;
    });
  return buildZip(Object.entries(files).map(([name, data]) => ({ name, data: name === sheet ? xml : data })));
}
