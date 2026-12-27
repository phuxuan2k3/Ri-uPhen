import { useRef, type ReactNode } from "react";
import { haptic, hapticOnRelease } from "./feel.ts";

const FAR = 56; // kéo quá chừng này thì thả ra là trả lời
const EDGE = 24; // sát mép phải để cho cử chỉ của máy

/** Vuốt một tin sang trái để trả lời, như Messenger. Vuốt sang phải vẫn là lùi trang. */
export function SwipeReply({ onReply, className, children }: { onReply?: () => void; className?: string; children: ReactNode }) {
  const row = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number; dx: number; on: boolean } | null>(null);
  const place = (x: number, animate: boolean) => {
    const el = row.current!;
    el.style.animation = "none";
    el.style.transition = animate ? "transform 0.18s ease-out" : "none";
    el.style.transform = x ? `translateX(${x}px)` : "";
  };
  const end = (cancelled: boolean) => {
    const d = drag.current;
    drag.current = null;
    if (!d?.on) return;
    place(0, true);
    if (!cancelled && d.dx <= -FAR) { hapticOnRelease(); onReply?.(); }
  };
  return (
    <div ref={row} className={className}
      onTouchStart={(e) => { const t = e.touches[0]!; drag.current = onReply && e.touches.length === 1 && t.clientX < innerWidth - EDGE ? { x: t.clientX, y: t.clientY, dx: 0, on: false } : null; }}
      onTouchMove={(e) => {
        const d = drag.current, t = e.touches[0]!;
        if (!d) return;
        const dx = t.clientX - d.x, dy = Math.abs(t.clientY - d.y);
        if (!d.on) {
          if (Math.max(Math.abs(dx), dy) < 10) return;
          if (dx >= 0 || -dx < dy * 1.2) { drag.current = null; return; } // cuộn dọc hoặc đang lùi trang
          d.on = true;
        }
        const pull = Math.max(-80, Math.min(0, dx));
        if (pull <= -FAR && d.dx > -FAR) haptic("strong");
        d.dx = pull;
        place(pull, false);
      }}
      onTouchEnd={() => end(false)} onTouchCancel={() => end(true)}>
      {children}
    </div>
  );
}

/** Đoạn tin được trả lời, nằm ngay trên tin trả lời. */
export const Quote = ({ name, text, className = "" }: { name: string; text: string; className?: string }) => (
  <p className={`-mb-1 max-w-[82%] rounded-xl border border-line bg-surface px-3 pt-1 pb-2 text-sm text-soft ${className}`}>
    <span className="block truncate font-semibold">↩ {name}</span>
    <span className="line-clamp-2 [overflow-wrap:anywhere]">{text}</span>
  </p>
);

/** Thanh trên ô nhập: đang trả lời tin nào. */
export function ReplyBar({ name, text, code, onCancel }: { name: string; text: string; code: string; onCancel: () => void }) {
  return (
    <div className="mb-2 flex items-center gap-2 border-l-4 border-brand pl-3">
      <p className="min-w-0 flex-1 text-sm"><span className="block truncate font-semibold">Đang trả lời {name}</span><span className="block truncate text-soft">{text}</span></p>
      <button type="button" data-track={code} aria-label="Thôi trả lời" className="press size-11 shrink-0 rounded-full bg-tint text-xl text-ink" onMouseDown={(e) => e.preventDefault()} onClick={onCancel}>×</button>
    </div>
  );
}
