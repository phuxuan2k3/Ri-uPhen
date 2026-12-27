import { describe, expect, it } from "vitest";
import { KINDS, TEMPLATES } from "../content/templates.ts";
import { closeLeads, decide, defaultLead, expiryOf, fromVnInput, HOUR, isComing, LIMITS, outcome, parseBallot, parsePlan, quickDays, span, toVnInput, vnLabel, vnMidnight, vnTime, type Answer, type Ballot } from "../shared.ts";
import { calendarFile } from "../web/ics.ts";

const DAY = 24 * HOUR;
const NOW = Date.parse("2026-12-30T10:00:00+07:00"); // thứ 4
const at = (text: string) => Date.parse(`${text}:00+07:00`);
const vote = (answer: Answer, times: number[], places: number[] = []): Ballot => ({ answer, times, places, reason: null });

describe("luật chốt", () => {
  const plan = { times: [1, 2, 3], places: ["A", "B", "C"] };
  it("nhiều người chọn nhất thì thắng, giờ và chỗ tính riêng", () => {
    expect(decide(plan, [vote("go", [0, 2], [1]), vote("maybe", [2], [1, 2]), vote("go", [2], [0])])).toEqual({ time: 2, place: 1 });
  });
  it("Để coi cũng là một phiếu: hai người để coi thắng một người đi", () => {
    expect(decide(plan, [vote("go", [0]), vote("maybe", [1]), vote("maybe", [1])]).time).toBe(1);
  });
  it("hòa thì phương án nhiều người chọn Đi hơn thắng, dù đứng sau", () => {
    expect(decide(plan, [vote("maybe", [0], [0]), vote("go", [2], [2])])).toEqual({ time: 2, place: 2 });
    expect(decide(plan, [vote("go", [0, 1]), vote("maybe", [0, 1]), vote("maybe", [0]), vote("go", [1])]).time).toBe(1);
  });
  it("vẫn hòa thì mốc sớm hơn, chỗ đứng trước", () => {
    expect(decide(plan, [vote("go", [1], [2]), vote("go", [2], [1])])).toEqual({ time: 1, place: 1 });
    expect(decide(plan, [vote("go", [0, 1, 2], [0, 1, 2])])).toEqual({ time: 0, place: 0 });
  });
  it("không ai trả lời, hoặc ai cũng xù, thì lấy phương án đầu", () => {
    expect(decide(plan, [])).toEqual({ time: 0, place: 0 });
    expect(decide(plan, [vote("no", []), vote("no", [2], [2])])).toEqual({ time: 0, place: 0 }); // phiếu xù không được tính
  });
  it("kèo không ghi chỗ thì không có chỗ", () => expect(decide({ times: [1], places: [] }, [vote("go", [0])])).toEqual({ time: 0, place: null }));

  it("tự chốt đúng lúc tới hạn, người tạo chốt thì theo người tạo", () => {
    const votes = [vote("go", [2], [2])];
    const open = { ...plan, closeAt: NOW, picked: null };
    expect(outcome(open, votes, NOW - 1)).toBeNull();
    expect(outcome(open, votes, NOW)).toEqual({ time: 2, place: 2, auto: true });
    const picked = { ...open, picked: { time: 0, place: 1 } };
    expect(outcome(picked, votes, NOW - 1)).toEqual({ time: 0, place: 1, auto: false });
    expect(outcome(picked, votes, NOW + 1)).toEqual({ time: 0, place: 1, auto: false });
  });
  it("chỉ người chọn Đi và rảnh đúng giờ chốt mới bị điểm danh", () => {
    expect([vote("go", [1]), vote("go", [0]), vote("maybe", [1]), vote("no", [1])].map((v) => isComing(v, 1))).toEqual([true, false, false, false]);
  });
});

