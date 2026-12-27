import { readdirSync, readFileSync } from "node:fs";
import { afterAll, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { getPlatformProxy } from "wrangler";
import type { Session, Step } from "../../../core/insight.ts";
import { FRAME } from "../../../core/insight.ts";
import { api } from "../../../worker/api.ts";
import { FEATURES } from "../../../worker/features.ts";
import worker from "../../../worker/index.ts";
import { insight as quiz, sampleCode } from "../../quiz/insight.ts";
import { TEMPLATES } from "../../quiz/content/templates.ts";
import { BUSY, forgetCount, kept } from "../api/index.ts";
import { GOALS } from "../content/rules.ts";
import { RAW_PAGE, addDays, allowList, DAY, dayOf, marksOf, parseSession, visibleTimes, type Report, type SessionRow } from "../shared.ts";
import { findIssues, funnelsOf, nearShare, returnsOf, screenName, stopsOf, todayOf } from "../web/analyze.ts";

const KEY = "khoa-thu-nghiem";
const apps = [FRAME, quiz];
const allowed = allowList([{ insight: quiz, apiPaths: ["/quizzes/:id"] }, { apiPaths: ["/chat/:id", "/chat"] }]);
const NONE = { app: "", os: "", place: "" };

let serial = 0;
const newId = () => (++serial).toString(2).padStart(16, "0").replaceAll("0", "a").replaceAll("1", "b");
const session = (steps: Step[], extra: Partial<Session> = {}): Session => ({
  id: newId(), age: steps.at(-1)![0], os: "android", place: "", width: 390, net: "nhanh", theme: "thuong", visit: 1, days: 0, first: "quiz", back: 0, load: 800, steps, ...extra,
});
/** Làm hết quiz, nhận phiếu rồi tạo quiz của mình. */
const full: Step[] = [
  [0, ">/q/:id"], [5, ">/q/:id#-1"], [30, "g"], [50, "t:quiz-nut-bat-dau"], [50, "v:quiz-bat-dau"], [50, ">/q/:id#0"], [90, "t:quiz-chon"], [92, ">/q/:id#1"], [92, "v:quiz-cau-cuoi"],
  [120, "t:quiz-chon"], [125, ">/q/:id#phieu"], [200, "t:quiz-tao-tu-phieu"], [200, ">/rieuphen"], [230, "v:quiz-chon-trend"], [231, ">/create#-1"], [250, "t:quiz-lay-link"],
  [255, "v:quiz-co-link"], [255, "v:quiz-lan"], [256, ">/manage/:id"], [280, "t:quiz-copy"], [300, "h"],
];
const quit: Step[] = [[0, ">/q/:id"], [5, ">/q/:id#-1"], [60, "h"]];

// ----- Hàm thuần -----

it("chỉ nhận mã có khai, mã thật không lọt được", () => {
  for (const ok of [">/", ">/q/:id", ">/q/:id#-1", ">/q/:id#12", ">/q/:id#phieu", "t:?", "t:quiz-copy", "v:quiz-co-link", "r:?", "m:chu", "d:next", "k", "b", "g", "h", "s",
    "e:TypeError@index-Ab_1.js:12", "e:Error@trang:0", "a:500 GET /quizzes/:id", "a:0 POST /chat/*", `i:${sampleCode("trend", TEMPLATES.trend[0]!.text)}`]) expect(allowed.clean(ok), ok).toBe(ok);
  for (const bad of ["", ">/q/ab3d5f7h", ">/manage/ab3d5f7h#matkhau", "t:Bống", "v:ab3d5f7h", "i:Mình sinh tháng mấy?", "e:TypeError: Cannot read Bống", "e:Error@/q/ab3d5f7h:1", "a:500 GET /quizzes/ab3d5f7h", "x", "gõ", "a:200 GET", "toString", "v:toString"])
    expect(allowed.clean(bad), bad).toBeNull();
  expect(allowed.clean(">/q/:id#Bống")).toBe(">/q/:id"); // màn con lạ thì chỉ giữ màn
  // App chưa khai: có số liệu ngay, nhưng phần sau đường dẫn bị che
  expect(allowed.clean(">/chat/:id")).toBe(">/chat/:x");
  expect(allowed.clean(">/chat/ab3d5f7h")).toBe(">/chat/:x");
  expect(allowed.clean(">/khac/abc")).toBeNull();
});

it("đọc gói: bỏ bước lạ, từ chối gói hỏng hoặc quá lớn", () => {
  const good = session(full);
  expect(parseSession(good, allowed)).toEqual(good);
  expect(parseSession({ ...good, steps: [...full.slice(0, -1), [290, "t:Tên của tui"]], os: "Bống", name: "Bống", net: 5 }, allowed)).toEqual({ ...good, steps: full.slice(0, -1), os: "khac", net: "" });
  for (const bad of [null, "x", {}, { ...good, id: "../../etc" }, { ...good, steps: [] }, { ...good, steps: [[0, "t:?"]] }, { ...good, steps: [[0, 5]] },
    { ...good, steps: Array.from({ length: 201 }, () => [0, ">/"]) }, { ...good, steps: Array.from({ length: 200 }, () => [0, "a:500 POST /quizzes/:id/comments/:comment/reply"]) }]) expect(parseSession(bad, allowed)).toBeNull();
});

it("không tính lúc đã chuyển sang app khác", () => {
  expect(visibleTimes([[0, ">/"], [50, "h"], [650, "s"], [700, "b"]], 720)).toEqual({ at: [0, 50, 50, 100], end: 120 });
  expect(visibleTimes([[0, ">/"], [50, "h"]], 9000).end).toBe(50);
});

it("rút dấu: phễu, màn thoát, thoát ngay, bực, lỗi", () => {
  const done = marksOf(session(full), apps);
  expect(done).toMatchObject({ all: 300, "in:/q/:id": 1, "s:/q/:id#0": 42, "x:/manage/:id": 1, "f:quiz-lam:4": 1, "f:quiz-rut:2": 1, "g:quiz-ru-tao": 1, "new:quiz": 1, "v:quiz-lan": 1 });
  expect(Object.keys(done).filter((m) => /^(fx:quiz-lam|gx:quiz-ru-tao|quick|gx:quiz-gui)/.test(m))).toEqual([]);
  expect(done["gx:quiz-ru-chia"]).toBe(1);

  const left = marksOf(session(quit), apps);
  expect(left).toMatchObject({ "quick:/q/:id": 1, "x:/q/:id#-1": 1, "f:quiz-lam:0": 1, "fx:quiz-lam:0": 1, "drop:quiz": 1 });
  expect(marksOf(session([[0, ">/"], [101, "h"]]), apps)["quick:/"]).toBeUndefined();

  const cross = marksOf(session([[0, ">/rieuphen"], [10, "r:?"], [12, "m:chu"], [15, "k"], [18, "b"], [18, ">/"], [100, "a:500 GET /quizzes/:id"], [120, "e:TypeError@a.js:3"], [420, "h"]]), apps);
  expect(cross).toMatchObject({ "r:/rieuphen|?": 1, "m:/rieuphen|chu": 1, "k:/rieuphen": 1, "qb:/rieuphen": 1, "e:api 500 GET /quizzes/:id": 1, "eo:TypeError@a.js:3": 1 });
  expect(cross["eo:api 500 GET /quizzes/:id"]).toBeUndefined(); // thoát sau 32 giây

  const item = sampleCode("trend", TEMPLATES.trend[0]!.text);
  expect(marksOf(session([[0, ">/q/:id#0"], [0, `i:${item}`], [70, "h"]]), apps)).toMatchObject({ [`s:${item}`]: 70, [`x:${item}`]: 1 });
  expect(sampleCode("trend", "Câu người ta tự viết")).toBe("");
});

it("mọi mã trong bản khai của quiz đều dùng được", () => {
  const codes = [...quiz.funnels!.flatMap((f) => f.steps.flatMap(([want]) => want)), ...quiz.goals!.flatMap((g) => [g.from, g.to].flat()), quiz.viral!.made, quiz.viral!.spread];
  for (const code of codes) expect(code[0] === "/" ? screenName([quiz], code) !== code : !!quiz.events[code], code).toBe(true);
  for (const id of Object.keys(GOALS)) if (id) expect(quiz.goals!.some((g) => g.id === id), id).toBe(true);
  // data-track và track() trong code phải có trong bản khai, không thì máy chủ bỏ
  const sources = ["app", "features/quiz/web"].flatMap((dir) => readdirSync(dir).filter((f) => f.endsWith(".tsx")).map((f) => readFileSync(`${dir}/${f}`, "utf8"))).join("\n");
  const used = [...sources.matchAll(/data-track="([^"]+)"|\btrack\("([^"]+)"\)/g)].map((m) => m[1] ?? m[2]!);
  expect(used.length).toBeGreaterThan(50);
  for (const code of used) expect(quiz.events[code] ?? FRAME.events[code], code).toBeTruthy();
});

