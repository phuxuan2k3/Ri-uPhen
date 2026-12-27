import { readdirSync, readFileSync } from "node:fs";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { getPlatformProxy } from "wrangler";
import { api } from "../../../worker/api.ts";
import { cleanup } from "../api/routes.ts";
import { LIMITS, type BoxView } from "../shared.ts";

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
beforeEach(() => env.DB.batch(["ask_boxes", "ask_questions"].map((t) => env.DB.prepare(`DELETE FROM ${t}`))));
afterAll(() => dispose());

const request = (method: string, path: string, data?: unknown, token?: string) => api.request(`/api${path}`, {
  method,
  headers: { "Content-Type": "application/json", ...(token && { "x-owner-token": token }) },
  body: data === undefined ? undefined : JSON.stringify(data),
}, env, ctx);
async function call(method: string, path: string, data?: unknown, token?: string) {
  const res = await request(method, path, data, token);
  return { status: res.status, body: (await res.json()) as any };
}
const key = (letter: string) => letter.repeat(32);
const NA = key("a"), TI = key("b"), BO = key("c");
const photo = (size = 500, head = [0xff, 0xd8, 0xff]) => Buffer.from([...head, ...new Array(size).fill(1)]).toString("base64");

const create = async () => (await call("POST", "/ask/boxes", { name: "Bơ" })).body as { id: string; token: string };
const send = (box: string, sender: string, data: object = { text: "Crush ai đó?" }) => call("POST", "/ask/questions", { box, ...data }, sender);
const view = async (box: string, token: string) => (await call("GET", `/ask/boxes/${box}`, undefined, token)).body as BoxView;
const media = async (id: string, token?: string) => (await request("GET", `/ask/questions/${id}/media`, undefined, token)).status;

