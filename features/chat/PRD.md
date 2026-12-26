# PRD: Chat

Trạng thái: đã duyệt 27/12/2026. Chỉ làm giai đoạn 1. Folder: `features/chat/`. Đường dẫn: `/chat`, phòng `/chat/:id`. Tên hiển thị đề xuất: **Chợ Phèn**.

## Vì sao làm
Có chỗ tám thì người ta ở lại lâu và quay lại. Chat theo tên bựa, thấy người khác đang nhập.

## Hai giai đoạn
- **Giai đoạn 1: phòng theo link.** Tạo phòng, gửi link cho nhóm. Không có danh sách phòng.
- **Giai đoạn 2: phòng chung cho tất cả.** Chỉ mở khi đã hỏi luật sư và có người trực gỡ tin. Xem mục Pháp lý.

## Người dùng làm gì
1. Bấm "Mở phòng", đặt tên phòng (có tên bựa sẵn), gửi link.
2. Người có link vào thẳng bằng tên đang dùng.
3. Nhắn, thấy "thần cồn đang nhập...", thấy số người đang trong phòng.

## Bản đầu (giai đoạn 1)
- Tối đa 50 người cùng lúc một phòng, tin tối đa 300 ký tự.
- Đang nhập: gửi tín hiệu tối đa 3 giây một lần, tự tắt sau 5 giây. Từ 3 người thì gộp "3 người đang nhập...".
- Người trùng tên được phân biệt bằng đuôi số và màu, máy chủ cấp, ví dụ "thần cồn #27".
- Thả một trong 5 cảm xúc vào tin. Tin gửi lỗi thì giữ lại để gửi lại. Mất mạng tự nối lại và lấy tin thiếu.
- Người mở phòng xóa được tin, mời người ra, khóa phòng.
- Giữ 100 tin gần nhất, mỗi tin xóa sau 24 giờ. Phòng không ai vào 24 giờ thì xóa.

## An toàn
- Chặn link, số điện thoại, số tài khoản (dùng `core/text.ts`). Cho tục vui; chặn từ thù ghét và gạ gẫm theo danh sách, danh sách sửa được không cần sửa code.
- Tối đa 1 tin mỗi giây, 20 tin mỗi phút một người. Quá thì chờ.
- Nút báo cáo từng tin. 3 người khác nhau báo cáo thì tin tự ẩn. Chặn một người trên máy mình.
- Tin bị báo cáo được giữ thêm 7 ngày để chủ dự án xem, phải ghi trong trang quyền riêng tư.

## Pháp lý, cần luật sư trả lời trước giai đoạn 2
Nghị định 147/2024 (hiệu lực 25/12/2024) yêu cầu mạng xã hội xác thực tài khoản bằng số điện thoại thì người dùng mới được đăng bài, bình luận. Cần hỏi: phòng theo link có bị coi là mạng xã hội không; phòng chung có cần giấy phép hay thông báo không; phải lưu gì và bao lâu. PRD này không phải tư vấn pháp lý.

## Kỹ thuật
- Mỗi phòng một Durable Object (loại SQLite, gói miễn phí dùng được), WebSocket ngủ được khi vắng.
- Hạn mức miễn phí 100.000 lượt/ngày; 20 tin gửi lên tính 1 lượt, mỗi lần nối tính 1, tin phát xuống không tính. Tín hiệu đang nhập cũng là tin gửi lên.
- Cần khai Durable Object trong `wrangler.jsonc` và cho `ApiFeature` nhận kết nối WebSocket.

## Không làm ở bản đầu
Ảnh, ghi âm, nhắn riêng, tài khoản, danh sách phòng công khai, thông báo đẩy cho từng tin.

## Xong khi
- Hai máy trong một phòng: tin tới dưới 1 giây ở mạng thường, thấy và tắt "đang nhập" đúng.
- Mất mạng 30 giây rồi có lại: không mất tin, không lặp tin.
- Không phải người mở phòng thì không xóa được tin người khác.
- Bàn phím iPhone và Android bật lên không che ô nhập.
- Phòng vắng thì Durable Object ngủ (kiểm tra số liệu thời gian chạy trên Cloudflare).

## Đo
Số phòng có từ 3 người nhắn; số người quay lại phòng ngày hôm sau.
