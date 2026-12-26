import { recordQuota, writePoint } from "../../../core/metrics.ts";

// Mỗi 10 phút lấy CPU, bộ nhớ và hạn mức từ GraphQL của Cloudflare rồi ghi sang Analytics Engine, để Grafana đọc một chỗ.
// Cần hai secret CF_ANALYTICS_TOKEN (chỉ quyền đọc Account Analytics) và CF_ACCOUNT_ID. Thiếu thì chỉ ghi nhịp "còn sống".

export const COLLECT_CRON = "*/10 * * * *"; // phải trùng với triggers.crons trong wrangler.jsonc
export const SCRIPT = "rieuphen";
const GRAPHQL = "https://api.cloudflare.com/client/v4/graphql";

type Secrets = { CF_ANALYTICS_TOKEN?: string; CF_ACCOUNT_ID?: string; MONITOR_TEST?: string };
type Row = { sum?: Record<string, unknown>; max?: Record<string, unknown>; quantiles?: Record<string, unknown>; dimensions?: Record<string, unknown> };
type Reading = { name: string; value: number; limit?: number }; // có limit là hạn mức

export interface Source {
  name: string;
  /** Tên bảng, bộ lọc và các trường cần lấy trong viewer.accounts. */
  dataset: string;
  filter: (at: number) => string;
  fields: string;
  read: (rows: Row[]) => Reading[];
}

/** Lấy số, thiếu trường thì ném lỗi để nguồn này bị tính là hỏng, thay vì ghi số 0 sai. */
function num(group: Record<string, unknown> | undefined, field: string): number {
  const value = group?.[field];
  if (typeof value !== "number" || !Number.isFinite(value)) throw new Error(`thiếu trường ${field}`);
  return value;
}
const total = (rows: Row[], field: string) => rows.reduce((sum, r) => sum + num(r.sum, field), 0);

/** Hạn mức tính lại lúc 0:00 UTC, nên cộng dồn từ đó. */
const today = (at: number) => `date_geq: "${new Date(at).toISOString().slice(0, 10)}"`;
const sinceMidnight = (at: number) => `datetime_geq: "${new Date(at).toISOString().slice(0, 10)}T00:00:00Z"`;
/** Khung 10 phút, lùi 5 phút vì số liệu của Cloudflare lên trễ. Các lần chạy nối tiếp nhau, không đếm trùng. */
const lastWindow = (at: number) => {
  const end = Math.floor(at / 600_000) * 600_000 - 300_000;
  return `scriptName: "${SCRIPT}", datetime_geq: "${new Date(end - 600_000).toISOString()}", datetime_leq: "${new Date(end - 1).toISOString()}"`;
};

// Hạn mức gói miễn phí, kiểm ngày 27/12/2026 ở trang giá của từng dịch vụ. Tính cho cả tài khoản, trừ dung lượng là từng cơ sở dữ liệu.
export const SOURCES: Source[] = [
  {
    name: "requests", dataset: "workersInvocationsAdaptive", filter: sinceMidnight, fields: "sum { requests }",
    read: (rows) => [{ name: "worker_requests", value: total(rows, "requests"), limit: 100_000 }],
  },
  {
    name: "d1_rows", dataset: "d1AnalyticsAdaptiveGroups", filter: today, fields: "sum { rowsRead rowsWritten }",
    read: (rows) => [
      { name: "d1_rows_read", value: total(rows, "rowsRead"), limit: 5_000_000 },
      { name: "d1_rows_written", value: total(rows, "rowsWritten"), limit: 100_000 },
    ],
  },
  {
    // Lấy từ hôm qua vì đầu ngày có thể chưa có số mới. Cơ sở dữ liệu lớn nhất là cái chạm trần 500 MB trước
    name: "d1_storage", dataset: "d1StorageAdaptiveGroups", filter: (at) => today(at - 86_400_000), fields: "max { databaseSizeBytes } dimensions { databaseId }",
    read: (rows) => (rows.length ? [{ name: "d1_storage_bytes", value: Math.max(...rows.map((r) => num(r.max, "databaseSizeBytes"))), limit: 500_000_000 }] : []),
  },
  {
    name: "ai", dataset: "aiInferenceAdaptiveGroups", filter: today, fields: "sum { totalNeurons }",
    read: (rows) => [{ name: "ai_neurons", value: total(rows, "totalNeurons"), limit: 10_000 }],
  },
  {
    name: "durable_objects", dataset: "durableObjectsInvocationsAdaptiveGroups", filter: today, fields: "sum { requests }",
    read: (rows) => [{ name: "do_requests", value: total(rows, "requests"), limit: 100_000 }],
  },
  {
    // cpuTime tính bằng micro giây (cùng bảng có trường cpuTimeUs)
    name: "cpu", dataset: "workersInvocationsAdaptive", filter: lastWindow, fields: "quantiles { cpuTimeP50 cpuTimeP99 memoryUsageBytesP50 memoryUsageBytesP99 }",
    read: ([row]) => (row ? [
      { name: "cpu_p50_ms", value: num(row.quantiles, "cpuTimeP50") / 1000 },
      { name: "cpu_p99_ms", value: num(row.quantiles, "cpuTimeP99") / 1000 },
      { name: "memory_p50_bytes", value: num(row.quantiles, "memoryUsageBytesP50") },
      { name: "memory_p99_bytes", value: num(row.quantiles, "memoryUsageBytesP99") },
    ] : []),
  },
  {
    name: "exceeded", dataset: "workersInvocationsAdaptive", filter: lastWindow, fields: "sum { requests } dimensions { status }",
    read: (rows) => [{ name: "exceeded", value: total(rows.filter((r) => /^exceeded/i.test(String(r.dimensions?.status))), "requests") }],
  },
];

