# PRD: Theo dõi sức khỏe

Trạng thái: đã duyệt 27/12/2026. Folder: `features/monitor/`, phần đo ở `worker/`. Chủ dự án chốt: xem và báo động bằng **Grafana Cloud** (gói miễn phí), không tự làm trang xem. Trang `/soi` chỉ dành cho hành vi người dùng.

## Mục tiêu
App hỏng thì chủ dự án biết **trước khi người dùng nhắn**, và biết hỏng ở đâu. Biết sớm khi sắp chạm hạn mức miễn phí.

## Đo gì

| Nhóm | Chỉ số | Báo động khi |
|---|---|---|
| Thành công | Tỉ lệ thành công từng API. Lỗi 5xx là lỗi của mình; 4xx đếm riêng; 429 đếm riêng | 5xx trên 2% trong 10 phút và có từ 20 lượt gọi |
| Tốc độ | Thời gian trả lời p50, p95 từng API; riêng AI tính ngưỡng khác | p95 trên 1,5 giây trong 10 phút; AI trên 30 giây |
| Throughput | Số yêu cầu mỗi phút và mỗi giây lúc cao điểm, cho cả app và từng API; tin chat mỗi phút; số người đang nối chat | Gấp 5 lần cùng giờ tuần trước (viral hoặc bị phá), hoặc về 0 trong 30 phút vào giờ thường có khách |
| CPU, bộ nhớ | CPU p50, p99, bộ nhớ, số lần vượt giới hạn, lấy từ số liệu của Cloudflare | CPU p99 trên 8 ms, hoặc có lần vượt giới hạn |
| Người dùng thấy | Gọi API hỏng và lỗi JavaScript ghi từ máy người dùng (phần ghi nhận của Soi hành vi báo thêm một điểm, chỉ có tên API và loại lỗi) | Trên 3% lượt mở gặp lỗi |
| Hạn mức ngày | Lượt gọi Worker, dòng ghi và đọc D1, dung lượng D1, lượt AI, số ảnh, lượt chat | 70% thì nhắc, 90% thì báo động |
| Việc nền | Lần dọn dữ liệu gần nhất, thông báo đẩy gửi hỏng | Quá 2 giờ chưa dọn |

CPU không đo được từ trong code của Worker, nên phải lấy từ API số liệu của Cloudflare.

## Hạn mức miễn phí theo ngày
Kiểm lại trang giá của Cloudflare trước khi làm, các số này có thể đổi.

| Hạn mức | Miễn phí mỗi ngày | Hết thì |
|---|---|---|
| Lượt gọi Worker | 100.000 | Lỗi 1027 |
| D1 đọc | 5 triệu dòng | Truy vấn lỗi, app gần như ngừng |
| D1 ghi | 100.000 dòng | Không tạo quiz, không lưu bài làm |
| Workers AI | 10.000 neuron | Chỉ phần AI soạn câu ngừng |
| Durable Objects | 100.000 lượt | Chat ngừng |

Tính lại lúc 0:00 UTC, tức 7 giờ sáng Việt Nam. Biểu đồ hạn mức cộng dồn từ mốc đó, không phải từ nửa đêm Việt Nam.

## Báo động thế nào
- Luật báo động đặt trong Grafana, nằm ngoài Cloudflare nên Worker sập vẫn báo được. **Mất số liệu quá 30 phút cũng là báo động.**
- Gửi tới nơi nhận do chủ dự án chọn (mặc định email). Mỗi chuyện báo một lần, sau 1 giờ còn thì nhắc lại, hết thì báo "ổn rồi".
- GitHub Actions gọi link thật mỗi 15 phút (trang chủ, một API đọc), hỏng thì GitHub gửi email. Đây là đường dự phòng khi chính Grafana có vấn đề.

## Bảng trong Grafana
1. **Tổng quan:** Ổn hay có vấn đề, throughput 24 giờ tách thành công và lỗi, mức cao nhất.
2. **Từng API:** số yêu cầu mỗi phút, tỉ lệ thành công, p50, p95, mã lỗi. Lọc được theo API và phiên bản.
3. **Hạn mức:** mỗi loại một thanh phần trăm, kèm dự báo mấy giờ hết theo đà hiện tại.
4. **Máy chủ:** CPU, bộ nhớ, việc nền, mốc deploy.

Hàng đầu phải đọc được trên điện thoại. Bảng và luật báo động lưu thành file trong `features/monitor/grafana/` để dựng lại được.

## Kỹ thuật
- Mỗi lượt API ghi một điểm vào Workers Analytics Engine: tên API theo mẫu (`/quizzes/:id`, không có mã thật), nhóm mã lỗi, thời gian, phiên bản. Gói miễn phí 100.000 điểm ghi và 10.000 lượt đọc mỗi ngày, hiện chưa tính tiền.
- Đường đi: Worker ghi Analytics Engine, Grafana đọc qua SQL API bằng plugin Altinity cho ClickHouse, theo hướng dẫn của Cloudflare. Không dùng Prometheus: Workers không có máy cố định để nó vào lấy số liệu.
- CPU, bộ nhớ và hạn mức nằm ở GraphQL API của Cloudflare. Cron mỗi 10 phút lấy về rồi ghi sang Analytics Engine để Grafana đọc một chỗ. Hạn mức tính cho cả tài khoản Cloudflare, không chỉ app này.
- Lấy số liệu từ Cloudflare cần **một token Cloudflare chỉ có quyền đọc Account Analytics**. Chủ dự án tạo, lưu bằng `wrangler secret` cho Worker và trong phần cấu hình bí mật của Grafana. Token Grafana chỉ dùng lúc dựng bảng, lưu trên máy chủ dự án. Repo công khai: không ghi token, mã tài khoản hay địa chỉ Grafana vào code.
- Bảng tự làm mới mỗi 5 phút, luật báo động chạy mỗi 5 phút, để không vượt 10.000 lượt đọc.
- Log lỗi không chứa nội dung người dùng gửi.
- Cron đổi từ mỗi giờ sang mỗi 10 phút; việc dọn dữ liệu vẫn mỗi giờ.

## Sau mỗi lần deploy
So 15 phút sau với 1 giờ trước. 5xx tăng gấp đôi thì báo động, nội dung có lệnh quay về bản trước (`wrangler rollback`). Không tự quay về.

## Xong khi
- Làm trước tiên: thử một luật báo động đọc qua plugin này trên gói miễn phí. Không chạy được thì dừng lại hỏi chủ dự án.
- Ghi số liệu lỗi giả, đánh dấu là bài thử: báo đúng một lần, hết lỗi thì báo ổn.
- Số đã dùng trong Grafana khớp với trang quản trị Cloudflare, sai không quá 5%.
- Số lượt trong Grafana khớp với số lượt bài thử đã gọi, sai không quá 5%.
- Tắt thử đường kiểm tra bên ngoài thì có email từ GitHub.
- Đo thêm không làm API chậm quá 5 ms ở p95.

## Không làm ở bản đầu
Dò vết từng yêu cầu, công cụ trả phí, Prometheus, trực nhiều người.
