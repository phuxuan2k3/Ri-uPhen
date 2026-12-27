import { PersonAvatar } from "../../../core/web/Avatar.tsx";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { flushSync } from "react-dom";
import { Link } from "wouter";
import { CommentBar } from "../../../core/web/CommentBar.tsx";
import { haptic } from "../../../core/web/feel.ts";
import { Camera, Crab } from "../../../core/web/icons.tsx";
import { base64, useObjectUrl } from "../../../core/web/media.ts";
import { ReactionChips, ReactorSheet } from "../../../core/web/Reactions.tsx";
import { Quote, ReplyBar, SwipeReply } from "../../../core/web/Reply.tsx";
import { PhotoButton } from "../../../core/web/PhotoButton.tsx";
import { compress } from "../../../core/web/photo.ts";
import { canRecord, Recorder } from "../../../core/web/Recorder.tsx";
import { messageOf, request } from "../../../core/web/request.ts";
import { TapMedia } from "../../../core/web/TapMedia.tsx";
import { loadName, nextName, saveName } from "../../../core/web/name.ts";
import { enablePush, pushState } from "../../../core/web/push.ts";
import { copyText, shareNative } from "../../../core/web/share.ts";
import { load, save } from "../../../core/web/storage.ts";
import { useViewHeight } from "../../../core/web/viewport.ts";
import { markRead } from "./unread.ts";
import { track } from "../../../core/web/track.ts";
import { LIMITS, mediaLabel, messageProblem, nameOf, PUBLIC_ROOM, tidy, typingLine, type Message, type Quoted } from "../shared.ts";
import { Connection } from "./connection.ts";
import { MessageSheet, type Action } from "./MessageSheet.tsx";
import { NameSheet } from "./NameSheet.tsx";
import { linesOf, type Pending, type Stop } from "./state.ts";
import { deviceKey, loadBlocked, randomKey, saveBlocked, visitRoom } from "./store.ts";

const STOPS: Record<Stop, { title: string; text: string; mood: "cry" | "dead" | "sweat"; button: "new" | "name" }> = {
  off: { title: "Phòng chung đang nghỉ", text: "Chợ dọn dẹp chút. Trong lúc chờ, bạn mở phòng riêng tám với bạn bè nha.", mood: "dead", button: "new" },
  full: { title: "Đông nghẹt rồi", text: "Phòng hết chỗ đứng. Bạn mở phòng riêng rồi rủ bạn bè qua nha.", mood: "sweat", button: "new" },
  kicked: { title: "Bạn bị mời ra rồi", text: "Chủ phòng không cho vô lại. Mở phòng của bạn thì bạn làm chủ.", mood: "cry", button: "new" },
  locked: { title: "Phòng khóa cửa rồi", text: "Chủ phòng không nhận thêm người. Nhắn chủ phòng mở cửa thử coi.", mood: "sweat", button: "new" },
  gone: { title: "Phòng này giải tán rồi", text: "Phòng vắng một ngày là tự xóa, hoặc link bị thiếu chữ.", mood: "dead", button: "new" },
  name: { title: "Tên này chợ không cho vô", text: "Đổi tên khác hiền hơn xíu nha.", mood: "sweat", button: "name" },
};

