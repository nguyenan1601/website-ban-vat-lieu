// Một tệp gồm độ dài mục lục, mục lục JSON và các Blob gốc. Đọc từng tệp để không nạp toàn bộ video vào RAM.
function uploads(content) {
  const { site, products, hero, steps } = content;
  const paths = [site.logo, site.favicon];
  for (const item of [...products, ...hero.samples, ...steps.items, ...steps.videos])
    paths.push(item.image, item.thumb, item.src);
  return [...new Set(paths.filter((path) => path?.startsWith('/uploads/')))];
}

async function checkFile(blob, path) {
  const hash = await crypto.subtle.digest('SHA-256', await blob.arrayBuffer());
  const name = [...new Uint8Array(hash)]
    .map((n) => n.toString(16).padStart(2, '0'))
    .join('')
    .slice(0, 24);
  if (path.split('/').pop().split('.')[0] !== name) throw new Error('Tệp bị lỗi ' + path);
}

export async function downloadBackup(api, status) {
  const content = await api('/content');
  const quotes = [];
  while (true) {
    const batch = await api('/backup/quotes?after=' + (quotes.at(-1)?.id || ''));
    quotes.push(...batch);
    if (batch.length < 30) break;
  }
  const paths = uploads(content);
  const blobs = [];
  for (const path of paths) {
    status.textContent = `Đang sao lưu tệp ${blobs.length + 1}/${paths.length}…`;
    const response = await fetch(path);
    if (!response.ok) throw new Error('Không tải được ' + path);
    const blob = await response.blob();
    await checkFile(blob, path);
    blobs.push(blob);
  }
  const header = new Blob([JSON.stringify({ version: 'apec-1', content, quotes, paths, sizes: blobs.map((b) => b.size) })]);
  const url = URL.createObjectURL(new Blob([String(header.size).padStart(10, '0'), header, ...blobs]));
  const a = document.createElement('a');
  a.download = 'apec-' + new Date().toISOString().slice(0, 10) + '.apec';
  a.href = url;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
  status.textContent = `Đã tạo bản sao với ${quotes.length} báo giá và ${paths.length} tệp tải lên.`;
}

export async function restoreBackup(api, file, status) {
  const length = Number(await file.slice(0, 10).text());
  if (!Number.isSafeInteger(length) || length < 1 || length > file.size - 10) throw new Error('Sai định dạng .apec.');
  let offset = length + 10;
  const { version, content, quotes, sizes, paths } = JSON.parse(await file.slice(10, offset).text());
  if (
    version !== 'apec-1' ||
    !Array.isArray(quotes) ||
    !Array.isArray(sizes) ||
    !content?.steps?.videos ||
    !Array.isArray(content.products) ||
    !Array.isArray(content.lines)
  )
    throw new Error('Bản sao không hợp lệ.');
  const clean = await api('/validate', { method: 'POST', body: content });
  const expected = new Set(uploads(clean));
  if (
    !Array.isArray(paths) ||
    paths.some((p) => !expected.delete(p)) ||
    expected.size ||
    sizes.length !== paths.length ||
    sizes.some((n) => !Number.isSafeInteger(n) || n <= 0 || n > 40000000) ||
    sizes.reduce((a, b) => a + b, offset) !== file.size
  )
    throw new Error('Bản sao thiếu tệp.');
  if (
    !confirm(
      `Khôi phục ${clean.products.length} phụ kiện, ${paths.length} tệp và nội dung website? Nội dung hiện tại sẽ bị thay thế. Chỉ thêm các báo giá còn thiếu trong ${quotes.length} phiếu. Hãy sao lưu trước khi tiếp tục.`,
    )
  )
    return false;
  for (const [i, path] of paths.entries()) {
    status.textContent = `Đang khôi phục tệp ${i + 1}/${paths.length}…`;
    const raw = file.slice(offset, offset + sizes[i]);
    offset += sizes[i];
    await checkFile(raw, path);
    const result = await api(path.endsWith('.mp4') ? '/video' : '/upload', { method: 'POST', raw });
    if (result.url !== path) throw new Error('Tệp không khớp ' + path);
  }
  let added = 0;
  for (let i = 0; i < quotes.length; i += 10) {
    const result = await api('/backup/quotes', { method: 'POST', body: { quotes: quotes.slice(i, i + 10) } });
    added += result.added;
  }
  await api('/content', { method: 'PUT', body: clean });
  return `Đã khôi phục nội dung và thêm ${added} báo giá. Các phiếu hiện có được giữ nguyên.`;
}
