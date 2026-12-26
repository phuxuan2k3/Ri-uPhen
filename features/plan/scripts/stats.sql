-- Chỉ tính kèo đang còn (kèo tự xóa 3 ngày sau giờ hẹn).
-- decided: đã chốt; answers_per_plan: số người trả lời mỗi kèo, không tính người tạo; remixes: kèo do kèo khác kéo theo
WITH p AS (
  SELECT *, picked_time IS NOT NULL OR close_at <= unixepoch() * 1000 AS decided,
    (SELECT COUNT(*) FROM plan_votes v WHERE v.plan_id = plan_plans.id AND v.token_hash <> plan_plans.owner_hash) AS answers
  FROM plan_plans
)
SELECT
  COUNT(*)                                              AS plans,
  ROUND(AVG(decided), 2)                                AS decided_rate,
  ROUND(AVG(decided AND answers > 0), 2)                AS decided_with_answers,
  ROUND(AVG(answers), 1)                                AS answers_per_plan,
  SUM(source_id IS NOT NULL)                            AS remixes
FROM p;
