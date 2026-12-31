export const MIN_ORDER_QTY = 10;

// Quản trị gõ nhóm hàng tự do: "D25", "d25", "Ø 25" đều là cỡ ống D25.
export function sizeOf(category) {
  const match = /^[dø]\s*(\d+)$/i.exec(category.trim());
  return match && `D${Number(match[1])}`;
}

// Tên không kèm cỡ: "Cút 90° D25" -> "Cút 90°".
export function baseName({ name, category }) {
  const size = sizeOf(category);
  const trimmed = name.trim().replace(/\s+/g, ' ');
  if (!size) return trimmed;
  return trimmed.replace(new RegExp(`\\s*[dø]\\s*0*${size.slice(1)}$`, 'i'), '') || trimmed;
}

export const fullName = (product) => [baseName(product), sizeOf(product.category)].filter(Boolean).join(' ');
export const productGroupKey = product => sizeOf(product.category)
  ? `ten:${baseName(product).toLowerCase()}` : `ma:${product.id}`;

/**
 * Gom các cỡ của cùng một phụ kiện vào một nhóm theo tên.
 * Cỡ nào thiếu ảnh hoặc mô tả thì mượn của cỡ khác trong nhóm.
 */
export function groupProducts(products) {
  const groups = new Map();
  const categories = new Map();
  for (const product of products) {
    const size = sizeOf(product.category);
    const label = size ?? product.category.trim();
    // "Hộp nối" và "hộp nối" là một nhóm lọc, giữ cách viết gặp trước.
    if (!categories.has(label.toLowerCase())) categories.set(label.toLowerCase(), label);
    const category = categories.get(label.toLowerCase());
    const name = baseName(product);
    const [code, description] = size && product.description.includes(' · ')
      ? [product.description.split(' · ')[0], product.description.slice(product.description.indexOf(' · ') + 3)]
      : ['', product.description];
    const key = productGroupKey(product);
    if (!groups.has(key)) groups.set(key, { key, name, variants: [] });
    const group = groups.get(key);
    group.variants.push({ ...product, name: size ? `${group.name} ${size}` : name, category, code, description });
  }
  return [...groups.values()].map((group) => {
    const variants = group.variants.sort((a, b) => Number(sizeOf(a.category)?.slice(1)) - Number(sizeOf(b.category)?.slice(1)) || 0);
    const image = variants.find((v) => v.image)?.image ?? '';
    const description = variants.find((v) => v.description)?.description ?? '';
    return {
      key: group.key, name: group.name, image, description,
      variants: variants.map((v) => ({ ...v, image: v.image || image, description: v.description || description })),
    };
  });
}

// Cỡ ống đứng trước, từ nhỏ đến lớn, rồi tới các nhóm khác theo thứ tự quản trị đã xếp.
export function categoriesOf(groups) {
  const all = [...new Set(groups.flatMap((g) => g.variants.map((v) => v.category)))];
  const sizes = all.filter(sizeOf).sort((a, b) => a.slice(1) - b.slice(1));
  return { sizes, others: all.filter((c) => !sizeOf(c)) };
}
