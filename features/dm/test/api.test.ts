import { readdirSync, readFileSync } from "node:fs";
import { afterAll, beforeAll, expect, it } from "vitest";
import { getPlatformProxy } from "wrangler";
import { api } from "../../../worker/api.ts";

let env: Env;
let dispose: () => Promise<void>;
const ctx = { waitUntil() {}, passThroughOnException() {} } as unknown as ExecutionContext;

beforeAll(async () => {
  const proxy = await getPlatformProxy<Env>({ persist: false, remoteBindings: false });
  dispose = proxy.dispose;
  env = { ...proxy.env, WRITE_LIMIT: { limit: async () => ({ success: true }) } as unknown as Env["WRITE_LIMIT"] };
  const sql = readdirSync("migrations").sort().map((f) => readFileSync(`migrations/${f}`, "utf8")).join("\n").replace(/--.*$/gm, "");
  await env.DB.batch(sql.split(";").filter((s) => s.trim()).map((s) => env.DB.prepare(s)));
});
afterAll(() => dispose());

async function call(method: string, path: string, key: string, data?: unknown) {
  const res = await api.request(`/api${path}`, {
    method, headers: { "Content-Type": "application/json", "x-owner-token": key },
    body: data === undefined ? undefined : JSON.stringify(data),
  }, env, ctx);
  return { status: res.status, body: (await res.json().catch(() => null)) as any };
}
const A = "a".repeat(32), B = "b".repeat(32), C = "c".repeat(32);
const join = async (key: string, name: string) => (await call("POST", "/me", key, { name })).body.id as string;

it("hai người nhắn nhau, người thứ ba không đọc được, chặn thì tin không tới", async () => {
  const a = await join(A, "Bơ"), b = await join(B, "Na");
  await join(C, "Ti");
  // Người lạ gửi được 3 tin, đồng ý rồi mới nhắn thêm
  for (const text of ["một", "hai", "ba"]) expect((await call("POST", `/dm/with/${b}`, A, { text })).status).toBe(201);
  expect((await call("POST", `/dm/with/${b}`, A, { text: "bốn" })).status).toBe(429);
  expect((await call("GET", `/dm/with/${a}`, B)).body).toMatchObject({ state: "asked" });
  expect((await call("POST", `/dm/with/${a}`, B, { text: "trả lời luôn" })).status).toBe(409);
  expect((await call("POST", "/dm/inbox", B, {})).body.items).toMatchObject([{ from: a, kind: "request", text: "ba" }]);
  expect((await call("POST", "/dm/inbox", B, {})).body.items).toHaveLength(1);
  // Từ chối thì tin bị bỏ, gửi lại tính từ đầu
  expect((await call("PUT", `/dm/requests/${a}`, B, { accept: false })).status).toBe(200);
  expect((await call("GET", `/dm/with/${a}`, B)).body).toMatchObject({ state: "none", messages: [] });
  expect((await call("POST", `/dm/with/${b}`, A, { text: "ê" })).status).toBe(201);
  expect((await call("PUT", `/dm/requests/${a}`, B, { accept: true })).status).toBe(200);
  expect((await call("GET", `/dm/with/${a}`, B)).body).toMatchObject({ them: { id: a, name: "Bơ" }, messages: [{ text: "ê", mine: false }] });
  expect((await call("GET", `/dm/with/${a}`, C)).body.messages).toEqual([]);
  expect((await call("GET", "/dm/threads", A)).body.threads).toMatchObject([{ id: b, text: "ê", mine: true }]);
  expect((await call("POST", "/dm/inbox", B, {})).body.items).toMatchObject([{ from: a, name: "Bơ" }]);
  expect((await call("GET", "/dm/threads", "z".repeat(32))).status).toBe(401);
  await call("PUT", `/dm/blocks/${a}`, B, { on: true });
  expect((await call("POST", `/dm/with/${b}`, A, { text: "alo" })).status).toBe(201);
  expect((await call("GET", `/dm/with/${a}`, B)).body.messages).toHaveLength(1);
  expect((await call("POST", "/dm/inbox", B, {})).body.items).toEqual([]);
  expect((await call("POST", `/dm/with/${a}`, A, { text: "tự nhắn" })).status).toBe(404);
});

it("ảnh đại diện chỉ nhận JPEG nhỏ, đúng máy mới đổi được", async () => {
  await join(A, "Bơ");
  const jpeg = (size: number, first = 0xff) => Buffer.from([first, 0xd8, 0xff, ...new Array(size).fill(1)]).toString("base64");
  expect((await call("PUT", "/me/avatar", A, { data: jpeg(500, 1) })).status).toBe(400);
  expect((await call("PUT", "/me/avatar", A, { data: jpeg(41 * 1024) })).status).toBe(400);
  expect((await call("PUT", "/me/avatar", "y".repeat(32), { data: jpeg(500) })).status).toBe(404);
  const saved = (await call("PUT", "/me/avatar", A, { data: jpeg(500) })).body;
  const res = await api.request(`/api/me/avatar/${saved.id}`, {}, env, ctx);
  expect(res.headers.get("content-type")).toBe("image/jpeg");
});

