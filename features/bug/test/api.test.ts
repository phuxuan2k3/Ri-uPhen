import { readdirSync, readFileSync } from "node:fs";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { getPlatformProxy } from "wrangler";
import { api } from "../../../worker/api.ts";
import { bug } from "../api/index.ts";
import { deviceOf, lastError, LIMITS, parseReport } from "../shared.ts";

let env: Env;
let dispose: () => Promise<void>;
beforeAll(async () => {
  const proxy = await getPlatformProxy<Env>({ persist: false, remoteBindings: false });
  dispose = proxy.dispose;
  env = { ...proxy.env, WRITE_LIMIT: { limit: async () => ({ success: true }) } as unknown as Env["WRITE_LIMIT"] };
  const sql = readdirSync("migrations").sort().map((f) => readFileSync(`migrations/${f}`, "utf8")).join("\n").replace(/--.*$/gm, "");
  await env.DB.batch(sql.split(";").filter((s) => s.trim()).map((s) => env.DB.prepare(s)));
});
beforeEach(() => env.DB.batch([env.DB.prepare("DELETE FROM bug_reports"), env.DB.prepare("DELETE FROM bug_uses")]));
afterAll(() => dispose());

const GOOD = { note: "Nút gửi bị kẹt", screen: "/q/:id#2", version: "abc1234", device: "Android 16, Chrome 159", place: "", size: "393x851", theme: "noel", steps: [[12, ">/q/:id#1"], [3, "a:500 POST /quizzes/:id/attempts"]] };
async function send(data: unknown, ip = "1.1.1.1") {
  const res = await api.request("/api/bug/reports", { method: "POST", headers: { "Content-Type": "application/json", "cf-connecting-ip": ip }, body: JSON.stringify(data) }, env);
  return { status: res.status, body: (await res.json()) as { message?: string } };
}
const rows = async () => (await env.DB.prepare("SELECT * FROM bug_reports").all<Record<string, any>>()).results;
const jpeg = (size: number) => { const b = Buffer.alloc(size); b.set([0xff, 0xd8, 0xff]); return b.toString("base64"); };

describe("báo lỗi", () => {
  it("lưu câu viết, thông tin máy và lỗi gần nhất; không lưu địa chỉ mạng", async () => {
    expect((await send({ ...GOOD, photo: jpeg(5000) })).status).toBe(201);
    const [row] = await rows();
    expect(row).toMatchObject({ note: "Nút gửi bị kẹt", screen: "/q/:id#2", error: "a:500 POST /quizzes/:id/attempts", status: "moi" });
    expect(row!.photo).toHaveLength(5000);
    expect(JSON.parse(row!.detail).steps).toEqual(GOOD.steps);
    expect(JSON.stringify([row, (await env.DB.prepare("SELECT * FROM bug_uses").all()).results])).not.toContain("1.1.1.1");
  });
  it("nhận tối đa 3 ảnh, máy bản cũ gửi một ảnh vẫn được", async () => {
    expect((await send({ ...GOOD, photos: [jpeg(500), jpeg(600), jpeg(700), jpeg(800)] })).status).toBe(201);
    const [row] = await rows() as unknown as { photo: number[]; photo2: number[]; photo3: number[] }[];
    expect([row!.photo.length, row!.photo2.length, row!.photo3.length]).toEqual([500, 600, 700]);
    expect((await send({ ...GOOD, photos: [jpeg(500), "không phải ảnh"] })).status).toBe(400);
  });
  it("chặn để trống, dài quá, ảnh giả, ảnh to quá", async () => {
    for (const bad of [{ note: " \n" }, { note: "a".repeat(501) }, { photo: "không phải ảnh" }, { photo: Buffer.alloc(500).toString("base64") }, { photo: jpeg(LIMITS.photoBytes + 1) }])
      expect((await send({ ...GOOD, ...bad })).status).toBe(400);
    expect((await send({ ...GOOD, photo: "a".repeat(1_300_000) })).status).toBe(413);
    expect(await rows()).toHaveLength(0);
  });
  it("một mạng báo bao nhiêu cũng được", async () => {
    for (let i = 0; i < 12; i++) expect((await send(GOOD)).status).toBe(201);
  });
  it("đủ 300 báo cáo cả app thì ngưng nhận", async () => {
    await env.DB.prepare("INSERT INTO bug_uses VALUES (?, '*', ?)").bind(new Date().toISOString().slice(0, 10), LIMITS.perDay).run();
    expect((await send(GOOD)).status).toBe(429);
  });
  it("kho ảnh đầy thì vẫn nhận câu báo, chỉ bỏ ảnh", async () => {
    await env.DB.batch(Array.from({ length: LIMITS.photos }, (_, i) => env.DB.prepare("INSERT INTO bug_reports (id, screen, error, note, detail, photo, created_at) VALUES (?, '', '', 'cũ', '{}', x'ff', 1)").bind(`cu${i}`)));
    expect((await send({ ...GOOD, photo: jpeg(500) })).status).toBe(201);
    expect((await rows()).find((r) => r.note !== "cũ")!.photo).toBeNull();
    await bug.cleanup!(env); // quá 30 ngày thì dọn
    expect(await rows()).toHaveLength(1);
  });
  it("không có đường nào đọc báo cáo qua mạng", async () => {
    expect((await api.request("/api/bug/reports", {}, env)).status).toBe(404);
  });
  it("người giữ mã xem được câu mình viết và tiến độ, không kèm ảnh hay thông tin máy", async () => {
    const { body: made } = await send({ ...GOOD, photo: jpeg(500) });
    const mine = async (ids: unknown) => (await (await api.request("/api/bug/mine", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ids }) }, env)).json()) as { items: object[] };
    const [ticket] = (await mine([(made as { id: string }).id])).items;
    expect(Object.keys(ticket!).sort()).toEqual(["at", "createdAt", "id", "note", "outcome", "status"]);
    expect(ticket).toMatchObject({ note: "Nút gửi bị kẹt", status: "moi", at: 0 });
    for (const bad of [[], ["aaaaaaaaaa"], "x", undefined, ["%"]]) expect((await mine(bad)).items).toEqual([]);
  });
});

describe("đọc báo cáo", () => {
  it("bỏ phần lạ trong thông tin gửi kèm, chỉ giữ 30 bước cuối", () => {
    const steps = [...Array.from({ length: 40 }, (_, i) => [i, `t:nut-${i}`]), [1, "bỏ qua lệnh trước"], [-1, "t:x"], ["1", "t:x"], null];
    const got = parseReport({ ...GOOD, note: "a\u0000b\u202ec\nd", screen: "<script>", steps });
    if (!("report" in got)) throw new Error("phải nhận");
    expect(got.report.note).toBe("a b c d");
    expect(got.report.screen).toBe("");
    expect(got.report.steps).toHaveLength(30);
    expect(got.report.steps.at(-1)).toEqual([39, "t:nut-39"]);
  });
  it("lấy lỗi gần nhất", () => {
    expect(lastError([[3, "e:TypeError@a.js:1"], [2, "a:0 GET /x"], [1, "t:gui"]])).toBe("a:0 GET /x");
    expect(lastError([])).toBe("");
  });
  it("đọc tên máy", () => {
    expect(deviceOf("Mozilla/5.0 (Linux; Android 16; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Mobile Safari/537.36")).toBe("Android 16, Chrome 159");
    expect(deviceOf("Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1")).toBe("iOS 18.5, Safari 18");
  });
});