describe("giờ Việt Nam", () => {
  it("bài thử chạy đúng dù máy đặt múi giờ nào", () => {
    const old = process.env.TZ;
    const seen = ["Asia/Ho_Chi_Minh", "America/Los_Angeles", "Pacific/Kiritimati", "UTC"].map((zone) => {
      process.env.TZ = zone;
      const late = at("2026-12-31T23:30");
      return [new Date(late).getTimezoneOffset(), vnLabel(late), vnTime(late + HOUR), toVnInput(late), fromVnInput("2026-12-31T23:30"), vnMidnight(late), quickDays(late).map((d) => d.at)];
    });
    process.env.TZ = old;
    expect(new Set(seen.map(([offset]) => offset)).size).toBe(4); // chắc chắn múi giờ có đổi thật
    for (const [, ...rest] of seen) expect(rest).toEqual(seen[0]!.slice(1));
    expect(seen[0]!.slice(1, 5)).toEqual(["23:30 thứ 5, 31/12", { weekday: "Thứ 6", day: 1, month: 1, clock: "00:30" }, "2026-12-31T23:30", at("2026-12-31T23:30")]);
  });
  it("ô chọn ngày giờ để trống hay sai thì là null", () => {
    for (const bad of ["", "abc", "2026-13-01T10:00", "2026-12-31"]) expect(fromVnInput(bad)).toBeNull();
  });
  it("ngày chọn nhanh: luôn bốn ngày khác nhau, theo thứ tự, đúng thứ", () => {
    for (let i = 0; i < 7; i++) {
      const days = quickDays(NOW + i * DAY);
      expect(days.map((d) => d.at)).toEqual([...new Set(days.map((d) => d.at))].sort((a, b) => a - b));
      expect(days).toHaveLength(4);
      for (const d of days.slice(2)) expect(vnTime(d.at).weekday).toBe(d.label);
      expect(vnTime(days[0]!.at).clock).toBe("00:00");
    }
  });
  it("khoảng thời gian đọc được", () => {
    expect([10_000, 59 * 60_000, 5 * HOUR, 47 * HOUR, 48 * HOUR].map(span)).toEqual(["1 phút", "59 phút", "5 tiếng", "47 tiếng", "2 ngày"]);
  });
});

it("hạn xóa: 3 ngày sau giờ hẹn, không quá 60 ngày từ lúc tạo", () => {
  expect(expiryOf(NOW + 2 * DAY, NOW)).toBe(NOW + 5 * DAY);
  expect(expiryOf(NOW + 59 * DAY, NOW)).toBe(NOW + 60 * DAY);
  expect(expiryOf(NOW + LIMITS.aheadDays * DAY, NOW)).toBeLessThan(NOW + 60 * DAY); // hẹn xa nhất vẫn đủ 3 ngày
});

it("giờ tự chốt luôn sau bây giờ và trước mốc sớm nhất, kể cả kèo gấp", () => {
  expect(closeLeads(NOW + 5 * DAY, NOW)).toEqual([DAY, 3 * HOUR, HOUR]);
  expect(defaultLead(closeLeads(NOW + 5 * DAY, NOW))).toBe(3 * HOUR);
  expect(defaultLead(closeLeads(NOW + 2 * HOUR, NOW))).toBe(HOUR);
  for (const wait of [2 * 60_000, 30 * 60_000, 2 * HOUR, 4 * HOUR, 30 * HOUR]) for (const lead of closeLeads(NOW + wait, NOW)) {
    expect(lead).toBeGreaterThan(0);
    expect(NOW + wait - lead).toBeGreaterThan(NOW);
  }
});

it("mẫu nào cũng tạo được kèo ngay, vào bất kỳ giờ nào trong tuần", () => {
  for (const kind of KINDS) for (let h = 0; h < 168; h += 5) {
    const now = NOW + h * HOUR, t = TEMPLATES[kind];
    const times = t.picked.map(([d, hour]) => quickDays(now)[d]!.at + hour * HOUR);
    const first = Math.min(...times);
    const parsed = parsePlan({ name: "Bơ", title: t.title || "Ăn bún", times, places: [""], closeAt: first - defaultLead(closeLeads(first, now)) }, now);
    expect(parsed).toHaveProperty("plan");
    expect(t.hours).toHaveLength(8);
    for (const [, hour] of t.picked) expect(t.hours).toContain(hour); // mốc điền sẵn phải thấy được trên lưới giờ
  }
});

