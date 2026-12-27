import { useEffect, useState } from "react";
import { Link } from "wouter";
import { ago } from "../../../core/time.ts";
import { messageOf } from "../../../core/web/request.ts";
import { MEDIA_LABEL } from "../shared.ts";
import { markSeen, refreshInbox, seenAt, useInbox } from "./inbox.ts";

/** Tin của Hỏi Lén: câu đang chờ bạn trả lời. */
export function Notices() {
  const { items, now } = useInbox();
  const [since] = useState(seenAt); // để tô đậm tin mới
  const [error, setError] = useState("");
  useEffect(() => { refreshInbox().then((inbox) => markSeen(inbox.now), (err) => setError(messageOf(err))); }, []);
  return (
    <>
      {error && <p role="alert" className="mt-3 text-red">{error}</p>}
      {items.length > 0 && (
        <ul className="mt-3 space-y-2">
          {items.map((item, i) => (
            <li key={i}>
              <Link data-track="ask-tin" href={`/ask/${item.box}`} className={`press block rounded-xl px-4 py-3 ${item.at > since ? "bg-tint-strong" : "bg-tint"}`}>
                <span className="block break-words">Có người hỏi lén: {item.text || MEDIA_LABEL[item.media].toLowerCase()}</span>
                <span className="text-sm">{ago(now - item.at)}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
