import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Link, useLocation } from "wouter";
import { cleanText, type Problem } from "../../../core/text.ts";
import { PhotoButton } from "../../../core/web/PhotoButton.tsx";
import { haptic } from "../../../core/web/feel.ts";
import { ensureMe, meKey } from "../../../core/web/me.ts";
import { Camera } from "../../../core/web/icons.tsx";
import { ApiError, messageOf, request } from "../../../core/web/request.ts";
import { historyExtra, historyIndex, useScreens } from "../../../core/web/screens.ts";
import { track } from "../../../core/web/track.ts";
import { TEMPLATES } from "../content/templates.ts";
import { imageUrl, isAboutOwner, KIND_LABEL, LIMITS, optionLabel, parseQuestion, parseQuiz } from "../shared.ts";
import { optionColor, preload, StepFrame } from "./StepFrame.tsx";
import { loadDraft, ownedQuizzes, rememberQuiz, saveDraft, withKey, type DraftQuestion } from "./store.ts";
import { uploadPhoto } from "./upload.ts";

const isBlank = (q: DraftQuestion) => !cleanText(q.text);
/** Đáp án để trống coi như đã bỏ. */
function tidy(q: DraftQuestion): DraftQuestion {
  const kept = q.options.flatMap((o, i) => (cleanText(o) || q.pics?.[i] ? [i] : []));
  if (kept.length < LIMITS.minOptions || kept.length === q.options.length) return q;
  return { ...q, options: kept.map((i) => q.options[i]!), correct: kept.indexOf(q.correct), pics: q.pics && kept.map((i) => q.pics![i] ?? "") };
}
const firstUnfinished = (questions: DraftQuestion[]) => questions.findIndex((q) => "message" in parseQuestion(tidy(q)));

