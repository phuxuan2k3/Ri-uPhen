import { NoticeList } from "../../../core/web/NoticeList.tsx";
import { money } from "../shared.ts";
import { inbox } from "./inbox.ts";

export function Notices() {
  const { items } = inbox.use();
  return <NoticeList track="split-tin" seenAt={inbox.seenAt} refresh={inbox.refresh} markSeen={inbox.markSeen}
    items={items.map((i) => ({ href: `/split/${i.group}`, at: i.at, text: `${i.name} báo đã chuyển ${money(i.amount)} (${i.title})` }))} />;
}
