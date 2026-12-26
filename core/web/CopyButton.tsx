import { useState } from "react";
import { haptic } from "./feel.ts";
import { copyText } from "./share.ts";

/** Nút copy chỉ có icon, xong thì thành dấu tick hai giây. Nơi gọi hiện lời báo trong onDone; false là máy không cho copy. */
export function CopyButton({ text, onDone, track }: { text: string; track?: string; onDone: (ok: boolean) => void }) {
  const [copied, setCopied] = useState(false);
  async function copy() {
    const ok = await copyText(text);
    haptic(ok ? "success" : "error");
    onDone(ok);
    setCopied(ok);
    if (ok) setTimeout(() => setCopied(false), 2000);
  }
  return (
    <button data-track={track} aria-label="Copy link" title="Copy link" className="btn-line w-12 shrink-0 px-0" onClick={copy}>
      <svg key={String(copied)} viewBox="0 0 24 24" aria-hidden className={`size-6 ${copied ? "pop" : ""}`} fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
        {copied ? <path d="M5 12.500l4.500 4.500L19 7.500" /> : <><rect x="9" y="9" width="11" height="11" rx="2.500" /><path d="M15 5.500A1.500 1.500 0 0 0 13.500 4h-8A1.500 1.500 0 0 0 4 5.500v8A1.500 1.500 0 0 0 5.500 15" /></>}
      </svg>
    </button>
  );
}
