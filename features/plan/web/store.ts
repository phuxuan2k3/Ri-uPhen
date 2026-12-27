import { load, save } from "../../../core/web/storage.ts";
import type { Kind } from "../content/templates.ts";
import { LIMITS } from "../shared.ts";

/** Kèo đang soạn, giữ lại khi lỡ thoát. */
export interface Draft {
  kind: Kind;
  title: string;
  times: number[];
  places: string[];
  /** Tự chốt trước mốc sớm nhất bao lâu, trống là để app chọn. */
  lead?: number;
  source?: string;
}
export const loadDraft = () => load<Draft | null>("plan:draft", null);
export const saveDraft = (draft: Draft | null) => save("plan:draft", draft);

export interface OwnedPlan { id: string; token: string; title: string; createdAt: number }
export const ownedPlans = () => load<OwnedPlan[]>("plan:mine", []).filter((p) => p.createdAt > Date.now() - LIMITS.keepDays * 86_400_000);
export const rememberPlan = (plan: OwnedPlan) => save("plan:mine", [plan, ...ownedPlans()]);

/** Mã quản lý trong link đang mở, trống là link thường. */
export const linkToken = () => /^#[a-z0-9]{32}$/.test(location.hash) ? location.hash.slice(1) : "";

/** Mã phiếu của máy này ở một kèo. Người tạo dùng luôn mã quản lý. */
export const loadKey = (id: string) => ownedPlans().find((p) => p.id === id)?.token ?? load<string>(`plan:key:${id}`, "");
export function ensureKey(id: string): string {
  const known = loadKey(id);
  if (known) return known;
  const key = Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, "0")).join("");
  save(`plan:key:${id}`, key);
  return key;
}
/** Kèo của người khác mà máy này đã trả lời, để được nhắc trước giờ. */
export const joinedPlans = () => load<string[]>("plan:joined", []).map((id) => ({ id, token: loadKey(id) })).filter((p) => p.token);
export const rememberJoined = (id: string) => save("plan:joined", [id, ...load<string[]>("plan:joined", []).filter((other) => other !== id)].slice(0, 20));
export function forgetPlan(id: string) {
  save("plan:joined", load<string[]>("plan:joined", []).filter((other) => other !== id));
  save("plan:mine", ownedPlans().filter((p) => p.id !== id));
  for (const key of ["key", "seen"]) save(`plan:${key}:${id}`, null);
}
