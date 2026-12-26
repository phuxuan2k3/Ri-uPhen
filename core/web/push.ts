import { request } from "./request.ts";
import { load, save } from "./storage.ts";

/** Chỗ đăng ký nhận báo của một app: gửi { endpoint } tới path kèm mã quản lý. */
export interface PushTarget { path: string; token: string }
const targets: (() => PushTarget[])[] = [];
/** Gọi trong start() của app. */
export const addPushTargets = (list: () => PushTarget[]) => void targets.push(list);

const hasPush = () => "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
/** iPhone chỉ cho nhận thông báo khi app được thêm vào màn hình chính. */
export type PushState = "off" | "on" | "blocked" | "iphone" | "none";
export function pushState(): PushState {
  if (!hasPush()) return /iPhone/.test(navigator.userAgent) && !matchMedia("(display-mode: standalone)").matches ? "iphone" : "none";
  if (Notification.permission === "denied") return "blocked";
  return Notification.permission === "granted" && load("push", true) ? "on" : "off";
}

/** Báo về máy này khi có tin ở bất kỳ app nào. Phải gọi từ cú chạm nếu chưa được cấp quyền. */
export async function enablePush(): Promise<PushState> {
  if ((await Notification.requestPermission()) !== "granted") return pushState();
  const { key } = await request<{ key: string | null }>("GET", "/push-key");
  if (!key) return "none";
  await navigator.serviceWorker.register("/sw.js");
  const worker = await navigator.serviceWorker.ready;
  const sub = (await worker.pushManager.getSubscription()) ?? (await worker.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key }));
  await Promise.allSettled(targets.flatMap((list) => list()).map(({ path, token }) => request("POST", path, { data: { endpoint: sub.endpoint }, token })));
  save("push", true);
  return "on";
}
export async function disablePush(): Promise<PushState> {
  save("push", false);
  const sub = await (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription();
  await sub?.unsubscribe(); // địa chỉ hết hiệu lực, máy chủ tự xóa ở lần gửi kế tiếp
  return "off";
}
