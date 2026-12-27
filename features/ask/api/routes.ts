import { Hono, type Context } from "hono";
import { body, DAY, randomId, sha256, type App } from "../../../core/api.ts";
import { personOf } from "../../../core/people.ts";
import { isPushEndpoint, sendPush } from "../../../core/push.ts";
import { mediaType } from "../../../core/media.ts";
import { LIMITS, parseAnswer, parseName, parseQuestion, parseTopic, type AnswerNews, type AskInbox, type BoxView, type MediaKind, type Question } from "../shared.ts";

export interface BoxRow { id: string; owner_hash: string; owner_name: string; topic: string }
interface QuestionRow { id: string; box_id: string; sender_hash: string; text: string; media: MediaKind; answer: string | null; answered_at: number | null; created_at: number; reports: number }

const KEY = /^[a-z0-9]{32}$/;
const keyOf = (c: Context<App>) => c.req.header("x-owner-token") ?? "";
/** Mã máy người hỏi băm kèm mã hộp, nên không nối được một người qua các hộp. */
const senderHash = (key: string, box: string) => sha256(`${box}|${key}`);
const isOwner = async (c: Context<App>, box: BoxRow) => (await sha256(keyOf(c))) === box.owner_hash;

export const findBox = (db: D1Database, id: string) => db.prepare("SELECT id, owner_hash, owner_name, topic FROM ask_boxes WHERE id = ?").bind(id).first<BoxRow>();

const NO_BOX = { message: "Link hỏi này không còn nữa" };
const NO_QUESTION = { message: "Câu này không còn nữa" };
const COLUMNS = "q.id, q.box_id, q.sender_hash, q.text, q.media, q.answer, q.answered_at, q.created_at, (SELECT COUNT(*) FROM ask_reports r WHERE r.question_id = q.id) AS reports";

const findQuestion = (db: D1Database, id: string) => db.prepare(`SELECT ${COLUMNS} FROM ask_questions q WHERE q.id = ?`).bind(id).first<QuestionRow>();
/** Câu hỏi thuộc hộp của người đang gọi. Sai mã cũng trả null, để không lộ câu có tồn tại hay không. */
async function findOwned(c: Context<App>): Promise<QuestionRow | null> {
  const q = await findQuestion(c.env.DB, c.req.param("id")!);
  const box = q && (await findBox(c.env.DB, q.box_id));
  return box && (await isOwner(c, box)) ? q : null;
}

const show = (q: QuestionRow, owner: boolean): Question => ({
  id: q.id, text: q.text, media: q.media, answer: q.answer, answeredAt: q.answered_at, createdAt: q.created_at, ...(owner && { hidden: q.reports >= LIMITS.reports }),
});

async function notifyOwner(env: Env, box: string, origin: string): Promise<void> {
  const { results } = await env.DB.prepare("SELECT endpoint FROM ask_push_subs WHERE box_id = ?").bind(box).all<{ endpoint: string }>();
  for (const endpoint of await sendPush(env, results.map((r) => r.endpoint), box, origin))
    await env.DB.prepare("DELETE FROM ask_push_subs WHERE endpoint = ?").bind(endpoint).run();
}

async function notifySender(env: Env, box: string, sender: string, origin: string): Promise<void> {
  const { results } = await env.DB.prepare("SELECT endpoint FROM ask_sender_push WHERE box_id = ? AND sender_hash = ?").bind(box, sender).all<{ endpoint: string }>();
  for (const endpoint of await sendPush(env, results.map((r) => r.endpoint), box, origin))
    await env.DB.prepare("DELETE FROM ask_sender_push WHERE endpoint = ?").bind(endpoint).run();
}

export const routes = new Hono<App>();

routes.post("/ask/boxes", async (c) => {
  const input = await body(c);
  const named = parseName(input.name);
  if ("problem" in named) return c.json(named.problem, 400);
  const about = parseTopic(input.topic);
  if ("problem" in about) return c.json(about.problem, 400);
  const id = randomId(8), token = randomId(32), now = Date.now();
  const source = typeof input.source === "string" && /^[a-z0-9]{8}$/.test(input.source) ? input.source : null;
  const person = await personOf(c.env.DB, input.me);
  await c.env.DB.prepare("INSERT INTO ask_boxes (id, owner_hash, owner_name, source_id, created_at, active_at, owner_person, topic) VALUES (?1, ?2, ?3, ?4, ?5, ?5, ?6, ?7)")
    .bind(id, await sha256(token), named.name, source, now, person?.id ?? null, about.topic).run();
  return c.json({ id, token }, 201);
});

