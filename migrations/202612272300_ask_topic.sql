-- Mỗi người mở được nhiều link hỏi, mỗi link một chủ đề (để trống cũng được).
ALTER TABLE ask_boxes ADD COLUMN topic TEXT NOT NULL DEFAULT '';
