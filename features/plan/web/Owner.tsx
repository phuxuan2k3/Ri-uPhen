import { useState } from "react";
import { decide, isComing, tally, vnLabel, type Decision, type PlanView } from "../shared.ts";
import { Bar, Choice } from "./parts.tsx";

interface Props { plan: PlanView; error: string; sending: boolean }

const votes = (plan: PlanView, key: "times" | "places", i: number) => {
  const { all, go } = tally(plan.votes, key, i);
  return all ? `${all} phiếu, ${go} chắc chắn đi` : "Chưa ai chọn";
};

/** Người tạo chốt sớm hoặc đổi. Chọn sẵn phương án đang dẫn. */
export function Pick({ plan, error, sending, onSend }: Props & { onSend: (choice: Decision) => void }) {
  const [choice, setChoice] = useState<Decision>(() => {
    const now = plan.decided ?? decide(plan, plan.votes);
    const open = plan.times.findIndex((t) => t > plan.now);
    return { time: plan.times[now.time]! > plan.now ? now.time : open, place: now.place };
  });
  return (
    <>
      <h1>{plan.decided ? "Đổi sang gì?" : "Chốt cái nào?"}</h1>
      <div role="radiogroup" aria-label="Giờ" className="mt-4 space-y-2">
        {plan.times.map((at, i) => (
          <Choice key={at} single at={at} label={vnLabel(at)} on={choice.time === i} disabled={at <= plan.now} note={votes(plan, "times", i)} onPick={() => setChoice({ ...choice, time: i })} />
        ))}
      </div>
      {plan.places.length > 0 && (
        <div role="radiogroup" aria-label="Chỗ" className="mt-6 space-y-2">
          {plan.places.map((place, i) => (
            <Choice key={place} single text={place} label={place} on={choice.place === i} note={votes(plan, "places", i)} onPick={() => setChoice({ ...choice, place: i })} />
          ))}
        </div>
      )}
      <Bar>
        <p role="alert" className="text-red">{error}</p>
        {!plan.decided && <p className="mb-2 text-sm">Chốt xong là khóa phiếu, không ai sửa được nữa.</p>}
        <button data-track="plan-chot" data-haptic="strong" className="btn-main w-full" disabled={sending || choice.time < 0} onClick={() => onSend(choice)}>{sending ? "Đang chốt…" : "Chốt kèo"}</button>
      </Bar>
    </>
  );
}

/** Điểm danh: mặc định ai cũng có mặt, chạm vào đứa không tới. */
export function RollCall({ plan, error, sending, onSend }: Props & { onSend: (absent: number[]) => void }) {
  const coming = plan.votes.filter((v) => isComing(v, plan.decided!.time));
  const [absent, setAbsent] = useState(() => coming.filter((v) => v.present === false).map((v) => v.id));
  return (
    <>
      <h1>Đứa nào mất tích?</h1>
      <p className="mt-1 text-soft">Chạm vào đứa không tới, nó sẽ nhận phiếu Trùm xù kèo.</p>
      <div className="mt-4 space-y-2">
        {coming.map((v) => {
          const gone = absent.includes(v.id);
          return (
            <button data-track="plan-vang" key={v.id} data-haptic="strong" aria-pressed={gone} onClick={() => setAbsent(gone ? absent.filter((id) => id !== v.id) : [...absent, v.id])}
              className={`press flex min-h-14 w-full items-center justify-between gap-3 rounded-xl px-4 text-left text-lg font-semibold ${gone ? "bg-danger text-white" : "bg-tint text-text"}`}>
              <span className="min-w-0 break-words">{v.name}</span><span key={String(gone)} className="pop shrink-0 text-base">{gone ? "Mất tích" : "Có mặt"}</span>
            </button>
          );
        })}
      </div>
      <Bar>
        <p role="alert" className="text-red">{error}</p>
        <button data-track="plan-diem-danh" className="btn-main w-full" disabled={sending} onClick={() => onSend(absent)}>{sending ? "Đang ghi sổ…" : absent.length ? `Phát ${absent.length} phiếu` : "Đủ mặt hết"}</button>
      </Bar>
    </>
  );
}