/** Hỏi một nguồn. Mỗi nguồn một yêu cầu riêng để một truy vấn sai không kéo hỏng các truy vấn khác. */
export async function ask(source: Source, account: string, token: string, at: number, url = GRAPHQL): Promise<Reading[]> {
  if (!/^[0-9a-f]{32}$/i.test(account)) throw new Error("CF_ACCOUNT_ID phải là 32 ký tự 0-9 a-f");
  const query = `{ viewer { accounts(filter: { accountTag: "${account}" }) { ${source.dataset}(limit: 1000, filter: { ${source.filter(at)} }) { ${source.fields} } } } }`;
  const res = await fetch(url, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ query }),
    signal: AbortSignal.timeout(10_000),
  });
  const reply = (await res.json().catch(() => ({}))) as { data?: { viewer?: { accounts?: Record<string, Row[]>[] } } | null; errors?: { message?: string }[] | null };
  if (!res.ok || reply.errors?.length) throw new Error(`HTTP ${res.status} ${reply.errors?.[0]?.message ?? ""}`.replaceAll(account, "***"));
  const rows = reply.data?.viewer?.accounts?.[0]?.[source.dataset];
  if (!Array.isArray(rows)) throw new Error("trả lời không có số liệu");
  return source.read(rows);
}

/** Mốc một việc nền vừa chạy xong. failed: số phần bị hỏng, 0 là tốt. */
export const recordCron = (env: Env, name: "cleanup" | "collect", failed: number, detail?: string): void =>
  writePoint(env, { kind: "cron", name, group: failed ? "5xx" : "ok", value: failed, detail });

export async function collect(env: Env, at: number): Promise<void> {
  const { CF_ANALYTICS_TOKEN: token, CF_ACCOUNT_ID: account, MONITOR_TEST: test } = env as Env & Secrets;
  // Thử báo động: đặt secret MONITOR_TEST thì mỗi 10 phút có 100 lượt lỗi giả. Xóa secret là hết
  if (test) writePoint(env, { kind: "api", name: "/thu-bao-dong", method: "GET", app: "test", group: "5xx", status: 500, weight: 100, value: 0 });
  if (!token || !account) return recordCron(env, "collect", 0, "no-token");

  const done = await Promise.allSettled(SOURCES.map(async (source) => {
    for (const { name, value, limit } of await ask(source, account, token, at)) {
      if (limit) recordQuota(env, name, value, limit);
      else writePoint(env, { kind: "server", name, value });
    }
  }));
  let failed = 0;
  for (const [i, r] of done.entries()) if (r.status === "rejected") {
    failed++;
    console.warn("collect", SOURCES[i]!.name, r.reason instanceof Error ? r.reason.message : "lỗi");
  }
  recordCron(env, "collect", failed);
}
