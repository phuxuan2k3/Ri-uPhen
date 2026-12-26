import { bareInsight, FRAME, MAX_BYTES, MAX_STEPS, pathOf, UNNAMED, type Insight, type Session, type Step } from "../../core/insight.ts";

// Kiểm tra gói gửi lên và rút ra các "dấu" để đếm. Chạy ở máy chủ.
//
// Chữ đầu của mỗi bước:
//   >màn   t:nút   v:việc   i:câu mẫu   g có gõ   d:next|previous kéo thẻ   k thẻ bật về   b lùi
//   m:chu|hinh chạm hụt   r:nút chạm dồn   e:lỗi@file:dòng   a:mã lỗi METHOD /mẫu   h rời đi   s quay lại

export const DAY = 86_400_000;
const VN = 7 * 3_600_000;
/** Ngày theo giờ Việt Nam, dạng 2026-12-27. */
export const dayOf = (ms: number) => new Date(ms + VN).toISOString().slice(0, 10);
export const addDays = (day: string, n: number) => dayOf(Date.parse(day) + n * DAY);

/** Số liệu một ngày: [máy, trong app, dấu, số phiên, tổng]. */
export type Tally = [os: string, place: string, mark: string, sessions: number, sum: number];
export interface Report {
  today: string;
  days: Record<string, Tally[]>;
  /** Đúng ngày này tuần trước, tính tới cùng giờ, để so cho công bằng. */
  sameTime: Tally[];
}
export interface SessionRow { startedAt: number; os: string; place: string; info: Info; steps: Step[] }
/** Đúng một dòng trong bảng, không diễn giải gì. */
export interface RawRow extends SessionRow { id: string; weight: number; sends: number; marks: Record<string, number> }
export type Info = Pick<Session, "width" | "net" | "theme" | "visit" | "days" | "load"> & { age: number };

export const RAW_PAGE = 50;

// ----- Danh sách cho phép -----

export interface Allowed {
  apps: Insight[];
  /** Trả về mã được phép lưu, hoặc null nếu là mã lạ. */
  clean: (code: string) => string | null;
}
/** apiPaths: đường dẫn API có thật trên máy chủ, kèm app của nó. */
export function allowList(features: { insight?: Insight; apiPaths: string[] }[]): Allowed {
  const apps = [FRAME, ...features.map((f) => f.insight ?? bareInsight(f.apiPaths[0] ?? "/"))];
  const events = new Set(apps.flatMap((a) => Object.keys(a.events)));
  const items = new Set(apps.flatMap((a) => Object.keys(a.items ?? {})));
  const declared = new Set(apps.flatMap((a) => Object.keys(a.screens)));
  const paths = new Set([...declared].map(pathOf));
  const heads = new Set(apps.map((a) => a.id));
  const apis = new Set(["/*", "/push-key", ...apps.flatMap((a) => a.api ?? []), ...[...heads].map((id) => `/${id}/*`), ...features.flatMap((f) => f.apiPaths)]);

  function screen(code: string): string | null {
    const [path = "", part] = code.split("#");
    let known = path;
    if (!paths.has(path)) {
      const [, head = "", ...rest] = path.split("/");
      if (!heads.has(head) || rest.length > 4) return null;
      known = `/${[head, ...rest.map(() => ":x")].join("/")}`; // app chưa khai màn: không tin phần sau, kẻo lọt mã thật
    }
    return part !== undefined && (/^(-1|\d{1,2})$/.test(part) || declared.has(`${known}#${part}`)) ? `${known}#${part}` : known;
  }
  return {
    apps,
    clean(code) {
      if (/^([ghskb]|m:(chu|hinh)|d:(next|previous))$/.test(code)) return code;
      const kind = code.slice(0, 2), rest = code.slice(2);
      if (code[0] === ">") { const at = screen(code.slice(1)); return at && `>${at}`; }
      if (kind === "t:" || kind === "r:") return rest === UNNAMED || events.has(rest) ? code : null;
      if (kind === "v:") return events.has(rest) ? code : null;
      if (kind === "i:") return items.has(rest) ? code : null;
      if (kind === "e:") return /^[A-Z][A-Za-z]{2,30}@(trang|[\w-]{1,40}\.js):\d{1,6}$/.test(rest) ? code : null;
      if (kind === "a:") { const m = /^(0|[1-5]\d\d) (GET|POST|PUT|DELETE|PATCH) (\/\S*)$/.exec(rest); return m && apis.has(m[3]!) ? code : null; }
      return null;
    },
  };
}

