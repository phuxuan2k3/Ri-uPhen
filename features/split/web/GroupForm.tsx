import { useRef, useState } from "react";
import { cleanText, NAME_MAX } from "../../../core/text.ts";
import { haptic } from "../../../core/web/feel.ts";
import { messageOf } from "../../../core/web/request.ts";
import { LIMITS, parseMembers, parseTitle, type Member } from "../shared.ts";

/** Tên cuộc vui và danh sách người. Dùng khi tạo nhóm và khi sửa nhóm. */
export function GroupForm(props: {
  title: string; members: Member[]; button: string;
  onChange?: (title: string, members: Member[]) => void;
  onSave: (title: string, members: Member[]) => Promise<void>;
}) {
  const [title, setTitle] = useState(props.title);
  const [members, setMembers] = useState(props.members);
  const [typing, setTyping] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const nameField = useRef<HTMLInputElement>(null);

  const fail = (message: string) => { haptic("error"); setError(message); };
  const update = (nextTitle: string, next: Member[]) => { setTitle(nextTitle); setMembers(next); setError(""); props.onChange?.(nextTitle, next); };

  /** Gõ hay dán "Tí, Na, Bống" thì thêm cả ba. Trả về danh sách mới, null là có tên không dùng được. */
  function add(): Member[] | null {
    const names = typing.split(/[,;\n]/).map(cleanText).filter(Boolean);
    if (!names.length) return members;
    const next = [...members, ...names.map((name) => ({ id: "", name }))];
    const parsed = parseMembers(next, [], 1); // đang thêm dở, chưa cần đủ hai người
    if ("message" in parsed) { fail(parsed.message); return null; }
    update(title, next);
    setTyping("");
    return next;
  }

  async function submit() {
    const everyone = add(); // tên đang gõ dở cũng tính
    if (!everyone) return;
    for (const parsed of [parseTitle(title), parseMembers(everyone)]) if ("message" in parsed) return fail(parsed.message);
    setSaving(true);
    try { await props.onSave(title, everyone); } catch (err) { fail(messageOf(err)); setSaving(false); }
  }

  return (
    <>
      <label className="mt-4 block font-semibold" htmlFor="title">Tên cuộc vui</label>
      <input id="title" className="field mt-1" value={title} maxLength={LIMITS.title} placeholder="Lẩu cua tối thứ Bảy" autoComplete="off" enterKeyHint="next"
        onKeyDown={(e) => { if (e.key === "Enter" && !e.nativeEvent.isComposing) nameField.current?.focus(); }} onChange={(e) => update(e.target.value, members)} />

      <label className="mt-5 block font-semibold" htmlFor="member">Có những ai?</label>
      <div className="mt-1 flex gap-2">
        <input id="member" ref={nameField} className="field min-w-0 flex-1" value={typing} placeholder="Tí, Na, Bống" autoComplete="off" autoCapitalize="words" enterKeyHint="done"
          maxLength={LIMITS.members * NAME_MAX}
          onKeyDown={(e) => { if (e.key === "Enter" && !e.nativeEvent.isComposing) { e.preventDefault(); add(); } }}
          onChange={(e) => { setTyping(e.target.value); setError(""); }} />
        <button data-track="split-them-nguoi" className="btn-line shrink-0" onClick={() => { add(); nameField.current?.focus(); }}>Thêm</button>
      </div>
      <ul className="mt-3 flex flex-wrap gap-2">
        {members.map((m, i) => (
          <li key={m.name} className="pop max-w-full">
            <button data-track="split-bo-nguoi" className="press flex min-h-11 max-w-full items-center gap-2 rounded-xl bg-tint px-4 text-left font-semibold" aria-label={`Bỏ ${m.name}`} onClick={() => update(title, members.toSpliced(i, 1))}>
              <span className="min-w-0 break-words">{m.name}</span><span aria-hidden className="text-xl leading-none text-soft">×</span>
            </button>
          </li>
        ))}
      </ul>
      <div className="mt-5">
        <p role="alert" className="text-red">{error}</p>
        <button data-track="split-luu-nhom" className="btn-main w-full" disabled={saving} onClick={submit}>{saving ? "Chờ xíu…" : props.button}</button>
      </div>
    </>
  );
}
