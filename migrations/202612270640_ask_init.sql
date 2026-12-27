-- Hỏi Lén. Người hỏi không có tên và không lưu địa chỉ mạng, chỉ lưu mã băm của mã máy (riêng theo từng hộp).
CREATE TABLE ask_boxes (
  id          TEXT PRIMARY KEY,
  owner_hash  TEXT NOT NULL,          -- SHA-256 của mã trên máy chủ hộp
  owner_name  TEXT NOT NULL,
  source_id   TEXT,                   -- hộp đã dẫn người này tới đây (đo độ lan truyền)
  created_at  INTEGER NOT NULL,
  active_at   INTEGER NOT NULL        -- câu hỏi mới nhất, quá lâu thì xóa hộp
);

CREATE TABLE ask_questions (
  id           TEXT PRIMARY KEY,
  box_id       TEXT NOT NULL REFERENCES ask_boxes (id) ON DELETE CASCADE,
  sender_hash  TEXT NOT NULL,
  text         TEXT NOT NULL,
  media        TEXT NOT NULL DEFAULT '',  -- '', photo, audio
  media_type   TEXT,
  data         BLOB,
  bytes        INTEGER NOT NULL DEFAULT 0,
  answer       TEXT,
  answered_at  INTEGER,
  created_at   INTEGER NOT NULL
);
CREATE INDEX idx_ask_questions_box ON ask_questions (box_id, created_at);
CREATE INDEX idx_ask_questions_created ON ask_questions (created_at);

CREATE TABLE ask_blocks (
  box_id       TEXT NOT NULL REFERENCES ask_boxes (id) ON DELETE CASCADE,
  sender_hash  TEXT NOT NULL,
  PRIMARY KEY (box_id, sender_hash)
);

CREATE TABLE ask_reports (
  question_id    TEXT NOT NULL REFERENCES ask_questions (id) ON DELETE CASCADE,
  reporter_hash  TEXT NOT NULL,
  PRIMARY KEY (question_id, reporter_hash)
);

CREATE TABLE ask_push_subs (
  box_id    TEXT NOT NULL REFERENCES ask_boxes (id) ON DELETE CASCADE,
  endpoint  TEXT NOT NULL,
  PRIMARY KEY (box_id, endpoint)
);
