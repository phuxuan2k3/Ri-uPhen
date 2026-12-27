import { useEffect, useState } from "react";
import type { Notice } from "../../../core/web/feature.ts";
import { messageOf } from "../../../core/web/request.ts";
import { MEDIA_LABEL } from "../shared.ts";
import { answers } from "./answers.ts";
import { markSeen, refreshInbox, seenAt, useInbox } from "./inbox.ts";

/** Tin của Hỏi Lén: câu đang chờ bạn trả lời, và trả lời cho câu bạn đã hỏi. */
export function useNotices() {
  const { items, now } = useInbox();
  const [since] = useState(seenAt); // để tô đậm tin mới
  const [error, setError] = useState("");
  useEffect(() => { refreshInbox().then((inbox) => markSeen(inbox.now), (err) => setError(messageOf(err))); }, []);
  const replied = answers.useNotices((a) => ({ track: "ask-tin", href: `/ask/${a.box}`, text: `${a.name} trả lời câu bạn hỏi: ${a.answer}` }));
  const asked = items.map((item): Notice => ({
    track: "ask-tin", href: `/ask/${item.box}`, age: now - item.at, unread: item.at > since,
    text: `Có người hỏi lén: ${item.text || MEDIA_LABEL[item.media].toLowerCase()}`,
  }));
  return { error: error || replied.error, items: [...asked, ...replied.items] };
}
