import { useState } from "react";
import { disablePush, enablePush, pushState, type PushState } from "./push.ts";

/** Bật, tắt báo về máy. iphone là câu chỉ cách bật khi iPhone chưa thêm app vào màn hình chính. */
export function PushToggle({ label, iphone }: { label: string; iphone: string }) {
  const [push, setPush] = useState(pushState);
  const [note, setNote] = useState("");
  const change = (next: Promise<PushState>) => {
    setNote("Chờ xíu…");
    next.then((state) => { setPush(state); setNote(""); }, () => setNote("Chưa bật được trên trình duyệt này."));
  };
  return (
    <>
      {push === "off" && <button data-track="bat-bao" className="btn-line mt-4 w-full" onClick={() => change(enablePush())}>{label}</button>}
      {push === "on" && <p className="mt-1 text-soft">Tắt app vẫn được báo. <button data-track="bat-bao" className="link" onClick={() => change(disablePush())}>Tắt báo về máy</button></p>}
      {push === "blocked" && <p className="mt-1 text-soft">Bạn đang chặn thông báo của trang này. Mở lại trong cài đặt trình duyệt nếu muốn được báo cả khi tắt app.</p>}
      {push === "iphone" && <p className="mt-1 text-soft">{iphone}</p>}
      <p role="status">{note}</p>
    </>
  );
}
