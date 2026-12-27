import { useCallback, useEffect, useState } from "react";
import { request } from "../core/web/request.ts";

/** Các app đang bảo trì. Hỏi lại khi đổi màn, quay lại app, và mỗi phút. */
export function useOffApps(path: string): [string[], (off: string[]) => void] {
  const [off, setOff] = useState<string[]>([]);
  const load = useCallback(() => {
    request<{ off: string[] }>("GET", "/maintenance").then((r) => setOff((now) => (now.join() === r.off.join() ? now : r.off)), () => { /* mất mạng thì giữ như cũ */ });
  }, []);
  useEffect(load, [path]);
  useEffect(() => {
    const timer = setInterval(() => { if (!document.hidden) load(); }, 60_000);
    document.addEventListener("visibilitychange", load);
    return () => { clearInterval(timer); document.removeEventListener("visibilitychange", load); };
  }, []);
  return [off, setOff];
}
