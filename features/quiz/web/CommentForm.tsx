import { useState } from "react";
import { CommentBar } from "../../../core/web/CommentBar.tsx";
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
      <CommentBar autoFocus maxLength={LIMITS.comment} label={props.label} placeholder={props.placeholder} value={text} onChange={setText}>
        <button data-track="quiz-gui-binh-luan" className="press min-h-11 shrink-0 px-4 font-semibold disabled:opacity-50" aria-label={props.button} disabled={busy || !text.trim()}>{busy ? "Đang gửi" : "Gửi"}</button>
      </CommentBar>
      <p role="alert" className="mt-1 text-red">{error}</p>
    </form>
  );
}
