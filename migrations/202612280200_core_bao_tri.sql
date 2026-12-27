-- App đang bảo trì: có dòng là đang tắt. Đổi ở trang /admin.
CREATE TABLE maintenance (app TEXT PRIMARY KEY, since INTEGER NOT NULL);
