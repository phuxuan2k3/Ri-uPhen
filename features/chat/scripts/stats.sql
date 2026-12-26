-- rooms3: số phòng riêng có từ 3 người nhắn. back: số người quay lại một phòng vào ngày khác
SELECT day, key, n FROM chat_stats ORDER BY day DESC, key LIMIT 60;