const report = (days: [ago: number, Session, times: number][]): Report => {
  const today = "2026-12-27", out: Report = { today, days: {}, sameTime: [] };
  for (const [back, s, times] of days) (out.days[addDays(today, -back)] ??= []).push(...Object.entries(marksOf(s, apps)).map(([mark, v]) => [s.os, s.place, mark, times, v * times] as [string, string, string, number, number]));
  return out;
};

it("xếp chỗ đáng sửa theo điểm, đủ 100 phiên mới kết luận", () => {
  const data = report([[0, session(full), 60], [1, session(quit, { os: "iphone", place: "zalo" }), 90], [8, session(full), 90], [8, session(quit), 10]]);
  const issues = findIssues(data, apps, NONE);
  const name = issues.find((i) => i.key === "x:/q/:id#-1")!;
  expect(name).toMatchObject({ hit: 90, seen: 150, rate: 0.6, before: 0.1, status: "sua", near: 1, title: 'Thoát ở "Nhập biệt danh"' });
  expect(name.groups[0]).toEqual({ name: "iPhone, Zalo", hit: 90, seen: 90 });
  expect(issues.map((i) => i.score)).toEqual(issues.map((i) => i.score).toSorted((a, b) => b - a));
  expect(issues.some((i) => i.key.startsWith("x:/manage"))).toBe(false); // thoát ở cuối đường là bình thường
  expect(findIssues(data, apps, { ...NONE, os: "android" }).some((i) => i.key === "x:/q/:id#-1")).toBe(false);
  const few = findIssues(report([[0, session(quit), 99]]), apps, NONE);
  expect(few.length).toBeGreaterThan(0);
  expect(few.every((i) => i.status === "it")).toBe(true);
  expect(nearShare(quiz, "/q/:id#phieu")).toBe(2);
});

