import { cleanText, parseName, textProblem, type Problem } from "../../core/text.ts";

// Kiểu dữ liệu và luật dùng chung cho cả giao diện lẫn API.

export const LIMITS = {
  question: 300,
  answer: 500,
  photoBytes: 200 * 1024,
  audioBytes: 300 * 1024,
  audioSeconds: 30,
  perSender: 20, // một máy gửi vào một hộp trong một ngày
  pending: 100, // câu chưa trả lời mà một hộp giữ
  mediaTotal: 150 * 1024 * 1024, // ảnh và ghi âm cả app
  reports: 3, // đủ số máy này báo cáo thì ẩn
  questionDays: 14,
  boxDays: 30,
} as const;

export type MediaKind = "" | "photo" | "audio" | "both";
export const MEDIA_LABEL: Record<MediaKind, string> = { "": "", photo: "Một tấm ảnh", audio: "Một đoạn ghi âm", both: "Ảnh và ghi âm" };

export interface Question {
  id: string;
  text: string;
  media: MediaKind;
  answer: string | null;
  answeredAt: number | null;
  createdAt: number;
  /** Chỉ chủ hộp thấy: đã bị báo cáo đủ số nên người khác không thấy. */
  hidden?: boolean;
}
export interface BoxView {
  id: string;
  name: string;
  owner: boolean;
  /** Hồ sơ của chủ link. Người hỏi thì không bao giờ có. */
  host?: { id: string; avatar: number };
  /** Đã trả lời, mới trả lời trước. */
  answered: Question[];
  /** Chủ hộp: mọi câu chưa trả lời. Người hỏi: câu của máy này đang chờ. */
  waiting: Question[];
  now: number;
}
export interface AskInbox { fresh: Record<string, number>; items: { box: string; text: string; media: MediaKind; at: number }[]; alive: string[]; now: number }
/** Câu mình đã hỏi ở link người khác vừa được trả lời. */
export interface AnswerNews { box: string; name: string; answer: string; at: number }

const clean = (value: unknown) => cleanText(typeof value === "string" ? value.replace(/\p{Cs}/gu, "") : value);

export function parseQuestion(value: unknown, hasMedia: boolean): { text: string } | { problem: Problem } {
  const text = clean(value);
  if (!text && hasMedia) return { text };
  const message = textProblem(text, "Câu hỏi", LIMITS.question);
  return message ? { problem: { message } } : { text };
}
export function parseAnswer(value: unknown): { text: string } | { problem: Problem } {
  const text = clean(value);
  const message = textProblem(text, "Câu trả lời", LIMITS.answer);
  return message ? { problem: { message } } : { text };
}
export { parseName };

/** Loại file nhận ra từ mấy byte đầu, không tin lời máy gửi. null là không nhận. */
export function mediaType(kind: "photo" | "audio", data: Uint8Array): string | null {
  const at = (from: number, text: string) => [...text].every((ch, i) => data[from + i] === ch.charCodeAt(0));
  const starts = (...bytes: number[]) => bytes.every((b, i) => data[i] === b);
  if (data.length < 100) return null;
  if (kind === "photo") return data.length <= LIMITS.photoBytes && starts(0xff, 0xd8, 0xff) ? "image/jpeg" : null;
  if (data.length > LIMITS.audioBytes) return null;
  if (at(4, "ftyp")) return "audio/mp4";
  if (starts(0x1a, 0x45, 0xdf, 0xa3)) return "audio/webm";
  return at(0, "OggS") ? "audio/ogg" : null;
}
