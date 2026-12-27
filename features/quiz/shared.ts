import { MADE, memeUrl } from "./content/memes.ts";
import { cleanText, parseName, pickLine, textProblem, type Problem } from "../../core/text.ts";

// Kiểu dữ liệu và luật dùng chung cho cả giao diện lẫn API.


export const KINDS = ["trend", "friends", "couple", "tet", "custom"] as const;
export type Kind = (typeof KINDS)[number];

export const KIND_LABEL: Record<Kind, string> = {
  trend: "Đố trend 2026",
  friends: "Bạn thân",
  couple: "Người yêu",
  tet: "Gia đình ngày Tết",
  custom: "Tự viết",
};

/** Bộ hỏi về chính người tạo. Các bộ còn lại là đố kiến thức, đố vui. */
export const isAboutOwner = (kind: Kind) => kind === "friends" || kind === "couple" || kind === "tet";

export function quizTitle(kind: Kind, name: string, title?: string): string {
  if (title) return `${title} · ${name} đố bạn`;
  if (kind === "trend") return `${name} đố bạn: rành trend cỡ nào?`;
  if (kind === "custom") return `${name} đố bạn đúng hết!`;
  return `Bạn hiểu ${name} cỡ nào?`;
}

export const LIMITS = {
  title: 40,
  question: 140,
  option: 80,
  minQuestions: 3,
  maxQuestions: 20,
  minOptions: 2,
  maxOptions: 4,
  attempts: 500,
  comment: 140,
  topic: 60,
  aiPerPerson: 10, // số lần nhờ AI soạn mỗi ngày của một mạng
  aiPictures: 5, // trong đó số lần được soạn kèm ảnh
  aiPerDay: 400, // của cả app, để không vượt hạn mức miễn phí
  imageBytes: 120 * 1024,
  images: 3500, // cả app; cơ sở dữ liệu miễn phí chứa được 500 MB
  keepDays: 30, // tối đa, dù vẫn có người làm
  idleDays: 1, // không ai làm nữa thì xóa
} as const;

export interface Question {
  text: string;
  options: string[];
  /** Vị trí đáp án đúng. -1 = người tạo chưa chọn. */
  correct: number;
  /** Mã ảnh của câu hỏi. */
  image?: string;
  /** Mã ảnh của từng đáp án, "" là không có. Có ảnh thì đáp án được để trống chữ. */
  pics?: string[];
}

/** Ảnh tự tải lên là mã 16 ký tự, ảnh có sẵn là "meme-<tên>", ảnh AI soạn kèm là "meme~...". */
const IMAGE_ID = /^([a-z0-9]{16}|meme-[a-z0-9-]{2,30})$/;
export const imageUrl = (id: string) => (id.startsWith("meme~") ? memeUrl(id) : id.startsWith("meme-") ? memeUrl(id.slice(5)) : `/api/images/${id}`);
/** Ảnh tải lên mà quiz đang dùng, để giữ và dọn. Ảnh có sẵn không nằm trong cơ sở dữ liệu. */
export const imagesOf = (questions: Question[]) => [...new Set(questions.flatMap((q) => [q.image, ...(q.pics ?? [])]).filter((id) => !!id && !id.startsWith("meme")))] as string[];
/** Tên gọi của đáp án ở chỗ chỉ hiện chữ. */
export const optionLabel = (q: { options: string[] }, i: number) => q.options[i] || `Hình ${i + 1}`;

export type PublicQuestion = Omit<Question, "correct">;
/** Câu mẫu: có sẵn đáp án nếu là câu đố, không có nếu hỏi về người tạo. */
export type TemplateQuestion = PublicQuestion & { correct?: number };

export interface QuizInput {
  name: string;
  /** Tên người tạo đặt cho bộ đố, không bắt buộc. */
  title?: string;
  kind: Kind;
  questions: Question[];
}

export interface PublicQuiz {
  title?: string;
  /** Hồ sơ của người tạo, để hiện ảnh và nhắn riêng. */
  owner?: { id: string; avatar: number };
  id: string;
  name: string;
  kind: Kind;
  version: number;
  questions: PublicQuestion[];
}

