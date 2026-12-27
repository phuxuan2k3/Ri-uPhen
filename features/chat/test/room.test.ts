import { DatabaseSync } from "node:sqlite";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { ChatRoom } from "../api/room.ts";
import { sha256 } from "../../../core/api.ts";
import { CLOSE, LIMITS, PUBLIC_ROOM, type FromServer } from "../shared.ts";

// Chạy class ChatRoom thật trên SQLite thật, chỉ giả phần kết nối và đồng hồ. Durable Object thật được thử trong e2e.mjs.

class Socket {
  readyState = 1;
  code = 0;
  box: FromServer[] = [];
  private seat: unknown = null;
  serializeAttachment(v: unknown) { this.seat = structuredClone(v); }
  deserializeAttachment() { return structuredClone(this.seat); }
  send(text: string) { this.box.push(JSON.parse(text) as FromServer); }
  close(code: number) { this.readyState = 3; this.code = code; }
}
let sockets: Socket[], db: DatabaseSync, alarm: number | null, d1: { sql: string; args: unknown[] }[], open: boolean, words: string[], removed: string[], destroyed: boolean, room: ChatRoom;

const env = {
  DB: {
    prepare: (sql: string) => {
      const made = { sql, args: [] as unknown[], bind: (...args: unknown[]) => ((made.args = args), made), run: async () => void d1.push(made), all: async () => ({ results: [] as unknown[] }) };
      return made;
    },
    batch: async () => [[{ value: open ? "on" : "off" }], words.map((value) => ({ value })), removed.map((value) => ({ value }))].map((results) => ({ results })),
  },
} as unknown as Env;
const ctx = {
  storage: {
    sql: {
      exec(sql: string, ...values: (string | number | ArrayBuffer)[]) {
        const s = db.prepare(sql), args = values.map((v) => (v instanceof ArrayBuffer ? new Uint8Array(v) : v));
        if (/^\s*SELECT/i.test(sql)) { const rows = s.all(...args); return { toArray: () => rows, rowsWritten: 0 }; }
        const { changes } = s.run(...args);
        return { toArray: () => [], rowsWritten: Number(changes) };
      },
    },
    getAlarm: async () => alarm,
    setAlarm: async (at: number) => void (alarm = at),
    deleteAlarm: async () => void (alarm = null),
    deleteAll: async () => void (destroyed = true),
  },
  acceptWebSocket: (ws: Socket) => void sockets.push(ws),
  getWebSockets: () => sockets.filter((s) => s.readyState === 1),
  getWebSocketAutoResponseTimestamp: () => new Date(),
  setWebSocketAutoResponse() {},
  waitUntil() {},
} as unknown as DurableObjectState;

const RealResponse = Response;
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"], now: Date.UTC(2026, 11, 27, 3) }); // 10 giờ sáng ở Việt Nam
  vi.stubGlobal("WebSocketRequestResponsePair", class {});
  vi.stubGlobal("WebSocketPair", class { 0 = new Socket(); 1 = new Socket(); });
  vi.stubGlobal("WebSocket", { READY_STATE_OPEN: 1 });
  vi.stubGlobal("Response", class { constructor(body: null, init: ResponseInit) { return init.status === 101 ? ({ status: 101 } as Response) : new RealResponse(body, init); } });
  [sockets, db, alarm, d1, open, words, removed, destroyed] = [[], new DatabaseSync(":memory:"), null, [], true, ["gái gọi"], [], false];
  room = new ChatRoom(ctx, env);
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

