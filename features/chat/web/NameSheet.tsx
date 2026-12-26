import { useState } from "react";
import { cleanText, NAME_MAX } from "../../../core/text.ts";
import { Shuffle } from "../../../core/web/icons.tsx";
import { nextName } from "../../../core/web/name.ts";
import { chatProblem } from "../shared.ts";
import { Sheet } from "../../../core/web/Sheet.tsx";

/** Đổi tên ngay trong phòng, khỏi phải ra ngoài rồi tìm lại link. */
export function NameSheet({ name, onClose, onSave }: { name: string; onClose: () => void; onSave: (name: string) => void }) {
  const [text, setText] = useState(name);
  const [spins, setSpins] = useState(0);
  const [error, setError] = useState("");
  return (
    <Sheet label="Đổi tên" onClose={onClose}>
      <form onSubmit={(e) => {
        e.preventDefault();
        const next = cleanText(text) || nextName();
        const problem = chatProblem(next, "Biệt danh", NAME_MAX);
        if (problem) return setError(problem);
        onSave(next);
      }}>
        <label htmlFor="chat-name" className="text-soft">Vô chợ với tên</label>
        <div className="mt-1 flex gap-2">
          <input id="chat-name" key={spins} className={`field min-h-12 min-w-0 flex-1 font-semibold ${spins ? "pop" : ""}`} value={text} maxLength={NAME_MAX} autoComplete="off" enterKeyHint="done"
            onChange={(e) => { setText(e.target.value); setError(""); }} />
          <button data-track="chat-ten-khac" type="button" aria-label="Tên khác" className="press grid size-12 shrink-0 place-items-center rounded-xl bg-tint text-ink" onClick={() => { setText(nextName()); setSpins(spins + 1); setError(""); }}>
            <span className="spin" style={{ transform: `rotate(${spins * -180}deg)` }}><Shuffle /></span>
          </button>
        </div>
        <p role="alert" className="min-h-6 text-red">{error}</p>
        <button data-track="chat-doi-ten" className="btn-main mt-1 w-full">Xong</button>
      </form>
    </Sheet>
  );
}
