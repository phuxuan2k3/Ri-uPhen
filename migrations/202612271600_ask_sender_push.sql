-- Người hỏi muốn được báo khi có trả lời. Chỉ giữ mã băm (riêng theo từng link) và địa chỉ gửi báo.
CREATE TABLE ask_sender_push (
  box_id       TEXT NOT NULL REFERENCES ask_boxes (id) ON DELETE CASCADE,
  sender_hash  TEXT NOT NULL,
  endpoint     TEXT NOT NULL,
  PRIMARY KEY (box_id, sender_hash, endpoint)
);
