import { Hono, type Context } from "hono";
import { body, DAY, type App } from "../../../core/api.ts";
import { REACTIONS } from "../../../core/reactions.ts";
import { fromBase64, mediaType } from "../../../core/media.ts";
import { personOf, type Person } from "../../../core/people.ts";
import { isPushEndpoint, sendPush } from "../../../core/push.ts";
import { LIMITS, parseMessage, type DmNews, type Line, type LinkState, type Talk, type ThreadRow } from "../shared.ts";

const NO_ME = { message: "Máy này chưa có hồ sơ, tải lại trang nhé" };
const NO_ONE = { message: "Người này không còn ở đây" };
const whoami = (c: Context<App>) => personOf(c.env.DB, c.req.header("x-owner-token"));
const findPerson = (db: D1Database, id: string) => db.prepare("SELECT id, name, avatar_rev AS avatar FROM core_people WHERE id = ?").bind(id).first<Person>();
const blocks = (db: D1Database, owner: string, other: string) => db.prepare("SELECT 1 FROM dm_blocks WHERE owner_id = ? AND blocked_id = ?").bind(owner, other).first();

async function notify(env: Env, to: string, origin: string): Promise<void> {
  const { results } = await env.DB.prepare("SELECT endpoint FROM dm_push_subs WHERE person_id = ?").bind(to).all<{ endpoint: string }>();
  for (const endpoint of await sendPush(env, results.map((r) => r.endpoint), to, origin))
    await env.DB.prepare("DELETE FROM dm_push_subs WHERE endpoint = ?").bind(endpoint).run();
}

export const routes = new Hono<App>();

/** Hai người là một cặp, xếp mã nhỏ trước để mỗi cặp chỉ có một dòng. */
const pair = (a: string, b: string): [string, string] => (a < b ? [a, b] : [b, a]);
interface LinkRow { asked_by: string; accepted_at: number | null }
const findLink = (db: D1Database, a: string, b: string) => db.prepare("SELECT asked_by, accepted_at FROM dm_links WHERE low = ? AND high = ?").bind(...pair(a, b)).first<LinkRow>();
const stateOf = (link: LinkRow | null, me: string): LinkState => (!link ? "none" : link.accepted_at ? "open" : link.asked_by === me ? "waiting" : "asked");

/** Các cuộc nhắn và yêu cầu của mình, mới nhất trước. */
routes.get("/dm/threads", async (c) => {
  const me = await whoami(c);
  if (!me) return c.json(NO_ME, 401);
  const { results } = await c.env.DB.prepare(
    `SELECT p.id, p.name, p.avatar_rev AS avatar, l.asked_by, l.accepted_at, CASE m.media WHEN 'photo' THEN 'Gửi một ảnh' WHEN 'audio' THEN 'Gửi ghi âm' ELSE m.text END AS text, m.from_id = ?1 AS mine, COALESCE(m.created_at, l.accepted_at, l.created_at) AS at
     FROM dm_links l
     JOIN core_people p ON p.id = CASE WHEN l.low = ?1 THEN l.high ELSE l.low END
     LEFT JOIN dm_messages m ON m.id = (SELECT MAX(id) FROM dm_messages x WHERE (x.from_id = ?1 AND x.to_id = p.id) OR (x.from_id = p.id AND x.to_id = ?1))
     WHERE (l.low = ?1 OR l.high = ?1) AND p.id NOT IN (SELECT blocked_id FROM dm_blocks WHERE owner_id = ?1)
     ORDER BY at DESC LIMIT 50`,
  ).bind(me.id).all<ThreadRow & LinkRow>();
  return c.json({ threads: results.map(({ asked_by, accepted_at, ...r }) => ({ ...r, mine: !!r.mine, state: stateOf({ asked_by, accepted_at }, me.id) })), now: Date.now() });
});

/** Đồng ý hoặc từ chối DM người lạ gửi mình. */
routes.put("/dm/requests/:id", async (c) => {
  const me = await whoami(c);
  if (!me) return c.json(NO_ME, 401);
  const them = c.req.param("id"), { accept } = await body(c);
  const link = await findLink(c.env.DB, me.id, them);
  if (stateOf(link, me.id) !== "asked") return c.json({ message: "Không còn yêu cầu nào ở đây" }, 409);
  const linked = pair(me.id, them);
  if (accept) {
    await c.env.DB.prepare("UPDATE dm_links SET accepted_at = ? WHERE low = ? AND high = ?").bind(Date.now(), ...linked).run();
    c.executionCtx.waitUntil(notify(c.env, them, new URL(c.req.url).origin));
  } else {
    // Từ chối thì bỏ luôn tin đã gửi, họ có gửi lại cũng tính từ đầu
    await c.env.DB.batch([
      c.env.DB.prepare("DELETE FROM dm_links WHERE low = ? AND high = ?").bind(...linked),
      c.env.DB.prepare("DELETE FROM dm_messages WHERE from_id = ? AND to_id = ?").bind(them, me.id),
    ]);
  }
  return c.json({ ok: true });
});

