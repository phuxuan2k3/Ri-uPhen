-- opened_by_2: nhóm có từ 2 máy mở link (không tính máy người tạo). claimed: nhóm từng có người bấm "Chuyển rồi"
SELECT
  COUNT(*)                        AS groups_alive,
  COALESCE(SUM(expenses <> '[]'), 0) AS with_expenses,
  COALESCE(SUM(opens >= 2), 0)    AS opened_by_2,
  COALESCE(SUM(claimed), 0)       AS claimed
FROM split_groups;