it("phễu, hôm nay, quay lại", () => {
  const data = report([[0, session(full), 40], [0, session(quit), 60], [3, session(quit, { visit: 2, days: 1, back: 1 }), 10]]);
  expect(funnelsOf(data, apps, NONE).find((f) => f.id === "quiz-lam")!.steps.map((s) => s.sessions)).toEqual([110, 40, 40, 40, 40]);
  expect(todayOf(data.days["2026-12-27"]!, apps, NONE)).toEqual({ opens: 100, makers: 40, viral: 1, quick: 0.6 });
  expect(returnsOf(data, apps, NONE)).toEqual([{ name: "Rieuphen", after1: { hit: 10, seen: 0 }, after7: { hit: 0, seen: 0 } }]);
  expect(stopsOf({ steps: quit, info: { age: 60 } as SessionRow["info"] }, apps).map((s) => [s.screen, s.stay])).toEqual([["Đang mở quiz", 5], ["Nhập biệt danh", 55]]);
});

// ----- Máy chủ -----

let env: Env & { INSIGHT_KEY?: string };
let dispose: () => Promise<void>;
let allow = true;
beforeAll(async () => {
  const proxy = await getPlatformProxy<Env>({ persist: false, remoteBindings: false });
  dispose = proxy.dispose;
  const limit = { limit: async () => ({ success: allow }) } as unknown as RateLimit;
  env = { ...proxy.env, WRITE_LIMIT: { limit: async () => { throw new Error("không được tính vào giới hạn chung"); } } as unknown as RateLimit, INSIGHT_LIMIT: limit, INSIGHT_KEY: KEY };
  const sql = readdirSync("migrations").sort().map((f) => readFileSync(`migrations/${f}`, "utf8")).join("\n").replace(/--.*$/gm, "");
  await env.DB.batch(sql.split(";").filter((s) => s.trim()).map((s) => env.DB.prepare(s)));
});
beforeEach(async () => { allow = true; forgetCount(); await env.DB.batch(["insight_sessions", "insight_daily", "insight_guard"].map((t) => env.DB.prepare(`DELETE FROM ${t}`))); });
afterAll(() => dispose());

const send = async (data: unknown, headers = {}) => (await api.request("/api/insight/steps", { method: "POST", headers: { "Content-Type": "application/json", ...headers }, body: JSON.stringify(data) }, env)).status;
const get = async (path: string, key?: string, ip = "1.2.3.4", at = env) => {
  const res = await api.request(`/api/insight/${path}`, { headers: { "cf-connecting-ip": ip, ...(key !== undefined && { "x-owner-token": key }) } }, at);
  return { status: res.status, body: (await res.json()) as any };
};
const rows = async () => (await env.DB.prepare("SELECT * FROM insight_sessions").all<Record<string, any>>()).results;

