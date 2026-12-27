import type { WebFeature } from "../../../core/web/feature.ts";
import { addPushTargets } from "../../../core/web/push.ts";
import { insight } from "../insight.ts";
import { PUBLIC_ROOM } from "../shared.ts";
import { inbox } from "./inbox.ts";
import { NewRoom } from "./NewRoom.tsx";
import { useNotices } from "./Notices.tsx";
import { useUnread } from "./unread.ts";
import { Room } from "./Room.tsx";
import { deviceKey, visitedRooms } from "./store.ts";

/** Hai bong bóng nói chen nhau, giữa chợ ai cũng nói. */
const Bubbles = () => (
  <svg viewBox="0 0 48 48" aria-hidden className="size-full" strokeLinecap="round" strokeLinejoin="round">
    <path d="M20 9h16a5 5 0 0 1 5 5v8a5 5 0 0 1-5 5l1 6-7-6" fill="none" stroke="#fff" strokeWidth="3" />
    <path d="M11 18h15a5 5 0 0 1 5 5v7a5 5 0 0 1-5 5H18l-7 6 1-6h-1a5 5 0 0 1-5-5v-7a5 5 0 0 1 5-5z" fill="#fff" />
    <g fill="var(--color-icon)"><circle cx="13" cy="26.500" r="2" /><circle cx="18.500" cy="26.500" r="2" /><circle cx="24" cy="26.500" r="2" /></g>
  </svg>
);

export const chat: WebFeature = {
  name: "Chợ Phèn",
  tagline: "Vô chợ tám cho vui",
  Icon: Bubbles,
  path: "/chat",
  insight,
  routes: [
    ["/chat", () => <Room key={PUBLIC_ROOM} id={PUBLIC_ROOM} />],
    ["/chat/new", () => <NewRoom />],
    ["/chat/:id", ({ id }) => <Room key={id} id={id!} />],
  ],
  fill: true,
  useBadge: inbox.useNews,
  useCount: useUnread,
  useNotices,
  start() {
    addPushTargets(() => visitedRooms().map((id) => ({ path: `/chat/rooms/${id}/push`, token: deviceKey() })));
    inbox.watch();
  },
};
