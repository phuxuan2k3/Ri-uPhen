import { Hono } from "hono";
import { body, DAY, randomId, type ApiFeature, type App } from "../../../core/api.ts";
import { recordMetric } from "../../../core/metrics.ts";
import { lastError, LIMITS, parseReport } from "../shared.ts";

const today = () => new Date().toISOString().slice(0, 10);

/** Chỉ chặn tổng cả app để không ai làm đầy cơ sở dữ liệu. Giữ một lượt cho who trong ngày. false là đã hết lượt. */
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
  const { note, photos, ...detail } = parsed.report;
  const images = photos.map(decode);
  if (images.includes(null)) return c.json({ message: "Ảnh này không đọc được, thử ảnh khác nha" }, 400);

  const db = c.env.DB;
  if (!(await take(db, "*", LIMITS.perDay))) return c.json({ message: "Hôm nay nhận nhiều báo cáo quá, mai bạn thử lại nha" }, 429);

  // Trần tính trên tổng số ảnh đang giữ. Hết chỗ thì vẫn nhận câu báo
  const kept = await db.prepare("SELECT COUNT(photo) + COUNT(photo2) + COUNT(photo3) AS n FROM bug_reports").first<{ n: number }>();
  const [first = null, second = null, third = null] = images.slice(0, Math.max(0, LIMITS.photos - kept!.n));
  await db.prepare("INSERT INTO bug_reports (id, screen, error, note, detail, photo, photo2, photo3, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)")
    .bind(randomId(10), detail.screen, lastError(detail.steps), note, JSON.stringify(detail), first, second, third, Date.now()).run();
  recordMetric(c.env, { app: "bug", name: "bug_report" });
  return c.json({ ok: true }, 201);
});

export const bug: ApiFeature = {
  name: "bug",
  routes,
  bodyLimits: { "/api/bug/reports": LIMITS.perReport * Math.ceil(LIMITS.photoBytes * 4 / 3) + 16 * 1024 },
  async cleanup(env) {
    await env.DB.prepare("DELETE FROM bug_reports WHERE created_at < ?").bind(Date.now() - LIMITS.keepDays * DAY).run();
    await env.DB.prepare("DELETE FROM bug_uses WHERE day < ?").bind(today()).run();
  },
};
