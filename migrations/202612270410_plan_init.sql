CREATE TABLE plan_plans (
  id            TEXT PRIMARY KEY,
  owner_hash    TEXT NOT NULL,            -- SHA-256 của mã trên máy người tạo, không lưu mã gốc
  owner_name    TEXT NOT NULL,
  title         TEXT NOT NULL,
  times         TEXT NOT NULL,            -- JSON: các mốc giờ (epoch, mili giây), sớm trước
  places        TEXT NOT NULL,            -- JSON: các chỗ, theo thứ tự người tạo nhập
  close_at      INTEGER NOT NULL,         -- tới lúc này thì tự chốt (tính khi đọc)
  picked_time   INTEGER,                  -- người tạo tự chốt: vị trí trong times
  picked_place  INTEGER,                  -- vị trí trong places, trống là kèo không có chỗ
  source_id     TEXT,                     -- kèo đã dẫn người này tới đây (đo độ lan truyền)
  created_at    INTEGER NOT NULL,
  expires_at    INTEGER NOT NULL          -- muộn nhất tới lúc này là xóa
);
CREATE INDEX idx_plan_plans_expires ON plan_plans (expires_at);

CREATE TABLE plan_votes (
  id            INTEGER PRIMARY KEY,
  plan_id       TEXT NOT NULL REFERENCES plan_plans (id) ON DELETE CASCADE,
  token_hash    TEXT NOT NULL,            -- SHA-256 của mã trên máy người trả lời, để chỉ máy đó sửa được
  name          TEXT NOT NULL,
  answer        TEXT NOT NULL,            -- go, maybe, no
  times         TEXT NOT NULL,            -- JSON: vị trí các mốc đi được
  places        TEXT NOT NULL,
  reason        TEXT,                     -- lý do xù
  present       INTEGER,                  -- điểm danh: 1 có mặt, 0 xù, trống là chưa điểm danh
  created_at    INTEGER NOT NULL,
  updated_at    INTEGER NOT NULL,
  UNIQUE (plan_id, token_hash)            -- mỗi máy một phiếu
);

CREATE TABLE plan_push_subs (
  plan_id       TEXT NOT NULL REFERENCES plan_plans (id) ON DELETE CASCADE,
  endpoint      TEXT NOT NULL,            -- địa chỉ nhận thông báo do trình duyệt của người tạo cấp
  PRIMARY KEY (plan_id, endpoint)
);
