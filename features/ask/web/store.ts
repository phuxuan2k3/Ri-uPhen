import { load, save } from "../../../core/web/storage.ts";
import { LIMITS } from "../shared.ts";

/** Các link hỏi của máy này, mới nhất đứng trước. */
export interface OwnedBox { id: string; token: string; name: string; createdAt: number; topic?: string }
export function ownedBoxes(): OwnedBox[] {
  const list = load<OwnedBox[] | null>("ask:boxes", null);
  if (list) return list;
  const old = load<OwnedBox | null>("ask:mine", null); // bản trước mỗi máy chỉ có một link
  return old ? [old] : [];
}
export const ownedBox = (id: string) => ownedBoxes().find((b) => b.id === id);
export const rememberBox = (box: OwnedBox) => save("ask:boxes", [box, ...ownedBoxes().filter((b) => b.id !== box.id)].slice(0, LIMITS.boxes));
export const forgetBox = (id: string) => save("ask:boxes", ownedBoxes().filter((b) => b.id !== id));

export const linkToken = () => (/^#[a-z0-9]{32}$/.test(location.hash) ? location.hash.slice(1) : "");

/** Mã của máy này khi đi hỏi, để xem lại câu mình đã gửi. */
export function senderKey(): string {
  let key = load<string>("ask:me", "");
  if (!key) {
    key = Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, "0")).join("");
    save("ask:me", key);
  }
  return key;
}
/** Các link mình đã hỏi, để biết hỏi tin và đăng ký báo ở đâu. */
export const askedBoxes = () => load<string[]>("ask:asked", []);
export const rememberAsked = (id: string) => save("ask:asked", [id, ...askedBoxes().filter((x) => x !== id)].slice(0, 10));
export const keyFor = (id: string) => ownedBox(id)?.token ?? senderKey();
