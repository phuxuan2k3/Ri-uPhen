-- Ai được nhắc tên, để hiện cái chuông. Không lưu nội dung tin. Tin nhắn sống một ngày thì dòng này cũng vậy.
CREATE TABLE chat_mentions (
  room     TEXT NOT NULL,
  message  INTEGER NOT NULL,
  member   TEXT NOT NULL,      -- mã người trong phòng đó, không suy ngược ra máy
  by       TEXT NOT NULL,
  name     TEXT NOT NULL,      -- biệt danh người nhắc
  at       INTEGER NOT NULL,
  PRIMARY KEY (room, message, member)
) WITHOUT ROWID;
CREATE INDEX idx_chat_mentions_member ON chat_mentions (member, at);
