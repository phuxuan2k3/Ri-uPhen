import { DAY } from "../../../core/api.ts";
import { NAME_COLORS } from "../shared.ts";

// Luật của phòng chat, viết thành hàm thuần để kiểm tra được mà không cần máy chủ.

/** [số lần, trong bao nhiêu mili giây]. */
export type Rate = readonly [count: number, window: number];
const MINUTE = 60_000;
export const RATES = {
  privateSay: [[1, 1000], [20, MINUTE]],
  publicSay: [[1, 3000], [20, MINUTE]],
  /** Cả một mạng cộng lại, để đổi mã người dùng cũng không gửi dồn được. Rộng hơn vì wifi quán có nhiều người. */
  networkSay: [[60, MINUTE]],
  act: [[3, 1000], [30, MINUTE]], // thả cảm xúc, báo cáo
  networkAct: [[90, MINUTE]],
  frames: [[40, 10_000]], // mọi gói gửi lên của một kết nối, quá là đóng
} as const satisfies Record<string, readonly Rate[]>;

/** Còn phải chờ bao nhiêu mili giây mới được làm tiếp, 0 là được ngay. times là các lần trước, cũ đứng trước. */
export function waitFor(times: readonly number[], rates: readonly Rate[], now: number): number {
  let wait = 0;
  for (const [count, window] of rates) {
    const nth = times[times.length - count];
    if (nth !== undefined) wait = Math.max(wait, nth + window - now);
  }
  return wait;
}

/** Đếm lần làm theo từng người. Chỉ nằm trong bộ nhớ, nhớ tối đa một phút. */
export class Counter {
  private readonly log = new Map<string, number[]>();
  add(who: string, at: number) {
    const times = (this.log.get(who) ?? []).filter((t) => t > at - MINUTE);
    times.push(at);
    this.log.set(who, times);
    if (this.log.size > 2000) for (const [k, list] of this.log) if (list.at(-1)! < at - MINUTE) this.log.delete(k);
  }
  wait = (who: string, rates: readonly Rate[], now: number) => waitFor(this.log.get(who) ?? [], rates, now);
}

/** Đuôi số cho người vừa vào: chưa ai trùng tên thì 0, trùng thì một số hai chữ số chưa ai dùng. */
export function pickTag(taken: readonly number[], random = Math.random): number {
  if (!taken.length) return 0;
  const from = taken.length > 60 ? 100 : 10, count = from * 9;
  const start = Math.floor(random() * count);
  for (let i = 0; i < count; i++) {
    const tag = from + ((start + i) % count);
    if (!taken.includes(tag)) return tag;
  }
  return from + start;
}
/** Màu tên: tránh màu của người trùng tên, hết màu thì đành trùng. */
export function pickColor(taken: readonly number[], random = Math.random): number {
  const free = Array.from({ length: NAME_COLORS }, (_, i) => i).filter((c) => !taken.includes(c));
  const from = free.length ? free : Array.from({ length: NAME_COLORS }, (_, i) => i);
  return from[Math.floor(random() * from.length)]!;
}

const VN = 7 * 3_600_000;
/** 0 giờ hôm nay và 0 giờ ngày mai, giờ Việt Nam. */
export function vnDay(now: number): { start: number; end: number; label: string } {
  const start = Math.floor((now + VN) / DAY) * DAY - VN;
  return { start, end: start + DAY, label: new Date(start + VN).toISOString().slice(0, 10) };
}

export const REPORTS_TO_HIDE = 3;
export const STRIKES_TO_LOCK = 3;

/** Lần dậy kế tiếp để dọn: mỗi phút khi có việc phải canh, không thì khi thứ cũ nhất tròn 24 giờ. null là ngủ luôn. */
export function nextWake(now: number, watching: boolean, oldest: number | null): number | null {
  const due = oldest === null ? null : Math.max(oldest + DAY, now + MINUTE);
  return watching ? Math.min(now + MINUTE, due ?? Infinity) : due;
}

/** Phần mạng của địa chỉ. IPv6 đổi 64 bit cuối liên tục nên chỉ lấy nửa đầu. */
export function network(ip: string): string {
  if (!ip.includes(":")) return ip;
  const [head = "", tail] = ip.split("::");
  const left = head ? head.split(":") : [], right = tail ? tail.split(":") : [];
  const full = tail === undefined ? left : [...left, ...Array<string>(Math.max(0, 8 - left.length - right.length)).fill("0"), ...right];
  return full.slice(0, 4).map((part) => part.replace(/^0+(?=.)/, "").toLowerCase()).join(":");
}
