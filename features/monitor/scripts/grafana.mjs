// Dựng nguồn dữ liệu, bảng và luật báo động trong Grafana. Chạy lại bao nhiêu lần cũng chỉ có một bộ.
//   npm run monitor:grafana              thử một luật báo động trước, chạy được mới dựng tất cả
//   npm run monitor:grafana -- --bang    chỉ dựng nguồn dữ liệu và bảng, chưa có báo động
//   npm run monitor:grafana -- --check   thử từng truy vấn của bảng, của luật, và từng nguồn số liệu Cloudflare
//   npm run monitor:grafana -- --remove  xóa mọi thứ script này đã dựng
// Biến môi trường: GRAFANA_URL, GRAFANA_TOKEN, CF_ANALYTICS_TOKEN, CF_ACCOUNT_ID.
// Tùy chọn: ALERT_EMAIL (nơi nhận báo động), GRAFANA_RECEIVER (tên contact point có sẵn, thay cho ALERT_EMAIL).
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { ask, SOURCES } from "../api/collect.ts";

const PLUGIN = "vertamedia-clickhouse-datasource";
const UID = "rieuphen"; // thư mục, bảng, contact point
const DS = "rieuphen-ae";
// Mỗi truy vấn qua plugin tốn 2 lượt đọc, vì plugin luôn hỏi thêm múi giờ. Chia hai nhóm để cả ngày hết khoảng 5.800 trong 10.000 lượt miễn phí
const GROUPS = [{ name: "rieuphen", every: 300, slow: false }, { name: "rieuphen-cham-hon", every: 600, slow: true }];
const TRIAL = "rieuphen-thu";

const need = (name) => process.env[name]?.trim() || stop(`Thiếu biến môi trường ${name}`);
const secrets = () => ["GRAFANA_TOKEN", "CF_ANALYTICS_TOKEN", "CF_ACCOUNT_ID", "ALERT_EMAIL"].map((n) => process.env[n]?.trim()).filter(Boolean);
/** Mọi thứ in ra đều đi qua đây, để lỡ máy chủ trả lại token trong câu lỗi thì cũng không lộ. */
const hide = (text) => secrets().reduce((t, s) => t.replaceAll(s, "***"), String(text));
const say = (text) => console.log(hide(text));
class Stop extends Error {}
function stop(message) { throw new Stop(message); }

const load = (file) => JSON.parse(readFileSync(new URL(`../grafana/${file}`, import.meta.url), "utf8"));
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

