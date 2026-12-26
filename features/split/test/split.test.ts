import jsQR from "jsqr";
import { encode } from "uqr";
import { expect, it } from "vitest";
import { BANKS } from "../content/banks.ts";
import { awards, balances, money, parseExpense, parseMembers, parseMoney, plan, settle, shares, type GroupData, type Transfer } from "../shared.ts";
import { parseAccount, readHash, toHash } from "../web/account.ts";
import { crc16, plainText, vietQr } from "../web/vietqr.ts";

/** Ngẫu nhiên nhưng lặp lại được, để trượt thì dò ra được. */
function random(seed: number) {
  return (max: number) => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) % max;
  };
}
const people = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `m${i}`, name: `Người ${i}` }));
function randomGroup(rand: (max: number) => number, max = 20): GroupData {
  const members = people(2 + rand(max - 1));
  const unit = [1, 1000, 10_000, 50_000][rand(4)]!; // tiền lẻ, và tiền chẵn hay gặp ngoài đời
  const expenses = Array.from({ length: 1 + rand(50) }, () => {
    const among = members.filter(() => rand(3) > 0).map((m) => m.id);
    return { label: "", payer: members[rand(members.length)]!.id, amount: (1 + rand(500)) * unit, among: among.length ? among : [members[0]!.id] };
  });
  return { title: "Thử", members, expenses, transfers: [] };
}
const sum = (list: Iterable<number>) => [...list].reduce((a, b) => a + b, 0);
/** Áp hết các lần chuyển vào số dư, mọi người phải về 0. */
const settled = (group: GroupData, transfers: Transfer[]) => [...balances(group, transfers).values()].every((v) => v === 0);

it("chia đều: tổng luôn khớp, lẻ cộng từng đồng cho người đứng trước", () => {
  expect(shares(100_000, 3)).toEqual([33_334, 33_333, 33_333]);
  expect(shares(5, 4)).toEqual([2, 1, 1, 1]);
  const rand = random(1);
  for (let i = 0; i < 2000; i++) {
    const amount = 1 + rand(500_000_000), n = 1 + rand(20), list = shares(amount, n);
    expect(sum(list)).toBe(amount);
    expect(list[0]! - list.at(-1)!).toBeLessThanOrEqual(1);
  }
});

it("dữ liệu ngẫu nhiên: tổng nợ bằng tổng nhận, ai cũng huề, số lần chuyển nhỏ hơn số người", () => {
  const rand = random(2);
  for (let i = 0; i < 400; i++) {
    const group = randomGroup(rand), balance = balances(group), transfers = plan(group, () => "x");
    expect(sum(balance.values())).toBe(0);
    expect(transfers.length).toBeLessThan(group.members.length);
    expect(transfers.every((t) => t.amount > 0 && Number.isInteger(t.amount) && t.from !== t.to)).toBe(true);
    expect(sum(transfers.map((t) => t.amount))).toBe(sum([...balance.values()].filter((v) => v > 0)));
    expect(settled(group, transfers)).toBe(true);
  }
});

it("ít lần chuyển nhất: so với cách thử mọi khả năng", () => {
  /** Thử hết: người đầu tiên còn lệch phải chuyển với một người ngược dấu nào đó. */
  const brute = (left: number[]): number => {
    const list = left.filter(Boolean);
    if (!list.length) return 0;
    const [first, ...rest] = list as [number, ...number[]];
    return 1 + Math.min(...rest.flatMap((v, i) => (v * first < 0 ? [brute(rest.with(i, v + first))] : [])));
  };
  const rand = random(3);
  for (let i = 0; i < 300; i++) {
    const n = 2 + rand(6), list = Array.from({ length: n - 1 }, () => rand(9) - 4);
    list.push(-sum(list));
    const transfers = settle(new Map(list.map((v, k) => [String(k), v])));
    expect(transfers.length, String(list)).toBe(brute(list));
  }
  // a + b + c và d + e + f tự huề riêng, nên 2 + 2 lần chuyển thay vì 5
  expect(settle(new Map([["a", 5], ["b", -2], ["c", -3], ["d", 11], ["e", -4], ["f", -7]]))).toHaveLength(4);
});

