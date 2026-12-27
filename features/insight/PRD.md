# PRD: Soi hành vi

Trạng thái: đã duyệt 27/12/2026. Chủ dự án chốt: theo dõi theo phiên, không ghi thông tin cá nhân; trang soi hiện tất cả chỗ đáng sửa kèm số liệu. Folder: `features/insight/`, phần ghi nhận ở `core/web/track.ts`. Trang xem: `/admin` (cần khóa). Bảng: `insight_*`.

## Mục tiêu
Trả lời bằng số liệu, không bằng cảm giác: người ta **bỏ đi ở đâu, vì sao, và sửa gì trước**. Số quan trọng nhất của app là **mỗi người tạo quiz kéo về bao nhiêu người tạo mới**. Sự kiện nào không giúp trả lời một câu hỏi bên dưới thì không ghi.

## Câu hỏi, cách đo, và sẽ làm gì
Các ngưỡng là giả định ban đầu, có 2 tuần số liệu thì chỉnh lại.

| Câu hỏi | Đo | Nếu thấy | Thì làm |
|---|---|---|---|
| Vào rồi có làm gì không? | % lượt mở thoát trong 10 giây, không chạm gì, theo từng trang vào | Trên 40% | Xem tốc độ hiện trang trước. Nhanh rồi mà vẫn thoát thì bỏ bớt chữ, cho thấy câu 1 ngay thay vì màn nhập tên |
| Người nhận link có làm quiz không? | Mở link → bấm Bắt đầu → câu 1 → câu cuối → phiếu | Rơi trên 25% ở màn nhập tên | Điền sẵn tên bựa, chạm là vào |
| Câu nào làm nản? | Tỉ lệ thoát và thời gian dừng theo **vị trí** câu và theo câu mẫu | Rơi đều từ câu 5 trở đi | Bớt câu tiếp, hoặc xếp câu vui nhất lên đầu (mặc định đã là 6 câu từ 27/12/2026) |
| | | Một câu mẫu rơi gấp đôi câu khác | Bỏ hoặc viết lại câu đó |
| Làm xong có rủ tiếp không? | Phiếu → chia sẻ, và phiếu → tạo quiz của mình → có link | Dưới 15% bấm tạo | Đưa nút tạo lên trên phiếu, tạo sẵn quiz cùng bộ câu, chỉ còn chọn đáp án |
| Tạo quiz bỏ dở ở đâu? | Màn cuối trước khi thoát trong lúc soạn, theo bộ và theo cách tạo (mẫu, AI, tự viết) | "Tự viết" bỏ dở trên 60% | Đẩy AI lên trước, "Tự viết" xuống cuối |
| Có link rồi có gửi không? | Có link → copy hoặc gửi → có người đầu tiên mở | Dưới 60% copy hoặc gửi | Tự mở bảng chia sẻ ngay khi có link |
| Chỗ nào gây bực? | Chạm dồn (3 lần trong 1 giây cùng chỗ), chạm vào thứ không bấm được, kéo thẻ bị bật lại, bấm lùi ngay sau khi vào (dưới 2 giây) | Một chỗ chiếm trên 5% lượt mở | Sửa chỗ đó trước mọi việc khác |
| AI có đáng không? | Bấm Soạn → chờ → nhận câu → gửi link; tỉ lệ thoát trong lúc chờ | Trên 30% bỏ lúc chờ | Hiện từng câu ngay khi AI viết xong thay vì chờ đủ 8 |
| App nào giữ chân? | Quay lại sau 1 ngày, 7 ngày, theo app dùng lần đầu | Chat giữ chân hơn quiz | Cho người vừa làm quiz xong vào thẳng phòng chat của quiz đó |
| Lỗi có đuổi khách không? | Tỉ lệ thoát trong 30 giây sau khi gặp lỗi so với không gặp | Cao gấp đôi | Ưu tiên sửa theo số người bị, không theo số lần lỗi |

**Cách chọn việc:** điểm = số người bị × phần rơi thêm so với trung bình × độ gần với lúc chia sẻ. Trang `/admin` xếp sẵn **toàn bộ** danh sách theo điểm này. Mỗi lần sửa ghi một mốc trên biểu đồ để so trước và sau.