export interface AttemptResult {
  score: number;
  total: number;
  /** Đáp án đúng của từng câu, chỉ trả về sau khi đã nộp bài. */
  correct: number[];
  /** Mã để bình luận bằng tên của lượt chơi này. */
  token: string;
}

export interface ManagedQuiz extends QuizInput {
  id: string;
  views: number;
  createdAt: number;
  attempts: { name: string; score: number; createdAt: number; person?: string | null; avatar?: number | null }[];
  comments: { id: number; name: string; question: number; text: string; reply: string | null; person?: string | null; avatar?: number | null }[];
  /** Giờ máy chủ lúc trả về, dùng để đánh dấu đã xem tới đâu. */
  now: number;
}

/** Một tin. Cho chủ quiz: có text là bình luận, không có là vừa làm xong. Cho người chơi: reply là chủ quiz trả lời. */
export interface InboxItem {
  quiz: string;
  kind: Kind;
  name: string;
  score: number;
  total: number;
  question: number | null;
  text: string | null;
  reply?: boolean;
  createdAt: number;
}
export interface Inbox {
  /** Số tin mới, chỉ gồm chỗ có tin mới. Khóa là mã quiz mình tạo, hoặc "play:" + mã quiz mình đã chơi. */
  fresh: Record<string, number>;
  items: InboxItem[];
  /** Các quiz mình hỏi mà vẫn còn. */
  alive: string[];
  now: number;
}

export function parseComment(value: unknown): { text: string } | { problem: Problem } {
  const text = cleanText(value);
  const message = textProblem(text, "Bình luận", LIMITS.comment);
  return message ? { problem: { message } } : { text };
}

/** Kiểm tra và làm sạch quiz. Chạy ở trình duyệt để báo lỗi sớm và ở server để chặn thật. */
export function parseQuiz(input: unknown): { quiz: QuizInput } | { problem: Problem } {
  const raw = (input ?? {}) as Record<string, unknown>;
  const parsedName = parseName(raw.name);
  if ("problem" in parsedName) return parsedName;

  if (!KINDS.includes(raw.kind as Kind)) return { problem: { message: "Bộ câu hỏi không hợp lệ" } };
  if (!Array.isArray(raw.questions)) return { problem: { message: "Thiếu câu hỏi" } };
  if (raw.questions.length < LIMITS.minQuestions)
    return { problem: { message: `Cần ít nhất ${LIMITS.minQuestions} câu hỏi` } };
  if (raw.questions.length > LIMITS.maxQuestions)
    return { problem: { message: `Tối đa ${LIMITS.maxQuestions} câu hỏi` } };

  const title = cleanText(typeof raw.title === "string" ? raw.title : "");
  const wrong = title ? textProblem(title, "Tên bộ đố", LIMITS.title) : null;
  if (wrong) return { problem: { message: wrong } };

  const questions: Question[] = [];
  for (const [i, item] of raw.questions.entries()) {
    const parsed = parseQuestion(item);
    if ("message" in parsed) return { problem: { message: `Câu ${i + 1}: ${parsed.message}`, question: i } };
    questions.push(parsed.question);
  }
  return { quiz: { name: parsedName.name, ...(title && { title }), kind: raw.kind as Kind, questions } };
}

