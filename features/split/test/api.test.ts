import { readdirSync, readFileSync } from "node:fs";
import { afterAll, beforeAll, expect, it } from "vitest";
import { getPlatformProxy } from "wrangler";
import { api } from "../../../worker/api.ts";
import worker from "../../../worker/index.ts";
import type { Group } from "../shared.ts";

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

async function call(method: string, path: string, data?: unknown, token?: string) {
  const res = await api.request(`/api/split${path}`, {
    method,
    headers: { "Content-Type": "application/json", ...(token && { "x-owner-token": token }) },
    body: data === undefined ? undefined : JSON.stringify(data),
  }, env, ctx);
  return { status: res.status, body: (await res.json()) as any };
}
const create = async () => (await call("POST", "/groups", { title: "Lẩu cua", members: [{ name: "Bống" }, { name: "Tí" }, { name: "Na" }] })).body as { group: Group; token: string };
/** Nhóm có một khoản: Bống trả 300.000 cho cả ba. */
async function withExpense() {
  const { group, token } = await create();
  const among = group.members.map((m) => m.id);
  const saved = await call("PUT", `/groups/${group.id}`, { ...group, expenses: [{ label: "Lẩu", payer: among[0], amount: 300_000, among }] }, token);
  expect(saved.status).toBe(200);
  return { group: saved.body as Group, token };
}

it("tạo nhóm, thêm khoản, tính ai chuyển ai", async () => {
  const { group } = await withExpense();
  const [bong, ti, na] = group.members.map((m) => m.id);
  expect(group.transfers).toMatchObject([{ from: ti, to: bong, amount: 100_000, paid: false }, { from: na, to: bong, amount: 100_000, paid: false }]);
  const { status, body } = await call("GET", `/groups/${group.id}`);
  expect(status).toBe(200);
  expect(body).toEqual(group);
  expect(JSON.stringify(body)).not.toMatch(/owner|hash|token/);
});

it("không có mã quản lý thì không sửa, không xóa, không bỏ dấu được", async () => {
  const { group, token } = await withExpense();
  const path = `/groups/${group.id}`, paid = `${path}/paid/${group.transfers[0]!.id}`;
  expect((await call("PUT", paid)).status).toBe(200); // ai có link cũng báo chuyển được
  const before = (await call("GET", path)).body;
  for (const bad of [undefined, "sai", "a".repeat(32)]) {
    expect((await call("PUT", path, { ...group, expenses: [] }, bad)).status).toBe(404);
    expect((await call("DELETE", paid, undefined, bad)).status).toBe(404);
    expect((await call("DELETE", path, undefined, bad)).status).toBe(404);
  }
  const other = await create(); // mã của nhóm khác cũng không được
  expect((await call("PUT", path, { ...group, expenses: [] }, other.token)).status).toBe(404);
  expect((await call("GET", path)).body).toEqual(before);
  expect((await call("DELETE", paid, undefined, token)).body.transfers[0].paid).toBe(false);
  expect((await call("DELETE", path, undefined, token)).status).toBe(200);
  expect((await call("GET", path)).status).toBe(404);
});

it("đã chuyển rồi mà thêm khoản: lần đã chuyển được trừ ra", async () => {
  const { group, token } = await withExpense();
  const [bong, ti, na] = group.members.map((m) => m.id) as [string, string, string];
  const marked = (await call("PUT", `/groups/${group.id}/paid/${group.transfers[0]!.id}`)).body as Group;
  const { body } = await call("PUT", `/groups/${group.id}`, { ...marked, expenses: [...marked.expenses, { label: "", payer: ti, amount: 30_000, among: [bong, ti, na] }] }, token);
  expect(body.transfers).toMatchObject([{ from: ti, to: bong, amount: 100_000, paid: true }, { from: na, amount: 90_000, paid: false }, { from: na, to: ti, amount: 20_000, paid: false }]);
  // Người đang mở bản cũ bấm vào lần chuyển đã bị thay
  expect((await call("PUT", `/groups/${group.id}/paid/${group.transfers[1]!.id}`)).status).toBe(409);
});

it("nhiều người bấm cùng lúc không đè nhau, bản cũ không ghi đè bản mới", async () => {
  const { group, token } = await withExpense();
  const results = await Promise.all(group.transfers.map((t) => call("PUT", `/groups/${group.id}/paid/${t.id}`)));
  expect(results.map((r) => r.status)).toEqual([200, 200]);
  expect((await call("GET", `/groups/${group.id}`)).body.transfers.every((t: { paid: boolean }) => t.paid)).toBe(true);
  expect((await call("PUT", `/groups/${group.id}`, { ...group, title: "Mới" }, token)).body.title).toBe("Mới");
  expect((await call("PUT", `/groups/${group.id}`, { ...group, title: "Cũ" }, token)).status).toBe(409);
});

