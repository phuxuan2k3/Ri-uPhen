import { Hono, type Context } from "hono";
import { body, randomId, sha256, type App } from "../../../core/api.ts";
import { personOf } from "../../../core/people.ts";
import { isPushEndpoint, sendPush } from "../../../core/push.ts";
import { expiryOf, isComing, LIMITS, outcome, parseBallot, parsePlan, type Answer, type Decision, type NewsItem, type PlanInbox, type PlanView, type Soon, type Vote } from "../shared.ts";

interface PlanRow {
  id: string;
  owner_hash: string;
  owner_name: string;
  title: string;
  times: string;
  places: string;
  close_at: number;
  picked_time: number | null;
  picked_place: number | null;
  created_at: number;
  owner_person?: string | null;
  owner_avatar?: number | null;
  reminded?: number | null;
}
interface VoteRow { id: number; plan_id: string; token_hash: string; name: string; answer: Answer; times: string; places: string; reason: string | null; present: number | null; person?: string | null; avatar?: number | null }

interface Found {
  row: PlanRow;
  times: number[];
  places: string[];
  votes: (Vote & { hash: string })[];
  decided: PlanView["decided"];
}

/** Ghép một kèo với các phiếu và tính kết quả lúc này. null là đã tới hạn xóa. */
function read(row: PlanRow, voteRows: VoteRow[], now: number): Found | null {
  const times = JSON.parse(row.times) as number[], places = JSON.parse(row.places) as string[];
  const votes = voteRows.map((v) => ({
    id: v.id, name: v.name, answer: v.answer, times: JSON.parse(v.times) as number[], places: JSON.parse(v.places) as number[],
    reason: v.reason, present: v.present === null ? null : v.present === 1, hash: v.token_hash,
    ...(v.person && { person: v.person, avatar: v.avatar ?? 0 }),
  }));
  const picked: Decision | null = row.picked_time === null ? null : { time: row.picked_time, place: row.picked_place };
  const decided = outcome({ times, places, closeAt: row.close_at, picked }, votes, now);
  if (decided && now >= expiryOf(times[decided.time]!, row.created_at)) return null;
  return { row, times, places, votes, decided };
}

export async function findPlan(db: D1Database, id: string): Promise<Found | null> {
  const now = Date.now();
  const [plans, votes] = await db.batch([
    db.prepare("SELECT l.*, p.avatar_rev AS owner_avatar FROM plan_plans l LEFT JOIN core_people p ON p.id = l.owner_person WHERE l.id = ? AND l.expires_at > ?").bind(id, now),
    db.prepare("SELECT v.*, p.avatar_rev AS avatar FROM plan_votes v LEFT JOIN core_people p ON p.id = v.person WHERE v.plan_id = ? ORDER BY v.id").bind(id),
  ]);
  const row = plans!.results[0] as PlanRow | undefined;
  return row ? read(row, votes!.results as VoteRow[], now) : null;
}

const tokenHash = (c: Context<App>) => sha256(c.req.header("x-owner-token") ?? "");
/** Tìm kèo của người đang gọi. Sai mã cũng trả null, để không lộ kèo có tồn tại hay không. */
async function findOwned(c: Context<App>, id: string): Promise<Found | null> {
  const found = await findPlan(c.env.DB, id);
  return found && (await tokenHash(c)) === found.row.owner_hash ? found : null;
}

/** Báo cho các máy của người tạo. */
async function notifyOwner(env: Env, planId: string, origin: string): Promise<void> {
  const { results } = await env.DB.prepare("SELECT endpoint FROM plan_push_subs WHERE plan_id = ? AND token_hash IS NULL").bind(planId).all<{ endpoint: string }>();
  for (const endpoint of await sendPush(env, results.map((r) => r.endpoint), planId, origin))
    await env.DB.prepare("DELETE FROM plan_push_subs WHERE endpoint = ?").bind(endpoint).run();
}

/** Đọc nhiều kèo một lượt, bỏ kèo đã hết hạn. */
async function findMany(db: D1Database, where: string, value: unknown, now: number): Promise<Found[]> {
  const [plans, votes] = await db.batch([
    db.prepare(`SELECT * FROM plan_plans WHERE expires_at > ?2 AND ${where}`).bind(value, now),
    db.prepare(`SELECT * FROM plan_votes WHERE plan_id IN (SELECT id FROM plan_plans WHERE expires_at > ?2 AND ${where}) ORDER BY id`).bind(value, now),
  ]);
  return (plans!.results as PlanRow[]).flatMap((row) => read(row, (votes!.results as VoteRow[]).filter((v) => v.plan_id === row.id), now) ?? []);
}