routes.get("/ask/boxes/:id", async (c) => {
  const box = await findBox(c.env.DB, c.req.param("id"));
  if (!box) return c.json(NO_BOX, 404);
  const owner = await isOwner(c, box);
  const mine = owner ? "" : await senderHash(keyOf(c), box.id);
  const [answered, waiting] = await c.env.DB.batch<QuestionRow>([
    c.env.DB.prepare(`SELECT ${COLUMNS} FROM ask_questions q WHERE q.box_id = ? AND q.answer IS NOT NULL ORDER BY q.answered_at DESC LIMIT 100`).bind(box.id),
    owner
      ? c.env.DB.prepare(`SELECT ${COLUMNS} FROM ask_questions q WHERE q.box_id = ? AND q.answer IS NULL ORDER BY q.created_at DESC LIMIT ${LIMITS.pending}`).bind(box.id)
      : c.env.DB.prepare(`SELECT ${COLUMNS} FROM ask_questions q WHERE q.box_id = ? AND q.sender_hash = ? AND q.answer IS NULL ORDER BY q.created_at DESC LIMIT ${LIMITS.perSender}`).bind(box.id, mine),
  ]);
  const host = await c.env.DB.prepare("SELECT p.id, p.avatar_rev AS avatar FROM ask_boxes b JOIN core_people p ON p.id = b.owner_person WHERE b.id = ?").bind(box.id).first<{ id: string; avatar: number }>();
  const view: BoxView = {
    ...(host && { host }),
    id: box.id, name: box.owner_name, topic: box.topic, owner, now: Date.now(),
    answered: answered!.results.filter((q) => owner || q.reports < LIMITS.reports).map((q) => show(q, owner)),
    waiting: waiting!.results.map((q) => show(q, owner)),
  };
  return c.json(view);
});

function decode(value: unknown): Uint8Array | null {
  try {
    return typeof value === "string" ? Uint8Array.from(atob(value), (ch) => ch.charCodeAt(0)) : null;
  } catch { return null; }
}

routes.post("/ask/questions", async (c) => {
  const input = await body(c);
  if (!KEY.test(keyOf(c))) return c.json({ message: "Máy này chưa có mã gửi, tải lại trang nhé" }, 400);
  const box = typeof input.box === "string" ? await findBox(c.env.DB, input.box) : null;
  if (!box) return c.json(NO_BOX, 404);

  const files: { kind: "photo" | "audio"; data: Uint8Array; type: string }[] = [];
  for (const kind of ["photo", "audio"] as const) {
    if (input[kind] === undefined) continue;
    const data = decode(input[kind]);
    const type = data && mediaType(kind, data, LIMITS);
    if (!type) return c.json({ message: kind === "photo" ? "Ảnh này không đọc được, thử ảnh khác nha" : "Đoạn ghi âm này không dùng được, ghi lại ngắn hơn nha" }, 400);
    files.push({ kind, data: data!, type });
  }
  const media: MediaKind = files.length === 2 ? "both" : (files[0]?.kind ?? "");
  const [first, second] = files; // có cả hai thì ảnh đứng trước
  const bytes = files.reduce((sum, f) => sum + f.data.length, 0);
  const parsed = parseQuestion(input.text, !!media);
  if ("problem" in parsed) return c.json(parsed.problem, 400);

  const db = c.env.DB, now = Date.now(), sender = await senderHash(keyOf(c), box.id);
  // Người bị chặn vẫn thấy "đã gửi", để họ khỏi đổi cách phá
  if (await db.prepare("SELECT 1 FROM ask_blocks WHERE box_id = ? AND sender_hash = ?").bind(box.id, sender).first()) return c.json({ ok: true }, 201);
  if (bytes) {
    const used = await db.prepare("SELECT COALESCE(SUM(bytes), 0) AS n FROM ask_questions").first<{ n: number }>();
    if (used!.n + bytes > LIMITS.mediaTotal) return c.json({ message: "Kho ảnh và ghi âm đầy rồi, gửi chữ thôi nha" }, 507);
  }
  // Đếm ngay trong câu lệnh, để gửi dồn cùng lúc cũng không lọt
  const saved = await db.prepare(
    `INSERT INTO ask_questions (id, box_id, sender_hash, text, media, media_type, data, bytes, created_at, audio_type, audio)
     SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?13, ?14
     WHERE (SELECT COUNT(*) FROM ask_questions WHERE box_id = ?2 AND sender_hash = ?3 AND created_at > ?10) < ?11
       AND (SELECT COUNT(*) FROM ask_questions WHERE box_id = ?2 AND answer IS NULL) < ?12`,
  ).bind(randomId(12), box.id, sender, parsed.text, media, first?.type ?? null, first?.data ?? null, bytes, now, now - DAY, LIMITS.perSender, LIMITS.pending, second?.type ?? null, second?.data ?? null).run();
  if (!saved.meta.changes) return c.json({ message: "Link này đang đầy câu hỏi, mai hỏi tiếp nha" }, 429);
  await db.prepare("UPDATE ask_boxes SET active_at = ? WHERE id = ?").bind(now, box.id).run();
  c.executionCtx.waitUntil(notifyOwner(c.env, box.id, new URL(c.req.url).origin));
  return c.json({ ok: true }, 201);
});

