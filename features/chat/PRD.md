# PRD: Chat

Trạng thái: đã duyệt 27/12/2026. Chủ dự án chốt: bản đầu có cả phòng chung lẫn phòng theo link. Folder: `features/chat/`. Đường dẫn: `/chat`, phòng `/chat/:id`. Tên hiển thị đề xuất: **Chợ Phèn**.

## Vì sao làm
Có chỗ tám thì người ta ở lại lâu và quay lại. Chat theo tên bựa, thấy người khác đang nhập.

## Hai loại phòng, có ngay bản đầu
- **Phòng chung ("Chat all")**: `/chat` mở ra là phòng này, ai cũng vào được. Tối đa 200 người cùng lúc; đầy thì mời mở phòng riêng. Không ai là chủ phòng, chỉ chủ dự án gỡ được tin.
- **Phòng riêng**: tạo rồi gửi link `/chat/:id`. Không có danh sách phòng công khai. Người tạo là chủ phòng.

## Người dùng làm gì
1. Mở app là vào thẳng phòng chung bằng tên đang dùng.
2. Muốn riêng tư thì bấm "Mở phòng riêng", đặt tên phòng (có tên bựa sẵn), gửi link.
3. Nhắn, thấy "thần cồn đang nhập...", thấy số người đang trong phòng.

## Bản đầu
- Phòng riêng tối đa 50 người cùng lúc. Tin tối đa 300 ký tự.
- Đang nhập: gửi tín hiệu tối đa 3 giây một lần, tự tắt sau 5 giây. Từ 3 người thì gộp "3 người đang nhập...".
- Người trùng tên được phân biệt bằng đuôi số và màu, máy chủ cấp, ví dụ "thần cồn #27".
- Thả một trong 5 cảm xúc vào tin. Tin gửi lỗi thì giữ lại để gửi lại. Mất mạng tự nối lại và lấy tin thiếu.
- Chủ phòng riêng xóa được tin, mời người ra, khóa phòng.
- Giữ 100 tin gần nhất, mỗi tin xóa sau 24 giờ. Phòng riêng không ai vào 24 giờ thì xóa. Phòng chung không bao giờ xóa.

## Ảnh và ghi âm (chủ dự án yêu cầu 27/12/2026)
- Cả phòng chung và phòng riêng: ảnh (nén ≤150 KB), ghi âm 30 giây. Người khác chạm mới xem.
- 10 file một ngày mỗi mạng mỗi phòng, phòng giữ 30 file mới nhất, xóa cùng tin. 3 người báo là ẩn. Ảnh không được kiểm duyệt tự động.

## Bot phòng chung (chủ dự án yêu cầu 27/12/2026)
- Hai nhân vật "Tí Cà Khịa (bot)" và "Mận Triết Lý (bot)", chạy bằng Workers AI. Tên luôn ghi "(bot)", không giả làm người.
- (Đổi 27/12/2026) Chỉ nói khi được tag (@Tí, @Mận, luôn đáp), hoặc khi 15 phút không có người thật nhắn thì đấu nhau một hiệp 6 câu, mỗi phút một câu, rồi nghỉ 15 phút. Hai con không bao giờ về cùng phe.
- Phòng chỉ có một người thật thì người đó nhắn là một bot đáp, không cần tag.
- Trả lời người thật phải đúng trọng tâm; không xem được ảnh và ghi âm thì nói thật.
- Không tính vào số tin mới. Tắt bằng `chat_config` key `bots` = `off`.

## An toàn
- Chặn link, số điện thoại, số tài khoản (dùng `core/text.ts`). Cho tục vui; chặn từ thù ghét và gạ gẫm theo danh sách, danh sách sửa được không cần sửa code.
- Tối đa 1 tin mỗi giây, 20 tin mỗi phút một người. Quá thì chờ.
- **Riêng phòng chung chặt hơn:** 1 tin mỗi 3 giây; chặn gửi lặp cùng nội dung; người bị ẩn 3 tin trong ngày thì bị khóa gửi tới hết ngày (theo mã băm địa chỉ mạng, xóa sau 1 ngày).
- **Công tắc tắt phòng chung:** một dòng cấu hình trong cơ sở dữ liệu, chủ dự án đổi bằng một lệnh, có tác dụng trong 1 phút, không cần deploy. Khi tắt, trang nói "Phòng chung đang nghỉ" và vẫn mở được phòng riêng. Lệnh tắt, bật, xem báo cáo, gỡ tin phải có trong README.
- Lần đầu vào phòng chung hiện một dòng: ai cũng đọc được, đừng để lộ thông tin riêng.
- Nút báo cáo từng tin. 3 người khác nhau báo cáo thì tin tự ẩn. Chặn một người trên máy mình.
- Tin bị báo cáo được giữ thêm 7 ngày để chủ dự án xem, phải ghi trong trang quyền riêng tư.

## Pháp lý, cần luật sư trả lời trước khi quảng bá rộng
Nghị định 147/2024 (hiệu lực 25/12/2024) yêu cầu mạng xã hội xác thực tài khoản bằng số điện thoại thì người dùng mới được đăng bài, bình luận. Cần hỏi: phòng chung và phòng theo link có bị coi là mạng xã hội không; có cần giấy phép hay thông báo không; phải lưu gì và bao lâu. PRD này không phải tư vấn pháp lý.

## Kỹ thuật
- Mỗi phòng một Durable Object, phòng chung có mã cố định (loại SQLite, gói miễn phí dùng được), WebSocket ngủ được khi vắng.
- Hạn mức miễn phí 100.000 lượt/ngày; 20 tin gửi lên tính 1 lượt, mỗi lần nối tính 1, tin phát xuống không tính. Tín hiệu đang nhập cũng là tin gửi lên.
- Cần khai Durable Object trong `wrangler.jsonc` và cho `ApiFeature` nhận kết nối WebSocket.

## Không làm ở bản đầu
Ảnh, ghi âm, nhắn riêng, tài khoản, danh sách phòng công khai, thông báo đẩy cho từng tin.

## Xong khi
- Hai máy trong một phòng: tin tới dưới 1 giây ở mạng thường, thấy và tắt "đang nhập" đúng.
- Mất mạng 30 giây rồi có lại: không mất tin, không lặp tin.
- Không phải người mở phòng thì không xóa được tin người khác.
- Tắt phòng chung thì mọi người đang ở trong bị đưa ra trong 1 phút, không gửi thêm được.
- Bàn phím iPhone và Android bật lên không che ô nhập.
- Phòng vắng thì Durable Object ngủ (kiểm tra số liệu thời gian chạy trên Cloudflare).

## Đo
Số phòng có từ 3 người nhắn; số người quay lại phòng ngày hôm sau.
