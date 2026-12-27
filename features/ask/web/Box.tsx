import { PersonAvatar } from "../../../core/web/Avatar.tsx";
import { useCallback, useEffect, useState } from "react";
import { Link, useLocation } from "wouter";
import { CopyButton } from "../../../core/web/CopyButton.tsx";
import { haptic } from "../../../core/web/feel.ts";
import { enablePush, pushState } from "../../../core/web/push.ts";
import { PushToggle } from "../../../core/web/PushToggle.tsx";
import { ApiError, messageOf, request } from "../../../core/web/request.ts";
import { copyText, shareNative } from "../../../core/web/share.ts";
import { track } from "../../../core/web/track.ts";
import { LIMITS, MEDIA_LABEL, type BoxView } from "../shared.ts";
import { AskForm } from "./AskForm.tsx";
import { OwnerCard, PublicCard } from "./Cards.tsx";
import { markSeen } from "./inbox.ts";
import { forgetBox, keyFor, linkToken, ownedBoxes, rememberAsked, rememberBox } from "./store.ts";

/** Một hộp hỏi: chủ hộp trả lời, người khác hỏi và đọc. */
export function Box({ id }: { id: string }) {
  const [box, setBox] = useState<BoxView | null>(null);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const [sure, setSure] = useState(false);
  const [, go] = useLocation();

  const refresh = useCallback(async () => {
    const token = linkToken();
    let next = await request<BoxView>("GET", `/ask/boxes/${id}`, { token: token || keyFor(id) });
    if (token) {
      // Máy này nhận quyền quản lý, rồi giấu mã khỏi thanh địa chỉ để lỡ chép địa chỉ gửi đi cũng không lộ
      if (next.owner) rememberBox({ id, token, name: next.name, topic: next.topic, createdAt: next.now });
      history.replaceState(history.state, "", location.pathname + location.search);
      if (!next.owner) next = await request<BoxView>("GET", `/ask/boxes/${id}`, { token: keyFor(id) });
    }
    if (next.owner) markSeen(next.now, id);
    setBox(next);
    return next;
  }, [id]);

  useEffect(() => {
    let active = true;
    refresh().then((b) => { if (active && (b.owner || b.waiting.length) && pushState() === "on") enablePush().catch(() => { /* vẫn còn cái chuông trong app */ }); }, (err) => {
      if (!active) return;
      if (err instanceof ApiError && err.status === 404) forgetBox(id);
      setError(messageOf(err));
    });
    const check = () => { if (!document.hidden) refresh().catch(() => { /* lần sau thử lại */ }); };
    const timer = setInterval(check, 30_000);
    document.addEventListener("visibilitychange", check);
    return () => { active = false; clearInterval(timer); document.removeEventListener("visibilitychange", check); };
  }, [refresh]);

  if (!box) return error ? (
    <>
      <h1>Chưa mở được</h1>
      <p className="mt-3 text-lg">{error}</p>
      <Link data-track="ask-tao-rieng" href="/ask" className="btn-main mt-6">Tạo link của bạn</Link>
    </>
  ) : <p role="status" className="text-lg">Đang mở…</p>;

  const token = keyFor(id), url = `${location.origin}/ask/${id}`, reload = () => void refresh().catch((err) => setError(messageOf(err)));
  const mine = ownedBoxes().length > 0;

  async function share() {
    track("ask-gui-link");
    if (await shareNative({ url })) return;
    setNote((await copyText(url)) ? "Đã chép link, dán cho bạn bè đi" : url);
  }

  if (box.owner) return (
    <>
      <Link data-track="ask-ve-ds" href="/ask" className="link">← Các link của bạn</Link>
      <h1 className="break-words">{box.topic || "Link hỏi của bạn"}</h1>
      <div className="sheet mt-4">
        <label htmlFor="ask-link" className="font-semibold">Link hỏi lén</label>
        <input id="ask-link" readOnly value={url} className="field mt-2" onFocus={(e) => e.target.select()} />
        <div className="mt-2 flex gap-2">
          <button className="btn-main flex-1" onClick={share}>Gửi link</button>
          <CopyButton track="ask-copy" text={url} onDone={(ok) => setNote(ok ? "Đã chép link" : "Chưa chép được, bạn giữ vào link để chép")} />
        </div>
        <p role="status" className="break-all">{note}</p>
      </div>
      <PushToggle label="Báo về máy khi có người hỏi" iphone="iPhone chỉ báo được khi mở từ màn hình chính: bấm Chia sẻ, chọn Thêm vào MH chính, mở Rieuphen từ đó rồi tạo link ở đó." />
      <h2 className="mt-6">Chờ bạn trả lời ({box.waiting.length})</h2>
      {box.waiting.length === 0 && <p className="sheet mt-2">Chưa ai hỏi. Gửi link đi.</p>}
      <ul className="mt-2 space-y-3">{box.waiting.map((q) => <OwnerCard key={q.id} q={q} now={box.now} token={token} onChange={reload} />)}</ul>
      {box.answered.length > 0 && <h2 className="mt-6">Đã trả lời</h2>}
      <ul className="mt-2 space-y-3">{box.answered.map((q) => <OwnerCard key={q.id} q={q} now={box.now} token={token} onChange={reload} />)}</ul>
      <p role="alert" className="text-red">{error}</p>
      <div className="mt-4 flex flex-wrap gap-x-6">
        <button data-track="ask-xoa-hop" className="link" onClick={async () => {
          if (!sure) return setSure(true);
          try {
            await request("DELETE", `/ask/boxes/${id}`, { token });
            forgetBox(id);
            haptic("success");
            go("/ask");
          } catch (err) { setError(messageOf(err)); }
        }}>{sure ? "Bấm lần nữa là xóa hết" : "Xóa link"}</button>
      </div>
      <p className="mt-2 text-sm text-soft">Bạn trả lời câu nào thì ai có link đều thấy câu đó. Câu hỏi tự xóa sau {LIMITS.questionDays} ngày.</p>
    </>
  );

  return (
    <>
      {box.host && <p className="mb-2"><PersonAvatar person={box.host.id} name={box.name} rev={box.host.avatar} className="size-16 text-2xl" /></p>}
      <h1 className="break-words">Hỏi lén {box.name}</h1>
      {box.topic && <p className="mt-2 break-words text-xl font-bold text-ink">Chủ đề: {box.topic}</p>}
      <AskForm box={id} to={box.name} onSent={() => {
        rememberAsked(id);
        reload();
        if (pushState() === "on") enablePush().catch(() => { /* vẫn còn cái chuông trong app */ });
      }} />
      {box.waiting.length > 0 && <PushToggle label="Báo về máy khi có trả lời" iphone="iPhone chỉ báo được khi mở từ màn hình chính: bấm Chia sẻ, chọn Thêm vào MH chính, mở Rieuphen từ đó rồi hỏi ở đó." />}
      {box.waiting.length > 0 && (
        <section className="mt-6">
          <h2>Bạn đã hỏi</h2>
          <ul className="sheet mt-2 divide-y divide-line py-1">
            {box.waiting.map((q) => <li key={q.id} className="py-2"><span className="block break-words">{q.text || MEDIA_LABEL[q.media]}</span><span className="text-sm text-soft">đang chờ trả lời</span></li>)}
          </ul>
        </section>
      )}
      {box.answered.length > 0 && <h2 className="mt-6">Đã trả lời</h2>}
      <ul className="mt-2 space-y-3">{box.answered.map((q) => <PublicCard key={q.id} q={q} now={box.now} token={token} host={box.name} />)}</ul>
      <Link data-track="ask-tao-rieng" href={mine ? "/ask" : `/ask?from=${id}`} className="btn-line mt-6 w-full">{mine ? "Link của bạn" : "Tạo link của bạn"}</Link>
    </>
  );
}
