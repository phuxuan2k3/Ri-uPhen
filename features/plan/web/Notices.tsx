import { useEffect, useState } from "react";
import type { Notice } from "../../../core/web/feature.ts";
import { messageOf } from "../../../core/web/request.ts";
import { ANSWER_LABEL, vnLabel } from "../shared.ts";
import { markSeen, refreshInbox, seenAt, useInbox } from "./inbox.ts";

/** Tin của Chốt kèo: ai vừa trả lời kèo mình tạo. */
export function useNotices() {
  const { items, soon, now } = useInbox();
  const [seen] = useState(() => new Map<string, number>()); // giờ xem lần trước, để tô đậm tin mới
  const [error, setError] = useState("");
  const lastSeen = (id: string) => {
    if (!seen.has(id)) seen.set(id, seenAt(id));
    return seen.get(id)!;
  };
  useEffect(() => {
    refreshInbox().then((inbox) => {
      const ids = Object.keys(inbox.fresh);
      ids.forEach(lastSeen);
      markSeen(ids, inbox.now);
    }, (err) => setError(messageOf(err)));
  }, []);
  return {
    error,
    items: [...soon.map((s): Notice => ({
      track: "plan-tin", age: now - s.at, href: `/plan/${s.plan}`, unread: s.at > lastSeen(s.plan),
      text: <>Sắp tới giờ: <b className="font-semibold">{s.title}</b>, {vnLabel(s.time)}{s.place && ` ở ${s.place}`}</>,
    })), ...items.map((item): Notice => ({
      track: "plan-tin", age: now - item.at, href: `/plan/${item.plan}`, unread: item.at > lastSeen(item.plan),
      text: <><b className="font-semibold">{item.name}</b> chọn {ANSWER_LABEL[item.answer]} ở kèo {item.title}{item.reason && `: ${item.reason}`}</>,
    }))],
  };
}
