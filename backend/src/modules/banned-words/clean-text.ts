/**
 * Đưa từ cấm và lời bình về cùng một dạng để so: chữ thường, Unicode NFC, xóa ký tự
 * vô hình (\p{Cf}), mọi thứ không phải chữ hoặc số thành dấu cách, gộp dấu cách, trim.
 * Giữ dấu tiếng Việt. "ĐỒ-NGU!!" → "đồ ngu". Đổi hàm này thì phải chạy lại cho các từ
 * đã lưu trong banned_words.
 */
export const cleanText = (value: string) =>
  value
    .toLowerCase()
    .normalize('NFC')
    .replace(/\p{Cf}/gu, '')
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ')
    .trim();
