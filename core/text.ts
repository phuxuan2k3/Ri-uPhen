// Kiểm tra chữ người dùng nhập. Dùng ở cả trình duyệt lẫn máy chủ.

export interface Problem {
  message: string;
  /** Câu hỏi bị lỗi (tính từ 0), để giao diện cuộn tới. */
  question?: number;
}

export const NAME_MAX = 30;
const LINK = /https?:|www\.|\b[a-z0-9-]+\.(com|vn|net|org|info|me|ly|io|xyz|top|shop|club|site|online|link|app)\b/i;
const LONG_NUMBER = /(?:\d[\s.-]?){9,}/; // số điện thoại, số tài khoản...

export function cleanText(value: unknown): string {
  return typeof value === "string" ? value.normalize("NFC").replace(/\s+/g, " ").trim() : "";
}

/** Lỗi của một đoạn chữ người dùng nhập, null là dùng được. */
export function textProblem(text: string, label: string, max: number): string | null {
  if (!text) return `${label} đang để trống`;
  if (text.length > max) return `${label} dài quá ${max} ký tự`;
  if (LINK.test(text)) return `${label} không được chứa đường link`;
  if (LONG_NUMBER.test(text)) return `${label} không được chứa số điện thoại hay số tài khoản`;
  return null;
}

export function parseName(value: unknown): { name: string } | { problem: Problem } {
  const name = cleanText(value);
  const message = textProblem(name, "Biệt danh", NAME_MAX);
  return message ? { problem: { message } } : { name };
}

/** Chọn một câu theo seed, để tải lại trang vẫn ra đúng câu đó. */
export function pickLine<T>(list: readonly T[], seed: string): T {
  let hash = 7;
  for (const ch of seed) hash = (hash * 31 + ch.codePointAt(0)!) >>> 0;
  return list[hash % list.length]!;
}
