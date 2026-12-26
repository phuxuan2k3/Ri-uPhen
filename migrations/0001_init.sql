CREATE TABLE quizzes (
  id          TEXT PRIMARY KEY,
  owner_hash  TEXT NOT NULL,              -- SHA-256 của mã quản lý, không lưu mã gốc
  owner_name  TEXT NOT NULL,
  kind        TEXT NOT NULL,
  questions   TEXT NOT NULL,              -- JSON, gồm cả đáp án đúng
  version     INTEGER NOT NULL DEFAULT 1, -- tăng mỗi lần sửa
  source_id   TEXT,                       -- quiz đã dẫn người này tới đây (đo độ lan truyền)
  views       INTEGER NOT NULL DEFAULT 0,
  hidden      INTEGER NOT NULL DEFAULT 0, -- 1 = bị gỡ do vi phạm
  created_at  INTEGER NOT NULL
);
CREATE INDEX idx_quizzes_created ON quizzes (created_at);

CREATE TABLE attempts (
  id          INTEGER PRIMARY KEY,
  quiz_id     TEXT NOT NULL REFERENCES quizzes (id) ON DELETE CASCADE,
  name        TEXT NOT NULL,
  score       INTEGER NOT NULL,
  created_at  INTEGER NOT NULL
);
CREATE INDEX idx_attempts_quiz ON attempts (quiz_id);

CREATE TABLE reports (
  id          INTEGER PRIMARY KEY,
  quiz_id     TEXT NOT NULL REFERENCES quizzes (id) ON DELETE CASCADE,
  reason      TEXT NOT NULL,
  created_at  INTEGER NOT NULL
);
CREATE INDEX idx_reports_quiz ON reports (quiz_id);