export function parseQuestion(item: unknown): { question: Question } | { message: string } {
  const q = (item ?? {}) as Record<string, unknown>;
  const text = cleanText(q.text);
  const badText = textProblem(text, "câu hỏi", LIMITS.question);
  if (badText) return { message: badText };

  const options = Array.isArray(q.options) ? q.options.map(cleanText) : [];
  if (options.length < LIMITS.minOptions || options.length > LIMITS.maxOptions)
    return { message: `cần ${LIMITS.minOptions}-${LIMITS.maxOptions} đáp án` };
  const pics = options.map((_, i) => (Array.isArray(q.pics) && typeof q.pics[i] === "string" ? (q.pics[i] as string) : ""));
  const image = typeof q.image === "string" ? q.image : "";
  const known = (id: string) => IMAGE_ID.test(id) || (MADE.test(id) && !textProblem(id.split("~")[3]!, "chữ trên ảnh", 24));
  if ([image, ...pics].some((id) => id && !known(id))) return { message: "ảnh không hợp lệ" };
  for (const [i, option] of options.entries()) {
    if (!option && pics[i]) continue;
    const badOption = textProblem(option, "đáp án", LIMITS.option);
    if (badOption) return { message: badOption };
  }
  const words = options.filter((_, i) => !pics[i]).map((o) => o.toLowerCase());
  if (new Set(words).size !== words.length) return { message: "có hai đáp án giống nhau" };

  const correct = q.correct;
  if (typeof correct !== "number" || !Number.isInteger(correct) || correct < 0 || correct >= options.length)
    return { message: "chưa chọn đáp án đúng" };
  return { question: { text, options, correct, ...(image && { image }), ...(pics.some(Boolean) && { pics }) } };
}

/** Chấm điểm. Trả về null nếu bài làm thiếu câu hoặc có đáp án không tồn tại. */
export function grade(questions: Question[], answers: unknown): number | null {
  if (!Array.isArray(answers) || answers.length !== questions.length) return null;
  let score = 0;
  for (const [i, q] of questions.entries()) {
    const a = answers[i];
    if (!Number.isInteger(a) || a < 0 || a >= q.options.length) return null;
    if (a === q.correct) score++;
  }
  return score;
}

/** Lời phê. seed thường là tên người chơi: cùng điểm nhưng mỗi người một câu. */
export function verdict(kind: Kind, score: number, total: number, seed = ""): { title: string; line: string; level: number } {
  const ratio = total ? score / total : 0;
  const level = ratio === 1 ? 0 : ratio >= 0.75 ? 1 : ratio >= 0.5 ? 2 : ratio > 0.2 ? 3 : 4;
  const [title, line] = pickLine((kind === "couple" ? COUPLE : isAboutOwner(kind) ? ABOUT_OWNER : TRIVIA)[level]!, seed);
  return { title, line, level };
}

