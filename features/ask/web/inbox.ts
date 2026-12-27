import { useSyncExternalStore } from "react";
import { request } from "../../../core/web/request.ts";
import { load, save } from "../../../core/web/storage.ts";
import type { AskInbox } from "../shared.ts";
import { forgetBox, ownedBoxes } from "./store.ts";

// Hộp tin dùng chung cho cái chuông, icon app và trang Thông báo.
const EMPTY: AskInbox = { fresh: {}, items: [], alive: [], now: 0 };
let inbox = EMPTY;
const listeners = new Set<() => void>();
function set(next: AskInbox) {
  inbox = next;
  listeners.forEach((notify) => notify());
}

export const seenAt = () => load<number>("ask:seen", 0);
/** Mỗi link nhớ riêng đã xem tới đâu, mở link này không làm mất số mới của link khác. */
const seenOf = (id: string) => load<number>(`ask:seen:${id}`, seenAt());

export async function refreshInbox(): Promise<AskInbox> {
  const mine = ownedBoxes();
  if (mine.length) {
    const next = await request<AskInbox>("POST", "/ask/inbox", { data: { boxes: mine.map((b) => ({ id: b.id, token: b.token, since: seenOf(b.id) })) } });
    for (const b of mine) if (!next.alive.includes(b.id)) forgetBox(b.id); // đã tự xóa
    set(next);
  } else if (inbox.items.length) set(EMPTY);
  return inbox;
}

/** Đánh dấu đã xem tới giờ now (giờ máy chủ). Không nói link nào là xem hết ở trang Thông báo. */
export function markSeen(now: number, box?: string) {
  if (!box) save("ask:seen", now);
  for (const b of ownedBoxes()) if (!box || b.id === box) save(`ask:seen:${b.id}`, now);
  const { [box ?? ""]: _, ...rest } = inbox.fresh;
  set({ ...inbox, fresh: box ? rest : {} });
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