routes.get("/dm/with/:id", async (c) => {
  const me = await whoami(c);
  if (!me) return c.json(NO_ME, 401);
  const them = await findPerson(c.env.DB, c.req.param("id"));
  if (!them || them.id === me.id) return c.json(NO_ONE, 404);
  const { results } = await c.env.DB.prepare(
    `SELECT m.id, m.from_id = ?1 AS mine, m.text, m.media, m.created_at AS at,
       COALESCE(CASE WHEN m.from_id = ?1 THEN m.react_from ELSE m.react_to END, -1) AS my, COALESCE(CASE WHEN m.from_id = ?1 THEN m.react_to ELSE m.react_from END, -1) AS their,
       q.from_id = ?1 AS reply_mine, CASE q.media WHEN 'photo' THEN 'Một ảnh' WHEN 'audio' THEN 'Một đoạn ghi âm' ELSE substr(q.text, 1, 100) END AS reply_text
     FROM dm_messages m LEFT JOIN dm_messages q ON q.id = m.reply_to
     WHERE (m.from_id = ?1 AND m.to_id = ?2) OR (m.from_id = ?2 AND m.to_id = ?1) ORDER BY m.id DESC LIMIT 100`,
  ).bind(me.id, them.id).all<Line & { reply_mine: number | null; reply_text: string | null }>();
  const talk: Talk = { them, blocked: !!(await blocks(c.env.DB, me.id, them.id)), state: stateOf(await findLink(c.env.DB, me.id, them.id), me.id), messages: results.reverse().map(({ reply_mine, reply_text, ...m }) => ({ ...m, mine: !!m.mine, ...(reply_text !== null && { reply: { mine: !!reply_mine, text: reply_text } }), reacts: REACTIONS.map((_, r) => Number(m.my === r) + Number(m.their === r)) })) };
  return c.json(talk);
});

routes.post("/dm/with/:id", async (c) => {
  const me = await whoami(c);
  if (!me) return c.json(NO_ME, 401);
  const them = await findPerson(c.env.DB, c.req.param("id"));
  if (!them || them.id === me.id) return c.json(NO_ONE, 404);
  const input = await body(c);
  const parsed = parseMessage(input.text);
  if ("problem" in parsed) return c.json(parsed.problem, 400);
  if (await blocks(c.env.DB, me.id, them.id)) return c.json({ message: "Bạn đang chặn người này, bỏ chặn rồi mới DM được" }, 409);
  // Bị chặn thì vẫn thấy "đã gửi", để khỏi đổi cách phá
  if (await blocks(c.env.DB, them.id, me.id)) return c.json({ ok: true }, 201);
  const now = Date.now(), link = await findLink(c.env.DB, me.id, them.id);
  const state = stateOf(link, me.id);
  if (state === "asked") return c.json({ message: "Bấm Đồng ý rồi mới trả lời được" }, 409);
  // Tin đầu tiên cho người lạ mở ra một yêu cầu, người kia đồng ý thì hết bị giới hạn
  if (state === "none") {
    const opened = await c.env.DB.prepare(
      `INSERT OR IGNORE INTO dm_links (low, high, asked_by, created_at) SELECT ?1, ?2, ?3, ?4
       WHERE (SELECT COUNT(*) FROM dm_links WHERE asked_by = ?3 AND accepted_at IS NULL) < ?5`,
    ).bind(...pair(me.id, them.id), me.id, now, LIMITS.requests).run();
    if (!opened.meta.changes) return c.json({ message: "Bạn đang DM nhiều người lạ quá, đợi họ trả lời đã" }, 429);
  }
  // Đếm ngay trong câu lệnh, bấm gửi dồn dập cũng không lọt quá số tin
  const saved = await c.env.DB.prepare(
    `INSERT INTO dm_messages (from_id, to_id, text, created_at, reply_to) SELECT ?1, ?2, ?3, ?4,
       (SELECT id FROM dm_messages WHERE id = ?9 AND ((from_id = ?1 AND to_id = ?2) OR (from_id = ?2 AND to_id = ?1)))
     WHERE (SELECT COUNT(*) FROM dm_messages WHERE from_id = ?1 AND created_at > ?5) < ?6
       AND (?7 = 1 OR (SELECT COUNT(*) FROM dm_messages WHERE from_id = ?1 AND to_id = ?2) < ?8)`,
  ).bind(me.id, them.id, parsed.text, now, now - DAY, LIMITS.perDay, state === "open" ? 1 : 0, LIMITS.pending, Number(input.reply) || 0).run();
  if (!saved.meta.changes) return c.json({ message: state === "open" ? "Hôm nay nhắn nhiều quá rồi, mai tiếp nha" : `Gửi được ${LIMITS.pending} tin thôi, đợi họ đồng ý nha` }, 429);
  c.executionCtx.waitUntil(notify(c.env, them.id, new URL(c.req.url).origin));
  return c.json({ ok: true }, 201);
});

