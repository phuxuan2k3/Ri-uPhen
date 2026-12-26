import { useRef } from "react";
import { NAME_MAX, parseName } from "../../../core/text.ts";
import { Crab } from "../../../core/web/icons.tsx";
import { ANSWER_LABEL, ANSWERS, REASONS, vnLabel, type Answer, type PlanView } from "../shared.ts";
import { Bar, Choice } from "./parts.tsx";

export interface Form { name: string; times: number[]; places: number[] }

const flip = (list: number[], i: number) => (list.includes(i) ? list.filter((n) => n !== i) : [...list, i]);
/** Ai đã chọn phương án này, không tính máy đang xem. */
function others(plan: PlanView, key: "times" | "places", i: number): string {
  const names = plan.votes.filter((v) => v.id !== plan.me && v.answer !== "no" && v[key].includes(i)).map((v) => v.name);
  return names.length ? `${names.length} người: ${names.join(", ")}` : "Chưa ai chọn";
}

/** Phiếu: chạm giờ và chỗ, rồi một trong ba nút dưới cùng là gửi luôn. */
export function VoteForm({ plan, form, error, sending, onChange, onError, onAnswer }: {
  plan: PlanView; form: Form; error: string; sending: boolean;
  onChange: (patch: Partial<Form>) => void; onError: (message: string) => void; onAnswer: (answer: Answer) => void;
}) {
  const name = useRef<HTMLInputElement>(null);
  function answer(value: Answer) {
    const parsed = parseName(form.name);
    if ("problem" in parsed) { name.current?.focus(); return onError(parsed.problem.message); }
    if (value !== "no" && !form.times.length) return onError("Chạm ít nhất một giờ bạn đi được");
    onAnswer(value);
  }
  return (
    <>
      <label htmlFor="voter" className="mt-4 block font-semibold">Bạn là</label>
      <input id="voter" ref={name} className="field mt-1" value={form.name} maxLength={NAME_MAX} autoComplete="nickname" autoCapitalize="words" enterKeyHint="done"
        placeholder={`Để ${plan.host} biết là ai`} onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }} onChange={(e) => onChange({ name: e.target.value })} />

      <h2 className="mt-6">Giờ nào đi được?</h2>
      <div className="mt-2 space-y-2">
        {plan.times.map((at, i) => (
          <Choice key={at} at={at} on={form.times.includes(i)} label={vnLabel(at)} note={others(plan, "times", i)} onPick={() => onChange({ times: flip(form.times, i) })} />
        ))}
      </div>
      {plan.places.length > 0 && (
        <>
          <h2 className="mt-6">Đi chỗ nào?</h2>
          <p className="text-soft">Không chạm chỗ nào là đi đâu cũng được.</p>
          <div className="mt-2 space-y-2">
            {plan.places.map((place, i) => (
              <Choice key={place} text={place} on={form.places.includes(i)} label={place} note={others(plan, "places", i)} onPick={() => onChange({ places: flip(form.places, i) })} />
            ))}
          </div>
        </>
      )}
      <Bar>
        <p role="alert" className="text-red">{error}</p>
        <div className="grid grid-cols-3 gap-2">
          {ANSWERS.map((a) => (
            <button data-track="plan-tra-loi" key={a} data-haptic="strong" disabled={sending} onClick={() => answer(a)} className={`${a === "go" ? "btn-main" : "btn-line"} min-h-14 px-2 text-lg`}>{ANSWER_LABEL[a]}</button>
          ))}
        </div>
      </Bar>
    </>
  );
}

/** Chọn Xù thì phải khai lý do. Chạm một lý do là gửi. */
export function Reasons({ error, sending, onPick }: { error: string; sending: boolean; onPick: (reason: string) => void }) {
  return (
    <>
      <div className="mt-2 flex items-center gap-3">
        <span className="size-20 shrink-0"><Crab mood="cry" /></span>
        <h1>Lý do xù là gì?</h1>
      </div>
      <div className="mt-5 grid gap-3">
        {REASONS.map((reason) => (
          <button data-track="plan-ly-do" key={reason} data-haptic="strong" disabled={sending} onClick={() => onPick(reason)} className="press min-h-16 rounded-xl bg-tint px-4 text-left text-xl font-bold text-ink">{reason}</button>
        ))}
      </div>
      <p role="alert" className="mt-3 text-red">{error}</p>
    </>
  );
}
