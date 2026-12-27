import { load, save } from "../../../core/web/storage.ts";

/** Mỗi máy một hộp hỏi. */
export interface OwnedBox { id: string; token: string; name: string; createdAt: number }
export const ownedBox = () => load<OwnedBox | null>("ask:mine", null);
export const rememberBox = (box: OwnedBox) => save("ask:mine", box);
export function forgetBox(id: string) {
  if (ownedBox()?.id !== id) return;
  save("ask:mine", null);
  save("ask:seen", null);
}

/** Link quản lý: mã nằm sau dấu # nên không bị gửi lên máy chủ hay ghi vào log truy cập. */
export const manageLink = (box: OwnedBox) => `${location.origin}/ask/${box.id}#${box.token}`;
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
export const keyFor = (id: string) => (ownedBox()?.id === id ? ownedBox()!.token : senderKey());
