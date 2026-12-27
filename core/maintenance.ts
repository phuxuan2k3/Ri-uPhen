// Bảo trì từng app: bảng `maintenance` có dòng nào thì app đó tắt. Nhớ tạm vài giây để mỗi lượt gọi không phải hỏi cơ sở dữ liệu.
export const MAINTENANCE_MESSAGE = "Chỗ này đang bảo trì, lát quay lại nha";
const KEEP = 10_000;
let cache: { at: number; off: string[] } | null = null;

export async function offApps(db: D1Database, fresh = false): Promise<string[]> {
  if (!fresh && cache && Date.now() - cache.at < KEEP) return cache.off;
  try {
    const { results } = await db.prepare("SELECT app FROM maintenance").all<{ app: string }>();
    cache = { at: Date.now(), off: results.map((r) => r.app) };
  } catch (err) {
    console.error("bảo trì: không đọc được", err); // đọc lỗi thì giữ như lần trước, đừng tự tắt app
  }
  return cache?.off ?? [];
}

export async function setOff(db: D1Database, app: string, off: boolean): Promise<string[]> {
  await (off
    ? db.prepare("INSERT OR IGNORE INTO maintenance (app, since) VALUES (?, ?)").bind(app, Date.now())
    : db.prepare("DELETE FROM maintenance WHERE app = ?").bind(app)).run();
  return offApps(db, true);
}
