import { useCallback, useEffect, useState } from "react";
import { Link, useLocation } from "wouter";
import { CopyButton } from "../../../core/web/CopyButton.tsx";
import { PersonAvatar } from "../../../core/web/Avatar.tsx";
import { haptic } from "../../../core/web/feel.ts";
import { PushToggle } from "../../../core/web/PushToggle.tsx";
import { messageOf, request } from "../../../core/web/request.ts";
import { copyText, shareNative } from "../../../core/web/share.ts";
import { track } from "../../../core/web/track.ts";
import { verdict, type ManagedQuiz } from "../shared.ts";
import { CommentForm } from "./CommentForm.tsx";
import { enablePush, pushState } from "../../../core/web/push.ts";
import { markSeen } from "./inbox.ts";
import { forgetQuiz, ownedQuizzes, saveDraft, withKey } from "./store.ts";

export function Manage({ id }: { id: string }) {
  const [, go] = useLocation();
  // Mã quản lý nằm sau dấu # nên không bị gửi lên server hay ghi vào log truy cập.
  const [token] = useState(() => location.hash.slice(1) || ownedQuizzes().find((q) => q.id === id)?.token || "");
  const [quiz, setQuiz] = useState<ManagedQuiz | null>(null);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const [confirming, setConfirming] = useState(false);
  const [replying, setReplying] = useState<number | null>(null);
  // Đã cho phép từ trước thì quiz mới tự được báo, khỏi bấm lại
  useEffect(() => { if (pushState() === "on") enablePush().catch(() => { /* vẫn còn cái chuông trong app */ }); }, [id]);

  const refresh = useCallback(() => {
    setError("");
    return request<ManagedQuiz>("GET", `/quizzes/${id}/manage`, { token }).then((q) => { markSeen([id], q.now); setQuiz(q); }, (err) => setError(messageOf(err)));
  }, [id, token]);
  // Điểm tự cập nhật: khi quay lại trang, và mỗi 30 giây khi đang xem
  useEffect(() => {
    void refresh();
    const check = () => { if (!document.hidden) void refresh(); };
    const timer = setInterval(check, 30_000);
    document.addEventListener("visibilitychange", check);
    return () => { clearInterval(timer); document.removeEventListener("visibilitychange", check); };
  }, [refresh]);
  const opened = !!quiz?.views;
  useEffect(() => { if (opened) track("quiz-co-nguoi-mo"); }, [opened]);

  if (!quiz) {
    return error
      ? <><h1>Chưa mở được quiz</h1><p className="mt-3 text-lg">{error}</p><Link href="/rieuphen" className="btn-main mt-6">Về Rieuphen</Link></>
      : <p role="status" className="text-lg">Đang mở quiz…</p>;
  }

  const link = `${location.origin}/q/${id}`;
  const total = quiz.questions.length;
  const copyNote = (ok: boolean) => (ok ? "Đã copy link." : "Chưa copy được, bạn nhấn giữ link ở trên rồi copy tay nhé.");
  async function copyLink() { // máy không có bảng chia sẻ
    const ok = await copyText(link);
    haptic(ok ? "success" : "error");
    setNote(copyNote(ok));
  }

  function edit(asCopy: boolean) {
    saveDraft({ name: quiz!.name, kind: quiz!.kind, questions: quiz!.questions.map(withKey), editing: asCopy ? undefined : { id, token } });
    go("/create", { state: { fromManage: true } });
  }
  async function remove() {
    try {
      await request("DELETE", `/quizzes/${id}`, { token });
      forgetQuiz(id);
      go("/rieuphen", { replace: true });
    } catch (err) { setError(messageOf(err)); }
  }

  return (
    <>
      <h1>Quiz đã sẵn sàng</h1>
      <p className="mt-3 text-lg">Gửi link này cho mọi người. Một ngày không ai làm là quiz tự xóa.</p>
      <div className="sheet mt-4">
        <div className="flex gap-2">
          <input readOnly className="field min-w-0 flex-1" value={link} aria-label="Link quiz" onFocus={(e) => e.target.select()} />
          <CopyButton track="quiz-copy" text={link} onDone={(ok) => setNote(copyNote(ok))} />
        </div>
        <button data-track="quiz-gui" className="btn-main mt-3 w-full" onClick={async () => {
          // Chỉ gửi đúng cái link: tiêu đề đã có trong thẻ xem trước
          if (await shareNative({ url: link })) haptic("success");
          else await copyLink();
        }}>Gửi link</button>
        <p role="status" className="mt-2">{note}</p>
      </div>
      <PushToggle label="Báo về máy khi có người làm" iphone="iPhone chỉ báo được khi mở từ màn hình chính: bấm Chia sẻ, chọn Thêm vào MH chính, mở Rieuphen từ đó rồi tạo quiz ở đó." />

      <h2 className="mt-8">Bảng điểm</h2>
      {quiz.attempts.length ? (
        <ol className="sheet mt-2 divide-y divide-line py-1">
          {quiz.attempts.map((a, i) => (
            <li key={i} className="flex items-center gap-3 py-2.5">
              <PersonAvatar person={a.person} name={a.name} rev={a.avatar} />
              <span className="min-w-0 flex-1 break-words">{a.name}<span className="block text-sm text-soft">{verdict(quiz.kind, a.score, total, a.name).title}</span></span>
              <span className="font-bold text-2xl text-red tabular-nums">{a.score}/{total}</span>
            </li>
          ))}
        </ol>
      ) : <p className="sheet mt-2">Chưa có ai làm. Gửi link vào nhóm chat để xem ai xung phong.</p>}
      <p className="mt-2 text-soft">{quiz.views} lượt mở, {quiz.attempts.length} người làm xong.</p>

      {quiz.comments.length > 0 && (
        <>
          <h2 className="mt-8">Bình luận</h2>
          <ul className="sheet mt-2 divide-y divide-line py-1">
            {quiz.comments.map((c) => (
              <li key={c.id} className="py-3">
                <p className="text-sm text-soft">Câu {c.question + 1}. {quiz.questions[c.question]?.text}</p>
                <p className="mt-1 flex items-center gap-2 break-words"><PersonAvatar person={c.person} name={c.name} rev={c.avatar} className="size-8 text-sm" /><span className="min-w-0"><b className="font-semibold">{c.name}</b>: {c.text}</span></p>
                {replying === c.id ? (
                  <CommentForm label={`Trả lời ${c.name}`} placeholder="Đáp trả đi" initial={c.reply ?? ""} button="Gửi trả lời" onSend={async (text) => {
                    await request("PUT", `/quizzes/${id}/comments/${c.id}/reply`, { data: { text }, token });
                    await refresh();
                    setReplying(null);
                  }} />
                ) : (
                  <>
                    {c.reply && <p className="mt-1 rounded-xl bg-tint px-3 py-2 break-words">Bạn trả lời: {c.reply}</p>}
                    <div className="flex gap-5">
                      <button data-track="quiz-tra-loi" className="link" aria-label={`${c.reply ? "Sửa trả lời" : "Trả lời"} ${c.name} câu ${c.question + 1}`} onClick={() => setReplying(c.id)}>{c.reply ? "Sửa trả lời" : "Trả lời"}</button>
                      <button data-track="quiz-xoa-binh-luan" className="link text-red" aria-label={`Xóa bình luận của ${c.name}`} onClick={() => {
                        request("DELETE", `/quizzes/${id}/comments/${c.id}`, { token }).then(refresh, (err) => setError(messageOf(err)));
                      }}>Xóa</button>
                    </div>
                  </>
                )}
              </li>
            ))}
          </ul>
        </>
      )}

      <details data-track="quiz-tuy-chon" className="sheet mt-6">
      <summary className="flex min-h-11 cursor-pointer items-center font-semibold text-ink">Tùy chọn khác</summary>
      <p className="mt-2">Trình duyệt này tự nhớ quiz của bạn. Muốn mở ở máy khác thì chép link quản lý, và đừng gửi link đó cho người chơi.</p>
      <div className="mt-2 flex flex-wrap gap-x-5">
        <Link href={`/q/${id}`} data-track="quiz-choi-thu" className="link">Chơi thử</Link>
        {quiz.attempts.length === 0 && <button data-track="quiz-sua" className="link" onClick={() => edit(false)}>Sửa câu hỏi</button>}
        <button data-track="quiz-nhan-ban" className="link" onClick={() => edit(true)}>Nhân bản thành quiz mới</button>
        <button data-track="quiz-link-quan-ly" className="link" onClick={async () => setNote((await copyText(`${location.origin}/manage/${id}#${token}`)) ? "Đã chép link quản lý." : "Chưa chép được link quản lý.")}>Chép link quản lý</button>
        {!confirming && <button data-track="quiz-xoa" className="link text-red" onClick={() => setConfirming(true)}>Xóa quiz</button>}
      </div>
      {quiz.attempts.length > 0 && <p className="text-soft">Đã có người chơi nên câu hỏi bị khóa, để điểm không bị lệch.</p>}
      {confirming && (
        <div className="sheet mt-3 border-red">
          <p>Xóa quiz và toàn bộ bảng điểm? Không khôi phục được.</p>
          <div className="mt-3 flex gap-3">
            <button data-track="quiz-xoa" className="btn bg-danger text-white" onClick={remove}>Xóa quiz</button>
            <button className="btn-line" onClick={() => setConfirming(false)}>Giữ lại</button>
          </div>
        </div>
      )}
      </details>
      <p role="alert" className="text-red">{error}</p>
    </>
  );
}