## Ghi những gì
Một lượt mở là một chuỗi ngắn, ví dụ: vào từ link quiz, xem intro 4 giây, bắt đầu, câu 1 6 giây, câu 2 3 giây, kéo lùi, thoát ở câu 3.
- Tự ghi: vào và rời từng màn kèm thời gian, chạm nút (theo **mã nút** đặt sẵn, không theo chữ trên nút), kéo thẻ, lùi, lỗi, gọi API hỏng, thời gian hiện trang, chạm dồn, chạm hụt, màn cuối trước khi thoát.
- Bối cảnh: app, trang vào, Android hay iPhone, trong trình duyệt của Zalo/Facebook/TikTok hay không, cỡ màn, mạng chậm hay nhanh, theme, lần mở thứ mấy, mấy ngày từ lần đầu.
- Mỗi tính năng khai danh sách mã sự kiện trong một file; mã lạ bị máy chủ từ chối.

**Không bao giờ ghi:** tên, nội dung câu hỏi, đáp án, bình luận, tin nhắn, chủ đề gõ cho AI, số tiền, số tài khoản, ảnh, mã quiz hay link đầy đủ, địa chỉ mạng. Gõ chữ thì chỉ ghi "có gõ", không ghi gõ gì.

## Riêng tư
- Theo dõi **theo phiên**: mỗi phiên một mã ngẫu nhiên, đóng tab hoặc nghỉ 30 phút là phiên mới. Không có mã người dùng cố định, không nối các phiên với nhau. "Lần mở thứ mấy" đếm trên máy rồi chỉ gửi con số.
- Trang quyền riêng tư nói rõ ghi gì, để làm gì, giữ bao lâu, và có công tắc "Đừng ghi hành vi của tôi". Trình duyệt bật "không theo dõi" thì mặc định tắt.
- Chi tiết từng lượt giữ 30 ngày, sau đó chỉ còn số tổng theo ngày.
- Không dùng công cụ bên thứ ba, không quảng cáo.
- Luật Bảo vệ dữ liệu cá nhân 91/2025/QH15 có hiệu lực từ 1/1/2026. Cần hỏi luật sư: dữ liệu ẩn danh kiểu này có phải xin đồng ý trước không, và với người dưới 16 tuổi thì sao.

## Trang `/admin`
1. Hôm nay: lượt mở, người tạo quiz, hệ số lan truyền, tỉ lệ thoát 10 giây; so với cùng ngày tuần trước.
2. **Tất cả chỗ đáng sửa**, xếp từ nặng tới nhẹ. Mỗi chỗ hiện: tên màn hoặc nút, số phiên bị và tỉ lệ, so với tuần trước, máy nào bị nhiều, gợi ý sửa. Bấm vào thấy luôn số liệu đứng sau: các phiên bị, từng bước đã đi và thời gian mỗi bước. Không giấu chỗ nhẹ, chỉ xếp xuống dưới.
   Cuối trang có **Dữ liệu thô** (chủ dự án yêu cầu 27/12/2026): từng phiên với mã gốc trong 30 ngày, hiện thành bảng theo bộ lọc, có nút tải CSV bên cạnh.
3. Phễu: tạo quiz, làm quiz, và một phễu cho mỗi app mới.
4. Danh sách lượt bỏ dở gần đây, xem lại từng bước (chỉ mã nút và thời gian).
5. Lọc theo app, máy, trình duyệt trong Zalo/Facebook/TikTok.

Dưới 100 lượt ở một bước thì ghi "chưa đủ số liệu", không kết luận.

## Kỹ thuật
- Gom trên máy, gửi khi rời trang hoặc mỗi 20 giây bằng `sendBeacon`. **Một dòng D1 cho một lượt mở**, chuỗi bước nén trong một ô, để không tốn hạn mức ghi. Không bao giờ làm chậm thao tác; gửi hỏng thì bỏ.
- Tối đa 200 bước và 8 KB một lượt. Giới hạn tốc độ riêng. Vượt 10.000 lượt một ngày (đo thật: mỗi phiên tốn 2 đến 3 dòng ghi, 30.000 sẽ hết hạn mức ghi miễn phí của cả app) thì chỉ ghi 1/10 và nhân lại khi tính.
- Bỏ lượt của bài thử tự động và của chủ dự án (đánh dấu trên máy).
- Khóa vào `/admin` là secret của Worker, so sánh an toàn, sai 5 lần thì chờ.

## Xong khi
- Bài thử đi hết một vòng tạo và làm quiz, `/admin` hiện đúng phễu và đúng màn thoát.
- Bài thử quét mọi gói gửi đi: không có tên, nội dung hay mã quiz.
- Bật công tắc thì không còn gói nào gửi đi.
- Chủ dự án mở `/admin` trên điện thoại, trong 1 phút nói được tuần này sửa gì.

## Không làm ở bản đầu
Quay màn hình, bản đồ nhiệt, thử A/B tự động, gộp nhiều máy của một người.