/** Gửi một ảnh hoặc một đoạn ghi âm. Chỉ khi hai người đã nhận DM của nhau. */
routes.post("/dm/media", async (c) => {
  const me = await whoami(c);
  if (!me) return c.json(NO_ME, 401);
  const input = await body(c);
  const them = await findPerson(c.env.DB, String(input.to));
  if (!them || them.id === me.id) return c.json(NO_ONE, 404);
  const kind = input.photo !== undefined ? "photo" : "audio";
  const data = fromBase64(input[kind]);
  const type = data && mediaType(kind, data, LIMITS);
  if (!data || !type) return c.json({ message: kind === "photo" ? "Ảnh này không đọc được, thử ảnh khác nha" : "Đoạn ghi âm này không dùng được, ghi lại ngắn hơn nha" }, 400);
  if (await blocks(c.env.DB, me.id, them.id)) return c.json({ message: "Bạn đang chặn người này, bỏ chặn rồi mới DM được" }, 409);
  if (stateOf(await findLink(c.env.DB, me.id, them.id), me.id) !== "open") return c.json({ message: "Hai người nhận DM của nhau rồi mới gửi ảnh, ghi âm được" }, 409);
  if (await blocks(c.env.DB, them.id, me.id)) return c.json({ ok: true }, 201);
  const used = await c.env.DB.prepare("SELECT COALESCE(SUM(LENGTH(data)), 0) AS n FROM dm_messages").first<{ n: number }>();
  if (used!.n + data.length > LIMITS.mediaTotal) return c.json({ message: "Kho ảnh và ghi âm đầy rồi, gửi chữ thôi nha" }, 507);
  const now = Date.now();
  const saved = await c.env.DB.prepare(
    `INSERT INTO dm_messages (from_id, to_id, text, created_at, media, media_type, data) SELECT ?1, ?2, '', ?3, ?4, ?5, ?6
     WHERE (SELECT COUNT(*) FROM dm_messages WHERE from_id = ?1 AND media <> '' AND created_at > ?7) < ?8`,
  ).bind(me.id, them.id, now, kind, type, data, now - DAY, LIMITS.mediaPerDay).run();
  if (!saved.meta.changes) return c.json({ message: `Một ngày gửi được ${LIMITS.mediaPerDay} ảnh và ghi âm thôi, mai tiếp nha` }, 429);
  c.executionCtx.waitUntil(notify(c.env, them.id, new URL(c.req.url).origin));
  return c.json({ ok: true }, 201);
});

/** File của một tin, chỉ người gửi và người nhận lấy được. */
routes.get("/dm/media/:id", async (c) => {
  const me = await whoami(c);
  if (!me) return c.json(NO_ME, 401);
  const row = await c.env.DB.prepare("SELECT data, media_type FROM dm_messages WHERE id = ?1 AND media <> '' AND (from_id = ?2 OR to_id = ?2)")
    .bind(Number(c.req.param("id")) || 0, me.id).first<{ data: ArrayBuffer | number[]; media_type: string }>();
  if (!row) return c.json({ message: "Không còn file này" }, 404);
  return c.body(new Uint8Array(row.data), 200, { "Content-Type": row.media_type, "X-Content-Type-Options": "nosniff", "Content-Security-Policy": "default-src 'none'" });
});

