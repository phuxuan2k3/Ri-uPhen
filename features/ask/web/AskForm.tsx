import { useEffect, useState } from "react";
import { haptic } from "../../../core/web/feel.ts";
import { Camera } from "../../../core/web/icons.tsx";
import { PhotoButton } from "../../../core/web/PhotoButton.tsx";
import { compress } from "../../../core/web/photo.ts";
import { messageOf, request } from "../../../core/web/request.ts";
import { track } from "../../../core/web/track.ts";
import { LIMITS, parseQuestion } from "../shared.ts";
import { canRecord, Recorder } from "./Recorder.tsx";
import { senderKey } from "./store.ts";

const base64 = (blob: Blob) => new Promise<string>((done, fail) => {
  const reader = new FileReader();
  reader.onload = () => done((reader.result as string).split(",")[1]!);
  reader.onerror = () => fail(reader.error);
  reader.readAsDataURL(blob);
});

/** Ô hỏi: chữ, kèm một ảnh hoặc một đoạn ghi âm. */
export function AskForm({ box, onSent }: { box: string; onSent: () => void }) {
  const [text, setText] = useState("");
  const [media, setMedia] = useState<{ kind: "photo" | "audio"; blob: Blob } | null>(null);
  const [preview, setPreview] = useState("");
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const [sending, setSending] = useState(false);
  useEffect(() => {
    if (!media) return setPreview("");
    const url = URL.createObjectURL(media.blob);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [media]);

  async function send() {
    const parsed = parseQuestion(text, !!media);
    if ("problem" in parsed) { haptic("error"); return setError(parsed.problem.message); }
    setSending(true);
    setError("");
    try {
      await request("POST", "/ask/questions", { data: { box, text: parsed.text, ...(media && { [media.kind]: await base64(media.blob) }) }, token: senderKey(), timeout: 40_000 });
      setText("");
      setMedia(null);
      setNote("Gửi rồi. Chờ trả lời nha.");
      track("ask-da-gui");
      haptic("success");
      onSent();
    } catch (err) {
      setError(messageOf(err));
      haptic("error");
    }
    setSending(false);
  }

  return (
    <form noValidate className="sheet mt-4" onSubmit={(e) => { e.preventDefault(); if (!sending) void send(); }}>
      <label htmlFor="ask-text" className="sr-only">Câu hỏi</label>
      <textarea id="ask-text" rows={3} className="field resize-none" value={text} maxLength={LIMITS.question} placeholder="Hỏi gì đi, không ai biết đâu..."
        onChange={(e) => { setText(e.target.value); setError(""); setNote(""); }} />
      {media ? (
        <div className="mt-2">
          {preview && (media.kind === "photo" ? <img src={preview} alt="Ảnh sẽ gửi" className="max-h-48 w-full rounded-xl object-contain" /> : <audio src={preview} controls className="w-full" />)}
          <button type="button" data-track="ask-bo" className="link" onClick={() => setMedia(null)}>{media.kind === "photo" ? "Bỏ ảnh" : "Bỏ ghi âm"}</button>
        </div>
      ) : (
        <div className="mt-2 flex gap-2">
          <span data-track="ask-anh">
            <PhotoButton label="Thêm ảnh vào câu hỏi" className="press grid size-12 place-items-center rounded-xl bg-tint text-ink" onError={setError}
              onPick={async (file) => { setMedia({ kind: "photo", blob: await compress(file, 1080, LIMITS.photoBytes) }); setError(""); }}><Camera /></PhotoButton>
          </span>
          {canRecord() && <Recorder onError={setError} onDone={(blob) => { setMedia({ kind: "audio", blob }); setError(""); }} />}
        </div>
      )}
      <p className="mt-2 text-sm text-soft">Không kèm tên. Nhưng ảnh và giọng nói có thể làm người ta nhận ra bạn.</p>
      <p role="alert" className="text-red">{error}</p>
      <p role="status">{note}</p>
      <button data-track="ask-nut-gui" className="btn-main mt-2 w-full" disabled={sending}>{sending ? "Đang gửi…" : "Gửi"}</button>
    </form>
  );
}
