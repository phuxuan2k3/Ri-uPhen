import { useEffect, useState } from "react";
import { Link } from "wouter";
import { messageOf } from "../../../core/web/request.ts";
import { load } from "../../../core/web/storage.ts";
import { verdict } from "../shared.ts";
import { disablePush, enablePush, markSeen, pushState, refreshInbox, useInbox, type PushState } from "./inbox.ts";
import { ownedQuizzes } from "./store.ts";

function ago(ms: number): string {
  const minutes = Math.floor(ms / 60_000);
  if (minutes < 1) return "vừa xong";
  if (minutes < 60) return `${minutes} phút trước`;
  return minutes < 1440 ? `${Math.floor(minutes / 60)} giờ trước` : `${Math.floor(minutes / 1440)} ngày trước`;
}

export function Notifications() {
  const { items, now } = useInbox();
  const [mine] = useState(ownedQuizzes);
  const [seen] = useState(() => new Map<string, number>()); // giờ xem lần trước, để tô đậm tin mới
  const seenAt = (key: string) => {
    if (!seen.has(key)) seen.set(key, load<number>(`seen:${key}`, 0));
    return seen.get(key)!;
  };
  const [ready, setReady] = useState(false);
  const [error, setError] = useState("");
  const [push, setPush] = useState(pushState);
  const [pushNote, setPushNote] = useState("");

  useEffect(() => {
    refreshInbox().then((inbox) => { Object.keys(inbox.fresh).forEach(seenAt); markSeen(Object.keys(inbox.fresh), inbox.now); setReady(true); }, (err) => setError(messageOf(err)));
  }, []);
  const change = (next: Promise<PushState>) => {
    setPushNote("Chờ xíu…");
    next.then((state) => { setPush(state); setPushNote(""); }, () => setPushNote("Chưa bật được trên trình duyệt này."));
  };

  return (
    <>
      <h1>Thông báo</h1>
      {push === "off" && <button className="btn-line mt-4 w-full" onClick={() => change(enablePush())}>Báo về máy cả khi tắt app</button>}
      {push === "on" && <p className="mt-1 text-soft">Tắt app vẫn được báo. <button className="link" onClick={() => change(disablePush())}>Tắt báo về máy</button></p>}
      {push === "blocked" && <p className="mt-1 text-soft">Bạn đang chặn thông báo của trang này. Mở lại trong cài đặt trình duyệt nếu muốn được báo cả khi tắt app.</p>}
      {push === "iphone" && <p className="mt-1 text-soft">Muốn iPhone báo cả khi tắt app: bấm Chia sẻ, chọn Thêm vào MH chính, rồi mở RiêuPhen từ đó và tạo quiz.</p>}
      <p role="status">{pushNote}</p>

      {error && <p role="alert" className="mt-3 text-red">{error}</p>}
      {items.length > 0 && (
        <ul className="mt-3 space-y-2">
          {items.map((item, i) => (
            <li key={i}>
              <Link href={item.reply ? `/q/${item.quiz}` : `/manage/${item.quiz}#${mine.find((q) => q.id === item.quiz)?.token ?? ""}`}
                className={`press block rounded-xl px-4 py-3 ${item.createdAt > seenAt(item.reply ? `play:${item.quiz}` : item.quiz) ? "bg-tint-strong" : "bg-tint"}`}>
                <span className="block break-words">
                  <b className="font-semibold">{item.name}</b>{" "}
                  {item.reply
                    ? <>trả lời bạn ở câu {item.question! + 1}: {item.text}</>
                    : item.text === null
                    ? <>được {item.score}/{item.total}: {verdict(item.kind, item.score, item.total, item.name).title}</>
                    : <>cãi câu {item.question! + 1}: {item.text}</>}
                </span>
                <span className="text-sm">{ago(now - item.createdAt)}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {ready && !items.length && (
        <>
          <p className="mt-3 text-lg">{mine.length ? "Chưa có ai sập bẫy. Gửi link cho tụi nó đi." : "Chưa có gì hết. Tạo quiz rồi gửi đi, có người làm là chuông reo."}</p>
          {!mine.length && <Link href="/rieuphen" className="btn-main mt-4">Tạo quiz</Link>}
        </>
      )}
    </>
  );
}
