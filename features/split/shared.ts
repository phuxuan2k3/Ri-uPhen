import { cleanText, parseName, textProblem } from "../../core/text.ts";

// Kiểu dữ liệu và luật chia tiền, dùng ở cả hai phía.

export const DAY = 86_400_000;
export const LIMITS = { members: 20, expenses: 50, title: 60, label: 40, amount: 500_000_000, keepDays: 30 };

export interface Member { id: string; name: string }
export interface Expense { label: string; payer: string; amount: number; among: string[] }
/** Một lần chuyển tiền. paid chỉ là lời người ta tự khai. */
export interface Transfer { id: string; from: string; to: string; amount: number; paid: boolean; /** Lúc người khác (không phải người tạo) báo đã chuyển. */ paidAt?: number }
export interface PaidNews { group: string; title: string; name: string; amount: number; at: number }
export interface GroupData { title: string; members: Member[]; expenses: Expense[]; transfers: Transfer[] }
/** version tăng mỗi lần người tạo sửa, để hai máy cùng sửa không đè nhau. */
export interface Group extends GroupData { id: string; version: number }

// ----- Tiền -----

export const money = (amount: number) => `${String(amount).replace(/\B(?=(\d{3})+$)/g, ".")}\u00a0đ`;

/** Chữ trong ô tiền thành số đồng. Dưới 1.000 thì hiểu là nghìn: gõ "150" là 150.000. */
export function parseMoney(text: string): number {
  const value = Number(text.replace(/\D/g, "").slice(0, 12));
  return value < 1000 ? value * 1000 : value;
}

// ----- Kiểm tra dữ liệu. Chỉ nhặt đúng các trường cần, trường lạ bị bỏ. -----

type Parsed<T> = { value: T } | { message: string };

export function parseTitle(input: unknown): Parsed<string> {
  const value = cleanText(input), message = textProblem(value, "Tên cuộc vui", LIMITS.title);
  return message ? { message } : { value };
}

/** Người chưa có mã thì id là "", máy chủ sẽ cấp. known là các mã đã cấp cho nhóm này. */
export function parseMembers(input: unknown, known: string[] = [], min = 2): Parsed<Member[]> {
  const list: unknown[] = Array.isArray(input) ? input : [];
  if (list.length < min) return { message: "Phải có từ 2 người mới chia được" };
  if (list.length > LIMITS.members) return { message: `Tối đa ${LIMITS.members} người thôi` };
  const value: Member[] = [];
  for (const item of list) {
    const { id, name } = (item ?? {}) as Partial<Member>;
    const parsed = parseName(name);
    if ("problem" in parsed) return parsed.problem;
    if (value.some((m) => m.name.toLowerCase() === parsed.name.toLowerCase())) return { message: `Có hai người tên ${parsed.name}, đổi một tên cho khỏi lộn` };
    const kept = typeof id === "string" && known.includes(id) && !value.some((m) => m.id === id) ? id : "";
    value.push({ id: kept, name: parsed.name });
  }
  return { value };
}

export function parseExpense(input: unknown, members: Member[]): Parsed<Expense> {
  const { label, payer, amount, among } = (input ?? {}) as Partial<Record<keyof Expense, unknown>>;
  const name = cleanText(label);
  const message = name && textProblem(name, "Tên khoản", LIMITS.label); // để trống cũng được
  if (message) return { message };
  if (typeof amount !== "number" || !Number.isInteger(amount) || amount <= 0) return { message: "Chưa nhập số tiền" };
  if (amount > LIMITS.amount) return { message: `Mỗi khoản tối đa ${money(LIMITS.amount)}` };
  if (!members.some((m) => m.id === payer)) return { message: "Chưa chọn ai trả" };
  const split = members.filter((m) => Array.isArray(among) && among.includes(m.id)).map((m) => m.id); // luôn theo thứ tự trong nhóm
  if (!split.length) return { message: "Chưa chọn chia cho ai" };
  return { value: { label: name, payer: payer as string, amount, among: split } };
}

export function parseExpenses(input: unknown, members: Member[]): Parsed<Expense[]> {
  const list: unknown[] = Array.isArray(input) ? input : [];
  if (list.length > LIMITS.expenses) return { message: `Tối đa ${LIMITS.expenses} khoản thôi` };
  const value: Expense[] = [];
  for (const item of list) {
    const parsed = parseExpense(item, members);
    if ("message" in parsed) return parsed;
    value.push(parsed.value);
  }
  return { value };
}

// ----- Chia tiền -----

/** Chia đều. Phần lẻ cộng dần từng đồng cho những người đứng trước, nên tổng luôn khớp. */
export function shares(amount: number, people: number): number[] {
  const each = Math.floor(amount / people), extra = amount % people;
  return Array.from({ length: people }, (_, i) => each + (i < extra ? 1 : 0));
}

/** Số dư từng người: dương là được nhận, âm là đang nợ. paid là những lần đã chuyển rồi. */
export function balances({ members, expenses }: Pick<GroupData, "members" | "expenses">, paid: Pick<Transfer, "from" | "to" | "amount">[] = []): Map<string, number> {
  const result = new Map(members.map((m) => [m.id, 0]));
  const add = (id: string, amount: number) => void result.set(id, (result.get(id) ?? 0) + amount);
  for (const { payer, amount, among } of expenses) {
    add(payer, amount);
    shares(amount, among.length).forEach((share, i) => add(among[i]!, -share));
  }
  for (const { from, to, amount } of paid) { add(from, amount); add(to, -amount); }
  return result;
}

