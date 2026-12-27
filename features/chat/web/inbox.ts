import { createInbox } from "../../../core/web/inbox.ts";
import { request } from "../../../core/web/request.ts";
import type { MentionNews } from "../shared.ts";
import { deviceKey, loadBlocked, visitedRooms } from "./store.ts";

/** Ai vừa nhắc tên mình ở các phòng đã ghé. Người mình chặn thì không báo. */
export const inbox = createInbox<MentionNews>("chat:seen", async () => {
  const rooms = visitedRooms();
  if (!rooms.length) return null;
  const got = await request<{ items: MentionNews[]; now: number }>("POST", "/chat/inbox", { data: { rooms }, token: deviceKey() });
  return { ...got, items: got.items.filter((i) => !loadBlocked(i.room).includes(i.by)) };
});
