-- Một câu được kèm cả ảnh lẫn ghi âm: data giữ ảnh (hoặc ghi âm nếu chỉ có ghi âm), audio giữ ghi âm khi có cả hai.
ALTER TABLE ask_questions ADD COLUMN audio BLOB;
ALTER TABLE ask_questions ADD COLUMN audio_type TEXT;
