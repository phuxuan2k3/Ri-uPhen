import { useState } from "react";
import { Link } from "wouter";
import { setTracking, trackingOn } from "../core/web/track.ts";

export function Privacy() {
  return (
    <article className="space-y-4">
      <h1>Dữ liệu và quyền riêng tư</h1>
      <h2>Chúng tôi lưu gì</h2>
      <p>Người tạo quiz: biệt danh, câu hỏi và đáp án. Người chơi: biệt danh, điểm và bình luận nếu có. Báo cáo: lý do bạn chọn. Không cần đăng ký, email hay số điện thoại.</p>
      <p>Ảnh bạn thêm vào câu hỏi được thu nhỏ trên máy bạn rồi mới tải lên, nên vị trí chụp trong ảnh gốc không đi theo. Ảnh mặt trên phiếu điểm chỉ nằm trên máy bạn, app không nhận.</p>
      <p>Khi nhờ AI soạn câu hỏi, chủ đề bạn gõ được gửi tới AI chạy trên Cloudflare. Để giới hạn số lần, app giữ mã băm của địa chỉ mạng, xóa sau khoảng một ngày. Đừng gõ thông tin riêng tư vào đó.</p>
      <p>Địa chỉ mạng (IP) được dùng tạm để chặn spam. App không lưu IP vào cơ sở dữ liệu.</p>
      <p>Nếu bạn bật thông báo, app lưu địa chỉ nhận thông báo do trình duyệt cấp. Thông báo đi qua Google, Apple hoặc Mozilla, không kèm tên hay điểm.</p>
      <h2>Ghi hành vi để sửa app</h2>
      <p>Để biết chỗ nào khó dùng, app ghi lại một phiên: bạn qua màn nào, bao lâu, bấm nút nào, kéo thẻ, gặp lỗi gì. Kèm theo là Android hay iPhone, cỡ màn hình, mạng nhanh hay chậm, đang mở trong Zalo, Facebook, TikTok hay không, đây là lần mở thứ mấy, mấy ngày từ lần đầu và app nào bạn dùng đầu tiên.</p>
      <p>Không ghi tên, câu hỏi, đáp án, bình luận, chữ bạn gõ, ảnh, mã quiz hay địa chỉ mạng. Mỗi phiên có một mã ngẫu nhiên; đóng tab hoặc nghỉ 30 phút là mã mới, và app không nối các phiên với nhau. Không có bên thứ ba, không quảng cáo.</p>
      <p>Chi tiết từng phiên giữ 30 ngày, sau đó chỉ còn số tổng theo ngày. Vì không biết phiên nào của ai nên app không tìm lại để xóa riêng cho bạn được.</p>
      <TrackSwitch />
      <h2>Ai xem được</h2>
      <p>Ai có link quiz đều xem được câu hỏi và ảnh trong đó. Chỉ người giữ link quản lý xem được bảng điểm và bình luận. Câu trả lời của chủ quiz chỉ người bình luận đó đọc được. Người chơi thấy đáp án sau khi nộp bài.</p>
      <h2>Lưu bao lâu</h2>
      <p>Quiz tự xóa sau 1 ngày không có ai làm, kèm bảng điểm, bình luận và ảnh. Có người mở làm thì tính lại từ đầu, nhưng tối đa 30 ngày. Người tạo có thể xóa sớm hơn ở trang quản lý.</p>
      <h2>Trên máy của bạn</h2>
      <p>Trình duyệt nhớ quiz bạn đã tạo, bản nháp, kết quả đã chơi, số lần mở và ngày mở đầu tiên. Xóa dữ liệu trang web là mất các thông tin này.</p>
      <h2>Khi viết câu hỏi và bình luận</h2>
      <p>Đừng đưa thông tin riêng tư hay ảnh của người khác khi họ chưa đồng ý, lời xúc phạm hay nội dung người lớn. Quiz vi phạm sẽ bị gỡ.</p>
      <Link href="/" className="btn-main">Về trang chủ</Link>
    </article>
  );
}

/** Bật là ngừng ghi ngay. Trình duyệt bật "không theo dõi" thì công tắc bật sẵn. */
function TrackSwitch() {
  const [off, setOff] = useState(() => !trackingOn());
  return (
    <button role="switch" aria-checked={off} className="press flex min-h-14 w-full items-center justify-between gap-3 rounded-xl bg-tint px-4 text-left font-semibold text-ink"
      onClick={() => { setTracking(off); setOff(!off); }}>
      Đừng ghi hành vi của tôi
      <span aria-hidden className={`flex h-7 w-12 shrink-0 items-center rounded-full border-2 border-ink px-0.5 ${off ? "justify-end bg-ink" : ""}`}>
        <span className={`size-5 rounded-full ${off ? "bg-paper" : "bg-ink"}`} />
      </span>
    </button>
  );
}
