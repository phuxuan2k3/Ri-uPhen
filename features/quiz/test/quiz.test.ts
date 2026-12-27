import { describe, expect, it } from "vitest";
import { drawName, SILLY_NAMES } from "../../../core/names.ts";
import { parseName } from "../../../core/text.ts";
import { makeMeme, MEMES } from "../content/memes.ts";
import { TEMPLATES } from "../content/templates.ts";
import { grade, imagesOf, imageUrl, isAboutOwner, KINDS, parseQuiz, verdict, type Question } from "../shared.ts";

const q = (correct = 0): Question => ({ text: "Mình thích gì?", options: ["Trà", "Cà phê", "Nước"], correct });
const quiz = (questions: unknown[], name = "Bơ") => ({ name, kind: "friends", questions });
const problem = (input: unknown) => {
  const r = parseQuiz(input);
  return "problem" in r ? r.problem : null;
};

describe("grade", () => {
  const questions = [q(0), q(1), q(2)];
  it("đếm đúng số câu trả lời đúng", () => {
    expect(grade(questions, [0, 1, 2])).toBe(3);
    expect(grade(questions, [0, 0, 0])).toBe(1);
    expect(grade(questions, [1, 2, 0])).toBe(0);
  });
  it("từ chối bài làm thiếu, thừa hoặc sai kiểu", () => {
    for (const bad of [null, [], [0, 1], [0, 1, 2, 0], [0, 1, 3], [0, 1, -1], [0, 1, "2"], [0, 1, 1.5]])
      expect(grade(questions, bad)).toBeNull();
  });
});

describe("parseQuiz", () => {
  it("làm sạch khoảng trắng", () => {
    const r = parseQuiz(quiz([q(), q(), { ...q(), text: "  a   b " }], "  Bơ  "));
    expect(r).toMatchObject({ quiz: { name: "Bơ", questions: [{}, {}, { text: "a b" }] } });
  });
  it("chỉ ra câu bị lỗi", () => {
    expect(problem(quiz([q(), q(-1), q()]))?.question).toBe(1);
    expect(problem(quiz([q(), q(), { ...q(), text: "" }]))?.question).toBe(2);
    expect(problem(quiz([q(), q(), { ...q(), options: ["Trà", "trà"] }]))?.message).toContain("giống nhau");
  });
  it("giới hạn số câu", () => {
    expect(problem(quiz([q(), q()]))).not.toBeNull();
    expect(problem(quiz(Array(21).fill(q())))).not.toBeNull();
    expect(problem(quiz(Array(20).fill(q())))).toBeNull();
  });
  it("chặn link và số điện thoại, không chặn câu bình thường", () => {
    const withText = (text: string) => problem(quiz([{ ...q(), text }, q(), q()]));
    for (const bad of ["Vào https://x.y", "xem bit.ly/abc", "gọi 0912 345 678", "shop.com nhé"]) expect(withText(bad)).not.toBeNull();
    for (const ok of ["Sinh năm 1999 hay 2000?", "Trúng 100.000.000 thì sao?".replace("100.000.000", "100 triệu"), "Ăn gì... rồi?"])
      expect(withText(ok)).toBeNull();
  });
  it("không vỡ khi dữ liệu rác", () => {
    for (const bad of [null, 1, "x", {}, { name: 5 }, quiz([null, 1, "a"])]) expect(problem(bad)).not.toBeNull();
  });
});

describe("nội dung mẫu", () => {
  it.each(KINDS.filter((k) => k !== "custom"))("bộ %s có ít nhất 10 câu hợp lệ", (kind) => {
    expect(TEMPLATES[kind].length).toBeGreaterThanOrEqual(10);
    expect(problem({ name: "Bơ", kind, questions: TEMPLATES[kind].map((t) => ({ correct: 0, ...t })) })).toBeNull();
  });
  it("câu đố trend có sẵn đáp án, rải đều vị trí; câu hỏi về người tạo thì không", () => {
    expect(new Set(TEMPLATES.trend.map((t) => t.correct))).toEqual(new Set([0, 1, 2, 3]));
    for (const kind of KINDS.filter(isAboutOwner)) expect(TEMPLATES[kind].every((t) => t.correct === undefined)).toBe(true);
  });
});

it("tên gợi ý đều dùng được và không trùng", () => {
  expect(SILLY_NAMES.filter((n) => "problem" in parseName(n))).toEqual([]);
  expect(new Set(SILLY_NAMES).size).toBe(SILLY_NAMES.length);
});

it("rút tên đi hết một lượt mới lặp, qua lượt mới không ra lại tên vừa hiện", () => {
  for (let run = 0; run < 200; run++) {
    let left: string[] = [], last = "";
    for (let round = 0; round < 2; round++) {
      const seen = new Set<string>();
      for (let i = 0; i < SILLY_NAMES.length; i++) {
        const next = drawName(left, last);
        expect(next.name).not.toBe(last);
        seen.add((last = next.name));
        left = next.left;
      }
      expect(seen.size).toBe(SILLY_NAMES.length);
    }
  }
});

it("lời phê: cùng tên thì giữ nguyên, khác tên thì đa dạng", () => {
  expect(verdict("trend", 0, 8, "Na")).toEqual(verdict("trend", 0, 8, "Na"));
  const names = Array.from({ length: 60 }, (_, i) => `Người ${i}`);
  for (const kind of ["friends", "trend"] as const) for (const score of [0, 3, 4, 6, 8])
    expect(new Set(names.map((n) => verdict(kind, score, 8, n).title)).size).toBe(4);
});

it("verdict có 5 mức cho mỗi kiểu quiz", () => {
  for (const kind of ["friends", "trend"] as const)
    expect(new Set([0, 1, 3, 4, 6, 8].map((s) => verdict(kind, s, 8).title)).size).toBe(5); // 0 và 1/8 cùng mức
});

it("câu có sẵn nào cũng có ảnh meme riêng, chữ trên ảnh không lộ đáp án", () => {
  const all = Object.values(TEMPLATES).flat();
  expect(new Set(all.map((t) => t.image)).size).toBe(all.length);
  expect(imagesOf(all.map((t) => ({ correct: 0, ...t })))).toEqual([]); // không phải ảnh để lưu trong cơ sở dữ liệu
  for (const t of all) {
    expect(imageUrl(t.image!)).toMatch(/^data:image\/svg\+xml,/);
    const caption = MEMES[t.image!.slice(5)]![2].toLowerCase();
    if (t.correct !== undefined) expect(caption).not.toContain(t.options[t.correct]!.toLowerCase());
  }
});

it("ảnh AI soạn kèm: mã tự mang hình và chữ, chữ lạ thì bỏ", () => {
  const id = makeMeme("cry", "🧋", "hết tiền rồi");
  expect(id).toBe("meme~cry~🧋~HẾT TIỀN RỒI");
  expect(imageUrl(id)).toMatch(/^data:image\/svg\+xml,/);
  for (const bad of [makeMeme("vui", "🧋", "a"), makeMeme("cry", "<svg>", "a"), makeMeme("cry", "🧋", "</text><script>"), makeMeme("cry", "🧋", "x".repeat(30))]) expect(bad).toBe("");
  const q = { text: "Uống gì?", options: ["Trà", "Sữa"], correct: 0, image: id };
  expect(imagesOf([q])).toEqual([]);
  expect(parseQuiz({ name: "Bơ", kind: "custom", questions: [q, { ...q, text: "Ăn gì?" }, { ...q, text: "Chơi gì?" }] })).not.toHaveProperty("problem");
});
