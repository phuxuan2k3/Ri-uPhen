import { useEffect, useRef, useState } from "react";
import { Link } from "wouter";
import { cleanText, NAME_MAX, parseName, pickLine } from "../../../core/text.ts";
import { PhotoButton } from "../../../core/web/PhotoButton.tsx";
import { PersonAvatar } from "../../../core/web/Avatar.tsx";
import { haptic } from "../../../core/web/feel.ts";
import { cachedMe, ensureMe, meKey } from "../../../core/web/me.ts";
import { Shuffle } from "../../../core/web/icons.tsx";
import { loadName, nextName, saveName } from "../../../core/web/name.ts";
import { openPhoto, type Picture } from "../../../core/web/photo.ts";
import { ApiError, messageOf, request } from "../../../core/web/request.ts";
import { useScreens } from "../../../core/web/screens.ts";
import { track, trackItem, trackPart } from "../../../core/web/track.ts";
import { shareImage } from "../../../core/web/share.ts";
import { imageUrl, isAboutOwner, optionLabel, parseComment, quizTitle, verdict, type AttemptResult, type PublicQuestion, type PublicQuiz } from "../shared.ts";
import { CommentBar } from "../../../core/web/CommentBar.tsx";
import { LIMITS } from "../shared.ts";
import { CommentForm } from "./CommentForm.tsx";
import { OptionButton, preload, StepFrame } from "./StepFrame.tsx";
import { sampleCode } from "../insight.ts";
import { markSeen } from "./inbox.ts";
import { loadPlayed, loadProgress, savePlayed, saveProgress, type Played } from "./store.ts";
import { drawTicket, TICKET } from "./ticket.ts";

export function Play({ id }: { id: string }) {
  const [quiz, setQuiz] = useState<PublicQuiz | null>(null);
  const [error, setError] = useState("");
  const [played, setPlayed] = useState<Played | null>(null);

  useEffect(() => {
    let active = true;
    request<PublicQuiz>("GET", `/quizzes/${id}`).then((q) => {
      if (!active) return;
      const old = loadPlayed(id);
      if (old?.version === q.version) setPlayed(old);
      setQuiz(q);
    }, (err) => active && setError(messageOf(err)));
    return () => { active = false; };
  }, [id]);

  useEffect(() => { if (error) trackPart("hong"); }, [error]);
  if (error) {
    return (
      <>
        <h1>Chưa mở được quiz</h1>
        <p className="mt-3 text-lg">{error}</p>
        <Link href="/rieuphen" data-track="quiz-tao-tu-loi" className="btn-main mt-6">Tạo quiz của bạn</Link>
      </>
    );
  }
  if (!quiz) return <p role="status" className="text-lg">Đang mở quiz…</p>;
  if (played) return <Result quiz={quiz} played={played} />;
  return <Questions quiz={quiz} onDone={(p) => { savePlayed(id, p); saveProgress(id, null); setPlayed(p); }} />;
}

