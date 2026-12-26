// Số liệu vận hành, ghi vào Workers Analytics Engine để Grafana đọc. Cách dùng: mục "Ghi số liệu" trong CLAUDE.md.
// Không bao giờ ghi mã quiz, tên người hay nội dung họ gửi. Ghi hỏng thì bỏ qua, không được làm hỏng yêu cầu của người dùng.

export const DATASET = "rieuphen_metrics";

/** Đổi thứ tự hay ý nghĩa cột là hỏng số liệu cũ: chỉ được thêm vào cuối. features/monitor/grafana/ đọc đúng các cột này. */
interface Point {
  kind: "api" | "page" | "event" | "quota" | "server" | "cron"; // blob1
  name: string; // blob2, API ghi theo mẫu đường dẫn: /quizzes/:id
  method?: string; // blob3
  app?: string; // blob4
  group?: StatusGroup; // blob5
  status?: number; // blob6
  // blob7: mã phiên bản Worker
  detail?: string; // blob8
  /** double1: điểm này đại diện cho mấy lượt. Truy vấn phải nhân với _sample_interval * double1. */
  weight?: number;
  value: number; // double2: mili giây với api và page, còn lại là chính con số. -1 là không đo được
  limit?: number; // double3: hạn mức, chỉ có ở kind = quota
}

export type StatusGroup = "ok" | "4xx" | "429" | "5xx";

/** 5xx là lỗi của mình. 429 tách khỏi 4xx vì là bị chặn do bấm nhanh. 101 (WebSocket) tính là thành công. */
export const statusGroup = (status: number): StatusGroup =>
  status >= 500 ? "5xx" : status === 429 ? "429" : status >= 400 ? "4xx" : "ok";

export function writePoint(env: Env, p: Point): void {
  try {
    const { METRICS, VERSION } = env as Partial<Env>; // thiếu binding thì không ghi
    METRICS?.writeDataPoint({
      indexes: [`${p.kind} ${p.group ?? "ok"} ${p.name}`.slice(0, 90)], // Cloudflare tự lấy mẫu theo cột này, nên lỗi không bị lẫn vào lượt thành công
      blobs: [p.kind, p.name, p.method ?? "", p.app ?? "", p.group ?? "ok", String(p.status ?? ""), VERSION?.id ?? "", p.detail ?? ""],
      doubles: [p.weight ?? 1, p.value, p.limit ?? 0],
    });
  } catch (err) {
    console.warn("metrics", err);
  }
}

/**
 * Ghi một con số của app, ví dụ số tin chat. Gọi thẳng, không cần await, chạy được cả trong Durable Object.
 * name và detail phải là chữ cố định viết sẵn trong code (không dấu), không lấy từ người dùng.
 */
export const recordMetric = (env: Env, m: { app: string; name: string; value?: number; detail?: string }): void =>
  writePoint(env, { kind: "event", ...m, value: m.value ?? 1 });

/** Ghi mức đã dùng của một hạn mức, để Grafana vẽ thanh phần trăm và báo ở 70%, 90%. */
export const recordQuota = (env: Env, name: string, used: number, limit: number): void =>
  writePoint(env, { kind: "quota", name, value: used, limit });

// Gói miễn phí nhận 100.000 điểm mỗi ngày. Mỗi phút, mỗi nhóm mã ghi đủ 60 lượt đầu, sau đó cứ 10 lượt ghi 1 với trọng số 10.
// Lỗi 5xx luôn ghi đủ.
const FULL_PER_MINUTE = 60;
const ONE_IN = 10;
let minute = 0;
const seen = new Map<StatusGroup, number>();

function sampleWeight(group: StatusGroup): number {
  if (group === "5xx") return 1;
  const now = Math.floor(Date.now() / 60_000);
  if (now !== minute) {
    minute = now;
    seen.clear();
  }
  const extra = (seen.get(group) ?? 0) + 1 - FULL_PER_MINUTE;
  seen.set(group, extra + FULL_PER_MINUTE);
  if (extra <= 0) return 1;
  return extra % ONE_IN === ONE_IN / 2 ? ONE_IN : 0; // ghi ở giữa mỗi 10 lượt để không lệch về một phía
}

/** Ghi một lượt gọi API hoặc mở trang. */
export function recordCall(env: Env, call: { kind: "api" | "page"; name: string; method: string; app: string; status: number; ms: number }): void {
  const group = statusGroup(call.status);
  const weight = sampleWeight(group);
  const { ms, ...rest } = call;
  if (weight) writePoint(env, { ...rest, group, weight, value: call.status === 101 ? -1 : ms });
}
