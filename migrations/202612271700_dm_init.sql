-- Hồ sơ của một máy: biệt danh và ảnh đại diện. Dùng chung cho mọi app.
CREATE TABLE core_people (
  id          TEXT PRIMARY KEY,           -- mã công khai, ai thấy cũng được
  key_hash    TEXT NOT NULL UNIQUE,       -- SHA-256 của mã nằm trên máy
  name        TEXT NOT NULL,
  avatar      BLOB,
  avatar_rev  INTEGER NOT NULL DEFAULT 0, -- 0 là chưa có ảnh
  seen_at     INTEGER NOT NULL
) WITHOUT ROWID;

CREATE TABLE dm_messages (
  id          INTEGER PRIMARY KEY,
  from_id     TEXT NOT NULL,
  to_id       TEXT NOT NULL,
  text        TEXT NOT NULL,
  created_at  INTEGER NOT NULL
);
CREATE INDEX idx_dm_to ON dm_messages (to_id, created_at);
CREATE INDEX idx_dm_from ON dm_messages (from_id, created_at);

CREATE TABLE dm_blocks (
  owner_id    TEXT NOT NULL,
  blocked_id  TEXT NOT NULL,
  PRIMARY KEY (owner_id, blocked_id)
) WITHOUT ROWID;

CREATE TABLE dm_push_subs (
  person_id   TEXT NOT NULL,
  endpoint    TEXT NOT NULL,
  PRIMARY KEY (person_id, endpoint)
) WITHOUT ROWID;

ALTER TABLE quizzes ADD COLUMN owner_person TEXT;
ALTER TABLE attempts ADD COLUMN person TEXT;

-- Yêu cầu nhắn riêng giữa hai người. Người kia đồng ý (accepted_at) thì mới gửi tin được.
CREATE TABLE dm_links (
  low         TEXT NOT NULL,              -- mã nhỏ hơn trong hai người
  high        TEXT NOT NULL,
  asked_by    TEXT NOT NULL,
  created_at  INTEGER NOT NULL,
  accepted_at INTEGER,
  PRIMARY KEY (low, high)
) WITHOUT ROWID;
CREATE INDEX idx_dm_links_high ON dm_links (high);

ALTER TABLE plan_plans ADD COLUMN owner_person TEXT;
ALTER TABLE plan_votes ADD COLUMN person TEXT;
ALTER TABLE ask_boxes ADD COLUMN owner_person TEXT;

-- Máy nào đã nhận mình là ai trong một nhóm chia tiền
CREATE TABLE split_faces (
  group_id    TEXT NOT NULL REFERENCES split_groups (id) ON DELETE CASCADE,
  member      TEXT NOT NULL,
  person      TEXT NOT NULL,
  PRIMARY KEY (group_id, member)
) WITHOUT ROWID;
