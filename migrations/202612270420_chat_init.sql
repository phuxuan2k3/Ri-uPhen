-- Chat: cấu hình, từ chặn, phòng riêng, tin bị báo cáo, số đếm. Tin nhắn nằm trong Durable Object của từng phòng, không nằm ở đây.
CREATE TABLE chat_config (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
) WITHOUT ROWID;
-- Đổi thành 'off' là phòng chung nghỉ trong vòng một phút
INSERT INTO chat_config (key, value) VALUES ('public_room', 'on');

-- Từ có dấu khớp khi gõ đúng dấu hoặc không dấu. Từ viết không dấu khớp mọi kiểu dấu. Xem features/chat/api/words.ts
CREATE TABLE chat_words (word TEXT PRIMARY KEY) WITHOUT ROWID;
INSERT INTO chat_words (word) VALUES
  ('gái gọi'), ('trai gọi'), ('gái bao'), ('gái ngành'), ('sugar baby'), ('sugar daddy'), ('chat sex'), ('sex chat'), ('video sex'), ('sex tour'),
  ('gửi ảnh nóng'), ('gửi ảnh sex'), ('gửi ảnh nude'), ('xin ảnh nóng'), ('xin ảnh nude'), ('tìm fwb'), ('tìm ons'), ('làm tình không'), ('chịch không'), ('đi khách không'), ('kèo bay lắc'),
  ('bắc kỳ chó'), ('nam kỳ chó'), ('trung kỳ chó'), ('parky'), ('parkycho'), ('namkiki'), ('backycho'), ('lũ mọi rợ'), ('đồ mọi rợ'), ('bọn mọi rợ'),
  ('thằng bê đê'), ('lũ bê đê'), ('bọn bê đê'), ('đồ bê đê'), ('lũ bóng lộ'), ('đồ thiểu năng'), ('lũ thiểu năng'), ('đồ tật nguyền'), ('lũ tật nguyền'), ('tàu khựa'), ('lũ khựa'), ('nigger'), ('nigga'), ('faggot');

CREATE TABLE chat_rooms (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  created_at INTEGER NOT NULL
) WITHOUT ROWID;

-- Bản chép của tin bị báo cáo, giữ 7 ngày cho chủ dự án xem. Không có địa chỉ mạng. removed = 1 là gỡ tin khỏi phòng
CREATE TABLE chat_reports (
  id TEXT PRIMARY KEY,
  room TEXT NOT NULL,
  name TEXT NOT NULL,
  text TEXT NOT NULL,
  sent_at INTEGER NOT NULL,
  reported_at INTEGER NOT NULL,
  reports INTEGER NOT NULL DEFAULT 1,
  hidden INTEGER NOT NULL DEFAULT 0,
  removed INTEGER NOT NULL DEFAULT 0
) WITHOUT ROWID;
CREATE INDEX chat_reports_removed ON chat_reports (room) WHERE removed = 1;

-- rooms3: phòng riêng có từ 3 người nhắn. back: người vào lại phòng ở một ngày khác
CREATE TABLE chat_stats (
  day TEXT NOT NULL,
  key TEXT NOT NULL,
  n INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, key)
) WITHOUT ROWID;
