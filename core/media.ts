// Ảnh và ghi âm người dùng gửi lên: dùng chung cho mọi app.

export type MediaFile = "photo" | "audio";

/** Loại file nhận ra từ mấy byte đầu, không tin lời máy gửi. null là không nhận. */
export function mediaType(kind: MediaFile, data: Uint8Array, limits: { photoBytes: number; audioBytes: number }): string | null {
  const at = (from: number, text: string) => [...text].every((ch, i) => data[from + i] === ch.charCodeAt(0));
  const starts = (...bytes: number[]) => bytes.every((b, i) => data[i] === b);
  if (data.length < 100) return null;
  if (kind === "photo") return data.length <= limits.photoBytes && starts(0xff, 0xd8, 0xff) ? "image/jpeg" : null;
  if (data.length > limits.audioBytes) return null;
  if (at(4, "ftyp")) return "audio/mp4";
  if (starts(0x1a, 0x45, 0xdf, 0xa3)) return "audio/webm";
  return at(0, "OggS") ? "audio/ogg" : null;
}

/** Chuỗi base64 thành byte, null nếu hỏng. */
export function fromBase64(value: unknown): Uint8Array | null {
  if (typeof value !== "string") return null;
  try { return Uint8Array.from(atob(value), (c) => c.charCodeAt(0)); } catch { return null; }
}