function Questions({ quiz, onDone }: { quiz: PublicQuiz; onDone: (played: Played) => void }) {
  const [saved] = useState(() => {
    const p = loadProgress(quiz.id);
    return p?.version === quiz.version ? p : null;
  });
  const [name, setName] = useState(saved?.name ?? "");
  const [spins, setSpins] = useState(0);
  const timer = useRef(0);
  const alive = useRef(true);
  const locked = useRef(false); // chặn chạm đúp làm chọn nhầm câu sau
  const screens = useScreens<number>(() => saved?.step ?? -1, () => { clearTimeout(timer.current); locked.current = false; });
  const step = saved || name ? screens.screen : -1; // -1 là màn nhập biệt danh
  const [answers, setAnswers] = useState<number[]>(saved?.answers ?? []);
  const [comments, setComments] = useState<Record<number, string>>(saved?.comments ?? {});
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);
  const [commentError, setCommentError] = useState("");
  const [missed, setMissed] = useState(-1); // câu bỏ qua vừa được đưa về
  const total = quiz.questions.length;

  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; clearTimeout(timer.current); };
  }, []);
  useEffect(() => {
    if (step < 0) return;
    saveProgress(quiz.id, { name, answers, step, version: quiz.version, comments });
  }, [step, comments]);
  useEffect(() => preload(quiz.questions, step), [step]);
  useEffect(() => { // đặt sau useScreens để màn được ghi trước
    if (step < 0) return;
    trackItem(sampleCode(quiz.kind, quiz.questions[step]!.text));
    if (step === total - 1) track("quiz-cau-cuoi");
  }, [step]);

  async function send(all: number[]) {
    setSending(true);
    const written = Object.fromEntries(Object.entries(comments).filter(([, text]) => cleanText(text)));
    setError("");
    try {
      // Có hồ sơ thì người tạo thấy ảnh và DM được. Tạo không được cũng vẫn nộp bài
      const me = await ensureMe(loadName() || name.trim()).then(meKey, () => undefined);
      const result = await request<AttemptResult>("POST", `/quizzes/${quiz.id}/attempts`, { data: { name, version: quiz.version, answers: all, comments: written, me } });
      if (alive.current) await screens.collapse(); // vuốt về từ phiếu không phải đi ngược từng câu
      onDone({ name: name.trim(), answers: all, result, version: quiz.version, comments: written });
    } catch (err) {
      setError(messageOf(err));
      setSending(false);
      if (err instanceof ApiError && err.status === 400) screens.replace(-1, "back");
    }
  }
  /** Bình luận đang viết có gửi được không. */
  function commentReady(): boolean {
    const parsed = cleanText(comments[step]) ? parseComment(comments[step]) : null;
    if (!parsed || !("problem" in parsed)) return true;
    haptic("error");
    setCommentError(parsed.problem.message);
    return false;
  }
  /** Câu đầu tiên chưa chọn đáp án, -1 là đủ hết. */
  const firstGap = (all: number[]) => quiz.questions.findIndex((_, i) => all[i] == null); // tải lại trang thì ô trống thành null
  function open(next: number) {
    setCommentError("");
    screens.push(next);
  }
  /** Qua thẻ kế. Hết thẻ thì về câu còn thiếu, đủ hết thì nộp. filled: vừa lấp một câu bỏ qua, khỏi đi lại các câu đã làm. */
  function forward(all: number[], filled = false) {
    if (step + 1 < total && !(filled && all[step + 1] != null)) return open(step + 1);
    const gap = firstGap(all);
    if (gap < 0) return void send(all);
    setMissed(gap);
    open(gap);
  }
  const backward = () => (screens.hasPrevious() ? history.back() : screens.replace(step - 1, "back"));
  function pick(option: number) {
    if (locked.current || !commentReady()) return;
    locked.current = true;
    const filled = answers[step] == null;
    const next = answers.slice();
    next[step] = option;
    setAnswers(next);
    // Dừng một nhịp để người chơi thấy mình vừa chọn gì
    timer.current = window.setTimeout(() => {
      forward(next, filled);
      setTimeout(() => { locked.current = false; }, 150);
    }, 220);
  }

  if (step < 0) {
    return (
      <>
        {quiz.owner && <p className="mb-2"><PersonAvatar person={quiz.owner.id} name={quiz.name} rev={quiz.owner.avatar} className="size-16 text-2xl" /></p>}
        <h1 className="break-words">{quiz.title || quizTitle(quiz.kind, quiz.name)}</h1>
        {quiz.title && <p className="mt-1 font-semibold text-soft">{quizTitle(quiz.kind, quiz.name)}</p>}
        <p className="mt-3 text-lg">{total} câu, làm xong được phát phiếu.</p>
        <form className="sheet mt-6" onSubmit={(e) => {
          e.preventDefault();
          const parsed = parseName(name);
          if ("problem" in parsed) return setError(parsed.problem.message);
          if (!loadName()) saveName(parsed.name); // lát tạo quiz khỏi nhập lại
          setError("");
          track("quiz-bat-dau");
          screens.push(0);
        }}>
          <label htmlFor="player" className="font-semibold">Biệt danh của bạn</label>
          <div className="mt-2 flex gap-2">
            <input id="player" key={spins} className={`field min-w-0 flex-1 ${spins ? "pop" : ""}`} value={name} maxLength={NAME_MAX} autoComplete="nickname" autoCapitalize="words" enterKeyHint="go"
              placeholder={`Để ${quiz.name} biết là ai`} onChange={(e) => { setName(e.target.value); setError(""); }} />
            <button data-track="quiz-ten-khac" type="button" aria-label="Lấy tên ngẫu nhiên" className="press grid size-12 shrink-0 place-items-center rounded-xl bg-tint text-ink" onClick={() => { setName(nextName()); setSpins(spins + 1); setError(""); }}>
              <span className="spin" style={{ transform: `rotate(${spins * -180}deg)` }}><Shuffle /></span>
            </button>
          </div>
          <p role="alert" className="text-red">{error}</p>
          <p className="mt-2 text-sm text-soft">{quiz.name} sẽ thấy biệt danh và điểm của bạn.</p>
          <button data-track="quiz-nut-bat-dau" className="btn-main mt-4 w-full">Bắt đầu</button>
        </form>
        <Report id={quiz.id} />
      </>
    );
  }

  const q = quiz.questions[step]!;
  return (
    <>
      {quiz.title && <p className="mb-2 truncate text-center font-semibold text-soft">{quiz.title}</p>}
      <StepFrame stepKey={step} index={step} total={total} title={q.text} motion={screens.motion}
        crab={missed === step && answers[step] == null ? { mood: "cry", line: "Bỏ sót câu này nè" } : step ? { mood: pickLine(["happy", "sweat", "cool"] as const, name + step), line: pickLine(REACTIONS, name + step) } : { mood: "happy", line: "Kéo thẻ thử đi" }}
        onBack={() => { if (!locked.current && !sending) backward(); }}
        onDrag={(dir) => {
          if (locked.current || sending) return;
          if (dir === "previous") return backward;
          if (step + 1 === total && firstGap(answers) === step) { haptic("error"); setCommentError("Chọn nốt câu này là xong"); return; }
          return commentReady() ? () => forward(answers) : undefined;
        }}>
        {q.image && <img src={imageUrl(q.image)} alt="Ảnh của câu hỏi" draggable={false} className="mt-3 h-64 w-full rounded-xl object-contain" />}
        <div className={q.pics?.some(Boolean) ? "mt-4 grid grid-cols-2 gap-3" : "mt-4 space-y-3"}>
          {q.options.map((option, o) => (
            <OptionButton key={o} text={option} label={optionLabel(q, o)} pic={q.pics?.[o]} picked={answers[step] === o} disabled={sending} onPick={() => pick(o)} />
          ))}
        </div>
      </StepFrame>
      <CommentBar className="mt-6" maxLength={LIMITS.comment} label={`Bình luận câu ${step + 1}`} value={comments[step] ?? ""} disabled={sending}
        onChange={(text) => { setComments({ ...comments, [step]: text }); setCommentError(""); }} />
      <p role="alert" className="mt-1 text-red">{commentError}</p>
      <p role="status" className="mt-4">{sending && "Đang chấm bài…"}</p>
      {error && (
        <p role="alert" className="text-red">{error} <button data-track="quiz-nop-lai" className="link" onClick={() => send(answers)}>Nộp lại</button></p>
      )}
    </>
  );
}

