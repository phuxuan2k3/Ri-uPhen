-- Tên người tạo đặt cho bộ đố, để trống thì hiện tên loại bộ.
ALTER TABLE quizzes ADD COLUMN title TEXT NOT NULL DEFAULT '';