it("kiểm tra kèo", () => {
  const good = { name: "Bơ", title: " Nhậu  nhẹ ", times: [NOW + 2 * DAY, NOW + DAY, NOW + DAY], places: ["Quán ốc", "", "quán ốc", "Bờ kè"], closeAt: NOW + HOUR };
  expect(parsePlan(good, NOW)).toEqual({ plan: { name: "Bơ", title: "Nhậu nhẹ", times: [NOW + DAY, NOW + 2 * DAY], places: ["Quán ốc", "Bờ kè"], closeAt: NOW + HOUR } });
  const six = (make: (i: number) => unknown) => Array.from({ length: 6 }, (_, i) => make(i));
  for (const bad of [
    { name: "" }, { title: "" }, { title: "x".repeat(61) }, { title: "vào abc.com" },
    { times: [] }, { times: "x" }, { times: [1.5] }, { times: [null] }, { times: [NOW] }, { times: [NOW + 57 * DAY] }, { times: six((i) => NOW + (i + 1) * DAY) },
    { places: ["x".repeat(81)] }, { places: ["gọi 0901234567"] }, { places: six((i) => `Quán ${i}`) },
    { closeAt: NOW }, { closeAt: NOW + DAY }, { closeAt: undefined }, { closeAt: "1" },
  ]) expect(parsePlan({ ...good, ...bad }, NOW), JSON.stringify(bad)).toHaveProperty("problem");
  expect(parsePlan({ ...good, title: "Nhậu \ud83d" }, NOW)).toMatchObject({ plan: { title: "Nhậu" } }); // emoji bị cắt đôi
});

it("kiểm tra phiếu", () => {
  const plan = { times: [1, 2], places: ["A"] };
  const parse = (input: object) => parseBallot({ name: "Na", ...input }, plan);
  expect(parse({ answer: "go", times: [1, 0, 1], places: [0], reason: "Quên lý do rồi" })).toEqual({ name: "Na", ballot: { answer: "go", times: [0, 1], places: [0], reason: null } });
  expect(parse({ answer: "no", times: [1], reason: "Quên lý do rồi" })).toEqual({ name: "Na", ballot: { answer: "no", times: [], places: [], reason: "Quên lý do rồi" } });
  expect(parse({ answer: "no", reason: "  mèo đẻ " })).toMatchObject({ ballot: { reason: "mèo đẻ" } });
  expect(parse({ answer: "no" })).toMatchObject({ ballot: { reason: null } });
  for (const reason of ["gọi 0901234567", "x".repeat(61)]) expect(parse({ answer: "no", reason }), reason).toHaveProperty("problem");
  for (const bad of [{ answer: "x" }, { answer: "go" }, { answer: "maybe", times: [] }, { answer: "go", times: [2] }, { answer: "go", times: [-1] }, { answer: "go", times: ["0"] }, { answer: "go", times: [0], places: [1] }, { answer: "no", name: "" }])
    expect(parse(bad), JSON.stringify(bad)).toHaveProperty("problem");
});

it("file lịch: giờ UTC, thoát ký tự, gấp dòng 75 byte không cắt giữa chữ", () => {
  const title = "Nhậu; ốc, bia \\ " + "ấ".repeat(60);
  const text = calendarFile({ id: "abc", title, place: "12/3 Lê Lợi, Q.1\nlầu 2", at: at("2027-01-02T19:00"), now: NOW });
  const lines = text.split("\r\n");
  expect(text.replaceAll("\r\n", "")).not.toMatch(/[\r\n]/);
  expect(lines.at(-1)).toBe("");
  for (const line of lines) expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75);
  const joined = text.replaceAll("\r\n ", "");
  expect(joined).toContain("DTSTART:20270102T120000Z\r\nDTEND:20270102T140000Z");
  expect(joined).toContain(`SUMMARY:Nhậu\\; ốc\\, bia \\\\ ${"ấ".repeat(60)}\r\n`);
  expect(joined).toContain("LOCATION:12/3 Lê Lợi\\, Q.1\\nlầu 2\r\n");
  expect(calendarFile({ id: "a", title: "x", place: null, at: NOW, now: NOW })).not.toContain("LOCATION");
});
