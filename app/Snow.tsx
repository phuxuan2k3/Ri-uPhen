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
  if (!useNoel()) return null;
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 overflow-hidden">
      {FLAKES.map((f, i) => (
        <span key={i} className="flake" style={{ left: f.left, width: f.size, height: f.size, opacity: f.opacity, animationDuration: f.duration, animationDelay: f.delay, "--drift": f.drift } as React.CSSProperties} />
      ))}
    </div>
  );
}