const later = (ms: number) => vi.setSystemTime(Date.now() + ms);
/** Phòng ngủ rồi dậy: bộ nhớ mất, SQLite và kết nối còn. */
const nap = () => { room = new ChatRoom(ctx, env); };
const act = (ws: Socket, data: unknown) => room.webSocketMessage(ws as unknown as WebSocket, typeof data === "string" ? data : JSON.stringify(data));
async function join(key: string, name = key, { ip = key, token }: { ip?: string; token?: string } = {}) {
  await room.fetch(new Request("https://x/", { headers: { "cf-connecting-ip": ip, "x-room": PUBLIC_ROOM } }));
  const ws = sockets.at(-1)!;
  await act(ws, { t: "hello", key: key.padEnd(16, "z"), name, token });
  return ws;
}
const init = async () => room.fetch(new Request("https://x/", { method: "POST", body: JSON.stringify({ id: "abcdefghjk", name: "xóm", owner: await sha256("chu") }) }));
let n = 0;
async function say(ws: Socket, text = `câu ${++n}`, cid = `cid0000${++n}`) {
  await act(ws, { t: "say", cid, text });
  return ws.box.at(-1)!;
}
const last = <T extends FromServer["t"]>(ws: Socket, t: T) => ws.box.filter((e) => e.t === t).at(-1) as Extract<FromServer, { t: T }>;

