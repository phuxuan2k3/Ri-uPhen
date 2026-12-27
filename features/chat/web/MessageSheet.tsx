import { ReactionPicker } from "../../../core/web/Reactions.tsx";
import { mediaLabel, nameOf, type Message } from "../shared.ts";
import { Sheet } from "../../../core/web/Sheet.tsx";

export type Action = "reply" | "report" | "block" | "del" | "kick";

/** Chạm vào một tin: thả cảm xúc, và những việc làm được với tin đó. */
export function MessageSheet({ m, mine, owner, onReact, onAction, onClose }: { m: Message; mine: boolean; owner: boolean; onReact: (r: number) => void; onAction: (action: Action) => void; onClose: () => void }) {
  const row = (action: Action, text: string, red = false) => (
    <button data-track="chat-voi-tin" className={`press block min-h-12 w-full text-left font-semibold ${red ? "text-red" : "text-ink"}`} onClick={() => onAction(action)}>{text}</button>
  );
  return (
    <Sheet label="Thả cảm xúc hoặc báo cáo" onClose={onClose}>
      <p className="truncate text-soft">{nameOf(m.who)}: {m.media ? mediaLabel(m.media) : m.text}</p>
      <ReactionPicker mine={m.mine} code="chat-tha-tim" onReact={onReact} />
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