function grafanaUrl() {
  const raw = need("GRAFANA_URL").replace(/\/+$/, "");
  const url = new URL(/^https?:\/\//.test(raw) ? raw : `https://${raw}`);
  const local = ["localhost", "127.0.0.1"].includes(url.hostname);
  if (url.protocol !== "https:" && !local) stop("GRAFANA_URL phải là https, để token không đi qua đường không mã hóa");
  return url.href.replace(/\/+$/, "");
}

/** Gọi Grafana. ok: các mã chấp nhận được ngoài 2xx, khi đó trả về null. */
async function grafana(method, path, body, ok = []) {
  const res = await fetch(grafanaUrl() + path, {
    method,
    redirect: "error",
    headers: { Authorization: `Bearer ${need("GRAFANA_TOKEN")}`, "Content-Type": "application/json", "X-Disable-Provenance": "true" },
    body: body && JSON.stringify(body),
    signal: AbortSignal.timeout(60_000),
  });
  const text = await res.text();
  if (ok.includes(res.status)) return null;
  if (!res.ok) stop(`Grafana trả ${res.status} khi ${method} ${path}: ${text.slice(0, 300)}`);
  try { return text ? JSON.parse(text) : {}; } catch { return stop(`Grafana trả lời không phải JSON khi ${method} ${path}. Kiểm tra lại GRAFANA_URL`); }
}

const queryModel = (refId, sql) => ({
  refId, datasource: { type: PLUGIN, uid: DS }, query: sql, rawQuery: true, editorMode: "sql", format: "table", round: "0s", interval: "", intervalFactor: 1,
  dateTimeType: "DATETIME", dateTimeColDataType: "timestamp", dateColDataType: "", skip_comments: true, add_metadata: false, extrapolate: false, intervalMs: 60_000, maxDataPoints: 100,
});

/** Từ bản rút gọn trong alerts.json sang luật của Grafana: A lấy số, B rút về một con số, C so với ngưỡng. */
function toRule(r, group, receiver, repeat = "1h", wait = "30s") {
  const expr = { type: "__expr__", uid: "__expr__" };
  const evaluator = r.lt === undefined ? { type: "gt", params: [r.gt] } : { type: "lt", params: [r.lt] };
  return {
    uid: r.uid, title: r.title, ruleGroup: group, folderUID: UID, orgID: 1, condition: "C", for: "0s", keepFiringFor: r.keepFor ?? "0s", isPaused: false,
    // Mặc định truy vấn hỏng thì giữ nguyên trạng thái: luật "Mất số liệu" đã báo rồi, khỏi báo chục cái cùng lúc
    noDataState: r.noData ?? "OK", execErrState: r.error ?? "KeepLast",
    labels: { app: "rieuphen", muc: r.severity },
    annotations: { summary: r.summary, __dashboardUid__: UID, __panelId__: "2" },
    notification_settings: { receiver, group_wait: wait, group_interval: "5m", repeat_interval: repeat },
    data: [
      { refId: "A", queryType: "", relativeTimeRange: { from: 600, to: 0 }, datasourceUid: DS, model: queryModel("A", r.sql) },
      { refId: "B", queryType: "", relativeTimeRange: { from: 0, to: 0 }, datasourceUid: "__expr__", model: { refId: "B", type: "reduce", datasource: expr, expression: "A", reducer: "last" } },
      { refId: "C", queryType: "", relativeTimeRange: { from: 0, to: 0 }, datasourceUid: "__expr__", model: { refId: "C", type: "threshold", datasource: expr, expression: "B", conditions: [{ evaluator }] } },
    ],
  };
}

const groupPath = (group) => `/api/v1/provisioning/folder/${UID}/rule-groups/${group}`;
const putGroup = (group, interval, rules) => grafana("PUT", groupPath(group), { title: group, folderUid: UID, interval, rules });

async function setUpSource() {
  if (!(await grafana("GET", `/api/plugins/${PLUGIN}/settings`, undefined, [404])))
    stop('Grafana chưa có plugin. Vào Administration > Plugins, tìm "Altinity plugin for ClickHouse", bấm Install, đợi một phút rồi chạy lại');
  const account = need("CF_ACCOUNT_ID");
  if (!/^[0-9a-f]{32}$/i.test(account)) stop("CF_ACCOUNT_ID phải là 32 ký tự 0-9 a-f");
  const source = {
    uid: DS, name: "RiêuPhen (Cloudflare)", type: PLUGIN, access: "proxy", url: `https://api.cloudflare.com/client/v4/accounts/${account}/analytics_engine/sql`, basicAuth: false, isDefault: false,
    jsonData: { usePOST: true, httpHeaderName1: "Authorization" },
    secureJsonData: { httpHeaderValue1: `Bearer ${need("CF_ANALYTICS_TOKEN")}` },
  };
  const old = await grafana("GET", `/api/datasources/uid/${DS}`, undefined, [404]);
  await grafana(old ? "PUT" : "POST", old ? `/api/datasources/uid/${DS}` : "/api/datasources", source);
  const health = await grafana("GET", `/api/datasources/uid/${DS}/health`, undefined, [400, 500]);
  if (health?.status !== "OK") stop(`Grafana không đọc được Analytics Engine: ${health?.message ?? "kiểm tra CF_ANALYTICS_TOKEN và CF_ACCOUNT_ID"}`);
  say("Nguồn dữ liệu: xong");
}

async function setUpFolder() {
  if (!(await grafana("GET", `/api/folders/${UID}`, undefined, [404]))) await grafana("POST", "/api/folders", { uid: UID, title: "RiêuPhen" });
}

async function setUpReceiver() {
  const email = process.env.ALERT_EMAIL?.trim();
  if (!email) {
    const receiver = process.env.GRAFANA_RECEIVER?.trim() || "grafana-default-email";
    const all = await grafana("GET", "/api/v1/provisioning/contact-points");
    if (!all.some((p) => p.name === receiver)) stop(`Không có contact point tên "${receiver}". Đặt ALERT_EMAIL hoặc GRAFANA_RECEIVER rồi chạy lại`);
    say(`Báo động gửi tới contact point có sẵn: ${receiver}`);
    return receiver;
  }
  const point = { uid: UID, name: "RiêuPhen", type: "email", settings: { addresses: email, singleEmail: true }, disableResolveMessage: false };
  const exists = (await grafana("GET", "/api/v1/provisioning/contact-points")).some((p) => p.uid === UID);
  await grafana(exists ? "PUT" : "POST", `/api/v1/provisioning/contact-points${exists ? `/${UID}` : ""}`, point);
  say("Nơi nhận: xong. Tài khoản Grafana miễn phí mới chỉ gửi được email cho người có trong Grafana đó");
  return point.name;
}

/**
 * Bước thử theo PRD: một luật luôn đúng (SELECT 1 > 0) đọc qua plugin phải chuyển sang "firing".
 * Chờ 10 phút mới gửi thông báo, mà luật bị xóa trước đó, nên không ai nhận email thử.
 */
async function tryAlert(receiver) {
  say("Thử một luật báo động đọc qua plugin, mất khoảng 1-3 phút...");
  const wait = Number(process.env.TRIAL_SECONDS ?? 240) * 1000;
  let seen = "chưa chạy lần nào";
  try {
    await putGroup(TRIAL, 60, [toRule({ uid: TRIAL, title: "Thử báo động (tự xóa)", severity: "thu", gt: 0, sql: "SELECT 1 AS mot", summary: "Bài thử, bỏ qua" }, TRIAL, receiver, "4h", "10m")]);
    for (const end = Date.now() + wait; Date.now() < end; await sleep(Math.min(5000, wait / 4))) {
      const { data } = await grafana("GET", "/api/prometheus/grafana/api/v1/rules");
      const rule = data?.groups?.filter((g) => g.name === TRIAL).flatMap((g) => g.rules ?? [])[0];
      if (rule) seen = `trạng thái ${rule.state}, sức khỏe ${rule.health}${rule.lastError ? `, lỗi: ${rule.lastError}` : ""}`;
      if (rule?.state === "firing" && rule.health !== "error" && rule.health !== "nodata") return say("Thử báo động: chạy được");
    }
  } finally {
    await grafana("DELETE", groupPath(TRIAL), undefined, [404]);
  }
  stop(`Luật báo động đọc qua plugin KHÔNG chạy được trên Grafana này (${seen}). Dừng ở đây theo PRD, chưa dựng bảng và luật nào. Cần hỏi chủ dự án`);
}

async function setUpBoard() {
  const { url } = await grafana("POST", "/api/dashboards/db", { dashboard: { ...load("dashboard.json"), id: null }, folderUid: UID, overwrite: true, message: "npm run monitor:grafana" });
  say(`Bảng: xong ${url ?? ""}`);
}

async function boardOnly() {
  await setUpSource();
  await setUpFolder();
  await setUpBoard();
}

async function setUp() {
  await setUpSource();
  await setUpFolder();
  const receiver = await setUpReceiver();
  await tryAlert(receiver);
  await setUpBoard();
  const { rules } = load("alerts.json");
  for (const { name, every, slow } of GROUPS) // thay cả nhóm, nên luật đã bỏ khỏi file cũng biến mất
    await putGroup(name, every, rules.filter((r) => Boolean(r.slow) === slow).map((r) => toRule(r, name, receiver)));
  say(`Luật báo động: xong ${rules.length} luật`);
  say("Chạy tiếp với --check để thử từng truy vấn");
}

async function check() {
  let bad = 0;
  const report = (name, error, detail = "") => {
    if (error) bad++;
    say(`${error ? "HỎNG" : "được "}  ${name}${error ? `: ${error}` : detail && ` ${detail}`}`);
  };
  const dashboard = load("dashboard.json");
  const fill = (sql) => sql.replaceAll("${api:raw}", "%").replaceAll("${version:raw}", "%");
  const queries = [
    ...dashboard.panels.flatMap((p) => (p.targets ?? []).map((t) => [`bảng: ${p.title}`, t])),
    ...dashboard.templating.list.map((v) => [`bộ lọc: ${v.label}`, queryModel("A", v.query)]),
    ...load("alerts.json").rules.map((r) => [`luật: ${r.title}`, queryModel("A", r.sql)]),
  ];
  for (const [name, t] of queries) {
    try {
      const body = { from: "now-24h", to: "now", queries: [{ ...t, refId: "A", query: fill(t.query), intervalMs: 300_000, maxDataPoints: 300 }] };
      const res = await fetch(`${grafanaUrl()}/api/ds/query`, {
        method: "POST", redirect: "error", signal: AbortSignal.timeout(60_000),
        headers: { Authorization: `Bearer ${need("GRAFANA_TOKEN")}`, "Content-Type": "application/json" }, body: JSON.stringify(body),
      });
      const reply = await res.json().catch(() => ({}));
      const result = reply.results?.A;
      const rows = (result?.frames ?? []).reduce((n, f) => n + (f.data?.values?.[0]?.length ?? 0), 0);
      report(name, result?.error ?? (res.ok && result ? "" : `HTTP ${res.status} ${reply.message ?? ""}`), rows ? `(${rows} dòng)` : "(chưa có số liệu)");
    } catch (err) {
      if (err instanceof Stop) throw err;
      report(name, err.message);
    }
  }
  const url = process.env.CF_GRAPHQL_URL || undefined; // chỉ để bài thử trỏ sang máy chủ giả
  for (const source of SOURCES) {
    try {
      const found = await ask(source, need("CF_ACCOUNT_ID"), need("CF_ANALYTICS_TOKEN"), Date.now(), url);
      report(`Cloudflare: ${source.name}`, "", found.map((r) => `${r.name}=${r.value}${r.limit ? `/${r.limit}` : ""}`).join(" ") || "(chưa có số liệu)");
    } catch (err) {
      if (err instanceof Stop) throw err;
      report(`Cloudflare: ${source.name}`, err.message);
    }
  }
  if (bad) stop(`${bad} truy vấn hỏng`);
  say("Mọi truy vấn đều chạy được");
}

async function remove() {
  for (const path of [groupPath(TRIAL), ...GROUPS.map((g) => groupPath(g.name)), `/api/dashboards/uid/${UID}`, `/api/v1/provisioning/contact-points/${UID}`, `/api/datasources/uid/${DS}`, `/api/folders/${UID}`])
    await grafana("DELETE", path, undefined, [404]);
  say("Đã xóa bảng, luật, nguồn dữ liệu và thư mục RiêuPhen trong Grafana");
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const mode = process.argv[2];
  const run = { undefined: setUp, "--bang": boardOnly, "--check": check, "--remove": remove }[mode];
  try {
    if (!run) stop(`Không hiểu "${mode}". Dùng --bang, --check, --remove, hoặc để trống`);
    await run();
  } catch (err) {
    console.error(hide(err instanceof Stop ? `DỪNG: ${err.message}` : `Lỗi: ${err.message}${err.cause ? ` (${err.cause.message})` : ""}`));
    process.exitCode = 1;
  }
}
