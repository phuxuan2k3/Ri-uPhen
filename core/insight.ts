// Mỗi app khai mã sự kiện và phễu của mình bằng kiểu Insight, ở features/<app>/insight.ts.
// Dùng ở cả hai phía: máy người dùng chỉ gửi mã có khai, máy chủ kiểm tra lại đúng danh sách đó.
// Cách viết mã màn: mẫu đường dẫn, thêm "#..." cho màn con. "#0" là bước 1, "#*" là tên chung cho mọi bước.

export interface Insight {
  /** Tên folder của app. */
  id: string;
  name: string;
  /** Mã màn → tên để đọc. Ví dụ { "/q/:id#-1": "Nhập biệt danh", "/q/:id#*": "Làm câu" }. */
  screens: Record<string, string>;
  /** Tên khi màn đó là nơi người ta bước vào, nếu khác tên trong screens. */
  entries?: Record<string, string>;
  /** Màn đi hết đường, thoát ở đây là bình thường nên không tính là bỏ dở. */
  ends?: string[];
  /** Mã nút (data-track) và mã việc (track()) → tên để đọc. */
  events: Record<string, string>;
  /** Mã của nội dung do mình soạn sẵn (trackItem()), không phải nội dung người dùng viết. */
  items?: Record<string, string>;
  /** Mẫu đường dẫn API. Không khai thì chỉ biết phần đầu, ví dụ "/chat/*". */
  api?: string[];
  /** Phễu: đi đúng thứ tự từ trên xuống. Mỗi bước là mã màn hoặc mã sự kiện, mảng là "một trong các mã". */
  funnels?: { id: string; name: string; steps: [string | string[], string][] }[];
  /** Bao nhiêu phiên có from rồi mới có to. Ngưỡng và gợi ý đặt ở features/insight/content/rules.ts theo id. */
  goals?: { id: string; name: string; from: string; to: string | string[] }[];
  /** Độ lan truyền: số lần spread chia số lần made. */
  viral?: { made: string; spread: string; name: string };
}

/** Phần khung: màn hình chính, thanh trên cùng, thông báo. */
export const FRAME: Insight = {
  id: "khung",
  name: "Khung chung",
  screens: { "/": "Màn hình chính", "/notifications": "Thông báo", "/privacy": "Quyền riêng tư", "/404": "Trang không có" },
  ends: ["/notifications", "/privacy"],
  events: {
    "ten-khac": "Tên khác", "mo-app": "Mở app", "chuong": "Chuông", "bao-loi": "Báo lỗi", "noel": "Giáng sinh",
    "ve-nha": "Về màn hình chính", "ten-app": "Tên app trên cùng", "rieng-tu": "Quyền riêng tư", "bat-bao": "Bật tắt báo về máy", "bat-bao-huong-dan": "Đóng hướng dẫn bật báo",
  },
};

export const MAX_STEPS = 200;
export const MAX_BYTES = 8 * 1024;
/** Nút chưa gắn mã. */
export const UNNAMED = "?";
export const pathOf = (screen: string) => screen.split("#")[0]!;
/** App chưa khai gì: lấy tạm phần đầu đường dẫn làm mã. */
export const bareInsight = (path: string, name?: string): Insight => {
  const id = path.split("/")[1] ?? "";
  return { id, name: name ?? id, screens: {}, events: {} };
};

/** Một bước: [số phần mười giây từ đầu phiên, mã]. Chữ đầu của mã là loại bước, xem features/insight/shared.ts. */
export type Step = [number, string];
export interface Session {
  id: string;
  /** Phiên đã kéo dài bao nhiêu phần mười giây. */
  age: number;
  os: "android" | "iphone" | "khac";
  /** Đang ở trong app nào: "" là trình duyệt bình thường. */
  place: "" | "zalo" | "facebook" | "tiktok" | "khac";
  width: number;
  net: "" | "cham" | "nhanh";
  theme: "noel" | "thuong";
  /** Lần mở thứ mấy và mấy ngày từ lần đầu, đếm trên máy. */
  visit: number;
  days: number;
  /** App dùng lần đầu tiên. */
  first: string;
  /** 1: lần đầu quay lại trong ngày 1 tới 6. 7: lần đầu quay lại trong ngày 7 tới 13. */
  back: 0 | 1 | 7;
  /** Mấy mili giây thì hiện trang, 0 là không đo được. */
  load: number;
  steps: Step[];
}
