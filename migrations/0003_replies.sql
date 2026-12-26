ALTER TABLE comments ADD COLUMN reply TEXT;          -- chủ quiz trả lời, chỉ người bình luận đọc được
ALTER TABLE comments ADD COLUMN replied_at INTEGER;
