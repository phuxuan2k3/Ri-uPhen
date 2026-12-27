import { Hono, type Context } from "hono";
import { body, randomId, sha256, type App } from "../../../core/api.ts";
import { personOf } from "../../../core/people.ts";
import { isPushEndpoint, sendPush } from "../../../core/push.ts";
import { DAY, LIMITS, parseExpenses, parseMembers, parseTitle, plan, type Group, type GroupData, type Member, type PaidNews } from "../shared.ts";

// Số tài khoản không bao giờ tới đây: nó nằm sau dấu # của link. Máy chủ cũng chỉ nhặt đúng các trường trong shared.ts.

interface Row { id: string; owner_hash: string; title: string; members: string; expenses: string; transfers: string; version: number; rev: number }

const NOT_FOUND = { message: "Không tìm thấy nhóm này. Có thể đã hết hạn hoặc bị xóa." };
const BUSY = { message: "Đông người bấm quá, thử lại phát nữa nhé" };
const STALE = { message: "Nhóm vừa được sửa, số tiền đã tính lại. Bạn coi lại nhé." };

export const expiry = () => Date.now() - LIMITS.keepDays * DAY;

export const findGroup = (db: D1Database, id: string) =>
  db.prepare("SELECT * FROM split_groups WHERE id = ? AND last_active > ?").bind(id, expiry()).first<Row>();

export const readGroup = (row: Row): Group => ({
  id: row.id, title: row.title, version: row.version,
  members: JSON.parse(row.members), expenses: JSON.parse(row.expenses), transfers: JSON.parse(row.transfers),
});

/** Sai mã quản lý thì coi như không có nhóm. */
const isOwner = async (c: Context<App>, row: Row) => (await sha256(c.req.header("x-owner-token") ?? "")) === row.owner_hash;

const withIds = (members: Member[]) => members.map((m) => ({ ...m, id: m.id || randomId(4) }));

/**
 * Đọc nhóm, sửa, rồi ghi lại nếu chưa ai ghi chen vào; bị chen thì làm lại từ bản mới.
 * edit trả về bản mới, hoặc lời báo lỗi kèm mã HTTP.
 */
async function change(
  c: Context<App>, ownerOnly: boolean,
  edit: (group: Group) => { group: Group } | { message: string; status: 400 | 409 },
) {
  for (let tries = 0; tries < 6; tries++) {
    const row = await findGroup(c.env.DB, c.req.param("id")!);
    if (!row || (ownerOnly && !(await isOwner(c, row)))) return c.json(NOT_FOUND, 404);
    const result = edit(readGroup(row));
    if ("message" in result) return c.json({ message: result.message }, result.status);
    const { group } = result;
    const saved = await c.env.DB.prepare(
      `UPDATE split_groups SET title = ?, members = ?, expenses = ?, transfers = ?, version = ?, claimed = MAX(claimed, ?),
         rev = rev + 1, last_active = ? WHERE id = ? AND rev = ?`,
    ).bind(group.title, JSON.stringify(group.members), JSON.stringify(group.expenses), JSON.stringify(group.transfers), group.version,
      group.transfers.some((t) => t.paid) ? 1 : 0, Date.now(), row.id, row.rev).run();
    if (saved.meta.changes) return c.json(group);
  }
  return c.json(BUSY, 409);
}

export const routes = new Hono<App>();

routes.post("/split/groups", async (c) => {
  const input = await body(c);
  const title = parseTitle(input.title);
  if ("message" in title) return c.json(title, 400);
  const members = parseMembers(input.members);
  if ("message" in members) return c.json(members, 400);
  const id = randomId(10), token = randomId(32);
  const group: Group = { id, version: 1, title: title.value, members: withIds(members.value), expenses: [], transfers: [] };
  await c.env.DB.prepare(
    "INSERT INTO split_groups (id, owner_hash, title, members, expenses, transfers, created_at, last_active) VALUES (?1, ?2, ?3, ?4, '[]', '[]', ?5, ?5)",
  ).bind(id, await sha256(token), group.title, JSON.stringify(group.members), Date.now()).run();
  return c.json({ group, token }, 201);
});

/** first=1: máy này mở nhóm lần đầu, và không phải máy người tạo. Chỉ để đếm. */
routes.get("/split/groups/:id", async (c) => {
  const row = await findGroup(c.env.DB, c.req.param("id"));
  if (!row) return c.json(NOT_FOUND, 404);
  await c.env.DB.prepare("UPDATE split_groups SET last_active = ?, opens = opens + ? WHERE id = ?")
    .bind(Date.now(), c.req.query("first") === "1" ? 1 : 0, row.id).run();
  return c.json(readGroup(row));
});

/** Ảnh của những người đã nhận mình là ai trong nhóm. */
routes.get("/split/groups/:id/faces", async (c) => {
  const { results } = await c.env.DB.prepare(
    "SELECT f.member, p.id AS person, p.avatar_rev AS avatar FROM split_faces f JOIN core_people p ON p.id = f.person WHERE f.group_id = ?",
  ).bind(c.req.param("id")).all<{ member: string; person: string; avatar: number }>();
  return c.json(results);
});

