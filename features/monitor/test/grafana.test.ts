import { execFile } from "node:child_process";
import { readFileSync } from "node:fs";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, beforeEach, expect, it } from "vitest";
import { DATASET } from "../../../core/metrics.ts";
import { SOURCES } from "../api/collect.ts";

const read = (file: string) => JSON.parse(readFileSync(`features/monitor/grafana/${file}`, "utf8"));
const dashboard = read("dashboard.json") as { uid: string; refresh: string; panels: { id: number; type: string; title: string; targets?: { query: string }[] }[]; templating: { list: { query: string }[] } };
const { rules } = read("alerts.json") as { rules: { uid: string; title: string; sql: string; gt?: number; lt?: number; slow?: boolean; summary: string }[] };
const panelSql = dashboard.panels.flatMap((p) => (p.targets ?? []).map((t) => t.query));
const allSql = [...panelSql, ...dashboard.templating.list.map((v) => v.query), ...rules.map((r) => r.sql)];

const SECRETS = { GRAFANA_TOKEN: "glsa_bi_mat", CF_ANALYTICS_TOKEN: "cf_bi_mat", CF_ACCOUNT_ID: "0123456789abcdef0123456789abcdef", ALERT_EMAIL: "chu@vi-du.test" };

// Grafana và Cloudflare giả, giữ trạng thái trong bộ nhớ
let server: Server;
let base = "";
let log: string[] = [];
let store: Map<string, any>;
let opt: { plugin: boolean; state: string; health: string; badSql?: string; badSource?: string; echo?: boolean };
beforeAll(async () => {
  server = createServer((req, res) => {
    let raw = "";
    req.on("data", (d) => (raw += d)).on("end", () => {
      const body = raw ? JSON.parse(raw) : undefined;
      const path = req.url!;
      const reply = (status: number, data: unknown = {}) => { res.writeHead(status, { "Content-Type": "application/json" }); res.end(JSON.stringify(data)); };
      log.push(`${req.method} ${path}`);
      if (path === "/graphql") {
        if (req.headers.authorization !== `Bearer ${SECRETS.CF_ANALYTICS_TOKEN}`) return reply(403);
        const source = SOURCES.find((s) => body.query.includes(` ${s.dataset}(`) && body.query.includes(`{ ${s.fields} }`))!;
        if (source.name === opt.badSource) return reply(200, { data: null, errors: [{ message: "unknown field" }] });
        return reply(200, { data: { viewer: { accounts: [{ [source.dataset]: [] }] } } });
      }
      if (req.headers.authorization !== `Bearer ${SECRETS.GRAFANA_TOKEN}`) return reply(401, { message: "sai token" });
      if (opt.echo) return reply(500, { message: `lỗi ${req.headers.authorization} ${SECRETS.CF_ANALYTICS_TOKEN}` });
      if (path.startsWith("/api/plugins/")) return opt.plugin ? reply(200, { enabled: true }) : reply(404);
      if (path.endsWith("/health")) return reply(200, { status: "OK" });
      if (path === "/api/prometheus/grafana/api/v1/rules") {
        const trial = [...store].find(([k]) => k.endsWith("/rieuphen-thu"))?.[1];
        return reply(200, { data: { groups: trial ? [{ name: "rieuphen-thu", rules: [{ state: opt.state, health: opt.health, ...(opt.health === "error" && { lastError: "plugin không chạy" }) }] }] : [] } });
      }
      if (path === "/api/ds/query") {
        const sql = body.queries[0].query as string;
        return opt.badSql && sql.includes(opt.badSql) ? reply(400, { results: { A: { error: "sai cú pháp" } } }) : reply(200, { results: { A: { frames: [] } } });
      }
      // Phần còn lại: kho giữ theo đường dẫn
      const list = "/api/v1/provisioning/contact-points";
      if (req.method === "GET" && path === list) return reply(200, [{ name: "grafana-default-email", uid: "" }, ...[...store].filter(([k]) => k.startsWith(list)).map(([, v]) => v)]);
      const key = req.method === "POST" ? { "/api/datasources": `/api/datasources/uid/${body.uid}`, "/api/folders": `/api/folders/${body.uid}`, "/api/dashboards/db": `/api/dashboards/uid/${body.dashboard?.uid}`, [list]: `${list}/${body.uid}` }[path]! : path;
      if (req.method === "GET") return store.has(key) ? reply(200, store.get(key)) : reply(404);
      if (req.method === "DELETE") return reply(store.delete(key) ? 200 : 404);
      if (req.method === "POST" && store.has(key) && !body.overwrite) return reply(409, { message: "đã có" });
      store.set(key, body);
      reply(200);
    });
  });
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(() => void server.close());
beforeEach(() => { log = []; store = new Map(); opt = { plugin: true, state: "firing", health: "ok" }; });

const run = (args: string[] = [], env: Record<string, string> = {}) => new Promise<{ code: number; out: string }>((done) => {
  execFile("node", ["features/monitor/scripts/grafana.mjs", ...args], { env: { PATH: process.env.PATH!, GRAFANA_URL: base, CF_GRAPHQL_URL: `${base}/graphql`, TRIAL_SECONDS: "1", ...SECRETS, ...env } as unknown as NodeJS.ProcessEnv },
    (err, stdout, stderr) => done({ code: err ? 1 : 0, out: stdout + stderr }));
});
const noSecrets = (out: string) => { for (const s of Object.values(SECRETS)) expect(out).not.toContain(s); };

it("thử báo động trước, rồi mới dựng; chạy lại không tạo trùng; không in token", async () => {
  const first = await run();
  expect(first, first.out).toMatchObject({ code: 0 });
  noSecrets(first.out);
  expect(log.indexOf("DELETE /api/v1/provisioning/folder/rieuphen/rule-groups/rieuphen-thu")).toBeLessThan(log.indexOf("POST /api/dashboards/db"));
  const keys = [...store.keys()].sort();
  expect(keys).toEqual([
    "/api/dashboards/uid/rieuphen", "/api/datasources/uid/rieuphen-ae", "/api/folders/rieuphen", "/api/v1/provisioning/contact-points/rieuphen",
    "/api/v1/provisioning/folder/rieuphen/rule-groups/rieuphen", "/api/v1/provisioning/folder/rieuphen/rule-groups/rieuphen-cham-hon",
  ]);
  const second = await run();
  expect(second, second.out).toMatchObject({ code: 0 });
  expect([...store.keys()].sort()).toEqual(keys);

  const groups = keys.filter((k) => k.includes("rule-groups")).map((k) => store.get(k));
  const built = groups.flatMap((g) => g.rules);
  expect(built.map((r: any) => r.uid).sort()).toEqual(rules.map((r) => r.uid).sort());
  for (const r of built) {
    expect(r.notification_settings).toMatchObject({ receiver: "RiêuPhen", repeat_interval: "1h" });
    expect(r.data.map((d: any) => d.refId)).toEqual(["A", "B", "C"]);
  }
  // Gói miễn phí: 10.000 lượt đọc mỗi ngày, plugin tốn 2 lượt mỗi truy vấn. Phải còn đủ cho bảng mở 8 tiếng
  const daily = groups.reduce((n, g) => n + g.rules.length * 2 * (86_400 / g.interval), 0);
  expect(daily + (panelSql.length + 2) * 2 * 12 * 8).toBeLessThan(10_000);
});

it("bước thử báo động hỏng thì dừng, dọn luật thử, không dựng gì thêm", async () => {
  for (const [state, health] of [["inactive", "ok"], ["firing", "error"], ["inactive", "nodata"]] as const) {
    store = new Map(); log = [];
    opt = { ...opt, state, health };
    const { code, out } = await run();
    expect(code).toBe(1);
    expect(out).toContain("KHÔNG chạy được");
    expect(log).not.toContain("POST /api/dashboards/db");
    expect([...store.keys()].filter((k) => k.includes("rule-groups"))).toEqual([]);
  }
});

it("thiếu plugin, thiếu biến, sai token hay địa chỉ không an toàn thì báo rõ", async () => {
  opt.plugin = false;
  expect((await run()).out).toContain("Altinity plugin for ClickHouse");
  opt.plugin = true;
  expect((await run([], { CF_ACCOUNT_ID: "" })).out).toContain("Thiếu biến môi trường CF_ACCOUNT_ID");
  expect((await run([], { GRAFANA_TOKEN: "sai" })).out).toContain("Grafana trả 401");
  expect((await run([], { GRAFANA_URL: "http://vi-du.test" })).out).toContain("phải là https");
  expect((await run([], { ALERT_EMAIL: "", GRAFANA_RECEIVER: "khong-co" })).out).toContain('Không có contact point tên "khong-co"');
  // Thiếu https:// thì tự thêm. Cổng này không nói https nên phải hỏng ở bước kết nối, chứ không phải ở bước đọc địa chỉ
  expect((await run([], { GRAFANA_URL: base.replace("http://", "") })).out).toMatch(/^Lỗi: fetch failed/);
  opt.echo = true;
  const { out } = await run();
  expect(out).toContain("***");
  noSecrets(out);
});

it("--check thử mọi truy vấn, một cái hỏng vẫn thử tiếp cái khác", async () => {
  const good = await run(["--check"]);
  expect(good, good.out).toMatchObject({ code: 0 });
  expect(log.filter((l) => l === "POST /api/ds/query")).toHaveLength(allSql.length);
  expect(log.filter((l) => l === "POST /graphql")).toHaveLength(SOURCES.length);
  opt = { ...opt, badSql: "cpu_p50_ms", badSource: "ai" };
  const bad = await run(["--check"]);
  expect(bad.code).toBe(1);
  expect(bad.out.match(/^HỎNG/gm)).toHaveLength(2);
  expect(bad.out).toContain("2 truy vấn hỏng");
  noSecrets(good.out + bad.out);
});

it("--remove xóa hết những gì đã dựng", async () => {
  await run();
  expect((await run(["--remove"])).code).toBe(0);
  expect(store.size).toBe(0);
});

it("bảng và luật hợp lệ, chỉ dùng cột có thật và luôn nhân trọng số", () => {
  expect(new Set(dashboard.panels.map((p) => p.id)).size).toBe(dashboard.panels.length);
  expect(dashboard.panels.filter((p) => p.type === "row").map((p) => p.title.split(" ")[0])).toEqual(["Tổng", "Từng", "Hạn", "Máy"]);
  expect(dashboard.refresh).toBe("5m");
  expect(new Set(rules.map((r) => r.uid)).size).toBe(rules.length);
  for (const r of rules) {
    expect([r.gt, r.lt].filter((x) => x !== undefined), r.title).toHaveLength(1);
    expect(r.uid.length).toBeLessThanOrEqual(40); // giới hạn uid của Grafana
    expect(r.sql, r.title).not.toContain("$"); // luật không có biến của bảng
  }
  for (const sql of allSql) {
    expect(sql).toContain(`FROM ${DATASET}`);
    for (const [, kind, n] of sql.matchAll(/\b(blob|double)(\d+)\b/g)) expect(Number(n), sql).toBeLessThanOrEqual(kind === "blob" ? 8 : 3);
    expect(sql, "phải nhân _sample_interval").not.toMatch(/\bcount\(|\bavg\(|sum\(double|sumIf\(double/i);
    if (/sum(If)?\(/.test(sql)) expect(sql).toMatch(/_sample_interval \* double[12]/.test(sql) ? /./ : /sum\(_sample_interval\)/);
    expect(sql.split("(").length, sql).toBe(sql.split(")").length);
  }
});

it("tên số liệu trong bảng và luật khớp tên mà code ghi", () => {
  const code = ["core/push.ts", "core/metrics.ts", "features/monitor/api/collect.ts", "features/quiz/api/index.ts", "features/bug/api/index.ts", "features/insight/api/index.ts"].map((f) => readFileSync(f, "utf8")).join("\n");
  const later = ["client_error", "chat_messages", "chat_online"]; // app khác ghi, đã nêu trong CLAUDE.md
  const guide = readFileSync("CLAUDE.md", "utf8");
  for (const name of later) expect(guide).toContain(name);
  const used = new Set(allSql.flatMap((sql) => [...sql.matchAll(/blob[12] (?:=|IN) (?:'([^']+)'|\(([^)]+)\))/g)].flatMap((m) => (m[1] ? [m[1]] : m[2]!.split(",").map((s) => s.trim().replaceAll("'", ""))))));
  for (const name of used) if (!later.includes(name) && name !== "/quiz/ai-questions") expect(code, name).toContain(`"${name}"`);
  expect(readFileSync("features/quiz/api/ai.ts", "utf8")).toContain('"/quiz/ai-questions"');
});
