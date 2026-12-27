import type { Insight } from "../../core/insight.ts";

/** Mã sự kiện và phễu của Chợ Phèn. Không có nội dung tin hay tên. */
export const insight: Insight = {
  id: "chat",
  name: "Chợ Phèn",
  screens: { "/chat": "Phòng chung", "/chat/new": "Mở phòng riêng", "/chat/:id": "Phòng riêng" },
  entries: { "/chat/:id": "Link phòng được gửi" },
  ends: ["/chat", "/chat/:id"],
  events: {
    "chat-tin": "Mở một tin",
    "chat-anh-gui": "Thêm ảnh", "chat-ghi": "Ghi âm", "chat-bo": "Bỏ ảnh hoặc ghi âm", "chat-xem": "Xem ảnh hoặc nghe", "chat-nhac": "Chọn tên để nhắc", "chat-bo-tra-loi": "Thôi trả lời", "chat-gui": "Nút Gửi tin", "chat-nhan": "Gửi một tin", "chat-gui-lai": "Gửi lại tin hỏng", "chat-mo-tin": "Mở một tin", "chat-voi-tin": "Trả lời, chép, chặn, báo cáo", "chat-tha-tim": "Thả cảm xúc",
    "chat-doi-ten": "Đổi tên", "chat-ten-khac": "Tên khác", "chat-da-hieu": "Tắt lời nhắc", "chat-bo-chan": "Bỏ chặn",
    "chat-phong-rieng": "Nút Mở phòng riêng", "chat-ten-phong": "Tên phòng khác", "chat-mo-phong": "Nút Mở phòng", "chat-co-phong": "Phòng riêng mở xong", "chat-gui-link": "Gửi link phòng", "chat-khoa": "Khóa phòng",
  },
  api: ["/chat/inbox", "/chat/unread", "/chat/media", "/chat/media/:room/:id", "/chat/rooms/:id/push", "/chat/rooms"],
  funnels: [{ id: "chat-phong", name: "Mở phòng riêng", steps: [["/chat/new", "Đặt tên phòng"], ["chat-co-phong", "Mở xong"], ["chat-gui-link", "Gửi link"]] }],
  goals: [
    { id: "chat-im", name: "Vô phòng chung mà không nhắn gì", from: "/chat", to: "chat-nhan" },
    { id: "chat-rieng-gui", name: "Mở phòng riêng mà không gửi link", from: "chat-co-phong", to: "chat-gui-link" },
  ],
};
