import { useRef } from "react";
import { REACTIONS, reactsLabel, type Reactor } from "../reactions.ts";
import { haptic, hapticOnRelease } from "./feel.ts";
import { Crab } from "./icons.tsx";
import { Sheet } from "./Sheet.tsx";

export const Reaction = ({ r }: { r: number }) => (REACTIONS[r]!.emoji ? <>{REACTIONS[r]!.emoji}</> : <span className="inline-block size-[1.25em] align-[-0.25em]"><Crab /></span>);

/** Hàng năm cảm xúc để chọn. Chọn lại cái đang thả là gỡ. */
export function ReactionPicker({ mine, code, onReact }: { mine: number; code: string; onReact: (r: number) => void }) {
  return (
    <div className="mt-2 flex justify-between gap-1">
      {REACTIONS.map((x, r) => (
        <button data-track={code} type="button" key={x.label} aria-label={x.label} aria-pressed={mine === r} data-haptic="strong" onClick={() => onReact(mine === r ? -1 : r)}
          className={`press grid aspect-square max-h-16 min-h-13 flex-1 place-items-center rounded-xl text-3xl ${mine === r ? "bg-tint-strong" : "bg-tint"}`}>
          <span aria-hidden><Reaction r={r} /></span>
        </button>
      ))}
    </div>
  );
}

/** Các cảm xúc dưới một tin, như Messenger: chạm là thả theo (chạm lại là gỡ), nhấn giữ là xem ai thả. */
export function ReactionChips({ reacts, mine, code, className = "", onReact, onWho }: { reacts: number[]; mine: number; code: string; className?: string; onReact: (r: number) => void; onWho: () => void }) {
  const hold = useRef({ timer: 0, held: false });
  const stop = () => clearTimeout(hold.current.timer);
  if (!reacts.some(Boolean)) return null;
  return (
    <div role="group" aria-label={reactsLabel(reacts)} className={`pop relative z-1 -mt-1.5 flex ${className}`}>
      {REACTIONS.map((x, r) => (reacts[r] ? (
        <button data-track={code} type="button" key={x.label} aria-label={`${x.label}: ${reacts[r]}`} aria-pressed={mine === r}
          className="press flex min-h-11 min-w-11 touch-manipulation select-none items-start justify-center px-0.5 [-webkit-touch-callout:none]"
          onPointerDown={() => { hold.current.held = false; stop(); hold.current.timer = window.setTimeout(() => { hold.current.held = true; haptic("success"); onWho(); }, 450); }}
          onPointerUp={stop} onPointerLeave={stop} onPointerCancel={stop} onTouchEnd={() => { if (hold.current.held) hapticOnRelease(); }} onContextMenu={(e) => e.preventDefault()}
          onClick={() => { if (!hold.current.held) onReact(mine === r ? -1 : r); }}>
          <span className={`rounded-full border bg-surface px-2 text-sm leading-6 ${mine === r ? "border-brand font-bold" : "border-line"}`}><span aria-hidden><Reaction r={r} /> {reacts[r]}</span></span>
        </button>
      ) : null))}
    </div>
  );
}

/** Danh sách ai đã thả. null là đang hỏi máy chủ. */
export function ReactorSheet({ list, onClose }: { list: Reactor[] | null; onClose: () => void }) {
  return (
    <Sheet label="Ai đã thả cảm xúc" onClose={onClose}>
      <h2>Ai đã thả</h2>
      {!list ? <p role="status" className="py-3">Đang xem…</p> : !list.length ? <p className="py-3 text-soft">Không còn ai.</p> : (
        <ul className="mt-1 divide-y divide-line">
          {list.map((p, i) => (
            <li key={i} className="flex min-h-12 items-center justify-between gap-3">
              <span className="min-w-0 truncate font-semibold">{p.name}</span>
              <span className="text-2xl" role="img" aria-label={REACTIONS[p.r]!.label}><Reaction r={p.r} /></span>
            </li>
          ))}
        </ul>
      )}
    </Sheet>
  );
}
