ALTER TABLE attempts ADD COLUMN token_hash TEXT; -- SHA-256 của mã trả cho người chơi, để chỉ họ bình luận được bằng tên đó

CREATE TABLE comments (
  id          INTEGER PRIMARY KEY,
  quiz_id     TEXT NOT NULL REFERENCES quizzes (id) ON DELETE CASCADE,
  attempt_id  INTEGER NOT NULL REFERENCES attempts (id) ON DELETE CASCADE,
  question    INTEGER NOT NULL,           -- vị trí câu hỏi, tính từ 0
  text        TEXT NOT NULL,
  created_at  INTEGER NOT NULL,
  UNIQUE (attempt_id, question)           -- mỗi người một bình luận cho mỗi câu
);
CREATE INDEX idx_comments_quiz ON comments (quiz_id);

CREATE TABLE push_subs (
  quiz_id     TEXT NOT NULL REFERENCES quizzes (id) ON DELETE CASCADE,
  endpoint    TEXT NOT NULL,              -- địa chỉ nhận thông báo do trình duyệt của chủ quiz cấp
  PRIMARY KEY (quiz_id, endpoint)
);
