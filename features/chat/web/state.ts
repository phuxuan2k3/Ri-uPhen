import type { Reactor } from "../../../core/reactions.ts";
import { CLOSE, GONE_QUOTE, LIMITS, nameOf, type FromServer, type Message, type Quoted, type RoomInfo, type Who } from "../shared.ts";

// Trạng thái một phòng trên máy và cách nó đổi theo gói tin từ máy chủ. Hàm thuần, không đụng tới trình duyệt.

/** Tin của mình chưa được máy chủ nhận. why khác "" là bị từ chối hoặc gửi lỗi, chạm vào để làm tiếp. */
export interface Pending { cid: string; text: string; reply?: Quoted; why: string; /** Gửi lại y nguyên cũng vô ích, phải sửa. */ refused?: boolean }
/** Lý do không vào được phòng nữa, chỉ thoát ra bằng việc người dùng làm. */
export type Stop = "off" | "kicked" | "locked" | "full" | "gone" | "name";

export interface RoomState {
  link: "opening" | "on" | "lost";
  stop: Stop | "";
  room: RoomInfo | null;
  me: Who | null;
  online: number;
  messages: (Message & { fresh?: boolean })[];
  outbox: Pending[];
  typing: { who: Who; until: number }[];
  note: string;
  /** Danh sách người thả cảm xúc vừa hỏi. */
  who?: { id: number; list: Reactor[] };
}
export const EMPTY: RoomState = { link: "opening", stop: "", room: null, me: null, online: 0, messages: [], outbox: [], typing: [], note: "" };

export function stopFor(code: number): Stop | "" {
  const found = (["off", "kicked", "locked", "full", "gone", "name"] as const).find((k) => CLOSE[k] === code);
  return found ?? "";
}

export function apply(s: RoomState, e: FromServer, now: number): RoomState {
  switch (e.t) {
    case "hi": { // bản chụp đầy đủ của phòng: thay hết, nên nối lại không mất cũng không lặp tin
      const got = new Set(e.messages.filter((m) => m.who.id === e.me.id).map((m) => m.cid));
      return { ...s, link: "on", stop: "", room: e.room, me: e.me, online: e.online, messages: e.messages, typing: [], outbox: s.outbox.filter((p) => !got.has(p.cid)) };
    }
    case "msg": {
      const mine = e.m.who.id === s.me?.id;
      return {
        ...s,
        messages: s.messages.some((m) => m.id === e.m.id) ? s.messages : [...s.messages, { ...e.m, fresh: !mine }].sort((a, b) => a.id - b.id).slice(-LIMITS.keepMessages),
        outbox: mine ? s.outbox.filter((p) => p.cid !== e.m.cid) : s.outbox,
        typing: s.typing.filter((t) => t.who.id !== e.m.who.id),
      };
    }
    case "no": return e.wait ? s : { ...s, outbox: s.outbox.map((p) => (p.cid === e.cid ? { ...p, why: e.why, refused: true } : p)) };
    case "react": return { ...s, messages: s.messages.map((m) => (m.id === e.id ? { ...m, reacts: e.reacts, mine: e.by === s.me?.id ? e.r : m.mine } : m)) };
    case "who": return { ...s, who: { id: e.id, list: e.list } };
    case "gone": return { ...s, messages: s.messages.filter((m) => !e.ids.includes(m.id))
      .map((m) => (m.reply && e.ids.includes(m.reply.id) ? { ...m, reply: { id: m.reply.id, who: "", name: "Tin cũ", text: GONE_QUOTE } } : m)) };
    case "typing": return { ...s, typing: [...s.typing.filter((t) => t.who.id !== e.who.id), { who: e.who, until: now + LIMITS.typingFor }] };
    case "online": return { ...s, online: e.n };
    case "locked": return { ...s, room: s.room && { ...s.room, locked: e.on } };
    case "note": return { ...s, note: e.text };
  }
}

export interface Line { m: Message & { fresh?: boolean }; /** Tin đầu của một lượt nói, hiện tên. */ first: boolean; /** Dòng giờ phía trên, khi cách tin trước lâu. */ time: string }
const GAP = 10 * 60_000;

/** Xếp tin để vẽ: bỏ người bị chặn, gộp các tin liền nhau của một người. */
export function linesOf(messages: RoomState["messages"], blocked: readonly string[], now: number): Line[] {
  let last: Message | undefined;
  return messages.filter((m) => !blocked.includes(m.who.id)).map((m) => {
    const time = !last || m.id - last.id > GAP ? clock(m.id, now) : "";
    const first = !!time || last!.who.id !== m.who.id || nameOf(last!.who) !== nameOf(m.who);
    last = m;
    return { m, first, time };
  });
}
export function clock(at: number, now: number): string {
  const d = new Date(at), hm = `${d.getHours()}:${String(d.getMinutes()).padStart(2, "0")}`;
  return d.toDateString() === new Date(now).toDateString() ? hm : `Hôm qua ${hm}`;
}
