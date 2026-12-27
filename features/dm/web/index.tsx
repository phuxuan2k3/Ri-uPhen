import type { WebFeature } from "../../../core/web/feature.ts";
import { cachedMe, meKey } from "../../../core/web/me.ts";
import { addPushTargets } from "../../../core/web/push.ts";
import { insight } from "../insight.ts";
import { inbox } from "./inbox.ts";
import { useNotices } from "./Notices.tsx";
import { Talk } from "./Talk.tsx";
import { Threads } from "./Threads.tsx";

const Icon = () => (
  <svg viewBox="0 0 48 48" aria-hidden className="size-full" fill="none" stroke="#fff" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round">
    <path d="M8 14a4 4 0 0 1 4-4h24a4 4 0 0 1 4 4v20a4 4 0 0 1-4 4H12a4 4 0 0 1-4-4z" />
    <path d="m10 14 14 11 14-11" />
  </svg>
);

export const dm: WebFeature = {
  name: "DM",
  tagline: "Nói nhỏ với nhau",
  Icon,
  path: "/dm",
  fill: (path) => path !== "/dm", // màn nhắn tin chiếm trọn màn hình, bàn phím không đẩy trang đi lung tung
  insight,
  routes: [
    ["/dm", () => <Threads />],
    ["/dm/:id", ({ id }) => <Talk key={id} id={id!} />],
  ],
  useBadge: inbox.useNews,
  useNotices,
  footer: "Tin DM tự xóa sau 7 ngày.",
  start() {
    addPushTargets(() => (cachedMe() ? [{ path: "/dm/push", token: meKey() }] : []));
    inbox.watch();
  },
};
