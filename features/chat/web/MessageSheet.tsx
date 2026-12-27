import { Crab } from "../../../core/web/icons.tsx";
import { mediaLabel, nameOf, REACTIONS, type Message } from "../shared.ts";
import { Sheet } from "../../../core/web/Sheet.tsx";

export type Action = "reply" | "report" | "block" | "del" | "kick";

export const Reaction = ({ r }: { r: number }) => (REACTIONS[r]!.emoji ? <>{REACTIONS[r]!.emoji}</> : <span className="inline-block size-[1.25em] align-[-0.25em]"><Crab /></span>);

/** Chạm vào một tin: thả cảm xúc, và những việc làm được với tin đó. */
export function MessageSheet({ m, mine, owner, onReact, onAction, onClose }: { m: Message; mine: boolean; owner: boolean; onReact: (r: number) => void; onAction: (action: Action) => void; onClose: () => void }) {
  const row = (action: Action, text: string, red = false) => (
    <button data-track="chat-voi-tin" className={`press block min-h-12 w-full text-left font-semibold ${red ? "text-red" : "text-ink"}`} onClick={() => onAction(action)}>{text}</button>
  );
  return (
    <Sheet label="Thả cảm xúc hoặc báo cáo" onClose={onClose}>
      <p className="truncate text-soft">{nameOf(m.who)}: {m.media ? mediaLabel(m.media) : m.text}</p>
      <div className="mt-2 flex justify-between gap-1">
        {REACTIONS.map((x, r) => (
          <button data-track="chat-tha-tim" key={x.label} aria-label={x.label} aria-pressed={m.mine === r} data-haptic="strong" onClick={() => onReact(m.mine === r ? -1 : r)}
            className={`press grid aspect-square max-h-16 min-h-13 flex-1 place-items-center rounded-xl text-3xl ${m.mine === r ? "bg-tint-strong" : "bg-tint"}`}>
            <span aria-hidden><Reaction r={r} /></span>
          </button>
        ))}
      </div>
      {(!mine || owner) && (
        <div className="mt-3 divide-y divide-line border-t border-line">
          {!mine && row("reply", "Trả lời")}
          {owner && row("del", "Xóa tin này", true)}
          {owner && !mine && row("kick", `Mời ${nameOf(m.who)} ra khỏi phòng`, true)}
          {!mine && row("report", "Báo cáo tin này")}
          {!mine && row("block", `Chặn ${nameOf(m.who)} trên máy mình`)}
        </div>
      )}
    </Sheet>
  );
}