it("vừa sửa khoản vừa có người chuyển: sổ vẫn khớp, lần đã chuyển còn nguyên", () => {
  const rand = random(4);
  for (let i = 0; i < 150; i++) {
    let group = randomGroup(rand, 8), next = 0;
    const id = () => `t${next++}`;
    group.transfers = plan(group, id);
    for (let step = 0; step < 8; step++) {
      if (rand(2) && group.transfers.length) {
        const at = rand(group.transfers.length);
        group = { ...group, transfers: group.transfers.map((t, k) => (k === at ? { ...t, paid: !t.paid } : t)) };
      } else {
        const paid = group.transfers.filter((t) => t.paid);
        const expenses = rand(2) ? group.expenses.slice(1) : [...group.expenses, { label: "", payer: "m0", amount: 1 + rand(900_000), among: group.members.map((m) => m.id) }];
        group = { ...group, expenses };
        group.transfers = plan(group, id);
        expect(group.transfers.filter((t) => t.paid)).toEqual(paid);
        expect(group.transfers.filter((t) => !t.paid).length).toBeLessThan(group.members.length);
      }
      expect(settled(group, group.transfers)).toBe(true);
      expect(new Set(group.transfers.map((t) => t.id)).size).toBe(group.transfers.length);
    }
  }
});

it("sửa cái không liên quan thì mã lần chuyển giữ nguyên", () => {
  const group = randomGroup(random(5));
  const transfers = plan(group, () => Math.random().toString());
  expect(plan({ ...group, title: "Khác", transfers }, () => "mới")).toEqual(transfers);
});

it("đọc số tiền: dưới 1.000 là nghìn", () => {
  expect(["150", "150.000", "1500", "0", "", "1.250.000"].map(parseMoney)).toEqual([150_000, 150_000, 1500, 0, 0, 1_250_000]);
  expect(money(1_250_000)).toBe("1.250.000\u00a0đ");
  expect(money(500)).toBe("500\u00a0đ");
});

it("từ chối nhóm và khoản chi xấu", () => {
  const members = people(3);
  expect(parseMembers([{ name: "Tí" }])).toHaveProperty("message");
  expect(parseMembers([{ name: "Tí" }, { name: "tí" }])).toHaveProperty("message");
  expect(parseMembers([{ name: "Tí" }, { name: "0123 456 789" }])).toHaveProperty("message");
  expect(parseMembers(Array.from({ length: 21 }, (_, i) => ({ name: `N${i}` })))).toHaveProperty("message");
  expect(parseMembers([{ id: "zzzz", name: "Tí" }, { id: "ab12", name: "Na" }], ["ab12"])).toEqual({ value: [{ id: "", name: "Tí" }, { id: "ab12", name: "Na" }] });
  const good = { label: "Lẩu", payer: "m0", amount: 90_000, among: ["m2", "m0", "m2", "lạ"] };
  expect(parseExpense(good, members)).toEqual({ value: { ...good, among: ["m0", "m2"] } });
  for (const bad of [{ amount: 0 }, { amount: 1.5 }, { amount: "90000" }, { amount: 500_000_001 }, { payer: "x" }, { among: [] }, { label: "xem abc.com" }, { label: "tk 0123456789" }])
    expect(parseExpense({ ...good, ...bad }, members), JSON.stringify(bad)).toHaveProperty("message");
});

it("phong tặng đúng người", () => {
  const members = people(3), among = members.map((m) => m.id);
  expect(awards({ members, expenses: [{ label: "", payer: "m1", amount: 300, among }, { label: "", payer: "m0", amount: 30, among }] }))
    .toEqual({ rich: { name: "Người 1", amount: 300 }, freeloader: { name: "Người 2", amount: 110 } });
  expect(awards({ members, expenses: [{ label: "", payer: "m1", amount: 300, among: ["m1"] }] }).freeloader).toBeNull();
});

