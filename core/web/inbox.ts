import { useEffect, useState, useSyncExternalStore } from "react";
import type { Notice } from "./feature.ts";
import { messageOf } from "./request.ts";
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
  function markSeen(now: number) {
    if (!now) return;
    save(seenKey, now);
    set({ ...inbox, fresh: 0 });
  }
  return {
    refresh, markSeen,
    useNews: () => use().fresh,
    /** Hook cho trang Thông báo. */
    useNotices(show: (item: T) => Pick<Notice, "href" | "text" | "track">) {
      const [since] = useState(seenAt); // để tô đậm tin mới
      const [now, setNow] = useState(0);
      const [error, setError] = useState("");
      useEffect(() => { refresh().then((at) => { setNow(at); markSeen(at); }, (err) => setError(messageOf(err))); }, []);
      const { items } = use();
      return { error, items: items.map((i): Notice => ({ ...show(i), age: (now || Date.now()) - i.at, unread: i.at > since })) };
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