/** Một phòng chat. Phòng chung và phòng riêng dùng chung màn này. */
export function Room({ id }: { id: string }) {
  useViewHeight();
  const [name, setName] = useState(() => {
    const known = loadName() || nextName();
    saveName(known);
    return known;
  });
  const [link, setLink] = useState(() => new Connection(id, name));
  useEffect(() => { link.open(); return () => link.close(); }, [link]);
  const s = useSyncExternalStore(link.subscribe, link.snapshot);
  const isPublic = id === PUBLIC_ROOM;

  const [text, setText] = useState("");
  const [problem, setProblem] = useState("");
  const [picked, setPicked] = useState<Message | null>(null);
  const [naming, setNaming] = useState(false);
  const [blocked, setBlocked] = useState(() => loadBlocked(id));
  const [warned, setWarned] = useState(() => !isPublic || load("chat:warned", false));
  const [push, setPush] = useState(pushState);
  const [asked, setAsked] = useState(() => load("chat:asked-push", false));
  const dismiss = () => { setAsked(true); save("chat:asked-push", true); };
  const lines = useMemo(() => linesOf(s.messages, blocked, Date.now()), [s.messages, blocked]);

  // Đang đứng cuối thì bám theo tin mới, đang đọc tin cũ thì đứng yên và báo số tin mới
  const list = useRef<HTMLDivElement>(null);
  const form = useRef<HTMLFormElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  const stuck = useRef(true);
  const top = useRef(0);
  const touching = useRef(false); // tay còn trên màn hình thì không tự cuộn
  const [unseen, setUnseen] = useState(0);
  const lastId = lines.at(-1)?.m.id ?? 0;
  const seenId = useRef(0);
  const toEnd = () => { stuck.current = true; list.current?.scrollTo(0, list.current.scrollHeight); };
  useLayoutEffect(() => {
    if (stuck.current) { if (!touching.current) toEnd(); seenId.current = lastId; } else setUnseen(lines.filter((l) => l.m.id > seenId.current).length);
  }, [lines, s.outbox.length]);
  const ready = !s.stop && !!s.room;
  useEffect(() => { if (lastId) markRead(id, lastId); }, [id, lastId]); // đang mở phòng là coi như đã xem
  useEffect(() => { // bàn phím mở hay cảm xúc làm tin cao thêm thì vẫn ở cuối
    if (!list.current || !inner.current) return;
    const watch = new ResizeObserver(() => { if (stuck.current && !touching.current) toEnd(); });
    watch.observe(list.current);
    watch.observe(inner.current);
    return () => watch.disconnect();
  }, [ready]);

  // Vô được phòng thì nhớ phòng; đã cho phép báo từ trước thì đăng ký luôn
  useEffect(() => {
    if (!ready) return;
    visitRoom(id);
    if (pushState() === "on") enablePush().catch(() => { /* vẫn còn cái chuông trong app */ });
  }, [id, ready]);

  const [file, setFile] = useState<{ kind: "photo" | "audio"; blob: Blob; cid: string } | null>(null);
  const fileUrl = useObjectUrl(file?.blob ?? null);
  const [whoOf, setWhoOf] = useState(0);
  const [reply, setReply] = useState<Quoted | null>(null);
  const [sending, setSending] = useState(false);
  const pick = (kind: "photo" | "audio", blob: Blob) => { setFile({ kind, blob, cid: randomKey(12) }); setProblem(""); };
  async function sendFile() {
    if (!file) return;
    setSending(true);
    setProblem("");
    try {
      await request("POST", "/chat/media", { data: { room: id, cid: file.cid, [file.kind]: await base64(file.blob) }, token: deviceKey(), timeout: 40_000 });
      stuck.current = true;
      setFile(null);
      track("chat-nhan");
    } catch (err) { setProblem(messageOf(err)); haptic("error"); }
    setSending(false);
  }

  // Gõ "@" thì gợi ý những người vừa nói trong phòng
  const tag = /(?:^|\s)@([^@]{0,30})$/.exec(text);
  const who = tag ? [...new Map(s.messages.map((m) => [m.who.id, m.who])).values()].reverse()
    .filter((w) => w.id !== s.me?.id && !blocked.includes(w.id) && nameOf(w).toLocaleLowerCase("vi").startsWith(tag[1]!.toLocaleLowerCase("vi"))).slice(0, 4) : [];
  function mention(name: string) {
    setText(`${text.slice(0, text.length - tag![1]!.length)}${name} `.slice(0, LIMITS.text));
    form.current?.querySelector("input")?.focus();
  }

  const typing = typingLine(s.typing.filter((t) => t.who.id !== s.me?.id && !blocked.includes(t.who.id)).map((t) => nameOf(t.who)));

  function rename(next: string) {
    setNaming(false);
    if (next === name && !s.stop) return;
    saveName(next);
    setName(next);
    setLink(new Connection(id, next)); // vào lại bằng tên mới, máy chủ cấp lại đuôi số
  }
  async function shareLink() {
    const url = `${location.origin}/chat/${id}`; // đúng cái link, không kèm mã chủ phòng
    if (await shareNative({ url })) return;
    link.note((await copyText(url)) ? "Đã chép link, dán cho bạn bè đi" : url);
  }
  function act(action: Action) {
    const m = picked!;
    setPicked(null);
    if (action === "reply") answer(m);
    if (action === "report") link.act({ t: "report", id: m.id });
    if (action === "del") link.act({ t: "del", id: m.id });
    if (action === "kick") link.act({ t: "kick", by: m.who.id });
    if (action === "block") {
      const next = [...blocked, m.who.id];
      setBlocked(next);
      saveBlocked(id, next);
      link.note(`Đã chặn ${nameOf(m.who)}. Họ không biết đâu.`);
    }
  }
  function answer(m: Message) { // vẽ xong rồi đặt con trỏ, ngay trong cú chạm để bàn phím chịu mở
    flushSync(() => setReply({ id: m.id, who: m.who.id, name: nameOf(m.who), text: m.media ? mediaLabel(m.media) : m.text.slice(0, 100) }));
    form.current?.querySelector<HTMLInputElement>("input:not([type=file])")?.focus();
  }
  function redo(p: Pending) {
    const back = link.redo(p);
    if (back) setText(back);
  }

  if (s.stop) {
    const stop = STOPS[s.stop];
    return (
      <div className="flex h-full flex-col items-center justify-center overflow-y-auto pb-10 text-center">
        <span className="size-28"><Crab mood={stop.mood} /></span>
        <h1 className="mt-2">{stop.title}</h1>
        <p className="mt-2 max-w-sm">{stop.text}</p>
        {stop.button === "new" ? <Link data-track="chat-phong-rieng" href="/chat/new" className="btn-main mt-5">Mở phòng riêng</Link> : <button data-track="chat-doi-ten" className="btn-main mt-5" onClick={() => setNaming(true)}>Đổi tên</button>}
        {naming && <NameSheet name={name} onClose={() => setNaming(false)} onSave={rename} />}
      </div>
    );
  }

  const live = picked && (s.messages.find((m) => m.id === picked.id) ?? null); // tin đang mở có thể vừa bị xóa
  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-2 border-b border-line pb-2">
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-lg leading-6">{s.room?.name ?? (isPublic ? "Phòng chung" : "Đang vô phòng...")}</h1>
          <p className="truncate text-sm text-soft" aria-live="polite">{s.link === "on" ? `${s.online} người đang ở đây` : s.link === "lost" ? "Mất mạng, đang nối lại..." : "Đang vô chợ..."}</p>
        </div>
        {isPublic
          ? <Link data-track="chat-phong-rieng" href="/chat/new" className="press flex min-h-11 shrink-0 items-center rounded-xl bg-tint px-3.5 font-semibold text-ink">Mở phòng riêng</Link>
          : <>
            {s.room?.owner && (
              <button data-track="chat-khoa" role="switch" aria-checked={s.room.locked} aria-label="Khóa phòng" onClick={() => { link.act({ t: "lock", on: !s.room!.locked }); link.note(s.room!.locked ? "Mở cửa rồi, ai có link vô được" : "Khóa cửa rồi, người mới không vô được"); }}
                className={`press grid size-11 shrink-0 place-items-center rounded-xl ${s.room.locked ? "bg-brand text-on-brand" : "bg-tint text-ink"}`}><Lock on={s.room.locked} /></button>
            )}
            <button data-track="chat-gui-link" className="press min-h-11 shrink-0 rounded-xl bg-tint px-3.5 font-semibold text-ink" onClick={shareLink}>Gửi link</button>
          </>}
      </div>

      {!warned && (
        <div className="mt-2 flex items-center gap-2 rounded-xl bg-tint-strong py-1 pl-4 text-sm">
          <p className="flex-1">Ở đây ai cũng đọc được, đừng để lộ thông tin riêng nha.</p>
          <button data-track="chat-da-hieu" className="press min-h-11 px-4 font-semibold text-ink" onClick={() => { setWarned(true); save("chat:warned", true); }}>Ok</button>
        </div>
      )}

      {/* Chỉ rủ bật báo sau khi bạn đã nói trong phòng này */}
      {warned && !asked && push === "off" && s.messages.some((m) => m.who.id === s.me?.id) && (
        <div className="mt-2 flex items-center gap-1 rounded-xl bg-tint py-1 pl-4 text-sm">
          <p className="flex-1">Ai nhắc tên bạn thì báo về máy nha?</p>
          <button data-track="bat-bao" className="press min-h-11 px-3 font-semibold text-ink" onClick={() => enablePush().then((state) => { setPush(state); dismiss(); }, () => link.note("Chưa bật được trên trình duyệt này."))}>Bật</button>
          <button data-track="chat-da-hieu" className="press min-h-11 px-3 text-soft" onClick={dismiss}>Thôi</button>
        </div>
      )}

      <div className="relative min-h-0 flex-1">
        <div ref={list} className="h-full touch-pan-y touch-pinch-zoom overflow-y-auto overscroll-contain" onTouchStart={() => { touching.current = true; }}
          onTouchEnd={(e) => { touching.current = e.touches.length > 0; }} onTouchCancel={() => { touching.current = false; }} onScroll={(e) => {
          const el = e.currentTarget;
          // Khung co lại vì bàn phím cũng rời đáy, nên chỉ thôi bám khi người dùng thật sự cuộn lên
          if (el.scrollHeight - el.scrollTop - el.clientHeight < 60) stuck.current = true;
          else if (el.scrollTop < top.current) stuck.current = false;
          top.current = el.scrollTop;
          if (stuck.current) { seenId.current = lastId; if (unseen) setUnseen(0); }
        }}>
          <div ref={inner} className="flex min-h-[calc(100%+1px)] flex-col justify-end py-3">{/* cao hơn khung 1px để ít tin vẫn cuộn được trong khung */}
            {blocked.length > 0 && (
              <button data-track="chat-bo-chan" className="press mx-auto min-h-11 px-3 text-sm text-soft underline underline-offset-4" onClick={() => { setBlocked([]); saveBlocked(id, []); }}>Đang chặn {blocked.length} người. Bỏ chặn</button>
            )}
            {s.link === "on" && !lines.length && !s.outbox.length && (
              <div className="m-auto text-center">
                <span className="mx-auto block size-24"><Crab /></span>
                <p className="mt-2 font-semibold text-ink">Chưa ai nói gì hết trơn</p>
                <p className="text-soft">{isPublic ? "Mở hàng đi bạn ơi." : "Gửi link cho bạn bè rồi mở hàng đi."}</p>
              </div>
            )}
            {lines.map(({ m, first, time }) => {
              const mine = m.who.id === s.me?.id;
              return (
                <SwipeReply key={m.id} onReply={() => answer(m)} className={`flex flex-col ${mine ? "items-end" : "items-start"} ${first ? "mt-3" : "mt-0.5"}`}>
                  {time && <p className="mb-2 self-center text-xs text-soft">{time}</p>}
                  {first && !mine && (
                    <p className="mb-0.5 flex max-w-[82%] items-center gap-2 px-1 text-sm font-semibold" style={{ color: `var(--name-${m.who.color})` }}>
                      <PersonAvatar person={m.who.person} name={m.who.name} rev={m.who.avatar} className="size-8 text-sm" />
                      <span className="truncate">{nameOf(m.who)}</span>
                    </p>
                  )}
                  {m.reply && !blocked.includes(m.reply.who) && <Quote name={m.reply.who === s.me?.id ? "Bạn" : m.reply.name} text={m.reply.text} />}
                  {m.media ? (
                    <div className={`flex w-[82%] items-center gap-1 ${mine ? "flex-row-reverse" : ""} ${m.fresh ? "pop" : ""}`}>
                      <div className="min-w-0 flex-1"><TapMedia url={`/api/chat/media/${id}/${m.id}`} kind={m.media} token={deviceKey()} code="chat-xem" alt={`Ảnh của ${nameOf(m.who)}`} /></div>
                      <button data-track="chat-mo-tin" aria-label={`Tùy chọn tin của ${nameOf(m.who)}`} aria-haspopup="dialog" className="press size-11 shrink-0 rounded-full bg-tint font-semibold text-ink" onClick={() => setPicked(m)}>…</button>
                    </div>
                  ) : (
                  <button data-track="chat-mo-tin" onClick={() => setPicked(m)} aria-haspopup="dialog"
                    className={`press min-h-11 max-w-[82%] rounded-xl px-3.5 py-2 text-left leading-snug [overflow-wrap:anywhere] ${mine ? "origin-right bg-brand text-on-brand" : "origin-left bg-tint"} ${m.fresh ? "pop" : ""}`}>
                    {m.text}
                  </button>
                  )}
                  <ReactionChips reacts={m.reacts} mine={m.mine} code="chat-tha-tim" className={mine ? "mr-2" : "ml-2"}
                    onReact={(r) => link.act({ t: "react", id: m.id, r })} onWho={() => { setWhoOf(m.id); link.act({ t: "who", id: m.id }); }} />
                </SwipeReply>
              );
            })}
            {s.outbox.map((p) => (
              <div key={p.cid} className="mt-0.5 flex flex-col items-end">
                <button data-track="chat-gui-lai" disabled={!p.why} onClick={() => redo(p)} className={`press min-h-11 max-w-[82%] rounded-xl px-3.5 py-2 text-left leading-snug [overflow-wrap:anywhere] disabled:opacity-100 ${p.why ? "border-2 border-red bg-surface" : "bg-tint-strong"}`}>{p.text}</button>
                <p className={`mt-0.5 max-w-[82%] px-1 text-right text-sm text-balance ${p.why ? "text-red" : "text-soft"}`}>{p.why ? `${p.why}. ${p.refused ? "Chạm để sửa." : "Chạm để gửi lại."}` : "Đang gửi..."}</p>
              </div>
            ))}
          </div>
        </div>
        {unseen > 0 && <button className="pop btn-main absolute bottom-2 left-1/2 min-h-11 -translate-x-1/2 shadow-md" onClick={() => { setUnseen(0); toEnd(); }}>{unseen > 99 ? "99+" : unseen} tin mới</button>}
      </div>

      <p role="status" className={`h-6 truncate px-1 text-sm ${problem ? "text-red" : "text-soft"}`}>{problem || s.note || typing}</p>
      <form ref={form} className="pb-2" onSubmit={(e) => {
        e.preventDefault();
        const clean = tidy(text);
        if (!clean) return;
        const wrong = messageProblem(clean);
        if (wrong) { haptic("error"); return setProblem(wrong); }
        stuck.current = true;
        link.say(clean, reply ?? undefined);
        setReply(null);
        track("chat-nhan");
        setText("");
      }}>
        {who.length > 0 && (
          <div role="group" aria-label="Nhắc ai" className="mb-2 flex flex-wrap gap-2">
            {who.map((w) => (
              <button key={w.id} type="button" data-track="chat-nhac" className="press min-h-11 max-w-full truncate rounded-full bg-tint px-4 font-semibold text-ink"
                onMouseDown={(e) => e.preventDefault()} onClick={() => mention(nameOf(w))}>@{nameOf(w)}</button>
            ))}
          </div>
        )}
        {reply && <ReplyBar name={reply.who === s.me?.id ? "chính mình" : reply.name} text={reply.text} code="chat-bo-tra-loi" onCancel={() => setReply(null)} />}
        {file && fileUrl && (
          <div className="mb-2">
            {file.kind === "photo" ? <img src={fileUrl} alt="Ảnh sẽ gửi" className="max-h-40 w-full rounded-xl object-contain" /> : <audio src={fileUrl} controls className="w-full" />}
            <div className="mt-2 flex gap-3">
              <button type="button" data-track="chat-gui" className="btn-main flex-1" disabled={sending} onClick={() => void sendFile()}>{sending ? "Đang gửi…" : file.kind === "photo" ? "Gửi ảnh" : "Gửi ghi âm"}</button>
              <button type="button" data-track="chat-bo" className="btn-line" disabled={sending} onClick={() => setFile(null)}>Bỏ</button>
            </div>
          </div>
        )}
        <CommentBar label="Tin nhắn" placeholder="Nhắn gì đi..." maxLength={LIMITS.text} value={text} onChange={(next) => { setText(next); setProblem(""); if (next.trim()) link.typing(); }}>
          {/* Giữ con trỏ ở ô nhập để bàn phím không cụp xuống sau mỗi tin */}
          {ready && !text.trim() && !file ? (
            <div className="flex shrink-0 items-center gap-1 pr-1">
              <span data-track="chat-anh-gui">
                <PhotoButton label="Gửi ảnh" className="press grid size-12 place-items-center rounded-xl p-2.5 text-ink" onError={setProblem}
                  onPick={async (picked) => pick("photo", await compress(picked, 1080, LIMITS.photoBytes))}><Camera /></PhotoButton>
              </span>
              {canRecord() && <Recorder seconds={LIMITS.audioSeconds} bytes={LIMITS.audioBytes} code="chat-ghi" onError={setProblem} onDone={(blob) => pick("audio", blob)} />}
            </div>
          ) : (
            <button data-track="chat-gui" className="press min-h-12 shrink-0 px-5 font-semibold text-ink disabled:opacity-40" onMouseDown={(e) => e.preventDefault()} disabled={!text.trim()}>Gửi</button>
          )}
        </CommentBar>
        <button type="button" className="mt-0.5 flex min-h-11 max-w-full items-center px-5 text-sm text-soft" onClick={() => setNaming(true)}>
          <span className="truncate">Bạn là <b className="font-semibold text-text underline underline-offset-4">{s.me ? nameOf(s.me) : name}</b></span>
        </button>
      </form>

      {live && <MessageSheet m={live} mine={live.who.id === s.me?.id} owner={!!s.room?.owner} onClose={() => setPicked(null)} onAction={act}
        onReact={(r) => { link.act({ t: "react", id: live.id, r }); setPicked(null); }} />}
      {whoOf > 0 && <ReactorSheet list={s.who?.id === whoOf ? s.who.list : null} onClose={() => setWhoOf(0)} />}
      {naming && <NameSheet name={name} onClose={() => setNaming(false)} onSave={rename} />}
    </div>
  );
}

const Lock = ({ on }: { on: boolean }) => (
  <svg viewBox="0 0 24 24" aria-hidden className="size-6" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
    <path d={on ? "M8 11V8a4 4 0 0 1 8 0v3" : "M8 11V7a4 4 0 0 1 7.500-2"} /><rect x="5" y="11" width="14" height="9" rx="2.500" />
  </svg>
);