// Mỗi nhóm là một mức điểm, từ trọn điểm xuống bét. Thêm bớt thoải mái.
const ABOUT_OWNER: [string, string][][] = [
  [
    ["Đi guốc trong bụng", "Biết cả màu quần sịp hôm nay"],
    ["Camera chạy bằng cơm", "Rình nhà người ta bao lâu rồi?"],
    ["Thám tử tư", "Conan phải gọi bằng sư phụ"],
    ["Nắm thóp toàn tập", "Đề nghị trả tiền bịt miệng"],
  ],
  [
    ["Hiểu nhau phết", "Còn vài bí mật chưa moi được"],
    ["Gần như ruột thịt", "Ruột thừa cũng là ruột"],
    ["Suýt thành thánh", "Sai vài câu cho có vẻ khiêm tốn"],
    ["Thân thật đấy", "Nhưng chưa đủ thân để vay tiền"],
  ],
  [
    ["Thân một nửa", "Nửa kia chắc thân với người khác"],
    ["Hiểu sương sương", "Sương mù dày đặc thì đúng hơn"],
    ["Lúc nhớ lúc quên", "Y như lúc mượn tiền"],
    ["Bạn theo mùa", "Hết mùa là hết biết gì"],
  ],
  [
    ["Hiểu lơ mơ", "Hình như mới quen hôm qua"],
    ["Toàn đoán mò", "Gà mổ thóc còn trúng nhiều hơn"],
    ["Quen qua loa", "Gặp ngoài đường chắc gọi nhầm tên"],
    ["Não cá vàng", "Cá vàng vừa gọi điện đòi xin lỗi"],
  ],
  [
    ["Người dưng nước lã", "Ai mời bạn vào đây vậy?"],
    ["Tình giả, nợ thật", "Đề nghị xem lại mối quan hệ này"],
    ["Sai có hệ thống", "Nhắm mắt chọn bừa còn cao điểm hơn"],
    ["Xin lỗi, bạn là ai?", "Bảo vệ ơi, có người lạ"],
  ],
];
// Người yêu có lời riêng, điểm càng thấp càng móc
const COUPLE: [string, string][][] = [
  [
    ["Yêu thiệt rồi đó", "Cưới lẹ đi, còn chờ gì nữa"],
    ["Đi guốc trong tim", "Người ta nghĩ gì cũng biết, sợ quá"],
    ["Camera tình yêu", "Theo dõi người ta kỹ vậy luôn hả?"],
    ["Đúng người rồi", "Giữ cho chặt, hàng hiếm đó"],
  ],
  [
    ["Yêu có tâm", "Sai chút xíu, dỗ một ly trà sữa là xong"],
    ["Gần chuẩn người thương", "Còn vài chuyện người ta chưa dám kể"],
    ["Cũng ra gì đó", "Nhưng câu sai thì chuẩn bị giải trình đi"],
    ["Suýt trọn vẹn", "Thiếu đúng phần quan trọng nhất"],
  ],
  [
    ["Yêu một nửa", "Nửa còn lại đang để cho ai?"],
    ["Yêu cho vui hả?", "Người ta nói gì cũng ừ mà có nghe đâu"],
    ["Nhớ nhớ quên quên", "Coi chừng quên luôn ngày kỷ niệm"],
    ["Tạm được, chưa tha", "Tối nay ngồi ôn lại từ đầu nha"],
  ],
  [
    ["Yêu kiểu gì vậy?", "Hỏi thiệt, hai người quen nhau chưa?"],
    ["Yêu qua loa", "Chắc chỉ nhớ mỗi cái mặt"],
    ["Là yêu dữ chưaaaa?", "Yêu mà đoán như bốc thăm"],
    ["Ngủ sofa nha", "Gối với mền để sẵn ngoài đó rồi"],
  ],
  [
    ["Là yêu dữ chưaaaa?", "Người dưng còn đoán trúng nhiều hơn"],
    ["Chia tay đi cho lẹ", "Giỡn thôi, mà cũng nên suy nghĩ"],
    ["Yêu nhầm người hả?", "Đang trả lời về người yêu cũ đúng không?"],
    ["Bạn là ai dzậy?", "Người ta đang đứng hình, giải thích đi"],
  ],
];
const TRIVIA: [string, string][][] = [
  [
    ["Không trượt phát nào", "Bỏ ăn bỏ ngủ để lướt mạng đúng không?"],
    ["Trùm cuối", "Đi ngủ sớm một bữa đi bạn ơi"],
    ["Não to hơn mông", "Mà mông cũng đâu có vừa"],
    ["Ăn gian hả?", "Khai mau, tra Google mấy câu?"],
  ],
  [
    ["Rành phết", "Suýt trọn điểm, tức chưa"],
    ["Cũng ra gì đấy", "Ra gì thì chưa rõ"],
    ["Giỏi mà còn phèn", "Phèn đúng mấy câu sai đó"],
    ["Á quân khu phố", "Thua đúng đứa nhà bên cạnh"],
  ],
  [
    ["Đá lấy mồ hôi", "Mồ hôi có, bàn thắng thì hên xui"],
    ["Nửa nạc nửa mỡ", "Phần mỡ hơi nhiều"],
    ["Năm ăn năm thua", "Ăn thì ít mà ngại nói"],
    ["Não đang tải", "Kẹt từ sáng tới giờ chưa xong"],
  ],
  [
    ["Ngồi dự bị", "Thôi lên khán đài ngồi luôn đi"],
    ["Đoán bằng niềm tin", "Niềm tin cũng bỏ bạn rồi"],
    ["Mạng nhà yếu hả?", "Hay là người yếu"],
    ["Học lại lớp lá", "Cô giáo vẫn giữ chỗ cho bạn"],
  ],
  [
    ["Người tối cổ", "Mới ra khỏi hang hồi sáng"],
    ["Hóa thạch sống", "Bảo tàng đang tìm bạn đó"],
    ["Sai như được trả tiền", "Trả bao nhiêu mà nhiệt tình vậy?"],
    ["Thành tích chạm đáy", "Đáy cũng giật cả mình"],
  ],
];
