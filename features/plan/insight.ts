import type { Insight } from "../../core/insight.ts";

/** Mã sự kiện và phễu của Chốt kèo. */
export const insight: Insight = {
  id: "plan",
  name: "Chốt kèo",
  screens: {
    "/plan": "Chọn loại kèo", "/plan#when": "Chọn giờ", "/plan#where": "Chọn chỗ",
    "/plan/:id": "Trang kèo", "/plan/:id#edit": "Sửa phiếu", "/plan/:id#reason": "Chọn lý do không đi", "/plan/:id#pick": "Tự chốt", "/plan/:id#roll": "Điểm danh",
  },
  entries: { "/plan/:id": "Link kèo được gửi" },
  ends: ["/plan/:id"],
  events: {
    "plan-doi-ten": "Đổi tên", "plan-lam-tiep": "Làm tiếp kèo đang dở", "plan-mo-cu": "Mở kèo đã tạo", "plan-tin": "Mở một tin",
    "plan-ngay": "Chọn ngày", "plan-gio": "Chọn giờ", "plan-gio-khac": "Ngày giờ khác", "plan-them-gio": "Thêm giờ", "plan-bo-gio": "Bỏ giờ", "plan-gio-chot": "Chọn lúc tự chốt",
    "plan-nut-tao": "Nút Tạo link", "plan-co-link": "Kèo có link", "plan-lan": "Kèo có link, do người vừa xem kèo của bạn tạo",
    "plan-copy": "Copy link", "plan-gui": "Gửi link", "plan-link-quan-ly": "Chép link quản lý",
    "plan-chon": "Chọn giờ hoặc chỗ trong phiếu", "plan-tra-loi": "Bấm Đi, Để coi hoặc Không", "plan-ten-khac": "Đổi tên ngẫu nhiên", "plan-ly-do": "Chọn lý do", "plan-da-tra-loi": "Gửi phiếu xong", "plan-sua-phieu": "Sửa phiếu",
    "plan-nut-chot": "Chốt luôn", "plan-chot": "Nút Chốt kèo", "plan-doi": "Đổi giờ, chỗ", "plan-lich": "Thêm vào lịch", "plan-ban-do": "Mở bản đồ",
    "plan-nut-diem-danh": "Mở điểm danh", "plan-vang": "Đánh dấu vắng", "plan-diem-danh": "Gửi điểm danh", "plan-chia-phieu": "Chia sẻ phiếu Trùm xù kèo", "plan-ru-tiep": "Rủ kèo của bạn",
  },
  api: ["/plans", "/plans/inbox", "/plans/:id", "/plans/:id/vote", "/plans/:id/decision", "/plans/:id/attendance", "/plans/:id/push"],
  funnels: [
    { id: "plan-tao", name: "Tạo kèo", steps: [
      ["/plan", "Mở màn chọn loại"], ["/plan#when", "Chọn giờ"], ["/plan#where", "Chọn chỗ"], ["plan-co-link", "Có link"], [["plan-copy", "plan-gui"], "Copy hoặc gửi link"],
    ] },
    { id: "plan-phieu", name: "Trả lời kèo", steps: [["/plan/:id", "Mở kèo"], ["plan-tra-loi", "Bấm trả lời"], ["plan-da-tra-loi", "Gửi phiếu xong"]] },
  ],
  goals: [
    { id: "plan-gui-link", name: "Có link mà không copy hay gửi", from: "plan-co-link", to: ["plan-copy", "plan-gui"] },
    { id: "plan-ket", name: "Bấm trả lời mà phiếu không gửi được", from: "plan-tra-loi", to: "plan-da-tra-loi" },
  ],
  viral: { made: "plan-co-link", spread: "plan-lan", name: "Người tạo kèo" },
};
