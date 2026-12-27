export const LIMITS = { note: 500, steps: 30, photoBytes: 300 * 1024, perReport: 3, photos: 100, perDay: 300, keepDays: 30, mine: 20 };

/** Trạng thái hiện cho người báo. step: đi tới nấc mấy trên 3. */
export const PROGRESS: Record<string, { label: string; step: 1 | 2 | 3 }> = {
  moi: { label: "Đã nhận", step: 1 },
  "dung-loi": { label: "Đang xử lý", step: 2 },
  "da-sua": { label: "Đã xong", step: 3 },
  "goi-y": { label: "Đã ghi vào góp ý", step: 3 },
  trung: { label: "Trùng với báo cáo khác", step: 3 },
  "khong-tai-hien": { label: "Chưa gặp lại được", step: 3 },
  "khong-phai-loi": { label: "Không phải lỗi", step: 3 },
};
export interface Ticket { id: string; note: string; status: string; outcome: string; createdAt: number; /** Lúc đổi trạng thái gần nhất, 0 là chưa. */ at: number }

/** Phần app tự gửi kèm. Không có tên, nội dung, hay mã trong link. */
export interface Detail {
  /** Mẫu đường dẫn của màn đang mở, ví dụ "/q/:id#2". */
  screen: string;
  version: string;
  /** Hệ máy và trình duyệt, ví dụ "Android 16, Chrome 159". */
  device: string;
  /** Mở trong app nào: "zalo", "facebook"... Rỗng là trình duyệt bình thường. */
  place: string;
  size: string;
  theme: string;
  /** [số giây trước lúc báo, mã bước]. Rỗng khi người dùng tắt ghi hành vi. */
  steps: [number, string][];
}
export interface Report extends Detail { note: string; photos: string[] }

const SHORT = { screen: 60, version: 20, device: 60, place: 20, size: 20, theme: 10 } as const;
// Chỉ nhận chữ, số và dấu thường gặp trong mã, để không ai nhét văn bản vào phần này
const CODE = /^[\w:#@>/.,*?\- ]*$/;

/** Đọc báo cáo gửi lên. Sai dạng thì trả câu báo lỗi. */
export function parseReport(data: Record<string, unknown>): { report: Report } | { problem: string } {
  const note = typeof data.note === "string" ? data.note.normalize("NFC").replace(/[\p{Cc}\p{Cf}]+/gu, " ").trim() : "";
  if (!note) return { problem: "Viết một câu cho biết bị gì đã nha" };
  if (note.length > LIMITS.note) return { problem: `Viết gọn trong ${LIMITS.note} ký tự nha` };
  const text = (key: keyof typeof SHORT) => {
    const value = data[key];
    return typeof value === "string" && value.length <= SHORT[key] && CODE.test(value) ? value : "";
  };
  const steps = (Array.isArray(data.steps) ? data.steps : []).filter((s): s is [number, string] =>
    Array.isArray(s) && s.length === 2 && Number.isInteger(s[0]) && s[0] >= 0 && typeof s[1] === "string" && s[1].length <= 120 && CODE.test(s[1])).slice(-LIMITS.steps);
  return {
    report: {
      note, steps, screen: text("screen"), version: text("version"), device: text("device"), place: text("place"), size: text("size"), theme: text("theme"),
      // photo: máy còn chạy bản cũ chỉ gửi một ảnh
      photos: (Array.isArray(data.photos) ? data.photos : [data.photo]).filter((p): p is string => typeof p === "string" && !!p).slice(0, LIMITS.perReport),
    },
  };
}

/** Lỗi gần nhất trong các bước, dùng để gom báo cáo giống nhau. "a:" là API trả lỗi, "e:" là lỗi JavaScript. */
export const lastError = (steps: Detail["steps"]) => steps.findLast(([, code]) => /^[ae]:/.test(code))?.[1] ?? "";

export function deviceOf(agent: string): string {
  const os = /Android ([\d.]+)/.exec(agent) ? `Android ${RegExp.$1}`
    : /(?:iPhone|CPU) OS ([\d_]+)/.exec(agent) ? `iOS ${RegExp.$1.replaceAll("_", ".")}`
    : /Windows/.test(agent) ? "Windows" : /Mac OS X/.test(agent) ? "Mac" : "khac";
  const found = /(SamsungBrowser|coc_coc_browser|CriOS|FxiOS|Firefox|EdgA?|Chrome|Version)\/(\d+)/.exec(agent);
  const name = found && ({ CriOS: "Chrome", FxiOS: "Firefox", Version: "Safari", Edg: "Edge", EdgA: "Edge", coc_coc_browser: "Coc Coc", SamsungBrowser: "Samsung" }[found[1]!] ?? found[1]);
  return found ? `${os}, ${name} ${found[2]}` : os;
}
export const placeOf = (agent: string) =>
  /Zalo/i.test(agent) ? "zalo" : /FBAN|FBAV|FB_IAB|Instagram/i.test(agent) ? "facebook" : /TikTok|musical_ly|Bytedance/i.test(agent) ? "tiktok" : "";