describe("Hỏi Lén", () => {
  it("câu chưa trả lời chỉ chủ hộp và người hỏi thấy, trả lời xong thì công khai", async () => {
    const box = await create();
    expect((await send(box.id, NA, { text: "Ăn gì chưa", photo: photo() })).status).toBe(201);
    const owner = await view(box.id, box.token);
    expect(owner).toMatchObject({ owner: true, waiting: [{ text: "Ăn gì chưa", media: "photo" }] });
    expect((await view(box.id, NA)).waiting).toHaveLength(1);
    expect(await view(box.id, TI)).toMatchObject({ owner: false, waiting: [], answered: [] });
    const id = owner.waiting[0]!.id;
    for (const who of [undefined, NA, TI]) expect(await media(id, who)).toBe(404);
    expect(await media(id, box.token)).toBe(200);
    expect((await call("PUT", `/ask/questions/${id}/answer`, { answer: "Rồi" }, NA)).status).toBe(404);
    expect((await call("PUT", `/ask/questions/${id}/answer`, { answer: "Rồi" }, box.token)).status).toBe(200);
    expect((await view(box.id, TI)).answered).toMatchObject([{ answer: "Rồi" }]);
    expect(await media(id)).toBe(200);
    expect(JSON.stringify(await view(box.id, box.token))).not.toContain(NA);
  });

  it("chỉ nhận đúng loại file, đúng cỡ, không link không số điện thoại", async () => {
    const box = await create();
    expect((await send(box.id, NA, { photo: photo(500, [1, 2, 3]) })).status).toBe(400);
    expect((await send(box.id, NA, { photo: photo(LIMITS.photoBytes) })).status).toBe(400);
    expect((await send(box.id, NA, { audio: photo(500, [0x3c, 0x68, 0x74]) })).status).toBe(400);
    expect((await send(box.id, NA, { audio: photo(500, [0, 0, 0, 0x20, ...Buffer.from("ftyp")]) })).status).toBe(201);
    expect((await send(box.id, NA, { photo: photo(), audio: photo() })).status).toBe(400); // ghi âm giả thì hỏng cả câu
    expect((await send(box.id, NA, { text: "" })).status).toBe(400);
    expect((await send(box.id, NA, { text: "gọi 0901 234 567" })).status).toBe(400);
    expect((await send(box.id, NA, { text: "vào abc.com đi" })).status).toBe(400);
    expect((await send("khongco2", NA)).status).toBe(404);
    expect((await send(box.id, "ngan")).status).toBe(400);
  });

  it("kèm cả ảnh lẫn ghi âm, tải riêng từng thứ", async () => {
    const box = await create();
    const sound = photo(700, [0x1a, 0x45, 0xdf, 0xa3]);
    expect((await send(box.id, NA, { photo: photo(LIMITS.photoBytes - 10), audio: photo(LIMITS.audioBytes - 10, [0x1a, 0x45, 0xdf, 0xa3]) })).status).toBe(201);
    await env.DB.prepare("DELETE FROM ask_questions").run();
    await send(box.id, NA, { photo: photo(), audio: sound });
    const [q] = (await view(box.id, box.token)).waiting;
    expect(q!.media).toBe("both");
    const type = async (kind: string) => (await request("GET", `/ask/questions/${q!.id}/media?kind=${kind}`, undefined, box.token)).headers.get("content-type");
    expect(await type("photo")).toBe("image/jpeg");
    expect(await type("audio")).toBe("audio/webm");
  });

  it("một máy 20 câu một ngày, máy khác vẫn gửi được", async () => {
    const box = await create();
    for (let i = 0; i < LIMITS.perSender; i++) expect((await send(box.id, NA)).status).toBe(201);
    expect((await send(box.id, NA)).status).toBe(429);
    expect((await send(box.id, TI)).status).toBe(201);
  });

  it("chặn: xóa câu đang chờ, gửi tiếp thì không tới", async () => {
    const box = await create();
    await send(box.id, NA);
    await send(box.id, NA);
    await send(box.id, TI);
    const [ti, na] = (await view(box.id, box.token)).waiting;
    expect((await call("POST", `/ask/questions/${na!.id}/block`, undefined, NA)).status).toBe(404);
    expect((await call("POST", `/ask/questions/${na!.id}/block`, undefined, box.token)).status).toBe(200);
    expect((await view(box.id, box.token)).waiting.map((q) => q.id)).toEqual([ti!.id]);
    expect((await send(box.id, NA)).status).toBe(201);
    expect((await view(box.id, box.token)).waiting).toHaveLength(1);
  });

  it("3 máy báo cáo thì ẩn khỏi người khác", async () => {
    const box = await create();
    await send(box.id, NA, { photo: photo() });
    const id = (await view(box.id, box.token)).waiting[0]!.id;
    await call("PUT", `/ask/questions/${id}/answer`, { answer: "Ừ" }, box.token);
    for (const who of [NA, NA, TI]) await call("POST", `/ask/questions/${id}/report`, undefined, who);
    expect((await view(box.id, BO)).answered).toHaveLength(1);
    await call("POST", `/ask/questions/${id}/report`, undefined, BO);
    expect((await view(box.id, BO)).answered).toHaveLength(0);
    expect(await media(id, BO)).toBe(404);
    expect((await view(box.id, box.token)).answered).toMatchObject([{ hidden: true }]);
  });

  it("hộp tin đếm câu mới, mã sai thì không thấy gì", async () => {
    const box = await create();
    await send(box.id, NA);
    const ask = async (token: string, since = 0) => (await call("POST", "/ask/inbox", { boxes: [{ id: box.id, token, since }] })).body;
    expect(await ask(box.token)).toMatchObject({ fresh: { [box.id]: 1 }, alive: [box.id] });
    expect((await ask(box.token, Date.now() + 1000)).fresh).toEqual({});
    expect(await ask(NA)).toMatchObject({ items: [], alive: [] });
  });

  it("dọn: câu quá 14 ngày, hộp vắng quá 30 ngày", async () => {
    const box = await create();
    await send(box.id, NA);
    await env.DB.prepare("UPDATE ask_questions SET created_at = created_at - ?").bind(15 * 86_400_000).run();
    await cleanup(env);
    expect((await view(box.id, box.token)).waiting).toHaveLength(0);
    await env.DB.prepare("UPDATE ask_boxes SET active_at = active_at - ?").bind(31 * 86_400_000).run();
    await cleanup(env);
    expect((await call("GET", `/ask/boxes/${box.id}`)).status).toBe(404);
  });
});

it("người hỏi thấy tin khi được trả lời, máy khác thì không", async () => {
  const box = await create();
  await send(box.id, NA);
  const answers = async (who: string) => (await call("POST", "/ask/answers", { boxes: [box.id] }, who)).body.items;
  expect(await answers(NA)).toEqual([]);
  const id = (await view(box.id, box.token)).waiting[0]!.id;
  await call("PUT", `/ask/questions/${id}/answer`, { answer: "Có nha" }, box.token);
  expect(await answers(NA)).toMatchObject([{ box: box.id, name: "Bơ", answer: "Có nha" }]);
  expect(await answers(TI)).toEqual([]);
  const sub = (who: string) => call("POST", `/ask/boxes/${box.id}/push/sender`, { endpoint: "https://fcm.googleapis.com/fcm/send/x" }, who);
  expect((await sub(NA)).body).toEqual({ ok: true });
  expect((await sub(TI)).body).toEqual({ ok: false });
});

it("chủ đề không bắt buộc, có thì hiện cho người hỏi", async () => {
  const made = (await call("POST", "/ask/boxes", { name: "Bơ", topic: "  Người yêu cũ  " })).body as { id: string };
  expect(await view(made.id, "z".repeat(32))).toMatchObject({ topic: "Người yêu cũ" });
  expect((await view((await create()).id, "z".repeat(32))).topic).toBe("");
  expect((await call("POST", "/ask/boxes", { name: "Bơ", topic: "x".repeat(61) })).status).toBe(400);
});
