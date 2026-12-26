# PRD: Chia tiền

Trạng thái: đã duyệt 27/12/2026. Folder: `features/split/`. Đường dẫn: `/split`, xem nhóm `/split/:id`. Bảng: `split_*`.

## Vì sao làm
Đi ăn, đi chơi về là có người phải ngồi tính. Có ích thật nên giữ chân tốt, và một người dùng là cả nhóm phải mở link.

## Người dùng làm gì
1. Người đứng ra tính tạo nhóm: tên cuộc vui, danh sách biệt danh.
2. Thêm từng khoản: ai trả, bao nhiêu, chia cho ai (mặc định cả nhóm).
3. App tính ai chuyển ai bao nhiêu, ít lần chuyển nhất có thể.
4. Gửi link vào nhóm. Từng người mở ra, chọn tên mình, thấy đúng số cần chuyển và bấm "Chuyển rồi".

## Bản đầu
- Tối đa 20 người, 50 khoản. Tiền là số nguyên đồng, có nút nhanh +10k, +50k, +100k; gõ "150" hiểu là 150.000 và hiện rõ trước khi lưu.
- Chia đều. Phần lẻ do làm tròn được cộng dần từng đồng theo thứ tự, tổng luôn khớp.
- Người tạo sửa và xóa khoản. Người có link chỉ xem và đánh dấu "Chuyển rồi"; người tạo bỏ dấu được.
- Ai chưa chuyển thì cua nhắc bằng câu bựa. Nút "Nhắc khéo" gửi link vào nhóm, chỉ gửi link.
- **Mã QR chuyển khoản:** người nhận tiền nhập ngân hàng và số tài khoản, app vẽ QR trên máy, đọc được bằng app ngân hàng.
- Phiếu tổng kết để chia sẻ: "Đại gia của đêm" (trả nhiều nhất), "Ăn ké" (nợ nhiều nhất).

## Dữ liệu và riêng tư
- **Số tài khoản không gửi lên máy chủ.** Nó nằm sau dấu `#` trong link, trình duyệt không gửi phần này đi. Ai có link thì thấy, phải ghi rõ ở ô nhập.
- Không gọi dịch vụ tạo QR bên ngoài.
- App không giữ tiền, không chuyển tiền, không xác nhận đã nhận tiền. "Chuyển rồi" chỉ là lời người ta tự khai.
- Tự xóa sau **30 ngày** không ai mở (quiz là 1 ngày, nhưng nợ thì cần lâu hơn).

## Không làm ở bản đầu
Chia theo tỉ lệ hay theo món, nhiều loại tiền, chụp hóa đơn, nhiều người cùng sửa, nhắc tự động.

## Xong khi
- Với mọi bộ dữ liệu ngẫu nhiên: tổng nợ bằng tổng được nhận, số lần chuyển nhỏ hơn số người.
- Người có link mà không có mã quản lý không sửa được khoản nào.
- Quét QR bằng ít nhất 2 app ngân hàng thật ra đúng tên ngân hàng, số tài khoản, số tiền. Việc này chủ dự án phải thử tay.
- Máy chủ không nhận số tài khoản ở bất kỳ yêu cầu nào (có bài thử).

## Đo
Số nhóm có từ 2 người mở link; số nhóm có người bấm "Chuyển rồi".
