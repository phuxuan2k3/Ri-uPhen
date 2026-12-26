-- App Chia tiền. Cả nhóm nằm gọn trong một dòng để sửa một lần là xong, không bao giờ lệch nửa chừng.
CREATE TABLE split_groups (
  id          TEXT PRIMARY KEY,
  owner_hash  TEXT NOT NULL,              -- SHA-256 của mã quản lý, không lưu mã gốc
  title       TEXT NOT NULL,
  members     TEXT NOT NULL,              -- JSON [{ id, name }]
  expenses    TEXT NOT NULL,              -- JSON [{ label, payer, amount, among }]
  transfers   TEXT NOT NULL,              -- JSON [{ id, from, to, amount, paid }], tính sẵn từ expenses
  version     INTEGER NOT NULL DEFAULT 1, -- tăng mỗi lần người tạo sửa
  rev         INTEGER NOT NULL DEFAULT 1, -- tăng mỗi lần ghi bất kỳ, để hai người bấm cùng lúc không đè nhau
  opens       INTEGER NOT NULL DEFAULT 0, -- số máy đã mở link, không tính máy người tạo
  claimed     INTEGER NOT NULL DEFAULT 0, -- 1 = từng có người bấm "Chuyển rồi"
  created_at  INTEGER NOT NULL,
  last_active INTEGER NOT NULL            -- lần cuối có người mở
);
CREATE INDEX idx_split_groups_active ON split_groups (last_active);
