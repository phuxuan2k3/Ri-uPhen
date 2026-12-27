import { useEffect, useState } from "react";
import { Link, useLocation, useSearch } from "wouter";
import { cleanText, NAME_MAX, parseName } from "../../../core/text.ts";
import { haptic } from "../../../core/web/feel.ts";
import { Shuffle } from "../../../core/web/icons.tsx";
import { ensureMe, meKey } from "../../../core/web/me.ts";
import { loadName, nextName, saveName } from "../../../core/web/name.ts";
import { messageOf, request } from "../../../core/web/request.ts";
import { track } from "../../../core/web/track.ts";
import { LIMITS, parseTopic } from "../shared.ts";
import { refreshInbox, useInbox } from "./inbox.ts";
import { ownedBoxes, rememberBox } from "./store.ts";
import { randomTopic } from "./topics.ts";

/** Danh sách link hỏi của mình, và ô tạo link mới. */
export function Start() {
  const [, go] = useLocation();
  const source = new URLSearchParams(useSearch()).get("from") ?? undefined;
  const [name, setName] = useState(() => loadName() || nextName());
  const [topic, setTopic] = useState("");
  const [spins, setSpins] = useState(0);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const { fresh } = useInbox();
  useEffect(() => { refreshInbox().catch(() => { /* lần sau thử lại */ }); }, []);
  const mine = ownedBoxes();

  async function create() {
    const parsed = parseName(cleanText(name) || nextName());
    if ("problem" in parsed) return setError(parsed.problem.message);
    const about = parseTopic(topic);
    if ("problem" in about) return setError(about.problem.message);
    setBusy(true);
    setError("");
    try {
      const me = await ensureMe(parsed.name).then(meKey, () => undefined);
      const box = await request<{ id: string; token: string }>("POST", "/ask/boxes", { data: { name: parsed.name, topic: about.topic, source, me } });
      if (!loadName()) saveName(parsed.name);
      rememberBox({ ...box, name: parsed.name, topic: about.topic, createdAt: Date.now() });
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
      {mine.length > 0 && (
        <ul aria-label="Các link của bạn" className="sheet mt-4 divide-y divide-line py-1">
          {mine.map((b) => (
            <li key={b.id}>
              <Link data-track="ask-mo-link" href={`/ask/${b.id}`} className="flex min-h-12 items-center justify-between gap-3">
                <span className="min-w-0 py-2">
                  <span className="block truncate font-semibold text-ink">{b.topic || "Hỏi gì cũng được"}</span>
                  <span className="block truncate text-sm text-soft">ký tên {b.name}, tạo ngày {new Date(b.createdAt).toLocaleDateString("vi-VN")}</span>
                </span>
                {fresh[b.id]
                  ? <span className="shrink-0 rounded-full bg-danger px-2.5 py-0.5 text-sm font-semibold text-white">{fresh[b.id]} mới</span>
                  : <span aria-hidden className="shrink-0 text-xl text-ink">→</span>}
              </Link>
            </li>
          ))}
        </ul>
      )}
      {mine.length >= LIMITS.boxes ? <p className="mt-4 text-soft">Đủ {LIMITS.boxes} link rồi. Xóa bớt một cái để tạo tiếp.</p> : (
        <form className="sheet mt-4" onSubmit={(e) => { e.preventDefault(); void create(); }}>
          {mine.length > 0 && <h2 className="mb-2">Tạo thêm link</h2>}
          <label htmlFor="ask-name" className="font-semibold">Bạn là</label>
          <input id="ask-name" className="field mt-2" value={name} maxLength={NAME_MAX} autoComplete="nickname" autoCapitalize="words" onChange={(e) => { setName(e.target.value); setError(""); }} />
          <label htmlFor="ask-topic" className="mt-3 block font-semibold">Chủ đề <span className="font-normal text-soft">(không bắt buộc)</span></label>
          <div className="mt-2 flex gap-2">
            <input id="ask-topic" key={spins} className={`field min-w-0 flex-1 ${spins ? "pop" : ""}`} value={topic} maxLength={LIMITS.topic} enterKeyHint="go" placeholder="Hỏi gì cũng được" onChange={(e) => { setTopic(e.target.value); setError(""); }} />
            <button data-track="ask-xao" type="button" aria-label="Lấy chủ đề ngẫu nhiên" className="press grid size-12 shrink-0 place-items-center rounded-xl bg-tint text-ink" onClick={() => { setTopic(randomTopic(topic)); setSpins(spins + 1); setError(""); }}>
              <span className="spin" style={{ transform: `rotate(${spins * -180}deg)` }}><Shuffle /></span>
            </button>
          </div>
          <p role="alert" className="min-h-6 text-red">{error}</p>
          <button data-track="ask-nut-tao" className="btn-main mt-1 w-full" disabled={busy}>{busy ? "Đang tạo…" : "Lấy link hỏi lén"}</button>
        </form>
      )}
    </>
  );
}
