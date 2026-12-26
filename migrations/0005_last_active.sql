ALTER TABLE quizzes ADD COLUMN last_active INTEGER NOT NULL DEFAULT 0; -- lần cuối có người mở làm, bình luận, trả lời hoặc sửa
UPDATE quizzes SET last_active = unixepoch() * 1000; -- quiz cũ được tính một ngày kể từ lúc đổi luật
CREATE INDEX idx_quizzes_active ON quizzes (last_active);
