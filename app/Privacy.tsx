import { Link } from "wouter";

export function Privacy() {
  return (
    <article className="space-y-4">
      <h1>Dữ liệu và quyền riêng tư</h1>
      <h2>Chúng tôi lưu gì</h2>
      <p>Người tạo quiz: biệt danh, câu hỏi và đáp án. Người chơi: biệt danh, điểm và bình luận nếu có. Báo cáo: lý do bạn chọn. Không cần đăng ký, email hay số điện thoại.</p>
      <p>Ảnh bạn thêm vào câu hỏi được thu nhỏ trên máy bạn rồi mới tải lên, nên vị trí chụp trong ảnh gốc không đi theo. Ảnh mặt trên phiếu điểm chỉ nằm trên máy bạn, app không nhận.</p>
      <p>Khi nhờ AI soạn câu hỏi, chủ đề bạn gõ được gửi tới AI chạy trên Cloudflare. Để giới hạn số lần, app giữ mã băm của địa chỉ mạng, xóa sau khoảng một ngày. Đừng gõ thông tin riêng tư vào đó.</p>
      <p>Nhóm chia tiền: tên cuộc vui, biệt danh, các khoản chi và ai đã báo chuyển. Số tài khoản không gửi lên máy chủ: nó nằm trong link và trên máy bạn, ai có link đều thấy. App không giữ hay chuyển tiền.</p>
      <p>Địa chỉ mạng (IP) được dùng tạm để chặn spam. App không lưu IP vào cơ sở dữ liệu.</p>
      <p>Nếu bạn bật thông báo, app lưu địa chỉ nhận thông báo do trình duyệt cấp. Thông báo đi qua Google, Apple hoặc Mozilla, không kèm tên hay điểm.</p>
      <p>Chợ Phèn: tên, tin nhắn và cảm xúc bạn thả nằm trên máy chủ của app để người trong phòng đọc. Máy bạn giữ một mã ngẫu nhiên để vô lại vẫn đúng tên. Để chặn phá, app giữ mã băm của địa chỉ mạng, không cho ai xem và xóa sau khoảng một ngày.</p>
      <p>Báo lỗi: câu bạn viết, ảnh nếu có, loại máy, màn đang mở và mã các nút vừa bấm. Không kèm tên, tin nhắn, số tài khoản hay link. Chỉ chúng tôi xem được, tự xóa sau 30 ngày. Để chặn phá, app giữ mã băm của địa chỉ mạng khoảng một ngày.</p>
      <h2>Ai xem được</h2>
      <p>Phòng chung thì ai cũng đọc được. Phòng riêng thì ai có link đều vô đọc được, trừ khi chủ phòng khóa cửa.</p>
      <p>Ai có link quiz đều xem được câu hỏi và ảnh trong đó. Chỉ người giữ link quản lý xem được bảng điểm và bình luận. Câu trả lời của chủ quiz chỉ người bình luận đó đọc được. Người chơi thấy đáp án sau khi nộp bài.</p>
      <h2>Lưu bao lâu</h2>
      <p>Quiz tự xóa sau 1 ngày không có ai làm, kèm bảng điểm, bình luận và ảnh. Có người mở làm thì tính lại từ đầu, nhưng tối đa 30 ngày. Người tạo có thể xóa sớm hơn ở trang quản lý.</p>
      <p>Tin nhắn tự xóa sau 24 giờ, mỗi phòng chỉ giữ 100 tin gần nhất. Tên và đuôi số trong phòng xóa sau khoảng 2 ngày không vô lại. Phòng riêng vắng 24 giờ thì xóa hết. Riêng tin bị báo cáo được chép lại kèm tên người gửi, giữ 7 ngày để chúng tôi xem xét, rồi xóa.</p>
      <p>Nhóm chia tiền tự xóa sau 30 ngày không ai mở. Người tạo xóa sớm hơn được.</p>
      <h2>Chốt kèo</h2>
      <p>App lưu tên kèo, các mốc giờ, chỗ hẹn, biệt danh và phiếu của người trả lời, cùng kết quả điểm danh. Ai có link kèo đều thấy hết những thứ này. Chỉ người tạo và người giữ link quản lý chốt và điểm danh được. Thẻ xem trước link chỉ hiện tên kèo. Kèo tự xóa 3 ngày sau giờ hẹn, tối đa 60 ngày từ lúc tạo.</p>
      <p>Bấm Mở bản đồ thì chỗ hẹn được gửi tới Google Maps. File lịch được tạo ngay trên máy bạn.</p>
      <h2>Trên máy của bạn</h2>
      <p>Trình duyệt nhớ quiz bạn đã tạo, bản nháp, kết quả đã chơi, nhóm chia tiền đã mở và số tài khoản bạn đã nhập. Xóa dữ liệu trang web là mất các thông tin này.</p>
      <h2>Khi viết câu hỏi và bình luận</h2>
      <p>Đừng đưa thông tin riêng tư hay ảnh của người khác khi họ chưa đồng ý, lời xúc phạm hay nội dung người lớn. Quiz vi phạm sẽ bị gỡ.</p>
      <Link href="/" className="btn-main">Về trang chủ</Link>
    </article>
  );
}