/** Ảnh hoặc ghi âm. Chưa trả lời (hoặc bị ẩn) thì chỉ chủ hộp tải được. */
routes.get("/ask/questions/:id/media", async (c) => {
  const q = await findQuestion(c.env.DB, c.req.param("id"));
  if (!q?.media) return c.json(NO_QUESTION, 404);
  if ((q.answer === null || q.reports >= LIMITS.reports) && !(await findOwned(c))) return c.json(NO_QUESTION, 404);
  // Câu có cả hai thì ghi âm nằm ở cột riêng
  const columns = q.media === "both" && c.req.query("kind") === "audio" ? "audio AS data, audio_type AS media_type" : "data, media_type";
  const row = await c.env.DB.prepare(`SELECT ${columns} FROM ask_questions WHERE id = ?`).bind(q.id).first<{ data: ArrayBuffer | number[]; media_type: string }>();
  return new Response(new Uint8Array(row!.data), {
    headers: { "Content-Type": row!.media_type, "X-Content-Type-Options": "nosniff", "Content-Security-Policy": "default-src 'none'" },
  });
});

routes.put("/ask/questions/:id/answer", async (c) => {
  const q = await findOwned(c);
  if (!q) return c.json(NO_QUESTION, 404);
  const parsed = parseAnswer((await body(c)).answer);
  if ("problem" in parsed) return c.json(parsed.problem, 400);
  await c.env.DB.prepare("UPDATE ask_questions SET answer = ?, answered_at = COALESCE(answered_at, ?) WHERE id = ?").bind(parsed.text, Date.now(), q.id).run();
  if (q.answer === null) c.executionCtx.waitUntil(notifySender(c.env, q.box_id, q.sender_hash, new URL(c.req.url).origin)); // sửa câu trả lời thì không báo lại
  return c.json({ ok: true });
});

routes.delete("/ask/questions/:id", async (c) => {
  const q = await findOwned(c);
  if (!q) return c.json(NO_QUESTION, 404);
  await c.env.DB.prepare("DELETE FROM ask_questions WHERE id = ?").bind(q.id).run();
  return c.json({ ok: true });
});

/** Chặn người hỏi câu này: xóa câu đó và mọi câu đang chờ của họ. */
routes.post("/ask/questions/:id/block", async (c) => {
  const q = await findOwned(c);
  if (!q) return c.json(NO_QUESTION, 404);
  await c.env.DB.batch([
    c.env.DB.prepare("INSERT OR IGNORE INTO ask_blocks (box_id, sender_hash) VALUES (?, ?)").bind(q.box_id, q.sender_hash),
    c.env.DB.prepare("DELETE FROM ask_questions WHERE box_id = ? AND sender_hash = ? AND (answer IS NULL OR id = ?)").bind(q.box_id, q.sender_hash, q.id),
  ]);
  return c.json({ ok: true });
});

routes.post("/ask/questions/:id/report", async (c) => {
  if (!KEY.test(keyOf(c))) return c.json({ message: "Máy này chưa có mã gửi, tải lại trang nhé" }, 400);
  await c.env.DB.prepare("INSERT OR IGNORE INTO ask_reports (question_id, reporter_hash) SELECT id, ?2 FROM ask_questions WHERE id = ?1 AND answer IS NOT NULL")
    .bind(c.req.param("id"), await sha256(`report|${keyOf(c)}`)).run();
  return c.json({ ok: true });
});

routes.post("/ask/boxes/:id/push", async (c) => {
  const box = await findBox(c.env.DB, c.req.param("id"));
  if (!box || !(await isOwner(c, box))) return c.json(NO_BOX, 404);
  const { endpoint } = await body(c);
  if (!isPushEndpoint(endpoint)) return c.json({ message: "Trình duyệt này chưa nhận được thông báo" }, 400);
  await c.env.DB.prepare("INSERT OR IGNORE INTO ask_push_subs (box_id, endpoint) SELECT ?1, ?2 WHERE (SELECT COUNT(*) FROM ask_push_subs WHERE box_id = ?1) < 5")
    .bind(box.id, endpoint).run();
  return c.json({ ok: true }, 201);
});

