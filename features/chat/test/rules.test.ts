import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { Counter, network, nextWake, pickColor, pickTag, RATES, vnDay, waitFor } from "../api/rules.ts";
import { sameSite } from "../api/routes.ts";
import { fold, hasBlocked, readWords } from "../api/words.ts";
import { ROOM_NAMES } from "../content/rooms.ts";
import { chatProblem, CLOSE, LIMITS, mentioned, messageProblem, tidy, typingLine, type Message } from "../shared.ts";
import { apply, EMPTY, linesOf, stopFor, type RoomState } from "../web/state.ts";

const HOUR = 3_600_000, NOW = Date.UTC(2026, 11, 27, 5);

describe("tốc độ", () => {
  it("phòng riêng 1 tin mỗi giây, phòng chung 1 tin mỗi 3 giây", () => {
    expect(waitFor([], RATES.privateSay, NOW)).toBe(0);
    expect(waitFor([NOW - 400], RATES.privateSay, NOW)).toBe(600);
    expect(waitFor([NOW - 1000], RATES.privateSay, NOW)).toBe(0);
    expect(waitFor([NOW - 1000], RATES.publicSay, NOW)).toBe(2000);
  });
  it("tối đa 20 tin mỗi phút, chờ tới khi tin cũ nhất trôi qua", () => {
    const times = Array.from({ length: 20 }, (_, i) => NOW - 40_000 + i * 1500);
    expect(waitFor(times, RATES.privateSay, NOW)).toBe(20_000);
    expect(waitFor(times.slice(1), RATES.privateSay, NOW)).toBe(0);
  });
  it("đếm riêng từng người", () => {
    const c = new Counter();
    c.add("a", NOW);
    expect(c.wait("a", RATES.privateSay, NOW + 100)).toBe(900);
    expect(c.wait("b", RATES.privateSay, NOW + 100)).toBe(0);
  });
});

