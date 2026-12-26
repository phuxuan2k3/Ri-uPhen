import type { Insight } from "../../core/insight.ts";
import { TEMPLATES } from "./content/templates.ts";
import { KIND_LABEL, KINDS, type Kind } from "./shared.ts";

/** Mã của một câu mẫu, tính từ chữ của câu nên xếp lại thứ tự vẫn đúng. Câu người dùng tự viết thì không có mã. */
const codeOf = (text: string) => {
  let hash = 7;
  for (const ch of text) hash = (hash * 31 + ch.codePointAt(0)!) >>> 0;
  return `quiz-mau-${hash.toString(36)}`;
};
export const sampleCode = (kind: Kind, text: string) => (TEMPLATES[kind].some((t) => t.text === text) ? codeOf(text) : "");

/** Mã sự kiện và phễu của quiz. Ngưỡng và gợi ý sửa nằm ở features/insight/content/rules.ts. */
export const insight: Insight = {
  id: "quiz",
  name: "RiêuPhen",
  screens: {
    "/rieuphen": "Chọn bộ câu hỏi",
    "/create": "Soạn quiz", "/create#*": "Soạn câu", "/create#-1": "Xem lại rồi lấy link",
    "/q/:id": "Đang mở quiz", "/q/:id#-1": "Nhập biệt danh", "/q/:id#*": "Làm câu", "/q/:id#phieu": "Phiếu điểm", "/q/:id#hong": "Không mở được quiz",
    "/manage/:id": "Trang quản lý quiz",
  },
  entries: { "/q/:id": "Link quiz được gửi" },
  ends: ["/q/:id#phieu", "/manage/:id"],
  events: {
    ...Object.fromEntries(KINDS.map((k) => [`quiz-chon-${k}`, `Chọn bộ ${KIND_LABEL[k]}`])),
    "quiz-bo": "Danh sách bộ câu hỏi", "quiz-doi-ten": "Đổi tên", "quiz-lam-tiep": "Làm tiếp quiz đang dở", "quiz-mo-cu": "Mở quiz đã tạo",
    "quiz-nut-soan": "Nút Soạn", "quiz-ai-soan": "Nhờ AI soạn", "quiz-ai-xong": "AI soạn xong", "quiz-ai-hong": "AI không soạn được",
    "quiz-dap-an-dung": "Chọn đáp án đúng", "quiz-truoc": "Trước", "quiz-sau": "Sau", "quiz-ve-danh-sach": "Về danh sách",
    "quiz-anh": "Thêm ảnh", "quiz-bo-anh": "Bỏ ảnh", "quiz-them-dap-an": "Thêm đáp án", "quiz-xoa-cau": "Xóa câu", "quiz-cau-co-san": "Lấy câu có sẵn",
    "quiz-sua-cau": "Mở một câu để sửa", "quiz-hoan-tac": "Hoàn tác", "quiz-them-cau": "Thêm câu", "quiz-lay-link": "Lấy link chia sẻ",
    "quiz-co-link": "Quiz có link", "quiz-lan": "Quiz có link, do người vừa làm quiz của bạn tạo",
    "quiz-copy": "Copy link", "quiz-gui": "Gửi link", "quiz-co-nguoi-mo": "Thấy có người mở quiz", "quiz-tuy-chon": "Tùy chọn khác", "quiz-choi-thu": "Chơi thử",
    "quiz-sua": "Sửa quiz", "quiz-nhan-ban": "Nhân bản", "quiz-link-quan-ly": "Chép link quản lý", "quiz-xoa": "Xóa quiz", "quiz-tra-loi": "Trả lời bình luận", "quiz-xoa-binh-luan": "Xóa bình luận",
    "quiz-nut-bat-dau": "Nút Bắt đầu", "quiz-ten-khac": "Lấy tên ngẫu nhiên", "quiz-bat-dau": "Bắt đầu làm", "quiz-chon": "Chọn đáp án", "quiz-lui": "Quay lại câu trước", "quiz-cau-cuoi": "Tới câu cuối", "quiz-nop-lai": "Nộp lại",
    "quiz-ghep-mat": "Thêm mặt vào phiếu", "quiz-bo-mat": "Bỏ mặt khỏi phiếu", "quiz-tao-tu-phieu": "Tạo quiz của bạn (dưới phiếu)", "quiz-tao-tu-loi": "Tạo quiz (từ trang báo lỗi)", "quiz-chia-phieu": "Chia sẻ phiếu",
    "quiz-binh-luan": "Mở ô bình luận", "quiz-gui-binh-luan": "Gửi bình luận", "quiz-bao-cao": "Báo cáo quiz", "quiz-tin": "Mở một tin",
  },
  items: Object.fromEntries(KINDS.flatMap((k) => TEMPLATES[k].map((t) => [codeOf(t.text), t.text]))),
  api: [
    "/images", "/images/:id", "/quizzes", "/quizzes/:id", "/quizzes/:id/attempts", "/quizzes/:id/reports", "/quizzes/:id/comments", "/quizzes/:id/comments/:comment",
    "/quizzes/:id/comments/:comment/reply", "/quizzes/:id/replies", "/quizzes/:id/manage", "/quizzes/:id/push", "/inbox", "/quiz/ai-questions",
  ],
  funnels: [
    { id: "quiz-tao", name: "Tạo quiz", steps: [
      ["/rieuphen", "Mở màn chọn bộ"], ["/create", "Bắt đầu soạn"], ["/create#-1", "Soạn đủ câu"], ["quiz-co-link", "Có link"],
      [["quiz-copy", "quiz-gui"], "Copy hoặc gửi link"], ["quiz-co-nguoi-mo", "Thấy có người mở"],
    ] },
    { id: "quiz-lam", name: "Làm quiz", steps: [
      ["/q/:id#-1", "Mở link"], ["quiz-bat-dau", "Bấm Bắt đầu"], ["/q/:id#0", "Câu 1"], ["quiz-cau-cuoi", "Câu cuối"], ["/q/:id#phieu", "Nhận phiếu"],
    ] },
    { id: "quiz-rut", name: "Làm xong rủ tiếp", steps: [
      ["/q/:id#phieu", "Nhận phiếu"], ["quiz-tao-tu-phieu", "Bấm tạo quiz của mình"], ["quiz-co-link", "Có link"],
    ] },
    { id: "quiz-ai", name: "Nhờ AI soạn", steps: [
      ["quiz-ai-soan", "Bấm Soạn"], ["quiz-ai-xong", "Nhận câu hỏi"], ["quiz-co-link", "Có link"], [["quiz-copy", "quiz-gui"], "Copy hoặc gửi link"],
    ] },
  ],
  goals: [
    { id: "quiz-ru-tao", name: "Làm xong mà không bấm tạo quiz của mình", from: "/q/:id#phieu", to: "quiz-tao-tu-phieu" },
    { id: "quiz-ru-chia", name: "Làm xong mà không chia sẻ phiếu", from: "/q/:id#phieu", to: "quiz-chia-phieu" },
    { id: "quiz-gui-link", name: "Có link mà không copy hay gửi", from: "quiz-co-link", to: ["quiz-copy", "quiz-gui"] },
    { id: "quiz-cho-ai", name: "Bỏ đi trong lúc chờ AI soạn", from: "quiz-ai-soan", to: ["quiz-ai-xong", "quiz-ai-hong"] },
    { id: "quiz-do-ai", name: "Quiz AI soạn mà bỏ dở", from: "quiz-ai-xong", to: "quiz-co-link" },
    ...KINDS.map((k) => ({ id: `quiz-do-${k}`, name: `Bộ ${KIND_LABEL[k]} tạo dở`, from: `quiz-chon-${k}`, to: "quiz-co-link" })),
  ],
  viral: { made: "quiz-co-link", spread: "quiz-lan", name: "Người tạo quiz" },
};
