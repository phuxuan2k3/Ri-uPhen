SELECT q.id, q.owner_name, q.hidden, COUNT(*) AS reports, GROUP_CONCAT(DISTINCT r.reason) AS reasons, q.questions
FROM reports r JOIN quizzes q ON q.id = r.quiz_id
GROUP BY q.id ORDER BY q.hidden, reports DESC LIMIT 50;