it("tin tới mọi người, không lộ mã băm địa chỉ mạng", async () => {
  const a = await join("an"), b = await join("binh");
  await say(a, "hello <b>");
  expect(last(b, "msg").m).toMatchObject({ text: "hello <b>", who: { name: "an", tag: 0 } });
  expect(last(b, "hi")).toMatchObject({ online: 2, room: { public: true, owner: false } });
  await act(a, { t: "typing" });
  expect(last(b, "typing").who.name).toBe("an");
  expect(last(a, "typing")).toBeUndefined();
  for (const ws of sockets) expect(JSON.stringify(ws.box)).not.toMatch(/"ip|ip:|anzzz|binhzz/);
});

it("trùng tên thì có đuôi số và màu khác, vào lại vẫn số cũ", async () => {
  const a = await join("an", "thần cồn"), b = await join("binh", "THẦN CỒN");
  const [me, twin] = [last(a, "hi").me, last(b, "hi").me];
  expect(me.tag).toBe(0);
  expect(twin.tag).toBeGreaterThanOrEqual(10);
  expect(twin.color).not.toBe(me.color);
  nap();
  expect(last(await join("binh", "THẦN CỒN"), "hi").me).toEqual(twin);
});

it("gửi lại cùng mã không thành hai tin, kể cả sau khi phòng ngủ", async () => {
  const a = await join("an"), b = await join("binh");
  await say(a, "một", "cid0000x");
  nap();
  await say(a, "một", "cid0000x");
  expect(last(a, "msg").m.cid).toBe("cid0000x");
  expect(b.box.filter((e) => e.t === "msg")).toHaveLength(1);
  expect(last(await join("chi"), "hi").messages).toHaveLength(1);
});

it("phòng chung: 3 giây một tin, không lặp câu; giới hạn còn nguyên sau khi ngủ", async () => {
  const a = await join("an");
  await say(a, "mua đi");
  nap();
  expect(await say(a, "câu khác")).toMatchObject({ t: "no", wait: 3000 });
  later(3000);
  expect(await say(a, "MUA ĐIIII")).toMatchObject({ t: "no", wait: 0 });
  expect(await say(a, "câu khác")).toMatchObject({ t: "msg" });
});

it("một mạng đổi mã liên tục vẫn bị chặn gửi dồn", async () => {
  let refused = 0;
  for (let i = 0; i < 80; i++) { const ws = await join(`ma${i}`, "x", { ip: "9.9.9.9" }); if ((await say(ws)).t === "no") refused++; await act(ws, {}); ws.close(1000); }
  expect(refused).toBe(20);
});

it("từ chối nội dung cấm và gói tin hỏng", async () => {
  const a = await join("an");
  for (const bad of ["vô abc.com", "gọi 0912345678", "g4i g0i", "x".repeat(301), "", { a: 1 }]) expect(await say(a, bad as string)).toMatchObject({ t: "no", wait: 0 });
  const before = a.box.length;
  for (const junk of ["{", "null", "[]", '"x"', JSON.stringify({ t: "say", cid: "'; DROP", text: "x" }), JSON.stringify({ t: "react", id: 1, r: 99 }), "x".repeat(3000)]) await act(a, junk);
  expect(a.box.length).toBe(before);
  expect((await join("b", "gái gọi")).code).toBe(CLOSE.name);
  expect((await join("c", "\u200b")).code).toBe(CLOSE.name);
});

it("gửi quá nhiều gói thì bị đóng", async () => {
  const a = await join("an");
  for (let i = 0; i < 45; i++) await act(a, "{");
  expect(a.code).toBe(CLOSE.flood);
});

it("cảm xúc: mỗi người một cái, đổi được, bỏ được", async () => {
  const a = await join("an"), b = await join("binh");
  const { m } = await say(a) as Extract<FromServer, { t: "msg" }>;
  await act(b, { t: "react", id: m.id, r: 1 });
  later(1000);
  await act(b, { t: "react", id: m.id, r: 2 });
  expect(last(a, "react").reacts).toEqual([0, 0, 1, 0, 0]);
  await act(a, { t: "who", id: m.id });
  expect(last(a, "who")).toMatchObject({ id: m.id, list: [{ r: 2 }] });
  expect(last(a, "who").list[0].name).not.toBe("Người đã rời phòng");
  nap();
  expect(last(await join("binh"), "hi").messages[0]).toMatchObject({ reacts: [0, 0, 1, 0, 0], mine: 2 });
  await act(sockets.at(-1)!, { t: "react", id: m.id, r: -1 });
  expect(last(a, "react").reacts).toEqual([0, 0, 0, 0, 0]);
});

it("3 mạng khác nhau báo cáo thì ẩn; 3 tin bị ẩn thì khóa gửi tới hết ngày", async () => {
  const bad = await join("xau"), judges = [await join("a"), await join("b"), await join("c")];
  const clone = await join("a2", "a2", { ip: "a" });
  for (let i = 0; i < 3; i++) {
    later(4000);
    const { m } = await say(bad) as Extract<FromServer, { t: "msg" }>;
    await act(bad, { t: "report", id: m.id }); // tự báo cáo không tính
    await act(judges[0]!, { t: "report", id: m.id });
    await act(judges[0]!, { t: "report", id: m.id });
    await act(clone, { t: "report", id: m.id }); // cùng mạng với a
    await act(judges[1]!, { t: "report", id: m.id });
    expect(last(bad, "gone")?.ids ?? []).not.toContain(m.id);
    await act(judges[2]!, { t: "report", id: m.id });
    expect(last(bad, "gone").ids).toEqual([m.id]);
  }
  later(4000);
  nap();
  expect(await say(bad)).toMatchObject({ t: "no", wait: 0, why: expect.stringContaining("hết hôm nay") });
  expect(await say(await join("xau2", "tên mới", { ip: "xau" }))).toMatchObject({ t: "no", wait: 0 }); // đổi mã cũng không thoát
  expect(d1.filter((q) => q.sql.includes("chat_reports")).at(-1)!.args).not.toContain(expect.stringContaining("ip:"));
  later(15 * 3_600_000); // qua 0 giờ
  expect(await say(await join("xau"))).toMatchObject({ t: "msg" });
});

it("công tắc và lệnh gỡ có tác dụng trong một phút, dù không ai nhắn", async () => {
  const a = await join("an"), b = await join("binh");
  const { m } = await say(a) as Extract<FromServer, { t: "msg" }>;
  expect(alarm! - Date.now()).toBeLessThanOrEqual(60_000);
  removed = [`${PUBLIC_ROOM}-${m.id}`];
  later(60_000);
  await room.alarm();
  expect(last(b, "gone").ids).toEqual([m.id]);
  open = false;
  expect(alarm! - Date.now()).toBe(60_000);
  later(60_000);
  await room.alarm();
  expect([a.code, b.code]).toEqual([CLOSE.off, CLOSE.off]);
  expect((await join("chi")).code).toBe(CLOSE.off);
});

it("chỉ chủ phòng xóa tin, mời ra, khóa cửa", async () => {
  await init();
  const boss = await join("chu", "chủ", { token: "chu" }), a = await join("an"), b = await join("binh", "binh", { token: "sai" });
  const { m } = await say(a) as Extract<FromServer, { t: "msg" }>;
  for (const e of [{ t: "del", id: m.id }, { t: "kick", by: last(a, "hi").me.id }, { t: "lock", on: true }]) await act(b, e);
  expect([last(a, "gone"), a.code, last(a, "locked")]).toEqual([undefined, 0, undefined]);
  expect(last(b, "hi").room.owner).toBe(false);
  await act(boss, { t: "del", id: m.id });
  expect(last(b, "gone").ids).toEqual([m.id]);
  await act(boss, { t: "lock", on: true });
  expect((await join("la")).code).toBe(CLOSE.locked);
  expect((await join("binh")).code).toBe(0); // người cũ vẫn vào lại được
  await act(boss, { t: "kick", by: last(a, "hi").me.id });
  expect(a.code).toBe(CLOSE.kicked);
  await act(boss, { t: "lock", on: false });
  expect((await join("an")).code).toBe(CLOSE.kicked);
});

it("hết chỗ thì không cho vào, người đang ở trong nối lại được", async () => {
  await init();
  for (let i = 0; i < LIMITS.privateSeats; i++) expect((await join(`nguoi${i}`)).code).toBe(0);
  expect((await join("tre")).code).toBe(CLOSE.full);
  expect((await join("nguoi3")).code).toBe(0);
});

it("phòng chung: một mạng không chiếm quá 20 chỗ", async () => {
  for (let i = 0; i < 20; i++) expect((await join(`k${i}`, "x", { ip: "1.1.1.1" })).code).toBe(0);
  expect((await join("k20", "x", { ip: "1.1.1.1" })).code).toBe(CLOSE.full);
  expect((await join("khac")).code).toBe(0);
});

it("giữ 100 tin, xóa sau 24 giờ; phòng riêng vắng 24 giờ thì xóa, phòng chung thì không", async () => {
  await init();
  const a = await join("an");
  for (let i = 0; i < 130; i++) { later(3100); expect((await say(a)).t).toBe("msg"); }
  expect(last(await join("binh"), "hi").messages).toHaveLength(100);
  for (const ws of sockets) { ws.readyState = 3; await room.webSocketClose(ws as unknown as WebSocket); }
  const left = Date.now();
  while (!destroyed && alarm) { vi.setSystemTime(alarm); alarm = null; nap(); await room.alarm(); }
  expect(destroyed).toBe(true);
  expect(Date.now() - left).toBeGreaterThanOrEqual(24 * 3_600_000);
  expect(Date.now() - left).toBeLessThan(24.1 * 3_600_000);
  expect(d1.at(-1)!.sql).toContain("DELETE FROM chat_rooms");
});

it("phòng chung vắng thì dọn sạch rồi ngủ hẳn, không tự xóa", async () => {
  const a = await join("an");
  await say(a);
  a.readyState = 3;
  await room.webSocketClose(a as unknown as WebSocket);
  let wakes = 0;
  while (alarm && wakes++ < 20) { vi.setSystemTime(alarm); alarm = null; await room.alarm(); }
  expect(wakes).toBeLessThan(6);
  expect(destroyed).toBe(false);
  expect(["messages", "reports", "strikes", "locks", "members"].map((t) => db.prepare(`SELECT COUNT(*) AS n FROM ${t}`).get()!.n)).toEqual([0, 0, 0, 0, 0]);
});

it("bot chỉ nói khi được tag, hoặc khi người thật im 15 phút thì đấu nhau một hiệp", async () => {
  let answer = "Tí Cà Khịa (bot): seen là một dạng tự do đó";
  (env as unknown as { AI: unknown }).AI = { run: async () => ({ response: answer }) };
  const done: Promise<unknown>[] = [];
  (ctx as unknown as { waitUntil: (p: Promise<unknown>) => void }).waitUntil = (p) => void done.push(p);
  try {
    const a = await join("a".repeat(20), "An");
    const say = async (text: string) => { later(5000); await act(a, { t: "say", cid: `cid${Date.now()}`, text }); await Promise.all(done.splice(0)); };
    const bots = () => a.box.flatMap((e) => (e.t === "msg" && e.m.who.id.startsWith("bot:") ? [e.m] : []));
    const ring = async (ms: number) => { later(ms); await act(a, { t: "typing" }); await room.alarm(); };
    await say("một mình tui hả"); // phòng chỉ có một người thì không tag cũng đáp
    expect(bots().map((m) => m.who.name)).toEqual(["Tí Cà Khịa (bot)"]);
    await join("b".repeat(20), "Bê"); // có hai người thì phải tag
    const alone = bots().length;
    await say("alo có ai không");
    await say("tính sao đây"); // không tag, "tính" không phải "Tí"
    await say("@tính ơi");
    expect(bots()).toHaveLength(alone);
    await say("@Tí đâu rồi");
    expect(bots().slice(alone).map((m) => [m.who.name, m.text])).toEqual([["Tí Cà Khịa (bot)", "seen là một dạng tự do đó"]]);
    answer = "";
    await say("@Mận @Tí trả lời coi"); // AI hỏng vẫn phải rep
    expect(bots().map((m) => m.who.name).slice(alone + 1).sort()).toEqual(["Mận Triết Lý (bot)", "Tí Cà Khịa (bot)"]);
    answer = "cãi nè";
    const before = bots().length;
    await ring(5 * 60_000);
    expect(bots()).toHaveLength(before); // người thật mới im 5 phút
    await ring(11 * 60_000);
    for (let i = 0; i < 10; i++) await ring(60_000);
    const bout = bots().slice(before);
    expect(bout.length).toBeLessThanOrEqual(6);
    expect(bout.length).toBeGreaterThanOrEqual(3);
    expect(bout.every((m, i) => !i || m.who.id !== bout[i - 1]!.who.id)).toBe(true);
    const rested = bots().length;
    await ring(15 * 60_000);
    expect(bots().length).toBe(rested + 1); // nghỉ đủ thì mở hiệp mới
  } finally {
    delete (env as unknown as { AI?: unknown }).AI;
    (ctx as unknown as { waitUntil: () => void }).waitUntil = () => {};
  }
});

it("ảnh, ghi âm: phải đang ở trong phòng, người trong phòng mới lấy được, gỡ tin là mất file", async () => {
  const a = await join("a".repeat(20), "An"), key = "a".repeat(20);
  await join("b".repeat(20), "Bê");
  const data = btoa("x".repeat(200));
  const up = (who: string, cid: string) => room.fetch(new Request("https://room/media", { method: "POST", body: JSON.stringify({ key: who.padEnd(16, "z"), cid, kind: "photo", type: "image/jpeg", data }) }));
  const get = (who: string, id: number) => room.fetch(new Request(`https://room/media?id=${id}`, { headers: { "x-key": who.padEnd(16, "z") } }));
  later(5000);
  expect((await up("n".repeat(20), "cid00000001")).status).toBe(409);
  expect((await up(key, "cid00000002")).status).toBe(201);
  const m = a.box.flatMap((e) => (e.t === "msg" ? [e.m] : [])).at(-1)!;
  expect(m).toMatchObject({ media: "photo", text: "" });
  nap();
  expect((await get("b".repeat(20), m.id)).status).toBe(200);
  expect((await get("n".repeat(20), m.id)).status).toBe(404);
  for (let i = 0; i < LIMITS.mediaPerDay - 1; i++) { later(60_000); expect((await up(key, `cidx000000${i}`)).status).toBe(201); }
  later(60_000);
  expect((await up(key, "cid99999999")).status).toBe(429);
});

it("trả lời một tin: đoạn trích đi theo tin, xóa tin gốc thì đoạn trích mất chữ", async () => {
  const a = await join("tricha"), b = await join("trichb");
  await say(a, "tin gốc", "cid000goc");
  const first = last(a, "msg").m;
  await act(b, { t: "say", cid: "cid000tra", text: "tin trả lời", reply: first.id });
  expect(last(a, "msg").m.reply).toMatchObject({ id: first.id, text: "tin gốc", who: first.who.id });
});
