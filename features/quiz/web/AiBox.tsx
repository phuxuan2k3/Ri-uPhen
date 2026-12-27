import { useEffect, useRef, useState } from "react";
import { haptic } from "../../../core/web/feel.ts";
import { Crab, Sparkles } from "../../../core/web/icons.tsx";
import { messageOf, request } from "../../../core/web/request.ts";
import { track } from "../../../core/web/track.ts";
import { LIMITS, type Question } from "../shared.ts";
import { CommentBar } from "../../../core/web/CommentBar.tsx";

const WAITING = ["Đang vắt óc...", "Đang bịa đáp án sai...", "Đang lướt mạng lấy cảm hứng...", "Đang cười một mình...", "Sắp xong rồi..."];

/** Gõ chủ đề, AI soạn câu hỏi. */
export function AiBox({ onDone }: { onDone: (questions: Question[]) => void }) {
  const [topic, setTopic] = useState("");
  const [waiting, setWaiting] = useState(-1); // từ 0 trở lên là đang chờ
  const [error, setError] = useState("");
  const [left, setLeft] = useState<{ uses: number; pictures: number } | null>(null);
  const loadLeft = () => request<{ uses: number; pictures: number }>("GET", "/quiz/ai-left").then((next) => alive.current && setLeft(next), () => { /* không có số thì thôi */ });
  const alive = useRef(true);
  useEffect(() => { alive.current = true; void loadLeft(); return () => { alive.current = false; }; }, []);
  const busy = waiting >= 0;
  useEffect(() => {
    if (!busy) return;
    const timer = setInterval(() => setWaiting((n) => Math.min(n + 1, WAITING.length - 1)), 4000);
    return () => clearInterval(timer);
  }, [busy]);

  return (
    <form className="ai-card mt-4" onSubmit={async (e) => {
      e.preventDefault();
      if (busy || !topic.trim()) return;
      (document.activeElement as HTMLElement | null)?.blur();
      setError("");
      setWaiting(0);
      track("quiz-ai-soan");
      try {
        const { questions } = await request<{ questions: Question[] }>("POST", "/quiz/ai-questions", { data: { topic }, timeout: 60_000 });
        if (!alive.current) return; // đã sang màn khác
        haptic("success");
        track("quiz-ai-xong");
        onDone(questions);
      } catch (err) {
        haptic("error");
        track("quiz-ai-hong");
        setError(messageOf(err));
        setWaiting(-1);
        void loadLeft();
      }
    }}>
      <h2 className="ai-title flex items-center gap-2.5">
        <span className="ai-fill grid size-9 place-items-center rounded-xl p-1.5"><Sparkles /></span>Để AI soạn cho
      </h2>
      {busy ? (
        <div className="ai-ring busy mt-3"><p role="status" className="flex min-h-13 items-center gap-3 rounded-full px-4">
          <span className="size-9 shrink-0 animate-bounce"><Crab mood="sweat" /></span><span key={waiting} className="pop">{WAITING[waiting]}</span>
        </p></div>
      ) : (
        <div className="ai-ring mt-3"><CommentBar label="Chủ đề cho AI soạn" placeholder="Trà sữa, Sơn Tùng, học thêm..." maxLength={LIMITS.topic} value={topic} onChange={setTopic}>
          <button data-track="quiz-nut-soan" className="ai-fill press m-1 min-h-11 shrink-0 rounded-full px-5 font-semibold" disabled={!topic.trim()}>Soạn</button>
        </CommentBar></div>
      )}
      {left && (
        <p className="mt-3 flex flex-wrap items-center gap-2 text-sm">
          <span className={`rounded-full px-3 py-1 font-semibold ${left.pictures ? "ai-fill" : "bg-tint text-soft"}`}>Ảnh chế: còn {left.pictures}/{LIMITS.aiPictures} lượt</span>
          <span className="text-soft">{left.pictures ? "hôm nay" : left.uses ? `vẫn soạn chữ được ${left.uses} lần` : "mai quay lại nha"}</span>
        </p>
      )}
      <p role="alert" className="mt-1 text-red">{error}</p>
    </form>
  );
}