/** Giờ hẹn của kèo đã chốt và sắp tới, null là chưa tới lúc nhắc. */
function soonAt({ decided, times }: Found, now: number): number | null {
  const at = decided && times[decided.time]!;
  return at && at > now && at - now <= LIMITS.remindBefore ? at : null;
}

/** Nhắc người tạo và những ai không xù, mỗi giờ hẹn một lần. Chạy cùng việc dọn mỗi giờ. */
async function remind(env: Env, now: number): Promise<void> {
  const due = "reminded IS NOT ?1 AND (picked_time IS NOT NULL OR close_at <= ?2) AND json_extract(times, '$[#-1]') > ?2";
  for (const found of await findMany(env.DB, due, -1, now)) {
    const at = soonAt(found, now);
    if (!at || found.row.reminded === at) continue;
    await env.DB.prepare("UPDATE plan_plans SET reminded = ? WHERE id = ?").bind(at, found.row.id).run();
    const coming = JSON.stringify(found.votes.filter((v) => v.answer !== "no").map((v) => v.hash));
    const { results } = await env.DB.prepare(
      "SELECT endpoint, origin FROM plan_push_subs WHERE plan_id = ?1 AND (token_hash IS NULL OR token_hash IN (SELECT value FROM json_each(?2)))",
    ).bind(found.row.id, coming).all<{ endpoint: string; origin: string | null }>();
    for (const origin of new Set(results.map((r) => r.origin))) {
      if (!origin) continue; // đăng ký từ bản cũ: mở lại kèo là có
      for (const endpoint of await sendPush(env, results.filter((r) => r.origin === origin).map((r) => r.endpoint), found.row.id, origin))
        await env.DB.prepare("DELETE FROM plan_push_subs WHERE endpoint = ?").bind(endpoint).run();
    }
  }
}

const NOT_FOUND = { message: "Không tìm thấy kèo. Có thể kèo đã qua và bị xóa." };
const CLOSED = { message: "Kèo chốt rồi, không đổi phiếu được nữa" };

export const routes = new Hono<App>();

