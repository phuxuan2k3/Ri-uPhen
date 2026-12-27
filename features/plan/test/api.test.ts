import { readdirSync, readFileSync } from "node:fs";
import { afterAll, afterEach, beforeAll, expect, it, vi } from "vitest";
import { getPlatformProxy } from "wrangler";
import { api } from "../../../worker/api.ts";
import worker from "../../../worker/index.ts";
import type { PlanView } from "../shared.ts";

const HOUR = 3_600_000, DAY = 24 * HOUR;
let env: Env;
let dispose: () => Promise<void>;
const background: Promise<unknown>[] = [];
const ctx = { waitUntil: (p: Promise<unknown>) => void background.push(p), passThroughOnException() {} } as unknown as ExecutionContext;

beforeAll(async () => {
  const proxy = await getPlatformProxy<Env>({ persist: false, remoteBindings: false });
  dispose = proxy.dispose;
  env = { ...proxy.env, WRITE_LIMIT: { limit: async () => ({ success: true }) } as unknown as Env["WRITE_LIMIT"] };
  const sql = readdirSync("migrations").sort().map((f) => readFileSync(`migrations/${f}`, "utf8")).join("\n").replace(/--.*$/gm, "");
  await env.DB.batch(sql.split(";").filter((s) => s.trim()).map((s) => env.DB.prepare(s)));
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });
afterAll(() => dispose());

async function call(method: string, path: string, data?: unknown, token?: string) {
  const res = await api.request(`/api${path}`, {
    method,
    headers: { "Content-Type": "application/json", ...(token && { "x-owner-token": token }) },
    body: data === undefined ? undefined : JSON.stringify(data),
  }, env, ctx);
  return { status: res.status, body: (await res.json()) as any };
}
/** Chỉ giả đồng hồ, không giả setTimeout, kẻo cơ sở dữ liệu đứng chờ. */
const travel = (to: number) => { vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(to); };
const key = (letter: string) => letter.repeat(32);

async function create(extra = {}) {
  const now = Date.now();
  const times = [now + DAY, now + 2 * DAY, now + 3 * DAY];
  const { status, body } = await call("POST", "/plans", { name: "Bơ", title: "Nhậu nhẹ", times, places: ["Quán ốc", "Bờ kè"], closeAt: now + 20 * HOUR, ...extra });
  expect(status).toBe(201);
  return { ...(body as { id: string; token: string }), now, times };
}
const view = async (id: string, token?: string) => (await call("GET", `/plans/${id}`, undefined, token)).body as PlanView;
const vote = (id: string, token: string, data = {}) => call("PUT", `/plans/${id}/vote`, { name: "Na", answer: "go", times: [1], places: [1], ...data }, token);

it("tạo kèo: người rủ có sẵn một phiếu Đi, không lộ mã", async () => {
  const { id, token, times } = await create();
  const seen = await view(id);
  expect(seen).toMatchObject({ title: "Nhậu nhẹ", host: "Bơ", times, places: ["Quán ốc", "Bờ kè"], decided: null, me: null, owner: false, votes: [{ name: "Bơ", answer: "go", times: [0, 1, 2], places: [0, 1] }] });
  expect(JSON.stringify(seen)).not.toMatch(/hash|token/);
  expect(await view(id, token)).toMatchObject({ owner: true, me: seen.votes[0]!.id });
  expect((await call("POST", "/plans", { name: "Bơ" })).status).toBe(400);
});

