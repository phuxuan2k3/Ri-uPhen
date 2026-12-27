import { DAY, randomId, sha256 } from "../../../core/api.ts";
import { recordMetric } from "../../../core/metrics.ts";
import { personOf } from "../../../core/people.ts";
import { sendPush } from "../../../core/push.ts";
import { chatProblem, CLOSE, GONE_QUOTE, LIMITS, mediaLabel, mentioned, messageProblem, PUBLIC_ROOM, REACTIONS, nameOf, tidy, type FromServer, type Message, type Quoted, type Who } from "../shared.ts";
import { NAME_MAX } from "../../../core/text.ts";
import { offApps } from "../../../core/maintenance.ts";
import { BOT_PER_DAY, botReply, BOTS, isBot, tagged, turn, type Bot } from "./bots.ts";
import { Counter, network, nextWake, pickColor, pickTag, RATES, REPORTS_TO_HIDE, STRIKES_TO_LOCK, vnDay } from "./rules.ts";
import { fold, hasBlocked, readWords, type BlockedWord } from "./words.ts";

const MINUTE = 60_000;
const QUIET = 3 * MINUTE; // im lặng chừng này là máy bên kia đã tắt hoặc khóa màn hình
const NETWORK_SEATS = 20; // số người của cùng một mạng trong phòng chung, để một người không chiếm hết chỗ
const SAME_WITHIN = 5 * MINUTE; // phòng chung: nói lại y hệt trong khoảng này là lặp
const PUSH_EVERY = 5 * MINUTE; // bị nhắc dồn dập thì cũng chỉ rung máy một lần mỗi chừng này
const MENTIONS = 3; // một tin gọi được nhiều nhất chừng này người

/** Mã người trong một phòng, suy từ mã máy. */
const memberId = async (room: string, key: string) => (await sha256(`chat ${room} ${key}`)).slice(0, 12);

/** Dữ liệu gắn vào từng kết nối, còn nguyên sau khi phòng ngủ rồi dậy. */
interface Seat {
  at: number;
  /** Mã băm địa chỉ mạng. Không bao giờ gửi cho ai. */
  ip: string;
  /** Có sau khi chào xong. */
  who?: Who;
  owner?: boolean;
}
interface Row { id: number; cid: string; by: string; name: string; tag: number; color: number; text: string; ip: string; reacts: string }
interface Stored extends Omit<Row, "reacts"> { reacts: Record<string, number>; reports: number; media?: "photo" | "audio"; reply?: number }
interface Config { at: number; open: boolean; bots: boolean; words: BlockedWord[] }
interface Meta { id: string; name: string; owner: string; salt: string; locked: string; last: string; origin: string; botDay: string; botCount: string }

const SCHEMA = `
CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS messages (id INTEGER PRIMARY KEY, cid TEXT NOT NULL, by TEXT NOT NULL, name TEXT NOT NULL, tag INTEGER NOT NULL, color INTEGER NOT NULL, text TEXT NOT NULL, ip TEXT NOT NULL, reacts TEXT NOT NULL DEFAULT '{}');
CREATE TABLE IF NOT EXISTS files (message INTEGER PRIMARY KEY, kind TEXT NOT NULL, type TEXT NOT NULL, data BLOB NOT NULL);
CREATE TABLE IF NOT EXISTS uploads (ip TEXT NOT NULL, at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS members (id TEXT PRIMARY KEY, name TEXT NOT NULL, fold TEXT NOT NULL, tag INTEGER NOT NULL, color INTEGER NOT NULL, seen INTEGER NOT NULL, spoke INTEGER NOT NULL DEFAULT 0, kicked INTEGER NOT NULL DEFAULT 0) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS members_fold ON members (fold);
CREATE TABLE IF NOT EXISTS reports (message INTEGER NOT NULL, by TEXT NOT NULL, ip TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (message, by)) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS strikes (message INTEGER PRIMARY KEY, ip TEXT NOT NULL, at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS locks (ip TEXT PRIMARY KEY, until INTEGER NOT NULL) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS quotes (message INTEGER PRIMARY KEY, quoted INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS faces (member TEXT PRIMARY KEY, person TEXT NOT NULL, avatar INTEGER NOT NULL) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS push (member TEXT NOT NULL, endpoint TEXT NOT NULL, pushed INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (member, endpoint)) WITHOUT ROWID;`;

/**
 * Một phòng chat. Mọi giới hạn được kiểm tra ở đây, không tin gì từ máy khách.
 * Phòng ngủ khi vắng nên không dùng setTimeout, việc dọn chạy bằng alarm. Bộ nhớ mất khi ngủ, nạp lại từ SQLite lúc dậy.
 */
export class ChatRoom implements DurableObject {
  private readonly sql: SqlStorage;
  private readonly meta: Partial<Meta> = {};
  /** Các tin đang giữ, cũ đứng trước. */
  private messages: Stored[] = [];
  /** Ảnh của từng người trong phòng. */
  private readonly faces = new Map<string, { person: string; avatar: number }>();
  private readonly said = new Counter();
  private readonly acted = new Counter();
  private readonly frames = new WeakMap<WebSocket, Counter>();
  private readonly typed = new Map<string, number>();
  private config: Config | null = null;
  private loading: Promise<Config | null> | null = null;
  private wakeAt: number | null | undefined;

