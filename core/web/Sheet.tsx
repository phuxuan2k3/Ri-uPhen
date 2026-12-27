import { useEffect, useRef, type ReactNode } from "react";

/** Tấm trượt lên từ đáy. Dùng <dialog> nên nút Back của Android, phím Esc và chạm ra ngoài đều đóng được. */
export function Sheet({ label, onClose, children }: { label: string; onClose: () => void; children: ReactNode }) {
  const box = useRef<HTMLDialogElement>(null);
  useEffect(() => { box.current!.showModal(); box.current!.focus(); /* kẻo nút đầu tiên bị viền đen trên iPhone */ }, []);
  return (
    <dialog ref={box} tabIndex={-1} aria-label={label} onClose={onClose} onClick={(e) => { if (e.target === e.currentTarget) e.currentTarget.close(); }}
      onTouchStart={(e) => e.stopPropagation()} // vuốt trong tấm này không phải là lùi trang
      style={{ bottom: "calc(100dvh - var(--view-top, 0px) - var(--view-height, 100dvh))" }} // nằm trên bàn phím
      className="chat-sheet fixed inset-x-0 top-auto mx-auto my-0 max-h-(--view-height,100dvh) w-full max-w-xl overflow-y-auto overscroll-contain rounded-t-xl bg-surface text-text outline-none backdrop:bg-black/45">
      <div className="bottom-bar px-4 pt-4">{children}</div>
    </dialog>
  );
}