it("mỗi máy một phiếu, sửa được phiếu mình, không sửa được phiếu người khác", async () => {
  const { id, token } = await create();
  expect((await vote(id, key("a"))).status).toBe(200);
  expect((await vote(id, key("b"), { name: "Tí", answer: "maybe", times: [0] })).status).toBe(200);
  const before = await view(id, key("a"));
  const [host, na, ti] = before.votes;
  expect(before.me).toBe(na!.id);

  expect((await vote(id, key("a"), { answer: "no", reason: "Hết tiền" })).status).toBe(200); // gửi lại là sửa
  const after = await view(id, key("b"));
  expect(after.votes).toEqual([host, { ...na, answer: "no", times: [], places: [], reason: "Hết tiền" }, ti]);

  // Mã phiếu của người khác không đoán được qua số phiếu, tên trùng cũng không đè lên nhau
  expect((await vote(id, key("c"), { name: "Tí", id: ti!.id, me: ti!.id })).status).toBe(200);
  const last = await view(id);
  expect(last.votes).toHaveLength(4);
  expect(last.votes[2]).toEqual(ti);
  for (const bad of [undefined, "", "ngan", "A".repeat(32)]) expect((await vote(id, bad as string)).status).toBe(400);
  expect((await vote(id, token, { name: "Bơ", times: [2] })).status).toBe(200); // người tạo sửa phiếu mình, không thành phiếu mới
  expect((await view(id)).votes).toHaveLength(4);
});

it("chỉ người tạo mới chốt, điểm danh, đăng ký chuông", async () => {
  const { id, times } = await create();
  const other = await create();
  await vote(id, key("a"));
  for (const bad of [undefined, key("a"), other.token]) {
    expect((await call("PUT", `/plans/${id}/decision`, { time: 0, place: 0 }, bad)).status).toBe(404);
    expect((await call("PUT", `/plans/${id}/attendance`, { absent: [] }, bad)).status).toBe(404);
  }
  for (const bad of [undefined, other.token, key("z")]) expect((await call("POST", `/plans/${id}/push`, { endpoint: "https://fcm.googleapis.com/x" }, bad)).status).toBe(404); // người chưa trả lời
  expect((await view(id)).decided).toBeNull();
  expect(times).toHaveLength(3);
});

it("đủ 30 người thì thôi, người đã trả lời vẫn sửa được", async () => {
  const { id } = await create();
  const keys = Array.from({ length: 29 }, (_, i) => `x${String(i).padStart(31, "0")}`);
  const all = await Promise.all(keys.map((k) => vote(id, k)));
  expect(all.every((r) => r.status === 200)).toBe(true);
  const extra = await vote(id, key("z"));
  expect(extra).toMatchObject({ status: 409, body: { message: "Kèo đủ 30 người rồi" } });
  expect((await vote(id, keys[0]!, { answer: "maybe" })).status).toBe(200);
  expect((await view(id)).votes).toHaveLength(30);
});

it("tới hạn thì tự chốt khi đọc và khóa phiếu, không cần ai mở trang trước đó", async () => {
  const { id, now } = await create();
  await vote(id, key("a"), { times: [1], places: [1] });
  await vote(id, key("b"), { name: "Tí", answer: "maybe", times: [1, 2], places: [] });
  travel(now + 20 * HOUR - 1000);
  expect((await view(id)).decided).toBeNull();
  travel(now + 20 * HOUR + 1000);
  expect((await view(id)).decided).toEqual({ time: 1, place: 1, auto: true });
  expect((await vote(id, key("a"), { times: [0] })).status).toBe(409);
  expect((await vote(id, key("c"))).status).toBe(409);
  expect((await view(id)).votes).toHaveLength(3);
});

it("người tạo chốt sớm và đổi được, kèo đã chốt thì khóa phiếu", async () => {
  const { id, token, now } = await create();
  const pick = (data: object) => call("PUT", `/plans/${id}/decision`, data, token);
  for (const bad of [{}, { time: 3, place: 0 }, { time: 0 }, { time: 0, place: 2 }, { time: "0", place: 0 }, { time: 0.5, place: 0 }]) expect((await pick(bad)).status).toBe(400);
  expect((await pick({ time: 2, place: 0 })).status).toBe(200);
  expect((await view(id)).decided).toEqual({ time: 2, place: 0, auto: false });
  expect((await vote(id, key("a"))).status).toBe(409);
  expect((await pick({ time: 1, place: 1 })).status).toBe(200);
  expect((await view(id)).decided).toEqual({ time: 1, place: 1, auto: false });
  travel(now + 30 * HOUR);
  expect((await pick({ time: 0, place: 1 })).status).toBe(400); // giờ đã qua

  const noPlace = await create({ places: [] });
  expect((await call("PUT", `/plans/${noPlace.id}/decision`, { time: 0, place: 4 }, noPlace.token)).status).toBe(200);
  expect((await view(noPlace.id)).decided).toEqual({ time: 0, place: null, auto: false });
});

