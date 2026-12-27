import { useState } from "react";
import { Link } from "wouter";
import { cachedMe } from "./me.ts";
import { Sheet } from "./Sheet.tsx";

/** Ảnh đại diện tròn. Chưa có ảnh thì hiện chữ cái đầu. */
export function Avatar({ person, name, rev, className = "size-10" }: { person?: string | null; name: string; rev?: number | null; className?: string }) {
  return person && rev
    ? <img src={`/api/me/avatar/${person}?v=${rev}`} alt="" className={`shrink-0 rounded-full object-cover ${className}`} />
    : <span aria-hidden className={`grid shrink-0 place-items-center rounded-full bg-tint-strong font-bold text-ink ${className}`}>{[...name.trim()][0]?.toLocaleUpperCase("vi") ?? "?"}</span>;
}

/** Ảnh của người khác, bấm vào thì hỏi DM. Của chính mình hoặc không rõ là ai thì chỉ là ảnh. */
export function PersonAvatar({ person, name, rev, className }: { person?: string | null; name: string; rev?: number | null; className?: string }) {
  const [open, setOpen] = useState(false);
  if (!person || person === cachedMe()?.id) return <Avatar person={person} name={name} rev={rev} className={className} />;
  return (
    <span className="inline-flex shrink-0" onClick={(e) => e.stopPropagation()} onPointerDown={(e) => e.stopPropagation()}>
      <button type="button" data-track="dm-anh" className="press grid min-h-11 min-w-11 place-items-center rounded-full" aria-label={`Ảnh của ${name}, bấm để DM`} onClick={() => setOpen(true)}>
        <Avatar person={person} name={name} rev={rev} className={className} />
      </button>
      {open && (
        <Sheet label={`DM ${name}`} onClose={() => setOpen(false)}>
          <div className="flex flex-col items-center pb-3 text-center text-base font-normal">
            <Avatar person={person} name={name} rev={rev} className="size-28 text-5xl" />
            <p className="mt-2 text-xl font-bold break-words text-ink">{name}</p>
            <p className="mt-1 text-soft">{name} sẽ thấy tên và ảnh của bạn. Gửi trước được 3 tin, {name} đồng ý thì nhắn thoải mái.</p>
            <Link href={`/dm/${person}`} data-track="dm-xin" className="btn-main mt-4 w-full">Gửi DM</Link>
          </div>
        </Sheet>
      )}
    </span>
  );
}
