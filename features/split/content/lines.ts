import { pickLine } from "../../../core/text.ts";

// Câu cua nói. {ai} là người còn nợ, {chủ} là người chờ tiền. Thêm bớt thoải mái.
const NAG = [
  "{ai} ơi, tiền không có chân đâu, chuyển đi nó mới tới.",
  "{ai} ăn thì nhanh mà chuyển thì chậm ghê ta.",
  "Ủa {ai}, app ngân hàng bị khóa hay lòng bị khóa?",
  "{ai} seen link chưa hay để cua bò qua nhà?",
  "{chủ} đang ăn mì gói chờ {ai} đó.",
  "Nợ {chủ} mà ngủ ngon vậy {ai}?",
];
const OWE = [
  "Trả lẹ còn rủ đi tiếp.",
  "Chuyển xong là lương tâm nhẹ hẳn.",
  "Ăn rồi thì chuyển, đừng để cua nhắc.",
  "Tình bạn có giá, giá ghi ở dưới.",
];
const WAIT = [
  "Ngồi rung đùi đợi tiền về thôi.",
  "Hôm nay bạn là chủ nợ, đi đứng oai lên.",
  "Đứa nào chưa chuyển thì mai khỏi rủ.",
];

/** Nhắc một người còn nợ. Cả ngày một câu, mai đổi câu khác. */
export const nagLine = (debtor: string, creditor: string, day = Math.floor(Date.now() / 86_400_000)) =>
  pickLine(NAG, `${debtor}${day}`).replaceAll("{ai}", debtor).replaceAll("{chủ}", creditor);
export const oweLine = (seed: string) => pickLine(OWE, seed);
export const waitLine = (seed: string) => pickLine(WAIT, seed);
