import { useEffect, useRef } from "react";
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
  // Chạm đâu thì tuyết ở đó bắn ra
  useEffect(() => {
    if (!noel || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const burst = (e: PointerEvent) => {
      for (let i = 0; i < 10; i++) {
        const flake = document.createElement("span"), angle = (i / 10) * 2 * Math.PI + Math.random(), far = 30 + Math.random() * 45, size = 4 + Math.random() * 5;
        flake.className = "puff";
        flake.style.cssText = `left:${e.clientX - size / 2}px;top:${e.clientY - size / 2}px;width:${size}px;height:${size}px`;
        box.current!.append(flake);
        flake.animate([{ transform: "none", opacity: 0.95 }, { transform: `translate(${Math.cos(angle) * far}px, ${Math.sin(angle) * far + 30}px) scale(0.3)`, opacity: 0 }],
          { duration: 550 + Math.random() * 250, easing: "cubic-bezier(0.2, 0.7, 0.4, 1)" }).onfinish = () => flake.remove();
      }
    };
    addEventListener("pointerdown", burst, { passive: true });
    return () => removeEventListener("pointerdown", burst);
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
