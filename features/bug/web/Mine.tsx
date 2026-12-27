import { useCallback, useEffect, useState } from "react";
import { ago } from "../../../core/time.ts";
import { PushToggle } from "../../../core/web/PushToggle.tsx";
import { messageOf } from "../../../core/web/request.ts";
import { PROGRESS, type Ticket } from "../shared.ts";
import { BugSheet } from "./BugSheet.tsx";
import { fetchTickets, progress } from "./inbox.ts";

/** Các yêu cầu máy này đã gửi, đi tới đâu rồi, và nút gửi cái mới. */
export function Mine() {
  const [list, setList] = useState<{ items: Ticket[]; now: number } | null>(null);
  const [error, setError] = useState("");
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState("");
  const [photos, setPhotos] = useState<Blob[]>([]);
  const refresh = useCallback(() => fetchTickets().then((next) => {
    setList(next);
    setError("");
    progress.refresh().then(progress.markSeen, () => { /* lần sau */ });
  }, (err) => setError(messageOf(err))), []);
  useEffect(() => { void refresh(); }, [refresh]);

  return (
    <>
      <h1>Báo lỗi</h1>
      <p className="mt-1">Gặp lỗi hay muốn thêm gì, cứ nhắn tụi tui.</p>
      <button data-track="bug-tao" className="btn-main mt-4 w-full" onClick={() => setOpen(true)}>Gửi yêu cầu mới</button>
      <p role="alert" className="mt-2 text-red">{error}</p>
      {list && !list.items.length && <p className="text-soft">Bạn chưa gửi yêu cầu nào trên máy này.</p>}
      {list && list.items.length > 0 && (
        <>
          <PushToggle label="Báo về máy khi có tiến độ" iphone="iPhone chỉ báo được khi mở từ màn hình chính: bấm Chia sẻ, chọn Thêm vào MH chính rồi mở Rieuphen từ đó." />
          <ul aria-label="Yêu cầu đã gửi" className="mt-3 space-y-3">
            {list.items.map((t) => {
              const state = PROGRESS[t.status] ?? PROGRESS.moi!;
              return (
                <li key={t.id} className="sheet">
                  <p className="line-clamp-3 break-words font-semibold">{t.note}</p>
                  <div aria-hidden className="mt-3 flex gap-1.5">
                    {[1, 2, 3].map((n) => <span key={n} className={`h-2 flex-1 rounded-full ${n <= state.step ? "bg-brand" : "bg-tint-strong"}`} />)}
                  </div>
                  <p className="mt-2 flex items-baseline justify-between gap-2"><span className="font-semibold text-ink">{state.label}</span><span className="text-sm text-soft">gửi {ago(list.now - t.createdAt)}</span></p>
                  {t.outcome && <p className="mt-1 break-words text-sm text-soft">{t.outcome}</p>}
                </li>
              );
            })}
          </ul>
        </>
      )}
      {open && <BugSheet note={note} setNote={setNote} photos={photos} setPhotos={setPhotos} onSent={() => void refresh()} onClose={() => setOpen(false)} />}
    </>
  );
}
