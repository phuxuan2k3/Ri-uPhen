-- Đếm số lần nhờ AI soạn trong ngày. who là mã băm của địa chỉ mạng, hoặc '*' cho cả app. Xóa sau một ngày.
CREATE TABLE quiz_ai_uses (
  day TEXT NOT NULL,
  who TEXT NOT NULL,
  uses INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, who)
) WITHOUT ROWID;
