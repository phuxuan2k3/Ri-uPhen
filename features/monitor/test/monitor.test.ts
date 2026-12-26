import { readdirSync, readFileSync } from "node:fs";
import { afterAll, afterEach, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { getPlatformProxy } from "wrangler";
import { DATASET, recordMetric, statusGroup } from "../../../core/metrics.ts";
import { sendPush } from "../../../core/push.ts";
import { api } from "../../../worker/api.ts";
import { FEATURES } from "../../../worker/features.ts";
import worker from "../../../worker/index.ts";
import { COLLECT_CRON, SOURCES } from "../api/collect.ts";

type Write = { indexes: string[]; blobs: string[]; doubles: number[] };
let writes: Write[] = [];
let env: Env;
let dispose: () => Promise<void>;
let allowWrites = true;
const ctx = { waitUntil() {}, passThroughOnException() {} } as unknown as ExecutionContext;
const ACCOUNT = "0123456789abcdef0123456789abcdef";
const HTML = "<html><head><title>x</title></head><body></body></html>";

beforeAll(async () => {
  const proxy = await getPlatformProxy<Env>({ persist: false, remoteBindings: false });
  dispose = proxy.dispose;
  const limit = { limit: async () => ({ success: allowWrites }) } as unknown as RateLimit;
  env = {
    ...proxy.env, WRITE_LIMIT: limit, IMAGE_LIMIT: limit, VERSION: { id: "ban-1", tag: "", timestamp: "" },
    ASSETS: { fetch: async () => new Response(HTML, { headers: { "Content-Type": "text/html" } }) } as unknown as Fetcher,
    METRICS: { writeDataPoint: (p: Write) => void writes.push(p) } as unknown as AnalyticsEngineDataset,
  };
  const sql = readdirSync("migrations").sort().map((f) => readFileSync(`migrations/${f}`, "utf8")).join("\n").replace(/--.*$/gm, "");
  await env.DB.batch(sql.split(";").filter((s) => s.trim()).map((s) => env.DB.prepare(s)));
  // HTMLRewriter chỉ có trong Workers, ở đây chỉ cần trả nguyên trang
  vi.stubGlobal("HTMLRewriter", class { on() { return this; } transform(res: Response) { return res; } });
});
beforeEach(() => {
  writes = [];
  allowWrites = true;
  vi.useFakeTimers({ toFake: ["Date"], now: Date.now() + 3_600_000 * (1 + Math.random() * 1000) }); // mỗi bài một phút khác, để bộ đếm lấy mẫu về 0
});
afterEach(() => void vi.restoreAllMocks());
afterAll(() => { vi.useRealTimers(); vi.unstubAllGlobals(); return dispose(); });

const call = (method: string, path: string, data?: unknown, use = env) =>
  Promise.resolve(worker.fetch!(new Request(`https://x.test${path}`, { method, headers: { "Content-Type": "application/json" }, body: data === undefined ? undefined : JSON.stringify(data) }) as never, use, ctx)) as Promise<Response>;
const quiz = { name: "Bơ", kind: "friends", questions: [0, 1, 2].map((correct) => ({ text: `Câu ${correct}`, options: ["A", "B", "C"], correct })) };
const cron = (expr: string, use = env) => worker.scheduled!({ cron: expr, scheduledTime: Date.now() } as ScheduledController, use);
const points = (kind: string) => writes.filter((w) => w.blobs[0] === kind);

it("mỗi lượt API ghi đúng một điểm, theo mẫu đường dẫn, không lộ mã", async () => {
  const { id, token } = (await (await call("POST", "/api/quizzes", quiz)).json()) as { id: string; token: string };
  await call("GET", `/api/quizzes/${id}`);
  await call("POST", `/api/quizzes/${id}/attempts`, { name: "Na", version: 1, answers: [0, 1, 0] });
  await call("DELETE", `/api/quizzes/${id}/comments/12345`);
  await call("GET", `/api/images/${id}`);
  await call("GET", `/api/plans/${id}`);
  await call("GET", `/api/khong-co/${id}?token=${token}`);
  await call("GET", `/q/${id}`);
  await call("GET", `/plan/${id}`);
  await call("GET", `/chat/${id}`);
  await call("GET", "/");
  expect(writes.map((w) => w.blobs.slice(0, 6))).toEqual([
    ["api", "/quizzes", "POST", "quiz", "ok", "201"],
    ["api", "/quizzes/:id", "GET", "quiz", "ok", "200"],
    ["api", "/quizzes/:id/attempts", "POST", "quiz", "ok", "201"],
    ["api", "/quizzes/:id/comments/:comment", "DELETE", "quiz", "4xx", "404"],
    ["api", "/images/:id", "GET", "quiz", "4xx", "404"],
    ["api", "/plans/:id", "GET", "plan", "4xx", "404"],
    ["api", "other", "GET", "core", "4xx", "404"],
    ["page", "/q/*", "GET", "q", "ok", "200"],
    ["page", "/plan/*", "GET", "plan", "4xx", "404"],
    ["page", "/chat*", "GET", "chat", "4xx", "404"],
    ["page", "/", "GET", "home", "ok", "200"],
  ]);
  const all = JSON.stringify(writes);
  for (const secret of [id, token, "12345", "Bơ", "Na\""]) expect(all).not.toContain(secret);
  for (const w of writes) {
    expect(w.blobs[6]).toBe("ban-1");
    expect(w.doubles).toEqual([1, expect.any(Number), 0]);
    expect(w.indexes).toHaveLength(1);
    expect(new TextEncoder().encode(w.indexes[0]).length).toBeLessThanOrEqual(96);
  }
});

it("mọi đường dẫn API đã khai đều có tên app, không app nào rơi vào core", () => {
  for (const f of FEATURES) expect(f.name, "khai name trong features/<app>/api/index.ts").toBeTruthy();
});

it("chia đúng nhóm mã trạng thái", async () => {
  expect([101, 200, 201, 304, 400, 404, 413, 429, 500, 503, 507].map(statusGroup)).toEqual(["ok", "ok", "ok", "ok", "4xx", "4xx", "4xx", "429", "5xx", "5xx", "5xx"]);
  allowWrites = false;
  expect((await call("POST", "/api/quizzes", quiz)).status).toBe(429);
  vi.spyOn(console, "error").mockImplementation(() => {});
  expect((await call("GET", "/api/quizzes/abc", undefined, { ...env, DB: null as unknown as D1Database })).status).toBe(500);
  expect(writes.map((w) => w.blobs.slice(1, 6))).toEqual([["/quizzes", "POST", "quiz", "429", "429"], ["/quizzes/:id", "GET", "quiz", "5xx", "500"]]);
});

it("WebSocket 101 tính là thành công, không tính thời gian", async () => {
  const { Hono } = await import("hono");
  const { measureApi } = await import("../../../worker/measure.ts");
  const app = new Hono<{ Bindings: Env }>().basePath("/api");
  app.use(measureApi);
  app.get("/phong/:id/ws", (c) => { // Node không cho tạo Response 101, nên giả lập đúng thứ Worker trả về
    const res = new Response(null);
    Object.defineProperty(res, "status", { value: 101 });
    c.res = res;
    return res;
  });
  await app.request("/api/phong/bimat123/ws", {}, env);
  expect(writes).toMatchObject([{ blobs: ["api", "/phong/:id/ws", "GET", "core", "ok", "101", "ban-1", ""], doubles: [1, -1, 0] }]);
});

it("trang bị lỗi vẫn được đếm là 500", async () => {
  const broken = { ...env, ASSETS: { fetch: async () => { throw new Error("hỏng"); } } as unknown as Fetcher };
  await expect(call("GET", "/", undefined, broken)).rejects.toThrow("hỏng");
  expect(points("page")).toMatchObject([{ blobs: ["page", "/", "GET", "home", "5xx", "500", "ban-1", ""] }]);
});

it("thiếu binding hoặc ghi số liệu ném lỗi thì API vẫn trả đúng", async () => {
  vi.spyOn(console, "warn").mockImplementation(() => {});
  const { METRICS: _m, VERSION: _v, ...without } = env;
  const throwing = { ...env, METRICS: { writeDataPoint() { throw new Error("quá hạn mức"); } } as unknown as AnalyticsEngineDataset };
  for (const use of [without as Env, throwing]) {
    expect((await call("POST", "/api/quizzes", quiz, use)).status).toBe(201);
    expect((await call("GET", "/", undefined, use)).status).toBe(200);
    await cron("7 * * * *", use);
    await cron(COLLECT_CRON, use);
    recordMetric(use, { app: "quiz", name: "thu" });
  }
});

it("đông thì lấy mẫu có trọng số, cộng lại vẫn đúng tổng; lỗi 5xx luôn ghi đủ", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  for (let i = 0; i < 300; i++) await api.request("/api/push-key", {}, env);
  expect(writes.length).toBeLessThan(100);
  expect(writes.reduce((sum, w) => sum + w.doubles[0]!, 0)).toBe(300);
  await api.request("/api/khong-co", {}, env); // nhóm khác đếm riêng nên không bị bỏ
  expect(writes.at(-1)!.doubles[0]).toBe(1);
  writes = [];
  for (let i = 0; i < 100; i++) await api.request("/api/quizzes/abc", {}, { ...env, DB: null as unknown as D1Database });
  expect(writes).toHaveLength(100);
});