// ----- VietQR -----

it("CRC khớp ví dụ trong tài liệu NAPAS 1.5.2", () => {
  for (const sample of [
    "00020101021138570010A00000072701270006970403011200110123456780208QRIBFTTA53037045802VN6304F4E5", // mục 6.3.1
    "00020101021138600010A00000072701300006970403011697040311012345670208QRIBFTTC53037045802VN63044F52", // mục 6.3.2
    "00020101021238570010A00000072701270006970403011300110123456780208QRIBFTTA530370454061800005802VN62340107NPS68690819thanh toan don hang63042E2E", // mục 6.3.3
  ]) expect(crc16(sample.slice(0, -4))).toBe(sample.slice(-4));
});

it("mã VietQR đúng từng trường", () => {
  // Mẫu trong README của gói npm vietnam-qr-pay: ACB, 257678859, 10.000 đ
  expect(vietQr({ bin: "970416", number: "257678859" }, 10_000, "Chuyen tien"))
    .toBe("00020101021238530010A0000007270123000697041601092576788590208QRIBFTTA53037045405100005802VN62150811Chuyen tien630453E6");
  expect(vietQr({ bin: "970416", number: "257678859" }))
    .toBe("00020101021138530010A0000007270123000697041601092576788590208QRIBFTTA53037045802VN6304AE9F");
  // Trường 38 của ví dụ 6.3.3 trong tài liệu NAPAS
  expect(vietQr({ bin: "970403", number: "0011012345678" }, 180_000)).toContain("38570010A00000072701270006970403011300110123456780208QRIBFTTA530370454061800005802VN6304");
  expect(plainText("Đặng Tí <b> trả tiền lẩu, trà sữa")).toBe("Dang Ti b tra tien lau tr");
});

it("quét lại hình QR ra đúng nội dung", () => {
  const text = vietQr({ bin: "546034", number: "1234567890123456789" }, 499_999_999, "Người đẹp trai hài hước tra tien");
  const { data, size } = encode(text, { ecc: "M", border: 4 }), scale = 4, wide = size * scale;
  const pixels = new Uint8ClampedArray(wide * wide * 4).fill(255);
  for (let y = 0; y < wide; y++) for (let x = 0; x < wide; x++)
    if (data[Math.floor(y / scale)]![Math.floor(x / scale)]) pixels.fill(0, (y * wide + x) * 4, (y * wide + x) * 4 + 3);
  expect(jsQR(pixels, wide, wide)?.data).toBe(text);
});

it("danh sách ngân hàng không trùng, mã BIN đủ 6 số", () => {
  expect(new Set(BANKS.map((b) => b.bin)).size).toBe(BANKS.length);
  expect(BANKS.every((b) => /^\d{6}$/.test(b.bin) && b.name)).toBe(true);
});

it("số tài khoản: luật riêng, đi và về qua phần sau dấu #", () => {
  expect(parseAccount("970436", "0123 456.78-9")).toEqual({ account: { bin: "970436", number: "0123456789" } });
  for (const [bin, number] of [["", "0123456789"], ["123456", "0123456789"], ["970436", ""], ["970436", "123"], ["970436", "1".repeat(20)], ["970436", "abc_123456"]] as const)
    expect(parseAccount(bin, number)).toHaveProperty("message");
  const accounts = { ab12: { bin: "970436", number: "0123456789" }, cd34: { bin: "970407", number: "19001234567" } };
  expect(toHash(accounts)).toBe("#tk=ab12-970436-0123456789_cd34-970407-19001234567");
  expect(readHash(toHash(accounts))).toEqual({ accounts });
  expect(toHash({})).toBe("");
  expect(readHash("#tk=ab12-000000-0123456789_x-970436-1_<b>")).toEqual({ accounts: {} });
  const token = "a".repeat(32);
  expect(readHash(`#sua=${token}`)).toEqual({ token, accounts: {} });
});
