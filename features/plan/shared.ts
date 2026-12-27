import { cleanText, parseName, textProblem, type Problem } from "../../core/text.ts";

// Kiểu dữ liệu và luật dùng chung cho cả giao diện lẫn API.

export const HOUR = 3_600_000;
const DAY = 24 * HOUR;

export const LIMITS = {
  reason: 60,
  title: 60,
  place: 80,
  times: 5,
  places: 5,
  people: 30,
  aheadDays: 56, // hẹn xa nhất, để còn đủ 3 ngày điểm danh trước khi chạm mốc 60 ngày
  keepAfterDays: 3, // xóa sau giờ hẹn
  keepDays: 60, // tối đa, tính từ lúc tạo
  remindBefore: 3 * 3_600_000, // nhắc trước giờ hẹn
} as const;

export const ANSWERS = ["go", "maybe", "no"] as const;
export type Answer = (typeof ANSWERS)[number];
export const ANSWER_LABEL: Record<Answer, string> = { go: "Đi", maybe: "Để coi", no: "Xù" };
export const REASONS = ["Mẹ không cho", "Hết tiền", "Mới gội đầu", "Quên lý do rồi"];

export interface PlanInput {
  name: string;
  title: string;
  /** Các mốc giờ, sớm trước. */
  times: number[];
  places: string[];
  closeAt: number;
}
/** Phiếu của một người. times, places là vị trí trong kèo. */
export interface Ballot { answer: Answer; times: number[]; places: number[]; reason: string | null }
export interface Vote extends Ballot {
  id: number;
  name: string;
  person?: string;
  avatar?: number;
  /** Kết quả điểm danh, null là chưa điểm danh. */
  present: boolean | null;
}
/** Phương án được chốt: vị trí của giờ và chỗ. place là null khi kèo không ghi chỗ nào. */
export interface Decision { time: number; place: number | null }

export interface PlanView extends Omit<PlanInput, "name"> {
  id: string;
  host: string;
  hostPerson?: { id: string; avatar: number };
  votes: Vote[];
  /** Phiếu của máy đang xem. */
  me: number | null;
  owner: boolean;
  decided: (Decision & { auto: boolean }) | null;
  now: number;
}

export interface NewsItem { plan: string; title: string; name: string; answer: Answer; reason: string | null; at: number }
/** Kèo sắp tới giờ. at là lúc bắt đầu nhắc. */
export interface Soon { plan: string; title: string; time: number; place: string | null; at: number }
export interface PlanInbox { fresh: Record<string, number>; items: NewsItem[]; soon: Soon[]; alive: string[]; now: number }

// --- Luật chốt ---

/** Phiếu tính cho một phương án: tất cả người chọn nó (trừ người xù), và trong đó bao nhiêu người chắc chắn đi. */
export function tally(votes: Ballot[], key: "times" | "places", index: number): { all: number; go: number } {
  const picked = votes.filter((v) => v.answer !== "no" && v[key].includes(index));
  return { all: picked.length, go: picked.filter((v) => v.answer === "go").length };
}
/** Nhiều người chọn nhất. Hòa thì xem ai nhiều "Đi" hơn, vẫn hòa thì phương án đứng trước (mốc giờ luôn xếp sớm trước). */
function best(votes: Ballot[], key: "times" | "places", count: number): number {
  let winner = 0;
  for (let i = 1; i < count; i++) {
    const a = tally(votes, key, i), b = tally(votes, key, winner);
    if (a.all > b.all || (a.all === b.all && a.go > b.go)) winner = i;
  }
  return winner;
}
export const decide = (plan: { times: number[]; places: string[] }, votes: Ballot[]): Decision => ({
  time: best(votes, "times", plan.times.length),
  place: plan.places.length ? best(votes, "places", plan.places.length) : null,
});

