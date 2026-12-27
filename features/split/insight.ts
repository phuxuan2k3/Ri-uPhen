import type { Insight } from "../../core/insight.ts";

/** Mã sự kiện và phễu của Chia tiền. Không có số tiền, tên hay số tài khoản. */
export const insight: Insight = {
  id: "split",
  name: "Chia tiền",
  screens: {
    "/split": "Tạo nhóm", "/split/:id": "Trang nhóm", "/split/:id#expense": "Ghi khoản chi", "/split/:id#group": "Sửa nhóm",
    "/split/:id#account": "Nhập số tài khoản", "/split/:id#qr": "Đưa QR cho quét", "/split/:id#ticket": "Phiếu tổng kết",
  },
  entries: { "/split/:id": "Link nhóm được gửi" },
  ends: ["/split/:id", "/split/:id#qr", "/split/:id#ticket"],
  events: {
    "split-mo-cu": "Mở nhóm đã tạo", "split-tin": "Mở một tin", "split-them-nguoi": "Thêm người", "split-bo-nguoi": "Bỏ người", "split-luu-nhom": "Tạo hoặc lưu nhóm", "split-co-nhom": "Nhóm tạo xong",
    "split-them-khoan": "Thêm khoản", "split-sua-khoan": "Sửa khoản", "split-cong-tien": "Nút cộng tiền nhanh", "split-nguoi-tra": "Chọn người trả", "split-ca-nhom": "Cả nhóm", "split-chia-ai": "Chọn chia cho ai",
    "split-luu-khoan": "Nút Lưu khoản", "split-xoa-khoan": "Xóa khoản", "split-ghi-xong": "Ghi khoản xong", "split-gui": "Gửi link vào nhóm",
    "split-la-ai": "Chọn mình là ai", "split-doi-nguoi": "Đổi người", "split-de-tai-khoan": "Để lại số tài khoản", "split-sua-tai-khoan": "Sửa số tài khoản", "split-luu-tai-khoan": "Lưu số tài khoản",
    "split-dua-qr": "Đưa QR cho quét tại chỗ", "split-qr-nguoi": "Chọn QR của ai", "split-luu-qr": "Lưu ảnh QR", "split-chuyen-roi": "Chuyển rồi", "split-doi-trang-thai": "Đánh dấu đã nhận hay chưa",
    "split-tong-ket": "Xem phiếu tổng kết", "split-khoe": "Khoe phiếu", "split-tuy-chon": "Tùy chọn khác", "split-sua-nhom": "Sửa tên, thêm người", "split-link-sua": "Chép link sửa", "split-xoa": "Xóa nhóm", "split-tao-tu-loi": "Tạo nhóm (từ trang báo lỗi)",
  },
  api: ["/split/inbox", "/split/groups/:id/push", "/split/groups", "/split/groups/:id", "/split/groups/:id/paid/:transfer"],
  funnels: [
    { id: "split-tao", name: "Tạo nhóm chia tiền", steps: [["/split", "Mở màn tạo nhóm"], ["split-co-nhom", "Tạo nhóm xong"], ["split-ghi-xong", "Ghi khoản đầu"], ["split-gui", "Gửi link"]] },
    { id: "split-tra", name: "Trả tiền", steps: [["/split/:id", "Mở nhóm"], ["split-la-ai", "Chọn mình là ai"], ["split-chuyen-roi", "Bấm Chuyển rồi"]] },
  ],
  goals: [
    { id: "split-gui-link", name: "Ghi khoản rồi mà không gửi link", from: "split-ghi-xong", to: "split-gui" },
    { id: "split-khoan-do", name: "Mở ô ghi khoản rồi bỏ", from: "split-them-khoan", to: "split-ghi-xong" },
  ],
};
