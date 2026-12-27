-- Một báo lỗi gửi kèm được tới 3 ảnh
ALTER TABLE bug_reports ADD COLUMN photo2 BLOB;
ALTER TABLE bug_reports ADD COLUMN photo3 BLOB;