it("điểm danh: chỉ sau giờ hẹn, chỉ người chọn Đi đúng giờ đó", async () => {
  const { id, token, now, times } = await create();
  await vote(id, key("a"));
  await vote(id, key("b"), { name: "Tí", times: [0] }); // kẹt giờ đã chốt
  await vote(id, key("c"), { name: "Tèo", answer: "maybe" });
  await call("PUT", `/plans/${id}/decision`, { time: 1, place: 0 }, token);
  const { votes: [host, na, ti, teo] } = await view(id);
  const roll = (absent: unknown) => call("PUT", `/plans/${id}/attendance`, { absent }, token);
  expect((await roll([na!.id])).status).toBe(409);
  travel(times[1]! + 1000);
  for (const bad of [[ti!.id], [teo!.id], [999_999], "x", undefined]) expect((await roll(bad)).status).toBe(400);
  expect((await roll([na!.id])).status).toBe(200);
  const present = async () => (await view(id)).votes.map((v) => v.present);
  expect(await present()).toEqual([true, false, null, null]);
  expect((await roll([])).status).toBe(200); // điểm danh nhầm thì làm lại
  expect(await present()).toEqual([true, true, null, null]);
  await call("PUT", `/plans/${id}/decision`, { time: 2, place: 0 }, token); // dời giờ thì bỏ điểm danh cũ
  expect(await present()).toEqual([null, null, null, null]);
  expect(host!.name).toBe("Bơ");
  expect(now).toBeLessThan(times[0]!);
});

it("tự xóa 3 ngày sau giờ hẹn thật, kèm phiếu và địa chỉ chuông", async () => {
  const early = await create(), late = await create(), picked = await create();
  await vote(early.id, key("a"), { times: [0] }); // tự chốt mốc sớm nhất
  await vote(late.id, key("a"), { times: [2] });
  await vote(late.id, key("b"), { times: [2] });
  await call("PUT", `/plans/${picked.id}/decision`, { time: 1, place: 0 }, picked.token);
  await call("POST", `/plans/${early.id}/push`, { endpoint: "https://fcm.googleapis.com/fcm/send/abc" }, early.token);
  const count = async (id: string) => (await env.DB.prepare("SELECT (SELECT COUNT(*) FROM plan_plans WHERE id = ?1) + (SELECT COUNT(*) FROM plan_votes WHERE plan_id = ?1) + (SELECT COUNT(*) FROM plan_push_subs WHERE plan_id = ?1) AS n").bind(id).first<{ n: number }>())!.n;
  const alive = async (p: { id: string }) => (await call("GET", `/plans/${p.id}`)).status === 200;
  const sweep = () => worker.scheduled!({} as ScheduledController, env);

  travel(early.times[0]! + 3 * DAY - 10_000);
  await sweep();
  expect([await alive(early), await alive(late), await alive(picked)]).toEqual([true, true, true]);
  travel(early.times[0]! + 3 * DAY + 10_000);
  expect([await alive(early), await alive(late), await alive(picked)]).toEqual([false, true, true]); // hết hạn là ẩn ngay, chưa cần dọn
  await sweep();
  expect(await count(early.id)).toBe(0);
  expect(await count(late.id)).toBeGreaterThan(0);
  travel(picked.times[1]! + 3 * DAY + 10_000);
  await sweep();
  expect([await count(picked.id), await alive(late)]).toEqual([0, true]);
  travel(late.times[2]! + 3 * DAY + 10_000);
  await sweep();
  expect(await count(late.id)).toBe(0);
});

