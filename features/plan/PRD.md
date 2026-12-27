# PRD: Chốt kèo

Trạng thái: đã duyệt 27/12/2026. Folder: `features/plan/`. Đường dẫn: `/plan`, xem kèo `/plan/:id`. Bảng: `plan_*`.

## Vì sao làm
Rủ đi chơi là "để coi", "sao cũng được" rồi chìm. App ép ra quyết định, và lưu lại ai hay xù để trêu.

## Người dùng làm gì
1. Tạo kèo: tên kèo, tối đa 5 mốc giờ, tối đa 5 chỗ. Có sẵn mẫu: nhậu, cà phê, đi phượt, đá banh.
2. Gửi link. Bạn bè nhập biệt danh, chạm vào các mốc và chỗ mình đi được, chọn **Đi / Để coi / Xù**.
3. Tới hạn thì app tự chốt lựa chọn nhiều phiếu nhất. Người tạo chốt sớm hoặc đổi được.
4. Kèo chốt xong hiện thẻ "ĐÃ CHỐT": giờ, chỗ, ai đi, nút thêm vào lịch.
5. Sau giờ hẹn, người tạo điểm danh. Ai chọn Đi mà không tới thì nhận **phiếu Trùm xù kèo**.

## Bản đầu
- Tối đa 30 người một kèo. Mỗi máy một phiếu, sửa được tới khi chốt.
- Hòa phiếu: ưu tiên phương án nhiều người chọn "Đi" hơn, vẫn hòa thì lấy mốc sớm hơn, chỗ đứng trước.
- Lý do xù chọn từ danh sách bựa: "Mẹ không cho", "Hết tiền", "Mới gội đầu", "Quên lý do rồi", hoặc tự gõ (tối đa 60 chữ, không link, không số điện thoại).
- Thêm vào lịch bằng file `.ics` tạo trên máy. Chỗ hẹn là chữ tự gõ, có nút mở bản đồ.
- Chuông báo người tạo khi có người trả lời, dùng lại thông báo đẩy đang có.

## Dữ liệu và riêng tư
Lộ nơi và giờ hẹn cho ai có link, phải ghi rõ lúc tạo. Trang không cho máy tìm kiếm lưu. Thẻ xem trước link chỉ hiện tên kèo, không hiện giờ và chỗ. Tự xóa **3 ngày sau giờ hẹn**, tối đa 60 ngày từ lúc tạo.

## Không làm ở bản đầu
Đặt cọc, phạt tiền, cá cược dưới mọi hình thức. Gợi ý quán, chat trong kèo, kèo lặp lại.

## Xong khi
- Tạo kèo từ mẫu tới lúc có link không quá 4 lần chạm.
- Luật chốt và luật hòa có bài thử đủ trường hợp; tự chốt đúng dù không ai mở trang lúc tới hạn (tính khi đọc).
- Giờ hiển thị đúng giờ Việt Nam trên máy đặt múi giờ khác.
- Một người không sửa được phiếu của người khác.

## Đo
Tỉ lệ kèo được chốt; số người trả lời mỗi kèo; kèo kéo theo kèo mới.

## Đụng tới đồ chung
Chuyển `features/quiz/api/push.ts` và hộp tin lên `core/`. Làm trước, một mình.

## Đổi 27/12/2026 (chủ dự án yêu cầu)
- Nhắc trước giờ hẹn chừng 3 tiếng (chuông trong app và báo về máy) cho người tạo và ai không xù.
