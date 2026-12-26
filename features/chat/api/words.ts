// So chữ với danh sách từ chặn trong bảng chat_words.
//
// - Mục có dấu ("gái gọi") khớp khi người ta gõ đúng dấu hoặc bỏ hết dấu ("gai goi"), không khớp chữ khác dấu ("cái gối").
// - Mục viết không dấu ("chat sex") khớp với mọi kiểu dấu.
// - Chữ thay số ("g4i g0i"), chữ kéo dài ("gáiiii"), chữ rời ("g á i g ọ i") và viết dính ("gáigọi") đều được đưa về một dạng.

const SWAP: Record<string, string> = { "0": "o", "1": "i", "3": "e", "4": "a", "5": "s", "7": "t", "8": "b", "@": "a", $: "s" };
const strip = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").replace(/đ/g, "d");
const squeeze = (s: string) => s.replace(/(.)\1+/gu, "$1");

function tokens(text: string): string[] {
  const found = text.normalize("NFKC").toLowerCase().match(/[\p{L}\p{M}\p{N}@$]+/gu) ?? [];
  return found.map((t) => squeeze((/\p{L}/u.test(t) ? t.replace(/[0134578@$]/g, (c) => SWAP[c]!) : t).normalize("NFC")));
}
/** Dạng trần để so hai câu có giống nhau không. Toàn emoji thì giữ nguyên. */
export const fold = (text: string) => tokens(text).map(strip).join("") || text.replace(/\s/g, "");

export interface BlockedWord { parts: string[]; joined: string }
export function readWords(words: string[]): BlockedWord[] {
  return words.map((w) => { const parts = tokens(w); return { parts, joined: strip(parts.join("")) }; }).filter((w) => w.parts.length);
}

/** Một từ khớp khi cùng chữ cái, và nếu cả hai bên đều có dấu thì dấu phải giống. */
const same = (typed: string, blocked: string) => {
  const bare = strip(typed);
  return bare === strip(blocked) && (typed === bare || typed === blocked || strip(blocked) === blocked);
};

export function hasBlocked(text: string, words: BlockedWord[]): boolean {
  const list = tokens(text);
  // Các chữ rời đứng cạnh nhau được ghép lại: "g á i g ọ i" thành "gáigọi"
  const runs: string[] = [];
  let run = "";
  for (const t of [...list, "  "]) {
    if ([...t].length === 1) run += t;
    else { if (run.length > 1) runs.push(strip(run)); run = ""; }
  }
  const glued = list.map(strip);
  return words.some(({ parts, joined }) =>
    list.some((_, i) => parts.every((p, k) => list[i + k] !== undefined && same(list[i + k]!, p)))
    || (joined.length >= 6 && (glued.includes(joined) || runs.some((r) => squeeze(r).includes(joined)))));
}
