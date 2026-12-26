import { useState } from "react";
import { Link } from "wouter";
import { disablePush, enablePush, pushState, type PushState } from "../core/web/push.ts";
import { FEATURES } from "./features.ts";

/** Trang thông báo chung: nút báo về máy, rồi tới tin của từng app. */
export function Notifications() {
  const [push, setPush] = useState(pushState);
  const [note, setNote] = useState("");
  const change = (next: Promise<PushState>) => {
    setNote("Chờ xíu…");
    next.then((state) => { setPush(state); setNote(""); }, () => setNote("Chưa bật được trên trình duyệt này."));
  };
  return (
    <>
      <h1>Thông báo</h1>
      {push === "off" && <button data-track="bat-bao" className="btn-line mt-4 w-full" onClick={() => change(enablePush())}>Báo về máy cả khi tắt app</button>}
      {push === "on" && <p className="mt-1 text-soft">Tắt app vẫn được báo. <button data-track="bat-bao" className="link" onClick={() => change(disablePush())}>Tắt báo về máy</button></p>}
      {push === "blocked" && <p className="mt-1 text-soft">Bạn đang chặn thông báo của trang này. Mở lại trong cài đặt trình duyệt nếu muốn được báo cả khi tắt app.</p>}
      {push === "iphone" && <p className="mt-1 text-soft">Muốn iPhone báo cả khi tắt app: bấm Chia sẻ, chọn Thêm vào MH chính, rồi mở RiêuPhen từ đó.</p>}
      <p role="status">{note}</p>
      {/* Chỗ trống chỉ hiện khi không app nào có tin */}
      <div className="peer">{FEATURES.map(({ name, Notices }) => Notices && <Notices key={name} />)}</div>
      <div className="hidden peer-empty:block">
        <p className="mt-3 text-lg">Chưa có gì hết. Rủ tụi nó vào, có biến là chuông reo.</p>
        <Link href="/" className="btn-main mt-4">Về màn hình chính</Link>
      </div>
    </>
  );
}
