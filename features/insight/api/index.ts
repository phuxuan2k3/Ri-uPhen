import { Hono } from "hono";
import type { ApiFeature, App } from "../../../core/api.ts";
import { recordMetric } from "../../../core/metrics.ts";
import { MAX_BYTES } from "../../../core/insight.ts";
import { RAW_PAGE, addDays, allowList, DAY, dayOf, marksOf, parseSession, type Info } from "../shared.ts";
import { checkKey, sweepGuard } from "./guard.ts";

export const KEEP_DAYS = 30; // giữ chi tiết từng phiên
export const CHART_DAYS = 28;
export const BUSY = 10_000; // quá số phiên này trong ngày thì chỉ ghi 1/10
const SAMPLE = 10;

// Gộp các dấu của một ngày thành một chuỗi JSON ngay trong SQL, để máy chủ không phải đọc từng phiên
const TALLY = `SELECT json_group_array(json_array(os, place, mark, n, total)) AS data FROM (
  SELECT s.os, s.place, j.key AS mark, SUM(s.weight) AS n, SUM(s.weight * j.value) AS total
  FROM insight_sessions s, json_each(s.marks) j WHERE s.day = ?1 AND s.started_at < ?2 GROUP BY s.os, s.place, j.key)`;
const tally = (db: D1Database, day: string, before = Number.MAX_SAFE_INTEGER) => db.prepare(TALLY).bind(day, before);

/** Số phiên trong ngày, ước lượng từ 1/32 bảng (mã phiên ngẫu nhiên) để khỏi đếm hết. Mỗi máy chủ nhớ 5 phút. */
let counted = { day: "", at: 0, sessions: 0 };
async function busy(db: D1Database, day: string): Promise<boolean> {
  if (counted.day !== day || Date.now() - counted.at > 5 * 60_000) {
    const row = await db.prepare("SELECT COUNT(*) AS n FROM insight_sessions WHERE day = ? AND id >= '2' AND id < '3'").bind(day).first<{ n: number }>();
    counted = { day, at: Date.now(), sessions: (row?.n ?? 0) * 32 };
  }
  return counted.sessions >= BUSY;
}
export const forgetCount = () => { counted = { day: "", at: 0, sessions: 0 }; };
/** Phiên nào được giữ khi lấy mẫu: tính từ mã phiên, nên gửi thêm lần nữa vẫn ra cùng kết quả. */
export const kept = (id: string) => [...id].reduce((hash, ch) => (hash * 31 + ch.charCodeAt(0)) >>> 0, 7) % SAMPLE === 0;

