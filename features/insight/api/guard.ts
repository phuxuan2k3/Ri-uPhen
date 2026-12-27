import type { Context } from "hono";
import { DAY, sha256, type App } from "../../../core/api.ts";

// Khóa vào /admin là secret của Worker: npx wrangler secret put INSIGHT_KEY. Thiếu thì trang báo chưa cấu hình và không trả số liệu.
type InsightEnv = Env & { INSIGHT_KEY?: string };

const TRIES = 5;
const WAIT = 15 * 60_000;

/** So hai mã băm, luôn đi hết chiều dài để thời gian trả lời không lộ đúng tới đâu. */
function same(a: string, b: string): boolean {
  let diff = a.length ^ b.length;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i % b.length);
  return diff === 0;
}
/** Một nhà mạng cấp cả dải IPv6 cho một máy, nên chỉ lấy 4 nhóm đầu. */
const network = (ip: string) => (ip.includes(":") ? ip.split(":").slice(0, 4).join(":") : ip);

/** null là khóa đúng. Còn lại là phản hồi từ chối. Khóa nằm ở header X-Owner-Token, không bao giờ ở URL. */
export async function checkKey(c: Context<App>): Promise<Response | null> {
  const key = (c.env as InsightEnv).INSIGHT_KEY;
  if (!key) return c.json({ message: "Chưa cấu hình khóa. Thêm secret INSIGHT_KEY cho Worker rồi mở lại." }, 503);
  const db = c.env.DB, now = Date.now();
  const who = await sha256(`${key}|${network(c.req.header("cf-connecting-ip") ?? "local")}`); // trộn khóa vào để không dò ngược ra địa chỉ
  const locked = { message: "Sai khóa nhiều lần quá. Chờ 15 phút rồi thử lại." };
  const row = await db.prepare("SELECT fails, last_at FROM insight_guard WHERE who = ?").bind(who).first<{ fails: number; last_at: number }>();
  if (row && row.fails >= TRIES && now - row.last_at < WAIT) return c.json(locked, 429);

  if (same(await sha256(c.req.header("x-owner-token") ?? ""), await sha256(key))) {
    if (row) await db.prepare("DELETE FROM insight_guard WHERE who = ?").bind(who).run();
    return null;
  }
  // Hết giờ chờ thì đếm lại từ đầu. Đếm ngay trong câu lệnh để gửi dồn cùng lúc cũng không lọt
  const { fails } = (await db.prepare(
    `INSERT INTO insight_guard (who, fails, last_at) VALUES (?1, 1, ?2)
     ON CONFLICT (who) DO UPDATE SET fails = CASE WHEN ?2 - last_at > ?3 THEN 1 ELSE fails + 1 END, last_at = ?2 RETURNING fails`,
  ).bind(who, now, WAIT).first<{ fails: number }>())!;
  return fails >= TRIES ? c.json(locked, 429) : c.json({ message: `Sai khóa. Còn ${TRIES - fails} lần thử.` }, 401);
}

export const sweepGuard = (db: D1Database) => db.prepare("DELETE FROM insight_guard WHERE last_at < ?").bind(Date.now() - DAY).run();
