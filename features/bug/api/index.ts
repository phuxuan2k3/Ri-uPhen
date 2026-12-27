import { Hono } from "hono";
import { body, DAY, randomId, type ApiFeature, type App } from "../../../core/api.ts";
import { recordMetric } from "../../../core/metrics.ts";
import { isPushEndpoint, sendPush } from "../../../core/push.ts";
import { insight } from "../insight.ts";
import { lastError, LIMITS, parseReport, type Ticket } from "../shared.ts";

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

// Chủ dự án xem hết bằng `npm run bugs`. Qua mạng thì chỉ ai giữ đúng mã mới xem được câu mình viết và tiến độ, không có ảnh hay thông tin máy.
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
  const id = randomId(10);
  await db.prepare("INSERT INTO bug_reports (id, screen, error, note, detail, photo, photo2, photo3, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)")
    .bind(id, detail.screen, lastError(detail.steps), note, JSON.stringify(detail), first, second, third, Date.now()).run();
  recordMetric(c.env, { app: "bug", name: "bug_report" });
  return c.json({ ok: true, id }, 201);
});

const CODE = /^[a-z2-9]{10}$/;

/** Tiến độ các yêu cầu máy này đã gửi. */
routes.post("/bug/mine", async (c) => {
  const { ids } = await body(c);
  const asked = (Array.isArray(ids) ? ids : []).filter((id): id is string => typeof id === "string" && CODE.test(id)).slice(0, LIMITS.mine);
  const { results } = await c.env.DB.prepare(
    "SELECT id, note, status, outcome, created_at AS createdAt, updated_at AS at FROM bug_reports WHERE id IN (SELECT value FROM json_each(?)) ORDER BY created_at DESC",
  ).bind(JSON.stringify(asked)).all<Ticket>();
  return c.json({ items: results, now: Date.now() });
});

/** Báo về máy khi yêu cầu đổi trạng thái. Trạng thái do chủ dự án ghi thẳng vào cơ sở dữ liệu nên việc chạy mỗi giờ mới thấy. */
routes.post("/bug/reports/:id/push", async (c) => {
  const { endpoint } = await body(c);
  if (!isPushEndpoint(endpoint)) return c.json({ message: "Trình duyệt này chưa nhận được thông báo" }, 400);
  const saved = await c.env.DB.prepare("UPDATE bug_reports SET push_endpoint = ?, push_origin = ? WHERE id = ?")
    .bind(endpoint, new URL(c.req.url).origin, c.req.param("id")).run();
  return saved.meta.changes ? c.json({ ok: true }, 201) : c.json({ message: "Không còn yêu cầu này" }, 404);
});

async function tell(env: Env): Promise<void> {
  const { results } = await env.DB.prepare("SELECT id, status, push_endpoint AS endpoint, push_origin AS origin FROM bug_reports WHERE push_endpoint IS NOT NULL AND status <> told LIMIT 40")
    .all<{ id: string; status: string; endpoint: string; origin: string }>();
  for (const r of results) {
    const dead = await sendPush(env, [r.endpoint], r.id, r.origin);
    await env.DB.prepare("UPDATE bug_reports SET told = ?1, push_endpoint = CASE WHEN ?2 THEN NULL ELSE push_endpoint END WHERE id = ?3").bind(r.status, dead.length, r.id).run();
  }
}

export const bug: ApiFeature = {
  name: "bug",
  routes,
  insight,
  bodyLimits: { "/api/bug/reports": LIMITS.perReport * Math.ceil(LIMITS.photoBytes * 4 / 3) + 16 * 1024 },
  async cleanup(env) {
    await tell(env);
    await env.DB.prepare("DELETE FROM bug_reports WHERE created_at < ?").bind(Date.now() - LIMITS.keepDays * DAY).run();
    await env.DB.prepare("DELETE FROM bug_uses WHERE day < ?").bind(today()).run();
  },
};
