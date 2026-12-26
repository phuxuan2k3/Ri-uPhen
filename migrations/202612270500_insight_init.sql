-- Soi hành vi. Một dòng cho một phiên, gửi thêm thì cập nhật đúng dòng đó. Không có mã người dùng, tên, nội dung, mã quiz hay địa chỉ mạng.
-- WITHOUT ROWID và không có chỉ mục phụ: mỗi lần ghi chỉ tính một dòng vào hạn mức D1.
CREATE TABLE insight_sessions (
  day         TEXT NOT NULL,              -- ngày bắt đầu, giờ Việt Nam
  id          TEXT NOT NULL,              -- mã ngẫu nhiên của phiên, đóng tab là bỏ
  started_at  INTEGER NOT NULL,
  weight      INTEGER NOT NULL,           -- 10 nếu ngày đông phải lấy mẫu 1/10
  sends       INTEGER NOT NULL DEFAULT 1,
  size        INTEGER NOT NULL,           -- số bước
  os          TEXT NOT NULL,
  place       TEXT NOT NULL,              -- trong Zalo, Facebook, TikTok hay trình duyệt thường ('')
  info        TEXT NOT NULL,              -- JSON: cỡ màn, mạng, theme, lần mở thứ mấy, tốc độ hiện trang
  steps       TEXT NOT NULL,              -- JSON: [[phần mười giây, mã bước], ...]
  marks       TEXT NOT NULL,              -- JSON: { dấu: số }, tính sẵn lúc nhận để đếm bằng SQL
  PRIMARY KEY (day, id)
) WITHOUT ROWID;

-- Số tổng theo ngày, giữ lâu dài. data là JSON [[máy, trong app, dấu, số phiên, tổng], ...]
CREATE TABLE insight_daily (
  day         TEXT PRIMARY KEY,
  data        TEXT NOT NULL
) WITHOUT ROWID;

-- Đếm số lần gõ sai khóa vào /soi. who là mã băm của địa chỉ mạng, xóa sau một ngày.
CREATE TABLE insight_guard (
  who         TEXT PRIMARY KEY,
  fails       INTEGER NOT NULL,
  last_at     INTEGER NOT NULL
) WITHOUT ROWID;
