import { useEffect, useState } from "react";
import { Link } from "wouter";
import { ago } from "../../../core/time.ts";
import { messageOf } from "../../../core/web/request.ts";
import { ANSWER_LABEL } from "../shared.ts";
import { markSeen, refreshInbox, seenAt, useInbox } from "./inbox.ts";

/** Tin của Chốt kèo: ai vừa trả lời kèo mình tạo. */
export function Notices() {
  const { items, now } = useInbox();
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
  return (
    <>
      {error && <p role="alert" className="mt-3 text-red">{error}</p>}
      {items.length > 0 && (
        <ul className="mt-3 space-y-2">
          {items.map((item, i) => (
            <li key={i}>
              <Link data-track="plan-tin" href={`/plan/${item.plan}`} className={`press block rounded-xl px-4 py-3 ${item.at > lastSeen(item.plan) ? "bg-tint-strong" : "bg-tint"}`}>
                <span className="block break-words">
                  <b className="font-semibold">{item.name}</b> chọn {ANSWER_LABEL[item.answer]} ở kèo {item.title}{item.reason && `: ${item.reason}`}
                </span>
                <span className="text-sm">{ago(now - item.at)}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