it("một phiên một dòng, gửi thêm thì cập nhật, gửi lặp hoặc lộn thứ tự thì không ghi", async () => {
  const s = session(full);
  const part = (length: number) => ({ ...s, steps: full.slice(0, length), age: full[length - 1]![0] });
  expect(await send(part(4))).toBe(204);
  expect(await send(part(10))).toBe(204);
  expect(await send(part(10))).toBe(204);
  expect(await send(part(4))).toBe(204);
  const [row, ...more] = await rows();
  expect(more).toEqual([]);
  expect(row).toMatchObject({ size: 10, sends: 2, weight: 1, os: "android" });
  expect(JSON.parse(row!.steps)).toEqual(full.slice(0, 10));
});

it("mỗi lần gửi chỉ tốn một dòng ghi của D1", async () => {
  const written: number[] = [];
  const spy = { ...env, DB: { prepare: (sql: string) => { const st = env.DB.prepare(sql); return { bind: (...v: unknown[]) => { const b = st.bind(...v); return { first: b.first.bind(b), run: async () => { const r = await b.run(); written.push(r.meta.rows_written); return r; } }; } }; } } } as unknown as Env;
  const s = session(full);
  for (const length of [4, 12, full.length]) await api.request("/api/insight/steps", { method: "POST", body: JSON.stringify({ ...s, steps: full.slice(0, length), age: full[length - 1]![0] }) }, spy);
  expect(written).toEqual([1, 1, 1]);
});

it("từ chối gói hỏng, gói từ trang khác, gửi quá nhanh, gói quá lớn", async () => {
  expect(await send({ id: "x" })).toBe(400);
  expect(await send(session(full), { "sec-fetch-site": "cross-site" })).toBe(403);
  expect(await send({ ...session(full), extra: "x".repeat(9000) })).toBe(413);
  allow = false;
  expect(await send(session(full))).toBe(429);
  expect(await rows()).toEqual([]);
});

it("ngày đông thì chỉ giữ 1/10 và nhân lại khi tính", async () => {
  const day = dayOf(Date.now());
  // Bảng có 1/32 số phiên bắt đầu bằng "2"
  await env.DB.prepare(`WITH RECURSIVE c(x) AS (SELECT 1 UNION ALL SELECT x + 1 FROM c WHERE x < ?1) INSERT INTO insight_sessions (day, id, started_at, weight, size, os, place, info, steps, marks)
    SELECT ?2, '2' || printf('%015d', x), 0, 1, 1, 'android', '', '{}', '[]', '{}' FROM c`).bind(Math.ceil(BUSY / 32), day).run();
  const all = Array.from({ length: 60 }, () => session(quit));
  for (const s of all) await send(s);
  const saved = (await rows()).filter((r) => r.id[0] !== "2");
  expect(saved.map((r) => r.id).sort()).toEqual(all.filter((s) => kept(s.id)).map((s) => s.id).sort());
  expect(saved.length).toBeGreaterThan(0);
  expect(saved.every((r) => r.weight === 10)).toBe(true);
  const tallies = (await get("report", KEY)).body.days[day] as unknown[][];
  expect(tallies.find((t) => t[2] === "all")![3]).toBe(saved.length * 10);
});

it("/admin: thiếu khóa thì khóa chặt, sai 5 lần thì chờ", async () => {
  expect((await get("report", KEY, "1.1.1.1", { ...env, INSIGHT_KEY: undefined })).status).toBe(503);
  expect((await get("report", "", "1.1.1.1", { ...env, INSIGHT_KEY: "" })).status).toBe(503);
  for (const path of ["report", "sessions?mark=all"]) expect((await get(path)).status).toBe(401);
  expect((await get("report", KEY)).status).toBe(200); // vào đúng thì đếm lại từ đầu
  for (let i = 1; i <= 4; i++) expect(await get("report", "sai")).toEqual({ status: 401, body: { message: `Sai khóa. Còn ${5 - i} lần thử.` } });
  expect((await get("report", "sai")).status).toBe(429);
  expect((await get("report", KEY)).status).toBe(429); // đang chờ thì khóa đúng cũng không vào, kẻo dò tiếp được
  expect((await get("report", KEY, "5.6.7.8")).status).toBe(200);
  await env.DB.prepare("UPDATE insight_guard SET last_at = last_at - 16 * 60000").run();
  expect((await get("report", KEY)).status).toBe(200);
  expect(JSON.stringify((await env.DB.prepare("SELECT * FROM insight_guard").all()).results)).not.toContain("1.2.3.4");
});

