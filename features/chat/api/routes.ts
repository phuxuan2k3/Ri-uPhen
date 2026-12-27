import { Hono } from "hono";
import { body, randomId, sha256, type App } from "../../../core/api.ts";
import { fromBase64, mediaType } from "../../../core/media.ts";
import { isPushEndpoint } from "../../../core/push.ts";
import { chatProblem, CLOSE, LIMITS, PUBLIC_ROOM, ROOM_ID, tidy, type MentionNews } from "../shared.ts";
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

const DEVICE_KEY = /^[a-z0-9]{16,64}$/;

/** Gửi một ảnh hoặc ghi âm vào phòng mình đang ở. */
routes.post("/chat/media", async (c) => {
  const key = c.req.header("x-owner-token") ?? "";
  const input = await body(c);
  const id = String(input.room), cid = String(input.cid);
  if (!DEVICE_KEY.test(key) || !/^[a-z0-9]{8,32}$/.test(cid) || (id !== PUBLIC_ROOM && !(await findRoom(c.env.DB, id)))) return c.json({ message: "Phòng này không còn nữa" }, 404);
  const kind = input.photo !== undefined ? "photo" : "audio";
  const data = fromBase64(input[kind]);
  const type = data && mediaType(kind, data, LIMITS);
  if (!type) return c.json({ message: kind === "photo" ? "Ảnh này không đọc được, thử ảnh khác nha" : "Đoạn ghi âm này không dùng được, ghi lại ngắn hơn nha" }, 400);
  return roomStub(c.env, id).fetch("https://room/media", { method: "POST", body: JSON.stringify({ key, cid, kind, type, data: input[kind] }) });
});

routes.get("/chat/media/:room/:id", async (c) => {
  const room = c.req.param("room");
  if (room !== PUBLIC_ROOM && !(await findRoom(c.env.DB, room))) return c.json({ message: "Phòng này không còn nữa" }, 404);
  return roomStub(c.env, room).fetch(`https://room/media?id=${Number(c.req.param("id")) || 0}`, { headers: { "x-key": c.req.header("x-owner-token") ?? "" } });
});

routes.post("/chat/rooms/:id/push", async (c) => {
  const id = c.req.param("id"), key = c.req.header("x-owner-token") ?? "";
  if (!DEVICE_KEY.test(key) || (id !== PUBLIC_ROOM && !(await findRoom(c.env.DB, id)))) return c.json({ message: "Phòng này không còn nữa" }, 404);
  const { endpoint } = await body(c);
  if (!isPushEndpoint(endpoint)) return c.json({ message: "Trình duyệt này chưa nhận được thông báo" }, 400);
  const res = await roomStub(c.env, id).fetch("https://room/", { method: "PUT", body: JSON.stringify({ key, endpoint, origin: new URL(c.req.url).origin }) });
  return res.ok ? c.json({ ok: true }, 201) : c.json({ message: "Phòng này không còn nữa" }, 404);
});

/** Số tin người khác gửi mà máy này chưa xem, cộng các phòng đã ghé. */
routes.post("/chat/unread", async (c) => {
  const key = c.req.header("x-owner-token") ?? "";
  const { rooms } = await body(c);
  const asked = DEVICE_KEY.test(key) && Array.isArray(rooms) ? (rooms.slice(0, 5) as { id?: unknown; since?: unknown; blocked?: unknown }[]) : [];
  const counts = await Promise.all(asked.map(async (room) => {
    const id = String(room?.id);
    if (id !== PUBLIC_ROOM && !(await findRoom(c.env.DB, id))) return 0;
    const res = await roomStub(c.env, id).fetch("https://room/", { method: "PATCH", body: JSON.stringify({ key, since: Number(room.since) || 0, blocked: Array.isArray(room.blocked) ? room.blocked.slice(0, 100) : [] }) });
    return res.ok ? (await res.json<{ count: number }>()).count : 0;
  }));
  return c.json({ count: counts.reduce((sum, n) => sum + n, 0) });
});

/** Ai nhắc tên máy này ở các phòng đã ghé. */
routes.post("/chat/inbox", async (c) => {
  const key = c.req.header("x-owner-token") ?? "";
  const { rooms } = await body(c);
  const ids = DEVICE_KEY.test(key) && Array.isArray(rooms) ? rooms.slice(0, 5).map(String) : [];
  const mine = await Promise.all(ids.map(async (id) => ({ id, member: (await sha256(`chat ${id} ${key}`)).slice(0, 12) })));
  const { results } = await c.env.DB.prepare(
    `SELECT m.room, r.name AS roomName, m.by, m.name, m.at FROM json_each(?1) j
     JOIN chat_mentions m ON m.room = j.value ->> 'id' AND m.member = j.value ->> 'member'
     LEFT JOIN chat_rooms r ON r.id = m.room ORDER BY m.at DESC LIMIT 20`,
  ).bind(JSON.stringify(mine)).all<MentionNews>();
  return c.json({ items: results, now: Date.now() });
});
