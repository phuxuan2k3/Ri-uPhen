import { bareInsight, FRAME, MAX_BYTES, MAX_STEPS, UNNAMED, type Insight, type Session, type Step } from "../insight.ts";
import { load, save } from "./storage.ts";

// Ghi lại một phiên thành chuỗi bước ngắn rồi gửi về máy chủ của mình. Không ghi tên, chữ đã gõ, chữ trên nút, mã quiz hay link.
// Nguyên tắc: chỉ gửi mã có sẵn trong danh sách; gặp gì lạ thì gửi mã chung.

const IDLE = 30 * 60_000; // nghỉ lâu hơn chừng này là phiên mới
const FIRST_SEND = 20_000; // sau đó thưa dần: 1 phút, 3 phút, 9 phút... để ít ghi cơ sở dữ liệu
const MAX_SENDS = 10; // mỗi phiên
const KEY = "insight:session";
const OFF = "insight:off"; // "0": người dùng tự bật; giá trị khác: tắt ("tat" tự tắt, "chu" máy của chủ, "test" bài thử)

interface State extends Omit<Session, "age"> { start: number; last: number; sends: number }
interface Visits { first: number; seen: number; count: number; app: string; back1?: boolean; back7?: boolean }

let state: State | null = null;
let routes: { pattern: string; app: string; match: RegExp }[] = [];
let known = new Set<string>(); // mã sự kiện, mã nội dung, mã màn có khai
let apis: { pattern: string; match: RegExp }[] = [];
let path = "", part = "";
let fresh = false; // có bước mới từ lần gửi trước
let guessed = false; // lần gửi trước là theo giờ, chưa biết lúc nào người ta rời đi
let bytes = 0, timer = 0, timers = 0, typed = false;
let ready = false;

const matcher = (pattern: string) => new RegExp(`^${pattern.split("/").map((s) => (s.startsWith(":") ? "[^/]+" : s)).join("/")}/?$`);
const raw = (key: string) => { try { return localStorage.getItem(key); } catch { return null; } };

/** Trình duyệt bật "không theo dõi", hoặc đang chạy bằng máy, thì mặc định không ghi. */
const quietByDefault = () => {
  const n = navigator as Navigator & { globalPrivacyControl?: boolean };
  return n.globalPrivacyControl === true || n.doNotTrack === "1" || n.doNotTrack === "yes" || n.webdriver === true;
};
export const trackingOn = () => { const off = raw(OFF); return off === null ? !quietByDefault() : off === "0"; };
export function setTracking(on: boolean, why = "tat") {
  try { localStorage.setItem(OFF, on ? "0" : why); } catch { /* máy không cho nhớ thì chỉ tắt lần này */ }
  if (on) return begin();
  state = null;
  clearTimeout(timer);
  save("insight:visits", null);
  try { sessionStorage.removeItem(KEY); } catch { /* không có gì để xóa */ }
}

/** Máy của chủ app: mở được /admin thì không tính vào số liệu nữa. */
export const ownerMachine = () => setTracking(false, "chu");

function countVisit(): Pick<Session, "visit" | "days" | "first" | "back"> {
  const today = Math.floor((Date.now() - new Date().getTimezoneOffset() * 60_000) / 86_400_000);
  const v = load<Visits>("insight:visits", { first: today, seen: today, count: 0, app: "" });
  const days = Math.max(0, today - v.first);
  const back = days >= 7 && days < 14 && !v.back7 ? 7 : days >= 1 && days < 7 && !v.back1 ? 1 : 0;
  save("insight:visits", { ...v, seen: today, count: v.count + 1, back1: v.back1 || back === 1, back7: v.back7 || back === 7 });
  return { visit: Math.min(v.count + 1, 999), days: Math.min(days, 999), first: v.app, back };
}