/** Kết quả ở thời điểm now, null là còn đang bầu. Người tạo đã chốt thì theo người tạo. */
export function outcome(plan: { times: number[]; places: string[]; closeAt: number; picked: Decision | null }, votes: Ballot[], now: number): PlanView["decided"] {
  if (plan.picked) return { ...plan.picked, auto: false };
  return now >= plan.closeAt ? { ...decide(plan, votes), auto: true } : null;
}

/** Người hẹn sẽ có mặt: chọn Đi và đi được đúng giờ đã chốt. Chỉ những người này bị điểm danh. */
export const isComing = (vote: Ballot, time: number) => vote.answer === "go" && vote.times.includes(time);

/** Lúc xóa kèo, khi giờ hẹn là time. */
export const expiryOf = (time: number, createdAt: number) => Math.min(time + LIMITS.keepAfterDays * DAY, createdAt + LIMITS.keepDays * DAY);

/** Các cách đặt giờ tự chốt, tính bằng khoảng thời gian trước mốc sớm nhất. Kèo gấp thì chốt ở giữa. */
export function closeLeads(first: number, now: number): number[] {
  const leads = [DAY, 3 * HOUR, HOUR].filter((lead) => first - lead > now + 15 * 60_000);
  return leads.length ? leads : [Math.floor((first - now) / 2)];
}
export const defaultLead = (leads: number[]) => (leads.includes(3 * HOUR) ? 3 * HOUR : leads.at(-1)!);

// --- Kiểm tra dữ liệu nhập ---

const clean = (value: unknown) => cleanText(typeof value === "string" ? value.replace(/\p{Cs}/gu, "") : value); // bỏ nửa ký tự emoji bị cắt đôi

export function parsePlan(input: Record<string, unknown>, now: number): { plan: PlanInput } | { problem: Problem } {
  const fail = (message: string) => ({ problem: { message } });
  const named = parseName(input.name);
  if ("problem" in named) return named;

  const title = clean(input.title);
  const titleIssue = textProblem(title, "Tên kèo", LIMITS.title);
  if (titleIssue) return fail(titleIssue);

  const rawTimes = Array.isArray(input.times) ? (input.times as unknown[]) : [];
  if (!rawTimes.every((t): t is number => Number.isSafeInteger(t))) return fail("Có mốc giờ không đọc được");
  const times = [...new Set(rawTimes)].sort((a, b) => a - b);
  if (!times.length) return fail("Chọn ít nhất một mốc giờ");
  if (times.length > LIMITS.times) return fail(`Tối đa ${LIMITS.times} mốc giờ thôi`);
  if (times[0]! <= now) return fail("Có mốc giờ đã qua, chọn lại nhé");
  if (times.at(-1)! > now + LIMITS.aheadDays * DAY) return fail("Hẹn xa quá, trong 8 tuần tới thôi");

  const places: string[] = [];
  for (const raw of Array.isArray(input.places) ? (input.places as unknown[]) : []) {
    const place = clean(raw);
    if (!place || places.some((p) => p.toLowerCase() === place.toLowerCase())) continue; // ô trống, chỗ trùng thì bỏ
    const issue = textProblem(place, "Chỗ hẹn", LIMITS.place);
    if (issue) return fail(issue);
    places.push(place);
  }
  if (places.length > LIMITS.places) return fail(`Tối đa ${LIMITS.places} chỗ thôi`);

  const closeAt = input.closeAt;
  if (!Number.isSafeInteger(closeAt) || (closeAt as number) <= now || (closeAt as number) >= times[0]!) return fail("Giờ tự chốt phải trước mốc sớm nhất");
  return { plan: { name: named.name, title, times, places, closeAt: closeAt as number } };
}