/** Soạn quiz: đi từng câu một, xong hết thì tới danh sách để xem lại và lấy link. */
export function Editor() {
  const [, go] = useLocation();
  const [draft, setDraft] = useState(loadDraft);
  const timer = useRef(0);
  const alive = useRef(true);
  const locked = useRef(false); // chặn chạm đúp
  const quick = useRef(false); // câu có sẵn, chưa sửa gì: chọn đáp án xong tự nhảy câu
  const screens = useScreens<number>(() => (draft ? (draft.walk ? 0 : firstUnfinished(draft.questions)) : -1), () => { clearTimeout(timer.current); locked.current = false; setError(""); });
  const step = screens.screen < (draft?.questions.length ?? 0) ? screens.screen : -1; // -1 là danh sách
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [removed, setRemoved] = useState<{ question: DraftQuestion; at: number } | null>(null);

  useEffect(() => { if (draft) saveDraft(draft); }, [draft]);
  useEffect(() => { if (draft?.walk) setDraft({ ...draft, walk: undefined }); }, []); // chỉ tính cho lần mở đầu
  useEffect(() => preload(draft?.questions, step), [step]);
  useEffect(() => { quick.current = step >= 0 && !isBlank(draft!.questions[step]!); }, [step]);
  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; clearTimeout(timer.current); };
  }, []);

  if (!draft) {
    return (
      <>
        <h1>Chưa có quiz nào</h1>
        <Link href="/rieuphen" className="btn-main mt-6">Tạo quiz mới</Link>
      </>
    );
  }

  const { questions, kind } = draft;
  const setQuestions = (next: DraftQuestion[]) => setDraft({ ...draft, questions: next });

  /** Đang sửa một câu mở từ danh sách, khác với đang đi lần lượt từng câu lúc soạn mới. */
  const picked = () => historyExtra("listAt") !== undefined;

  // Đổi qua lại giữa các câu không thêm mục lịch sử, nên từ câu nào vuốt về cũng ra đúng màn trước đó:
  // đang soạn mới là màn "Đố gì đây?", mở từ danh sách là danh sách
  function open(index: number, motion: "next" | "back" = "next") {
    setError("");
    const listAt = historyExtra("listAt") as number | undefined;
    if (index < 0) {
      window.scrollTo(0, 0);
      if (listAt !== undefined) return screens.returnTo(index, listAt); // đã qua danh sách thì lùi về đúng nó
    }
    if (step < 0 && index >= 0) screens.push(index, { listAt: historyIndex() });
    else screens.replace(index, motion);
  }
  /** Sang câu kế tiếp; hết câu thì tới câu còn dở, không còn thì về danh sách. */
  function advance(from: number, list: DraftQuestion[]) {
    open(from + 1 < list.length ? from + 1 : firstUnfinished(list));
  }
  function change(patch: Partial<DraftQuestion>) {
    const next = questions.map((q, n) => (n === step ? { ...q, ...patch } : q));
    setQuestions(next);
    setError("");
    return next;
  }
  /** Ảnh tải xong mới gắn vào, lúc đó người dùng có thể đã sang câu khác, nên tìm câu theo key. */
  function patch(key: string, edit: (q: DraftQuestion) => Partial<DraftQuestion>) {
    quick.current = false;
    setError("");
    setDraft((d) => d && { ...d, questions: d.questions.map((q) => (q.key === key ? { ...q, ...edit(q) } : q)) });
  }
  const withPic = (q: DraftQuestion, at: number, id: string) => ({ pics: q.options.map((_, i) => (i === at ? id : q.pics?.[i] ?? "")) });
  function choose(option: number) {
    if (locked.current) return;
    const next = change({ correct: option });
    if (!quick.current || picked()) return; // đang sửa thì ở lại, bấm Sau mới đi
    locked.current = true;
    timer.current = window.setTimeout(() => {
      advance(step, next);
      setTimeout(() => { locked.current = false; }, 150);
    }, 220);
  }
  /** Câu đang mở đã xong chưa. Xong thì trả về việc đi tiếp. */
  function finish(): (() => void) | undefined {
    const next = change(tidy(questions[step]!));
    const parsed = parseQuestion(next[step]);
    if ("message" in parsed) {
      haptic("error");
      setError(parsed.message[0]!.toUpperCase() + parsed.message.slice(1));
      return;
    }
    return () => advance(step, next);
  }
  /** Kéo thẻ thì qua được cả câu chưa xong. Hết thẻ mới đưa về câu còn dở. */
  function skip(): (() => void) | undefined {
    const next = questions.map((q, n) => (n === step ? tidy(q) : q));
    const gap = firstUnfinished(next);
    if (step + 1 === next.length && gap === step) return finish(); // báo thiếu gì
    return () => {
      setQuestions(next);
      advance(step, next);
      if (step + 1 === next.length && gap >= 0) setError("Câu này chưa xong nè");
    };
  }
  function add(q: DraftQuestion) {
    const next = [...questions, q];
    setRemoved(null);
    setQuestions(next);
    open(next.length - 1);
  }
  function remove() {
    setRemoved({ question: questions[step]!, at: step });
    setQuestions(questions.filter((_, n) => n !== step));
    open(-1);
  }
  function show(p: Problem) {
    haptic("error");
    if (p.question !== undefined) open(p.question);
    setError(p.message);
  }

  async function submit() {
    if (!draft) return;
    const parsed = parseQuiz({ ...draft, questions: questions.map(tidy) });
    if ("problem" in parsed) return show(parsed.problem);
    setSaving(true);
    try {
      const { editing, source } = draft;
      let quiz = editing;
      if (quiz) await request("PUT", `/quizzes/${quiz.id}`, { data: parsed.quiz, token: quiz.token });
      else {
        const me = await ensureMe().then(meKey, () => undefined);
        quiz = await request<{ id: string; token: string }>("POST", "/quizzes", { data: { ...parsed.quiz, source, me } });
        track("quiz-co-link");
        if (source) track("quiz-lan");
        rememberQuiz({ ...quiz, name: parsed.quiz.name, title: parsed.quiz.title, kind: parsed.quiz.kind, createdAt: Date.now() });
      }
      const owned = editing && ownedQuizzes().find((q) => q.id === editing.id);
      if (owned) rememberQuiz({ ...owned, title: parsed.quiz.title });
      saveDraft(null);
      haptic("success");
      if (!alive.current) return; // đã vuốt đi chỗ khác; quiz vẫn nằm trong "Quiz của bạn"
      await screens.collapse();
      if (editing && historyExtra("fromManage")) history.back(); // về đúng trang quản lý đã mở từ trước
      else go(`/manage/${quiz.id}#${quiz.token}`, { replace: true });
    } catch (err) {
      show(err instanceof ApiError ? err.problem : { message: messageOf(err) });
      setSaving(false);
    }
  }

  const titleField = (
    <div className="mt-2">
      <label htmlFor="quiz-title" className="block font-semibold">Tên bộ đố</label>
      <input id="quiz-title" className="field mt-1" maxLength={LIMITS.title} enterKeyHint="done" value={draft.title ?? ""} placeholder={kind === "custom" ? "Đặt tên cho oai (không bắt buộc)" : KIND_LABEL[kind]}
        onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }}
        onChange={(e) => { setDraft({ ...draft, title: e.target.value }); setError(""); }} />
    </div>
  );

  // ----- Danh sách -----
  if (step < 0) {
    return (
      <div key="list" className={screens.motion}>
        <h1>{draft.editing ? "Sửa quiz" : "Xem lại rồi gửi"}</h1>
        <p className="mt-2 text-lg">{draft.ai ? "AI hay nói xạo. Coi lại đáp án rồi hãy gửi." : "Chạm vào câu nào để đổi câu đó."}</p>
        {(draft.editing || draft.ai) && titleField /* soạn tay thì đặt tên ở câu 1 */}
        <ol className="sheet mt-4 divide-y divide-line py-1">
          {questions.map((q, i) => (
            <li key={q.key}>
              <button data-track="quiz-sua-cau" className="press flex w-full items-center justify-between gap-3 py-3 text-left" onClick={() => open(i)}>
                <span className="min-w-0 break-words">
                  <span className="block font-semibold">{i + 1}. {q.text || "Câu trống"}</span>
                  {q.correct >= 0 ? <span className="text-green">{optionLabel(q, q.correct)}</span> : <span className="text-red">Chưa xong</span>}
                </span>
                <span aria-hidden className="text-xl text-ink">→</span>
              </button>
            </li>
          ))}
        </ol>
        {removed && (
          <p role="status" className="mt-2">Đã xóa một câu. <button data-track="quiz-hoan-tac" className="link" onClick={() => {
            setQuestions(questions.toSpliced(removed.at, 0, removed.question));
            setRemoved(null);
          }}>Hoàn tác</button></p>
        )}
        {questions.length < LIMITS.maxQuestions && (
          <button data-track="quiz-them-cau" className="link mt-2" onClick={() => add(withKey({ text: "", options: ["", ""] }))}>Thêm câu</button>
        )}
        <div className="bottom-bar sticky bottom-0 -mx-4 mt-4 border-t border-line bg-paper px-4 pt-3">
          <p role="alert" className="text-red">{error}</p>
          <button data-track="quiz-lay-link" className="btn-main w-full" disabled={saving} onClick={submit}>
            {saving ? "Đang lưu…" : draft.editing ? "Lưu thay đổi" : "Lấy link chia sẻ"}
          </button>
        </div>
      </div>
    );
  }

  // ----- Một câu -----
  const q = questions[step]!;
  const fromList = picked();
  const previous = () => { if (!locked.current) open(step - 1, "back"); };
  const unused = isBlank(q) ? TEMPLATES[kind].filter((t) => !questions.some((x) => cleanText(x.text) === t.text)) : [];
  const type = (patch: Partial<DraftQuestion>) => { quick.current = false; change(patch); };
  return (
    <>
    {!draft.editing && <div className="mb-3">{titleField}</div>}
    <StepFrame ownDrag stepKey={q.key} index={step} total={questions.length} motion={screens.motion}
      onDrag={(dir) => {
        if (locked.current) return;
        if (dir === "next") return skip();
        return step > 0 ? previous : undefined; // thẻ đầu kéo phải là về màn trước
      }}
      onBack={fromList ? () => open(-1) : undefined} backLabel="Về danh sách">
      <GrowingField className="border-b-2 border-dotted border-edge py-2 text-2xl leading-snug font-bold tracking-tight text-ink placeholder:text-soft" maxLength={LIMITS.question} label="Nội dung câu hỏi"
        placeholder={isAboutOwner(kind) ? "Mình thích ăn gì nhất?" : "Con gì sáng đi bốn chân?"} value={q.text} onChange={(text) => type({ text })} />
      {q.image && <img src={imageUrl(q.image)} alt="Ảnh của câu hỏi" draggable={false} className="mt-3 h-56 w-full rounded-xl object-contain" />}
      <div data-track="quiz-anh" className="flex gap-5">
        <PhotoButton label={q.image ? "Đổi ảnh câu hỏi" : "Thêm ảnh câu hỏi"} className="link" onError={setError}
          onPick={async (file) => { const image = await uploadPhoto(file, 960); patch(q.key, () => ({ image })); }}>{q.image ? "Đổi ảnh" : "Thêm ảnh"}</PhotoButton>
        {q.image && <button data-track="quiz-bo-anh" className="link" onClick={() => patch(q.key, () => ({ image: undefined }))}>Bỏ ảnh</button>}
      </div>
      <p className="text-soft">Chạm chữ để sửa. Chạm ô tròn để chọn đáp án đúng{isAboutOwner(kind) ? " về bạn" : ""}.</p>
      <div className="mt-3 space-y-3">
        {q.options.map((option, o) => (
          <div key={o} data-track="quiz-anh" className={`flex items-center rounded-xl transition-colors ${optionColor(q.correct === o)}`}>
            <button data-haptic="strong" data-track="quiz-dap-an-dung" aria-pressed={q.correct === o} aria-label={`Chọn đáp án ${o + 1} là đúng`} onClick={() => choose(o)} className="press grid min-h-14 w-12 shrink-0 place-items-center">
              <span className={`grid size-7 place-items-center rounded-full ${q.correct === o ? "bg-on-brand text-brand" : "border-2 border-edge bg-surface"}`}>
                {q.correct === o && <svg viewBox="0 0 24 24" aria-hidden className="pop size-5" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.5 10 17.5 19 7" /></svg>}
              </span>
            </button>
            <GrowingField className="min-w-0 flex-1 rounded-lg py-3 text-lg font-semibold placeholder:font-normal placeholder:text-current placeholder:opacity-75" maxLength={LIMITS.option} value={option} label={`Đáp án ${o + 1}`}
              placeholder={q.pics?.[o] ? "Chỉ hình cũng được" : o < LIMITS.minOptions ? `Đáp án ${o + 1}` : "Để trống là bỏ"}
              onChange={(text) => type({ options: q.options.map((x, n) => (n === o ? text : x)) })} />
            {q.pics?.[o] ? (
              <button data-track="quiz-bo-anh" className="press relative m-1.5 size-14 shrink-0" aria-label={`Bỏ ảnh đáp án ${o + 1}`} onClick={() => patch(q.key, (now) => withPic(now, o, ""))}>
                <img src={imageUrl(q.pics[o]!)} alt="" draggable={false} className="size-full rounded-lg object-cover" />
                <span aria-hidden className="absolute -top-1.5 -right-1.5 grid size-6 place-items-center rounded-full bg-danger text-sm leading-none text-white">×</span>
              </button>
            ) : (
              <PhotoButton label={`Thêm ảnh đáp án ${o + 1}`} className="press grid size-11 shrink-0 place-items-center" onError={setError}
                onPick={async (file) => { const id = await uploadPhoto(file, 480); patch(q.key, (now) => withPic(now, o, id)); }}><Camera /></PhotoButton>
            )}
          </div>
        ))}
      </div>
      {(q.image || q.pics?.some(Boolean)) && <p className="mt-2 text-sm text-soft">Chỉ dùng ảnh của bạn hoặc ảnh người ta đã đồng ý. Ai có link đều xem được.</p>}
      <div className="flex justify-between">
        {q.options.length < LIMITS.maxOptions
          ? <button data-track="quiz-them-dap-an" className="link" onClick={() => type({ options: [...q.options, ""] })}>Thêm đáp án</button> : <span />}
        <button data-track="quiz-xoa-cau" className="link text-red" onClick={remove}>Xóa câu</button>
      </div>

      {unused.length > 0 && (
        <section className="mt-6">
          <p className="font-semibold">Hoặc lấy câu có sẵn</p>
          <div className="mt-2 space-y-2">
            {unused.map((t) => (
              <button key={t.text} data-track="quiz-cau-co-san" className="press block min-h-12 w-full rounded-xl bg-tint px-4 py-2 text-left" onClick={() => {
                const next = change({ ...withKey(t), key: q.key });
                quick.current = true;
                window.scrollTo(0, 0);
                if (t.correct !== undefined && t.correct >= 0) advance(step, next); // câu đố đã có đáp án
              }}>{t.text}</button>
            ))}
          </div>
        </section>
      )}
    </StepFrame>
    <div className="bottom-bar sticky bottom-0 -mx-4 mt-4 border-t border-line bg-paper px-4 pt-3">
      <p role="alert" className="text-red">{error}</p>
      <div className="grid grid-cols-2 gap-3">
        <button data-track="quiz-truoc" className="btn-line disabled:opacity-35" disabled={step === 0} onClick={previous}>Trước</button>
        <button data-track="quiz-sau" className="btn-main" onClick={() => finish()?.()}>{step + 1 < questions.length ? "Sau" : "Xong"}</button>
      </div>
    </div>
    </>
  );
}

/** Ô nhập tự cao lên theo nội dung, để chữ dài không bị cắt trên màn hình hẹp. */
function GrowingField(props: { value: string; label: string; placeholder: string; maxLength: number; className: string; onChange: (value: string) => void }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    const el = ref.current!;
    const fit = () => {
      el.style.height = "auto";
      el.style.height = `${el.scrollHeight + el.offsetHeight - el.clientHeight}px`;
    };
    fit();
    addEventListener("resize", fit); // xoay ngang màn hình
    return () => removeEventListener("resize", fit);
  }, [props.value]);
  return (
    <textarea ref={ref} rows={1} className={`block w-full resize-none overflow-hidden bg-transparent ${props.className}`} value={props.value} maxLength={props.maxLength}
      aria-label={props.label} placeholder={props.placeholder} enterKeyHint="done"
      onKeyDown={(e) => { if (e.key === "Enter" && !e.nativeEvent.isComposing) { e.preventDefault(); e.currentTarget.blur(); } }}
      onChange={(e) => props.onChange(e.target.value.replace(/\n/g, " "))} />
  );
}