describe("lọc chữ", () => {
  const words = readWords(["gái gọi", "chat sex", "bê đê"]);
  it.each(["có gái gọi không", "GAI GOI đây", "g4i g0i nha", "gáiiii gọi", "g á i g ọ i", "g.a.i g.o.i", "gáigọi", "chát sẽx", "chat s3x đi", "ｇáｉ ｇọｉ"])("chặn: %s", (text) => expect(hasBlocked(text, words)).toBe(true));
  it.each(["gãi gối", "cái gọi là", "con bé đẻ rồi", "chat xem nào", "đm vui vãi", "ai gọi đó", "5 anh em"])("cho qua: %s", (text) => expect(hasBlocked(text, words)).toBe(false));
  it("danh sách có sẵn không chặn câu thường ngày", () => {
    const sql = readFileSync("migrations/202612270420_chat_init.sql", "utf8");
    const list = readWords([...sql.slice(sql.indexOf("INSERT INTO chat_words")).split(";")[0]!.matchAll(/\('([^']+)'\)/g)].map((m) => m[1]!));
    expect(list.length).toBeGreaterThan(30);
    for (const ok of ["tháng mới vui vẻ", "con mới về", "thang moi vui ve", "ai đi khách sạn không", "show hàng mới mua nè", "trái bao nhiêu tiền", "bắc kỳ thú", "ngành gì", "mọi người ơi", "lu moi di hoc ve", ...ROOM_NAMES]) expect([ok, hasBlocked(ok, list)]).toEqual([ok, false]);
  });
  it("chặn link, số điện thoại, số tài khoản kể cả khi viết lách", () => {
    for (const bad of ["vô abc.com nha", "0912 345 678", "0912/345/678", "0-9-1-2-3-4-5-6-7-8", "０９１２３４５６７８", "stk 1234567890", ""]) expect([bad, messageProblem(bad)]).not.toEqual([bad, null]);
    for (const ok of ["mai 9h30 nha", "đm trễ 15 phút rồi", "2 + 2 = 5", "❤️😂"]) expect(messageProblem(ok)).toBeNull();
    expect(messageProblem("a".repeat(LIMITS.text))).toBeNull();
    expect(messageProblem("a".repeat(LIMITS.text + 1))).toMatch(/300/);
  });
  it("bỏ chữ tàng hình, giữ emoji ghép", () => {
    expect(tidy("a\u200bb\u202ec\n d")).toBe("abc d");
    expect(tidy("👨‍👩‍👧")).toBe("👨‍👩‍👧");
    expect(tidy(`a${"\u0300".repeat(40)}`).length).toBeLessThan(6);
    expect(tidy(42)).toBe("");
  });
  it("so câu giống nhau bất kể dấu, hoa thường, kéo dài", () => {
    expect(fold("Mua ĐIIII bạn")).toBe(fold("mua di ban"));
    expect(fold("😂")).not.toBe(fold("❤️"));
  });
  it("tên phòng gợi ý đều dùng được", () => { for (const n of ROOM_NAMES) expect(chatProblem(n, "Tên phòng", LIMITS.roomName)).toBeNull(); });
});

describe("đuôi số, ngày, giờ dậy", () => {
  it("không trùng tên thì không có đuôi, trùng thì số chưa ai dùng", () => {
    expect(pickTag([])).toBe(0);
    const taken = [0];
    for (let i = 0; i < 59; i++) taken.push(pickTag(taken));
    expect(new Set(taken).size).toBe(60);
    expect(taken.slice(1).every((t) => t >= 10 && t < 100)).toBe(true);
    expect(pickTag(Array.from({ length: 61 }, (_, i) => i))).toBeGreaterThanOrEqual(100);
    expect(pickColor([0, 1, 2, 3, 4])).toBe(5);
    expect(pickColor([0, 1, 2, 3, 4, 5])).toBeLessThan(6);
  });
  it("ngày tính theo giờ Việt Nam", () => {
    const late = Date.UTC(2026, 11, 27, 16, 59); // 23:59
    expect(vnDay(late).label).toBe("2026-12-27");
    expect(vnDay(late).end - late).toBe(60_000);
    expect(vnDay(late + 60_000).label).toBe("2026-12-28");
  });
  it("vắng thì ngủ tới lúc phải dọn, có việc canh thì mỗi phút", () => {
    expect(nextWake(NOW, false, null)).toBeNull();
    expect(nextWake(NOW, false, NOW - HOUR)).toBe(NOW + 23 * HOUR);
    expect(nextWake(NOW, false, NOW - 30 * HOUR)).toBe(NOW + 60_000);
    expect(nextWake(NOW, true, NOW - HOUR)).toBe(NOW + 60_000);
  });
  it("IPv6 chỉ lấy phần mạng", () => {
    expect(network("1.2.3.4")).toBe("1.2.3.4");
    expect(network("2001:db8:1:2:aaaa::1")).toBe(network("2001:0db8:1:2:bbbb:cc:dd:ee"));
    expect(network("2001:db8::1")).toBe("2001:db8:0:0");
  });
  it("chỉ trang của app được nối vào", () => {
    expect(sameSite("https://a.dev", "https://a.dev/api/chat/ws/chung")).toBe(true);
    expect(sameSite("http://localhost:5173", "http://localhost:8787/x")).toBe(true);
    for (const bad of [undefined, "null", "https://b.dev", "https://a.dev.b.dev"]) expect(sameSite(bad, "https://a.dev/x")).toBe(false);
  });
});

describe("trạng thái trên máy", () => {
  const who = (id: string, name = id) => ({ id, name, tag: 0, color: 0 });
  const msg = (id: number, by = "b", cid = `c${id}`): Message => ({ id, cid, who: who(by), text: `t${id}`, reacts: [0, 0, 0, 0, 0], mine: -1 });
  const hi = (messages: Message[]) => ({ t: "hi", room: { name: "x", public: true, locked: false, owner: false }, me: who("a"), online: 1, messages }) as const;
  it("nối lại không mất và không lặp tin", () => {
    let s: RoomState = apply(EMPTY, hi([msg(1)]), 0);
    s = { ...s, outbox: [{ cid: "c5", text: "t5", why: "" }, { cid: "c6", text: "t6", why: "" }] };
    s = apply(s, hi([msg(1), msg(2), msg(5, "a")]), 0); // tin 5 tới nơi mà chưa kịp nhận hồi âm
    expect(s.messages.map((m) => m.id)).toEqual([1, 2, 5]);
    expect(s.outbox.map((p) => p.cid)).toEqual(["c6"]);
    s = apply(apply(s, { t: "msg", m: msg(6, "a") }, 0), { t: "msg", m: msg(6, "a") }, 0);
    expect(s.messages.map((m) => m.id)).toEqual([1, 2, 5, 6]);
    expect(s.outbox).toEqual([]);
  });
  it("bị bắt chờ thì tin vẫn xếp hàng, bị từ chối thì báo lý do", () => {
    const s = { ...EMPTY, outbox: [{ cid: "x", text: "t", why: "" }] };
    expect(apply(s, { t: "no", cid: "x", why: "chờ", wait: 900 }, 0)).toBe(s);
    expect(apply(s, { t: "no", cid: "x", why: "cấm", wait: 0 }, 0).outbox[0]).toMatchObject({ why: "cấm", refused: true });
  });
  it("đang nhập tắt khi tin tới, từ 3 người thì gộp", () => {
    let s = apply(apply(EMPTY, hi([]), 0), { t: "typing", who: who("b") }, 100);
    expect(s.typing[0]!.until).toBe(5100);
    s = apply(s, { t: "msg", m: msg(1) }, 200);
    expect(s.typing).toEqual([]);
    expect([[], ["a"], ["a", "b"], ["a", "b", "c"]].map(typingLine)).toEqual(["", "a đang nhập...", "a và b đang nhập...", "3 người đang nhập..."]);
  });
  it("ẩn người bị chặn, gộp tin liền nhau", () => {
    const lines = linesOf([msg(1), msg(2), msg(3, "z"), msg(4), msg(900_000)], ["z"], 0);
    expect(lines.map((l) => l.first)).toEqual([true, false, false, true]);
  });
  it("mã đóng kết nối", () => expect([stopFor(CLOSE.kicked), stopFor(CLOSE.stale), stopFor(1006)]).toEqual(["kicked", "", ""]));
});

describe("nhắc tên", () => {
  const members = [{ id: "a", name: "An", tag: 0 }, { id: "b", name: "An", tag: 27 }, { id: "c", name: "Thần Cồn", tag: 0 }];
  it("gọi đúng người, không phân biệt hoa thường, tên có đuôi số không gọi nhầm người trùng tên", () => {
    expect(mentioned("@an ơi", members)).toEqual(["a"]);
    expect(mentioned("ê @An #27 đâu rồi", members)).toEqual(["b"]);
    expect(mentioned("@thần cồn, @AN!", members).sort()).toEqual(["a", "c"]);
  });
  it("chữ dính liền hay không có @ thì không tính", () => {
    expect(mentioned("@anh Ba", members)).toEqual([]);
    expect(mentioned("An ơi", members)).toEqual([]);
  });
});
