import { useCallback, useEffect, useRef, useState } from "react";
import { Avatar } from "../../../core/web/Avatar.tsx";
import { CommentBar } from "../../../core/web/CommentBar.tsx";
import { haptic } from "../../../core/web/feel.ts";
import { ensureMe, meKey } from "../../../core/web/me.ts";
import { PushToggle } from "../../../core/web/PushToggle.tsx";
import { enablePush, pushState } from "../../../core/web/push.ts";
import { messageOf, request } from "../../../core/web/request.ts";
import { track } from "../../../core/web/track.ts";
import { useViewHeight } from "../../../core/web/viewport.ts";
import { LIMITS, parseMessage, type Talk as TalkData } from "../shared.ts";

export function Talk({ id }: { id: string }) {
  const [talk, setTalk] = useState<TalkData | null>(null);
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);
  const list = useRef<HTMLDivElement>(null);
  useViewHeight();

  const refresh = useCallback(async () => setTalk(await request<TalkData>("GET", `/dm/with/${id}`, { token: meKey() })), [id]);
  useEffect(() => {
    let timer = 0;
    ensureMe()
      .then(async () => {
        await refresh();
        if (pushState() === "on") enablePush().catch(() => { /* vẫn còn cái chuông trong app */ });
        timer = window.setInterval(() => { if (!document.hidden) refresh().catch(() => { /* lần sau thử lại */ }); }, 4000);
      })
      .catch((err) => setError(messageOf(err)));
    return () => clearInterval(timer);
  }, [refresh]);
  const last = talk?.messages.at(-1)?.id;
  useEffect(() => { // tin mới thì xuống cuối; bàn phím mở làm khung thấp lại cũng vậy
    const box = list.current;
    if (!box) return;
    const toEnd = () => box.scrollTo(0, box.scrollHeight);
    toEnd();
    const watch = new ResizeObserver(toEnd);
    watch.observe(box);
    return () => watch.disconnect();
  }, [last]);

  async function send() {
    const parsed = parseMessage(text);
    if ("problem" in parsed) { haptic("error"); return setError(parsed.problem.message); }
    setSending(true);
    setError("");
    try {
      await request("POST", `/dm/with/${id}`, { data: { text: parsed.text }, token: meKey() });
      setText("");
      track("dm-gui");
      await refresh();
    } catch (err) { setError(messageOf(err)); haptic("error"); }
    setSending(false);
  }

  const left = LIMITS.pending - (talk?.messages.filter((m) => m.mine).length ?? 0);
  const call = (method: string, path: string, data: unknown) => {
    setError("");
    request(method, path, { data, token: meKey() }).then(refresh).catch((err) => setError(messageOf(err)));
  };

  if (!talk) return error ? <><h1>Chưa mở được</h1><p className="mt-3 text-lg">{error}</p></> : <p role="status" className="text-lg">Đang mở…</p>;

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-3">
        <Avatar person={talk.them.id} name={talk.them.name} rev={talk.them.avatar} className="size-12" />
        <h1 className="min-w-0 flex-1 truncate">{talk.them.name}</h1>
        <button data-track="dm-chan" className="link shrink-0" onClick={() => call("PUT", `/dm/blocks/${id}`, { on: !talk.blocked })}>{talk.blocked ? "Bỏ chặn" : "Chặn"}</button>
      </div>
      <div ref={list} className="min-h-0 flex-1 overflow-y-auto overscroll-contain pb-3">
      <PushToggle label="Báo về máy khi có DM" iphone="iPhone chỉ báo được khi mở từ màn hình chính: bấm Chia sẻ, chọn Thêm vào MH chính rồi mở Rieuphen từ đó." />
      {talk.state === "none" && <p className="sheet mt-4">Gửi trước được {LIMITS.pending} tin. {talk.them.name} đồng ý thì nhắn thoải mái.</p>}
      {talk.state === "asked" && (
        <div className="sheet mt-4">
          <p>{talk.them.name} muốn DM bạn.</p>
          <div className="mt-3 flex gap-3">
            <button data-track="dm-dong-y" className="btn-main flex-1" onClick={() => call("PUT", `/dm/requests/${id}`, { accept: true })}>Đồng ý</button>
            <button data-track="dm-tu-choi" className="btn-line" onClick={() => call("PUT", `/dm/requests/${id}`, { accept: false })}>Thôi</button>
          </div>
        </div>
      )}
      <ul className="mt-4 flex flex-col gap-1.5" aria-live="polite">
        {talk.state === "open" && !talk.messages.length && <li className="text-soft">Chưa ai nói gì. Mở lời đi.</li>}
        {talk.messages.map((m) => (
          <li key={m.id} className={`max-w-[82%] rounded-xl px-3.5 py-2 leading-snug [overflow-wrap:anywhere] ${m.mine ? "self-end bg-brand text-on-brand" : "self-start bg-tint"}`}>{m.text}</li>
        ))}
      </ul>
      {talk.state === "waiting" && <p className="mt-3 text-sm text-soft" role="status">{left > 0 ? `Còn gửi được ${left} tin. Đợi ${talk.them.name} đồng ý nha.` : `Hết ${LIMITS.pending} tin rồi, đợi ${talk.them.name} đồng ý nha.`}</p>}
      </div>
      {talk.state === "asked" || (talk.state === "waiting" && left <= 0) ? <p role="alert" className="bottom-bar text-red">{error}</p> : <form className="bottom-bar -mx-4 border-t border-line bg-paper px-4 pt-2" onSubmit={(e) => { e.preventDefault(); if (!sending && text.trim()) void send(); }}>
        <p role="alert" className="text-red">{error}</p>
        <CommentBar label="Tin DM" placeholder="DM..." maxLength={LIMITS.text} value={text} onChange={(v) => { setText(v); setError(""); }}>
          <button data-track="dm-gui" className="press min-h-12 shrink-0 px-5 font-semibold text-ink disabled:opacity-40" onMouseDown={(e) => e.preventDefault()} disabled={!text.trim() || sending}>Gửi</button>
        </CommentBar>
      </form>}
    </div>
  );
}
