import { useState } from "react";
import { haptic } from "../../../core/web/feel.ts";
import { messageOf } from "../../../core/web/request.ts";
import { LIMITS, money, parseExpense, parseMoney, shares, type Expense, type Member } from "../shared.ts";

const QUICK = [10_000, 50_000, 100_000];
const dotted = (amount: number) => (amount ? money(amount).slice(0, -2) : "");
const chip = (on: boolean) => `press min-h-11 max-w-full rounded-xl px-4 py-2 font-semibold break-words ${on ? "bg-brand text-on-brand" : "bg-tint text-text"}`;

/** Thêm hoặc sửa một khoản chi. */
export function ExpenseForm(props: { members: Member[]; initial?: Expense; payer: string; onSave: (expense: Expense | null) => Promise<void> }) {
  const { members, initial } = props;
  const [text, setText] = useState(dotted(initial?.amount ?? 0));
  const [label, setLabel] = useState(initial?.label ?? "");
  const [payer, setPayer] = useState(initial?.payer ?? props.payer);
  const [among, setAmong] = useState(() => initial?.among ?? members.map((m) => m.id));
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const amount = parseMoney(text);
  const everyone = among.length === members.length;
  const each = among.length ? shares(amount, among.length) : [];
  const fail = (message: string) => { haptic("error"); setError(message); };

  async function save(expense: Expense | null) {
    setSaving(true);
    try { await props.onSave(expense); } catch (err) { fail(messageOf(err)); setSaving(false); }
  }
  function submit() {
    const parsed = parseExpense({ label, payer, amount, among }, members);
    if ("message" in parsed) return fail(parsed.message);
    void save(parsed.value);
  }

  return (
    <>
      <h1>{initial ? "Sửa khoản" : "Khoản mới"}</h1>
      <label className="mt-4 block font-semibold" htmlFor="amount">Bao nhiêu tiền</label>
      <input id="amount" className="field mt-1 text-center text-3xl font-bold tabular-nums" inputMode="numeric" autoComplete="off" enterKeyHint="done" placeholder="150" maxLength={15}
        value={text} onChange={(e) => { setText(e.target.value.replace(/[^\d.]/g, "")); setError(""); }} onBlur={() => setText(dotted(amount))}
        onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }} />
      <p aria-live="polite" className="mt-1 min-h-6 text-center">{amount > 0 ? <>Là <b className="font-bold text-red">{money(amount)}</b></> : <span className="text-soft">Gõ 150 là 150.000 đ</span>}</p>
      <div className="mt-2 grid grid-cols-3 gap-2">
        {QUICK.map((n) => (
          <button data-track="split-cong-tien" key={n} className="btn bg-tint px-2 text-ink" onClick={() => { setText(dotted(Math.min(amount + n, LIMITS.amount))); setError(""); }}>+{n / 1000}k</button>
        ))}
      </div>

      <label className="mt-5 block font-semibold" htmlFor="label">Tiền gì</label>
      <input id="label" className="field mt-1" value={label} maxLength={LIMITS.label} placeholder="Lẩu, trà sữa, tiền xe" autoComplete="off" enterKeyHint="done"
        onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }} onChange={(e) => { setLabel(e.target.value); setError(""); }} />

      <fieldset className="mt-5">
        <legend className="font-semibold">Ai trả</legend>
        <div className="mt-2 flex flex-wrap gap-2">
          {members.map((m) => <button data-track="split-nguoi-tra" key={m.id} aria-pressed={payer === m.id} className={chip(payer === m.id)} onClick={() => setPayer(m.id)}>{m.name}</button>)}
        </div>
      </fieldset>

      <fieldset className="mt-5">
        <legend className="font-semibold">Chia cho ai</legend>
        <div className="flex min-h-11 items-center justify-between gap-3">
          <span className="text-soft">{amount > 0 && each.length > 0 ? `Mỗi người ${money(each.at(-1)!)}${each[0] !== each.at(-1) ? ", lẻ vài đồng" : ""}` : `${among.length} người`}</span>
          <button data-track="split-ca-nhom" className="link shrink-0" onClick={() => setAmong(everyone ? [] : members.map((m) => m.id))}>{everyone ? "Bỏ hết" : "Cả nhóm"}</button>
        </div>
        <div className="mt-1 flex flex-wrap gap-2">
          {members.map((m) => {
            const on = among.includes(m.id);
            return <button data-track="split-chia-ai" key={m.id} aria-pressed={on} className={chip(on)} onClick={() => { setAmong(on ? among.filter((x) => x !== m.id) : [...among, m.id]); setError(""); }}>{m.name}</button>;
          })}
        </div>
      </fieldset>

      {initial && <button data-track="split-xoa-khoan" className="link mt-5 text-red" disabled={saving} onClick={() => (deleting ? void save(null) : setDeleting(true))}>{deleting ? "Bấm lần nữa là xóa" : "Xóa khoản này"}</button>}
      <div className="bottom-bar sticky bottom-0 -mx-4 mt-5 border-t border-line bg-paper px-4 pt-3">
        <p role="alert" className="text-red">{error}</p>
        <button data-track="split-luu-khoan" className="btn-main w-full" disabled={saving} onClick={submit}>{saving ? "Đang lưu…" : amount > 0 ? `Lưu ${money(amount)}` : "Lưu khoản"}</button>
      </div>
    </>
  );
}
