import { useCallback, useState } from "react";
import { haptic } from "../../../core/web/feel.ts";
import { Camera } from "../../../core/web/icons.tsx";
import { base64, useObjectUrl } from "../../../core/web/media.ts";
import { PhotoButton } from "../../../core/web/PhotoButton.tsx";
import { compress } from "../../../core/web/photo.ts";
import { messageOf, request } from "../../../core/web/request.ts";
import { track } from "../../../core/web/track.ts";
import { LIMITS, parseQuestion } from "../shared.ts";
import { canRecord, Recorder } from "../../../core/web/Recorder.tsx";
import { Sent } from "./Sent.tsx";
import { senderKey } from "./store.ts";

/** Ô hỏi: chữ, kèm ảnh, ghi âm hoặc cả hai. */
export function AskForm({ box, to, onSent }: { box: string; to: string; onSent: () => void }) {
  const [text, setText] = useState("");
  const [photo, setPhoto] = useState<Blob | null>(null);
  const [audio, setAudio] = useState<Blob | null>(null);
  const photoUrl = useObjectUrl(photo), audioUrl = useObjectUrl(audio);
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);
  const close = useCallback(() => setSent(false), []);
  const [sending, setSending] = useState(false);
  async function send() {
    const parsed = parseQuestion(text, !!(photo || audio));
    if ("problem" in parsed) { haptic("error"); return setError(parsed.problem.message); }
    setSending(true);
    setError("");
    try {
      await request("POST", "/ask/questions", { data: { box, text: parsed.text, ...(photo && { photo: await base64(photo) }), ...(audio && { audio: await base64(audio) }) }, token: senderKey(), timeout: 40_000 });
      setText("");
      setPhoto(null);
      setAudio(null);
      setSent(true);
      (document.activeElement as HTMLElement | null)?.blur();
      track("ask-da-gui");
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
        onChange={(e) => { setText(e.target.value); setError(""); }} />
      {photoUrl && (
        <div className="mt-2">
          <img src={photoUrl} alt="Ảnh sẽ gửi" className="max-h-48 w-full rounded-xl object-contain" />
          <button type="button" data-track="ask-bo" className="link" onClick={() => setPhoto(null)}>Bỏ ảnh</button>
        </div>
      )}
      {audioUrl && (
        <div className="mt-2">
          <audio src={audioUrl} controls className="w-full" />
          <button type="button" data-track="ask-bo" className="link" onClick={() => setAudio(null)}>Bỏ ghi âm</button>
        </div>
      )}
      <div className="mt-2 flex gap-2">
        {!photo && (
          <span data-track="ask-anh">
            <PhotoButton label="Thêm ảnh vào câu hỏi" className="press grid size-12 place-items-center rounded-xl bg-tint text-ink" onError={setError}
              onPick={async (file) => { setPhoto(await compress(file, 1080, LIMITS.photoBytes)); setError(""); }}><Camera /></PhotoButton>
          </span>
        )}
        {!audio && canRecord() && <Recorder seconds={LIMITS.audioSeconds} bytes={LIMITS.audioBytes} code="ask-ghi" onError={setError} onDone={(blob) => { setAudio(blob); setError(""); }} />}
      </div>
      <p className="mt-2 text-sm text-soft">Không kèm tên. Nhưng ảnh và giọng nói có thể làm người ta nhận ra bạn.</p>
      <p role="alert" className="text-red">{error}</p>
      {sent && <Sent to={to} onClose={close} />}
      <button data-track="ask-nut-gui" className="btn-main mt-2 w-full" disabled={sending}>{sending ? "Đang gửi…" : "Gửi"}</button>
    </form>
  );
}