it("xem các phiên theo dấu, lọc theo máy", async () => {
  await send(session(full));
  await send(session(quit, { os: "iphone", place: "zalo" }));
  const { body } = await get(`sessions?mark=${encodeURIComponent("x:/q/:id#-1")}`, KEY);
  expect(body).toEqual([{ startedAt: expect.any(Number), os: "iphone", place: "zalo", info: expect.objectContaining({ width: 390, age: 60 }), steps: quit }]);
  expect((await get(`sessions?mark=${encodeURIComponent("x:/q/:id#-1")}&os=android`, KEY)).body).toEqual([]);
  expect((await get("sessions?mark=all&place=web", KEY)).body).toHaveLength(1);
  expect((await get(`sessions?mark=${encodeURIComponent('a") OR 1=1 --')}`, KEY)).status).toBe(400);
});

it("dữ liệu thô: cần khóa, lọc được, xem tiếp không sót không trùng", async () => {
  expect((await get("raw")).status).toBe(401);
  await send(session(full));
  await send(session(quit, { os: "iphone", place: "zalo" }));
  const [one] = (await get("raw?os=iphone", KEY)).body;
  expect(one).toMatchObject({ os: "iphone", place: "zalo", weight: 1, sends: 1, steps: quit, marks: { all: expect.any(Number) } });
  expect((await get("raw?app=quiz", KEY)).body).toHaveLength(2);
  expect((await get("raw?app=chat", KEY)).body).toEqual([]);
  for (const bad of ["after=x", `app=${encodeURIComponent('a") OR 1=1')}`]) expect((await get(`raw?${bad}`, KEY)).status).toBe(400);
  // 120 phiên, nhiều phiên trùng giờ bắt đầu và nằm ở hai ngày
  await env.DB.prepare(`WITH RECURSIVE c(x) AS (SELECT 1 UNION ALL SELECT x + 1 FROM c WHERE x < 120) INSERT INTO insight_sessions (day, id, started_at, weight, size, os, place, info, steps, marks)
    SELECT CASE WHEN x > 60 THEN ?1 ELSE ?2 END, 'z' || printf('%015d', x), CASE WHEN x > 60 THEN ?3 ELSE ?4 END, 1, 1, 'khac', '', '{}', '[]', '{}' FROM c`)
    .bind(dayOf(Date.now()), dayOf(Date.now() - DAY), Date.now(), Date.now() - DAY).run();
  const ids: string[] = [];
  for (let after = "", n = RAW_PAGE; n === RAW_PAGE;) {
    const { body } = await get(`raw?os=khac&after=${after}`, KEY);
    n = body.length;
    ids.push(...body.map((r: { id: string }) => r.id));
    after = `${body.at(-1)?.startedAt}.${body.at(-1)?.id}`;
  }
  expect(ids).toHaveLength(120);
  expect(new Set(ids).size).toBe(120);
});

it("dọn mỗi giờ: chốt số tổng của ngày cũ, xóa chi tiết sau 30 ngày, số xem được không đổi", async () => {
  const now = Date.now(), old = now - 3 * DAY;
  vi.useFakeTimers({ now: old, toFake: ["Date"] });
  await send(session(full));
  await send(session(quit, { os: "iphone" }));
  vi.setSystemTime(now);
  forgetCount();
  const before = (await get("report", KEY)).body.days[dayOf(old)];
  const clean = () => FEATURES.at(-1)!.cleanup!(env);
  await clean();
  expect((await env.DB.prepare("SELECT data FROM insight_daily WHERE day = ?").bind(dayOf(old)).first<{ data: string }>())!.data).toBe(JSON.stringify(before));
  expect(await rows()).toHaveLength(2);
  expect((await get("report", KEY)).body.days[dayOf(old)]).toEqual(before);
  vi.setSystemTime(now + 28 * DAY);
  await clean();
  expect(await rows()).toEqual([]);
  expect(await env.DB.prepare("SELECT 1 FROM insight_daily WHERE day = ?").bind(dayOf(old)).first()).toBeTruthy();
  vi.useRealTimers();
});

it("trang /admin không cho máy tìm kiếm ghi", async () => {
  const res = await worker.fetch(new Request("https://x.vn/admin") as never, { ...env, ASSETS: { fetch: async () => new Response("<html>") } } as unknown as Env, {} as ExecutionContext);
  expect(res.headers.get("x-robots-tag")).toContain("noindex");
});
