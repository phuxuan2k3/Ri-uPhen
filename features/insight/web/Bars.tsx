import { useState } from "react";
import { MILESTONES } from "../content/rules.ts";

const short = (day: string) => day.split("-").reverse().slice(0, 2).join("/");

/** Cột theo ngày. Chạm hoặc rê để đọc từng ngày; vạch đứt là ngày có sửa. null là ngày không có số. */
export function Bars({ points, format }: { points: { day: string; value: number | null }[]; format: (value: number) => string }) {
  const [at, setAt] = useState(points.length - 1);
  const top = Math.max(...points.map((p) => p.value ?? 0));
  const now = points[at]!, fixed = MILESTONES.filter((m) => m.day === now.day);
  const move = (x: number, box: DOMRect) => setAt(Math.max(0, Math.min(points.length - 1, Math.floor(((x - box.left) / box.width) * points.length))));
  if (!points.some((p) => p.value !== null)) return <p className="mt-1 text-sm text-soft">Chưa có ngày nào có số.</p>;
  return (
    <figure className="mt-1">
      <p className="min-h-6 text-sm" aria-live="polite">
        <b className="font-semibold text-ink">{short(now.day)}</b>: {now.value === null ? "không có phiên nào" : format(now.value)}{fixed.map((m) => `. Mốc: ${m.what}`)}
      </p>
      <div role="slider" tabIndex={0} aria-label="Chọn ngày để xem" aria-valuemin={0} aria-valuemax={points.length - 1} aria-valuenow={at} aria-valuetext={`${short(now.day)}: ${now.value === null ? "không có" : format(now.value)}`}
        className="relative flex h-28 cursor-pointer touch-pan-y items-end gap-0.5 border-b border-edge pt-3"
        onPointerDown={(e) => move(e.clientX, e.currentTarget.getBoundingClientRect())}
        onPointerMove={(e) => move(e.clientX, e.currentTarget.getBoundingClientRect())}
        onKeyDown={(e) => { const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (d) { e.preventDefault(); setAt(Math.max(0, Math.min(points.length - 1, at + d))); } }}>
        {points.map((p, i) => (
          <span key={p.day} className="relative flex h-full flex-1 items-end">
            {MILESTONES.some((m) => m.day === p.day) && <span className="absolute -top-3 bottom-0 left-1/2 border-l-2 border-dashed border-red" />}
            {p.value !== null && <span className={`relative w-full rounded-t ${i === at ? "bg-ink" : "bg-soft opacity-60"}`} style={{ height: `${Math.max(2, top ? (p.value / top) * 100 : 0)}%` }} />}
          </span>
        ))}
      </div>
      <figcaption className="flex justify-between text-xs text-soft"><span>{short(points[0]!.day)}</span><span>cao nhất {format(top)}</span><span>{short(points.at(-1)!.day)}</span></figcaption>
    </figure>
  );
}
