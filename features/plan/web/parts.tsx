import type { ReactNode } from "react";
import { shareNative, copyText } from "../../../core/web/share.ts";
import { haptic } from "../../../core/web/feel.ts";
import { vnTime } from "../shared.ts";

/** Một tờ lịch bloc: dải đỏ ghi thứ, số ngày to ở giữa. fit: co theo ô chứa. */
export function Leaf({ at, label, big, fit }: { at: number; label?: string; big?: boolean; fit?: boolean }) {
  const { weekday, day, month } = vnTime(at);
  return (
    <span className={`flex shrink-0 flex-col overflow-hidden rounded-lg border border-edge bg-surface text-center text-ink ${big ? "w-28" : fit ? "w-full max-w-17" : "w-17"}`}>
      <span className={`bg-danger font-semibold whitespace-nowrap text-white ${big ? "py-1 text-base" : "text-xs leading-5"}`}>{label ?? weekday}</span>
      <span className={`font-bold tabular-nums ${big ? "pt-1 text-6xl leading-none" : "text-2xl leading-8"}`}>{day}</span>
      <span className={big ? "pb-2 text-sm" : "pb-1 text-xs leading-4"}>Tháng {month}</span>
    </span>
  );
}

const Check = ({ on }: { on: boolean }) => (
  <span className={`grid size-7 shrink-0 place-items-center rounded-lg border-2 ${on ? "border-current" : "border-edge"}`}>
    {on && <svg viewBox="0 0 24 24" aria-hidden className="pop size-5" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.500l4.500 4.500L19 7.500" /></svg>}
  </span>
);

/** Ô chọn một mốc giờ hoặc một chỗ. single: chỉ được chọn một. */
export function Choice(props: { on: boolean; onPick: () => void; disabled?: boolean; single?: boolean; note?: string; at?: number; text?: string; label: string }) {
  return (
    <button data-track="plan-chon" type="button" data-haptic="strong" disabled={props.disabled} onClick={props.onPick} aria-label={props.label}
      {...(props.single ? { role: "radio", "aria-checked": props.on } : { "aria-pressed": props.on })}
      className={`press flex min-h-14 w-full items-center gap-3 rounded-xl py-2 pr-4 text-left ${props.at === undefined ? "pl-4" : "pl-2"} ${props.on ? "bg-brand text-on-brand" : "bg-tint text-text"}`}>
      {props.at !== undefined && <Leaf at={props.at} />}
      <span className="min-w-0 flex-1">
        <span className={`block font-bold break-words ${props.at === undefined ? "text-lg leading-snug" : "text-2xl tabular-nums"}`}>{props.text ?? vnTime(props.at!).clock}</span>
        {props.note && <span className="block truncate text-sm">{props.note}</span>}
      </span>
      <Check on={props.on} />
    </button>
  );
}

export const Bar = ({ children }: { children: ReactNode }) => (
  <div className="bottom-bar sticky bottom-0 z-10 -mx-4 mt-6 border-t border-line bg-paper px-4 pt-3">{children}</div>
);

/** Gửi đúng cái link, máy không có bảng chia sẻ thì chép. Trả về lời để hiện cho người dùng. */
export async function sendLink(link: string): Promise<string> {
  if (await shareNative({ url: link })) { haptic("success"); return ""; }
  const ok = await copyText(link);
  haptic(ok ? "success" : "error");
  return copyNote(ok, link);
}
export const copyNote = (ok: boolean, link: string) => (ok ? "Đã copy link, dán vào nhóm chat đi." : `Chưa copy được, bạn copy tay nhé: ${link}`);
