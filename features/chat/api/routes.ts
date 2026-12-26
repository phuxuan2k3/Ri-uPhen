import { Hono } from "hono";
import { body, randomId, sha256, type App } from "../../../core/api.ts";
import { chatProblem, CLOSE, LIMITS, PUBLIC_ROOM, ROOM_ID, tidy } from "../shared.ts";
import { hasBlocked, readWords } from "./words.ts";

export const findRoom = (db: D1Database, id: string) =>
  ROOM_ID.test(id) ? db.prepare("SELECT name FROM chat_rooms WHERE id = ?").bind(id).first<{ name: string }>() : Promise.resolve(null);
const roomStub = (env: Env, id: string) => env.CHAT_ROOMS.get(env.CHAT_ROOMS.idFromName(id));

/** Chỉ trang của chính app được mở kết nối. So tên miền, bỏ qua cổng để chạy được với `npm run dev:ui`. */
export function sameSite(origin: string | undefined, url: string): boolean {
  try { return !!origin && new URL(origin).hostname === new URL(url).hostname; } catch { return false; }
}

export const routes = new Hono<App>();

routes.post("/chat/rooms", async (c) => {
  const { success } = await c.env.ROOM_LIMIT.limit({ key: c.req.header("cf-connecting-ip") ?? "local" });
  if (!success) return c.json({ message: "Mở phòng nhanh quá, chờ một phút nha" }, 429);
  const name = tidy((await body(c)).name);
  const { results } = await c.env.DB.prepare("SELECT word FROM chat_words").all<{ word: string }>();
  const problem = chatProblem(name, "Tên phòng", LIMITS.roomName) ?? (hasBlocked(name, readWords(results.map((r) => r.word))) ? "Tên phòng này chợ không cho nha" : null);
  if (problem) return c.json({ message: problem }, 400);
  const id = randomId(10), token = randomId(32);
  const made = await roomStub(c.env, id).fetch("https://room/", { method: "POST", body: JSON.stringify({ id, name, owner: await sha256(token) }) });
  if (!made.ok) return c.json({ message: "Chưa mở được phòng, thử lại nha" }, 503);
  await c.env.DB.prepare("INSERT INTO chat_rooms (id, name, created_at) VALUES (?, ?, ?)").bind(id, name, Date.now()).run();
  return c.json({ id, token }, 201);
});

routes.get("/chat/ws/:id", async (c) => {
  if (c.req.header("upgrade")?.toLowerCase() !== "websocket") return c.json({ message: "Chỗ này chỉ nhận WebSocket" }, 426);
  if (!sameSite(c.req.header("origin"), c.req.url)) return c.json({ message: "Không được phép" }, 403);
  const { success } = await c.env.WRITE_LIMIT.limit({ key: `chat ${c.req.header("cf-connecting-ip") ?? "local"}` });
  if (!success) return c.json({ message: "Vào ra nhanh quá, chờ một phút nha" }, 429);
  const id = c.req.param("id");
  if (id !== PUBLIC_ROOM && !(await findRoom(c.env.DB, id))) {
    // Trình duyệt không đọc được mã lỗi HTTP của WebSocket, nên nhận rồi đóng kèm lý do
    const { 0: client, 1: server } = new WebSocketPair();
    server.accept();
    server.close(CLOSE.gone);
    return new Response(null, { status: 101, webSocket: client });
  }
  const headers = new Headers(c.req.raw.headers);
  headers.set("x-room", id);
  return roomStub(c.env, id).fetch(new Request(c.req.raw, { headers }));
});
