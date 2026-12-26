import { useState } from "react";
import { Link, useLocation } from "wouter";
import { loadName, nextName, saveName } from "../../../core/web/name.ts";
import { request } from "../../../core/web/request.ts";
import { track } from "../../../core/web/track.ts";
import type { Group } from "../shared.ts";
import { GroupForm } from "./GroupForm.tsx";
import { knownGroups, loadDraft, rememberGroup, saveDraft } from "./store.ts";

/** Màn đầu của app: tạo nhóm ngay tại chỗ, dưới là các nhóm máy này còn nhớ. */
export function Start() {
  const [, go] = useLocation();
  const [mine] = useState(knownGroups);
  const [name] = useState(() => {
    const known = loadName() || nextName();
    saveName(known);
    return known;
  });
  const [draft] = useState(() => loadDraft() ?? { title: "", names: [name] });

  return (
    <>
      <h1>Hôm nay đi đâu về?</h1>
      <p className="mt-1 text-lg">Ghi ai trả gì, cua tính ai chuyển ai.</p>
      <GroupForm title={draft.title} members={draft.names.map((n) => ({ id: "", name: n }))} button="Tạo nhóm"
        onChange={(title, members) => saveDraft({ title, names: members.map((m) => m.name) })}
        onSave={async (title, members) => {
          const { group, token } = await request<{ group: Group; token: string }>("POST", "/split/groups", { data: { title, members } });
          track("split-co-nhom");
          rememberGroup(group.id, { title: group.title, token, me: group.members.find((m) => m.name === name)?.id });
          saveDraft(null);
          go(`/split/${group.id}`);
        }} />

      {mine.length > 0 && (
        <section className="mt-6">
          <h2>Nhóm của bạn</h2>
          <ul className="sheet mt-2 divide-y divide-line py-1">
            {mine.map((g) => (
              <li key={g.id}>
                <Link data-track="split-mo-cu" href={`/split/${g.id}`} className="flex min-h-12 items-center justify-between gap-3">
                  <span className="min-w-0 truncate">{g.title}</span>
                  <span className="shrink-0 text-soft">{new Date(g.at).toLocaleDateString("vi-VN")}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