it("ảnh, ghi âm: nhận DM rồi mới gửi, chỉ hai người lấy được", async () => {
  await env.DB.batch(["dm_messages", "dm_links", "dm_blocks"].map((t) => env.DB.prepare(`DELETE FROM ${t}`)));
  const a = await join(A, "Bơ"), b = await join(B, "Na");
  await join(C, "Ti");
  const photo = Buffer.from([0xff, 0xd8, 0xff, ...new Array(500).fill(1)]).toString("base64");
  await call("POST", `/dm/with/${b}`, A, { text: "ê" });
  expect((await call("POST", "/dm/media", A, { to: b, photo })).status).toBe(409);
  await call("PUT", `/dm/requests/${a}`, B, { accept: true });
  expect((await call("POST", "/dm/media", A, { to: b, photo: Buffer.from("chữ thường".repeat(30)).toString("base64") })).status).toBe(400);
  expect((await call("POST", "/dm/media", A, { to: b, photo })).status).toBe(201);
  const sent = (await call("GET", `/dm/with/${a}`, B)).body.messages.at(-1);
  expect(sent).toMatchObject({ media: "photo", text: "", mine: false });
  expect((await call("POST", "/dm/inbox", B, {})).body.items).toMatchObject([{ text: "Gửi một ảnh" }]);
  const get = (key: string) => api.request(`/api/dm/media/${sent.id}`, { headers: { "x-owner-token": key } }, env, ctx);
  const res = await get(B);
  expect([res.status, res.headers.get("content-type"), (await res.arrayBuffer()).byteLength]).toEqual([200, "image/jpeg", 503]);
  expect((await get(C)).status).toBe(404);
});

it("cảm xúc: hai người thả được, người ngoài thì không", async () => {
  await env.DB.batch(["dm_messages", "dm_links", "dm_blocks"].map((t) => env.DB.prepare(`DELETE FROM ${t}`)));
  const a = await join(A, "Bơ"), b = await join(B, "Na");
  await join(C, "Ti");
  await call("POST", `/dm/with/${b}`, A, { text: "ê" });
  const first = async (key: string, other: string) => (await call("GET", `/dm/with/${other}`, key)).body.messages[0];
  const { id } = await first(A, b);
  expect((await call("PUT", `/dm/react/${id}`, B, { r: 1 })).status).toBe(404); // chưa đồng ý
  await call("PUT", `/dm/requests/${a}`, B, { accept: true });
  expect((await call("PUT", `/dm/react/${id}`, B, { r: 1 })).status).toBe(200);
  expect((await call("PUT", `/dm/react/${id}`, A, { r: 1 })).status).toBe(200);
  expect(await first(A, b)).toMatchObject({ reacts: [0, 2, 0, 0, 0], my: 1, their: 1 });
  expect((await call("PUT", `/dm/react/${id}`, A, { r: -1 })).status).toBe(200);
  expect(await first(B, a)).toMatchObject({ reacts: [0, 1, 0, 0, 0], my: 1, their: -1 });
  expect((await call("PUT", `/dm/react/${id}`, C, { r: 2 })).status).toBe(404);
  expect((await call("PUT", `/dm/react/${id}`, A, { r: 9 })).status).toBe(400);
});

it("trả lời một tin: trích đúng tin trong cuộc nhắn của mình", async () => {
  await env.DB.batch(["dm_messages", "dm_links", "dm_blocks"].map((t) => env.DB.prepare(`DELETE FROM ${t}`)));
  const a = await join(A, "Bơ"), b = await join(B, "Na"), c = await join(C, "Ti");
  await call("POST", `/dm/with/${b}`, A, { text: "gốc" });
  await call("PUT", `/dm/requests/${a}`, B, { accept: true });
  const { id } = (await call("GET", `/dm/with/${a}`, B)).body.messages[0];
  await call("POST", `/dm/with/${a}`, B, { text: "đáp", reply: id });
  expect((await call("GET", `/dm/with/${b}`, A)).body.messages[1]).toMatchObject({ text: "đáp", reply: { mine: true, text: "gốc" } });
  await call("POST", `/dm/with/${b}`, C, { text: "trộm", reply: id }); // tin của cặp khác thì không trích được
  expect((await call("GET", `/dm/with/${c}`, B)).body.messages[0].reply).toBeUndefined();
});
