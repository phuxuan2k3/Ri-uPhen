import { useState } from "react";
import { useLocation } from "wouter";
import { cachedMe, ensureMe, meKey } from "./me.ts";
import { messageOf, request } from "./request.ts";
import { Sheet } from "./Sheet.tsx";

/** Ảnh đại diện tròn. Chưa có ảnh thì hiện chữ cái đầu. */
export function Avatar({ person, name, rev, className = "size-10" }: { person?: string | null; name: string; rev?: number | null; className?: string }) {
  return person && rev
    ? <img src={`/api/me/avatar/${person}?v=${rev}`} alt="" className={`shrink-0 rounded-full object-cover ${className}`} />
    : <span aria-hidden className={`grid shrink-0 place-items-center rounded-full bg-tint-strong font-bold text-ink ${className}`}>{[...name.trim()][0]?.toLocaleUpperCase("vi") ?? "?"}</span>;
}

/** Ảnh của người khác, bấm vào thì hỏi nhắn riêng. Của chính mình hoặc không rõ là ai thì chỉ là ảnh. */
export function PersonAvatar({ person, name, rev, className }: { person?: string | null; name: string; rev?: number | null; className?: string }) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [, go] = useLocation();
  if (!person || person === cachedMe()?.id) return <Avatar person={person} name={name} rev={rev} className={className} />;

  async function ask() {
    setBusy(true);
    try {
      await ensureMe();
      await request("POST", `/dm/requests/${person}`, { data: {}, token: meKey() });
      go(`/dm/${person}`);
    } catch (err) { setError(messageOf(err)); setBusy(false); }
  }
  return (
    <span className="inline-flex shrink-0" onClick={(e) => e.stopPropagation()} onPointerDown={(e) => e.stopPropagation()}>
      <button type="button" data-track="dm-anh" className="press grid min-h-11 min-w-11 place-items-center rounded-full" aria-label={`Ảnh của ${name}, bấm để nhắn riêng`} onClick={() => { setError(""); setBusy(false); setOpen(true); }}>
        <Avatar person={person} name={name} rev={rev} className={className} />
      </button>
      {open && (
        <Sheet label={`Nhắn riêng với ${name}`} onClose={() => setOpen(false)}>
          <div className="flex flex-col items-center pb-3 text-center text-base font-normal">
            <Avatar person={person} name={name} rev={rev} className="size-28 text-5xl" />
            <p className="mt-2 text-xl font-bold break-words text-ink">{name}</p>
            <p className="mt-1 text-soft">{name} sẽ thấy tên và ảnh của bạn. Đồng ý thì hai bên mới nhắn được.</p>
            <button type="button" data-track="dm-xin" className="btn-main mt-4 w-full" disabled={busy} onClick={ask}>Gửi yêu cầu nhắn riêng</button>
            <p role="alert" className="text-red">{error}</p>
          </div>
        </Sheet>
      )}
    </span>
  );
}
