import { useEffect, useState } from "react";
import { PersonAvatar } from "../../../core/web/Avatar.tsx";
import { ensureMe, meKey } from "../../../core/web/me.ts";
import { request } from "../../../core/web/request.ts";
import type { Member } from "../shared.ts";

interface Face { member: string; person: string; avatar: number }

/** Ai trong nhóm đã vào: bấm ảnh để nhắn riêng. */
export function Faces({ group, members, me }: { group: string; members: Member[]; me?: string }) {
  const [faces, setFaces] = useState<Face[]>([]);
  useEffect(() => {
    let active = true;
    const claim = me ? ensureMe().then(() => request("PUT", `/split/groups/${group}/faces`, { data: { member: me, me: meKey() } })) : Promise.resolve();
    claim.catch(() => { /* lần mở sau thử lại */ })
      .then(() => request<Face[]>("GET", `/split/groups/${group}/faces`))
      .then((list) => active && setFaces(list), () => { /* không có ảnh cũng không sao */ });
    return () => { active = false; };
  }, [group, me]);

  const shown = members.flatMap((m) => faces.filter((f) => f.member === m.id).map((f) => ({ ...f, name: m.name })));
  if (!shown.length) return null;
  return (
    <ul className="mt-3 flex flex-wrap gap-3" aria-label="Ai đã vào nhóm">
      {shown.map((f) => (
        <li key={f.member} className="flex w-16 flex-col items-center text-center">
          <PersonAvatar person={f.person} name={f.name} rev={f.avatar} className="size-12" />
          <span className="w-full truncate text-sm">{f.name}</span>
        </li>
      ))}
    </ul>
  );
}
