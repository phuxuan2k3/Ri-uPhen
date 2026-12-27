import { useEffect, useState, type RefObject } from "react";
import { createPortal } from "react-dom";
import { pushState } from "../core/web/push.ts";
import { load, save } from "../core/web/storage.ts";

/** Lần đầu vào trang Thông báo: làm tối cả màn hình, chỉ cách bật báo bằng hình. Chạm đâu cũng tắt. */
export function PushIntro({ target }: { target: RefObject<HTMLDivElement | null> }) {
  const [state] = useState(pushState);
  const [box, setBox] = useState<DOMRect | null>(null);
  const [closed, setClosed] = useState(false);
  useEffect(() => {
    // Trình duyệt chạy bằng máy thì không hiện, kẻo che mất bài thử của các app khác
    if (navigator.webdriver || load("push:intro", false) || (state !== "off" && state !== "iphone")) return;
    window.scrollTo(0, 0);
    // Đợi trang trượt vào xong mới đo, đo sớm thì khung sáng lệch
    const timer = window.setTimeout(() => setBox(target.current?.getBoundingClientRect() ?? null), 450);
    return () => clearTimeout(timer);
  }, [state, target]);
  if (closed || !box?.height) return null;

  const close = () => { save("push:intro", true); setClosed(true); };
  // Android chừa đúng nút cần bấm. iPhone chưa có nút nào để chỉ nên che kín, chỉ còn 3 bước
  const spot = state === "off";
  return createPortal(
    <button type="button" data-track="bat-bao-huong-dan" aria-label="Đã hiểu cách bật thông báo" autoFocus onClick={close}
      className={`fixed inset-0 z-50 block size-full cursor-default text-center text-white outline-none ${spot ? "" : "bg-black/95"}`}>
      {spot && <span aria-hidden className="absolute rounded-xl" style={{ top: box.top - 6, left: box.left - 6, width: box.width + 12, height: box.height + 12, boxShadow: "0 0 0 200vmax rgb(0 0 0 / 0.95)" }} />}
      <span className={`absolute inset-x-4 mx-auto block max-w-sm ${spot ? "" : "top-1/2 -translate-y-1/2"}`} style={spot ? { top: box.bottom + 20 } : undefined}>
        {spot ? <Banner /> : <IphoneSteps />}
        <span className="mt-6 block text-sm opacity-80">Chạm đâu cũng được để đóng</span>
      </span>
    </button>,
    document.body,
  );
}

const Step = ({ text, children }: { text: string; children: React.ReactNode }) => (
  <span className="flex flex-1 flex-col items-center gap-2">
    <span className="grid size-16 place-items-center rounded-2xl bg-white/15">
      <svg viewBox="0 0 24 24" aria-hidden className="size-9" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">{children}</svg>
    </span>
    <span className="text-sm leading-tight">{text}</span>
  </span>
);

const IphoneSteps = () => (
  <>
    <span className="block text-lg font-bold">iPhone thì làm 3 bước này</span>
    <span className="mt-3 flex gap-2">
      <Step text="1. Bấm Chia sẻ"><path d="M12 15V3M8 6.5 12 3l4 3.5M7 10H5v11h14V10h-2" /></Step>
      <Step text="2. Thêm vào MH chính"><rect x="4" y="4" width="16" height="16" rx="4" /><path d="M12 8v8M8 12h8" /></Step>
      <Step text="3. Mở từ icon mới rồi bật"><path d="M6 10a6 6 0 0 1 12 0c0 5 2 6.5 2 6.5H4S6 15 6 10M10 20a2.2 2.2 0 0 0 4 0" /></Step>
    </span>
  </>
);

const Banner = () => (
  <>
    <span className="block text-lg font-bold">Bấm nút đó, rồi chọn Cho phép</span>
    <span className="mx-auto mt-3 flex items-center gap-3 rounded-2xl bg-white p-3 text-left text-black shadow-lg">
      <img src="/icon-192.png" alt="" className="size-11 rounded-xl" />
      <span className="min-w-0"><span className="block font-bold">Rieuphen</span><span className="block text-sm">Có đứa vừa đụng tới bạn, vào coi</span></span>
    </span>
    <span className="mt-2 block text-sm">Tắt app rồi vẫn được báo như vầy.</span>
  </>
);
