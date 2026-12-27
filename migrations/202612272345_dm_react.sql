-- Cảm xúc trong DM: mỗi tin tối đa một của người gửi và một của người nhận.
ALTER TABLE dm_messages ADD COLUMN react_from INTEGER;
ALTER TABLE dm_messages ADD COLUMN react_to INTEGER;
