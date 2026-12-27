import { readdirSync, readFileSync } from "node:fs";
import { afterAll, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { getPlatformProxy } from "wrangler";
import worker from "../../../worker/index.ts";
import { api } from "../../../worker/api.ts";

let env: Env;
let dispose: () => Promise<void>;
let allowWrites = true;
let runAi: (model: string) => Promise<unknown> = async () => { throw new Error("chưa giả lập"); };
const background: Promise<unknown>[] = [];
const ctx = { waitUntil: (p: Promise<unknown>) => void background.push(p), passThroughOnException() {} } as unknown as ExecutionContext;

beforeAll(async () => {
  const proxy = await getPlatformProxy<Env>({ persist: false, remoteBindings: false });
  dispose = proxy.dispose;
  env = { ...proxy.env, WRITE_LIMIT: { limit: async () => ({ success: allowWrites }) } as unknown as Env["WRITE_LIMIT"], IMAGE_LIMIT: { limit: async () => ({ success: allowWrites }) } as unknown as Env["IMAGE_LIMIT"], AI: { run: (model: string) => runAi(model) } as unknown as Env["AI"] };
  const sql = readdirSync("migrations").sort().map((f) => readFileSync(`migrations/${f}`, "utf8")).join("\n").replace(/--.*$/gm, "");
  await env.DB.batch(sql.split(";").filter((s) => s.trim()).map((s) => env.DB.prepare(s)));
});
beforeEach(() => void (allowWrites = true));
afterAll(() => dispose());

const questions = [0, 1, 2].map((correct) => ({ text: `Câu ${correct}`, options: ["A", "B", "C"], correct }));
const input = { name: "Bơ", kind: "friends", questions };

async function call(method: string, path: string, data?: unknown, token?: string) {
  const res = await api.request(`/api${path}`, {
    method,
    headers: { "Content-Type": "application/json", ...(token && { "x-owner-token": token }) },
    body: data === undefined ? undefined : JSON.stringify(data),
  }, env, ctx);
  return { status: res.status, body: (await res.json()) as any };
}
const create = async (extra = {}) => (await call("POST", "/quizzes", { ...input, ...extra })).body as { id: string; token: string };

it("không lộ đáp án trước khi nộp bài", async () => {
  const { id } = await create();
  const { status, body } = await call("GET", `/quizzes/${id}`);
  expect(status).toBe(200);
  expect(body.questions).toHaveLength(3);
  expect(JSON.stringify(body)).not.toMatch(/correct|owner|hash/);
});

it("chấm điểm ở server và hiện trên bảng điểm", async () => {
  const { id, token } = await create();
  const played = await call("POST", `/quizzes/${id}/attempts`, { name: "Na", version: 1, answers: [0, 1, 0], score: 3 });
  expect(played).toEqual({ status: 201, body: { token: expect.any(String), score: 2, total: 3, correct: [0, 1, 2] } });
  const { body } = await call("GET", `/quizzes/${id}/manage`, undefined, token);
  expect(body.attempts).toMatchObject([{ name: "Na", score: 2 }]);
});

it("chỉ người có mã mới xem, sửa, xóa được", async () => {
  const { id, token } = await create();
  for (const bad of [undefined, "sai"]) {
    expect((await call("GET", `/quizzes/${id}/manage`, undefined, bad)).status).toBe(404);
    expect((await call("PUT", `/quizzes/${id}`, input, bad)).status).toBe(404);
    expect((await call("DELETE", `/quizzes/${id}`, undefined, bad)).status).toBe(404);
  }
  expect((await call("DELETE", `/quizzes/${id}`, undefined, token)).status).toBe(200);
  expect((await call("GET", `/quizzes/${id}`)).status).toBe(404);
});

it("sửa được khi chưa ai chơi, khóa khi đã có người chơi", async () => {
  const { id, token } = await create();
  expect((await call("PUT", `/quizzes/${id}`, { ...input, name: "Bống" }, token)).status).toBe(200);
  // Người đang mở bản cũ không được nộp bài vào bản mới
  expect((await call("POST", `/quizzes/${id}/attempts`, { name: "Na", version: 1, answers: [0, 1, 2] })).status).toBe(409);
  expect((await call("POST", `/quizzes/${id}/attempts`, { name: "Na", version: 2, answers: [0, 1, 2] })).status).toBe(201);
  expect((await call("PUT", `/quizzes/${id}`, input, token)).status).toBe(409);
});

it("từ chối dữ liệu xấu", async () => {
  const { id } = await create();
  expect((await call("POST", "/quizzes", { ...input, questions: [] })).status).toBe(400);
  expect((await call("POST", `/quizzes/${id}/attempts`, { name: "Na", version: 1, answers: [0] })).status).toBe(400);
  expect((await call("POST", `/quizzes/${id}/reports`, { reason: "bịa" })).status).toBe(400);
  expect((await call("POST", `/quizzes/${id}/reports`, { reason: "Khác" })).status).toBe(201);
  expect((await call("POST", "/quizzes", { ...input, pad: "x".repeat(70_000) })).status).toBe(413);
});

it("giới hạn tốc độ ghi, không chặn đọc", async () => {
  const { id } = await create();
  allowWrites = false;
  expect((await call("POST", "/quizzes", input)).status).toBe(429);
  expect((await call("GET", `/quizzes/${id}`)).status).toBe(200);
});

it("ẩn quiz bị gỡ và quiz quá hạn; cron xóa kèm lượt chơi", async () => {
  const hidden = await create();
  await env.DB.prepare("UPDATE quizzes SET hidden = 1 WHERE id = ?").bind(hidden.id).run();
  expect((await call("GET", `/quizzes/${hidden.id}`)).status).toBe(404);

  const old = await create();
  const fresh = await create({ source: old.id });
  await call("POST", `/quizzes/${old.id}/attempts`, { name: "Na", version: 1, answers: [0, 1, 2] });
  await env.DB.prepare("UPDATE quizzes SET created_at = ? WHERE id = ?").bind(Date.now() - 31 * 86_400_000, old.id).run();
  expect((await call("GET", `/quizzes/${old.id}`)).status).toBe(404);

  await worker.scheduled!({} as ScheduledController, env);
  const left = await env.DB.prepare("SELECT COUNT(*) AS n FROM attempts WHERE quiz_id = ?").bind(old.id).first<{ n: number }>();
  expect(left?.n).toBe(0);
  const kept = await env.DB.prepare("SELECT source_id FROM quizzes WHERE id = ?").bind(fresh.id).first();
  expect(kept).toEqual({ source_id: old.id });
});

it("chỉ người đã làm mới bình luận, chỉ chủ quiz đọc và xóa được", async () => {
  const { id, token } = await create();
  const other = await create();
  const play = async (quiz: string) => (await call("POST", `/quizzes/${quiz}/attempts`, { name: "Na", version: 1, answers: [0, 1, 2] })).body.token as string;
  const player = await play(id), stranger = await play(other.id);
  const send = (data: object) => call("POST", `/quizzes/${id}/comments`, { question: 1, text: "Sai bét", token: player, ...data });
  expect((await send({})).status).toBe(201);
  expect((await send({ text: "Đáp án sai bét" })).status).toBe(201); // gửi lại thì thay
  for (const token of [undefined, "sai", stranger]) expect((await send({ token })).status).toBe(403);
  for (const bad of [{ text: "" }, { text: "x".repeat(141) }, { text: "vào abc.com" }, { question: 3 }, { question: -1 }, { question: "1" }])
    expect((await send(bad)).status).toBe(400);

  expect(JSON.stringify((await call("GET", `/quizzes/${id}`)).body)).not.toContain("sai bét");
  const manage = async () => (await call("GET", `/quizzes/${id}/manage`, undefined, token)).body;
  const { comments } = await manage();
  expect(comments).toMatchObject([{ name: "Na", question: 1, text: "Đáp án sai bét" }]);
  expect((await call("DELETE", `/quizzes/${id}/comments/${comments[0].id}`, undefined, "sai")).status).toBe(404);
  await call("DELETE", `/quizzes/${other.id}/comments/${comments[0].id}`, undefined, other.token); // chủ quiz khác không xóa được
  expect((await manage()).comments).toHaveLength(1);
  await call("DELETE", `/quizzes/${id}/comments/${comments[0].id}`, undefined, token);
  expect((await manage()).comments).toHaveLength(0);
});

it("đếm tin mới từ lần xem trước, sai mã thì không thấy gì", async () => {
  const { id, token } = await create();
  await call("POST", `/quizzes/${id}/attempts`, { name: "Na", version: 1, answers: [0, 1, 2] });
  const inbox = async (since: number, key = token) => (await call("POST", "/inbox", { quizzes: [{ id, token: key, since }] })).body;
  const all = await inbox(0);
  expect(all.fresh).toEqual({ [id]: 1 });
  expect(all.items).toMatchObject([{ quiz: id, kind: "friends", name: "Na", score: 3, total: 3, text: null }]);
  expect(await inbox((await call("GET", `/quizzes/${id}/manage`, undefined, token)).body.now + 1)).toMatchObject({ fresh: {}, items: [{ name: "Na" }] });
  expect(await inbox(0, "sai")).toMatchObject({ fresh: {}, items: [], alive: [] });
  expect((await inbox(0)).alive).toEqual([id]);
  expect((await call("POST", "/inbox", { quizzes: [null, 5] })).status).toBe(200);
});

it("thông báo đẩy: ký đúng, chỉ gửi tới hãng trình duyệt, địa chỉ chết thì xóa", async () => {
  const pair = (await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"])) as CryptoKeyPair;
  Object.assign(env, { VAPID_PRIVATE_KEY: JSON.stringify(await crypto.subtle.exportKey("jwk", pair.privateKey)) });
  const { id, token } = await create();
  const endpoint = "https://fcm.googleapis.com/fcm/send/abc";
  const add = (value: string, key = token) => call("POST", `/quizzes/${id}/push`, { endpoint: value }, key);
  for (const bad of ["http://fcm.googleapis.com/x", "https://evil.com/x", "https://fcm.googleapis.com.evil.com/x", "https://localhost/x", "x"])
    expect((await add(bad)).status).toBe(400);
  expect((await add(endpoint, "sai")).status).toBe(404);
  expect((await add(endpoint)).status).toBe(201);

  const sent = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(null, { status: 410 }));
  await call("POST", `/quizzes/${id}/attempts`, { name: "Na", version: 1, answers: [0, 1, 2] });
  await Promise.all(background);
  expect(sent).toHaveBeenCalledTimes(1);
  const [url, init] = sent.mock.calls[0]!;
  sent.mockRestore();
  expect(url).toBe(endpoint);
  expect(init!.body).toBeUndefined();
  const [, jwt, key] = /^vapid t=(.+), k=(.+)$/.exec((init!.headers as Record<string, string>).Authorization!)!;
  const [head, claims, signature] = jwt!.split(".");
  const publicKey = await crypto.subtle.importKey("raw", Buffer.from(key!, "base64url"), { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"]);
  expect(await crypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, publicKey, Buffer.from(signature!, "base64url"), Buffer.from(`${head}.${claims}`))).toBe(true);
  expect(JSON.parse(Buffer.from(claims!, "base64url").toString()).aud).toBe("https://fcm.googleapis.com");
  expect(await env.DB.prepare("SELECT COUNT(*) AS n FROM push_subs WHERE quiz_id = ?").bind(id).first()).toEqual({ n: 0 });
});

it("bình luận lúc làm bài, chủ quiz trả lời, chỉ đúng người chơi đó đọc được", async () => {
  const { id, token } = await create();
  const other = await create();
  const play = (comments?: unknown) => call("POST", `/quizzes/${id}/attempts`, { name: "Na", version: 1, answers: [0, 1, 2], comments });
  for (const bad of [{ 0: "vào abc.com" }, { 3: "x" }, { a: "x" }]) expect((await play(bad)).status).toBe(400);
  const na = (await play({ 0: "Ơ kìa", 2: "Sai rồi" })).body.token, ti = (await play()).body.token;
  const manage = async () => (await call("GET", `/quizzes/${id}/manage`, undefined, token)).body;
  const { attempts, comments } = await manage();
  expect(attempts).toHaveLength(2); // lượt bị từ chối không được ghi
  expect(comments).toMatchObject([{ question: 0, text: "Ơ kìa", reply: null }, { question: 2, text: "Sai rồi" }]);

  const reply = (text: string, key = token, quiz = id) => call("PUT", `/quizzes/${quiz}/comments/${comments[0].id}/reply`, { text }, key);
  expect((await reply("Hả", "sai")).status).toBe(404);
  expect((await reply("Hả", other.token, other.id)).status).toBe(404);
  expect((await reply("")).status).toBe(400);
  expect((await reply("Cãi gì")).status).toBe(200);

  const replies = async (key: string) => (await call("POST", `/quizzes/${id}/replies`, { token: key })).body.replies;
  expect(await replies(na)).toEqual({ 0: "Cãi gì" });
  expect(await replies(ti)).toEqual({});
  const inbox = async (key: string) => (await call("POST", "/inbox", { plays: [{ id, token: key, since: 0 }] })).body;
  expect(await inbox(na)).toMatchObject({ fresh: { [`play:${id}`]: 1 }, items: [{ reply: true, name: "Bơ", question: 0, text: "Cãi gì" }] });
  expect((await inbox(ti)).items).toEqual([]);

  await call("POST", `/quizzes/${id}/comments`, { question: 0, text: "Đổi ý", token: na }); // đổi bình luận thì bỏ câu trả lời cũ
  expect(await replies(na)).toEqual({});
});

it("ảnh: chỉ nhận JPEG nhỏ, quiz bị gỡ thì ảnh cũng mất, xóa quiz thì dọn ảnh", async () => {
  const jpeg = new Uint8Array(500).fill(7);
  jpeg.set([0xff, 0xd8, 0xff]);
  const send = async (body: BodyInit) => {
    const res = await api.request("/api/images", { method: "POST", body }, env, ctx);
    return { status: res.status, id: ((await res.json()) as { id: string }).id };
  };
  const view = (id: string) => api.request(`/api/images/${id}`, {}, env, ctx);
  expect((await send("<svg onload=alert(1)>".padEnd(200))).status).toBe(400);
  expect((await send(new Uint8Array(130 * 1024))).status).toBe(413);
  const [a, b, c] = [(await send(jpeg)).id, (await send(jpeg)).id, (await send(jpeg)).id];
  const shown = await view(a);
  expect(shown.headers.get("content-type")).toBe("image/jpeg");
  expect(shown.headers.get("x-content-type-options")).toBe("nosniff");
  expect(new Uint8Array(await shown.arrayBuffer())).toEqual(jpeg);

  const withPics = (image: string, pic: string) => ({ ...input, questions: [{ ...questions[0], options: ["", "B", "C"], image, pics: [pic, "", ""] }, questions[1], questions[2]] });
  expect((await call("POST", "/quizzes", withPics("../../etc/passwd", b))).status).toBe(400);
  expect((await call("POST", "/quizzes", withPics("a".repeat(16), b))).status).toBe(400); // ảnh không tồn tại
  const first = (await call("POST", "/quizzes", withPics(a, b))).body, copy = (await call("POST", "/quizzes", withPics(a, a))).body;
  const { body } = await call("GET", `/quizzes/${first.id}`);
  expect(body.questions[0]).toEqual({ text: "Câu 0", options: ["", "B", "C"], image: a, pics: [b, "", ""] });

  await call("DELETE", `/quizzes/${first.id}`, undefined, first.token);
  expect((await view(b)).status).toBe(404);
  expect((await view(a)).status).toBe(200); // bản nhân bản vẫn dùng
  await env.DB.prepare("UPDATE quizzes SET hidden = 1 WHERE id = ?").bind(copy.id).run();
  expect((await view(a)).status).toBe(404);

  await env.DB.prepare("UPDATE images SET created_at = 0").run();
  expect((await view(c)).status).toBe(404); // bỏ dở quá một ngày
  await worker.scheduled!({} as ScheduledController, env);
  expect((await env.DB.prepare("SELECT id FROM images").all()).results).toEqual([{ id: a }]);
});

it("một ngày không ai làm thì hết hạn, có người mở làm thì tính lại", async () => {
  const { id, token } = await create();
  const idle = (hours: number) => env.DB.prepare("UPDATE quizzes SET last_active = ? WHERE id = ?").bind(Date.now() - hours * 3_600_000, id).run();
  await idle(23);
  expect((await call("GET", `/quizzes/${id}`)).status).toBe(200);
  const row = await env.DB.prepare("SELECT last_active AS at FROM quizzes WHERE id = ?").bind(id).first<{ at: number }>();
  expect(Date.now() - row!.at).toBeLessThan(60_000);
  await idle(25);
  expect((await call("GET", `/quizzes/${id}`)).status).toBe(404);
  expect((await call("POST", "/inbox", { quizzes: [{ id, token, since: 0 }] })).body.alive).toEqual([]);
  await worker.scheduled!({} as ScheduledController, env);
  expect(await env.DB.prepare("SELECT id FROM quizzes WHERE id = ?").bind(id).first()).toBeNull();
});

it("AI soạn: chỉ giữ câu dùng được, hỏng thì đổi model, có giới hạn mỗi ngày", async () => {
  const item = (i: number, extra = {}) => ({ text: `Câu đố ${i}?`, options: ["Đúng", "Sai một", "Sai hai", "Sai ba"], correct: 0, ...extra });
  const reply = (list: unknown[]) => ({ choices: [{ message: { content: "```json\n" + JSON.stringify({ questions: list }) + "\n```" } }] });
  const ask = (topic: unknown) => call("POST", "/quiz/ai-questions", { topic });
  expect((await ask("")).status).toBe(400);
  expect((await ask("xem abc.com")).status).toBe(400);

  const used: string[] = [];
  runAi = async (model) => {
    used.push(model);
    if (used.length === 1) throw new Error("model bận");
    return reply([item(1), item(1), item(2, { correct: 9 }), item(3, { image: "a".repeat(16) }), item(4, { options: ["x"] }), item(5)]);
  };
  const { status, body } = await ask("trà sữa");
  expect(status).toBe(200);
  expect(new Set(used).size).toBe(2);
  expect(body.questions.map((q: any) => q.text)).toEqual(["Câu đố 1?", "Câu đố 3?", "Câu đố 5?"]);
  for (const q of body.questions) { expect(q.options[q.correct]).toBe("Đúng"); expect(q.image).toBeUndefined(); }

  runAi = async () => reply([]);
  expect((await ask("chủ đề xấu")).status).toBe(422);
  runAi = async () => ({ response: "xin lỗi nha" });
  expect((await ask("trà sữa")).status).toBe(503);
  runAi = async () => reply([1, 2, 3].map((i) => item(i)));
  for (let i = 0; i < 7; i++) expect((await ask("trà sữa")).status).toBe(200);
  expect((await ask("trà sữa")).status).toBe(429);
  await env.DB.prepare("UPDATE quiz_ai_uses SET day = '2020-01-01'").run();
  await worker.scheduled!({} as ScheduledController, env);
  expect((await env.DB.prepare("SELECT COUNT(*) AS n FROM quiz_ai_uses").first<{ n: number }>())!.n).toBe(0);
});

it("AI soạn kèm ảnh chỉ 2 lần đầu mỗi ngày", async () => {
  const item = (i: number) => ({ text: `Câu đố ảnh ${i}?`, options: ["Đúng rồi", "Sai một", "Sai hai", "Sai ba"], correct: 0, meme: { mood: "cool", prop: "🧋", caption: i === 3 ? "đúng rồi" : "ủa alo" } });
  runAi = async () => ({ response: JSON.stringify({ questions: [1, 2, 3].map(item) }) });
  await env.DB.prepare("DELETE FROM quiz_ai_uses").run();
  const ask = async () => ((await call("POST", "/quiz/ai-questions", { topic: "trà sữa" })).body.questions as { text: string; image?: string }[]);
  const first = await ask();
  expect(first.filter((q) => q.image)).toHaveLength(2); // câu có chữ trên ảnh lộ đáp án thì không kèm ảnh
  for (let i = 2; i <= 5; i++) expect((await ask()).some((q) => q.image)).toBe(true);
  expect((await ask()).some((q) => q.image)).toBe(false); // hết 5 lượt ảnh
});

it("tên bộ đố: người làm thấy, để trống thì thôi, soạn hỏng thì trả lại lượt ảnh", async () => {
  const questions = [1, 2, 3].map((i) => ({ text: `Câu ${i}?`, options: ["a", "b"], correct: 0 }));
  const made = (await call("POST", "/quizzes", { name: "Bơ", title: "  Đố hội bàn trà  ", kind: "custom", questions })).body;
  expect((await call("GET", `/quizzes/${made.id}`)).body.title).toBe("Đố hội bàn trà");
  expect((await call("POST", "/quizzes", { name: "Bơ", title: "x".repeat(41), kind: "custom", questions })).status).toBe(400);
  const plain = (await call("POST", "/quizzes", { name: "Bơ", kind: "custom", questions })).body;
  expect((await call("GET", `/quizzes/${plain.id}`)).body.title).toBeUndefined();
  await env.DB.prepare("DELETE FROM quiz_ai_uses").run();
  runAi = async () => ({ response: "hỏng" });
  await call("POST", "/quiz/ai-questions", { topic: "trà sữa" });
  const { results } = await env.DB.prepare("SELECT uses FROM quiz_ai_uses WHERE who LIKE 'pic:%'").all<{ uses: number }>();
  expect(results).toEqual([{ uses: 0 }]);
});
