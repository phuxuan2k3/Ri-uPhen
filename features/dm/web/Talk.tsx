import { useCallback, useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { Avatar } from "../../../core/web/Avatar.tsx";
import { CommentBar } from "../../../core/web/CommentBar.tsx";
import { haptic } from "../../../core/web/feel.ts";
import { Camera } from "../../../core/web/icons.tsx";
import { base64, useObjectUrl } from "../../../core/web/media.ts";
import { PhotoButton } from "../../../core/web/PhotoButton.tsx";
import { compress } from "../../../core/web/photo.ts";
import { canRecord, Recorder } from "../../../core/web/Recorder.tsx";
import { TapMedia } from "../../../core/web/TapMedia.tsx";
import { ensureMe, meKey } from "../../../core/web/me.ts";
import { ReactionChips, ReactionPicker, ReactorSheet } from "../../../core/web/Reactions.tsx";
import { Sheet } from "../../../core/web/Sheet.tsx";
import { Quote, ReplyBar, SwipeReply } from "../../../core/web/Reply.tsx";
import { PushToggle } from "../../../core/web/PushToggle.tsx";
import { enablePush, pushState } from "../../../core/web/push.ts";
import { messageOf, request } from "../../../core/web/request.ts";
import { track } from "../../../core/web/track.ts";
import { useViewHeight } from "../../../core/web/viewport.ts";
import { LIMITS, parseMessage, type Line, type Talk as TalkData } from "../shared.ts";

export function Talk({ id }: { id: string }) {
  const [talk, setTalk] = useState<TalkData | null>(null);
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);
  const [file, setFile] = useState<{ kind: "photo" | "audio"; blob: Blob } | null>(null);
  const fileUrl = useObjectUrl(file?.blob ?? null);
  const list = useRef<HTMLDivElement>(null);
  const [picked, setPicked] = useState(0);
  const [whoOf, setWhoOf] = useState(0);
  const [reply, setReply] = useState<Line | null>(null);
  const form = useRef<HTMLFormElement>(null);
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

  async function sendFile() {
    if (!file) return;
    setSending(true);
    setError("");
    try {
      await request("POST", "/dm/media", { data: { to: id, [file.kind]: await base64(file.blob) }, token: meKey(), timeout: 40_000 });
      setFile(null);
      track("dm-gui");
      await refresh();
    } catch (err) { setError(messageOf(err)); haptic("error"); }
    setSending(false);
  }

  async function send() {
    const parsed = parseMessage(text);
    if ("problem" in parsed) { haptic("error"); return setError(parsed.problem.message); }
    setSending(true);
    setError("");
    try {
      await request("POST", `/dm/with/${id}`, { data: { text: parsed.text, reply: reply?.id }, token: meKey() });
      setText("");
      setReply(null);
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

  const quoted = (m: Line) => (m.media === "photo" ? "Một ảnh" : m.media ? "Một đoạn ghi âm" : m.text.slice(0, 100));
  const canReply = talk ? talk.state !== "asked" && !(talk.state === "waiting" && left <= 0) : false;
  function answer(m: Line) { // ngay trong cú chạm để bàn phím chịu mở
    flushSync(() => setReply(m));
    form.current?.querySelector<HTMLInputElement>("input:not([type=file])")?.focus();
  }
  const react = (message: number, r: number) => call("PUT", `/dm/react/${message}`, { r });
  if (!talk) return error ? <><h1>Chưa mở được</h1><p className="mt-3 text-lg">{error}</p></> : <p role="status" className="text-lg">Đang mở…</p>;

  const reactors = (message: number) => {
    const m = talk.messages.find((x) => x.id === message);
    return [{ name: "Bạn", r: m?.my ?? -1 }, { name: talk.them.name, r: m?.their ?? -1 }].filter((p) => p.r >= 0);
  };

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-3">
        <Avatar person={talk.them.id} name={talk.them.name} rev={talk.them.avatar} className="size-12" />
        <h1 className="min-w-0 flex-1 truncate">{talk.them.name}</h1>
        <button data-track="dm-chan" className="link shrink-0" onClick={() => call("PUT", `/dm/blocks/${id}`, { on: !talk.blocked })}>{talk.blocked ? "Bỏ chặn" : "Chặn"}</button>
      </div>
      <div ref={list} className="min-h-0 flex-1 touch-pan-y touch-pinch-zoom overflow-y-auto overscroll-contain pb-3">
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
        {talk.messages.map((m) => {
          const bubble = `max-w-[82%] rounded-xl px-3.5 py-2 text-left leading-snug [overflow-wrap:anywhere] ${m.mine ? "bg-brand text-on-brand" : "bg-tint"}`;
          const content = m.media ? <TapMedia url={`/api/dm/media/${m.id}`} kind={m.media} token={meKey()} code="dm-xem" alt={m.mine ? "Ảnh bạn gửi" : `Ảnh của ${talk.them.name}`} /> : m.text;
          return (
            <li key={m.id}>
              <SwipeReply onReply={canReply ? () => answer(m) : undefined} className={`flex flex-col ${m.mine ? "items-end" : "items-start"}`}>
              {m.reply && <Quote name={m.reply.mine ? "Bạn" : talk.them.name} text={m.reply.text} />}
              {talk.state !== "open" ? <div className={bubble}>{content}</div> : m.media ? (
                <div className={`flex max-w-full items-center gap-1 ${m.mine ? "flex-row-reverse" : ""}`}>
                  <div className={bubble}>{content}</div>
                  <button type="button" data-track="dm-mo-tin" aria-label="Thả cảm xúc" aria-haspopup="dialog" className="press size-11 shrink-0 rounded-full bg-tint font-semibold text-ink" onClick={() => setPicked(m.id)}>…</button>
                </div>
              ) : <button type="button" data-track="dm-mo-tin" aria-haspopup="dialog" className={`press min-h-11 ${bubble}`} onClick={() => setPicked(m.id)}>{content}</button>}
              <ReactionChips reacts={m.reacts} mine={m.my} code="dm-tha" className={m.mine ? "mr-2" : "ml-2"} onReact={(r) => react(m.id, r)} onWho={() => setWhoOf(m.id)} />
              </SwipeReply>
            </li>
          );
        })}
      </ul>
      {talk.state === "waiting" && <p className="mt-3 text-sm text-soft" role="status">{left > 0 ? `Còn gửi được ${left} tin. Đợi ${talk.them.name} đồng ý nha.` : `Hết ${LIMITS.pending} tin rồi, đợi ${talk.them.name} đồng ý nha.`}</p>}
      </div>
      {talk.state === "asked" || (talk.state === "waiting" && left <= 0) ? <p role="alert" className="bottom-bar text-red">{error}</p> : <form ref={form} className="bottom-bar -mx-4 border-t border-line bg-paper px-4 pt-2" onSubmit={(e) => { e.preventDefault(); if (!sending && text.trim()) void send(); }}>
        <p role="alert" className="text-red">{error}</p>
        {reply && <ReplyBar name={reply.mine ? "chính mình" : talk.them.name} text={quoted(reply)} code="dm-bo-tra-loi" onCancel={() => setReply(null)} />}
        {file && fileUrl && (
          <div className="mb-2">
            {file.kind === "photo" ? <img src={fileUrl} alt="Ảnh sẽ gửi" className="max-h-40 w-full rounded-xl object-contain" /> : <audio src={fileUrl} controls className="w-full" />}
            <div className="mt-2 flex gap-3">
              <button type="button" data-track="dm-gui" className="btn-main flex-1" disabled={sending} onClick={() => void sendFile()}>{sending ? "Đang gửi…" : file.kind === "photo" ? "Gửi ảnh" : "Gửi ghi âm"}</button>
              <button type="button" data-track="dm-bo" className="btn-line" disabled={sending} onClick={() => setFile(null)}>Bỏ</button>
            </div>
          </div>
        )}
        <CommentBar label="Tin DM" placeholder="DM..." maxLength={LIMITS.text} value={text} onChange={(v) => { setText(v); setError(""); }}>
          {talk.state === "open" && !text.trim() && !file ? (
            <div className="flex shrink-0 items-center gap-1 pr-1">
              <span data-track="dm-anh-gui">
                <PhotoButton label="Gửi ảnh" className="press grid size-12 place-items-center rounded-xl p-2.5 text-ink" onError={setError}
                  onPick={async (picked) => { setFile({ kind: "photo", blob: await compress(picked, 1080, LIMITS.photoBytes) }); setError(""); }}><Camera /></PhotoButton>
              </span>
              {canRecord() && <Recorder seconds={LIMITS.audioSeconds} bytes={LIMITS.audioBytes} code="dm-ghi" onError={setError} onDone={(blob) => { setFile({ kind: "audio", blob }); setError(""); }} />}
            </div>
          ) : (
            <button data-track="dm-gui" className="press min-h-12 shrink-0 px-5 font-semibold text-ink disabled:opacity-40" onMouseDown={(e) => e.preventDefault()} disabled={!text.trim() || sending}>Gửi</button>
          )}
        </CommentBar>
      </form>}
      {picked > 0 && (
        <Sheet label="Thả cảm xúc" onClose={() => setPicked(0)}>
          <ReactionPicker mine={talk.messages.find((m) => m.id === picked)?.my ?? -1} code="dm-tha" onReact={(r) => { react(picked, r); setPicked(0); }} />
          {canReply && <button type="button" data-track="dm-tra-loi" className="press mt-3 block min-h-12 w-full border-t border-line text-left font-semibold text-ink"
            onClick={() => { const m = talk.messages.find((x) => x.id === picked); setPicked(0); if (m) answer(m); }}>Trả lời</button>}
        </Sheet>
      )}
      {whoOf > 0 && <ReactorSheet list={reactors(whoOf)} onClose={() => setWhoOf(0)} />}
    </div>
  );
}
