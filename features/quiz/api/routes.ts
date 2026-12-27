import { personOf } from "../../../core/people.ts";
import { body, DAY, randomId, sha256, type App } from "../../../core/api.ts";
import { Hono, type Context } from "hono";
import { cleanText, parseName } from "../../../core/text.ts";
import { isPushEndpoint, sendPush } from "../../../core/push.ts";
import { grade, imagesOf, LIMITS, parseComment, parseQuiz, type AttemptResult, type Inbox, type InboxItem, type Kind, type ManagedQuiz, type PublicQuiz, type Question } from "../shared.ts";

export interface QuizRow {
  id: string;
  owner_hash: string;
  owner_name: string;
  title: string;
  kind: Kind;
  questions: string;
  version: number;
  views: number;
  created_at: number;
}

const REPORT_REASONS = ["Xúc phạm, bắt nạt", "Lộ thông tin riêng tư", "Nội dung người lớn", "Khác"];

export function findQuiz(db: D1Database, id: string): Promise<QuizRow | null> {
  return db.prepare("SELECT * FROM quizzes WHERE id = ? AND hidden = 0 AND created_at > ? AND last_active > ?")
    .bind(id, ...expiry()).first<QuizRow>();
}

/** Mốc hết hạn: [tạo trước mốc này, không ai làm từ trước mốc này]. */
export const expiry = () => [Date.now() - LIMITS.keepDays * 86_400_000, Date.now() - LIMITS.idleDays * 86_400_000] as const;
const touch = (db: D1Database, id: string) => db.prepare("UPDATE quizzes SET last_active = ? WHERE id = ?").bind(Date.now(), id);

/** Tìm quiz và kiểm tra mã quản lý. Sai mã cũng trả null, để không lộ quiz có tồn tại hay không. */
async function findOwned(c: Context<App>, id: string): Promise<QuizRow | null> {
  const row = await findQuiz(c.env.DB, id);
  if (!row) return null;
  return (await sha256(c.req.header("x-owner-token") ?? "")) === row.owner_hash ? row : null;
}

/** Báo cho các máy của chủ quiz. */
async function notifyOwner(env: Env, quizId: string, origin: string): Promise<void> {
  const { results } = await env.DB.prepare("SELECT endpoint FROM push_subs WHERE quiz_id = ?").bind(quizId).all<{ endpoint: string }>();
  for (const endpoint of await sendPush(env, results.map((r) => r.endpoint), quizId, origin))
    await env.DB.prepare("DELETE FROM push_subs WHERE endpoint = ?").bind(endpoint).run();
}

const NOT_FOUND = { message: "Không tìm thấy quiz. Có thể quiz đã hết hạn hoặc bị xóa." };

export const routes = new Hono<App>();

/** Nhận ảnh JPEG đã nén. Ảnh chưa gắn vào quiz nào sau một ngày sẽ bị dọn. */
routes.post("/images", async (c) => {
  const { success } = await c.env.IMAGE_LIMIT.limit({ key: c.req.header("cf-connecting-ip") ?? "local" });
  if (!success) return c.json({ message: "Bạn gửi nhiều ảnh quá, chờ một phút rồi thử lại nhé" }, 429);
  const data = new Uint8Array(await c.req.arrayBuffer());
  if (data.length < 100 || data[0] !== 0xff || data[1] !== 0xd8 || data[2] !== 0xff) return c.json({ message: "Ảnh này không đọc được" }, 400);
  const id = randomId(16);
  const saved = await c.env.DB.prepare("INSERT INTO images (id, data, created_at) SELECT ?, ?, ? WHERE (SELECT COUNT(*) FROM images) < ?")
    .bind(id, data, Date.now(), LIMITS.images).run();
  if (!saved.meta.changes) return c.json({ message: "Kho ảnh đang đầy, bạn tạm dùng câu hỏi chữ nhé" }, 507);
  return c.json({ id }, 201);
});

routes.get("/images/:id", async (c) => {
  const row = await c.env.DB.prepare(
    `SELECT data FROM images i WHERE id = ?1 AND (
       EXISTS (SELECT 1 FROM quiz_images qi JOIN quizzes q ON q.id = qi.quiz_id WHERE qi.image_id = i.id AND q.hidden = 0)
       OR (created_at > ?2 AND NOT EXISTS (SELECT 1 FROM quiz_images WHERE image_id = i.id)))`,
  ).bind(c.req.param("id"), Date.now() - DAY).first<{ data: number[] }>();
  if (!row) return c.json({ message: "Ảnh không còn nữa" }, 404);
  return c.body(new Uint8Array(row.data), 200, {
    "Content-Type": "image/jpeg", "X-Content-Type-Options": "nosniff", "X-Robots-Tag": "noindex", "Cache-Control": "private, max-age=3600",
  });
});

