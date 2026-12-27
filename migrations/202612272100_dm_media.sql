-- Ảnh và ghi âm trong DM. Tin có file thì text để trống, xóa cùng tin.
ALTER TABLE dm_messages ADD COLUMN media TEXT NOT NULL DEFAULT '';
ALTER TABLE dm_messages ADD COLUMN media_type TEXT;
ALTER TABLE dm_messages ADD COLUMN data BLOB;
