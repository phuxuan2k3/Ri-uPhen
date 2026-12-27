-- Nhắc trước giờ hẹn. reminded: giờ hẹn đã nhắc (đổi giờ thì tự nhắc lại).
-- token_hash trống là máy người tạo, có là máy của một người trả lời. origin: địa chỉ trang lúc đăng ký, để gửi từ việc chạy theo giờ.
ALTER TABLE plan_plans ADD COLUMN reminded INTEGER;
ALTER TABLE plan_push_subs ADD COLUMN token_hash TEXT;
ALTER TABLE plan_push_subs ADD COLUMN origin TEXT;