it("hai lịch chạy trong wrangler.jsonc: dọn mỗi giờ một lần, lấy số liệu mỗi 10 phút", async () => {
  const config = readFileSync("wrangler.jsonc", "utf8");
  const crons = JSON.parse(/"crons": (\[.*?\])/.exec(config)![1]!) as string[];
  expect(crons).toEqual(["7 * * * *", COLLECT_CRON]);
  expect(config).toContain(`"dataset": "${DATASET}"`);

  const cleanup = vi.spyOn(FEATURES[0]!, "cleanup");
  // Một giờ: phút 7 dọn, phút 0 10 20 30 40 50 lấy số liệu
  for (let i = 0; i < 6; i++) await cron(COLLECT_CRON);
  expect(cleanup).not.toHaveBeenCalled();
  await cron("7 * * * *");
  expect(cleanup).toHaveBeenCalledTimes(1);
  expect(points("cron").map((w) => [w.blobs[1], w.blobs[4], w.blobs[7]])).toEqual([...Array(6).fill(["collect", "ok", "no-token"]), ["cleanup", "ok", ""]]);
  expect(points("quota")).toMatchObject([{ blobs: expect.arrayContaining(["images"]), doubles: [1, 0, 3500] }]);
});

it("một app dọn hỏng thì ghi là hỏng, app khác vẫn dọn", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.spyOn(FEATURES[0]!, "cleanup").mockRejectedValue(new Error("hỏng"));
  const other = vi.spyOn(FEATURES[1]!, "cleanup");
  await cron("7 * * * *");
  expect(other).toHaveBeenCalled();
  expect(points("cron")).toMatchObject([{ blobs: ["cron", "cleanup", "", "", "5xx", "", "ban-1", ""], doubles: [1, 1, 0] }]);
});