routes.post("/plans", async (c) => {
  const input = await body(c);
  const now = Date.now();
  const parsed = parsePlan(input, now);
  if ("problem" in parsed) return c.json(parsed.problem, 400);
  const { name, title, times, places, closeAt } = parsed.plan;
  const id = randomId(8);
  const token = randomId(32);
  const hash = await sha256(token);
  const source = typeof input.source === "string" && /^[a-z0-9]{8}$/.test(input.source) ? input.source : null;
  const me = (await personOf(c.env.DB, input.me))?.id ?? null;
  const all = (list: unknown[]) => JSON.stringify(list.map((_, i) => i));
  await c.env.DB.batch([
    c.env.DB.prepare(
      `INSERT INTO plan_plans (id, owner_hash, owner_name, title, times, places, close_at, source_id, created_at, expires_at, owner_person)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).bind(id, hash, name, title, JSON.stringify(times), JSON.stringify(places), closeAt, source, now, expiryOf(times.at(-1)!, now), me),
    // Người rủ thì đương nhiên đi, mốc và chỗ nào cũng được. Sửa phiếu như mọi người.
    c.env.DB.prepare(
      "INSERT INTO plan_votes (plan_id, token_hash, name, answer, times, places, created_at, updated_at, person) VALUES (?1, ?2, ?3, 'go', ?4, ?5, ?6, ?6, ?7)",
    ).bind(id, hash, name, all(times), all(places), now, me),
  ]);
  return c.json({ id, token }, 201);
});

routes.get("/plans/:id", async (c) => {
  const found = await findPlan(c.env.DB, c.req.param("id"));
  if (!found) return c.json(NOT_FOUND, 404);
  const { row, times, places, votes, decided } = found;
  const mine = await tokenHash(c);
  const view: PlanView = {
    id: row.id, host: row.owner_name, ...(row.owner_person && { hostPerson: { id: row.owner_person, avatar: row.owner_avatar ?? 0 } }), title: row.title, times, places, closeAt: row.close_at, decided,
    votes: votes.map(({ hash: _, ...vote }) => vote),
    me: votes.find((v) => v.hash === mine)?.id ?? null, owner: mine === row.owner_hash, now: Date.now(),
  };
  return c.json(view);
});

/** Gửi hoặc sửa phiếu của máy này. Mã do máy tự tạo, nên mạng chập chờn gửi lại cũng không thành hai phiếu. */
routes.put("/plans/:id/vote", async (c) => {
  const input = await body(c);
  if (!/^[a-z0-9]{32}$/.test(c.req.header("x-owner-token") ?? "")) return c.json({ message: "Máy này chưa có mã phiếu, tải lại trang nhé" }, 400);
  const found = await findPlan(c.env.DB, c.req.param("id"));
  if (!found) return c.json(NOT_FOUND, 404);
  if (found.decided) return c.json(CLOSED, 409);
  const parsed = parseBallot(input, found);
  if ("problem" in parsed) return c.json(parsed.problem, 400);
  const { name, ballot } = parsed;
  const hash = await tokenHash(c);
  const me = (await personOf(c.env.DB, input.me))?.id ?? null;
  // Kiểm tra còn mở và còn chỗ ngay trong câu lệnh, phòng khi kèo vừa chốt hoặc nhiều người gửi cùng lúc.
  const saved = await c.env.DB.prepare(
    `INSERT INTO plan_votes (plan_id, token_hash, name, answer, times, places, reason, created_at, updated_at, person)
     SELECT id, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?8, ?10 FROM plan_plans WHERE id = ?1 AND picked_time IS NULL AND close_at > ?8
       AND (EXISTS (SELECT 1 FROM plan_votes WHERE plan_id = ?1 AND token_hash = ?2)
         OR (SELECT COUNT(*) FROM plan_votes WHERE plan_id = ?1) < ?9)
     ON CONFLICT (plan_id, token_hash) DO UPDATE SET name = excluded.name, answer = excluded.answer, times = excluded.times,
       places = excluded.places, reason = excluded.reason, updated_at = excluded.updated_at, person = COALESCE(excluded.person, person)`,
  ).bind(found.row.id, hash, name, ballot.answer, JSON.stringify(ballot.times), JSON.stringify(ballot.places), ballot.reason, Date.now(), LIMITS.people, me).run();
  if (!saved.meta.changes) return c.json(found.votes.length >= LIMITS.people ? { message: `Kèo đủ ${LIMITS.people} người rồi` } : CLOSED, 409);
  if (hash !== found.row.owner_hash) c.executionCtx.waitUntil(notifyOwner(c.env, found.row.id, new URL(c.req.url).origin));
  return c.json({ ok: true });
});

/** Người tạo chốt sớm, hoặc đổi giờ và chỗ đã chốt. */
routes.put("/plans/:id/decision", async (c) => {
  const found = await findOwned(c, c.req.param("id"));
  if (!found) return c.json(NOT_FOUND, 404);
  const { row, times, places } = found;
  const input = await body(c);
  const at = typeof input.time === "number" ? times[input.time] : undefined;
  const place = places.length ? input.place : null;
  if (at === undefined || (place !== null && (typeof place !== "number" || places[place] === undefined))) return c.json({ message: "Kèo không có lựa chọn này" }, 400);
  if (at <= Date.now()) return c.json({ message: "Giờ này qua mất rồi, chọn giờ khác nhé" }, 400);
  await c.env.DB.batch([
    c.env.DB.prepare("UPDATE plan_plans SET picked_time = ?, picked_place = ?, expires_at = ? WHERE id = ?").bind(input.time, place, expiryOf(at, row.created_at), row.id),
    c.env.DB.prepare("UPDATE plan_votes SET present = NULL WHERE plan_id = ?").bind(row.id), // dời giờ thì điểm danh lại
  ]);
  return c.json({ ok: true });
});

/** Điểm danh sau giờ hẹn: gửi các phiếu không tới, còn lại là có mặt. Gửi lại thì thay. */
routes.put("/plans/:id/attendance", async (c) => {
  const found = await findOwned(c, c.req.param("id"));
  if (!found) return c.json(NOT_FOUND, 404);
  const { decided, times, votes, row } = found;
  if (!decided || Date.now() < times[decided.time]!) return c.json({ message: "Chưa tới giờ hẹn, khoan điểm danh" }, 409);
  const { absent } = await body(c);
  const coming = votes.filter((v) => isComing(v, decided.time)).map((v) => v.id);
  if (!Array.isArray(absent) || !absent.every((id) => coming.includes(id))) return c.json({ message: "Người này không hẹn đi" }, 400);
  await c.env.DB.prepare(
    "UPDATE plan_votes SET present = id NOT IN (SELECT value FROM json_each(?1)) WHERE plan_id = ?2 AND id IN (SELECT value FROM json_each(?3))",
  ).bind(JSON.stringify(absent), row.id, JSON.stringify(coming)).run();
  return c.json({ ok: true });
});

/** Người tạo nhận cả tin trả lời lẫn lời nhắc; người trả lời chỉ nhận lời nhắc trước giờ hẹn. */
routes.post("/plans/:id/push", async (c) => {
  const found = await findPlan(c.env.DB, c.req.param("id"));
  const hash = await tokenHash(c);
  const owner = hash === found?.row.owner_hash;
  if (!found || (!owner && !found.votes.some((v) => v.hash === hash))) return c.json(NOT_FOUND, 404);
  const { endpoint } = await body(c);
  if (!isPushEndpoint(endpoint)) return c.json({ message: "Trình duyệt này chưa nhận được thông báo" }, 400);
  await c.env.DB.prepare( // tối đa 5 máy cho mỗi người
    `INSERT INTO plan_push_subs (plan_id, endpoint, token_hash, origin)
     SELECT ?1, ?2, ?3, ?4 WHERE (SELECT COUNT(*) FROM plan_push_subs WHERE plan_id = ?1 AND token_hash IS ?3) < 5
     ON CONFLICT (plan_id, endpoint) DO UPDATE SET origin = excluded.origin`,
  ).bind(found.row.id, endpoint, owner ? null : hash, new URL(c.req.url).origin).run();
  return c.json({ ok: true }, 201);
});

/** Ai vừa trả lời các kèo mình tạo: 30 tin gần nhất, kèm số tin mới. Kèo và mã sai thì bỏ qua. */
routes.post("/plans/inbox", async (c) => {
  const { plans, joined } = await body(c);
  const now = Date.now();
  const hashed = (list: unknown) => Promise.all((Array.isArray(list) ? list.slice(0, 20) : []).map(async (p: Record<string, unknown> | null) =>
    ({ id: String(p?.id), hash: await sha256(String(p?.token)), since: Number(p?.since) || 0 })));
  const owned = await hashed(plans), others = await hashed(joined);
  const asked = JSON.stringify(owned);
  const mine = `WITH mine AS (SELECT p.id, p.title, p.owner_hash, j.value ->> 'since' AS since FROM json_each(?1) j
    JOIN plan_plans p ON p.id = j.value ->> 'id' AND p.owner_hash = j.value ->> 'hash' WHERE p.expires_at > ?2)`;
  const query = (sql: string) => c.env.DB.prepare(`${mine} ${sql}`).bind(asked, now);
  const answered = "mine JOIN plan_votes v ON v.plan_id = mine.id AND v.token_hash <> mine.owner_hash";
  const [items, fresh, alive] = await c.env.DB.batch([
    query(`SELECT mine.id AS plan, mine.title, v.name, v.answer, v.reason, v.updated_at AS at FROM ${answered} ORDER BY v.updated_at DESC LIMIT 30`),
    query(`SELECT mine.id, COUNT(*) AS n FROM ${answered} WHERE v.updated_at > mine.since GROUP BY mine.id`),
    query("SELECT id FROM mine"),
  ]);
  const counts: Record<string, number> = Object.fromEntries((fresh!.results as { id: string; n: number }[]).map((r) => [r.id, r.n]));
  const soon: Soon[] = [];
  const all = [...owned, ...others];
  for (const found of all.length ? await findMany(c.env.DB, "id IN (SELECT value FROM json_each(?1))", JSON.stringify(all.map((p) => p.id)), now) : []) {
    const time = soonAt(found, now);
    const me = time && all.find((p) => p.id === found.row.id && (p.hash === found.row.owner_hash || found.votes.some((v) => v.hash === p.hash && v.answer !== "no")));
    if (!time || !me) continue;
    const { decided, row, places } = found;
    const at = Math.max(time - LIMITS.remindBefore, decided!.auto ? row.close_at : 0);
    soon.push({ plan: row.id, title: row.title, time, place: decided!.place === null ? null : places[decided!.place]!, at });
    if (at > me.since) counts[row.id] = (counts[row.id] ?? 0) + 1;
  }
  const inbox: PlanInbox = {
    items: items!.results as NewsItem[],
    soon,
    fresh: counts,
    alive: (alive!.results as { id: string }[]).map((r) => r.id),
    now,
  };
  return c.json(inbox);
});

/** Dọn mỗi giờ. Kèo tự chốt vào mốc sớm thì tới hạn trước expires_at, nên phải tính lại kết quả của nó. */
export async function cleanup(env: Env): Promise<void> {
  const { DB } = env;
  const now = Date.now();
  await remind(env, now);
  await DB.prepare("DELETE FROM plan_plans WHERE expires_at <= ?").bind(now).run();
  const due = `SELECT * FROM plan_plans WHERE picked_time IS NULL AND close_at <= ?1 AND json_extract(times, '$[0]') <= ?2`;
  const early = now - LIMITS.keepAfterDays * 86_400_000;
  const [plans, votes] = await DB.batch([
    DB.prepare(due).bind(now, early),
    DB.prepare(`SELECT * FROM plan_votes WHERE plan_id IN (SELECT id FROM (${due}))`).bind(now, early),
  ]);
  const gone = (plans!.results as PlanRow[]).filter((row) => !read(row, (votes!.results as VoteRow[]).filter((v) => v.plan_id === row.id), now)).map((row) => row.id);
  if (gone.length) await DB.prepare("DELETE FROM plan_plans WHERE id IN (SELECT value FROM json_each(?))").bind(JSON.stringify(gone)).run();
}
