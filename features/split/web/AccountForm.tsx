import { useState } from "react";
import { haptic } from "../../../core/web/feel.ts";
import { OTHER_BANKS, POPULAR_BANKS, type Bank } from "../content/banks.ts";
import { parseAccount, type Account } from "./account.ts";
import { loadMyAccount } from "./store.ts";

const options = (banks: Bank[]) => banks.map((b) => <option key={b.bin} value={b.bin}>{b.name}</option>);

/** Người nhận tiền để lại số tài khoản. Chỉ lưu trên máy và trong link, không gọi máy chủ. */
export function AccountForm({ initial, onSave }: { initial?: Account; onSave: (account: Account) => void }) {
  const [start] = useState(() => initial ?? loadMyAccount());
  const [bin, setBin] = useState(start?.bin ?? "");
  const [number, setNumber] = useState(start?.number ?? "");
  const [error, setError] = useState("");

  function submit() {
    const parsed = parseAccount(bin, number);
    if ("account" in parsed) { haptic("success"); return onSave(parsed.account); }
    haptic("error");
    setError(parsed.message);
  }

  return (
    <>
      <h1>Tiền về đâu?</h1>
      <p className="mt-1 text-lg">Để lại số, tụi nó quét QR là chuyển được.</p>
      <label className="mt-4 block font-semibold" htmlFor="bank">Ngân hàng</label>
      <div className="relative mt-1">
        <select id="bank" className="field h-13 appearance-none truncate pr-11" value={bin} onChange={(e) => { setBin(e.target.value); setError(""); }}>
          <option value="" disabled>Chọn ngân hàng</option>
          <optgroup label="Hay dùng">{options(POPULAR_BANKS)}</optgroup>
          <optgroup label="Còn lại">{options(OTHER_BANKS)}</optgroup>
        </select>
        {/* Safari không cho ô chọn mặc định cao đủ 44px, nên tự vẽ khung và dấu xổ xuống */}
        <svg viewBox="0 0 24 24" aria-hidden className="pointer-events-none absolute top-1/2 right-4 size-5 -translate-y-1/2" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M6 9l6 6 6-6" /></svg>
      </div>
      <label className="mt-5 block font-semibold" htmlFor="account">Số tài khoản</label>
      <input id="account" className="field mt-1 text-xl font-semibold tabular-nums" value={number} inputMode="numeric" autoComplete="off" spellCheck={false} maxLength={30} enterKeyHint="done"
        aria-describedby="account-note" onChange={(e) => { setNumber(e.target.value); setError(""); }} onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }} />
      <p id="account-note" className="mt-2">Số này nằm trong link: <b className="font-semibold">ai có link đều thấy</b>. Máy chủ của app thì không nhận được.</p>
      <p role="alert" className="mt-3 min-h-6 text-red">{error}</p>
      <button data-track="split-luu-tai-khoan" className="btn-main mt-1 w-full" onClick={submit}>Lưu số tài khoản</button>
    </>
  );
}
