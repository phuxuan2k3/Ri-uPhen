SELECT id, room, name, text, datetime(sent_at / 1000, 'unixepoch', '+7 hours') AS sent, reports, hidden, removed
FROM chat_reports ORDER BY reported_at DESC LIMIT 50;
