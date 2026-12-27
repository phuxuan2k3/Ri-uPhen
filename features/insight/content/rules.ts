// Ngưỡng và gợi ý sửa của trang /admin. Đổi thoải mái ở đây, không cần sửa code.
// Tỉ lệ viết dạng 0.25 = 25%. Đây là giả định ban đầu, có 2 tuần số liệu thì chỉnh lại.

/** Dưới chừng này phiên thì trang ghi "chưa đủ số liệu". */
export const ENOUGH = 100;

/** Mỗi lần sửa xong và đưa lên thì ghi một dòng, biểu đồ sẽ vẽ vạch để so trước và sau. */
export const MILESTONES: { day: string; what: string }[] = [
  { day: "2026-12-27", what: "Quiz mặc định còn 6 câu" },
];

export interface Rule {
  /** Quá tỉ lệ này là nên sửa. */
  over: number;
  tip: string;
}

/** Thoát trong 10 giây mà không chạm gì. */
export const QUICK = {
  over: 0.4,
  slowMs: 2500, // hiện trang lâu hơn chừng này thì coi là chậm
  tipSlow: "Trang hiện chậm. Làm nhẹ trang trước khi sửa nội dung.",
  tip: "Trang hiện nhanh mà vẫn thoát. Bớt chữ, cho thấy câu 1 ngay thay vì màn nhập tên.",
};

/** Thoát ở một màn. Khóa là mã màn như trong features/<app>/insight.ts; "" dùng cho mọi màn còn lại. */
export const EXIT: Record<string, Rule> = {
  "": { over: 0.25, tip: "Xem các lượt bên dưới coi họ làm gì ngay trước khi thoát, rồi bớt một bước ở màn này." },
  "/": { over: 0.25, tip: "Mở thẳng vào app đầu tiên, để phần chọn tên lại sau." },
  "/q/:id": { over: 0.05, tip: "Thoát khi quiz còn đang tải. Xem tốc độ mạng của các lượt này, hiện khung câu hỏi trước rồi tải sau." },
  "/q/:id#-1": { over: 0.25, tip: "Điền sẵn tên bựa, chạm là vào." },
  "/q/:id#*": { over: 0.1, tip: "Rơi ở câu đầu thì xếp câu vui nhất lên trước. Rơi đều từ câu 5 thì bớt câu." },
  "/q/:id#hong": { over: 0.5, tip: "Quiz hết hạn hay bị xóa. Gợi ý chơi luôn một quiz trend thay vì chỉ báo lỗi." },
  "/rieuphen": { over: 0.25, tip: "Đưa bộ được chọn nhiều nhất lên đầu, bớt bộ ít ai chọn." },
  "/create#*": { over: 0.1, tip: "Bớt câu chọn sẵn, hoặc cho lấy link sớm hơn." },
  "/create#-1": { over: 0.15, tip: "Tự lấy link ngay khi xong câu cuối, khỏi bấm thêm." },
};

/** Câu mẫu bị thoát gấp chừng này lần câu trung bình. */
export const ITEM = { times: 2, tip: "Bỏ hoặc viết lại câu này trong features/quiz/content/templates.ts." };

/** Mục tiêu khai ở goals của từng app. over là tỉ lệ KHÔNG đạt. "" dùng cho mục tiêu chưa có dòng riêng. */
export const GOALS: Record<string, Rule> = {
  "": { over: 0.6, tip: "Xem các lượt bên dưới để biết họ dừng ở đâu." },
  "quiz-ru-tao": { over: 0.85, tip: "Đưa nút tạo lên trên phiếu, tạo sẵn quiz cùng bộ câu, chỉ còn chọn đáp án." },
  "quiz-ru-chia": { over: 0.85, tip: "Đưa nút chia sẻ sát dưới phiếu, bớt nút khác quanh đó." },
  "quiz-gui-link": { over: 0.4, tip: "Tự mở bảng chia sẻ ngay khi có link." },
  "quiz-cho-ai": { over: 0.3, tip: "Hiện từng câu ngay khi AI viết xong thay vì chờ đủ 8 câu." },
  "quiz-do-ai": { over: 0.5, tip: "Câu AI soạn chưa hay. Sửa lời dặn cho AI, hoặc cho đổi từng câu." },
  "quiz-do-custom": { over: 0.6, tip: "Đẩy AI lên trước, đưa \"Tự viết\" xuống cuối." },
};

/** Chỗ gây bực, tính trên số phiên có vào màn đó. */
export const ANNOY: Record<"r" | "m" | "k" | "qb", Rule> = {
  r: { over: 0.05, tip: "Chạm dồn nghĩa là bấm mà không thấy gì xảy ra. Cho nút phản hồi ngay, hoặc hiện đang chờ." },
  m: { over: 0.05, tip: "Người ta tưởng chỗ này bấm được. Cho nó bấm được, hoặc làm nó bớt giống nút." },
  k: { over: 0.05, tip: "Kéo thẻ mà bị bật lại. Nói rõ còn thiếu gì, hoặc cho kéo qua." },
  qb: { over: 0.05, tip: "Vừa vào đã lùi ra: tên nút hứa một đằng, màn này một nẻo. Sửa lời trên nút dẫn vào đây." },
};

/** Thoát trong 30 giây sau khi gặp lỗi, gấp chừng này lần mức thoát trung bình. */
export const ERROR = { times: 2, tip: "Mở đúng file và dòng ghi ở trên. Sửa theo số người bị, không theo số lần lỗi." };
export const ERROR_API_TIP = "Xem nhật ký máy chủ cho đường dẫn này. Mã 0 là mất mạng, 4xx là gửi sai hoặc hết hạn, 5xx là máy chủ hỏng.";
