import type { ReactNode } from "react";

/** Thanh nhập chữ tròn, nền xám, không viền. */
export function CommentBar(props: { label: string; placeholder?: string; maxLength: number; value: string; onChange: (text: string) => void; className?: string; disabled?: boolean; autoFocus?: boolean; children?: ReactNode }) {
  return (
    <div className={`flex items-center rounded-full bg-tint focus-within:outline-2 focus-within:outline-text ${props.className ?? ""}`}>
      <input autoFocus={props.autoFocus} className="min-h-12 min-w-0 flex-1 bg-transparent px-5 text-base outline-none placeholder:text-soft" value={props.value} maxLength={props.maxLength}
        disabled={props.disabled} aria-label={props.label} placeholder={props.placeholder ?? "Bình luận..."} enterKeyHint={props.children ? "send" : "done"} autoComplete="off"
        onKeyDown={(e) => { if (e.key === "Enter" && !props.children) e.currentTarget.blur(); }}
        onChange={(e) => props.onChange(e.target.value)} />
      {props.children}
    </div>
  );
}
