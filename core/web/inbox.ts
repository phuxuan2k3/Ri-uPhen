import { useSyncExternalStore } from "react";
import { load, save } from "./storage.ts";

/** Hộp tin của một app, cho cái chuông, icon app và trang Thông báo. */
export function createInbox<T extends { at: number }>(seenKey: string, pull: () => Promise<{ items: T[]; now: number } | null>) {
  const seenAt = () => load<number>(seenKey, 0);
  let inbox: { items: T[]; fresh: number } = { items: [], fresh: 0 };
  const listeners = new Set<() => void>();
  const set = (next: typeof inbox) => {
    inbox = next;
    listeners.forEach((notify) => notify());
  };
  const subscribe = (notify: () => void) => {
    listeners.add(notify);
    return () => void listeners.delete(notify);
  };
  const use = () => useSyncExternalStore(subscribe, () => inbox);

  async function refresh(): Promise<number> {
    const next = await pull();
    const since = seenAt();
    set({ items: next?.items ?? [], fresh: next?.items.filter((i) => i.at > since).length ?? 0 });
    return next?.now ?? 0;
  }
  return {
    seenAt, refresh, use,
    useNews: () => use().fresh,
    /** Đánh dấu đã xem tới giờ now (giờ máy chủ). */
    markSeen(now: number) {
      if (!now) return;
      save(seenKey, now);
      set({ ...inbox, fresh: 0 });
    },
    /** Xem tin mới: lúc mở app, khi quay lại app và mỗi phút. */
    watch() {
      const check = () => { if (!document.hidden) refresh().catch(() => { /* lần sau thử lại */ }); };
      check();
      setInterval(check, 60_000);
      document.addEventListener("visibilitychange", check);
    },
  };
}
