import { Hono } from "hono";
import { body, randomId, sha256, type App } from "./api.ts";
import { parseName } from "./text.ts";

/** Hồ sơ của một máy: biệt danh và ảnh đại diện. Máy chứng minh mình bằng mã riêng gửi trong X-Owner-Token. */

export const AVATAR_BYTES = 40 * 1024;
const KEY = /^[a-z0-9]{32}$/;

export interface Person { id: string; name: string; avatar: number }

/** Người đang gọi, theo mã trên máy. null là chưa có hồ sơ. */
export async function personOf(db: D1Database, key: unknown): Promise<Person | null> {
  if (typeof key !== "string" || !KEY.test(key)) return null;
  return db.prepare("SELECT id, name, avatar_rev AS avatar FROM core_people WHERE key_hash = ?").bind(await sha256(key)).first<Person>();
}

export const people = new Hono<App>();

/** Tạo hoặc cập nhật hồ sơ của máy này. */
people.post("/me", async (c) => {
  const key = c.req.header("x-owner-token") ?? "";
  const named = parseName((await body(c)).name);
  if (!KEY.test(key)) return c.json({ message: "Máy này chưa có mã, tải lại trang nhé" }, 400);
  if ("problem" in named) return c.json(named.problem, 400);
  await c.env.DB.prepare(
    "INSERT INTO core_people (id, key_hash, name, seen_at) VALUES (?1, ?2, ?3, ?4) ON CONFLICT (key_hash) DO UPDATE SET name = ?3, seen_at = ?4",
  ).bind(randomId(12), await sha256(key), named.name, Date.now()).run();
  return c.json(await personOf(c.env.DB, key));
});

people.put("/me/avatar", async (c) => {
  const me = await personOf(c.env.DB, c.req.header("x-owner-token"));
  if (!me) return c.json({ message: "Máy này chưa có hồ sơ, tải lại trang nhé" }, 404);
  const { data } = await body(c);
  let bytes: Uint8Array | null = null;
  try { bytes = typeof data === "string" ? Uint8Array.from(atob(data), (ch) => ch.charCodeAt(0)) : null; } catch { /* không phải base64 */ }
  if (!bytes || bytes.length < 100 || bytes.length > AVATAR_BYTES || bytes[0] !== 0xff || bytes[1] !== 0xd8 || bytes[2] !== 0xff)
    return c.json({ message: "Ảnh này không dùng được, thử ảnh khác nha" }, 400);
  const avatar = Date.now();
  await c.env.DB.prepare("UPDATE core_people SET avatar = ?, avatar_rev = ? WHERE id = ?").bind(bytes, avatar, me.id).run();
  return c.json({ ...me, avatar });
});

people.get("/me/avatar/:id", async (c) => {
  const row = await c.env.DB.prepare("SELECT avatar FROM core_people WHERE id = ? AND avatar_rev > 0").bind(c.req.param("id")).first<{ avatar: ArrayBuffer | number[] }>();
  if (!row) return c.json({ message: "Không có ảnh" }, 404);
  return new Response(new Uint8Array(row.avatar), {
    headers: { "Content-Type": "image/jpeg", "Cache-Control": "public, max-age=86400", "X-Content-Type-Options": "nosniff", "Content-Security-Policy": "default-src 'none'" },
  });
});
