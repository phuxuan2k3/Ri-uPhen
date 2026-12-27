import { useEffect, useState } from "react";
import type { Notice } from "../../../core/web/feature.ts";
import { messageOf } from "../../../core/web/request.ts";
import { load } from "../../../core/web/storage.ts";
import { verdict } from "../shared.ts";
import { markSeen, refreshInbox, useInbox } from "./inbox.ts";
import { ownedQuizzes } from "./store.ts";

/** Tin của quiz: ai vừa làm, ai bình luận, chủ quiz trả lời. */
export function useNotices() {
  const { items, now } = useInbox();
  const [mine] = useState(ownedQuizzes);
  const [seen] = useState(() => new Map<string, number>()); // giờ xem lần trước, để tô đậm tin mới
  const seenAt = (key: string) => {
    if (!seen.has(key)) seen.set(key, load<number>(`seen:${key}`, 0));
    return seen.get(key)!;
  };
  const [error, setError] = useState("");

  useEffect(() => {
    refreshInbox().then((inbox) => { Object.keys(inbox.fresh).forEach(seenAt); markSeen(Object.keys(inbox.fresh), inbox.now); }, (err) => setError(messageOf(err)));
  }, []);
  return {
    error,
    items: items.map((item): Notice => ({
      track: "quiz-tin", age: now - item.createdAt,
      href: item.reply ? `/q/${item.quiz}` : `/manage/${item.quiz}#${mine.find((q) => q.id === item.quiz)?.token ?? ""}`,
      unread: item.createdAt > seenAt(item.reply ? `play:${item.quiz}` : item.quiz),
      text: (
        <>
          <b className="font-semibold">{item.name}</b>{" "}
          {item.reply
            ? <>trả lời bạn ở câu {item.question! + 1}: {item.text}</>
            : item.text === null
            ? <>được {item.score}/{item.total}: {verdict(item.kind, item.score, item.total, item.name).title}</>
            : <>cãi câu {item.question! + 1}: {item.text}</>}
        </>
      ),
    })),
  };
}
