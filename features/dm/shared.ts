import { cleanText, textProblem, type Problem } from "../../core/text.ts";

export const LIMITS = { text: 500, keepDays: 7, perDay: 200, requests: 20, pending: 3, profileDays: 90,
  photoBytes: 150 * 1024, audioBytes: 300 * 1024, audioSeconds: 30, mediaPerDay: 20, mediaTotal: 100 * 1024 * 1024 } as const;

export interface Other { id: string; name: string; avatar: number }
export interface Line { id: number; mine: boolean; text: string; media: "" | "photo" | "audio"; at: number;
  /** Số người thả từng cảm xúc, và của mình (-1 là chưa thả). */
  reacts: number[]; my: number; their: number;
  /** Tin được trả lời. */
  reply?: { mine: boolean; text: string } }
/** none: chưa ai xin. waiting: mình xin, đang đợi. asked: họ xin mình. open: nhắn được. */
export type LinkState = "none" | "waiting" | "asked" | "open";
export interface Talk { them: Other; blocked: boolean; state: LinkState; messages: Line[] }
export interface ThreadRow extends Other { state: LinkState; text: string | null; mine: boolean; at: number }
export interface DmNews { from: string; name: string; kind: "message" | "request" | "accepted"; text: string; at: number }

export function parseMessage(value: unknown): { text: string } | { problem: Problem } {
  const text = cleanText(typeof value === "string" ? value.replace(/\p{Cs}/gu, "") : "");
  const message = textProblem(text, "Tin nhắn", LIMITS.text);
  return message ? { problem: { message } } : { text };
}
