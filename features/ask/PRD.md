# PRD: Hỏi Lén

Trạng thái: đã duyệt 27/12/2026 (chủ dự án giao agent viết, tự rà rồi code). Folder: `features/ask/`. Đường dẫn: `/ask`, link hỏi `/ask/:id`. Bảng: `ask_*`.

## Vì sao làm
Có những câu muốn hỏi mà ngại ký tên. Chủ dự án yêu cầu qua nút báo lỗi: "hỏi bất cứ điều gì bạn muốn". Mỗi link hỏi là một cái link để đăng lên story, nên tự kéo người mới vào.

## Người dùng làm gì
**Người được hỏi (chủ link)**
1. Mở app, sửa biệt danh nếu muốn, chạm "Lấy link hỏi lén". Mỗi máy một hộp.
2. Gửi link cho bạn bè hoặc đăng lên story.
3. Có câu mới thì chuông báo. Mở hộp: đọc câu hỏi, chạm để xem ảnh, nghe ghi âm.
4. Trả lời bằng chữ. Trả lời xong thì câu hỏi, ảnh, ghi âm và câu trả lời hiện cho mọi người có link. Sửa hoặc xóa được.
5. Câu không muốn trả lời thì xóa. Gặp người phá thì chặn, không cần biết họ là ai.

**Người hỏi (ai có link)**
1. Gõ câu hỏi, kèm một ảnh và một đoạn ghi âm tối đa 30 giây nếu muốn. Không nhập tên.
2. Gửi. Máy này nhớ câu mình đã hỏi để xem chủ link trả lời chưa.
3. Đọc các câu đã được trả lời. Chạm "Báo cáo" nếu thấy bậy.
4. Chạm "Tạo link của bạn".

## Luật
- Câu hỏi tối đa 300 ký tự, trả lời tối đa 500. Không nhận đường link, số điện thoại, số tài khoản.
- Mỗi câu nhiều nhất một ảnh và một ghi âm, kèm cả hai cũng được (chủ dự án yêu cầu 27/12/2026). Chủ link bật báo về máy bằng nút ngay dưới link. Ảnh nén trên máy còn tối đa 200 KB. Ghi âm tối đa 30 giây và 300 KB.
- Câu chưa trả lời chỉ chủ link thấy. Ảnh và ghi âm của câu chưa trả lời chỉ tải được bằng mã chủ link.
- Một máy gửi tối đa 20 câu một ngày vào một hộp. Hộp giữ tối đa 100 câu chưa trả lời.
- 3 máy khác nhau báo cáo thì câu đó ẩn khỏi trang công khai, chủ link vẫn thấy.
- Câu hỏi tự xóa sau 14 ngày. Hộp không có câu mới trong 30 ngày thì tự xóa.
- Cả app giữ tối đa 150 MB ảnh và ghi âm; đầy thì chỉ nhận chữ.

## Dữ liệu và riêng tư
- **Ẩn danh với chủ link và người xem**: không có tên, không có gì cho chủ link biết ai hỏi. App giữ mã băm của mã máy người hỏi để đếm lượt, chặn và báo cáo; không lưu địa chỉ mạng.
- Không hứa ẩn danh tuyệt đối. Màn gửi ghi rõ: ảnh chụp và giọng nói có thể làm người ta nhận ra bạn.
- Ảnh được vẽ lại trên máy nên không mang theo vị trí chụp.
- Trang không cho máy tìm kiếm lưu. Thẻ xem trước link chỉ hiện tên chủ link, không hiện câu hỏi.

## Không làm ở bản đầu
Trả lời bằng ảnh hay ghi âm. Gợi ý ai đã hỏi (kể cả trả tiền). Danh sách hộp công khai. Người lạ bình luận vào câu trả lời. Ảnh câu trả lời để đăng story.

## Xong khi
- Từ màn đầu tới lúc có link không quá 2 lần chạm.
- Người không có mã chủ link không đọc được câu chưa trả lời, kể cả ảnh và ghi âm, khi gọi thẳng API.
- Bị chặn thì gửi tiếp không tới được hộp.
- Máy không ghi âm được (trình duyệt trong app khác) thì vẫn gửi được chữ và ảnh.

## Đo
Số hộp được tạo, số câu mỗi hộp, tỉ lệ được trả lời, hộp mới sinh ra từ hộp khác.

## Tự rà (27/12/2026)
Những chỗ bản nháp đầu làm sai hoặc thiếu, đã sửa ở trên:
1. Bản nháp cho ảnh và ghi âm hiện ngay cho ai có link. Người lạ sẽ đăng được ảnh bậy lên trang của người khác. Sửa: chỉ công khai sau khi chủ link trả lời, và ảnh che lại cho tới khi chủ link chạm.
2. Bản nháp ghi "ẩn danh hoàn toàn". Không đúng: ảnh, giọng nói, cách viết đều lộ được. Sửa câu chữ.
3. Không có giới hạn thì một người nhồi đầy hộp hoặc đầy 500 MB cơ sở dữ liệu miễn phí. Thêm giới hạn theo máy, theo hộp và tổng dung lượng.
4. Ẩn danh dễ thành chỗ bắt nạt. Thêm chặn, báo cáo, tự xóa.

**Còn ngỏ, chủ dự án cân nhắc:** nội dung do người lạ đăng công khai có thể thuộc diện quản lý của Nghị định 147/2024 (giống Chợ Phèn). Ẩn danh cũng dễ thu hút người dưới 16 tuổi. Cách giới hạn theo máy chỉ cản được người phá bình thường; xóa dữ liệu trình duyệt là qua được.

## Đổi 27/12/2026 (chủ dự án yêu cầu)
- Một máy mở được tới 10 link, mỗi link một chủ đề (không bắt buộc, có nút xáo chủ đề). `/ask` là danh sách link và ô tạo, `/ask/:id` là chi tiết.
- Gửi xong có màn thư bay đi thay cho dòng chữ.
