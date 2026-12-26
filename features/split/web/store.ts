import { load, save } from "../../../core/web/storage.ts";
import { DAY, LIMITS } from "../shared.ts";
import type { Account, Accounts } from "./account.ts";

/** Những gì máy này nhớ về một nhóm. */
export interface Known {
  id: string;
  title: string;
  at: number;
  /** Mã quản lý, chỉ có ở máy người tạo. */
  token?: string;
  /** Mã của mình trong nhóm. */
  me?: string;
  accounts: Accounts;
  /** Phần sau dấu # của link đã gửi hoặc nhận gần nhất. Khác bây giờ nghĩa là nhóm chưa có link mới. */
  shared?: string;
}
let memory: Known[] | null = null; // trình duyệt chặn lưu thì vẫn nhớ tới khi đóng trang
export const knownGroups = (): Known[] =>
  (memory ??= load<Known[]>("split:groups", [])).filter((g) => g.at > Date.now() - LIMITS.keepDays * DAY);
export const knownGroup = (id: string) => knownGroups().find((g) => g.id === id);

export function rememberGroup(id: string, patch: Partial<Known>): Known {
  const group: Known = { title: "", accounts: {}, ...knownGroup(id), ...patch, id, at: Date.now() };
  save("split:groups", (memory = [group, ...knownGroups().filter((g) => g.id !== id)].slice(0, 50)));
  return group;
}
export const forgetGroup = (id: string) => save("split:groups", (memory = knownGroups().filter((g) => g.id !== id)));

/** Tài khoản nhập lần trước, để nhóm sau khỏi gõ lại. */
export const loadMyAccount = () => load<Account | null>("split:account", null);
export const saveMyAccount = (account: Account) => save("split:account", account);

/** Nhóm đang tạo dở. */
export interface Draft { title: string; names: string[] }
export const loadDraft = () => load<Draft | null>("split:draft", null);
export const saveDraft = (draft: Draft | null) => save("split:draft", draft);