type Debt = Pick<Transfer, "from" | "to" | "amount">;

/**
 * Ít lần chuyển nhất: tách mọi người thành nhiều nhóm nhỏ nhất có thể mà nhóm nào cũng tự huề,
 * nhóm k người thì cần k - 1 lần chuyển.
 */
export function settle(balance: Map<string, number>): Debt[] {
  const left = [...balance].filter(([, amount]) => amount !== 0).map(([id, amount]) => ({ id, amount }));
  const result: Debt[] = [];
  // Hai người vừa khít nhau thì ghép luôn. Ghép vậy không bao giờ làm tăng số lần chuyển.
  for (let i = 0; i < left.length; i++) {
    const j = left.findIndex((p, n) => n > i && p.amount === -left[i]!.amount);
    if (j < 0) continue;
    const [a, b] = [left[i]!, left[j]!];
    const [debtor, creditor] = a.amount < 0 ? [a, b] : [b, a];
    result.push({ from: debtor.id, to: creditor.id, amount: creditor.amount });
    left.splice(j, 1);
    left.splice(i--, 1);
  }
  for (const group of zeroGroups(left.map((p) => p.amount))) {
    // Trong một nhóm: người nợ nhiều nhất chuyển cho người được nhận nhiều nhất, mỗi lần có ít nhất một người huề
    const people = group.map((i) => ({ ...left[i]! }));
    for (;;) {
      const debtor = people.reduce((a, b) => (b.amount < a.amount ? b : a));
      const creditor = people.reduce((a, b) => (b.amount > a.amount ? b : a));
      const amount = Math.min(-debtor.amount, creditor.amount);
      if (amount <= 0) break;
      result.push({ from: debtor.id, to: creditor.id, amount });
      debtor.amount += amount;
      creditor.amount -= amount;
    }
  }
  return result;
}

/** Tách dãy có tổng 0 thành nhiều nhóm nhất mà nhóm nào cũng có tổng 0. Mỗi tập con là một số nhị phân. */
function zeroGroups(amounts: number[]): number[][] {
  const n = amounts.length;
  if (n < 6) return n ? [amounts.map((_, i) => i)] : []; // đã ghép cặp hết nên phải từ 3 + 3 người mới tách được
  // Người cuối luôn nằm trong nhóm còn lại, nên chỉ cần xét các tập con của n - 1 người đầu
  const size = 1 << (n - 1);
  const sum = new Float64Array(size), best = new Int8Array(size);
  for (let set = 1; set < size; set++) {
    const low = set & -set;
    sum[set] = sum[set ^ low]! + amounts[31 - Math.clz32(low)]!;
    let most = 0;
    for (let rest = set; rest; rest &= rest - 1) most = Math.max(most, best[set ^ (rest & -rest)]!);
    best[set] = most + (sum[set] === 0 ? 1 : 0);
  }
  // Đi ngược: bỏ dần từng người, gặp tập con có tổng 0 thì cắt thành một nhóm
  const groups: number[][] = [];
  let group = [n - 1], set = size - 1;
  while (set) {
    if (sum[set] === 0) { groups.push(group); group = []; }
    const target = best[set]! - (sum[set] === 0 ? 1 : 0);
    for (let i = 0; i < n - 1; i++) if (set & (1 << i) && best[set ^ (1 << i)] === target) {
      group.push(i);
      set ^= 1 << i;
      break;
    }
  }
  groups.push(group);
  return groups;
}

/** Tính lại ai chuyển ai. Lần nào đã chuyển thì giữ nguyên và trừ ra, phần còn lại tính mới. */
export function plan(group: GroupData, newId: () => string): Transfer[] {
  const paid = group.transfers.filter((t) => t.paid);
  const old = group.transfers.filter((t) => !t.paid);
  return [...paid, ...settle(balances(group, paid)).map((debt) => {
    const same = old.find((t) => t.from === debt.from && t.to === debt.to && t.amount === debt.amount); // không đổi thì giữ mã cũ
    return { ...debt, id: same?.id ?? newId(), paid: false };
  })];
}

// ----- Phiếu tổng kết -----

export const totalOf = (expenses: Expense[]) => expenses.reduce((sum, e) => sum + e.amount, 0);

/** "Đại gia của đêm" trả nhiều nhất, "Ăn ké" nợ nhiều nhất (tính trước khi chuyển tiền). */
export function awards(group: Pick<GroupData, "members" | "expenses">) {
  const paid = group.members.map((m) => ({ name: m.name, amount: totalOf(group.expenses.filter((e) => e.payer === m.id)) }));
  const owed = balances(group);
  const debts = group.members.map((m) => ({ name: m.name, amount: -owed.get(m.id)! }));
  const top = (list: { name: string; amount: number }[]) => {
    const first = list.reduce((a, b) => (b.amount > a.amount ? b : a));
    return first.amount > 0 ? first : null;
  };
  return { rich: top(paid), freeloader: top(debts) };
}
