import { Hono, type Context } from "hono";
import { body, DAY, type App } from "../../../core/api.ts";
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
    `SELECT p.id, p.name, p.avatar_rev AS avatar, l.asked_by, l.accepted_at, m.text, m.from_id = ?1 AS mine, COALESCE(m.created_at, l.accepted_at, l.created_at) AS at
     FROM dm_links l
     JOIN core_people p ON p.id = CASE WHEN l.low = ?1 THEN l.high ELSE l.low END
     LEFT JOIN dm_messages m ON m.id = (SELECT MAX(id) FROM dm_messages x WHERE (x.from_id = ?1 AND x.to_id = p.id) OR (x.from_id = p.id AND x.to_id = ?1))
     WHERE (l.low = ?1 OR l.high = ?1) AND p.id NOT IN (SELECT blocked_id FROM dm_blocks WHERE owner_id = ?1)
     ORDER BY at DESC LIMIT 50`,
  ).bind(me.id).all<ThreadRow & LinkRow>();
  return c.json({ threads: results.map(({ asked_by, accepted_at, ...r }) => ({ ...r, mine: !!r.mine, state: stateOf({ asked_by, accepted_at }, me.id) })), now: Date.now() });
});

/** Xin nhắn riêng. Người kia đã xin mình rồi thì coi như đồng ý. */
routes.post("/dm/requests/:id", async (c) => {
  const me = await whoami(c);
  if (!me) return c.json(NO_ME, 401);
  const them = await findPerson(c.env.DB, c.req.param("id"));
  if (!them || them.id === me.id) return c.json(NO_ONE, 404);
  if (await blocks(c.env.DB, me.id, them.id)) return c.json({ message: "Bạn đang chặn người này, bỏ chặn rồi mới nhắn được" }, 409);
  // Bị chặn thì vẫn thấy "đã gửi", để khỏi đổi cách phá
  if (await blocks(c.env.DB, them.id, me.id)) return c.json({ state: "waiting" }, 201);
  const now = Date.now(), link = await findLink(c.env.DB, me.id, them.id);
  if (link && (link.accepted_at || link.asked_by === me.id)) return c.json({ state: stateOf(link, me.id) });
  if (link) {
    await c.env.DB.prepare("UPDATE dm_links SET accepted_at = ? WHERE low = ? AND high = ?").bind(now, ...pair(me.id, them.id)).run();
  } else {
    const saved = await c.env.DB.prepare(
      `INSERT OR IGNORE INTO dm_links (low, high, asked_by, created_at) SELECT ?1, ?2, ?3, ?4
       WHERE (SELECT COUNT(*) FROM dm_links WHERE asked_by = ?3 AND accepted_at IS NULL) < ?5`,
    ).bind(...pair(me.id, them.id), me.id, now, LIMITS.requests).run();
    if (!saved.meta.changes) return c.json({ message: "Bạn đang xin nhiều người quá, đợi họ trả lời đã" }, 429);
  }
  c.executionCtx.waitUntil(notify(c.env, them.id, new URL(c.req.url).origin));
  return c.json({ state: link ? "open" : "waiting" }, 201);
});

/** Đồng ý hoặc từ chối yêu cầu người kia gửi mình. */
routes.put("/dm/requests/:id", async (c) => {
  const me = await whoami(c);
  if (!me) return c.json(NO_ME, 401);
  const them = c.req.param("id"), { accept } = await body(c);
  const link = await findLink(c.env.DB, me.id, them);
  if (stateOf(link, me.id) !== "asked") return c.json({ message: "Không còn yêu cầu nào ở đây" }, 409);
  await c.env.DB.prepare(accept ? "UPDATE dm_links SET accepted_at = ?3 WHERE low = ?1 AND high = ?2" : "DELETE FROM dm_links WHERE low = ?1 AND high = ?2 AND ?3 > 0")
    .bind(...pair(me.id, them), Date.now()).run();
  if (accept) c.executionCtx.waitUntil(notify(c.env, them, new URL(c.req.url).origin));
  return c.json({ ok: true });
});

routes.get("/dm/with/:id", async (c) => {
  const me = await whoami(c);
  if (!me) return c.json(NO_ME, 401);
  const them = await findPerson(c.env.DB, c.req.param("id"));
  if (!them || them.id === me.id) return c.json(NO_ONE, 404);
  const { results } = await c.env.DB.prepare(
    `SELECT id, from_id = ?1 AS mine, text, created_at AS at FROM dm_messages
     WHERE (from_id = ?1 AND to_id = ?2) OR (from_id = ?2 AND to_id = ?1) ORDER BY id DESC LIMIT 100`,
  ).bind(me.id, them.id).all<Line>();
  const talk: Talk = { them, blocked: !!(await blocks(c.env.DB, me.id, them.id)), state: stateOf(await findLink(c.env.DB, me.id, them.id), me.id), messages: results.reverse().map((m) => ({ ...m, mine: !!m.mine })) };
  return c.json(talk);
});

routes.post("/dm/with/:id", async (c) => {
  const me = await whoami(c);
  if (!me) return c.json(NO_ME, 401);
  const them = await findPerson(c.env.DB, c.req.param("id"));
  if (!them || them.id === me.id) return c.json(NO_ONE, 404);
  const parsed = parseMessage((await body(c)).text);
  if ("problem" in parsed) return c.json(parsed.problem, 400);
  if (await blocks(c.env.DB, me.id, them.id)) return c.json({ message: "Bạn đang chặn người này, bỏ chặn rồi mới nhắn được" }, 409);
  // Bị chặn thì vẫn thấy "đã gửi", để khỏi đổi cách phá
  if (await blocks(c.env.DB, them.id, me.id)) return c.json({ ok: true }, 201);
  if (stateOf(await findLink(c.env.DB, me.id, them.id), me.id) !== "open") return c.json({ message: "Người kia đồng ý thì mới nhắn được" }, 409);
  const now = Date.now();
  const saved = await c.env.DB.prepare(
    `INSERT INTO dm_messages (from_id, to_id, text, created_at) SELECT ?1, ?2, ?3, ?4
     WHERE (SELECT COUNT(*) FROM dm_messages WHERE from_id = ?1 AND created_at > ?5) < ?6`,
  ).bind(me.id, them.id, parsed.text, now, now - DAY, LIMITS.perDay).run();
  if (!saved.meta.changes) return c.json({ message: "Hôm nay nhắn nhiều quá rồi, mai tiếp nha" }, 429);
  c.executionCtx.waitUntil(notify(c.env, them.id, new URL(c.req.url).origin));
  return c.json({ ok: true }, 201);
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
    `WITH news AS (
       SELECT m.from_id AS other, 'message' AS kind, m.text, m.created_at AS at FROM dm_messages m
       WHERE m.to_id = ?1 AND m.id = (SELECT MAX(id) FROM dm_messages x WHERE x.to_id = ?1 AND x.from_id = m.from_id)
       UNION ALL SELECT asked_by, 'request', '', created_at FROM dm_links WHERE (low = ?1 OR high = ?1) AND asked_by <> ?1 AND accepted_at IS NULL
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
