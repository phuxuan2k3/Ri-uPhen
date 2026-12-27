import { useState } from "react";
import { haptic } from "../../../core/web/feel.ts";
import { messageOf, request } from "../../../core/web/request.ts";
import { ago } from "../../../core/time.ts";
import { LIMITS, parseAnswer, type Question } from "../shared.ts";
import { Media } from "./Media.tsx";

const Asked = ({ q, now, token }: { q: Question; now: number; token: string }) => (
  <>
    {q.text && <p className="text-lg font-semibold break-words text-ink">{q.text}</p>}
    {q.media && <Media id={q.id} kind={q.media} token={token} />}
    <p className="mt-1 text-sm text-soft">{ago(now - q.createdAt)}{q.hidden && ", đã bị báo cáo nên người khác không thấy"}</p>
  </>
);

/** Câu trong hộp của mình: trả lời, sửa, xóa, chặn. */
export function OwnerCard({ q, now, token, onChange }: { q: Question; now: number; token: string; onChange: () => void }) {
  const [editing, setEditing] = useState(q.answer === null);
  const [answer, setAnswer] = useState(q.answer ?? "");
  const [sure, setSure] = useState<"" | "del" | "block">("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function run(work: () => Promise<unknown>) {
    setBusy(true);
    setError("");
    try {
      await work();
      haptic("success");
      onChange();
    } catch (err) {
      setError(messageOf(err));
      haptic("error");
    }
    setBusy(false);
  }
  function reply() {
    const parsed = parseAnswer(answer);
    if ("problem" in parsed) return setError(parsed.problem.message);
    void run(async () => {
      await request("PUT", `/ask/questions/${q.id}/answer`, { data: { answer: parsed.text }, token });
      setEditing(false);
    });
  }
  /** Xóa và chặn phải bấm hai lần. */
  const twice = (what: "del" | "block", work: () => Promise<unknown>) => (sure === what ? void run(work) : setSure(what));

  return (
    <li className="sheet">
      <Asked q={q} now={now} token={token} />
      {editing ? (
        <form className="mt-3" onSubmit={(e) => { e.preventDefault(); if (!busy) reply(); }}>
          <textarea aria-label="Câu trả lời" rows={2} className="field resize-none" value={answer} maxLength={LIMITS.answer} placeholder="Trả lời đi..." onChange={(e) => { setAnswer(e.target.value); setError(""); }} />
          <button data-track="ask-tra-loi" className="btn-main mt-2 w-full" disabled={busy}>Trả lời</button>
        </form>
      ) : <p className="mt-3 border-l-4 border-brand pl-3 break-words">{q.answer}</p>}
      <p role="alert" className="text-red">{error}</p>
      <div className="flex flex-wrap gap-x-6">
        {!editing && <button data-track="ask-sua" className="link" onClick={() => setEditing(true)}>Sửa</button>}
        <button data-track="ask-xoa" className="link" disabled={busy} onClick={() => twice("del", () => request("DELETE", `/ask/questions/${q.id}`, { token }))}>{sure === "del" ? "Bấm lần nữa là xóa" : "Xóa"}</button>
        <button data-track="ask-chan" className="link" disabled={busy} onClick={() => twice("block", () => request("POST", `/ask/questions/${q.id}/block`, { token }))}>{sure === "block" ? "Bấm lần nữa là chặn" : "Chặn người này"}</button>
      </div>
    </li>
  );
}

/** Câu đã trả lời, ai có link cũng đọc. */
export function PublicCard({ q, now, token, host }: { q: Question; now: number; token: string; host: string }) {
  const [reported, setReported] = useState(false);
  return (
    <li className="sheet">
      <Asked q={q} now={now} token={token} />
      <p className="mt-3 border-l-4 border-brand pl-3 break-words"><b className="font-semibold text-ink">{host}:</b> {q.answer}</p>
      <button data-track="ask-bao-cao" className="link text-sm" disabled={reported}
        onClick={() => request("POST", `/ask/questions/${q.id}/report`, { token }).then(() => setReported(true), () => { /* bấm lại được */ })}>{reported ? "Đã báo cáo" : "Báo cáo"}</button>
    </li>
  );
}
