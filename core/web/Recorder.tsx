import { useEffect, useRef, useState } from "react";
import { haptic } from "./feel.ts";

// Ưu tiên mp4 vì iPhone nào cũng nghe được
const TYPE = ["audio/mp4", "audio/webm", "audio/ogg"].find((t) => window.MediaRecorder?.isTypeSupported(t));
export const canRecord = () => !!TYPE && !!navigator.mediaDevices?.getUserMedia;

/** Chạm để ghi, chạm lần nữa để dừng. Tự dừng khi đủ giờ. */
export function Recorder({ seconds: max, bytes, code, onDone, onError }: { seconds: number; bytes: number; code: string; onDone: (audio: Blob) => void; onError: (message: string) => void }) {
  const [seconds, setSeconds] = useState(-1); // -1 là chưa ghi
  const recorder = useRef<MediaRecorder | null>(null);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; recorder.current?.state === "recording" && recorder.current.stop(); };
  }, []);
  useEffect(() => {
    if (seconds < 0) return;
    if (seconds >= max) return void recorder.current?.stop();
    const timer = setTimeout(() => setSeconds(seconds + 1), 1000);
    return () => clearTimeout(timer);
  }, [seconds, max]);

  async function toggle() {
    if (recorder.current?.state === "recording") return recorder.current.stop();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const parts: Blob[] = [];
      const next = new MediaRecorder(stream, { mimeType: TYPE, audioBitsPerSecond: 32_000 });
      next.ondataavailable = (e) => parts.push(e.data);
      next.onstop = () => {
        stream.getTracks().forEach((t) => t.stop()); // tắt đèn micro
        recorder.current = null;
        if (!alive.current) return;
        setSeconds(-1);
        const audio = new Blob(parts, { type: TYPE });
        if (audio.size > bytes) onError("Đoạn này nặng quá, ghi ngắn hơn nha");
        else if (audio.size >= 100) onDone(audio);
      };
      recorder.current = next;
      next.start();
      haptic("strong");
      setSeconds(0);
    } catch {
      onError("Chưa dùng được micro. Cho phép ghi âm rồi thử lại nha");
    }
  }

  return (
    <button type="button" data-track={code} className={`press min-h-12 rounded-xl px-4 font-semibold ${seconds < 0 ? "bg-tint text-ink" : "bg-brand text-on-brand"}`} onClick={toggle}>
      {seconds < 0 ? "Ghi âm" : `Dừng ${seconds}/${max}s`}
    </button>
  );
}