/** Dọn ảnh không còn quiz nào dùng. */
export const sweepImages = (db: D1Database) =>
  db.prepare("DELETE FROM images WHERE created_at < ? AND id NOT IN (SELECT image_id FROM quiz_images)").bind(Date.now() - DAY).run();

const hasImages = async (db: D1Database, ids: string[]) =>
  !ids.length || (await db.prepare("SELECT COUNT(*) AS n FROM images WHERE id IN (SELECT value FROM json_each(?))").bind(JSON.stringify(ids)).first<{ n: number }>())!.n === ids.length;
const linkImages = (db: D1Database, quizId: string, ids: string[]) =>
  db.prepare("INSERT OR IGNORE INTO quiz_images (quiz_id, image_id) SELECT ?, value FROM json_each(?)").bind(quizId, JSON.stringify(ids));
const LOST_IMAGE = { message: "Có ảnh đã hết hạn, bạn chọn lại ảnh nhé" };

routes.post("/quizzes", async (c) => {
  const input = await body(c);
  const parsed = parseQuiz(input);
  if ("problem" in parsed) return c.json(parsed.problem, 400);

  const owner = await personOf(c.env.DB, input.me);
  const { name, title = "", kind, questions } = parsed.quiz;
  const images = imagesOf(questions);
  if (!(await hasImages(c.env.DB, images))) return c.json(LOST_IMAGE, 400);
  const id = randomId(8);
  const token = randomId(32);
  const source = typeof input.source === "string" && /^[a-z0-9]{8}$/.test(input.source) ? input.source : null;
  await c.env.DB.prepare(
    "INSERT INTO quizzes (id, owner_hash, owner_name, kind, questions, source_id, created_at, last_active, owner_person, title) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?7, ?8, ?9)",
  ).bind(id, await sha256(token), name, kind, JSON.stringify(questions), source, Date.now(), owner?.id ?? null, title).run();
  if (images.length) await linkImages(c.env.DB, id, images).run();
  return c.json({ id, token }, 201);
});

routes.get("/quizzes/:id", async (c) => {
  const row = await findQuiz(c.env.DB, c.req.param("id"));
  if (!row) return c.json(NOT_FOUND, 404);
  await c.env.DB.prepare("UPDATE quizzes SET views = views + 1, last_active = ? WHERE id = ?").bind(Date.now(), row.id).run();
  const owner = await c.env.DB.prepare("SELECT p.id, p.avatar_rev AS avatar FROM quizzes q JOIN core_people p ON p.id = q.owner_person WHERE q.id = ?").bind(row.id).first<{ id: string; avatar: number }>();
  const quiz: PublicQuiz = {
    ...(owner && { owner }),
    id: row.id,
    name: row.owner_name,
    ...(row.title && { title: row.title }),
    kind: row.kind,
    version: row.version,
    questions: (JSON.parse(row.questions) as Question[]).map(({ correct: _, ...shown }) => shown),
  };
  return c.json(quiz);
});

