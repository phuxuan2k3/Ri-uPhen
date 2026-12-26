-- remix_per_quiz: mỗi quiz kéo về bao nhiêu quiz mới (>1 là đang tự lan)
SELECT
  (SELECT COUNT(*) FROM quizzes)                              AS quizzes,
  (SELECT COALESCE(SUM(views), 0) FROM quizzes)               AS opens,
  (SELECT COUNT(*) FROM attempts)                             AS finished,
  (SELECT COUNT(*) FROM quizzes WHERE source_id IS NOT NULL)  AS remixes,
  ROUND((SELECT COUNT(*) FROM quizzes WHERE source_id IS NOT NULL) * 1.0
        / MAX((SELECT COUNT(*) FROM quizzes), 1), 2)          AS remix_per_quiz;
