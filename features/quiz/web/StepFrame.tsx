import { useEffect, useLayoutEffect, useRef, type ReactNode } from "react";
import type { Mood } from "../../../core/web/crab.ts";
import { Crab } from "../../../core/web/icons.tsx";
import type { Motion } from "../../../core/web/screens.ts";
import type { CardMove } from "../../../core/web/swipe.ts";
import { imageUrl } from "../shared.ts";

/** Mỗi câu là một lá bài trên xấp bài: kéo trái sang câu sau, kéo phải về câu trước. */
export function StepFrame(props: {
  stepKey: string | number; index: number; total: number; title?: string; motion: Motion;
  onBack?: () => void; backLabel?: string; crab?: { mood: Mood; line: string }; children: ReactNode;
  /** Gọi khi kéo thẻ. Trả về việc cần làm, hoặc undefined nếu chưa đi được. */
  onDrag: (dir: CardMove["dir"]) => (() => void) | undefined;
  /** Chỉ kéo thẻ khi chạm ngay trên thẻ, chỗ khác vuốt là về màn trước. */
  ownDrag?: boolean;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  const drag = useRef(props.onDrag);
  drag.current = props.onDrag;
  useEffect(() => {
    const listen = (e: Event) => { const move = (e as CustomEvent<CardMove>).detail; move.go = drag.current(move.dir); };
    addEventListener("cardmove", listen);
    return () => removeEventListener("cardmove", listen);
  }, []);
  useLayoutEffect(() => { // trước khi vẽ: bấm nút qua câu thì thẻ mới hiện ngay ở đầu trang
    heading.current?.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }, [props.stepKey]);
  const left = props.total - props.index - 1;
  return (
    <>
      <div className="flex min-h-11 items-center gap-2">
        {props.crab && <span className="size-10 shrink-0"><Crab mood={props.crab.mood} /></span>}
        <span className="shrink-0 font-semibold text-soft">Câu {props.index + 1}/{props.total}</span>
        {props.crab && <span key={props.stepKey} className="pop min-w-0 truncate text-sm">{props.crab.line}</span>}
        {props.onBack && <button data-track={props.backLabel ? "quiz-ve-danh-sach" : "quiz-lui"} className="link ml-auto shrink-0" onClick={props.onBack}>{props.backLabel ?? "Quay lại"}</button>}
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-line" aria-hidden>
        <div className="fill h-full origin-left rounded-full bg-brand" style={{ transform: `scaleX(${(props.index + 1) / props.total})` }} />
      </div>
      <div className="relative mt-5">
        {left > 1 && <div aria-hidden className="card absolute inset-0 rotate-2" />}
        {left > 0 && <div aria-hidden className="card absolute inset-0 -rotate-1" />}
        <div key={props.stepKey} data-card={props.ownDrag ? "own" : true} className={`card relative min-h-[75svh] touch-pan-y p-4 ${props.motion === "back" ? "undeal" : "deal"}`}>
          <h2 ref={heading} tabIndex={-1} className={props.title ? "text-2xl leading-snug break-words outline-none" : "sr-only"}>{props.title ?? `Câu ${props.index + 1}`}</h2>
          {props.children}
        </div>
      </div>
    </>
  );
}

/** Tải trước ảnh của câu hai bên, để kéo thẻ sang là có ảnh ngay, không chớp trắng. */
export function preload(questions: readonly { image?: string; pics?: string[] }[] | undefined, at: number) {
  for (const q of [questions?.[at - 1], questions?.[at + 1]]) {
    for (const id of [q?.image, ...(q?.pics ?? [])]) if (id) new Image().src = imageUrl(id);
  }
}

/** Đáp án: nền trung tính, được chọn thì cả ô đổi sang màu chính. */
export const optionColor = (picked: boolean) => (picked ? "bg-brand text-on-brand" : "bg-tint text-text");

export function OptionButton(props: { text: string; label: string; pic?: string; picked: boolean; disabled?: boolean; onPick: () => void }) {
  return (
    <button data-haptic="strong" data-track="quiz-chon" disabled={props.disabled} aria-pressed={props.picked} aria-label={props.label} onClick={props.onPick}
      className={`press flex w-full flex-col rounded-xl text-left text-lg font-semibold break-words ${props.pic ? "p-1.5" : "min-h-14 justify-center px-4 py-3"} ${optionColor(props.picked)}`}>
      {props.pic && <img src={imageUrl(props.pic)} alt="" draggable={false} className="aspect-square w-full rounded-lg object-cover" />}
      {props.text && <span className={props.pic ? "block px-1 pt-1.5 text-base" : ""}>{props.text}</span>}
    </button>
  );
}