routes.post("/quizzes/:id/attempts", async (c) => {
  const input = await body(c);
  const parsedName = parseName(input.name);
  if ("problem" in parsedName) return c.json(parsedName.problem, 400);

  const row = await findQuiz(c.env.DB, c.req.param("id"));
  if (!row) return c.json(NOT_FOUND, 404);
  const changed = { message: "Quiz vừa được sửa, bạn tải lại trang để chơi bản mới nhé" };
  if (input.version !== row.version) return c.json(changed, 409);

  const questions = JSON.parse(row.questions) as Question[];
  const score = grade(questions, input.answers);
  if (score === null) return c.json({ message: "Bài làm chưa đủ câu trả lời" }, 400);

  // Bình luận viết trong lúc làm bài: { vị trí câu: nội dung }
  const comments: [number, string][] = [];
  if (input.comments && typeof input.comments === "object") for (const [at, value] of Object.entries(input.comments)) {
    const parsed = parseComment(value);
    if ("problem" in parsed) return c.json(parsed.problem, 400);
    if (!questions[Number(at)]) return c.json({ message: "Không có câu hỏi này" }, 400);
    comments.push([Number(at), parsed.text]);
  }

  const player = await personOf(c.env.DB, input.me);
  const token = randomId(32);
  const now = Date.now();
  // Kiểm tra version và số lượt ngay trong câu lệnh, phòng khi quiz bị sửa đúng lúc nộp bài.
  const saved = await c.env.DB.prepare(
    `INSERT INTO attempts (quiz_id, name, score, created_at, token_hash, person)
     SELECT id, ?, ?, ?, ?, ? FROM quizzes WHERE id = ? AND version = ?
       AND (SELECT COUNT(*) FROM attempts WHERE quiz_id = quizzes.id) < ?`,
  ).bind(parsedName.name, score, now, await sha256(token), player?.id ?? null, row.id, row.version, LIMITS.attempts).run();
  if (!saved.meta.changes) return c.json({ message: "Quiz vừa được sửa hoặc đã đủ lượt chơi" }, 409);

  await touch(c.env.DB, row.id).run();
  if (comments.length) await c.env.DB.batch(comments.map(([question, text]) =>
    c.env.DB.prepare("INSERT INTO comments (quiz_id, attempt_id, question, text, created_at) VALUES (?, ?, ?, ?, ?)")
      .bind(row.id, saved.meta.last_row_id, question, text, now)));
  c.executionCtx.waitUntil(notifyOwner(c.env, row.id, new URL(c.req.url).origin));
  const result: AttemptResult = { token, score, total: questions.length, correct: questions.map((q) => q.correct) };
  return c.json(result, 201);
});

/** Người đã làm xong bình luận về một câu. Gửi lại thì thay bình luận cũ. Chỉ chủ quiz đọc được. */
routes.post("/quizzes/:id/comments", async (c) => {
  const input = await body(c);
  const parsed = parseComment(input.text);
  if ("problem" in parsed) return c.json(parsed.problem, 400);
  const row = await findQuiz(c.env.DB, c.req.param("id"));
  if (!row) return c.json(NOT_FOUND, 404);
  const { question } = input;
  if (typeof question !== "number" || !Number.isInteger(question) || question < 0 || question >= (JSON.parse(row.questions) as Question[]).length)
    return c.json({ message: "Không có câu hỏi này" }, 400);
  const attempt = await c.env.DB.prepare("SELECT id FROM attempts WHERE quiz_id = ? AND token_hash = ?")
    .bind(row.id, await sha256(typeof input.token === "string" ? input.token : "")).first<{ id: number }>();
  if (!attempt) return c.json({ message: "Làm xong quiz rồi mới bình luận được nhé" }, 403);
  await c.env.DB.prepare(
    `INSERT INTO comments (quiz_id, attempt_id, question, text, created_at) VALUES (?, ?, ?, ?, ?)
     ON CONFLICT (attempt_id, question) DO UPDATE SET text = excluded.text, created_at = excluded.created_at, reply = NULL, replied_at = NULL`,
  ).bind(row.id, attempt.id, question, parsed.text, Date.now()).run();
  await touch(c.env.DB, row.id).run();
  c.executionCtx.waitUntil(notifyOwner(c.env, row.id, new URL(c.req.url).origin));
  return c.json({ text: parsed.text }, 201);
});

routes.delete("/quizzes/:id/comments/:comment", async (c) => {
  const row = await findOwned(c, c.req.param("id"));
  if (!row) return c.json(NOT_FOUND, 404);
  await c.env.DB.prepare("DELETE FROM comments WHERE id = ? AND quiz_id = ?").bind(Number(c.req.param("comment")), row.id).run();
  return c.json({ ok: true });
});

/** Chủ quiz trả lời một bình luận. Gửi lại thì thay câu trả lời cũ. */
routes.put("/quizzes/:id/comments/:comment/reply", async (c) => {
  const row = await findOwned(c, c.req.param("id"));
  if (!row) return c.json(NOT_FOUND, 404);
  const parsed = parseComment((await body(c)).text);
  if ("problem" in parsed) return c.json(parsed.problem, 400);
  const saved = await c.env.DB.prepare("UPDATE comments SET reply = ?, replied_at = ? WHERE id = ? AND quiz_id = ?")
    .bind(parsed.text, Date.now(), Number(c.req.param("comment")), row.id).run();
  await touch(c.env.DB, row.id).run();
  return saved.meta.changes ? c.json({ ok: true }) : c.json({ message: "Bình luận này không còn nữa" }, 404);
});

