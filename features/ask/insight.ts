import type { Insight } from "../../core/insight.ts";

/** Mã sự kiện và phễu của Hỏi Lén. */
export const insight: Insight = {
  id: "ask",
  name: "Hỏi Lén",
  screens: { "/ask": "Tạo link hỏi", "/ask/:id": "Link hỏi" },
  entries: { "/ask/:id": "Link hỏi lén được gửi" },
  ends: ["/ask/:id"],
  events: {
    "ask-nut-tao": "Nút lấy link", "ask-co-link": "Có link", "ask-lan": "Có link, do người vừa hỏi người khác tạo", "ask-gui-link": "Gửi link", "ask-copy": "Copy link",
    "ask-anh": "Thêm ảnh", "ask-ghi": "Ghi âm", "ask-bo": "Bỏ ảnh hoặc ghi âm", "ask-nut-gui": "Nút Gửi câu hỏi", "ask-hoi-nua": "Hỏi thêm câu nữa", "ask-mo-link": "Mở một link của mình", "ask-ve-ds": "Về danh sách link", "ask-xao": "Xáo chủ đề", "ask-da-gui": "Gửi câu hỏi xong",
    "ask-xem": "Xem ảnh hoặc nghe", "ask-tra-loi": "Trả lời", "ask-sua": "Sửa câu trả lời", "ask-xoa": "Xóa", "ask-chan": "Chặn", "ask-bao-cao": "Báo cáo",
    "ask-tao-rieng": "Tạo link của bạn", "ask-xoa-hop": "Xóa link", "ask-tin": "Mở một tin",
  },
  api: ["/ask/answers", "/ask/boxes/:id/push/sender", "/ask/boxes", "/ask/boxes/:id", "/ask/boxes/:id/push", "/ask/questions", "/ask/questions/:id", "/ask/questions/:id/media", "/ask/questions/:id/answer", "/ask/questions/:id/block", "/ask/questions/:id/report", "/ask/inbox"],
  funnels: [
    { id: "ask-tao", name: "Tạo link", steps: [["/ask", "Mở màn tạo"], ["ask-co-link", "Có link"], [["ask-gui-link", "ask-copy"], "Gửi hoặc copy link"]] },
    { id: "ask-hoi", name: "Hỏi", steps: [["/ask/:id", "Mở link"], ["ask-nut-gui", "Bấm Gửi"], ["ask-da-gui", "Gửi xong"]] },
  ],
  goals: [{ id: "ask-ket", name: "Bấm Gửi mà câu hỏi không đi", from: "ask-nut-gui", to: "ask-da-gui" }],
  viral: { made: "ask-co-link", spread: "ask-lan", name: "Người tạo link" },
};
