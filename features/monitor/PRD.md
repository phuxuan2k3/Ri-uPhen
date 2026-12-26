# PRD: Theo dõi sức khỏe

Trạng thái: đã duyệt 27/12/2026. Folder: `features/monitor/`, phần đo ở `worker/`. Xem trong tab "Máy chủ" của trang `/soi`.

## Mục tiêu
App hỏng thì chủ dự án biết **trước khi người dùng nhắn**, và biết hỏng ở đâu. Biết sớm khi sắp chạm hạn mức miễn phí.

## Đo gì

| Nhóm | Chỉ số | Báo động khi |
|---|---|---|
| Thành công | Tỉ lệ thành công từng API. Lỗi 5xx là lỗi của mình; 4xx đếm riêng; 429 đếm riêng | 5xx trên 2% trong 10 phút và có từ 20 lượt gọi |
| Tốc độ | Thời gian trả lời p50, p95 từng API; riêng AI tính ngưỡng khác | p95 trên 1,5 giây trong 10 phút; AI trên 30 giây |
| CPU, bộ nhớ | CPU p50, p99, bộ nhớ, số lần vượt giới hạn, lấy từ số liệu của Cloudflare | CPU p99 trên 8 ms, hoặc có lần vượt giới hạn |
| Người dùng thấy | Gọi API hỏng và lỗi JavaScript ghi từ máy người dùng (lấy từ Soi hành vi) | Trên 3% lượt mở gặp lỗi |
| Hạn mức ngày | Lượt gọi Worker, dòng ghi và đọc D1, dung lượng D1, lượt AI, số ảnh, lượt chat | 70% thì nhắc, 90% thì báo động |
| Việc nền | Lần dọn dữ liệu gần nhất, thông báo đẩy gửi hỏng | Quá 2 giờ chưa dọn |

CPU không đo được từ trong code của Worker, nên phải lấy từ API số liệu của Cloudflare.

## Báo động thế nào
- Cứ 10 phút máy chủ tự kiểm tra, có chuyện thì **báo về điện thoại chủ dự án** bằng thông báo đẩy đang có, chi tiết trong trang Thông báo.
- Mỗi chuyện báo một lần, sau 1 giờ còn thì nhắc lại, hết thì báo "ổn rồi".
- **Kiểm tra từ bên ngoài:** GitHub Actions gọi link thật mỗi 15 phút (trang chủ, một API đọc). Lý do: nếu cả Worker sập hoặc hết hạn mức thì nó không tự báo được. Hỏng thì GitHub gửi email.

## Trang xem
Một dòng trên cùng: **Ổn / Có vấn đề**. Dưới là từng API: số lượt, tỉ lệ thành công, p95, đường nhỏ 24 giờ, bấm vào thấy mã lỗi và giờ xảy ra. Rồi tới CPU, hạn mức dưới dạng thanh, và mốc deploy để thấy lỗi có trùng lúc deploy không.

## Kỹ thuật
- Mỗi lượt API ghi một điểm vào Workers Analytics Engine: tên API theo mẫu (`/quizzes/:id`, không có mã thật), nhóm mã lỗi, thời gian, phiên bản. Gói miễn phí 100.000 điểm ghi và 10.000 lượt đọc mỗi ngày, hiện chưa tính tiền.
- Đọc Analytics Engine và số liệu CPU cần **một token Cloudflare chỉ có quyền đọc Account Analytics**. Chủ dự án tạo, lưu bằng `wrangler secret`, không đưa vào chat hay code.
- Trang xem đọc bản lưu tạm 1 phút để không tốn lượt đọc.
- Log lỗi không chứa nội dung người dùng gửi.
- Cron đổi từ mỗi giờ sang mỗi 10 phút; việc dọn dữ liệu vẫn mỗi giờ.

## Sau mỗi lần deploy
So 15 phút sau với 1 giờ trước. 5xx tăng gấp đôi thì báo động kèm lệnh quay về bản trước (`wrangler rollback`). Không tự quay về.

## Xong khi
- Tạo lỗi giả ở bản chạy trên máy: báo đúng một lần, hết lỗi thì báo ổn.
- Số lượt trên trang khớp với số lượt bài thử đã gọi, sai không quá 5%.
- Tắt thử đường kiểm tra bên ngoài thì có email từ GitHub.
- Đo thêm không làm API chậm quá 5 ms ở p95.

## Không làm ở bản đầu
Dò vết từng yêu cầu, công cụ trả phí (Sentry, Grafana), trực nhiều người.
