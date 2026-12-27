import { useEffect, useRef } from "react";
import { haptic } from "../core/web/feel.ts";
import { useNoel } from "../core/web/theme.ts";

const FLAKES = Array.from({ length: 22 }, (_, i) => ({
  left: `${(i * 37 + 11) % 100}%`,
  size: 3 + (i % 4) * 1.5,
  opacity: 0.35 + (i % 3) * 0.2,
  duration: `${9 + ((i * 5) % 8)}s`,
  delay: `${-((i * 13) % 17)}s`,
  drift: `${((i * 29) % 80) - 40}px`,
}));

/** Tuyết rơi phía sau nội dung, không cản chạm. */
export function Snow() {
  const noel = useNoel();
  const box = useRef<HTMLDivElement>(null);
  // Chạm đâu thì tuyết ở đó bắn ra. Chạm chỗ trống thì bắn to hơn và rung nhẹ
  useEffect(() => {
    if (!noel) return;
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const puff = (x: number, y: number, big: boolean) => {
      if (still) return;
      const count = big ? 18 : 10;
      for (let i = 0; i < count; i++) {
        const flake = document.createElement("span"), angle = (i / count) * 2 * Math.PI + Math.random();
        const far = big ? 55 + Math.random() * 75 : 30 + Math.random() * 45, size = big ? 7 + Math.random() * 9 : 4 + Math.random() * 5;
        flake.className = "puff";
        flake.style.cssText = `left:${x - size / 2}px;top:${y - size / 2}px;width:${size}px;height:${size}px`;
        box.current!.append(flake);
        flake.animate([{ transform: "none", opacity: 0.95 }, { transform: `translate(${Math.cos(angle) * far}px, ${Math.sin(angle) * far + 30}px) scale(0.3)`, opacity: 0 }],
          { duration: (big ? 750 : 550) + Math.random() * 250, easing: "cubic-bezier(0.2, 0.7, 0.4, 1)" }).onfinish = () => flake.remove();
      }
    };
    // Chỗ trống: đợi nhấc tay mà không xê dịch, để cuộn trang không bị rung
    let blank: { id: number; x: number; y: number } | null = null;
    const down = (e: PointerEvent) => {
      const busy = (e.target as Element).closest("button, a, input, textarea, select, label, summary, audio, dialog, [role=button], [data-card]");
      blank = busy ? null : { id: e.pointerId, x: e.clientX, y: e.clientY };
      if (busy) puff(e.clientX, e.clientY, false);
    };
    const up = (e: PointerEvent) => {
      if (blank?.id === e.pointerId && Math.hypot(e.clientX - blank.x, e.clientY - blank.y) < 10) {
        puff(e.clientX, e.clientY, true);
        haptic("tap");
      }
      blank = null;
    };
    addEventListener("pointerdown", down, { passive: true });
    addEventListener("pointerup", up, { passive: true });
    return () => { removeEventListener("pointerdown", down); removeEventListener("pointerup", up); };
  }, [noel]);
  if (!noel) return null;
  return (
    <div ref={box} aria-hidden className="pointer-events-none fixed inset-0 overflow-hidden">
      {FLAKES.map((f, i) => (
        <span key={i} className="flake" style={{ left: f.left, width: f.size, height: f.size, opacity: f.opacity, animationDuration: f.duration, animationDelay: f.delay, "--drift": f.drift } as React.CSSProperties} />
      ))}
    </div>
  );
}
