import type { Genre } from "@/lib/reader";

// Dữ liệu giả cho hàng thể loại ở trang chủ khi chưa có API thể loại công khai.

export const MOCK_GENRES: Genre[] = [
  "Văn học",
  "Kinh tế",
  "Thiếu nhi",
  "Khoa học",
  "Lịch sử",
  "Tâm lý – Kỹ năng",
  "Ngoại văn",
  "Truyện tranh",
].map((name, i) => ({
  id: `mock-genre-${i + 1}`,
  slug: `genre-${i + 1}`,
  name,
}));