/** Thả hoặc gỡ (r = -1) cảm xúc ở một tin của cuộc nhắn đã nhận nhau. */
routes.put("/dm/react/:id", async (c) => {
  const me = await whoami(c);
  if (!me) return c.json(NO_ME, 401);
  const { r } = await body(c);
  if (typeof r !== "number" || !Number.isInteger(r) || r < -1 || r >= REACTIONS.length) return c.json({ message: "Không có cảm xúc này" }, 400);
  const done = await c.env.DB.prepare(
    `UPDATE dm_messages SET react_from = CASE WHEN from_id = ?2 THEN ?3 ELSE react_from END, react_to = CASE WHEN to_id = ?2 THEN ?3 ELSE react_to END
     WHERE id = ?1 AND (from_id = ?2 OR to_id = ?2)
       AND EXISTS (SELECT 1 FROM dm_links WHERE accepted_at IS NOT NULL AND low = MIN(from_id, to_id) AND high = MAX(from_id, to_id))
       AND NOT EXISTS (SELECT 1 FROM dm_blocks WHERE (owner_id = from_id AND blocked_id = to_id) OR (owner_id = to_id AND blocked_id = from_id))`,
  ).bind(Number(c.req.param("id")) || 0, me.id, r < 0 ? null : r).run();
  return done.meta.changes ? c.json({ ok: true }) : c.json({ message: "Không thả được ở tin này" }, 404);
});

routes.put("/dm/blocks/:id", async (c) => {
  const me = await whoami(c);
  if (!me) return c.json(NO_ME, 401);
  const { on } = await body(c);
  await c.env.DB.prepare(on ? "INSERT OR IGNORE INTO dm_blocks (owner_id, blocked_id) VALUES (?, ?)" : "DELETE FROM dm_blocks WHERE owner_id = ? AND blocked_id = ?")
    .bind(me.id, c.req.param("id")).run();
  return c.json({ ok: true });
});

routes.post("/dm/push", async (c) => {
  const me = await whoami(c);
  if (!me) return c.json(NO_ME, 401);
  const { endpoint } = await body(c);
  if (!isPushEndpoint(endpoint)) return c.json({ message: "Trình duyệt này chưa nhận được thông báo" }, 400);
  await c.env.DB.prepare("INSERT OR IGNORE INTO dm_push_subs (person_id, endpoint) SELECT ?1, ?2 WHERE (SELECT COUNT(*) FROM dm_push_subs WHERE person_id = ?1) < 5")
    .bind(me.id, endpoint).run();
  return c.json({ ok: true }, 201);
});

/** Tin mới nhất của từng người nhắn cho mình, cho cái chuông. */
routes.post("/dm/inbox", async (c) => {
  const me = await whoami(c);
  if (!me) return c.json({ items: [], now: Date.now() });
  const { results } = await c.env.DB.prepare(
    `WITH last AS (
       SELECT from_id, CASE media WHEN 'photo' THEN 'Gửi một ảnh' WHEN 'audio' THEN 'Gửi ghi âm' ELSE text END AS text, created_at FROM dm_messages m
       WHERE to_id = ?1 AND id = (SELECT MAX(id) FROM dm_messages x WHERE x.to_id = ?1 AND x.from_id = m.from_id)
     ), asking AS (
       SELECT asked_by AS other, created_at FROM dm_links WHERE (low = ?1 OR high = ?1) AND asked_by <> ?1 AND accepted_at IS NULL
     ), news AS (
       SELECT from_id AS other, 'message' AS kind, text, created_at AS at FROM last WHERE from_id NOT IN (SELECT other FROM asking)
       UNION ALL SELECT a.other, 'request', COALESCE(l.text, ''), COALESCE(l.created_at, a.created_at) FROM asking a LEFT JOIN last l ON l.from_id = a.other
       UNION ALL SELECT CASE WHEN low = ?1 THEN high ELSE low END, 'accepted', '', accepted_at FROM dm_links WHERE asked_by = ?1 AND accepted_at IS NOT NULL
     )
     SELECT n.other AS "from", p.name, n.kind, n.text, n.at FROM news n JOIN core_people p ON p.id = n.other
     WHERE n.other NOT IN (SELECT blocked_id FROM dm_blocks WHERE owner_id = ?1) ORDER BY n.at DESC LIMIT 20`,
  ).bind(me.id).all<DmNews>();
  return c.json({ items: results, now: Date.now() });
});

export async function cleanup({ DB }: Env): Promise<void> {
  const now = Date.now();
  await DB.batch([
    DB.prepare("DELETE FROM dm_messages WHERE created_at < ?").bind(now - LIMITS.keepDays * DAY),
    DB.prepare("DELETE FROM core_people WHERE seen_at < ?").bind(now - LIMITS.profileDays * DAY),
    // Yêu cầu không ai trả lời thì bỏ, cặp mất một người cũng bỏ
    DB.prepare("DELETE FROM dm_links WHERE (accepted_at IS NULL AND created_at < ?) OR low NOT IN (SELECT id FROM core_people) OR high NOT IN (SELECT id FROM core_people)")
      .bind(now - LIMITS.keepDays * DAY),
  ]);
}