/** Các câu chủ quiz đã trả lời cho lượt chơi này: { vị trí câu: câu trả lời }. */
routes.post("/quizzes/:id/replies", async (c) => {
  const { token } = await body(c);
  const now = Date.now();
  const { results } = await c.env.DB.prepare(
    `SELECT c.question, c.reply FROM comments c JOIN attempts a ON a.id = c.attempt_id JOIN quizzes q ON q.id = c.quiz_id
     WHERE q.id = ? AND q.hidden = 0 AND a.token_hash = ? AND c.reply IS NOT NULL`,
  ).bind(c.req.param("id"), await sha256(typeof token === "string" ? token : "")).all<{ question: number; reply: string }>();
  return c.json({ replies: Object.fromEntries(results.map((r) => [r.question, r.reply])), now });
});

/** Tin của các quiz mình giữ mã quản lý, và câu trả lời cho bình luận của mình: 30 tin gần nhất, kèm số tin mới. */
routes.post("/inbox", async (c) => {
  const input = await body(c);
  const list = (value: unknown) => (Array.isArray(value) ? value.slice(0, 20) : []) as Record<string, unknown>[];
  const asked = list(input.quizzes), plays = list(input.plays);
  const inbox: Inbox = { fresh: {}, items: [], alive: [], now: Date.now() };
  if (!asked.length && !plays.length) return c.json(inbox);
  const bind = async (sql: string, q: Record<string, unknown>) =>
    c.env.DB.prepare(sql).bind(String(q?.id), await sha256(String(q?.token)), Number(q?.since) || 0);
  const rows = await c.env.DB.batch<InboxItem & { fresh: number }>(await Promise.all([
    ...asked.map((q) => bind(
      `WITH mine AS (SELECT id, kind, questions FROM quizzes WHERE id = ?1 AND owner_hash = ?2 AND hidden = 0),
       events AS (
         SELECT quiz_id, name, score, NULL AS question, NULL AS text, created_at FROM attempts WHERE quiz_id = ?1
         UNION ALL
         SELECT c.quiz_id, a.name, a.score, c.question, c.text, c.created_at FROM comments c JOIN attempts a ON a.id = c.attempt_id WHERE c.quiz_id = ?1
       )
       SELECT mine.id AS quiz, mine.kind, json_array_length(mine.questions) AS total, name, score, question, text,
              created_at AS createdAt, SUM(created_at > ?3) OVER () AS fresh
       FROM mine JOIN events ON events.quiz_id = mine.id ORDER BY created_at DESC LIMIT 30`, q)),
    ...plays.map((q) => bind(
      `SELECT q.id AS quiz, q.kind, 0 AS total, q.owner_name AS name, 0 AS score, c.question, c.reply AS text,
              c.replied_at AS createdAt, SUM(c.replied_at > ?3) OVER () AS fresh
       FROM comments c JOIN attempts a ON a.id = c.attempt_id JOIN quizzes q ON q.id = c.quiz_id
       WHERE q.id = ?1 AND q.hidden = 0 AND a.token_hash = ?2 AND c.reply IS NOT NULL ORDER BY c.replied_at DESC LIMIT 30`, q)),
  ]));
  const alive = await c.env.DB.batch<{ id: string }>(await Promise.all(asked.map(async (q) =>
    c.env.DB.prepare("SELECT id FROM quizzes WHERE id = ? AND owner_hash = ? AND hidden = 0 AND created_at > ? AND last_active > ?")
      .bind(String(q?.id), await sha256(String(q?.token)), ...expiry()))).then((list) => list.length ? list : [c.env.DB.prepare("SELECT id FROM quizzes WHERE 0")]));
  inbox.alive = alive.flatMap((r) => r.results.map((q) => q.id));
  for (const [i, { results }] of rows.entries()) for (const { fresh, ...item } of results) {
    const reply = i >= asked.length;
    if (fresh) inbox.fresh[reply ? `play:${item.quiz}` : item.quiz] = fresh;
    inbox.items.push({ ...item, reply });
  }
  inbox.items = inbox.items.sort((a, b) => b.createdAt - a.createdAt).slice(0, 30);
  return c.json(inbox);
});

