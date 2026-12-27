import { useSyncExternalStore } from "react";
import { request } from "../../../core/web/request.ts";
import { load, save } from "../../../core/web/storage.ts";
import type { PlanInbox } from "../shared.ts";
import { forgetPlan, joinedPlans, ownedPlans } from "./store.ts";

// Hộp tin dùng chung cho cái chuông, icon app và danh sách kèo.
const EMPTY: PlanInbox = { fresh: {}, items: [], soon: [], alive: [], now: 0 };
let inbox = EMPTY;
const listeners = new Set<() => void>();
function set(next: PlanInbox) {
  inbox = next;
  listeners.forEach((notify) => notify());
}

export const seenAt = (id: string) => load<number>(`plan:seen:${id}`, 0);

export async function refreshInbox(): Promise<PlanInbox> {
  const mine = ownedPlans().slice(0, 20);
  const joined = joinedPlans();
  if (mine.length || joined.length) {
    const ask = ({ id, token }: { id: string; token: string }) => ({ id, token, since: seenAt(id) });
    const next = await request<PlanInbox>("POST", "/plans/inbox", { data: { plans: mine.map(ask), joined: joined.map(ask) } });
    for (const { id } of mine) if (!next.alive.includes(id)) forgetPlan(id); // đã qua hạn
    set(next);
  } else if (inbox.items.length || inbox.soon.length) set(EMPTY);
  return inbox;
}

/** Đánh dấu đã xem tới giờ now (giờ máy chủ). */
export function markSeen(ids: string[], now: number) {
  const fresh = { ...inbox.fresh };
  for (const id of ids) {
    save(`plan:seen:${id}`, now);
    delete fresh[id];
  }
  set({ ...inbox, fresh });
}

export const useInbox = () => useSyncExternalStore((notify) => {
  listeners.add(notify);
  return () => listeners.delete(notify);
}, () => inbox);
export const countNews = ({ fresh }: PlanInbox) => Object.values(fresh).reduce((sum, n) => sum + n, 0);

/** Xem có ai trả lời không: lúc mở app, khi quay lại app và mỗi phút. */
export function watchInbox() {
  const check = () => { if (!document.hidden) refreshInbox().catch(() => { /* lần sau thử lại */ }); };
  check();
  setInterval(check, 60_000);
  document.addEventListener("visibilitychange", check);
}