export function insight(apps: ApiFeature[]): ApiFeature {
  const allowed = allowList(apps.map((f) => ({ insight: f.insight, apiPaths: [...new Set(f.routes.routes.map((r) => r.path))] })));
  const routes = new Hono<App>();

  routes.post("/insight/steps", async (c) => {
    if ((c.req.header("sec-fetch-site") ?? "same-origin") !== "same-origin") return c.body(null, 403); // trang khác gửi bậy vào
    const { success } = await c.env.INSIGHT_LIMIT.limit({ key: c.req.header("cf-connecting-ip") ?? "local" });
    if (!success) return c.body(null, 429);
    const s = parseSession(await c.req.json().catch(() => null), allowed);
    if (!s) return c.body(null, 400);

    const startedAt = Date.now() - s.age * 100, day = dayOf(startedAt);
    const info: Info = { width: s.width, net: s.net, theme: s.theme, visit: s.visit, days: s.days, load: s.load, age: s.age };
    const values = [day, s.id, s.steps.length, JSON.stringify(info), JSON.stringify(s.steps), JSON.stringify(marksOf(s, allowed.apps))];
    // Lỗi trên máy người dùng, cho Grafana: mỗi phiên đếm một lần, ở lần gửi đầu tiên có lỗi. Mất mạng thì không tính
    const broken = s.steps.findIndex(([, code]) => /^(e:|a:5)/.test(code));
    if (broken >= 0) {
      const before = await c.env.DB.prepare("SELECT size FROM insight_sessions WHERE day = ? AND id = ?").bind(day, s.id).first<{ size: number }>();
      if (broken >= (before?.size ?? 0)) recordMetric(c.env, { app: "web", name: "client_error", detail: s.steps[broken]![1].split("@")[0] });
    }
    const crowded = await busy(c.env.DB, day);
    // Gửi lặp, gửi lộn thứ tự hoặc gửi quá nhiều lần thì không ghi
    const change = "sends = sends + 1, size = ?3, info = ?4, steps = ?5, marks = ?6";
    const newer = "size <= ?3 AND sends < 12 AND (size < ?3 OR info <> ?4)";
    if (crowded && !kept(s.id)) await c.env.DB.prepare(`UPDATE insight_sessions SET ${change} WHERE day = ?1 AND id = ?2 AND ${newer}`).bind(...values).run();
    else await c.env.DB.prepare(
      `INSERT INTO insight_sessions (day, id, size, info, steps, marks, started_at, weight, os, place) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)
       ON CONFLICT (day, id) DO UPDATE SET ${change} WHERE ${newer}`,
    ).bind(...values, startedAt, crowded ? SAMPLE : 1, s.os, s.place).run();
    return c.body(null, 204);
  });

  // ----- Phần cần khóa -----

  routes.get("/insight/report", async (c) => {
    const refused = await checkKey(c);
    if (refused) return refused;
    const db = c.env.DB, now = Date.now(), today = dayOf(now);
    const { results } = await db.prepare("SELECT day, data FROM insight_daily WHERE day > ?").bind(addDays(today, -CHART_DAYS)).all<{ day: string; data: string }>();
    const have = new Map(results.map((r) => [r.day, r.data]));
    const missing = Array.from({ length: CHART_DAYS }, (_, i) => addDays(today, -i)).filter((day) => !have.has(day));
    const fresh = await db.batch<{ data: string }>([...missing.map((day) => tally(db, day)), tally(db, addDays(today, -7), now - 7 * DAY)]);
    const same = fresh.pop()!.results[0]!.data;
    missing.forEach((day, i) => have.set(day, fresh[i]!.results[0]!.data));
    // Ghép chuỗi thẳng, không đọc JSON ra rồi viết lại
    return c.body(`{"today":"${today}","days":{${[...have].map(([day, data]) => `"${day}":${data}`).join(",")}},"sameTime":${same}}`, 200, { "Content-Type": "application/json" });
  });

  /** Các phiên gần nhất có một dấu, trong 7 ngày. */
  routes.get("/insight/sessions", async (c) => {
    const refused = await checkKey(c);
    if (refused) return refused;
    const { mark = "", os = "", place = "" } = c.req.query();
    if (!mark || mark.length > 200 || /["\\]/.test(mark)) return c.json({ message: "Không có dấu này" }, 400);
    const { results } = await c.env.DB.prepare(
      `SELECT started_at, os, place, info, steps FROM insight_sessions
       WHERE day > ?1 AND json_extract(marks, ?2) IS NOT NULL AND (?3 = '' OR os = ?3) AND (?4 = '' OR place = ?4 OR (?4 = 'web' AND place = ''))
       ORDER BY day DESC, started_at DESC LIMIT 10`,
    ).bind(addDays(dayOf(Date.now()), -7), `$."${mark}"`, os, place).all<Record<"started_at" | "os" | "place" | "info" | "steps", string>>();
    return c.body(`[${results.map((r) => `{"startedAt":${r.started_at},"os":"${r.os}","place":"${r.place}","info":${r.info},"steps":${r.steps}}`).join(",")}]`, 200, { "Content-Type": "application/json" });
  });

  /** Dữ liệu thô, mới nhất trước. Xem tiếp thì gửi lại after là "giờ bắt đầu.mã phiên" của dòng cuối. */
  routes.get("/insight/raw", async (c) => {
    const refused = await checkKey(c);
    if (refused) return refused;
    const { app = "", os = "", place = "", after = "" } = c.req.query();
    const from = /^(\d{1,15})\.([a-z0-9]{1,16})$/.exec(after);
    if ((after && !from) || !/^[\w-]{0,40}$/.test(app)) return c.json({ message: "Không đọc được yêu cầu này" }, 400);
    const at = from ? Number(from[1]) : Date.now() + DAY;
    const { results } = await c.env.DB.prepare(
      `SELECT id, started_at, weight, sends, os, place, info, steps, marks FROM insight_sessions
       WHERE day <= ?1 AND (started_at < ?2 OR (started_at = ?2 AND id < ?3))
         AND (?4 = '' OR json_extract(marks, ?5) IS NOT NULL) AND (?6 = '' OR os = ?6) AND (?7 = '' OR place = ?7 OR (?7 = 'web' AND place = ''))
       ORDER BY day DESC, started_at DESC, id DESC LIMIT ?8`,
    ).bind(dayOf(at), at, from?.[2] ?? "", app, `$."a:${app}"`, os, place, RAW_PAGE).all<Record<string, string>>();
    return c.body(`[${results.map((r) => `{"id":"${r.id}","startedAt":${r.started_at},"weight":${r.weight},"sends":${r.sends},"os":"${r.os}","place":"${r.place}","info":${r.info},"steps":${r.steps},"marks":${r.marks}}`).join(",")}]`, 200, { "Content-Type": "application/json" });
  });

  return {
    name: "insight",
    routes,
    bodyLimits: { "/api/insight/steps": MAX_BYTES + 512 },
    ownLimit: ["/api/insight/steps"],
    pages: { "/admin": adminPage },
    async cleanup(env) {
      const db = env.DB, now = Date.now(), today = dayOf(now);
      const { results } = await db.prepare("SELECT day FROM insight_daily WHERE day >= ?").bind(addDays(today, -KEEP_DAYS)).all<{ day: string }>();
      const have = new Set(results.map((r) => r.day));
      // Chờ tới 2 giờ sáng để phiên mở lúc gần nửa đêm kịp gửi nốt
      const last = dayOf(now - 2 * 3_600_000);
      const due = Array.from({ length: KEEP_DAYS }, (_, i) => addDays(today, -i - 1)).filter((day) => day < last && !have.has(day)).slice(0, 5);
      for (const day of due) await db.prepare(`INSERT OR IGNORE INTO insight_daily (day, data) SELECT ?1, data FROM (${TALLY})`).bind(day, now).run();
      await db.prepare("DELETE FROM insight_sessions WHERE day < ?").bind(addDays(today, -KEEP_DAYS)).run();
      await sweepGuard(db);
    },
  };
}

/** Trang /admin: đúng index.html của app, thêm lời dặn máy tìm kiếm đừng ghi. */
async function adminPage(request: Request, env: Env): Promise<Response> {
  const page = await env.ASSETS.fetch(new Request(new URL("/", request.url), { headers: request.headers }));
  const headers = new Headers(page.headers);
  headers.delete("etag");
  headers.set("Cache-Control", "no-cache");
  headers.set("X-Robots-Tag", "noindex, nofollow");
  headers.set("Referrer-Policy", "no-referrer");
  return new Response(page.body, { status: page.status, headers });
}