routes.post("/quizzes/:id/push", async (c) => {
  const row = await findOwned(c, c.req.param("id"));
  if (!row) return c.json(NOT_FOUND, 404);
  const { endpoint } = await body(c);
  if (!isPushEndpoint(endpoint)) return c.json({ message: "Trình duyệt này chưa nhận được thông báo" }, 400);
  await c.env.DB.prepare( // tối đa 5 máy cho mỗi quiz
    `INSERT OR IGNORE INTO push_subs (quiz_id, endpoint) SELECT ?, ? WHERE (SELECT COUNT(*) FROM push_subs WHERE quiz_id = ?) < 5`,
  ).bind(row.id, endpoint, row.id).run();
  return c.json({ ok: true }, 201);
});

routes.post("/quizzes/:id/reports", async (c) => {
  const reason = cleanText((await body(c)).reason);
  if (!REPORT_REASONS.includes(reason)) return c.json({ message: "Chọn một lý do báo cáo" }, 400);
  const row = await findQuiz(c.env.DB, c.req.param("id"));
  if (!row) return c.json(NOT_FOUND, 404);
  await c.env.DB.prepare("INSERT INTO reports (quiz_id, reason, created_at) VALUES (?, ?, ?)")
    .bind(row.id, reason, Date.now()).run();
  return c.json({ ok: true }, 201);
});

routes.get("/quizzes/:id/manage", async (c) => {
  const row = await findOwned(c, c.req.param("id"));
  if (!row) return c.json(NOT_FOUND, 404);
  const now = Date.now();
  const comments = await c.env.DB.prepare(
    `SELECT c.id, a.name, c.question, c.text, c.reply, p.id AS person, p.avatar_rev AS avatar FROM comments c JOIN attempts a ON a.id = c.attempt_id
     LEFT JOIN core_people p ON p.id = a.person
     WHERE c.quiz_id = ? ORDER BY c.question, c.created_at`,
  ).bind(row.id).all<ManagedQuiz["comments"][number]>();
  const { results } = await c.env.DB.prepare(
    `SELECT a.name, a.score, a.created_at AS createdAt, p.id AS person, p.avatar_rev AS avatar FROM attempts a LEFT JOIN core_people p ON p.id = a.person
     WHERE a.quiz_id = ? ORDER BY a.score DESC, a.created_at`,
  ).bind(row.id).all<ManagedQuiz["attempts"][number]>();
  const quiz: ManagedQuiz = {
    id: row.id, name: row.owner_name, title: row.title, kind: row.kind, questions: JSON.parse(row.questions) as Question[],
    views: row.views, createdAt: row.created_at, attempts: results,
    comments: comments.results, now,
  };
  return c.json(quiz);
});

routes.put("/quizzes/:id", async (c) => {
  const row = await findOwned(c, c.req.param("id"));
  if (!row) return c.json(NOT_FOUND, 404);
  const parsed = parseQuiz(await body(c));
  if ("problem" in parsed) return c.json(parsed.problem, 400);
  const { name, title = "", kind, questions } = parsed.quiz;
  const images = imagesOf(questions);
  if (!(await hasImages(c.env.DB, images))) return c.json(LOST_IMAGE, 400);
  const saved = await c.env.DB.prepare(
    `UPDATE quizzes SET owner_name = ?, kind = ?, questions = ?, title = ?, version = version + 1
     WHERE id = ? AND NOT EXISTS (SELECT 1 FROM attempts WHERE quiz_id = quizzes.id)`,
  ).bind(name, kind, JSON.stringify(questions), title, row.id).run();
  if (!saved.meta.changes) return c.json({ message: "Đã có người chơi nên không sửa được nữa. Bạn hãy nhân bản quiz." }, 409);
  await c.env.DB.batch([c.env.DB.prepare("DELETE FROM quiz_images WHERE quiz_id = ?").bind(row.id), linkImages(c.env.DB, row.id, images), touch(c.env.DB, row.id)]);
  return c.json({ ok: true });
});

routes.delete("/quizzes/:id", async (c) => {
  const row = await findOwned(c, c.req.param("id"));
  if (!row) return c.json(NOT_FOUND, 404);
  await c.env.DB.batch([
    c.env.DB.prepare(
      `DELETE FROM images WHERE id IN (SELECT image_id FROM quiz_images WHERE quiz_id = ?1)
         AND id NOT IN (SELECT image_id FROM quiz_images WHERE quiz_id <> ?1)`,
    ).bind(row.id),
    c.env.DB.prepare("DELETE FROM quizzes WHERE id = ?").bind(row.id),
  ]);
  return c.json({ ok: true });
});
