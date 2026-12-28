-- Sets every course's rating and review count from its actual student reviews,
-- or from the admin's own rating while it has none.
-- Runs on each boot (scripts/prestart.mjs) and changes only the rows that differ,
-- so sample figures, or reviews lost with a deleted account, never linger.
UPDATE "Course" c
SET rating = r.rating, reviews = r.reviews
FROM (
  SELECT c2.id, COALESCE(ROUND(AVG(v.rating), 2)::float8, c2."adminRating", 0) AS rating, COUNT(v.id)::int AS reviews
  FROM "Course" c2 LEFT JOIN "Review" v ON v."courseId" = c2.id
  GROUP BY c2.id
) r
WHERE r.id = c.id AND (c.rating, c.reviews) IS DISTINCT FROM (r.rating, r.reviews);