// ----- Đọc gói gửi lên -----

const pick = <T extends string>(value: unknown, list: readonly T[], other: T): T => (list.includes(value as T) ? (value as T) : other);
const int = (value: unknown, max: number) => (typeof value === "number" && value >= 0 ? Math.min(Math.round(value), max) : 0);

/** null là gói hỏng. Mã lạ thì bỏ riêng bước đó, để một nút quên khai không làm mất cả phiên. */
export function parseSession(input: unknown, allowed: Allowed): Session | null {
  const x = (input ?? {}) as Record<string, unknown>;
  if (typeof x.id !== "string" || !/^[a-km-np-z2-9]{16}$/.test(x.id) || !Array.isArray(x.steps) || !x.steps.length || x.steps.length > MAX_STEPS) return null;
  const age = int(x.age, DAY / 100);
  let last = 0;
  const steps: Step[] = [];
  for (const step of x.steps as unknown[]) {
    if (!Array.isArray(step) || typeof step[0] !== "number" || typeof step[1] !== "string" || step[1].length > 120) return null;
    last = Math.max(last, Math.min(int(step[0], DAY / 100), age));
    const code = allowed.clean(step[1]);
    if (code) steps.push([last, code]);
  }
  if (!steps.some(([, code]) => code[0] === ">") || JSON.stringify(steps).length > MAX_BYTES) return null;
  return {
    id: x.id, age, steps,
    os: pick(x.os, ["android", "iphone", "khac"], "khac"),
    place: pick(x.place, ["", "zalo", "facebook", "tiktok", "khac"], ""),
    width: int(x.width, 9999), net: pick(x.net, ["", "cham", "nhanh"], ""), theme: pick(x.theme, ["noel", "thuong"], "thuong"),
    visit: int(x.visit, 999), days: int(x.days, 999), first: allowed.apps.some((a) => a.id === x.first) ? (x.first as string) : "",
    back: x.back === 1 || x.back === 7 ? x.back : 0, load: int(x.load, 60_000),
  };
}

// ----- Rút dấu -----

/** Thời gian thật sự nhìn màn hình: bỏ các đoạn đã chuyển sang app khác. */
export function visibleTimes(steps: Step[], age: number): { at: number[]; end: number } {
  let hidden = 0, since = -1;
  const at = steps.map(([t, code]) => {
    if (since >= 0) { if (code !== "h") { hidden += t - since; since = -1; } }
    else if (code === "h") since = t;
    return (since >= 0 ? since : t) - hidden;
  });
  return { at, end: Math.max(0, (since >= 0 ? since : age) - hidden) };
}

export const matches = (code: string, want: string | string[]): boolean =>
  Array.isArray(want) ? want.some((w) => matches(code, w))
    : want[0] === "/" ? code[0] === ">" && (code.slice(1) === want || (!want.includes("#") && pathOf(code.slice(1)) === want))
    : code === `t:${want}` || code === `v:${want}`;

export const appOf = (apps: Insight[], screen: string): string => {
  const path = pathOf(screen);
  return apps.find((a) => Object.keys(a.screens).some((s) => pathOf(s) === path))?.id ?? path.split("/")[1]!;
};

