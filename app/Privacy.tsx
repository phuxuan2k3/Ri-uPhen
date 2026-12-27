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
      <p>DM: tin, ảnh và ghi âm bạn gửi nằm trên máy chủ của app, chỉ hai người trong cuộc xem được và tự xóa sau 7 ngày. Khi nhờ AI soạn câu hỏi, chủ đề bạn gõ được gửi tới AI chạy trên Cloudflare. Để giới hạn số lần, app giữ mã băm của địa chỉ mạng, xóa sau khoảng một ngày. Đừng gõ thông tin riêng tư vào đó.</p>
      <p>Nhóm chia tiền: tên cuộc vui, biệt danh, các khoản chi và ai đã báo chuyển. Số tài khoản không gửi lên máy chủ: nó nằm trong link và trên máy bạn, ai có link đều thấy. App không giữ hay chuyển tiền.</p>
      <p>Hỏi Lén: biệt danh chủ link, câu hỏi, ảnh hoặc ghi âm kèm theo và câu trả lời. Người hỏi không có tên; app giữ mã băm của một mã ngẫu nhiên trên máy họ để đếm lượt và để chủ link chặn được. Ảnh và giọng nói có thể làm người ta nhận ra bạn. Câu đã trả lời thì ai có link đều thấy. Người hỏi bật báo về máy thì app giữ thêm địa chỉ gửi báo, gắn với mã băm đó. Câu hỏi tự xóa sau 14 ngày, link không có câu mới trong 30 ngày thì xóa.</p>
      <p>Khi có người nhắc tên bạn trong Chợ Phèn, app lưu biệt danh người nhắc và phòng nào, không lưu nội dung tin, rồi xóa sau một ngày.</p>
      <p>Ảnh đại diện và biệt danh: ai thấy bạn trong app đều thấy. Tin DM chỉ hai người trong cuộc đọc được qua app, tự xóa sau 7 ngày. Hồ sơ 90 ngày không mở thì xóa.</p>
      <p>Địa chỉ mạng (IP) được dùng tạm để chặn spam. App không lưu IP vào cơ sở dữ liệu.</p>
      <p>Nếu bạn bật thông báo, app lưu địa chỉ nhận thông báo do trình duyệt cấp. Thông báo đi qua Google, Apple hoặc Mozilla, không kèm tên hay điểm.</p>
      <p>Chợ Phèn: tên, tin nhắn và cảm xúc bạn thả nằm trên máy chủ của app để người trong phòng đọc; ảnh và ghi âm cũng vậy, ai trong phòng cũng chạm xem được, giữ tối đa một ngày. Máy bạn giữ một mã ngẫu nhiên để vô lại vẫn đúng tên. Để chặn phá, app giữ mã băm của địa chỉ mạng, không cho ai xem và xóa sau khoảng một ngày. Phòng chung có hai nhân vật máy tên ghi "(bot)": vài tin gần nhất trong phòng được gửi tới AI chạy trên Cloudflare để bot đáp lại.</p>
      <p>Báo lỗi: câu bạn viết, ảnh nếu có, loại máy, màn đang mở và mã các nút vừa bấm. Không kèm tên, tin nhắn, số tài khoản hay link. Máy bạn giữ mã yêu cầu để xem tiến độ; ảnh và thông tin máy chỉ chúng tôi xem được. Bật báo về máy thì yêu cầu giữ thêm địa chỉ gửi báo. Tự xóa sau 30 ngày. Để chặn phá, app giữ mã băm của địa chỉ mạng khoảng một ngày.</p>
      <h2>Ghi hành vi để sửa app</h2>
      <p>Để biết chỗ nào khó dùng, app ghi lại một phiên: bạn qua màn nào, bao lâu, bấm nút nào, kéo thẻ, gặp lỗi gì. Kèm theo là Android hay iPhone, cỡ màn hình, mạng nhanh hay chậm, đang mở trong Zalo, Facebook, TikTok hay không, đây là lần mở thứ mấy, mấy ngày từ lần đầu và app nào bạn dùng đầu tiên.</p>
      <p>Không ghi tên, câu hỏi, đáp án, bình luận, chữ bạn gõ, ảnh, mã quiz hay địa chỉ mạng. Mỗi phiên có một mã ngẫu nhiên; đóng tab hoặc nghỉ 30 phút là mã mới, và app không nối các phiên với nhau. Không có bên thứ ba, không quảng cáo.</p>
      <p>Chi tiết từng phiên giữ 30 ngày, sau đó chỉ còn số tổng theo ngày. Vì không biết phiên nào của ai nên app không tìm lại để xóa riêng cho bạn được.</p>
      <TrackSwitch />
      <h2>Ai xem được</h2>
      <p>Phòng chung thì ai cũng đọc được. Phòng riêng thì ai có link đều vô đọc được, trừ khi chủ phòng khóa cửa.</p>
      <p>Ai có link quiz đều xem được câu hỏi và ảnh trong đó. Chỉ máy đã tạo quiz xem được bảng điểm và bình luận. Câu trả lời của chủ quiz chỉ người bình luận đó đọc được. Người chơi thấy đáp án sau khi nộp bài.</p>
      <h2>Lưu bao lâu</h2>
      <p>Quiz tự xóa sau 1 ngày không có ai làm, kèm bảng điểm, bình luận và ảnh. Có người mở làm thì tính lại từ đầu, nhưng tối đa 30 ngày. Người tạo có thể xóa sớm hơn ở trang quản lý.</p>
      <p>Tin nhắn tự xóa sau 24 giờ, mỗi phòng chỉ giữ 100 tin gần nhất. Tên và đuôi số trong phòng xóa sau khoảng 2 ngày không vô lại. Phòng riêng vắng 24 giờ thì xóa hết. Riêng tin bị báo cáo được chép lại kèm tên người gửi, giữ 7 ngày để chúng tôi xem xét, rồi xóa.</p>
      <p>Nhóm chia tiền tự xóa sau 30 ngày không ai mở. Người tạo xóa sớm hơn được.</p>
      <h2>Chốt kèo</h2>
      <p>App lưu tên kèo, các mốc giờ, chỗ hẹn, biệt danh và phiếu của người trả lời, cùng kết quả điểm danh. Ai có link kèo đều thấy hết những thứ này. Chỉ máy đã tạo kèo chốt và điểm danh được. Thẻ xem trước link chỉ hiện tên kèo. Kèo tự xóa 3 ngày sau giờ hẹn, tối đa 60 ngày từ lúc tạo.</p>
      <p>Bấm Mở bản đồ thì chỗ hẹn được gửi tới Google Maps. File lịch được tạo ngay trên máy bạn.</p>
      <h2>Trên máy của bạn</h2>
      <p>Trình duyệt nhớ quiz bạn đã tạo, bản nháp, kết quả đã chơi, số lần mở và ngày mở đầu tiên, nhóm chia tiền đã mở và số tài khoản bạn đã nhập. Xóa dữ liệu trang web là mất các thông tin này.</p>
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
