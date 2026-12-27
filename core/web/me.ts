import { loadName, nextName, saveName } from "./name.ts";
import { request } from "./request.ts";
import { load, save } from "./storage.ts";

export interface Me { id: string; name: string; avatar: number }

/** Mã riêng của máy, chỉ gửi cho máy chủ. */
export function meKey(): string {
  let key = load<string>("me:key", "");
  if (!key) {
    key = Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, "0")).join("");
    save("me:key", key);
  }
  return key;
}
export const cachedMe = () => load<Me | null>("me:profile", null);
export const rememberMe = (me: Me) => save("me:profile", me);

/** Hồ sơ trên máy chủ, mang biệt danh đang dùng. Chưa có thì tạo. */
export async function ensureMe(name = loadName()): Promise<Me> {
  if (!name) saveName((name = nextName()));
  const me = await request<Me>("POST", "/me", { data: { name }, token: meKey() });
  rememberMe(me);
  return me;
}
