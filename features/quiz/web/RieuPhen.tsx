import { useState } from "react";
import { Link, useLocation, useSearch } from "wouter";
import { AiBox } from "./AiBox.tsx";
import { SlideList } from "../../../core/web/SlideList.tsx";
import { track } from "../../../core/web/track.ts";
import { loadName, nextName, saveName } from "../../../core/web/name.ts";
import { PRESELECTED, TEMPLATES } from "../content/templates.ts";
import { KIND_LABEL, LIMITS, type Kind } from "../shared.ts";
import { useInbox } from "./inbox.ts";
import { loadDraft, ownedQuizzes, saveDraft, withKey } from "./store.ts";

const HINT: Record<Kind, string> = {
  trend: "Có đáp án sẵn, gửi là chơi",
  friends: "Bạn bè hiểu bạn cỡ nào",
  couple: "Người ấy hiểu bạn cỡ nào",
  tet: "Cả nhà hiểu bạn cỡ nào",
  custom: "Đố gì cũng được",
};

/** Thứ tự và độ nổi: Bạn thân đứng đầu, tới Tết, còn lại như nhau. */
const ORDER: Kind[] = ["friends", "tet", "trend", "couple", "custom"];
const FACE: Partial<Record<Kind, { box: string; title: string; hint: string }>> = {
  friends: { box: "bg-brand py-5 text-on-brand", title: "text-2xl", hint: "" },
  tet: { box: "bg-tint-strong py-4", title: "text-xl", hint: "text-sm" },
};
const PLAIN = { box: "bg-tint py-3", title: "text-lg", hint: "text-sm text-soft" };

/** Màn đầu của app Rieuphen: chọn bộ câu hỏi. */
export function RieuPhen() {
  const [, go] = useLocation();
  const source = new URLSearchParams(useSearch()).get("from") ?? undefined;
  const [draft] = useState(loadDraft);
  const { fresh } = useInbox();
  const mine = ownedQuizzes(); // đọc lại mỗi khi hộp tin đổi, vì quiz hết hạn bị gỡ khỏi danh sách
  const [name] = useState(() => {
    const known = loadName() || nextName();
    saveName(known);
    return known;
  });

  function start(kind: Kind) {
    track(`quiz-chon-${kind}`);
    const questions = kind === "custom"
      ? Array.from({ length: LIMITS.minQuestions }, () => withKey({ text: "", options: ["", ""] }))
      : TEMPLATES[kind].slice(0, PRESELECTED).map(withKey);
    saveDraft({ name, kind, questions, source, walk: kind === "trend" }); // đố trend có sẵn đáp án, vẫn cho lật từng thẻ
    go("/create");
  }

  return (
    <>
      <h1>Đố gì đây?</h1>
      <p className="mt-1">Bạn đang là <b className="font-semibold">{name}</b>. <Link href={`/${source ? `?from=${source}` : ""}`} data-track="quiz-doi-ten" className="link">Đổi tên</Link></p>
      <div className="mt-4" data-track="quiz-bo">
        <SlideList items={ORDER} onPick={start}>
          {(k) => {
            const face = FACE[k] ?? PLAIN;
            return (
              <span className={`slide-face flex w-full items-center rounded-xl px-4 ${face.box}`}>
                <span className="slide-text flex-1">
                  <span className={`block font-bold leading-snug ${face.title}`}>{KIND_LABEL[k]}</span>
                  <span className={face.hint}>{HINT[k]}</span>
                </span>
              </span>
            );
          }}
        </SlideList>
      </div>

      <AiBox onDone={(questions) => {
        saveDraft({ name, kind: "custom", questions: questions.map(withKey), source, ai: true });
        go("/create");
      }} />

      {draft && !draft.editing && <Link href="/create" data-track="quiz-lam-tiep" className="link mt-3">Làm tiếp quiz đang dở</Link>}
      {mine.length > 0 && (
        <section className="mt-6">
          <h2>Quiz của bạn</h2>
          <ul className="sheet mt-2 divide-y divide-line py-1">
            {mine.map((q) => (
              <li key={q.id}>
                <Link href={`/manage/${q.id}#${q.token}`} data-track="quiz-mo-cu" className="flex min-h-12 items-center justify-between gap-3">
                  <span className="min-w-0 py-1.5">
                    <span className="block truncate font-semibold text-ink">{q.title || (q.kind ? KIND_LABEL[q.kind] : "Quiz")}</span>
                    <span className="block truncate text-sm text-soft">ký tên {q.name}</span>
                  </span>
                  {fresh[q.id]
                    ? <span className="shrink-0 rounded-full bg-danger px-2.5 py-0.5 text-sm font-semibold text-white">{fresh[q.id]} mới</span>
                    : <span className="shrink-0 text-soft">{new Date(q.createdAt).toLocaleDateString("vi-VN")}</span>}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
