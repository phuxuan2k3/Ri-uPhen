import { useSyncExternalStore } from "react";
import { request } from "../../../core/web/request.ts";
import { load, save } from "../../../core/web/storage.ts";
import type { Inbox } from "../shared.ts";
import { commentedPlays, forgetQuiz, ownedQuizzes } from "./store.ts";

// Hộp tin dùng chung cho cái chuông, icon app và danh sách quiz.
let inbox: Inbox = { fresh: {}, items: [], alive: [], now: 0 };
const listeners = new Set<() => void>();
function set(next: Inbox) {
  inbox = next;
  listeners.forEach((notify) => notify());
}

export async function refreshInbox(): Promise<Inbox> {
  const mine = ownedQuizzes().slice(0, 20);
  const played = commentedPlays().slice(0, 20);
  if (mine.length || played.length) {
    const quizzes = mine.map(({ id, token }) => ({ id, token, since: load<number>(`seen:${id}`, 0) }));
    const plays = played.map(({ id, token }) => ({ id, token, since: load<number>(`seen:play:${id}`, 0) }));
    const next = await request<Inbox>("POST", "/inbox", { data: { quizzes, plays } });
    for (const { id } of mine) if (!next.alive.includes(id)) forgetQuiz(id); // đã hết hạn hoặc bị xóa
    set(next);
  } else if (inbox.items.length) set({ fresh: {}, items: [], alive: [], now: 0 });
  return inbox;
}

/** Đánh dấu đã xem tới giờ now (giờ máy chủ). ids theo kiểu khóa của Inbox.fresh. */
export function markSeen(ids: string[], now: number) {
  const fresh = { ...inbox.fresh };
  for (const id of ids) {
    save(`seen:${id}`, now);
    delete fresh[id];
  }
  set({ ...inbox, fresh });
}

export const useInbox = () => useSyncExternalStore((notify) => {
  listeners.add(notify);
  return () => listeners.delete(notify);
}, () => inbox);
export const countNews = ({ fresh }: Inbox) => Object.values(fresh).reduce((sum, n) => sum + n, 0);

/** Xem có tin mới không: lúc mở app, khi quay lại app và mỗi phút. */
export function watchInbox() {
  const check = () => { if (!document.hidden) refreshInbox().catch(() => { /* lần sau thử lại */ }); };
  check();
  setInterval(check, 60_000);
  document.addEventListener("visibilitychange", check);
}

const hasPush = () => "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
/** iPhone chỉ cho nhận thông báo khi app được thêm vào màn hình chính. */
export type PushState = "off" | "on" | "blocked" | "iphone" | "none";
export function pushState(): PushState {
  if (!hasPush()) return /iPhone/.test(navigator.userAgent) && !matchMedia("(display-mode: standalone)").matches ? "iphone" : "none";
  if (Notification.permission === "denied") return "blocked";
  return Notification.permission === "granted" && load("push", true) ? "on" : "off";
}

/** Báo về máy này khi quiz của mình có tin. Phải gọi từ cú chạm nếu chưa được cấp quyền. */
export async function enablePush(): Promise<PushState> {
  if ((await Notification.requestPermission()) !== "granted") return pushState();
  const { key } = await request<{ key: string | null }>("GET", "/push-key");
  if (!key) return "none";
  await navigator.serviceWorker.register("/sw.js");
  const worker = await navigator.serviceWorker.ready;
  const sub = (await worker.pushManager.getSubscription()) ?? (await worker.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key }));
  await Promise.allSettled(ownedQuizzes().slice(0, 20).map(({ id, token }) => request("POST", `/quizzes/${id}/push`, { data: { endpoint: sub.endpoint }, token })));
  save("push", true);
  return "on";
}
export async function disablePush(): Promise<PushState> {
  save("push", false);
  const sub = await (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription();
  await sub?.unsubscribe(); // địa chỉ hết hiệu lực, máy chủ tự xóa ở lần gửi kế tiếp
  return "off";
}
