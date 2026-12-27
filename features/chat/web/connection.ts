import type { Quoted } from "../shared.ts";
import { cachedMe, ensureMe, meKey } from "../../../core/web/me.ts";
import { CLOSE, LIMITS, type FromClient, type FromServer } from "../shared.ts";
import { load, save } from "../../../core/web/storage.ts";
import { apply, EMPTY, stopFor, type Pending, type RoomState } from "./state.ts";
import { deviceKey, ownerToken, randomKey } from "./store.ts";

const PING = 30_000;
const PATIENCE = 8000; // quá chừng này không có hồi âm thì coi như đứt

/** Kết nối tới một phòng: tự nối lại, giữ tin chưa gửi được, gửi lần lượt từng tin. */
export class Connection {
  state: RoomState;
  private readonly listeners = new Set<() => void>();
  private ws: WebSocket | null = null;
  private tries = 0;
  private closed = false;
  private retry = 0;
  private pinger = 0;
  private overdue = 0; // đang chờ hồi âm
  private flying = ""; // cid đang chờ máy chủ nhận
  private resend = 0;
  private typedAt = 0;
  private sweeper = 0;
  private noteTimer = 0;
  private readonly box: string;

  constructor(private readonly room: string, private readonly name: string) {
    this.box = `chat:out:${room}`;
    // Tin gửi dở từ lần trước không tự gửi, chờ người dùng chạm vào
    this.state = { ...EMPTY, outbox: load<Pending[]>(this.box, []).map((p) => ({ ...p, why: p.why || "Chưa gửi được" })) };
  }

  subscribe = (notify: () => void) => { this.listeners.add(notify); return () => void this.listeners.delete(notify); };
  snapshot = () => this.state;
  private set(next: Partial<RoomState>) {
    const old = this.state.outbox;
    this.state = { ...this.state, ...next };
    if (this.state.outbox !== old) save(this.box, this.state.outbox.length ? this.state.outbox : null);
    this.listeners.forEach((notify) => notify());
  }

  open() {
    this.closed = false;
    addEventListener("online", this.wake);
    addEventListener("offline", this.cut);
    document.addEventListener("visibilitychange", this.wake);
    this.connect();
  }
  close() {
    this.closed = true;
    removeEventListener("online", this.wake);
    removeEventListener("offline", this.cut);
    document.removeEventListener("visibilitychange", this.wake);
    for (const t of [this.retry, this.resend, this.sweeper, this.noteTimer]) clearTimeout(t);
    this.detach();
  }

  /** Có mạng lại hoặc mở lại màn hình: thử ngay, khỏi chờ tới lượt. */
  private wake = () => {
    if (document.hidden) return;
    if (this.ws?.readyState === WebSocket.OPEN) return this.ping();
    if (this.ws || (this.state.stop && this.state.stop !== "off" && this.state.stop !== "full")) return;
    this.tries = 0;
    this.connect();
  };
  private cut = () => this.lost();

  private detach() {
    clearInterval(this.pinger);
    clearTimeout(this.overdue);
    this.overdue = 0;
    this.flying = "";
    const ws = this.ws;
    this.ws = null;
    if (!ws) return;
    ws.onopen = ws.onmessage = ws.onclose = null;
    ws.close();
  }

  private connect() {
    clearTimeout(this.retry);
    if (this.closed || this.ws) return;
    const ws = (this.ws = new WebSocket(`${location.origin.replace(/^http/, "ws")}/api/chat/ws/${this.room}`));
    this.expect();
    const hello = () => this.ws === ws && this.send({ t: "hello", key: deviceKey(), name: this.name, token: ownerToken(this.room), me: meKey() });
    // Máy chưa có hồ sơ thì tạo trước, để người khác thấy ảnh và DM được
    ws.onopen = () => (cachedMe() ? hello() : void ensureMe().then(hello, hello));
    ws.onmessage = (e) => {
      clearTimeout(this.overdue);
      this.overdue = 0;
      if (e.data !== "pong") this.receive(JSON.parse(String(e.data)) as FromServer);
      if (this.flying) this.expect(); // vẫn còn tin đang chờ hồi âm
    };
    ws.onclose = (e) => {
      const stop = stopFor(e.code);
      if (!stop) return this.lost(e.code === CLOSE.flood ? 15_000 : 0);
      this.detach();
      this.set({ stop, link: "lost", typing: [], ...(stop === "off" || stop === "gone" ? { messages: [] } : {}) });
    };
  }

