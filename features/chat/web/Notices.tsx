import { NoticeList } from "../../../core/web/NoticeList.tsx";
import { PUBLIC_ROOM } from "../shared.ts";
import { inbox } from "./inbox.ts";

export function Notices() {
  const { items } = inbox.use();
  return <NoticeList track="chat-tin" seenAt={inbox.seenAt} refresh={inbox.refresh} markSeen={inbox.markSeen}
    items={items.map((i) => ({ href: i.room === PUBLIC_ROOM ? "/chat" : `/chat/${i.room}`, at: i.at, text: `${i.name} nhắc bạn ở ${i.roomName ?? "Phòng chung"}` }))} />;
}