export function parseBallot(input: Record<string, unknown>, plan: { times: number[]; places: string[] }): { name: string; ballot: Ballot } | { problem: Problem } {
  const fail = (message: string) => ({ problem: { message } });
  const named = parseName(input.name);
  if ("problem" in named) return named;
  const answer = ANSWERS.find((a) => a === input.answer);
  if (!answer) return fail("Chọn Đi, Để coi hoặc Xù");
  if (answer === "no") {
    // Chọn trong danh sách hoặc tự gõ. Người khác đọc được nên lọc như mọi chữ tự nhập
    const reason = cleanText(input.reason) || null;
    const bad = reason && textProblem(reason, "Lý do", LIMITS.reason);
    if (bad) return fail(bad);
    return { name: named.name, ballot: { answer, times: [], places: [], reason } };
  }
  const times = parseIndexes(input.times, plan.times.length), places = parseIndexes(input.places, plan.places.length);
  if (!times || !places) return fail("Kèo không có lựa chọn này");
  if (!times.length) return fail("Chạm ít nhất một giờ bạn đi được");
  return { name: named.name, ballot: { answer, times, places, reason: null } };
}
function parseIndexes(value: unknown, count: number): number[] | null {
  const list = Array.isArray(value) ? (value as unknown[]) : [];
  if (!list.every((i): i is number => Number.isInteger(i) && (i as number) >= 0 && (i as number) < count)) return null;
  return [...new Set(list)].sort((a, b) => a - b);
}

// --- Giờ Việt Nam: luôn là UTC+7, không đổi mùa, nên tự tính để máy đặt múi giờ nào cũng ra như nhau ---

const OFFSET = 7 * HOUR;
const WEEKDAY = ["Chủ nhật", "Thứ 2", "Thứ 3", "Thứ 4", "Thứ 5", "Thứ 6", "Thứ 7"];
const two = (n: number) => String(n).padStart(2, "0");

export interface VnTime { weekday: string; day: number; month: number; clock: string }
export function vnTime(at: number): VnTime {
  const d = new Date(at + OFFSET);
  return { weekday: WEEKDAY[d.getUTCDay()]!, day: d.getUTCDate(), month: d.getUTCMonth() + 1, clock: `${two(d.getUTCHours())}:${two(d.getUTCMinutes())}` };
}
/** "19:00 thứ 7, 2/1". */
export function vnLabel(at: number): string {
  const t = vnTime(at);
  return `${t.clock} ${t.weekday.toLowerCase()}, ${t.day}/${t.month}`;
}
/** 0 giờ của ngày chứa at. */
export const vnMidnight = (at: number) => Math.floor((at + OFFSET) / DAY) * DAY - OFFSET;
/** Chữ của ô chọn ngày giờ ("2027-01-02T19:00") hiểu theo giờ Việt Nam. */
export function fromVnInput(value: string): number | null {
  const at = /^\d{4}-\d\d-\d\dT\d\d:\d\d/.test(value) ? Date.parse(`${value.slice(0, 16)}:00+07:00`) : NaN;
  return Number.isNaN(at) ? null : at;
}
export const toVnInput = (at: number) => new Date(at + OFFSET).toISOString().slice(0, 16);

/** Bốn ngày chọn nhanh: hôm nay, mai, thứ 7 và chủ nhật gần nhất sau đó. */
export function quickDays(now: number): { at: number; label: string }[] {
  const today = vnMidnight(now);
  const next = (weekday: number) => {
    let at = today + 2 * DAY;
    while (new Date(at + OFFSET).getUTCDay() !== weekday) at += DAY;
    return at;
  };
  return [
    { at: today, label: "Hôm nay" }, { at: today + DAY, label: "Mai" },
    ...[{ at: next(6), label: "Thứ 7" }, { at: next(0), label: "Chủ nhật" }].sort((a, b) => a.at - b.at),
  ];
}

/** "2 ngày", "5 tiếng", "20 phút": khoảng thời gian, làm tròn xuống. */
export function span(ms: number): string {
  const minutes = Math.max(1, Math.floor(ms / 60_000));
  if (minutes < 60) return `${minutes} phút`;
  return minutes < 2880 ? `${Math.floor(minutes / 60)} tiếng` : `${Math.floor(minutes / 1440)} ngày`;
}