  private lost(wait = 0) {
    this.detach();
    if (this.closed || this.state.stop) return;
    if (this.state.link === "on") this.set({ link: "lost", typing: [] });
    else if (this.tries > 1) this.set({ link: "lost" });
    if (document.hidden) return; // mở lại màn hình thì wake() nối
    clearTimeout(this.retry);
    // Chờ lâu dần, cộng ngẫu nhiên để cả phòng không ùa vào cùng lúc
    this.retry = window.setTimeout(() => this.connect(), Math.max(wait, Math.min(15_000, 500 * 2 ** this.tries++) * (0.7 + Math.random() * 0.6)));
  }

  private send(event: FromClient): boolean {
    if (this.ws?.readyState !== WebSocket.OPEN) return false;
    this.ws.send(JSON.stringify(event));
    return true;
  }
  private expect() {
    if (!this.overdue) this.overdue = window.setTimeout(() => this.lost(), PATIENCE);
  }
  private ping() {
    if (document.hidden || this.ws?.readyState !== WebSocket.OPEN) return;
    this.ws.send("ping");
    this.expect();
  }

  private receive(e: FromServer) {
    this.set(apply(this.state, e, Date.now()));
    if (e.t === "hi") {
      this.tries = 0;
      clearInterval(this.pinger);
      this.pinger = window.setInterval(() => this.ping(), PING);
      this.flush();
    } else if (e.t === "typing") this.sweep();
    else if (e.t === "note") this.note(e.text);
    else if ((e.t === "msg" && e.m.cid === this.flying) || (e.t === "no" && e.cid === this.flying)) {
      this.flying = "";
      clearTimeout(this.resend);
      if (e.t === "no" && e.wait) this.resend = window.setTimeout(() => this.flush(), e.wait + 60);
      else this.flush();
    }
  }
  /** Tắt "đang nhập" của người đã ngừng gõ. */
  private sweep = () => {
    clearTimeout(this.sweeper);
    const now = Date.now(), typing = this.state.typing.filter((t) => t.until > now);
    if (typing.length !== this.state.typing.length) this.set({ typing });
    if (typing.length) this.sweeper = window.setTimeout(this.sweep, Math.min(...typing.map((t) => t.until)) - now + 20);
  };
  note(text: string) {
    clearTimeout(this.noteTimer);
    this.set({ note: text });
    this.noteTimer = window.setTimeout(() => this.set({ note: "" }), 4000);
  }

  /** Gửi tin đầu hàng. Mỗi lúc chỉ một tin trên đường, nên tin không bị đảo thứ tự. */
  private flush() {
    if (this.flying || this.state.link !== "on") return;
    const next = this.state.outbox.find((p) => !p.why);
    if (next && this.send({ t: "say", cid: next.cid, text: next.text, ...(next.reply && { reply: next.reply.id }) })) { this.flying = next.cid; this.expect(); }
  }
  say(text: string, reply?: Quoted) {
    this.set({ outbox: [...this.state.outbox, { cid: randomKey(16), text, why: "", ...(reply && { reply }) }] });
    this.typedAt = 0;
    clearTimeout(this.resend);
    this.flush();
  }
  /** Chạm vào tin lỗi: gửi lại nếu do mạng, còn bị từ chối thì trả chữ về ô nhập để sửa. */
  redo(p: Pending): string {
    if (p.refused) { this.set({ outbox: this.state.outbox.filter((q) => q !== p) }); return p.text; }
    this.set({ outbox: this.state.outbox.map((q) => (q === p ? { ...q, why: "" } : q)) });
    this.flush();
    return "";
  }
  typing() {
    if (Date.now() - this.typedAt < LIMITS.typingEvery) return;
    if (this.send({ t: "typing" })) this.typedAt = Date.now();
  }
  /** Các lệnh chỉ có nghĩa khi đang có mạng. */
  act(event: FromClient) {
    if (this.state.link !== "on" || !this.send(event)) this.note("Đang mất mạng, chờ xíu rồi thử lại nha");
  }
}
