-- Người báo xem được tiến độ. updated_at: lúc đổi trạng thái (0 là chưa đổi), told: trạng thái đã báo về máy.
ALTER TABLE bug_reports ADD COLUMN updated_at INTEGER NOT NULL DEFAULT 0;
ALTER TABLE bug_reports ADD COLUMN told TEXT NOT NULL DEFAULT 'moi';
ALTER TABLE bug_reports ADD COLUMN push_endpoint TEXT;
ALTER TABLE bug_reports ADD COLUMN push_origin TEXT;