/** Máy này là thành viên nào. Ai có link cũng chọn được tên, nên người chọn sau thay người chọn trước. */
routes.put("/split/groups/:id/faces", async (c) => {
  const input = await body(c);
  const row = await findGroup(c.env.DB, c.req.param("id"));
  if (!row) return c.json(NOT_FOUND, 404);
  const me = await personOf(c.env.DB, input.me);
  const member = readGroup(row).members.find((m) => m.id === input.member);
  if (!me || !member) return c.json({ message: "Không nhận ra bạn là ai trong nhóm" }, 400);
  await c.env.DB.batch([
    c.env.DB.prepare("DELETE FROM split_faces WHERE group_id = ? AND person = ?").bind(row.id, me.id),
    c.env.DB.prepare("INSERT OR REPLACE INTO split_faces (group_id, member, person) VALUES (?, ?, ?)").bind(row.id, member.id, me.id),
  ]);
  return c.json({ ok: true });
});

/** Người tạo sửa tên, người, khoản chi. */
routes.put("/split/groups/:id", async (c) => {
  const input = await body(c);
  return change(c, true, (old) => {
    if (input.version !== old.version) return { ...STALE, status: 409 };
    const title = parseTitle(input.title);
    if ("message" in title) return { ...title, status: 400 };
    const members = parseMembers(input.members, old.members.map((m) => m.id));
    if ("message" in members) return { ...members, status: 400 };
    const data: GroupData = { title: title.value, members: withIds(members.value), expenses: [], transfers: old.transfers };
    const gone = old.members.filter((m) => !data.members.some((x) => x.id === m.id));
    const expenses = Array.isArray(input.expenses) ? (input.expenses as Partial<GroupData["expenses"][number]>[]) : [];
    const stuck = gone.find((m) => expenses.some((e) => e?.payer === m.id || (Array.isArray(e?.among) && e.among.includes(m.id)))
      || old.transfers.some((t) => t.paid && (t.from === m.id || t.to === m.id)));
    if (stuck) return { message: `${stuck.name} đang dính tiền nong, chưa bỏ ra được`, status: 400 };
    const parsed = parseExpenses(expenses, data.members);
    if ("message" in parsed) return { ...parsed, status: 400 };
    data.expenses = parsed.value;
    return { group: { ...data, id: old.id, version: old.version + 1, transfers: plan(data, () => randomId(6)) } };
  });
});

async function notifyOwner(env: Env, group: string, origin: string): Promise<void> {
  const { results } = await env.DB.prepare("SELECT endpoint FROM split_push_subs WHERE group_id = ?").bind(group).all<{ endpoint: string }>();
  for (const endpoint of await sendPush(env, results.map((r) => r.endpoint), group, origin))
    await env.DB.prepare("DELETE FROM split_push_subs WHERE endpoint = ?").bind(endpoint).run();
}

/** Ai có link cũng bấm "Chuyển rồi" được; chỉ người tạo bỏ dấu được. */
async function mark(c: Context<App>, paid: boolean) {
  const row = paid ? await findGroup(c.env.DB, c.req.param("id")!) : null;
  const owner = !!row && (await isOwner(c, row));
  let news = false; // người khác vừa báo đã chuyển thì báo cho người tạo
  const res = await change(c, !paid, (group) => {
    const found = group.transfers.find((t) => t.id === c.req.param("transfer"));
    if (!found) return { ...STALE, status: 409 };
    news = paid && !found.paid && !owner;
    return { group: { ...group, transfers: group.transfers.map((t) => (t === found ? { ...t, paid, paidAt: news ? Date.now() : paid ? t.paidAt : undefined } : t)) } };
  });
  if (news && res.ok) c.executionCtx.waitUntil(notifyOwner(c.env, row!.id, new URL(c.req.url).origin));
  return res;
}

routes.put("/split/groups/:id/paid/:transfer", (c) => mark(c, true));
routes.delete("/split/groups/:id/paid/:transfer", (c) => mark(c, false));

routes.post("/split/groups/:id/push", async (c) => {
  const row = await findGroup(c.env.DB, c.req.param("id"));
  if (!row || !(await isOwner(c, row))) return c.json(NOT_FOUND, 404);
  const { endpoint } = await body(c);
  if (!isPushEndpoint(endpoint)) return c.json({ message: "Trình duyệt này chưa nhận được thông báo" }, 400);
  await c.env.DB.prepare("INSERT OR IGNORE INTO split_push_subs (group_id, endpoint) SELECT ?1, ?2 WHERE (SELECT COUNT(*) FROM split_push_subs WHERE group_id = ?1) < 5")
    .bind(row.id, endpoint).run();
  return c.json({ ok: true }, 201);
});

/** Ai đã báo chuyển tiền trong các nhóm của máy này. */
routes.post("/split/inbox", async (c) => {
  const { groups } = await body(c);
  const items: PaidNews[] = [];
  for (const g of Array.isArray(groups) ? (groups.slice(0, 20) as Record<string, unknown>[]) : []) {
    const row = await findGroup(c.env.DB, String(g?.id));
    if (!row || (await sha256(String(g?.token))) !== row.owner_hash) continue;
    const group = readGroup(row);
    for (const t of group.transfers) if (t.paid && t.paidAt)
      items.push({ group: group.id, title: group.title, name: group.members.find((m) => m.id === t.from)?.name ?? "Ai đó", amount: t.amount, at: t.paidAt });
  }
  return c.json({ items: items.sort((a, b) => b.at - a.at).slice(0, 20), now: Date.now() });
});

routes.delete("/split/groups/:id", async (c) => {
  const row = await findGroup(c.env.DB, c.req.param("id"));
  if (!row || !(await isOwner(c, row))) return c.json(NOT_FOUND, 404);
  await c.env.DB.prepare("DELETE FROM split_groups WHERE id = ?").bind(row.id).run();
  return c.json({ ok: true });
});