function begin() {
  if (!ready || !trackingOn()) return;
  const ua = navigator.userAgent, now = Date.now();
  const net = (navigator as Navigator & { connection?: { effectiveType?: string } }).connection?.effectiveType;
  state = {
    id: Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => "abcdefghijkmnpqrstuvwxyz23456789"[b % 32]).join(""),
    start: now, last: now, sends: 0, load: 0, steps: [],
    os: /Android/i.test(ua) ? "android" : /iPhone|iPad|iPod/.test(ua) ? "iphone" : "khac",
    place: /Zalo/i.test(ua) ? "zalo" : /FBAN|FBAV|FB_IAB|Instagram/i.test(ua) ? "facebook" : /TikTok|musical_ly|Bytedance/i.test(ua) ? "tiktok" : /Line\/|Barcelona/i.test(ua) ? "khac" : "",
    width: Math.min(innerWidth, 9999), net: net ? (net === "4g" ? "nhanh" : "cham") : "",
    theme: document.documentElement.dataset.theme === "noel" ? "noel" : "thuong",
    ...countVisit(),
  };
  bytes = timers = 0;
  fresh = guessed = false;
  arm();
  if (path) screen();
}

function add(code: string) {
  if (!state) return;
  const now = Date.now();
  if (now - state.last > IDLE) {
    begin(); // đã ghi sẵn màn đang đứng
    if (code[0] === ">" || code === "s" || !state) return;
  }
  const step: Step = [Math.max(0, Math.round((now - state.start) / 100)), code];
  const { steps } = state;
  const size = code.length + 12;
  state.last = now;
  if (steps.length >= MAX_STEPS || bytes + size > MAX_BYTES - 700) {
    if (code[0] !== ">" && code !== "h") return;
    steps[steps.length - 1] = step; // đầy rồi: chỉ còn giữ cho đúng màn cuối
  } else {
    steps.push(step);
    bytes += size;
  }
  if (code !== "h" && code !== "s") fresh = true;
}

function send(byTimer = false) {
  if (!state || !(fresh || (guessed && !byTimer)) || state.sends >= MAX_SENDS || !state.steps.length) return;
  state.sends++;
  fresh = false;
  guessed = byTimer;
  const { start, last: _, sends: __, ...rest } = state;
  const data: Session = { ...rest, age: Math.round((Date.now() - start) / 100) };
  try { navigator.sendBeacon("/api/insight/steps", new Blob([JSON.stringify(data)], { type: "application/json" })); } catch { /* gửi hỏng thì bỏ */ }
}
function arm() {
  clearTimeout(timer);
  timer = window.setTimeout(() => { if (!document.hidden) send(true); arm(); }, FIRST_SEND * 3 ** timers++);
}

function leave() {
  if (!state || state.steps.at(-1)?.[1] === "h") return;
  const idle = Date.now() - state.last > IDLE;
  if (!idle) add("h");
  send();
  try { sessionStorage.setItem(KEY, JSON.stringify({ ...state, fresh, guessed })); } catch { /* tải lại trang sẽ thành phiên mới */ }
}
const comeBack = () => { if (state?.steps.at(-1)?.[1] === "h") add("s"); };

const screen = () => {
  const code = `>${path}${part}`, last = state?.steps.at(-1);
  typed = false;
  if (last?.[1] === code) return;
  // Màn con được báo ngay sau khi đổi đường dẫn: gộp làm một
  if (last && state && last[1] === `>${path}` && part && Date.now() - state.start - last[0] * 100 < 80) last[1] = code;
  else add(code);
};

