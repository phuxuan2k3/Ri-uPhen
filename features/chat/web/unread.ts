import { useEffect, useState } from "react";
import { request } from "../../../core/web/request.ts";
import { load, save } from "../../../core/web/storage.ts";
import { PUBLIC_ROOM } from "../shared.ts";
import { deviceKey, loadBlocked, visitedRooms } from "./store.ts";

// Số tin mới trên icon Chợ Phèn: tin của người khác ở phòng chung và các phòng đã ghé, kể từ lần xem cuối.
// Không cộng vào chuông: chuông chỉ dành cho lúc có người nhắc tên.

const readUpTo = () => load<Record<string, number>>("chat:read", {});
export function markRead(room: string, id: number) {
  const all = readUpTo();
  if ((all[room] ?? 0) < id) save("chat:read", Object.fromEntries(Object.entries({ ...all, [room]: id }).slice(-20)));
}

/** Chỉ hỏi khi màn hình chính đang mở, để khỏi đánh thức phòng chat lúc không ai nhìn. */
export function useUnread(): number {
  const [count, setCount] = useState(0);
  useEffect(() => {
    const check = () => {
      if (document.hidden) return;
      const seen = readUpTo();
      const rooms = [...new Set([PUBLIC_ROOM, ...visitedRooms()])].slice(0, 5).map((id) => ({ id, since: seen[id] ?? 0, blocked: loadBlocked(id) }));
      request<{ count: number }>("POST", "/chat/unread", { data: { rooms }, token: deviceKey() }).then((r) => setCount(r.count), () => { /* lần sau thử lại */ });
    };
    check();
    const timer = setInterval(check, 60_000);
    document.addEventListener("visibilitychange", check);
    return () => { clearInterval(timer); document.removeEventListener("visibilitychange", check); };
  }, []);
  return count;
}
