CREATE TABLE images (
  id          TEXT PRIMARY KEY,
  data        BLOB NOT NULL,              -- JPEG đã nén ở trình duyệt, tối đa 120 KB
  created_at  INTEGER NOT NULL
);
CREATE INDEX idx_images_created ON images (created_at);

-- Một ảnh có thể nằm ở nhiều quiz (nhân bản). Ảnh không còn quiz nào dùng thì bị dọn.
CREATE TABLE quiz_images (
  quiz_id     TEXT NOT NULL REFERENCES quizzes (id) ON DELETE CASCADE,
  image_id    TEXT NOT NULL,
  PRIMARY KEY (quiz_id, image_id)
);
CREATE INDEX idx_quiz_images_image ON quiz_images (image_id);