/** Đổi đường dẫn. Chỉ ghi mẫu, ví dụ /q/:id. */
export function trackPath(at: string) {
  const route = routes.find((r) => r.match.test(at));
  const next = route?.pattern ?? "/404";
  path = next; part = "";
  if (route && route.app !== FRAME.id) {
    const v = load<Visits | null>("insight:visits", null);
    if (state && v && !v.app) { save("insight:visits", { ...v, app: route.app }); state.first = route.app; }
  }
  screen();
}
/** Đổi màn con: số thứ tự bước, hoặc chữ đã khai trong screens. */
export function trackPart(name: unknown) {
  if (!path) return;
  const next = typeof name === "number" && Number.isInteger(name) && Math.abs(name) < 100 ? `#${Math.max(-1, name)}`
    : typeof name === "string" && known.has(`${path}#${name}`) ? `#${name}` : "";
  if (next === part) return;
  part = next;
  screen();
}
/** Một việc đã xảy ra, ví dụ "quiz-co-link". Mã phải có trong events của app. */
export const track = (code: string) => { if (known.has(code)) add(`v:${code}`); };
/** Đang hiện một nội dung do mình soạn sẵn. Mã phải có trong items của app. */
export const trackItem = (code: string) => { if (known.has(code)) add(`i:${code}`); };
export const trackBack = () => add("b");
/** Kéo thẻ: "hut" là kéo đủ xa mà thẻ bật về. */
export const trackCard = (how: "next" | "previous" | "hut") => add(how === "hut" ? "k" : `d:${how}`);
/** Màn đang mở và các bước gần nhất, để gửi kèm khi báo lỗi. Tắt ghi hành vi thì không có bước nào. */
export function trail(count: number): { screen: string; steps: [number, string][] } {
  const now = state ? (Date.now() - state.start) / 100 : 0;
  return { screen: path + part, steps: (state?.steps ?? []).slice(-count).map(([at, code]) => [Math.max(0, Math.round((now - at) / 10)), code]) };
}
/** API trả lỗi. status 0 là mất mạng. */
export function trackApi(method: string, at: string, status: number) {
  const clean = at.split(/[?#]/)[0]!;
  const pattern = apis.find((a) => a.match.test(clean))?.pattern;
  // Chưa khai mẫu thì chỉ giữ phần đầu, và chỉ khi đó là tên quen
  const head = clean.split("/")[1] ?? "";
  add(`a:${status} ${method} ${pattern ?? (known.has(`api:${head}`) ? `/${head}/*` : "/*")}`);
}

const KNOWN_ERROR = /^(Error|TypeError|RangeError|ReferenceError|SyntaxError|URIError|EvalError|AggregateError|NotAllowedError|NotFoundError|QuotaExceededError|AbortError|InvalidStateError|SecurityError|NetworkError|NotSupportedError|DataError|TimeoutError|OperationError|EncodingError)$/;
/** Chỉ loại lỗi, file và dòng. Thông điệp lỗi có thể chứa nội dung người dùng nên không ghi. */
function trackError(err: unknown, file = "", line = 0) {
  const e = err as { name?: unknown; stack?: unknown } | null | undefined;
  const name = typeof e?.name === "string" && KNOWN_ERROR.test(e.name) ? e.name : "Error";
  let at = /\/assets\/([\w-]+\.js)$/.exec(file)?.[1];
  if (!at && typeof e?.stack === "string") {
    const found = /\/assets\/([\w-]+\.js):(\d+)/.exec(e.stack);
    if (found) { at = found[1]; line = Number(found[2]); }
  }
  add(`e:${name}@${at ?? "trang"}:${at ? line : 0}`);
}

const BUTTON = "button, a, summary, label";
const codeOf = (hit: Element | null) => {
  const code = hit?.closest<HTMLElement>("[data-track]")?.dataset.track;
  return code && known.has(code) ? code : UNNAMED;
};

function listen() {
  // Bấm nút, kể cả bằng bàn phím. isTrusted: bỏ cú bấm do code tự tạo (công tắc rung ẩn của iPhone, tải ảnh)
  document.addEventListener("click", (e) => {
    const hit = (e.target as Element).closest?.(`${BUTTON}, input, textarea, select`);
    if (e.isTrusted && hit?.matches(BUTTON)) add(`t:${codeOf(hit)}`);
  }, true);

  let down = { x: 0, y: 0, at: 0, typing: false };
  let burst: { x: number; y: number; at: number }[] = [];
  addEventListener("pointerdown", (e) => {
    down = { x: e.clientX, y: e.clientY, at: e.timeStamp, typing: !!document.activeElement?.matches("input, textarea") };
  }, { capture: true, passive: true });
  addEventListener("pointerup", (e) => {
    if (!e.isPrimary || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 10 || e.timeStamp - down.at > 500) return;
    const target = e.target as Element;
    const hit = target.closest?.(`${BUTTON}, input, textarea, select`);
    if (hit?.matches("input, textarea, select")) return;
    // Chạm hụt: chạm trúng chữ hay hình không bấm được. Chạm nền, hoặc chạm để cất bàn phím, thì không tính
    if (!hit && !down.typing && target.closest?.("main, header, footer")) {
      if (target.closest("img, svg")) add("m:hinh");
      else if ([...target.childNodes].some((n) => n.nodeType === 3 && n.nodeValue!.trim())) add("m:chu");
    }
    // Chạm dồn: 3 lần trong 1 giây cùng chỗ. Nút sinh ra để bấm liên tục thì gắn data-fast
    burst = [...burst, { x: e.clientX, y: e.clientY, at: e.timeStamp }].slice(-3);
    if (burst.length === 3 && e.timeStamp - burst[0]!.at <= 1000 && burst.every((b) => Math.hypot(b.x - e.clientX, b.y - e.clientY) < 24)) {
      burst = [];
      if (!hit?.closest("[data-fast]")) add(`r:${codeOf(hit ?? null)}`);
    }
  }, { capture: true, passive: true });

  // Chỉ ghi "có gõ", mỗi màn một lần
  addEventListener("input", (e) => {
    if (typed || !(e.target as Element).matches?.("input:not([type=file], [type=checkbox], [type=radio]), textarea")) return;
    typed = true;
    add("g");
  }, true);
  addEventListener("error", (e) => { if (e instanceof ErrorEvent) trackError(e.error, e.filename, e.lineno); });
  addEventListener("unhandledrejection", (e) => trackError(e.reason));
  document.addEventListener("visibilitychange", () => (document.hidden ? leave() : comeBack()));
  addEventListener("pagehide", leave);
  addEventListener("pageshow", (e) => { if (e.persisted) comeBack(); });
}

/** Gọi một lần trước khi vẽ app. */
export function startTracking(apps: { path: string; routes: [string, unknown][]; insight?: Insight }[]) {
  const all = [FRAME, ...apps.map((a) => a.insight ?? bareInsight(a.path))];
  routes = [
    ...Object.keys(FRAME.screens).map((pattern) => ({ pattern, app: FRAME.id, match: matcher(pattern) })),
    ...apps.flatMap((a, i) => a.routes.map(([pattern]) => ({ pattern, app: all[i + 1]!.id, match: matcher(pattern) }))),
  ];
  known = new Set(all.flatMap((a) => [...Object.keys(a.events), ...Object.keys(a.items ?? {}), ...Object.keys(a.screens), `api:${a.id}`]));
  apis = all.flatMap((a) => a.api ?? []).map((pattern) => ({ pattern, match: matcher(pattern) }));
  if (location.pathname === "/admin") return; // trang xem số liệu không tự ghi chính nó
  ready = true;
  listen();
  if (!trackingOn()) return;
  // Tải lại trang giữa chừng thì vẫn là phiên cũ
  try {
    const old = JSON.parse(sessionStorage.getItem(KEY) ?? "null") as (State & { fresh: boolean; guessed: boolean }) | null;
    if (old && Date.now() - old.last < IDLE) {
      ({ fresh, guessed, ...state } = old);
      bytes = old.steps.reduce((sum, [, code]) => sum + code.length + 12, 0);
      arm();
      return comeBack();
    }
  } catch { /* coi như phiên mới */ }
  begin();
  try {
    new PerformanceObserver((list) => {
      const paint = list.getEntriesByName("first-contentful-paint")[0];
      if (paint && state) state.load = Math.min(Math.round(paint.startTime), 60_000);
    }).observe({ type: "paint", buffered: true });
  } catch { /* máy cũ không đo được */ }
}
