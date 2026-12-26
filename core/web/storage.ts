// --- Lưu trên trình duyệt. Chế độ riêng tư có thể chặn localStorage nên mọi thao tác đều bọc lỗi. ---

export function load<T>(key: string, fallback: T): T {
  try {
    return (JSON.parse(localStorage.getItem(key) ?? "null") as T | null) ?? fallback;
  } catch {
    return fallback;
  }
}
export function save(key: string, value: unknown) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(value));
  } catch { /* không lưu được thì app vẫn chạy */ }
}