function Result({ quiz, played }: { quiz: PublicQuiz; played: Played }) {
  const { score, total, correct } = played.result;
  const { title, line } = verdict(quiz.kind, score, total, played.name);
  const [image, setImage] = useState<{ url: string; file: File } | null>(null);
  const [note, setNote] = useState("");
  const [photo, setPhoto] = useState<Picture | null>(null);
  const [replies, setReplies] = useState<Record<number, string>>({});

  useEffect(() => trackPart("phieu"), []);
  useEffect(() => {
    const token = played.result.token;
    if (!token) return;
    request<{ replies: Record<number, string>; now: number }>("POST", `/quizzes/${quiz.id}/replies`, { data: { token } })
      .then((r) => { setReplies(r.replies); markSeen([`play:${quiz.id}`], r.now); }, () => { /* lần mở sau sẽ thấy */ });
  }, [played, quiz.id]);

  useEffect(() => {
    let url = "";
    let active = true;
    drawTicket({ kind: quiz.kind, player: played.name, owner: quiz.name, score, total, photo }).then((blob) => {
      if (!active) return;
      haptic("success");
      url = URL.createObjectURL(blob);
      setImage({ url, file: new File([blob], "phieu-rieuphen.png", { type: "image/png" }) });
    }, () => active && setNote("Máy không vẽ được phiếu, nhưng điểm của bạn đã được ghi lại."));
    return () => { active = false; URL.revokeObjectURL(url); };
  }, [played, quiz.kind, quiz.name, score, total, photo]);
  useEffect(() => { window.scrollTo(0, 0); }, [photo]);

  async function share() {
    if (!image) return;
    const link = location.origin + location.pathname;
    setNote(await shareImage(image, `Mình đúng ${score}/${total} câu ${isAboutOwner(quiz.kind) ? "về" : "đố của"} ${quiz.name}. Bạn thử xem: ${link}`));
  }

  return (
    <>
      <h1 className="sr-only">{played.name} đúng {score}/{total} câu. {title}. {line}.</h1>
      {quiz.title && <p className="mb-3 text-center text-xl font-bold break-words text-ink">{quiz.title}</p>}
      <div style={{ aspectRatio: `${TICKET.width}/${photo ? TICKET.storyHeight : TICKET.height}` }} className="mx-auto max-w-sm">
        {image && <img key={image.url} src={image.url} alt={`Phiếu điểm: ${score}/${total}, ${title}`} className="stamp w-full" />}
      </div>
      <div data-track="quiz-ghep-mat" className="mt-4 flex flex-wrap justify-center gap-x-6">
        <PhotoButton label={photo ? "Đổi ảnh khác" : "Thêm mặt vào phiếu"} className={photo ? "link" : "btn-line w-full"} onError={setNote}
          onPick={async (file) => { setNote(""); setPhoto(await openPhoto(file)); }}>{photo ? "Đổi ảnh khác" : "Thêm mặt vào phiếu"}</PhotoButton>
        {photo && <button data-track="quiz-bo-mat" className="link" onClick={() => setPhoto(null)}>Bỏ ảnh</button>}
      </div>
      <p className="mt-1 text-center text-sm text-soft">Ảnh ghép ngay trên máy bạn, không gửi đi đâu.</p>
      <div className="mt-3 grid gap-3">
        <Link href={`/rieuphen?from=${quiz.id}`} data-track="quiz-tao-tu-phieu" className="btn-main">Tạo quiz của bạn</Link>
        {quiz.owner && quiz.owner.id !== cachedMe()?.id && (
          <p className="flex items-center justify-center gap-3">
            <PersonAvatar person={quiz.owner.id} name={quiz.name} rev={quiz.owner.avatar} className="size-12" />
            <span className="min-w-0 break-words">Bấm ảnh để DM {quiz.name}</span>
          </p>
        )}
        <button data-track="quiz-chia-phieu" className="btn-line" disabled={!image} onClick={share}>Chia sẻ phiếu</button>
      </div>
      <p role="status" className="mt-2 text-center break-words">{note}</p>

      <h2 className="mt-8">Bài của bạn</h2>
      {played.result.token && <p className="mt-1 text-soft">Câu nào muốn cãi thì bình luận, chỉ {quiz.name} đọc và trả lời được.</p>}
      <ol className="sheet mt-3 divide-y divide-line py-1">
        {quiz.questions.map((q, i) => {
          const mine = played.answers[i]!, right = correct[i]!;
          return (
            <li key={i} className="py-3">
              <p className="font-semibold">{i + 1}. {q.text}</p>
              {q.image && <img src={imageUrl(q.image)} alt="Ảnh của câu hỏi" loading="lazy" className="my-2 max-h-40 rounded-lg" />}
              {mine === right
                ? <p className="text-green">{pickLine(RIGHT, played.name + i)}: <Answer q={q} at={right} /></p>
                : <><p className="text-red">{pickLine(WRONG, played.name + i)}: <Answer q={q} at={mine} /></p><p className="text-green">Đáp án: <Answer q={q} at={right} /></p></>}
              {played.result.token && <Comment id={quiz.id} owner={quiz.name} played={played} question={i} reply={replies[i]} />}
            </li>
          );
        })}
      </ol>
      <Report id={quiz.id} />
    </>
  );
}

