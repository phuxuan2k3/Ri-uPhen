import { useState } from "react";
import { Crab } from "../../../core/web/icons.tsx";
import { oweLine, waitLine } from "../content/lines.ts";
import { money, type Group, type Transfer } from "../shared.ts";
import { bankName, toHash } from "./account.ts";
import { QrCard } from "./QrCard.tsx";
import type { Known } from "./store.ts";

/** Phần của riêng mình: chọn tên, rồi thấy cần chuyển ai hoặc được nhận bao nhiêu. */
export function MyPart({ group, known, onPick, onPaid, onAccount, onQr }: {
  group: Group; known: Known;
  onPick: (member: string | undefined) => void;
  onPaid: (transfer: Transfer) => Promise<void>;
  onAccount: () => void;
  onQr: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const me = group.members.find((m) => m.id === known.me);
  if (!me) {
    return (
      <section className="mt-6">
        <h2>Bạn là ai trong đám này?</h2>
        <div className="mt-3 grid grid-cols-2 gap-2">
          {group.members.map((m) => <button data-track="split-la-ai" key={m.id} data-haptic="strong" className="press min-h-14 min-w-0 rounded-xl bg-tint px-3 py-2 text-lg font-semibold break-words" onClick={() => onPick(m.id)}>{m.name}</button>)}
        </div>
      </section>
    );
  }

  const nameOf = (id: string) => group.members.find((m) => m.id === id)?.name ?? "Ai đó";
  const out = group.transfers.filter((t) => t.from === me.id), into = group.transfers.filter((t) => t.to === me.id);
  const waiting = into.filter((t) => !t.paid);
  const mine = known.accounts[me.id];
  const seed = group.id + me.id;

  return (
    <section className="mt-6">
      <div className="flex items-center justify-between gap-3">
        <h2 className="min-w-0 break-words">Phần của {me.name}</h2>
        <button data-track="split-doi-nguoi" className="link shrink-0" onClick={() => onPick(undefined)}>Đổi người</button>
      </div>

      {out.map((t) => {
        const account = known.accounts[t.to];
        return t.paid ? (
          <div key={t.id} className="card stamp mt-3 flex items-center gap-3 bg-good p-4">
            <span className="size-16 shrink-0"><Crab mood="cool" /></span>
            <p className="min-w-0 break-words"><b className="block text-lg font-semibold text-green">Đã báo chuyển {money(t.amount)}</b>cho {nameOf(t.to)}. Lỡ bấm thì nhờ người tạo nhóm bỏ dấu.</p>
          </div>
        ) : (
          <div key={t.id} className="card mt-3 p-4">
            <div className="flex items-center gap-3">
              <span className="size-16 shrink-0"><Crab mood="sweat" /></span>
              <p className="min-w-0">{oweLine(seed)}</p>
            </div>
            <p className="mt-2 text-center text-lg break-words">Bạn cần chuyển cho <b className="font-semibold">{nameOf(t.to)}</b></p>
            <p className="mb-3 text-center text-4xl font-bold text-red tabular-nums">{money(t.amount)}</p>
            {account ? (
              <>
                <QrCard account={account} amount={t.amount} from={me.name} to={nameOf(t.to)} />
                <p className="text-sm text-soft">Lưu ảnh rồi mở bằng app ngân hàng. Coi đúng tên người nhận hẵng bấm chuyển.</p>
              </>
            ) : <p className="rounded-xl bg-tint px-3 py-2 break-words">{nameOf(t.to)} chưa để lại số tài khoản. Hỏi thẳng cho lẹ.</p>}
            <button data-track="split-chuyen-roi" data-haptic="strong" className="btn-main mt-3 w-full" disabled={busy} onClick={async () => { setBusy(true); await onPaid(t); setBusy(false); }}>Chuyển rồi</button>
          </div>
        );
      })}

      {into.length > 0 && (
        <div className="card mt-3 p-4">
          <div className="flex items-center gap-3">
            <span className="size-16 shrink-0"><Crab mood={waiting.length ? "happy" : "cool"} /></span>
            <p className="min-w-0">{waiting.length ? waitLine(seed) : "Ai cũng báo chuyển rồi. Mở app ngân hàng coi có thiệt không."}</p>
          </div>
          <p className="mt-2 text-center text-lg">{waiting.length ? "Bạn còn được nhận" : "Bạn được nhận"}</p>
          <p className="text-center text-4xl font-bold text-green tabular-nums">{money((waiting.length ? waiting : into).reduce((sum, t) => sum + t.amount, 0))}</p>
          {mine ? (
            <>
              <div className="mt-3 flex items-center justify-between gap-3 rounded-xl bg-tint px-3">
                <span className="min-w-0 py-2 break-words">{bankName(mine.bin)} <b className="font-semibold">{mine.number}</b></span>
                <button data-track="split-sua-tai-khoan" className="link shrink-0" aria-label="Sửa số tài khoản" onClick={onAccount}>Sửa</button>
              </div>
              {waiting.length > 0 && known.shared !== undefined && known.shared !== toHash(known.accounts) && <p className="mt-2 text-sm text-soft">Link cũ trong nhóm chưa có số này. Gửi lại link mới thì tụi nó mới thấy.</p>}
              {waiting.length > 0 && <button data-track="split-dua-qr" className="btn-line mt-3 w-full" onClick={onQr}>Đưa QR cho quét tại chỗ</button>}
            </>
          ) : waiting.length > 0 && <button data-track="split-de-tai-khoan" className="btn-line mt-4 w-full" onClick={onAccount}>Để lại số tài khoản</button>}
        </div>
      )}

      {!out.length && !into.length && (
        <div className="card mt-3 flex items-center gap-3 p-4">
          <span className="size-16 shrink-0"><Crab mood="cool" /></span>
          <p className="text-lg">Bạn huề, không nợ ai, không ai nợ. Sướng.</p>
        </div>
      )}
    </section>
  );
}
