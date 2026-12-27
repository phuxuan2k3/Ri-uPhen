import { useRef } from "react";
import { Link } from "wouter";
import { ago } from "../core/time.ts";
import { PushToggle } from "../core/web/PushToggle.tsx";
import { FEATURES } from "./features.ts";
import { PushIntro } from "./PushIntro.tsx";

/** Trang thông báo chung: nút báo về máy, rồi tới tin của mọi app, mới nhất trước. */
export function Notifications() {
  // FEATURES không đổi nên thứ tự gọi hook luôn như nhau
  const lists = FEATURES.flatMap(({ useNotices }) => (useNotices ? [useNotices()] : []));
  const items = lists.flatMap((l) => l.items).sort((a, b) => a.age - b.age); // mới nhất trên cùng
  const guide = useRef<HTMLDivElement>(null);
  return (
    <>
      <h1>Thông báo</h1>
      <div ref={guide}>
        <PushToggle label="Báo về máy cả khi tắt app" iphone="Muốn iPhone báo cả khi tắt app: bấm Chia sẻ, chọn Thêm vào MH chính, rồi mở Rieuphen từ đó." />
      </div>
      <PushIntro target={guide} />
      {lists.map(({ error }, i) => error && <p key={i} role="alert" className="mt-3 text-red">{error}</p>)}
      {items.length > 0 ? (
        <ul className="mt-3 space-y-2">
          {items.map((item, i) => (
            <li key={i}>
              <Link data-track={item.track} href={item.href} className={`press block rounded-xl px-4 py-3 ${item.unread ? "bg-tint-strong" : "bg-tint"}`}>
                <span className="block break-words">{item.text}</span>
                <span className="text-sm">{ago(item.age)}</span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <>
          <p className="mt-3 text-lg">Chưa có gì hết. Rủ tụi nó vào, có biến là chuông reo.</p>
          <Link href="/" className="btn-main mt-4">Về màn hình chính</Link>
        </>
      )}
    </>
  );
}
