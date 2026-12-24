export const money = (value) => `${Math.round(value).toLocaleString('vi-VN')} đ`;
export const decimal = (value) => String(value).replace('.', ',');

function luminance(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export const INK = '#0b2239';

// Chọn chữ trắng hay chữ mực tùy màu nền do quản trị đặt, bên nào tương phản hơn thì dùng.
export function textColorOn(background) {
  const bg = luminance(background) + 0.05;
  return 1.05 / bg > bg / (luminance(INK) + 0.05) ? '#ffffff' : INK;
}
