import { load, save } from "../../../core/web/storage.ts";

// Những gì chat nhớ trên máy này.

const ALPHABET = "abcdefghijkmnpqrstuvwxyz23456789";
export const randomKey = (length: number) => Array.from(crypto.getRandomValues(new Uint8Array(length)), (b) => ALPHABET[b % 32]).join("");

let key = "";
/** Mã ngẫu nhiên của máy, chỉ gửi cho máy chủ để nhận ra người cũ khi vào lại. */
export function deviceKey(): string {
  if (!key && (key = load("chat:key", "")).length < 16) save("chat:key", (key = randomKey(24)));
  return key;
}

const owned: Record<string, string> = load("chat:owned", {});
export const ownerToken = (room: string): string | undefined => owned[room];
export function saveOwned(room: string, token: string) {
  owned[room] = token;
  for (const old of Object.keys(owned).slice(0, -20)) delete owned[old];
  save("chat:owned", owned);
}

/** Người bị chặn, theo từng phòng vì mã người mỗi phòng một khác. */
export const loadBlocked = (room: string) => load<Record<string, string[]>>("chat:blocked", {})[room] ?? [];
export function saveBlocked(room: string, ids: string[]) {
  const all = load<Record<string, string[]>>("chat:blocked", {});
  delete all[room];
  if (ids.length) all[room] = ids;
  save("chat:blocked", Object.fromEntries(Object.entries(all).slice(-20)));
}

/** Các phòng ghé gần đây, để biết hỏi tin và đăng ký báo ở đâu. */
export const visitedRooms = () => load<string[]>("chat:rooms", []);
export const visitRoom = (id: string) => save("chat:rooms", [id, ...visitedRooms().filter((x) => x !== id)].slice(0, 5));
