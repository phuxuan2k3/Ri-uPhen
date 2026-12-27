import { useEffect, useState } from "react";
import { Link } from "wouter";
import { ago } from "../time.ts";
import { messageOf } from "./request.ts";

export interface Notice { href: string; text: string; at: number }

/** Phần tin của một app trong trang Thông báo. refresh trả giờ máy chủ, markSeen ghi là đã xem tới đó. */
export function NoticeList({ items, track, seenAt, refresh, markSeen }: { items: Notice[]; track: string; seenAt: () => number; refresh: () => Promise<number>; markSeen: (now: number) => void }) {
  const [since] = useState(seenAt); // để tô đậm tin mới
  const [now, setNow] = useState(0);
  const [error, setError] = useState("");
  useEffect(() => { refresh().then((at) => { setNow(at); markSeen(at); }, (err) => setError(messageOf(err))); }, []);
  return (
    <>
      {error && <p role="alert" className="mt-3 text-red">{error}</p>}
      {items.length > 0 && (
        <ul className="mt-3 space-y-2">
          {items.map((item, i) => (
            <li key={i}>
              <Link data-track={track} href={item.href} className={`press block rounded-xl px-4 py-3 ${item.at > since ? "bg-tint-strong" : "bg-tint"}`}>
                <span className="block break-words">{item.text}</span>
                <span className="text-sm">{ago((now || item.at) - item.at)}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
