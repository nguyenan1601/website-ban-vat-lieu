const samples = [
  ['cut', 'Cút 90°'],
  ['chech', 'Chếch 120°'],
  ['tranh', 'Ống tránh'],
];

const projectPhotos = [
  [4, 'Đi ống dưới mái thép'],
  [10, 'Chia nhánh trên trần'],
  [14, 'Vượt dầm bê tông'],
  [8, 'Đi ống trong phòng'],
  [5, 'Chuyển hướng ở góc trần'],
  [3, 'Tuyến ống dưới khung thép'],
  [12, 'Ống tránh qua dầm'],
  [15, 'Các tuyến ống song song'],
  [13, 'Cụm ống chuyển hướng'],
  [1, 'Đi ống sát dầm'],
  [2, 'Đổi cao độ tuyến ống'],
  [6, 'Rẽ nhánh ở góc tường'],
  [7, 'Ống từ trần xuống tường'],
];

const projectVideos = [
  [15, 'Hướng dẫn chọn phụ kiện ống điện APEC', '0:39', true],
  [14, 'Lắp ghép và uốn thủ công', '1:03'],
  [13, 'Cút và chếch tại công trình', '0:32'],
  [1, 'Thao tác lắp ghép', '1:14', true],
  [2, 'Các góc nối ống', '0:41'],
  [5, 'Cách bố trí ống qua dầm', '0:43'],
  [6, 'Đi ống dọc tường', '0:13'],
  [10, 'Giới thiệu phụ kiện APEC', '1:18'],
  [11, 'Thi công cùng APEC', '0:55'],
  [12, 'Phụ kiện tại công trường', '0:41'],
  [9, 'Bản tin phụ kiện ống điện', '0:26'],
  [3, 'Góc uốn trên trần', '0:16'],
  [4, 'Ống tránh lắp song song', '0:07'],
  [7, 'Chi tiết góc nối', '0:12'],
  [8, 'Bộ ống tránh', '0:10'],
];
export const defaultSamples = samples.map(([file,title], model) => ({
  title, model, image: '/img/apec/' + file + '.webp', thumb: '/img/apec/' + file + '-3d.webp',
}));
export const defaultPhotos = projectPhotos.map(([id,title]) => ({
  title, image: '/gallery/photo-' + id + '.webp', thumb: '/gallery/thumb-' + id + '.webp', home: false,
}));
export const defaultVideos = projectVideos.map(([id,title,duration,guide = false]) => ({
  title, duration, guide, image: '/gallery/poster-' + id + '.webp', src: '/gallery/video-' + id + '.mp4',
}));
