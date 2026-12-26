import { Hono } from "hono";
import { body, DAY, randomId, sha256, type ApiFeature, type App } from "../../../core/api.ts";
import { recordMetric } from "../../../core/metrics.ts";
import { lastError, LIMITS, parseReport } from "../shared.ts";

const today = () => new Date().toISOString().slice(0, 10);

/** Giữ một lượt cho who trong ngày. false là đã hết lượt. */
async function take(db: D1Database, who: string, max: number): Promise<boolean> {
  const saved = await db.prepare("INSERT INTO bug_uses (day, who, uses) VALUES (?1, ?2, 1) ON CONFLICT (day, who) DO UPDATE SET uses = uses + 1 WHERE uses < ?3")
    .bind(today(), who, max).run();
  return saved.meta.changes > 0;
}

function decode(photo: string): Uint8Array | null {
  try {
    const data = Uint8Array.from(atob(photo), (ch) => ch.charCodeAt(0));
    return data.length >= 100 && data.length <= LIMITS.photoBytes && data[0] === 0xff && data[1] === 0xd8 && data[2] === 0xff ? data : null;
  } catch { return null; }
}

const routes = new Hono<App>();

// Không có API đọc báo cáo: chủ dự án xem bằng `npm run bugs`.
routes.post("/bug/reports", async (c) => {
  const parsed = parseReport(await body(c));
  if ("problem" in parsed) return c.json({ message: parsed.problem }, 400);
  const { note, photo, ...detail } = parsed.report;
  const image = photo ? decode(photo) : null;
  if (photo && !image) return c.json({ message: "Ảnh này không đọc được, thử ảnh khác nha" }, 400);

  const db = c.env.DB;
  if (!(await take(db, await sha256(`bug|${today()}|${c.req.header("cf-connecting-ip") ?? "local"}`), LIMITS.perNetwork)))
    return c.json({ message: "Hôm nay bạn báo nhiều rồi, mai báo tiếp nha" }, 429);
  if (!(await take(db, "*", LIMITS.perDay))) return c.json({ message: "Hôm nay nhận nhiều báo cáo quá, mai bạn thử lại nha" }, 429);

  await db.prepare(
    `INSERT INTO bug_reports (id, screen, error, note, detail, photo, created_at)
     VALUES (?1, ?2, ?3, ?4, ?5, CASE WHEN (SELECT COUNT(*) FROM bug_reports WHERE photo IS NOT NULL) < ?7 THEN ?6 END, ?8)`,
  ).bind(randomId(10), detail.screen, lastError(detail.steps), note, JSON.stringify(detail), image, LIMITS.photos, Date.now()).run();
  recordMetric(c.env, { app: "bug", name: "bug_report" });
  return c.json({ ok: true }, 201);
});

export const bug: ApiFeature = {
  name: "bug",
  routes,
  bodyLimits: { "/api/bug/reports": Math.ceil(LIMITS.photoBytes * 4 / 3) + 16 * 1024 },
  async cleanup(env) {
    await env.DB.prepare("DELETE FROM bug_reports WHERE created_at < ?").bind(Date.now() - LIMITS.keepDays * DAY).run();
    await env.DB.prepare("DELETE FROM bug_uses WHERE day < ?").bind(today()).run();
  },
};
