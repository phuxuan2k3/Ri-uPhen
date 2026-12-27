import { ensureMe, meKey } from "../../../core/web/me.ts";
import { useState } from "react";
import { useLocation, useSearch } from "wouter";
import { cleanText, NAME_MAX, parseName } from "../../../core/text.ts";
import { haptic } from "../../../core/web/feel.ts";
import { loadName, nextName, saveName } from "../../../core/web/name.ts";
import { messageOf, request } from "../../../core/web/request.ts";
import { track } from "../../../core/web/track.ts";
import { ownedBox, rememberBox } from "./store.ts";

/** Màn đầu của app: máy có hộp rồi thì vào thẳng, chưa thì tạo. */
export function Start() {
  const [, go] = useLocation();
  const source = new URLSearchParams(useSearch()).get("from") ?? undefined;
  const [name, setName] = useState(() => loadName() || nextName());
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const mine = ownedBox();

  async function create() {
    const parsed = parseName(cleanText(name) || nextName());
    if ("problem" in parsed) return setError(parsed.problem.message);
    setBusy(true);
    setError("");
    try {
      const me = await ensureMe(parsed.name).then(meKey, () => undefined);
      const box = await request<{ id: string; token: string }>("POST", "/ask/boxes", { data: { name: parsed.name, source, me } });
      if (!loadName()) saveName(parsed.name);
      rememberBox({ ...box, name: parsed.name, createdAt: Date.now() });
      track("ask-co-link");
      if (source) track("ask-lan");
      haptic("success");
      go(`/ask/${box.id}`);
    } catch (err) {
      setError(messageOf(err));
      setBusy(false);
    }
  }

  return (
    <>
      <h1>Hỏi ẩn danh</h1>
      <p className="mt-3 text-lg">Gửi link cho mọi người, hỏi mọi thứ trên đời...</p>
      {mine ? (
        <button className="btn-main mt-6 w-full" onClick={() => go(`/ask/${mine.id}`)}>Tạo link hỏi</button>
      ) : (
        <form className="sheet mt-6" onSubmit={(e) => { e.preventDefault(); void create(); }}>
          <label htmlFor="ask-name" className="font-semibold">Bạn là</label>
          <input id="ask-name" className="field mt-2" value={name} maxLength={NAME_MAX} autoComplete="nickname" autoCapitalize="words" enterKeyHint="go" onChange={(e) => { setName(e.target.value); setError(""); }} />
          <p role="alert" className="min-h-6 text-red">{error}</p>
          <button data-track="ask-nut-tao" className="btn-main mt-1 w-full" disabled={busy}>{busy ? "Đang tạo…" : "Lấy link hỏi lén"}</button>
        </form>
      )}
    </>
  );
}
