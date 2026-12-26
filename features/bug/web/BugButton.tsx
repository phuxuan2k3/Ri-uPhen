import { useEffect, useRef, useState } from "react";
import { haptic } from "../../../core/web/feel.ts";
import { Camera, Crab } from "../../../core/web/icons.tsx";
import { PhotoButton } from "../../../core/web/PhotoButton.tsx";
import { compress } from "../../../core/web/photo.ts";
import { messageOf, request } from "../../../core/web/request.ts";
import { Sheet } from "../../../core/web/Sheet.tsx";
import { LIMITS } from "../shared.ts";
import { gather } from "./gather.ts";

/** Người đeo tai nghe trên thanh điều chỉnh. Đóng tấm giữa chừng thì chữ đã gõ vẫn còn. */
export function BugButton() {
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState("");
  const [photo, setPhoto] = useState<Blob | null>(null);
  return (
    <>
      <button aria-label="Báo lỗi" data-track="bao-loi" className="press grid h-11 w-10 place-items-center" onClick={() => setOpen(true)}>
        <svg viewBox="0 0 24 24" aria-hidden className="size-6 text-ink" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="8.5" r="3.7" />
          <path d="M5.8 9.5V8.3a6.2 6.2 0 0 1 12.4 0v1.2M18.2 11c0 2-1.5 3.3-3.7 3.3M4.5 21.5c.5-3 3.5-4.5 7.5-4.5s7 1.5 7.5 4.5" />
          <path d="M5.8 8v3M18.2 8v3" strokeWidth="3.6" />
        </svg>
      </button>
      {open && <BugSheet note={note} setNote={setNote} photo={photo} setPhoto={setPhoto} onClose={() => setOpen(false)} />}
    </>
  );
}

function BugSheet({ note, setNote, photo, setPhoto, onClose }: { note: string; setNote: (text: string) => void; photo: Blob | null; setPhoto: (photo: Blob | null) => void; onClose: () => void }) {
  const [detail] = useState(gather); // chụp lại ngay lúc mở, khỏi lẫn các bước trong tấm này
  const [state, setState] = useState<"" | "sending" | "done">("");
  const [error, setError] = useState("");
  const [preview, setPreview] = useState("");
  const thanks = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (!photo) return setPreview("");
    const url = URL.createObjectURL(photo);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [photo]);
  useEffect(() => { if (state === "done") thanks.current?.focus(); }, [state]);

  async function send() {
    if (!note.trim()) return setError("Viết một câu cho biết bị gì đã nha");
    setState("sending");
    setError("");
    try {
      await request("POST", "/bug/reports", { data: { ...detail, note, ...(photo && { photo: await base64(photo) }) }, timeout: 40_000 });
      setNote("");
      setPhoto(null);
      setState("done");
      haptic("success");
    } catch (err) {
      setState("");
      setError(messageOf(err));
      haptic("error");
    }
  }

  return (
    <Sheet label="Báo lỗi" onClose={onClose}>
      {state === "done" ? (
        <div className="grid justify-items-center gap-3 text-center">
          <span className="size-20"><Crab /></span>
          <p ref={thanks} tabIndex={-1} className="text-xl font-bold outline-none">Cảm ơn nha, tụi tui đi bắt bug đây</p>
          <button className="btn-line w-full" onClick={(e) => e.currentTarget.closest("dialog")!.close()}>Đóng</button>
        </div>
      ) : (
        <form noValidate onSubmit={(e) => { e.preventDefault(); if (state !== "sending") void send(); }}>
          <label htmlFor="bug-note" className="text-xl font-bold">Bị gì vậy?</label>
          <textarea id="bug-note" rows={3} className="field mt-2 resize-none" value={note} maxLength={LIMITS.note} placeholder="Đang bấm nộp bài thì đứng luôn..."
            onChange={(e) => { setNote(e.target.value); setError(""); }} />
          <div className="mt-2 flex items-center gap-3">
            {preview && <img src={preview} alt="Ảnh sẽ gửi" className="size-12 rounded-xl border border-line object-cover" />}
            {photo ? <button type="button" className="link shrink-0" onClick={() => setPhoto(null)}>Bỏ ảnh</button>
              : (
                <PhotoButton label="Thêm ảnh chụp màn hình" className="press grid size-12 shrink-0 place-items-center rounded-xl bg-tint text-ink" onError={setError}
                  onPick={async (file) => { setPhoto(await compress(file, 1600, LIMITS.photoBytes)); setError(""); }}><Camera /></PhotoButton>
              )}
            <span className="text-sm text-soft">{photo ? "Có gì riêng tư thì che lại trước nha." : "Kèm ảnh chụp màn hình thì dễ sửa hơn."}</span>
          </div>
          <details className="mt-1 text-sm text-soft">
            <summary className="link">Gửi kèm những gì?</summary>
            <p>Màn {detail.screen || "không rõ"}, {detail.device}, cỡ {detail.size}, bản {detail.version}{detail.place && `, mở trong ${detail.place}`}. {detail.steps.length ? `${detail.steps.length} bước vừa bấm, chỉ là mã nút và mã lỗi.` : "Không kèm các bước đã bấm."}</p>
            <p className="mt-1">Không gửi tên, tin nhắn, số tài khoản hay link của bạn. Tự xóa sau {LIMITS.keepDays} ngày.</p>
          </details>
          <p role="alert" className="min-h-6 text-red">{error}</p>
          <button className="btn-main mt-1 w-full" disabled={state === "sending"}>{state === "sending" ? "Đang gửi..." : "Gửi"}</button>
        </form>
      )}
    </Sheet>
  );
}

const base64 = (blob: Blob) => new Promise<string>((done, fail) => {
  const reader = new FileReader();
  reader.onload = () => done((reader.result as string).split(",")[1]!);
  reader.onerror = () => fail(reader.error);
  reader.readAsDataURL(blob);
});