  constructor(private readonly ctx: DurableObjectState, private readonly env: Env) {
    this.sql = ctx.storage.sql;
    for (const statement of SCHEMA.split(";")) if (statement.trim()) this.sql.exec(statement);
    for (const { key, value } of this.rows<{ key: keyof Meta; value: string }>("SELECT key, value FROM meta")) this.meta[key] = value;
    if (!this.meta.salt) this.set("salt", randomId(24));
    const reports = new Map(this.rows<{ message: number; n: number }>("SELECT message, COUNT(*) AS n FROM reports GROUP BY message").map((r) => [r.message, r.n]));
    this.messages = this.rows<Row>("SELECT * FROM messages ORDER BY id").map((m) => ({ ...m, reacts: JSON.parse(m.reacts) as Record<string, number>, reports: reports.get(m.id) ?? 0 }));
    for (const { message, kind } of this.rows<{ message: number; kind: "photo" | "audio" }>("SELECT message, kind FROM files")) {
      const m = this.messages.find((x) => x.id === message);
      if (m) m.media = kind;
    }
    for (const { message, quoted } of this.rows<{ message: number; quoted: number }>("SELECT * FROM quotes")) {
      const m = this.messages.find((x) => x.id === message);
      if (m) m.reply = quoted;
    }
    for (const { member, ...face } of this.rows<{ member: string; person: string; avatar: number }>("SELECT * FROM faces")) this.faces.set(member, face);
    for (const m of this.messages) { this.said.add(m.by, m.id); this.said.add(m.ip, m.id); } // ngủ dậy vẫn nhớ ai vừa nhắn
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair("ping", "pong")); // trả lời mà không đánh thức phòng
  }

  private rows<T>(query: string, ...values: SqlStorageValue[]): T[] {
    return this.sql.exec(query, ...values).toArray() as T[];
  }
  private set(key: keyof Meta, value: string) {
    this.meta[key] = value;
    this.sql.exec("INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value", key, value);
  }
  private get isPublic() { return this.meta.id === PUBLIC_ROOM; }

  /** Chỉ Worker gọi được: /media là gửi hoặc lấy ảnh, ghi âm, POST là lập phòng riêng, PATCH là đếm tin chưa xem, còn lại là một người kết nối vào. */
  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname === "/media") return request.method === "POST" ? this.upload(request) : this.file(request.headers.get("x-key") ?? "", Number(url.searchParams.get("id")));
    if (request.method === "POST") {
      const { id, name, owner } = await request.json<{ id: string; name: string; owner: string }>();
      if (this.meta.id) return new Response(null, { status: 409 });
      this.set("id", id); this.set("name", name); this.set("owner", owner);
      await this.touch();
      return new Response(null, { status: 201 });
    }
    if (request.method === "PATCH") {
      const { key, since, blocked } = await request.json<{ key: string; since: number; blocked: unknown[] }>();
      if (!this.meta.id) return Response.json({ count: 0 });
      const mine = await memberId(this.meta.id, key), from = Math.max(since, Date.now() - DAY);
      return Response.json({ count: this.messages.filter((m) => m.id > from && m.by !== mine && !isBot(m.by) && !blocked.includes(m.by)).length });
    }
    if (request.method === "PUT") { // đăng ký nhận báo khi được nhắc tên
      const { key, endpoint, origin } = await request.json<{ key: string; endpoint: string; origin: string }>();
      if (!this.meta.id) return new Response(null, { status: 404 });
      const member = await memberId(this.meta.id, key);
      if (!this.rows("SELECT 1 FROM members WHERE id = ?", member).length) return new Response(null, { status: 404 });
      this.sql.exec("DELETE FROM push WHERE member = ? AND endpoint NOT IN (SELECT endpoint FROM push WHERE member = ? LIMIT 2)", member, member);
      this.sql.exec("INSERT OR IGNORE INTO push (member, endpoint) VALUES (?, ?)", member, endpoint);
      this.set("origin", origin);
      return new Response(null, { status: 201 });
    }
    if (request.headers.get("x-room") === PUBLIC_ROOM && !this.meta.id) this.set("id", PUBLIC_ROOM);
    if (!this.meta.id) return new Response(null, { status: 404 });
    const ip = `ip:${(await sha256(this.meta.salt + network(request.headers.get("cf-connecting-ip") ?? "local"))).slice(0, 24)}`;
    const { 0: client, 1: server } = new WebSocketPair();
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment({ at: Date.now(), ip } satisfies Seat);
    await this.wakeBy(Date.now() + MINUTE); // nối vào mà không chào thì bị đóng
    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws: WebSocket, raw: string | ArrayBuffer): Promise<void> {
    const now = Date.now();
    const seat = ws.deserializeAttachment() as Seat | null;
    if (!seat || ws.readyState !== WebSocket.READY_STATE_OPEN) return;
    let frames = this.frames.get(ws);
    if (!frames) this.frames.set(ws, (frames = new Counter()));
    if (frames.wait("", RATES.frames, now)) return this.drop(ws, CLOSE.flood);
    frames.add("", now);
    if (typeof raw !== "string" || raw.length > LIMITS.frame) return;
    let data: Record<string, unknown>;
    try { data = JSON.parse(raw) as Record<string, unknown>; } catch { return; }
    if (!data || typeof data !== "object") return;

    if (data.t === "hello") return this.hello(ws, seat, data);
    if (!seat.who) return;
    const by = seat.who.id;
    if (await this.down()) return this.drop(ws, CLOSE.off);
    switch (data.t) {
      case "say": return this.say(ws, data);
      case "typing": {
        if (now - (this.typed.get(by) ?? 0) < LIMITS.typingEvery - 500 || this.lockedUntil(seat.ip) > now) return;
        this.typed.set(by, now);
        return this.tell({ t: "typing", who: seat.who }, by);
      }
      case "react": return this.react(seat, data);
      case "who": return this.who(ws, seat, data.id);
      case "report": return this.report(ws, seat, data.id);
      case "del": return this.remove(seat.owner ? this.messages.filter((m) => m.id === data.id) : []);
      case "kick": return this.kick(seat, data.by);
      case "lock": {
        if (!seat.owner || typeof data.on !== "boolean") return;
        this.set("locked", data.on ? "1" : "");
        return this.tell({ t: "locked", on: data.on });
      }
    }
  }

  async webSocketClose(ws: WebSocket): Promise<void> { await this.left(ws); }
  async webSocketError(ws: WebSocket): Promise<void> { await this.left(ws); }

  private async left(ws: WebSocket) {
    const seat = ws.deserializeAttachment() as Seat | null;
    ws.serializeAttachment(null);
    if (!seat?.who) return;
    this.tell({ t: "online", n: this.people().size });
    await this.touch();
  }

  // --- Vào phòng ---

  private async hello(ws: WebSocket, seat: Seat, data: Record<string, unknown>) {
    if (seat.who || typeof data.key !== "string" || !/^[a-z0-9]{16,64}$/.test(data.key)) return;
    const { id: room = "", owner: ownerHash } = this.meta;
    const id = await memberId(room, data.key);
    const owner = !!ownerHash && typeof data.token === "string" && (await sha256(data.token)) === ownerHash;
    const config = await this.settings();
    if (this.isPublic && config && !config.open) return this.drop(ws, CLOSE.off);
    const name = tidy(data.name);
    if (chatProblem(name, "Biệt danh", NAME_MAX) || !fold(name) || (config && hasBlocked(name, config.words))) return this.drop(ws, CLOSE.name);

    // Không đọc được hồ sơ thì vẫn vào phòng, chỉ là không có ảnh
    const profile = data.me ? await personOf(this.env.DB, data.me).catch(() => null) : null;
    if (seat.who || ws.readyState !== WebSocket.READY_STATE_OPEN) return;

    // Từ đây tới hết không có await, nên hai người vào cùng lúc không giành nhau chỗ hay đuôi số
    const now = Date.now();
    const known = this.rows<Who & { seen: number; kicked: number }>("SELECT * FROM members WHERE id = ?", id)[0];
    if (known?.kicked && !owner) return this.drop(ws, CLOSE.kicked);
    if (this.meta.locked && !known && !owner) return this.drop(ws, CLOSE.locked);
    this.closeQuiet(now, ws);
    const people = this.people();
    if (!people.has(id) && !owner) {
      if (people.size >= (this.isPublic ? LIMITS.publicSeats : LIMITS.privateSeats)) return this.drop(ws, CLOSE.full);
      if (this.isPublic && [...people.values()].filter((s) => s.ip === seat.ip).length >= NETWORK_SEATS) return this.drop(ws, CLOSE.full);
    }

    let who: Who;
    if (known?.name === name) who = { id, name, tag: known.tag, color: known.color };
    else {
      const twins = this.rows<Who>("SELECT tag, color FROM members WHERE fold = ? AND id <> ?", fold(name), id);
      who = { id, name, tag: pickTag(twins.map((m) => m.tag)), color: pickColor(twins.map((m) => m.color)) };
    }
    if (profile) {
      const face = { person: profile.id, avatar: profile.avatar };
      this.faces.set(id, face);
      this.sql.exec("INSERT OR REPLACE INTO faces (member, person, avatar) VALUES (?, ?, ?)", id, face.person, face.avatar);
      who = { ...who, ...face };
    }
    if (known?.name !== name || now - known.seen > DAY / 24) {
      this.sql.exec("INSERT INTO members (id, name, fold, tag, color, seen) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT (id) DO UPDATE SET name = excluded.name, fold = excluded.fold, tag = excluded.tag, color = excluded.color, seen = excluded.seen", id, name, fold(name), who.tag, who.color, now);
      if (known && known.seen < vnDay(now).start) this.count("back", now);
    }
    // Cùng một người mở nhiều tab: giữ hai kết nối mới nhất
    const mine = this.seats().filter((s) => s.seat.who?.id === id).sort((a, b) => a.seat.at - b.seat.at);
    for (const extra of mine.slice(0, -1)) this.drop(extra.ws, CLOSE.stale);

    ws.serializeAttachment({ ...seat, who, owner } satisfies Seat);
    const online = this.people().size;
    this.send(ws, {
      t: "hi", me: who, online,
      room: { name: this.isPublic ? "Phòng chung" : this.meta.name ?? "", public: this.isPublic, locked: !!this.meta.locked, owner },
      messages: this.messages.filter((m) => m.id > now - DAY).slice(-LIMITS.keepMessages).map((m) => this.view(m, id)),
    });
    this.tell({ t: "online", n: online }, id);
    await this.touch();
  }

  // --- Nhắn tin ---

  private async say(ws: WebSocket, data: Record<string, unknown>) {
    const { cid } = data;
    if (typeof cid !== "string" || !/^[a-z0-9]{8,32}$/.test(cid)) return;
    const refuse = (why: string, wait = 0) => this.send(ws, { t: "no", cid, why, wait });
    const config = await this.settings();
    if (!config) return refuse("Chợ đang trục trặc, chờ xíu nha", 5000);
    const seat = ws.deserializeAttachment() as Seat | null; // trong lúc chờ có thể đã bị mời ra
    if (!seat?.who) return;
    const { who, ip } = seat, now = Date.now();

    const sent = this.messages.find((m) => m.cid === cid && m.by === who.id);
    if (sent) return this.send(ws, { t: "msg", m: this.view(sent, who.id) }); // gửi lại vì chưa nhận được hồi âm
    if (this.isPublic && this.lockedUntil(ip) > now) return refuse("Bạn bị khóa mõm tới hết hôm nay vì nhiều tin bị báo cáo");
    const text = tidy(data.text);
    const problem = messageProblem(text) ?? (hasBlocked(text, config.words) ? "Câu này chợ không cho nói nha" : null);
    if (problem) return refuse(problem);
    const wait = Math.max(this.said.wait(who.id, this.isPublic ? RATES.publicSay : RATES.privateSay, now), this.said.wait(ip, RATES.networkSay, now));
    if (wait) return refuse("Từ từ thôi, chờ xíu", wait);
    if (this.isPublic) {
      const again = this.messages.filter((m) => m.id > now - SAME_WITHIN && (m.by === who.id || m.ip === ip) && fold(m.text) === fold(text));
      if (again.some((m) => m.by === who.id) || again.length >= 3) return refuse("Câu này vừa nói rồi, đổi câu khác đi");
    }

    const id = Math.max(now, (this.messages.at(-1)?.id ?? 0) + 1);
    const m: Stored = { id, cid, by: who.id, name: who.name, tag: who.tag, color: who.color, text, ip, reacts: {}, reports: 0 };
    const quoted = this.find(data.reply);
    if (quoted) {
      m.reply = quoted.id;
      this.sql.exec("INSERT INTO quotes (message, quoted) VALUES (?, ?)", id, quoted.id);
    }
    this.sql.exec("INSERT INTO messages (id, cid, by, name, tag, color, text, ip) VALUES (?, ?, ?, ?, ?, ?, ?, ?)", id, cid, m.by, m.name, m.tag, m.color, text, ip);
    this.messages.push(m);
    this.said.add(who.id, now);
    this.said.add(ip, now);
    this.typed.delete(who.id);
    this.tell({ t: "msg", m: this.view(m, "") });
    // Dọn từng đợt 20 tin cho đỡ tốn lượt ghi, người đọc vẫn chỉ nhận 100 tin gần nhất
    if (this.messages.length >= LIMITS.keepMessages + 20) {
      this.messages = this.messages.slice(-LIMITS.keepMessages);
      this.sql.exec("DELETE FROM messages WHERE id < ?", this.messages[0]!.id);
      this.sql.exec("DELETE FROM files WHERE message < ?", this.messages[0]!.id);
      this.sql.exec("DELETE FROM quotes WHERE message < ?", this.messages[0]!.id);
    }
    if (!this.isPublic && this.sql.exec("UPDATE members SET spoke = 1 WHERE id = ? AND spoke = 0", who.id).rowsWritten) {
      if (this.rows<{ n: number }>("SELECT COUNT(*) AS n FROM members WHERE spoke = 1")[0]!.n === 3) this.count("rooms3", now);
    }
    this.measure(now);
    // Trả lời tin của ai cũng như nhắc tên người đó
    const asked = quoted ? `@${nameOf(quoted)} ${text}` : text;
    if (this.isPublic) {
      // Không tag ai mà trong phòng chỉ có mình người này thì một con đáp, tiếp con vừa nói chuyện
      let bots = tagged(asked);
      if (!bots.length && this.people().size === 1) bots = [BOTS.find((b) => b.id === this.messages.findLast((x) => isBot(x.by))?.by) ?? BOTS[0]];
      for (const bot of bots) this.ctx.waitUntil(this.botSpeak(bot, { name: m.name, text }));
    }
    if (asked.includes("@")) {
      const called = mentioned(asked, this.rows<Who>("SELECT id, name, tag FROM members WHERE kicked = 0")).filter((x) => x !== who.id).slice(0, MENTIONS);
      if (called.length) this.ctx.waitUntil(this.call(called, m).catch((err) => console.error("chat: không báo được", err)));
    }
    await this.wakeBy(now + DAY);
  }

  // --- Ảnh và ghi âm ---

  /** Người đang ở trong phòng gửi một file. Tên, màu và địa chỉ mạng lấy từ kết nối của họ. */
  private async upload(request: Request): Promise<Response> {
    const { key, cid, kind, type, data } = await request.json<{ key: string; cid: string; kind: "photo" | "audio"; type: string; data: string }>();
    const no = (message: string, status: number) => new Response(JSON.stringify({ message }), { status, headers: { "Content-Type": "application/json" } });
    const config = await this.settings();
    if (!config || !this.meta.id) return no("Chợ đang trục trặc, chờ xíu nha", 503);
    if (this.isPublic && !config.open) return no("Phòng chung đang nghỉ", 409);
    const member = await memberId(this.meta.id, key);
    const seat = this.people().get(member);
    if (!seat?.who) return no("Vô lại phòng rồi gửi nha", 409);
    const { who, ip } = seat, now = Date.now();
    if (this.messages.some((m) => m.cid === cid && m.by === who.id)) return new Response(null, { status: 201 });
    if (this.isPublic && this.lockedUntil(ip) > now) return no("Bạn bị khóa mõm tới hết hôm nay vì nhiều tin bị báo cáo", 403);
    if (this.said.wait(who.id, this.isPublic ? RATES.publicSay : RATES.privateSay, now) || this.said.wait(ip, RATES.networkSay, now)) return no("Từ từ thôi, chờ xíu", 429);
    this.sql.exec("DELETE FROM uploads WHERE at <= ?", now - DAY);
    if (this.rows<{ n: number }>("SELECT COUNT(*) AS n FROM uploads WHERE ip = ?", ip)[0]!.n >= LIMITS.mediaPerDay) return no(`Một ngày gửi được ${LIMITS.mediaPerDay} ảnh và ghi âm thôi, mai tiếp nha`, 429);

    const id = Math.max(now, (this.messages.at(-1)?.id ?? 0) + 1);
    const m: Stored = { id, cid, by: who.id, name: who.name, tag: who.tag, color: who.color, text: "", ip, reacts: {}, reports: 0, media: kind };
    this.sql.exec("INSERT INTO messages (id, cid, by, name, tag, color, text, ip) VALUES (?, ?, ?, ?, ?, ?, '', ?)", id, cid, m.by, m.name, m.tag, m.color, ip);
    this.sql.exec("INSERT INTO files (message, kind, type, data) VALUES (?, ?, ?, ?)", id, kind, type, Uint8Array.from(atob(data), (c) => c.charCodeAt(0)).buffer);
    this.sql.exec("INSERT INTO uploads (ip, at) VALUES (?, ?)", ip, now);
    this.messages.push(m);
    this.said.add(who.id, now);
    this.said.add(ip, now);
    // Đầy kho thì bỏ tin có file cũ nhất
    const old = this.messages.filter((x) => x.media).slice(0, -LIMITS.mediaKept);
    this.tell({ t: "msg", m: this.view(m, "") });
    this.remove(old);
    this.measure(now);
    await this.wakeBy(now + DAY);
    return new Response(null, { status: 201 });
  }

  /** Chỉ người đã vào phòng này và chưa bị mời ra mới lấy được file. */
  private async file(key: string, id: number): Promise<Response> {
    const member = this.meta.id ? await memberId(this.meta.id, key) : "";
    const inside = this.rows("SELECT 1 FROM members WHERE id = ? AND kicked = 0", member).length;
    const row = inside ? this.rows<{ type: string; data: ArrayBuffer }>("SELECT type, data FROM files WHERE message = ?", id)[0] : undefined;
    if (!row) return new Response(JSON.stringify({ message: "Không còn file này" }), { status: 404, headers: { "Content-Type": "application/json" } });
    return new Response(new Uint8Array(row.data), { headers: { "Content-Type": row.type, "X-Content-Type-Options": "nosniff", "Content-Security-Policy": "default-src 'none'" } });
  }

  /** Báo cho người được nhắc: ghi vào D1 cho cái chuông, rồi rung máy nào đã bật. */
  private async call(called: string[], m: Stored) {
    const room = this.meta.id!;
    await this.env.DB.batch(called.map((member) => this.env.DB.prepare("INSERT OR IGNORE INTO chat_mentions (room, message, member, by, name, at) VALUES (?, ?, ?, ?, ?, ?)")
      .bind(room, m.id, member, m.by, nameOf({ name: m.name, tag: m.tag }), m.id)));
    const marks = called.map(() => "?").join(",");
    const subs = this.rows<{ endpoint: string }>(`SELECT endpoint FROM push WHERE member IN (${marks}) AND pushed <= ?`, ...called, m.id - PUSH_EVERY);
    if (!subs.length) return;
    this.sql.exec(`UPDATE push SET pushed = ? WHERE member IN (${marks}) AND pushed <= ?`, m.id, ...called, m.id - PUSH_EVERY);
    for (const endpoint of await sendPush(this.env, subs.map((s) => s.endpoint), room, this.meta.origin!))
      this.sql.exec("DELETE FROM push WHERE endpoint = ?", endpoint);
  }

  // --- Bot của phòng chung ---

  private botQueue: Promise<void> = Promise.resolve();
  private botWaiting = new Set<string>();
  /** Xếp hàng cho bot nói, để hai câu không chồng nhau. heard là tin người thật đang chờ nó đáp, để trống là tự nói. */
  private botSpeak(bot: Bot, heard?: { name: string; text: string }): Promise<void> {
    if (this.botWaiting.has(bot.id)) return this.botQueue; // đang có một lời gọi chờ nó rồi
    this.botWaiting.add(bot.id);
    return (this.botQueue = this.botQueue.then(async () => {
      this.botWaiting.delete(bot.id);
      const config = await this.settings();
      if (!config?.bots || !config.open || !this.env.AI || (await this.down())) return;
      const day = vnDay(Date.now()).label, used = this.meta.botDay === day ? Number(this.meta.botCount) : 0;
      if (used >= BOT_PER_DAY) return;
      this.set("botDay", day); this.set("botCount", String(used + 1));
      const recent = this.messages.slice(-8).map((m) => ({ name: m.name, text: m.media ? mediaLabel(m.media) : m.text }));
      let text = await botReply(this.env.AI, bot, recent, heard);
      if (heard && (!text || hasBlocked(text, config.words))) text = "Đơ não xíu, hỏi lại phát coi"; // được tag thì phải rep
      if (!text || hasBlocked(text, config.words)) return;
      const id = Math.max(Date.now(), (this.messages.at(-1)?.id ?? 0) + 1);
      const m: Stored = { id, cid: randomId(12), by: bot.id, name: bot.name, tag: 0, color: bot.color, text, ip: "bot", reacts: {}, reports: 0 };
      this.sql.exec("INSERT INTO messages (id, cid, by, name, tag, color, text, ip) VALUES (?, ?, ?, ?, ?, ?, ?, ?)", id, m.cid, m.by, m.name, m.tag, m.color, text, m.ip);
      this.messages.push(m);
      this.tell({ t: "msg", m: this.view(m, "") });
    }).catch((err) => console.warn("chat bot:", err)));
  }

  private counted = { at: 0, messages: 0 };
  /** Số tin và số người cho Grafana, mỗi phòng nhiều nhất một phút một lần. */
  private measure(now: number) {
    this.counted.messages++;
    if (now - this.counted.at < 60_000) return;
    recordMetric(this.env, { app: "chat", name: "chat_messages", value: this.counted.messages });
    recordMetric(this.env, { app: "chat", name: "chat_online", value: this.people().size });
    this.counted = { at: now, messages: 0 };
  }

  private find(id: unknown) { return this.messages.find((m) => m.id === id); }

  /** Đủ lượt thì ghi lại và cho làm. */
  private mayAct(seat: Seat): boolean {
    const now = Date.now(), by = seat.who!.id;
    if (this.acted.wait(by, RATES.act, now) || this.acted.wait(seat.ip, RATES.networkAct, now)) return false;
    this.acted.add(by, now);
    this.acted.add(seat.ip, now);
    return true;
  }

  /** Ai đã thả cảm xúc ở một tin, chỉ trả cho người hỏi. */
  private who(ws: WebSocket, seat: Seat, id: unknown) {
    const m = this.find(id);
    if (!m || !this.mayAct(seat)) return;
    const list = Object.entries(m.reacts).map(([by, r]) => {
      const [member] = this.rows<{ name: string; tag: number }>("SELECT name, tag FROM members WHERE id = ?", by);
      return { name: member ? nameOf(member) : "Người đã rời phòng", r };
    });
    this.send(ws, { t: "who", id: m.id, list });
  }

  private react(seat: Seat, data: Record<string, unknown>) {
    const m = this.find(data.id), r = data.r, by = seat.who!.id;
    if (!m || typeof r !== "number" || !Number.isInteger(r) || r < -1 || r >= REACTIONS.length || (m.reacts[by] ?? -1) === r || !this.mayAct(seat)) return;
    if (r < 0) delete m.reacts[by];
    else m.reacts[by] = r;
    this.sql.exec("UPDATE messages SET reacts = ? WHERE id = ?", JSON.stringify(m.reacts), m.id);
    this.tell({ t: "react", id: m.id, by, r, reacts: this.view(m, "").reacts });
  }

  // --- Giữ trật tự ---

  private async report(ws: WebSocket, seat: Seat, id: unknown) {
    const m = this.find(id), by = seat.who!.id, now = Date.now();
    if (!m || m.by === by) return;
    if (!this.mayAct(seat)) return this.send(ws, { t: "note", text: "Từ từ thôi, chờ xíu rồi báo cáo tiếp nha" });
    this.sql.exec("INSERT OR IGNORE INTO reports (message, by, ip, at) VALUES (?, ?, ?, ?)", m.id, by, seat.ip, now);
    // Phòng chung đếm theo mạng, để một người mở ba tab không ẩn được tin người khác
    m.reports = this.rows<{ n: number }>(`SELECT COUNT(DISTINCT ${this.isPublic ? "ip" : "by"}) AS n FROM reports WHERE message = ?`, m.id)[0]!.n;
    const hide = m.reports >= REPORTS_TO_HIDE;
    this.send(ws, { t: "note", text: "Đã báo cáo. Đủ 3 người báo là tin tự ẩn." });
    if (hide) this.hide([m], now);
    this.ctx.waitUntil(this.env.DB.prepare(
      `INSERT INTO chat_reports (id, room, name, text, sent_at, reported_at, reports, hidden) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)
       ON CONFLICT (id) DO UPDATE SET reports = MAX(reports, excluded.reports), hidden = MAX(hidden, excluded.hidden)`,
    ).bind(this.reportId(m), this.meta.id!, m.name, m.media ? mediaLabel(m.media) : m.text, m.id, now, m.reports, hide ? 1 : 0).run().catch((err) => console.error("chat: không lưu được báo cáo", err)));
    await this.wakeBy(now + MINUTE); // canh lệnh gỡ của chủ dự án
  }
  private reportId = (m: Stored) => `${this.meta.id}-${m.id}`;

  /** Ẩn vì bị báo cáo hoặc chủ dự án gỡ: tính một lần phạm lỗi, phòng chung đủ ba lần trong ngày thì khóa gửi tới hết ngày. */
  private hide(list: Stored[], now: number) {
    this.remove(list);
    if (!this.isPublic) return;
    const day = vnDay(now);
    for (const m of list) {
      this.sql.exec("INSERT OR IGNORE INTO strikes (message, ip, at) VALUES (?, ?, ?)", m.id, m.ip, now);
      const { n } = this.rows<{ n: number }>("SELECT COUNT(*) AS n FROM strikes WHERE ip = ? AND at >= ?", m.ip, day.start)[0]!;
      if (n >= STRIKES_TO_LOCK) this.sql.exec("INSERT OR REPLACE INTO locks (ip, until) VALUES (?, ?)", m.ip, day.end);
    }
  }
  private lockedUntil(ip: string): number {
    return this.isPublic ? this.rows<{ until: number }>("SELECT until FROM locks WHERE ip = ?", ip)[0]?.until ?? 0 : 0;
  }

  private remove(list: Stored[]) {
    if (!list.length) return;
    const ids = list.map((m) => m.id);
    this.messages = this.messages.filter((m) => !ids.includes(m.id));
    for (const id of ids) {
      this.sql.exec("DELETE FROM messages WHERE id = ?", id);
      this.sql.exec("DELETE FROM files WHERE message = ?", id);
      this.sql.exec("DELETE FROM quotes WHERE message = ?", id);
      this.sql.exec("DELETE FROM reports WHERE message = ?", id);
    }
    this.tell({ t: "gone", ids });
    this.ctx.waitUntil(this.env.DB.prepare("DELETE FROM chat_mentions WHERE room = ?1 AND message IN (SELECT value FROM json_each(?2))")
      .bind(this.meta.id ?? "", JSON.stringify(ids)).run().catch((err) => console.error("chat: không xóa được lời nhắc", err)));
  }

  private kick(seat: Seat, by: unknown) {
    if (!seat.owner || typeof by !== "string" || by === seat.who!.id) return;
    this.sql.exec("UPDATE members SET kicked = 1 WHERE id = ?", by);
    for (const { ws, seat: s } of this.seats()) if (s.who?.id === by && !s.owner) this.drop(ws, CLOSE.kicked);
    this.tell({ t: "online", n: this.people().size });
  }

  // --- Cấu hình của chủ dự án, nằm trong D1 ---

  /** Đọc lại nhiều nhất mỗi phút một lần. Đọc lỗi thì dùng bản cũ, chưa có bản nào thì trả null. */
  private settings(force = false): Promise<Config | null> {
    if (!force && this.config && Date.now() - this.config.at < MINUTE - 5000) return Promise.resolve(this.config);
    return (this.loading ??= this.loadSettings().catch((err) => { console.error("chat: không đọc được cấu hình", err); return this.config; }).finally(() => { this.loading = null; }));
  }
  private async loadSettings(): Promise<Config> {
    const [config, words, removed, bots] = await this.env.DB.batch<{ value: string }>([
      this.env.DB.prepare("SELECT value FROM chat_config WHERE key = 'public_room'"),
      this.env.DB.prepare("SELECT word AS value FROM chat_words"),
      this.env.DB.prepare("SELECT id AS value FROM chat_reports WHERE room = ? AND removed = 1").bind(this.meta.id ?? ""),
      this.env.DB.prepare("SELECT value FROM chat_config WHERE key = 'bots'"),
    ]);
    const open = config!.results[0]?.value !== "off";
    this.config = { at: Date.now(), open, bots: bots?.results[0]?.value !== "off", words: readWords(words!.results.map((r) => r.value)) };
    const ids = new Set(removed!.results.map((r) => r.value));
    this.hide(this.messages.filter((m) => ids.has(this.reportId(m))), Date.now());
    if ((await this.down()) || (this.isPublic && !open)) for (const { ws } of this.seats()) this.drop(ws, CLOSE.off);
    return this.config;
  }
  /** Đang bảo trì thì đóng cả phòng riêng. */
  private async down() { return (await offApps(this.env.DB)).includes("chat"); }
  private count(key: string, now: number) {
    this.ctx.waitUntil(this.env.DB.prepare("INSERT INTO chat_stats (day, key, n) VALUES (?, ?, 1) ON CONFLICT (day, key) DO UPDATE SET n = n + 1")
      .bind(vnDay(now).label, key).run().catch((err) => console.error("chat: không đếm được", err)));
  }

  // --- Dọn dẹp ---

  /** Ghi nhớ phòng vừa có người, để biết khi nào đủ 24 giờ vắng. */
  private async touch() {
    if (!this.isPublic) this.set("last", String(Date.now()));
    await this.wakeBy(Date.now() + (this.watching() ? MINUTE : DAY));
  }
  /** Phòng chung có người thì canh công tắc mỗi phút; phòng có tin bị báo cáo thì canh lệnh gỡ. */
  private watching(): boolean {
    const seats = this.seats();
    return seats.some((s) => !s.seat.who) || (seats.length > 0 && (this.isPublic || this.messages.some((m) => m.reports > 0)));
  }
  private async wakeBy(at: number) {
    if (this.wakeAt === undefined) this.wakeAt = await this.ctx.storage.getAlarm();
    if (this.wakeAt && this.wakeAt <= at) return;
    this.wakeAt = at;
    await this.ctx.storage.setAlarm(at);
  }

  async alarm(): Promise<void> {
    this.wakeAt = null;
    const now = Date.now();
    this.closeQuiet(now);
    if (this.seats().length) await this.settings(true);
    const speaker = this.isPublic && this.people().size ? turn(this.messages, Date.now()) : null; // có người trong phòng thì bot mới đấu
    if (speaker) await this.botSpeak(speaker);
    this.remove(this.messages.filter((m) => m.id <= now - DAY));
    this.sql.exec("DELETE FROM reports WHERE at <= ?", now - DAY);
    this.sql.exec("DELETE FROM strikes WHERE at < ?", vnDay(now).start); // chỉ đếm trong ngày
    this.sql.exec("DELETE FROM locks WHERE until <= ?", now);
    const people = this.people();
    if (people.size && !this.isPublic) this.set("last", String(now));
    // Tên và đuôi số giữ thêm một ngày, để hôm sau quay lại vẫn là "thần cồn #27"
    for (const { id } of this.rows<{ id: string }>("SELECT id FROM members WHERE seen <= ?", now - 2 * DAY)) if (!people.has(id)) this.sql.exec("DELETE FROM members WHERE id = ?", id);

    if (!this.isPublic && !this.seats().length && Number(this.meta.last ?? 0) <= now - DAY) {
      if (this.meta.id) await this.env.DB.prepare("DELETE FROM chat_rooms WHERE id = ?").bind(this.meta.id).run(); // lỗi thì alarm tự chạy lại
      await this.ctx.storage.deleteAlarm();
      await this.ctx.storage.deleteAll();
      return;
    }
    this.sql.exec("DELETE FROM push WHERE member NOT IN (SELECT id FROM members)");
    this.sql.exec("DELETE FROM faces WHERE member NOT IN (SELECT id FROM members) AND member NOT IN (SELECT by FROM messages)");
    const { oldest } = this.rows<{ oldest: number | null }>(`SELECT MIN(at) AS oldest FROM (
      SELECT MIN(id) AS at FROM messages UNION ALL SELECT MIN(at) FROM reports UNION ALL SELECT MIN(at) FROM strikes
      UNION ALL SELECT MIN(until) - ${DAY} FROM locks UNION ALL SELECT MIN(seen) + ${DAY} FROM members)`)[0]!;
    const last = this.isPublic ? null : Number(this.meta.last);
    const next = nextWake(now, this.watching(), oldest === null || (last !== null && last < oldest) ? last : oldest);
    if (next) await this.wakeBy(next);
  }

  /** Đóng kết nối không chào, đã im quá lâu, hoặc mở quá một ngày (để mã băm địa chỉ mạng không sống lâu hơn). */
  private closeQuiet(now: number, except?: WebSocket) {
    let left = 0;
    for (const { ws, seat } of this.seats()) {
      const heard = Math.max(seat.at, this.ctx.getWebSocketAutoResponseTimestamp(ws)?.getTime() ?? 0);
      if (ws === except || (seat.at > now - DAY && heard > now - (seat.who ? QUIET : MINUTE - 5000))) continue;
      this.drop(ws, CLOSE.stale);
      left++;
    }
    if (left) this.tell({ t: "online", n: this.people().size });
  }

  // --- Kết nối ---

  private seats(): { ws: WebSocket; seat: Seat }[] {
    return this.ctx.getWebSockets().flatMap((ws) => {
      const seat = ws.readyState === WebSocket.READY_STATE_OPEN ? (ws.deserializeAttachment() as Seat | null) : null;
      return seat ? [{ ws, seat }] : [];
    });
  }
  /** Mỗi người một lần, dù mở nhiều tab. */
  private people(): Map<string, Seat> {
    return new Map(this.seats().flatMap(({ seat }) => (seat.who ? [[seat.who.id, seat]] : [])));
  }
  private send(ws: WebSocket, event: FromServer) {
    try { ws.send(JSON.stringify(event)); } catch { /* vừa đứt kết nối */ }
  }
  private tell(event: FromServer, except?: string) {
    const text = JSON.stringify(event);
    for (const { ws, seat } of this.seats()) if (seat.who && seat.who.id !== except) try { ws.send(text); } catch { /* vừa đứt kết nối */ }
  }
  private drop(ws: WebSocket, code: number) {
    ws.serializeAttachment(null);
    try { ws.close(code); } catch { /* đã đóng */ }
  }
  private quote(id: number): Quoted {
    const q = this.find(id);
    return q ? { id, who: q.by, name: nameOf(q), text: q.media ? mediaLabel(q.media) : q.text.slice(0, 100) } : { id, who: "", name: "Tin cũ", text: GONE_QUOTE };
  }
  private view(m: Stored, viewer: string): Message {
    const reacts = REACTIONS.map(() => 0);
    for (const r of Object.values(m.reacts)) reacts[r]!++;
    return { id: m.id, cid: m.cid, who: { id: m.by, name: m.name, tag: m.tag, color: m.color, ...this.faces.get(m.by) }, text: m.text, ...(m.media && { media: m.media }), ...(m.reply && { reply: this.quote(m.reply) }), reacts, mine: m.reacts[viewer] ?? -1 };
  }
}
