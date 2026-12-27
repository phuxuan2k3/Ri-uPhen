import { REACTIONS, type Reactor } from "../../core/reactions.ts";
import { cleanText, textProblem } from "../../core/text.ts";

// Kiểu dữ liệu và luật dùng chung cho cả giao diện lẫn máy chủ. Máy chủ mới là nơi quyết định, giao diện chỉ báo sớm.

/** Mã cố định của phòng chung. Mã phòng riêng luôn dài 10 ký tự nên không trùng. */
export const PUBLIC_ROOM = "chung";
export const ROOM_ID = /^[a-z0-9]{10}$/;

export const LIMITS = {
  text: 300,
  roomName: 40,
  publicSeats: 200,
  privateSeats: 50,
  keepMessages: 100,
  typingEvery: 3000, // gửi tín hiệu đang nhập tối đa một lần mỗi chừng này
  typingFor: 5000, // không có tín hiệu mới thì tự tắt
  frame: 2000, // số ký tự tối đa của một gói gửi lên
  photoBytes: 150 * 1024,
  audioBytes: 300 * 1024,
  audioSeconds: 30,
  mediaPerDay: 10, // số ảnh và ghi âm một mạng gửi được trong một phòng mỗi 24 giờ
  mediaKept: 30, // phòng chỉ giữ chừng này file mới nhất
} as const;

export { REACTIONS };

export interface Who {
  /** Hồ sơ dùng chung và phiên bản ảnh, để hiện ảnh và xin nhắn riêng. */
  person?: string;
  avatar?: number;
  /** Mã trong phòng này, không suy ngược ra máy hay địa chỉ mạng. */
  id: string;
  name: string;
  /** Đuôi số khi trùng tên, 0 là không cần. */
  tag: number;
  /** Số thứ tự màu tên, từ 0 tới NAME_COLORS - 1. */
  color: number;
}
export const NAME_COLORS = 6;

export interface Message {
  /** Cũng là giờ gửi, máy chủ cấp, luôn tăng. */
  id: number;
  /** Mã do máy người gửi đặt, để gửi lại không thành hai tin. */
  cid: string;
  who: Who;
  text: string;
  /** Tin là ảnh hoặc ghi âm, lúc đó text để trống. */
  media?: "photo" | "audio";
  /** Tin được trả lời. who trống là tin đó không còn. */
  reply?: Quoted;
  /** Số người thả từng cảm xúc. */
  reacts: number[];
  /** Cảm xúc của mình, -1 là chưa thả. */
  mine: number;
}

export interface Quoted { id: number; who: string; name: string; text: string }
export const GONE_QUOTE = "Tin này không còn nữa";

export interface RoomInfo { name: string; public: boolean; locked: boolean; owner: boolean }

export type FromServer =
  | { t: "hi"; room: RoomInfo; me: Who; online: number; messages: Message[] }
  | { t: "msg"; m: Message }
  | { t: "no"; cid: string; why: string; /** Chờ chừng này mili giây rồi tự gửi lại, 0 là gửi lại cũng không được. */ wait: number }
  | { t: "note"; text: string }
  | { t: "react"; id: number; by: string; r: number; reacts: number[] }
  | { t: "who"; id: number; list: Reactor[] }
  | { t: "gone"; ids: number[] }
  | { t: "typing"; who: Who }
  | { t: "online"; n: number }
  | { t: "locked"; on: boolean };

export type FromClient =
  | { t: "hello"; key: string; name: string; token?: string; me?: string }
  | { t: "say"; cid: string; text: string; reply?: number }
  | { t: "typing" }
  | { t: "react"; id: number; r: number }
  | { t: "who"; id: number }
  | { t: "report"; id: number }
  | { t: "del"; id: number }
  | { t: "kick"; by: string }
  | { t: "lock"; on: boolean };

/** Lý do máy chủ đóng kết nối. */
export const CLOSE = { off: 4001, kicked: 4002, locked: 4003, full: 4004, gone: 4005, name: 4006, flood: 4008, stale: 4009 } as const;

// Chữ tàng hình, chữ đảo chiều và dấu chồng chất dùng để phá giao diện hay lách bộ lọc. Chừa U+200D vì emoji ghép cần nó.
const INVISIBLE = /[\u0000-\u0008\u000e-\u001f\u007f-\u009f\u00ad\u034f\u061c\u115f\u1160\u17b4\u17b5\u180e\u200b\u200c\u200e\u200f\u202a-\u202e\u2060-\u206f\u3164\ufeff\uffa0]/g;
export const tidy = (value: unknown) => cleanText(typeof value === "string" ? value.replace(INVISIBLE, "").replace(/(\p{M}{3})\p{M}+/gu, "$1") : "");

const DIGITS = /(?:\d[^\p{L}\d]{0,3}){9,}/u; // chặt hơn core/text.ts: "0912/345/678" cũng là số điện thoại

/** Lỗi của tên, tên phòng hay tin nhắn, null là dùng được. Danh sách từ chặn chỉ máy chủ mới có. */
export function chatProblem(text: string, label: string, max: number): string | null {
  const plain = text.normalize("NFKC");
  return textProblem(text, label, max) ?? (plain === text ? null : textProblem(plain, label, max * 4))
    ?? (DIGITS.test(plain) ? `${label} không được chứa số điện thoại hay số tài khoản` : null);
}
export const mediaLabel = (media: "photo" | "audio") => (media === "photo" ? "[Ảnh]" : "[Ghi âm]");
export const messageProblem = (text: string) => chatProblem(text, "Tin nhắn", LIMITS.text);

export const nameOf = (who: Pick<Who, "name" | "tag">) => (who.tag ? `${who.name} #${who.tag}` : who.name);

export interface MentionNews { room: string; roomName: string | null; by: string; name: string; at: number }

const lower = (text: string) => text.normalize("NFC").toLocaleLowerCase("vi");
/** Những người được gọi bằng "@tên" trong tin. Tên dài thắng, để "@An #27" không gọi nhầm "An". */
export function mentioned(text: string, members: { id: string; name: string; tag: number }[]): string[] {
  const all = lower(text), found = new Set<string>();
  for (let at = all.indexOf("@"); at >= 0; at = all.indexOf("@", at + 1)) {
    const rest = all.slice(at + 1);
    let best = 0, ids: string[] = [];
    for (const m of members) {
      const label = lower(nameOf(m));
      if (label.length < best || !rest.startsWith(label) || /^[\p{L}\p{N}]/u.test(rest.slice(label.length))) continue;
      if (label.length > best) { best = label.length; ids = []; }
      ids.push(m.id);
    }
    ids.forEach((id) => found.add(id));
  }
  return [...found];
}

/** "thần cồn đang nhập...", từ 3 người thì gộp. */
export function typingLine(names: string[]): string {
  if (!names.length) return "";
  return `${names.length < 3 ? names.join(" và ") : `${names.length} người`} đang nhập...`;
}