const QUICK = 100, HASTY = 20, AFTER_ERROR = 300; // 10 giây, 2 giây, 30 giây
/**
 * Dấu của một phiên. Mỗi dấu chỉ nói "phiên này có chuyện đó"; tỉ lệ là phép chia giữa hai dấu.
 *   all · a:app · in:màn vào · load:màn vào · quick:màn vào · s:màn · x:màn thoát · v:sự kiện
 *   m:màn|gì · r:màn|nút · k:màn · qb:màn · e:lỗi · eo:lỗi rồi thoát
 *   f:phễu:bước tới được · fx:phễu:bước dừng lại · drop:app · g:mục tiêu · gx:hụt mục tiêu
 *   new:app · back1:app · back7:app
 */
export function marksOf(s: Session, apps: Insight[]): Record<string, number> {
  const marks: Record<string, number> = {};
  const put = (key: string, value = 1) => { marks[key] = (marks[key] ?? 0) + value; };
  const once = (key: string) => { marks[key] = 1; };
  const { at, end } = visibleTimes(s.steps, s.age);

  put("all", end);
  let screen = "", since = 0, item = "", itemSince = 0;
  const closeItem = (t: number) => { if (item) put(`s:${item}`, t - itemSince); item = ""; };
  let entry = "", touched = false;
  const errors = new Map<string, number>(); // lỗi → lần gặp cuối
  for (const [i, [, code]] of s.steps.entries()) {
    const t = at[i]!, rest = code.slice(2);
    if (code[0] === ">") {
      closeItem(t);
      if (screen) put(`s:${screen}`, t - since);
      screen = code.slice(1); since = t;
      entry ||= pathOf(screen);
      once(`a:${appOf(apps, screen)}`);
      continue;
    }
    if ("tgdbkmr".includes(code[0]!)) touched = true;
    if (code[0] === "t" || code[0] === "v") { if (rest !== UNNAMED) put(`v:${rest}`); }
    else if (code[0] === "i") { closeItem(t); item = rest; itemSince = t; }
    else if (code[0] === "m" || code[0] === "r") put(`${code[0]}:${screen}|${rest}`);
    else if (code === "k") put(`k:${screen}`);
    else if (code === "b" && t - since < HASTY) put(`qb:${screen}`);
    else if (code[0] === "e" || code[0] === "a") { const key = code[0] === "e" ? rest : `api ${rest}`; put(`e:${key}`); errors.set(key, t); }
  }
  put(`s:${screen}`, end - since);
  once(`x:${screen}`);
  if (item) { once(`x:${item}`); closeItem(end); }
  for (const [key, t] of errors) if (end - t <= AFTER_ERROR) once(`eo:${key}`);
  once(`in:${entry}`);
  if (s.load) put(`load:${entry}`, s.load);
  if (!touched && end < QUICK) once(`quick:${entry}`);

  for (const app of apps) {
    for (const { id, steps } of app.funnels ?? []) {
      let reached = -1, from = 0;
      for (const [want] of steps) {
        const found = s.steps.findIndex(([, code], i) => i >= from && matches(code, want));
        if (found < 0) break;
        once(`f:${id}:${++reached}`);
        from = found; // cùng một bước có thể vừa là màn vừa là việc
      }
      if (reached >= 0 && reached < steps.length - 1) { once(`fx:${id}:${reached}`); if (!app.ends?.includes(screen)) once(`drop:${app.id}`); }
    }
    for (const { id, from, to } of app.goals ?? []) {
      const start = s.steps.findIndex(([, code]) => matches(code, from));
      if (start < 0) continue;
      once(`g:${id}`);
      if (!s.steps.some(([, code], i) => i > start && matches(code, to))) once(`gx:${id}`);
    }
  }
  const first = s.first || apps.find((a) => a !== FRAME && marks[`a:${a.id}`])?.id;
  if (first) {
    if (s.visit === 1) once(`new:${first}`);
    if (s.back) once(`back${s.back}:${first}`);
  }
  return marks;
}