// Nói lúc đang làm, không được để lộ đúng sai
const REACTIONS = ["Chắc chưa đó?", "Ghê vậy ta", "Ủa thiệt hả?", "Tự tin dữ", "Run rồi nha", "Chọn vậy luôn?", "Để coi sao"];
function Answer({ q, at }: { q: PublicQuestion; at: number }) {
  return <>{q.pics?.[at] && <img src={imageUrl(q.pics[at]!)} alt="" loading="lazy" className="mr-2 inline-block size-14 rounded-lg object-cover" />}{optionLabel(q, at)}</>;
}
const RIGHT = ["Chuẩn", "Trúng phóc", "Đỉnh", "Quá ghê"];
const WRONG = ["Bạn phán", "Bạn tự tin chọn", "Bạn nhắm mắt chọn", "Bạn chọn đại"];

function Comment({ id, owner, played, question, reply }: { id: string; owner: string; played: Played; question: number; reply?: string }) {
  const [sent, setSent] = useState(played.comments?.[question] ?? "");
  const [open, setOpen] = useState(false);
  const [answer, setAnswer] = useState(reply);
  useEffect(() => setAnswer(reply), [reply]);
  if (open) {
    return <CommentForm label={`Bình luận câu ${question + 1}`} placeholder="Cãi đi, ngại gì" initial={sent} button="Gửi bình luận" onSend={async (text) => {
      await request("POST", `/quizzes/${id}/comments`, { data: { question, text, token: played.result.token } });
      const latest = loadPlayed(id) ?? played;
      savePlayed(id, { ...latest, comments: { ...latest.comments, [question]: text } });
      setSent(text);
      setAnswer(undefined); // đổi bình luận thì câu trả lời cũ không còn khớp
      setOpen(false);
    }} />;
  }
  return (
    <>
      {sent && <p className="mt-1 break-words text-soft">Bạn bình luận: {sent}</p>}
      {answer && <p className="mt-1 rounded-xl bg-tint-strong px-3 py-2 break-words"><b className="font-semibold">{owner}</b> trả lời: {answer}</p>}
      <button data-track="quiz-binh-luan" className="link" aria-label={`${sent ? "Sửa bình luận" : "Bình luận"} câu ${question + 1}`} onClick={() => setOpen(true)}>{sent ? "Sửa bình luận" : "Bình luận"}</button>
    </>
  );
}

const REASONS = ["Xúc phạm, bắt nạt", "Lộ thông tin riêng tư", "Nội dung người lớn", "Khác"];

function Report({ id }: { id: string }) {
  const [status, setStatus] = useState("");
  const [sent, setSent] = useState(false);
  return (
    <details data-track="quiz-bao-cao" className="mt-6 text-sm">
      <summary className="inline-flex min-h-11 cursor-pointer items-center text-soft underline underline-offset-4">Báo cáo quiz này</summary>
      {!sent && (
        <div className="mt-1 flex flex-wrap gap-2">
          {REASONS.map((reason) => (
            <button key={reason} className="min-h-11 rounded-xl bg-tint px-4" onClick={async () => {
              try {
                await request("POST", `/quizzes/${id}/reports`, { data: { reason } });
                setSent(true);
                setStatus("Đã gửi báo cáo. Cảm ơn bạn.");
              } catch (err) { setStatus(messageOf(err)); }
            }}>{reason}</button>
          ))}
        </div>
      )}
      <p role="status" className="mt-2">{status}</p>
    </details>
  );
}
