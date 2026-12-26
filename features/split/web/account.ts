import { BANKS } from "../content/banks.ts";

/**
 * Số tài khoản chỉ sống ở hai chỗ: trên máy người dùng, và sau dấu # của link (#tk=...).
 * Trình duyệt không gửi phần sau dấu # đi. KHÔNG đưa Account vào bất kỳ lời gọi request() nào.
 */
export interface Account { bin: string; number: string }
/** Tài khoản theo mã người trong nhóm. */
export type Accounts = Record<string, Account>;

export const bankName = (bin: string) => BANKS.find((b) => b.bin === bin)?.name ?? "";

/** Luật riêng cho số tài khoản: 6 tới 19 chữ hoặc số (NAPAS cho tối đa 19). Bỏ dấu cách, chấm, gạch khi chép vào. */
export function parseAccount(bin: string, number: string): { account: Account } | { message: string } {
  if (!bankName(bin)) return { message: "Chưa chọn ngân hàng" };
  const clean = number.replace(/[\s.-]/g, "").toUpperCase();
  if (!clean) return { message: "Chưa nhập số tài khoản" };
  if (!/^[A-Z0-9]{6,19}$/.test(clean)) return { message: "Số tài khoản phải có 6 tới 19 chữ số" };
  return { account: { bin, number: clean } };
}

/** Phần sau dấu # của link gửi cho nhóm: #tk=mã người-BIN-số tài khoản, nhiều người cách nhau bằng dấu _ */
export function toHash(accounts: Accounts): string {
  const list = Object.entries(accounts).map(([id, { bin, number }]) => `${id}-${bin}-${number}`).sort();
  return list.length ? `#tk=${list.join("_")}` : "";
}

/** Đọc phần sau dấu #. Mã quản lý (#sua=...) và số tài khoản không bao giờ nằm chung một link. */
export function readHash(hash: string): { token?: string; accounts: Accounts } {
  const token = /^#sua=([a-z0-9]{32})$/.exec(hash)?.[1];
  if (token) return { token, accounts: {} };
  const accounts: Accounts = {};
  for (const part of /^#tk=([\w-]+)/.exec(hash)?.[1]?.split("_") ?? []) {
    const [id = "", bin = "", number = ""] = part.split("-");
    const parsed = parseAccount(bin, number);
    if (/^[a-z0-9]{4}$/.test(id) && "account" in parsed) accounts[id] = parsed.account;
  }
  return { accounts };
}