it("hộp tin: chỉ người tạo thấy ai trả lời, không báo phiếu của chính mình", async () => {
  const { id, token, now } = await create();
  const inbox = async (since: number, k = token) => (await call("POST", "/plans/inbox", { plans: [{ id, token: k, since }] })).body;
  expect(await inbox(0)).toMatchObject({ fresh: {}, items: [], alive: [id] });
  await vote(id, key("a"), { answer: "no", reason: "Quên lý do rồi" });
  expect(await inbox(0)).toMatchObject({ fresh: { [id]: 1 }, items: [{ plan: id, title: "Nhậu nhẹ", name: "Na", answer: "no", reason: "Quên lý do rồi" }] });
  expect(await inbox(Date.now() + 1)).toMatchObject({ fresh: {}, items: [{ name: "Na" }] });
  for (const bad of [key("a"), "sai"]) expect(await inbox(0, bad)).toMatchObject({ fresh: {}, items: [], alive: [] });
  expect((await call("POST", "/plans/inbox", { plans: [null, 5, {}] })).body.alive).toEqual([]);
  expect((await call("POST", "/plans/inbox", {})).status).toBe(200);
  expect(now).toBeGreaterThan(0);
});

it("chuông: người khác trả lời thì báo máy người tạo, địa chỉ chết thì xóa", async () => {
  const pair = (await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"])) as CryptoKeyPair;
  Object.assign(env, { VAPID_PRIVATE_KEY: JSON.stringify(await crypto.subtle.exportKey("jwk", pair.privateKey)) });
  const { id, token } = await create();
  const live = "https://fcm.googleapis.com/fcm/send/live", dead = "https://web.push.apple.com/dead";
  expect((await call("POST", `/plans/${id}/push`, { endpoint: "https://evil.example/x" }, token)).status).toBe(400);
  for (const endpoint of [live, live, dead]) expect((await call("POST", `/plans/${id}/push`, { endpoint }, token)).status).toBe(201);
  const sent: string[] = [];
  vi.stubGlobal("fetch", async (url: string) => { sent.push(url); return new Response(null, { status: url === dead ? 410 : 201 }); });
  await vote(id, token, { name: "Bơ" });
  await Promise.all(background.splice(0));
  expect(sent).toEqual([]);
  await vote(id, key("a"));
  await Promise.all(background.splice(0));
  expect(sent.sort()).toEqual([live, dead].sort());
  const { results } = await env.DB.prepare("SELECT endpoint FROM plan_push_subs WHERE plan_id = ?").bind(id).all();
  expect(results).toEqual([{ endpoint: live }]);
});

it("nhắc trước giờ hẹn: người tạo và ai không xù, mỗi giờ hẹn một lần", async () => {
  const pair = (await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"])) as CryptoKeyPair;
  Object.assign(env, { VAPID_PRIVATE_KEY: JSON.stringify(await crypto.subtle.exportKey("jwk", pair.privateKey)) });
  const { id, token, times } = await create();
  await vote(id, key("a"), { times: [0] });
  await vote(id, key("b"), { answer: "no" });
  const at = (name: string) => `https://fcm.googleapis.com/fcm/send/${name}`;
  for (const [who, k] of [["chu", token], ["di", key("a")], ["xu", key("b")]] as const) expect((await call("POST", `/plans/${id}/push`, { endpoint: at(who) }, k)).status).toBe(201);
  expect((await call("POST", `/plans/${id}/push`, { endpoint: at("la") }, key("z"))).status).toBe(404);
  const sent: string[] = [];
  vi.stubGlobal("fetch", async (url: string) => { sent.push(url); return new Response(null, { status: 201 }); });
  const sweep = async () => { sent.length = 0; await worker.scheduled!({} as ScheduledController, env); return sent.filter((u) => /(chu|di|xu)$/.test(u)).sort(); };
  const soon = async (k: string) => (await call("POST", "/plans/inbox", { joined: [{ id, token: k, since: 0 }] })).body;

  expect(await sweep()).toEqual([]); // chưa chốt
  await call("PUT", `/plans/${id}/decision`, { time: 0, place: 0 }, token);
  expect(await sweep()).toEqual([]); // còn xa giờ
  travel(times[0]! - 2 * HOUR);
  expect(await sweep()).toEqual([at("chu"), at("di")]);
  expect(await sweep()).toEqual([]);
  expect(await soon(key("a"))).toMatchObject({ fresh: { [id]: 1 }, soon: [{ plan: id, title: "Nhậu nhẹ", place: "Quán ốc" }] });
  for (const k of [key("b"), key("z")]) expect((await soon(k)).soon).toEqual([]);
});
