import { useState, type ReactNode } from "react";
import { haptic } from "../../../core/web/feel.ts";
import { messageOf } from "../../../core/web/request.ts";
import { LIMITS, parseComment } from "../shared.ts";

/** Ô viết bình luận hoặc câu trả lời. onSend ném lỗi thì ô vẫn mở để gửi lại. */
export function CommentForm(props: { label: string; placeholder: string; initial?: string; button: string; onSend: (text: string) => Promise<void> }) {
  const [text, setText] = useState(props.initial ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  return (
    <form className="mt-2" onSubmit={async (e) => {
      e.preventDefault();
      const parsed = parseComment(text);
      if ("problem" in parsed) return setError(parsed.problem.message);
      setBusy(true);
      setError("");
      try {
        await props.onSend(parsed.text);
        haptic("success");
      } catch (err) {
        setError(messageOf(err));
        setBusy(false);
      }
    }}>
      <CommentBar autoFocus label={props.label} placeholder={props.placeholder} value={text} onChange={setText}>
        <button data-track="quiz-gui-binh-luan" className="press min-h-11 shrink-0 px-4 font-semibold disabled:opacity-50" aria-label={props.button} disabled={busy || !text.trim()}>{busy ? "Đang gửi" : "Gửi"}</button>
      </CommentBar>
      <p role="alert" className="mt-1 text-red">{error}</p>
    </form>
  );
}

/** Thanh bình luận tròn, nền xám, không viền. */
export function CommentBar(props: { label: string; placeholder?: string; maxLength?: number; value: string; onChange: (text: string) => void; className?: string; disabled?: boolean; autoFocus?: boolean; children?: ReactNode }) {
  return (
    <div className={`flex items-center rounded-full bg-tint focus-within:outline-2 focus-within:outline-text ${props.className ?? ""}`}>
      <input autoFocus={props.autoFocus} className="min-h-12 min-w-0 flex-1 bg-transparent px-5 text-base outline-none placeholder:text-soft" value={props.value} maxLength={props.maxLength ?? LIMITS.comment}
        disabled={props.disabled} aria-label={props.label} placeholder={props.placeholder ?? "Bình luận..."} enterKeyHint={props.children ? "send" : "done"} autoComplete="off"
        onKeyDown={(e) => { if (e.key === "Enter" && !props.children) e.currentTarget.blur(); }}
        onChange={(e) => props.onChange(e.target.value)} />
      {props.children}
    </div>
  );
}
