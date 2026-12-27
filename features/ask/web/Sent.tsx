import { useEffect } from "react";
import { createPortal } from "react-dom";
import { Link } from "wouter";
import { haptic } from "../../../core/web/feel.ts";
import { Crab } from "../../../core/web/icons.tsx";

/** Gửi xong: thư bay đi, cua ăn mừng. Chạm đâu cũng đóng, không chạm thì tự đóng. */
export function Sent({ to, onClose }: { to: string; onClose: () => void }) {
  useEffect(() => {
    const buzz = setTimeout(() => haptic("success"), 600); // rung đúng lúc thư bay mất
    const timer = setTimeout(onClose, 4000);
    return () => { clearTimeout(buzz); clearTimeout(timer); };
  }, [onClose]);
  return createPortal(
    <div className="sent fixed inset-0 z-50 flex flex-col items-center justify-center overflow-hidden bg-paper px-6 text-center" onClick={onClose}>
      <span aria-hidden className="sent-letter absolute">
        <svg viewBox="0 0 64 64" className="size-28" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round">
          <path className="fill-surface" d="M8 16h48v32H8z" /><path d="m8 18 24 18 24-18" />
        </svg>
      </span>
      {Array.from({ length: 12 }, (_, i) => <i key={i} aria-hidden className="sent-spark" style={{ "--a": `${i * 30}deg`, "--d": `${(i % 3) * 0.06}s` } as React.CSSProperties} />)}
      <span className="sent-rise size-32"><Crab mood="cool" /></span>
      <p role="status" className="sent-rise mt-3 text-2xl font-bold text-ink">Gửi rồi. Chờ trả lời nha.</p>
      <p className="sent-rise mt-2 break-words text-soft">{to} nhận được câu hỏi, không biết là bạn đâu.</p>
      <div className="sent-rise mt-6 flex w-full max-w-xs flex-col gap-2" onClick={(e) => e.stopPropagation()}>
        <button type="button" data-track="ask-hoi-nua" className="btn-main" onClick={onClose}>Hỏi câu nữa</button>
        <Link data-track="ask-tao-rieng" href="/ask" className="btn-line">Tôi cũng muốn được hỏi</Link>
      </div>
    </div>,
    document.body,
  );
}
