import { useMemo } from "react";
import type { Insight } from "../../../core/insight.ts";
import { ago } from "../../../core/time.ts";
import type { SessionRow } from "../shared.ts";
import { OS_NAME, PLACE_NAME, seconds, stopsOf } from "./analyze.ts";

/** Một phiên: bấm vào để xem lại từng bước. */
export function Trail({ row, apps }: { row: SessionRow; apps: Insight[] }) {
  const stops = useMemo(() => stopsOf(row, apps), [row, apps]);
  const { info } = row;
  const about = [
    info.width && `màn rộng ${info.width}`, info.net && `mạng ${info.net === "cham" ? "chậm" : "nhanh"}`, info.theme === "noel" && "đang bật Giáng sinh",
    info.visit > 1 ? `mở lần thứ ${info.visit}` : "mở lần đầu", info.load > 0 && `hiện trang sau ${seconds(info.load / 100)}`,
  ].filter(Boolean).join(", ");
  return (
    <li>
      <details>
        <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 py-2.5 [&::-webkit-details-marker]:hidden">
          <span className="min-w-0">
            <span className="block font-semibold text-ink">{stops.at(-1)?.screen}</span>
            <span className="block text-sm text-soft">{OS_NAME[row.os]}, {PLACE_NAME[row.place]}, {ago(Date.now() - row.startedAt)}</span>
          </span>
          <span className="shrink-0 text-right text-sm tabular-nums">{stops.length} màn<span className="block text-soft">{seconds(stops.reduce((sum, s) => sum + s.stay, 0))}</span></span>
        </summary>
        <p className="text-sm text-soft">{about[0]?.toUpperCase()}{about.slice(1)}.</p>
        <ol className="mt-2 mb-4 border-l-2 border-edge pl-4 text-sm">
          {stops.map((s, i) => (
            <li key={i} className="relative pb-3">
              <span aria-hidden className={`absolute top-1.5 -left-[21px] size-2 rounded-full ${i === stops.length - 1 ? "bg-red" : "bg-ink"}`} />
              <span className="flex justify-between gap-3"><span className="min-w-0 font-semibold text-ink">{s.screen}</span><span className="shrink-0 tabular-nums">{seconds(s.stay)}</span></span>
              {s.did.map((d, j) => <span key={j} className={`block break-words ${d.bad ? "text-red" : ""}`}>{d.text}</span>)}
            </li>
          ))}
          <li className="font-semibold text-red">Thoát ở đây</li>
        </ol>
      </details>
    </li>
  );
}