it("sửa người: thêm được, đang dính tiền thì không bỏ được", async () => {
  const { group, token } = await withExpense();
  const removed = await call("PUT", `/groups/${group.id}`, { ...group, members: group.members.slice(0, 2) }, token);
  expect(removed).toMatchObject({ status: 400, body: { message: expect.stringContaining("Na") } });
  const { body } = await call("PUT", `/groups/${group.id}`, { ...group, members: [...group.members, { name: "Mới" }] }, token);
  expect(body.members[3]).toEqual({ id: expect.stringMatching(/^[a-z0-9]{4}$/), name: "Mới" });
  expect(body.transfers).toEqual(group.transfers);
  expect((await call("PUT", `/groups/${group.id}`, { ...body, members: body.members.slice(0, 3) }, token)).body.members).toHaveLength(3);
});

it("dữ liệu xấu bị từ chối, trường lạ (như số tài khoản) không được lưu", async () => {
  expect((await call("POST", "/groups", { title: "", members: [] })).status).toBe(400);
  expect((await call("POST", "/groups", { title: "Lẩu", members: [{ name: "Tí" }] })).status).toBe(400);
  expect((await call("POST", "/groups", { title: "tk 0123456789", members: [{ name: "Tí" }, { name: "Na" }] })).status).toBe(400);
  const { group, token } = await withExpense();
  const extra = { account: "9704360123456789" };
  await call("PUT", `/groups/${group.id}`, { ...group, ...extra, members: group.members.map((m) => ({ ...m, ...extra })), expenses: group.expenses.map((e) => ({ ...e, ...extra })) }, token);
  await call("PUT", `/groups/${group.id}/paid/${group.transfers[0]!.id}`, extra);
  const row = await env.DB.prepare("SELECT * FROM split_groups WHERE id = ?").bind(group.id).first();
  expect(row!.version).toBe(2 + 1);
  expect(JSON.stringify(row)).not.toContain("0123456789");
});

it("đếm máy mở link và nhóm có người bấm", async () => {
  const { group } = await withExpense();
  for (const query of ["", "?first=1", "?first=1", ""]) await call("GET", `/groups/${group.id}${query}`);
  await call("PUT", `/groups/${group.id}/paid/${group.transfers[0]!.id}`);
  expect(await env.DB.prepare("SELECT opens, claimed FROM split_groups WHERE id = ?").bind(group.id).first()).toEqual({ opens: 2, claimed: 1 });
  expect(await env.DB.prepare(readFileSync("features/split/scripts/stats.sql", "utf8").replace(/^--.*$/gm, "")).first()).toMatchObject({ opened_by_2: 1 });
});

it("30 ngày không ai mở thì hết hạn và bị dọn, có người mở thì tính lại", async () => {
  const day = 86_400_000, { group } = await create(), other = await create();
  const age = (id: string, days: number) => env.DB.prepare("UPDATE split_groups SET last_active = ? WHERE id = ?").bind(Date.now() - days * day, id).run();
  await age(group.id, 29);
  expect((await call("GET", `/groups/${group.id}`)).status).toBe(200); // mở ra là tính lại từ đầu
  await age(other.group.id, 31);
  expect((await call("GET", `/groups/${other.group.id}`)).status).toBe(404);
  await worker.scheduled({} as ScheduledController, env);
  const { results } = await env.DB.prepare("SELECT id FROM split_groups WHERE id IN (?, ?)").bind(group.id, other.group.id).all();
  expect(results).toEqual([{ id: group.id }]);
});

it("người khác báo đã chuyển thì người tạo thấy tin; người tạo tự đánh dấu thì không", async () => {
  const { group, token } = await withExpense();
  const [first, second] = group.transfers;
  const inbox = async (key: string) => (await call("POST", "/inbox", { groups: [{ id: group.id, token: key }] })).body.items as unknown[];
  await call("PUT", `/groups/${group.id}/paid/${second!.id}`, undefined, token);
  expect(await inbox(token)).toEqual([]);
  await call("PUT", `/groups/${group.id}/paid/${first!.id}`);
  expect(await inbox(token)).toMatchObject([{ name: "Tí", amount: 100_000, title: "Lẩu cua" }]);
  expect(await inbox("sai")).toEqual([]);
  await call("DELETE", `/groups/${group.id}/paid/${first!.id}`, undefined, token);
  expect(await inbox(token)).toEqual([]);
});