/** Câu mới chờ trả lời trong hộp của máy này. */
routes.post("/ask/inbox", async (c) => {
  const { boxes } = await body(c);
  const asked = JSON.stringify(await Promise.all((Array.isArray(boxes) ? boxes.slice(0, LIMITS.boxes) : []).map(async (b: Record<string, unknown> | null) =>
    ({ id: String(b?.id), hash: await sha256(String(b?.token)), since: Number(b?.since) || 0 }))));
  const mine = `WITH mine AS (SELECT b.id, j.value ->> 'since' AS since FROM json_each(?1) j JOIN ask_boxes b ON b.id = j.value ->> 'id' AND b.owner_hash = j.value ->> 'hash')`;
  const query = (sql: string) => c.env.DB.prepare(`${mine} ${sql}`).bind(asked);
  const waiting = "mine JOIN ask_questions q ON q.box_id = mine.id AND q.answer IS NULL";
  const [items, fresh, alive] = await c.env.DB.batch([
    query(`SELECT mine.id AS box, q.text, q.media, q.created_at AS at FROM ${waiting} ORDER BY q.created_at DESC LIMIT 20`),
    query(`SELECT mine.id, COUNT(*) AS n FROM ${waiting} WHERE q.created_at > mine.since GROUP BY mine.id`),
    query("SELECT id FROM mine"),
  ]);
  const inbox: AskInbox = {
    items: items!.results as AskInbox["items"],
    fresh: Object.fromEntries((fresh!.results as { id: string; n: number }[]).map((r) => [r.id, r.n])),
    alive: (alive!.results as { id: string }[]).map((r) => r.id),
    now: Date.now(),
  };
  return c.json(inbox);
});

/** Người hỏi bật báo khi có trả lời. Chỉ nhận của máy đã hỏi ở link này. */
routes.post("/ask/boxes/:id/push/sender", async (c) => {
  const box = c.req.param("id");
  const { endpoint } = await body(c);
  if (!KEY.test(keyOf(c))) return c.json(NO_BOX, 404);
  if (!isPushEndpoint(endpoint)) return c.json({ message: "Trình duyệt này chưa nhận được thông báo" }, 400);
  const sender = await senderHash(keyOf(c), box);
  const saved = await c.env.DB.prepare(
    `INSERT OR IGNORE INTO ask_sender_push (box_id, sender_hash, endpoint) SELECT ?1, ?2, ?3
     WHERE EXISTS (SELECT 1 FROM ask_questions WHERE box_id = ?1 AND sender_hash = ?2) AND (SELECT COUNT(*) FROM ask_sender_push WHERE box_id = ?1 AND sender_hash = ?2) < 3`,
  ).bind(box, sender, endpoint).run();
  return c.json({ ok: !!saved.meta.changes }, 201);
});

/** Câu trả lời cho những gì máy này đã hỏi. */
routes.post("/ask/answers", async (c) => {
  const { boxes } = await body(c);
  const ids = KEY.test(keyOf(c)) && Array.isArray(boxes) ? boxes.slice(0, 10).map(String) : [];
  const mine = JSON.stringify(await Promise.all(ids.map(async (id) => ({ id, sender: await senderHash(keyOf(c), id) }))));
  const { results } = await c.env.DB.prepare(
    `SELECT q.box_id AS box, b.owner_name AS name, q.answer, q.answered_at AS at FROM json_each(?1) j
     JOIN ask_questions q ON q.box_id = j.value ->> 'id' AND q.sender_hash = j.value ->> 'sender' AND q.answer IS NOT NULL
     JOIN ask_boxes b ON b.id = q.box_id ORDER BY q.answered_at DESC LIMIT 20`,
  ).bind(mine).all<AnswerNews>();
  return c.json({ items: results, now: Date.now() });
});

routes.delete("/ask/boxes/:id", async (c) => {
  const box = await findBox(c.env.DB, c.req.param("id"));
  if (!box || !(await isOwner(c, box))) return c.json(NO_BOX, 404);
  await c.env.DB.prepare("DELETE FROM ask_boxes WHERE id = ?").bind(box.id).run();
  return c.json({ ok: true });
});

export async function cleanup({ DB }: Env): Promise<void> {
  const now = Date.now();
  await DB.batch([
    DB.prepare("DELETE FROM ask_questions WHERE created_at < ?").bind(now - LIMITS.questionDays * DAY),
    DB.prepare("DELETE FROM ask_boxes WHERE active_at < ?").bind(now - LIMITS.boxDays * DAY),
  ]);
}
