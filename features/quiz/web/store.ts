import { load, save } from "../../../core/web/storage.ts";
import { LIMITS, type AttemptResult, type Kind, type Question } from "../shared.ts";

export type DraftQuestion = Question & { key: string };
export interface Draft {
  name: string;
  title?: string;
  kind: Kind;
  questions: DraftQuestion[];
  source?: string;
  /** Câu hỏi do AI soạn, nhắc người tạo coi lại. */
  ai?: boolean;
  /** Mở ra là lật từng thẻ dù câu nào cũng đã xong (đố trend). */
  walk?: boolean;
  /** Có giá trị khi đang sửa một quiz đã tạo. */
  editing?: { id: string; token: string };
}
let memoryDraft: Draft | null = null;
export const loadDraft = () => memoryDraft ?? load<Draft | null>("draft", null);
export const saveDraft = (draft: Draft | null) => save("draft", (memoryDraft = draft));

let counter = 0;
export const withKey = (q: Omit<Question, "correct"> & { correct?: number }): DraftQuestion => ({
  ...q, options: [...q.options], correct: q.correct ?? -1, key: `${Date.now()}-${counter++}`,
});

export interface OwnedQuiz { id: string; token: string; name: string; createdAt: number; kind?: Kind; title?: string }
export const ownedQuizzes = () =>
  load<OwnedQuiz[]>("mine", []).filter((q) => q.createdAt > Date.now() - LIMITS.keepDays * 86_400_000);
export const rememberQuiz = (quiz: OwnedQuiz) => save("mine", [quiz, ...ownedQuizzes().filter((q) => q.id !== quiz.id)]);
export const forgetQuiz = (id: string) => save("mine", ownedQuizzes().filter((q) => q.id !== id));

/** Bài đang làm dở, giữ lại khi lỡ vuốt thoát hoặc chuyển sang app khác. */
export interface Progress { name: string; answers: number[]; step: number; version: number; comments?: Record<number, string> }
export const loadProgress = (id: string) => load<Progress | null>(`doing:${id}`, null);
export const saveProgress = (id: string, progress: Progress | null) => save(`doing:${id}`, progress);

export interface Played { name: string; answers: number[]; result: AttemptResult; version: number; comments?: Record<number, string> }
export const loadPlayed = (id: string) => load<Played | null>(`played:${id}`, null);
/** Các lượt chơi có bình luận, để hỏi xem chủ quiz trả lời chưa. */
export function commentedPlays(): { id: string; token: string }[] {
  try {
    return Object.keys(localStorage).filter((key) => key.startsWith("played:")).flatMap((key) => {
      const id = key.slice(7), played = loadPlayed(id);
      return played?.result.token && Object.keys(played.comments ?? {}).length ? [{ id, token: played.result.token }] : [];
    });
  } catch { return []; }
}
export const savePlayed = (id: string, played: Played | null) => save(`played:${id}`, played);
