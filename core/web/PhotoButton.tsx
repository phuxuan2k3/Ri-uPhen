import { useState, type ReactNode } from "react";
import { ApiError } from "./request.ts";

/** Nút chọn ảnh từ máy hoặc chụp mới. */
export function PhotoButton(props: { label: string; className: string; children: ReactNode; onPick: (file: File) => Promise<void>; onError: (message: string) => void }) {
  const [busy, setBusy] = useState(false);
  return (
    <label className={`${props.className} cursor-pointer has-focus-visible:outline-3 ${busy ? "animate-pulse" : ""}`}>
      {props.children}
      <input type="file" accept="image/*" aria-label={props.label} className="sr-only" disabled={busy} onChange={async (e) => {
        const input = e.currentTarget, file = input.files?.[0];
        if (!file) return;
        setBusy(true);
        try { await props.onPick(file); } catch (err) {
          props.onError(err instanceof ApiError ? err.message : "Ảnh này không mở được, bạn thử ảnh khác nhé");
        }
        input.value = ""; // chọn lại đúng ảnh cũ vẫn được
        setBusy(false);
      }} />
    </label>
  );
}