const REPLIES: Record<string, unknown[]> = {
  "sum { requests }|workers": [{ sum: { requests: 70 } }],
  "sum { rowsRead rowsWritten }": [{ sum: { rowsRead: 1000, rowsWritten: 20 } }],
  "max { databaseSizeBytes } dimensions { databaseId }": [{ max: { databaseSizeBytes: 5 } }, { max: { databaseSizeBytes: 9 } }],
  "sum { totalNeurons }": [{ sum: { totalNeurons: 21.5 } }],
  "sum { requests }|durable": [],
  "quantiles { cpuTimeP50 cpuTimeP99 memoryUsageBytesP50 memoryUsageBytesP99 }": [{ quantiles: { cpuTimeP50: 900, cpuTimeP99: 7500, memoryUsageBytesP50: 1e7, memoryUsageBytesP99: 2e7 } }],
  "sum { requests } dimensions { status }": [{ sum: { requests: 68 }, dimensions: { status: "success" } }, { sum: { requests: 2 }, dimensions: { status: "exceededResources" } }],
};
/** Cloudflare giả: tra câu trả lời theo nguồn đang hỏi. */
function fakeCloudflare(change: (name: string, rows: unknown[]) => unknown = (_n, rows) => rows) {
  const queries: string[] = [];
  vi.spyOn(globalThis, "fetch").mockImplementation(async (_url, init) => {
    const { query } = JSON.parse(String(init!.body)) as { query: string };
    queries.push(query);
    const s = SOURCES.find((s) => query.includes(` ${s.dataset}(`) && query.includes(`{ ${s.fields} }`))!;
    const rows = change(s.name, REPLIES[s.fields] ?? REPLIES[`${s.fields}|${s.dataset.startsWith("workers") ? "workers" : "durable"}`]!);
    if (rows instanceof Response) return rows;
    return Response.json({ data: { viewer: { accounts: [{ [s.dataset]: rows }] } }, errors: null });
  });
  return queries;
}
const keyed = () => ({ ...env, CF_ANALYTICS_TOKEN: "bi-mat", CF_ACCOUNT_ID: ACCOUNT }) as Env;

