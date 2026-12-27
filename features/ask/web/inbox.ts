import { useSyncExternalStore } from "react";
import { request } from "../../../core/web/request.ts";
import { load, save } from "../../../core/web/storage.ts";
import type { AskInbox } from "../shared.ts";
import { forgetBox, ownedBox } from "./store.ts";

// Hộp tin dùng chung cho cái chuông, icon app và trang Thông báo.
const EMPTY: AskInbox = { fresh: {}, items: [], alive: [], now: 0 };
let inbox = EMPTY;
const listeners = new Set<() => void>();
function set(next: AskInbox) {
  inbox = next;
  listeners.forEach((notify) => notify());
}

export const seenAt = () => load<number>("ask:seen", 0);

export async function refreshInbox(): Promise<AskInbox> {
  const mine = ownedBox();
  if (mine) {
    const next = await request<AskInbox>("POST", "/ask/inbox", { data: { boxes: [{ id: mine.id, token: mine.token, since: seenAt() }] } });
    if (!next.alive.includes(mine.id)) forgetBox(mine.id); // đã tự xóa
    set(next);
  } else if (inbox.items.length) set(EMPTY);
  return inbox;
}

/** Đánh dấu đã xem tới giờ now (giờ máy chủ). */
export function markSeen(now: number) {
  save("ask:seen", now);
  set({ ...inbox, fresh: {} });
}

export const useInbox = () => useSyncExternalStore((notify) => {
  listeners.add(notify);
  return () => listeners.delete(notify);
}, () => inbox);
export const countNews = ({ fresh }: AskInbox) => Object.values(fresh).reduce((sum, n) => sum + n, 0);

/** Xem có câu mới không: lúc mở app, khi quay lại app và mỗi phút. */
export function watchInbox() {
  const check = () => { if (!document.hidden) refreshInbox().catch(() => { /* lần sau thử lại */ }); };
  check();
  setInterval(check, 60_000);
  document.addEventListener("visibilitychange", check);
}
