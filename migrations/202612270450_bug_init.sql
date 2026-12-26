-- Báo lỗi từ người dùng. detail là JSON: máy, trình duyệt, các bước vừa bấm. Tự xóa sau 30 ngày.
CREATE TABLE bug_reports (
  id TEXT PRIMARY KEY,
  screen TEXT NOT NULL,
  error TEXT NOT NULL,
  note TEXT NOT NULL,
  detail TEXT NOT NULL,
  photo BLOB,
  status TEXT NOT NULL DEFAULT 'moi',
  outcome TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL
);
CREATE INDEX bug_reports_created ON bug_reports (created_at);
-- Đếm số báo cáo trong ngày. who là mã băm của địa chỉ mạng, hoặc '*' cho cả app. Xóa sau một ngày.
CREATE TABLE bug_uses (
  day TEXT NOT NULL,
  who TEXT NOT NULL,
  uses INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, who)
) WITHOUT ROWID;