it("lấy đủ hạn mức, CPU, bộ nhớ; hạn mức cộng dồn từ 0:00 UTC", async () => {
  vi.setSystemTime(new Date("2026-12-28T00:20:03Z"));
  const queries = fakeCloudflare();
  await cron(COLLECT_CRON, keyed());
  expect(Object.fromEntries(points("quota").map((w) => [w.blobs[1], w.doubles.slice(1)]))).toEqual({
    worker_requests: [70, 100_000], d1_rows_read: [1000, 5_000_000], d1_rows_written: [20, 100_000], d1_storage_bytes: [9, 500_000_000], ai_neurons: [21.5, 10_000], do_requests: [0, 100_000],
  });
  expect(Object.fromEntries(points("server").map((w) => [w.blobs[1], w.doubles[1]]))).toEqual({ cpu_p50_ms: 0.9, cpu_p99_ms: 7.5, memory_p50_bytes: 1e7, memory_p99_bytes: 2e7, exceeded: 2 });
  expect(points("cron")).toMatchObject([{ blobs: expect.arrayContaining(["collect", "ok"]) }]);
  expect(queries).toHaveLength(SOURCES.length);
  expect(queries[0]).toContain('datetime_geq: "2026-12-28T00:00:00Z"');
  expect(queries.find((q) => q.includes("cpuTimeP99"))).toContain('datetime_geq: "2026-12-28T00:05:00.000Z", datetime_leq: "2026-12-28T00:14:59.999Z"');
  expect(JSON.stringify(writes)).not.toMatch(new RegExp(`bi-mat|${ACCOUNT}`));
});

it("một nguồn hỏng hay thiếu trường không kéo hỏng nguồn khác, không hỏng việc dọn", async () => {
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  fakeCloudflare((name, rows) =>
    name === "ai" ? Response.json({ data: null, errors: [{ message: `unknown field, account ${ACCOUNT}` }] })
    : name === "requests" ? Response.json({}, { status: 403 })
    : name === "d1_rows" ? [{ sum: { rowsRead: 5 } }]
    : name === "cpu" ? new Response("<html>")
    : rows);
  await cron(COLLECT_CRON, keyed());
  expect(points("quota").map((w) => w.blobs[1]).sort()).toEqual(["d1_storage_bytes", "do_requests"]);
  expect(points("cron")).toMatchObject([{ blobs: ["cron", "collect", "", "", "5xx", "", "ban-1", ""], doubles: [1, 4, 0] }]);
  expect(JSON.stringify(warn.mock.calls)).not.toMatch(new RegExp(`bi-mat|${ACCOUNT}`));
  await cron("7 * * * *", keyed());
  expect(points("cron").at(-1)!.blobs.slice(1, 5)).toEqual(["cleanup", "", "", "ok"]);
});

it("mất mạng thì vẫn ghi nhịp còn sống", async () => {
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.spyOn(globalThis, "fetch").mockRejectedValue(new TypeError("mất mạng"));
  await cron(COLLECT_CRON, keyed());
  expect(points("cron")).toMatchObject([{ doubles: [1, SOURCES.length, 0] }]);
});

it("thông báo đẩy hỏng được đếm một điểm, máy đã tắt thông báo thì không tính là hỏng", async () => {
  vi.spyOn(console, "warn").mockImplementation(() => {});
  const key = (await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"])) as CryptoKeyPair;
  const jwk = JSON.stringify(await crypto.subtle.exportKey("jwk", key.privateKey));
  vi.spyOn(globalThis, "fetch").mockImplementation(async (url) => {
    if (String(url).endsWith("mang")) throw new TypeError("mất mạng");
    return new Response(null, { status: Number(String(url).slice(-3)) });
  });
  const at = (x: string) => `https://fcm.googleapis.com/${x}`;
  expect(await sendPush({ ...env, VAPID_PRIVATE_KEY: jwk }, ["201", "410", "500", "mang"].map(at), "t", "https://x.test")).toEqual([at("410")]);
  expect(writes).toMatchObject([{ blobs: ["event", "push_failed", "", "push", "ok", "", "ban-1", ""], doubles: [1, 2, 0] }]);
});

it("bài thử báo động chỉ ghi lỗi giả khi có MONITOR_TEST, và đánh dấu là bài thử", async () => {
  await cron(COLLECT_CRON, { ...env, MONITOR_TEST: "1" } as Env);
  expect(points("api")).toMatchObject([{ blobs: ["api", "/thu-bao-dong", "GET", "test", "5xx", "500", "ban-1", ""], doubles: [100, 0, 0] }]);
});
