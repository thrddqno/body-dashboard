-- Replaces the Upper/Lower week from Sunday, January 3, 2027. Only adds routines and schedule rows: earlier days keep
-- what was planned for them, the old routines stay, and no workout is touched.

INSERT INTO routines (id, name, archived, content_json) VALUES
('00000000-0000-4000-8000-000000000006', 'FULL_BODY_1', FALSE, '{"type":"workout","title":"Full Body A","subtitle":"Full body strength","warmup":[],"exercises":[{"name":"Leg Press","sets":3,"reps":"8-12","rir":"1-3"},{"name":"Incline Dumbbell Press","sets":3,"reps":"8-12","rir":"1-3"},{"name":"Machine Row","sets":3,"reps":"8-12","rir":"1-3"},{"name":"Seated Leg Curl","sets":3,"reps":"8-12","rir":"1-3"},{"name":"Lateral Raise","sets":2,"reps":"8-12","rir":"1-3"}],"guardrails":["8-12 reps per set.","Keep 1-3 reps in reserve.","January 5-16, 2027: 2 sets per exercise."],"optional":[]}'),
('00000000-0000-4000-8000-000000000007', 'FULL_BODY_2', FALSE, '{"type":"workout","title":"Full Body B","subtitle":"Full body strength","warmup":[],"exercises":[{"name":"Hip Thrust Machine","sets":3,"reps":"8-12","rir":"1-3"},{"name":"Seated Machine Shoulder Press","sets":3,"reps":"8-12","rir":"1-3"},{"name":"Lat Pulldown","sets":3,"reps":"8-12","rir":"1-3"},{"name":"Seated Leg Curl","sets":2,"reps":"8-12","rir":"1-3"},{"name":"Rope Pressdown","sets":2,"reps":"8-12","rir":"1-3"}],"guardrails":["8-12 reps per set.","Keep 1-3 reps in reserve.","January 5-16, 2027: 2 sets per exercise."],"optional":[]}'),
('00000000-0000-4000-8000-000000000008', 'FULL_BODY_3', FALSE, '{"type":"workout","title":"Full Body C","subtitle":"Full body strength","warmup":[],"exercises":[{"name":"Supported Split Squat","sets":2,"reps":"8-12","rir":"1-3"},{"name":"Machine Chest Press","sets":3,"reps":"8-12","rir":"1-3"},{"name":"Chest-Supported Row","sets":3,"reps":"8-12","rir":"1-3"},{"name":"Reverse Pec Deck","sets":2,"reps":"8-12","rir":"1-3"},{"name":"Cable Curl","sets":2,"reps":"8-12","rir":"1-3"}],"guardrails":["8-12 reps per set.","Keep 1-3 reps in reserve.","January 5-16, 2027: 2 sets per exercise."],"optional":[]}'),
-- The same routines with 2 sets each, for January 5-16. Archived, so only the schedule below uses them.
('00000000-0000-4000-8000-000000000009', 'FULL_BODY_1', TRUE, '{"type":"workout","title":"Full Body A","subtitle":"Full body strength","warmup":[],"exercises":[{"name":"Leg Press","sets":2,"reps":"8-12","rir":"1-3"},{"name":"Incline Dumbbell Press","sets":2,"reps":"8-12","rir":"1-3"},{"name":"Machine Row","sets":2,"reps":"8-12","rir":"1-3"},{"name":"Seated Leg Curl","sets":2,"reps":"8-12","rir":"1-3"},{"name":"Lateral Raise","sets":2,"reps":"8-12","rir":"1-3"}],"guardrails":["8-12 reps per set.","Keep 1-3 reps in reserve.","January 5-16, 2027: 2 sets per exercise."],"optional":[]}'),
('00000000-0000-4000-8000-000000000010', 'FULL_BODY_2', TRUE, '{"type":"workout","title":"Full Body B","subtitle":"Full body strength","warmup":[],"exercises":[{"name":"Hip Thrust Machine","sets":2,"reps":"8-12","rir":"1-3"},{"name":"Seated Machine Shoulder Press","sets":2,"reps":"8-12","rir":"1-3"},{"name":"Lat Pulldown","sets":2,"reps":"8-12","rir":"1-3"},{"name":"Seated Leg Curl","sets":2,"reps":"8-12","rir":"1-3"},{"name":"Rope Pressdown","sets":2,"reps":"8-12","rir":"1-3"}],"guardrails":["8-12 reps per set.","Keep 1-3 reps in reserve.","January 5-16, 2027: 2 sets per exercise."],"optional":[]}'),
('00000000-0000-4000-8000-000000000011', 'FULL_BODY_3', TRUE, '{"type":"workout","title":"Full Body C","subtitle":"Full body strength","warmup":[],"exercises":[{"name":"Supported Split Squat","sets":2,"reps":"8-12","rir":"1-3"},{"name":"Machine Chest Press","sets":2,"reps":"8-12","rir":"1-3"},{"name":"Chest-Supported Row","sets":2,"reps":"8-12","rir":"1-3"},{"name":"Reverse Pec Deck","sets":2,"reps":"8-12","rir":"1-3"},{"name":"Cable Curl","sets":2,"reps":"8-12","rir":"1-3"}],"guardrails":["8-12 reps per set.","Keep 1-3 reps in reserve.","January 5-16, 2027: 2 sets per exercise."],"optional":[]}'),
('00000000-0000-4000-8000-000000000012', 'ACTIVE_RECOVERY', FALSE, '{"type":"workout","title":"Active Recovery","subtitle":"20-40 minute easy walk","warmup":[],"exercises":[],"guardrails":["Keep it easy. No lifting."],"optional":[]}');

-- A later change would otherwise win over this plan.
DELETE FROM schedule_changes WHERE starts_on >= DATE '2027-01-03';

INSERT INTO schedule_changes (day_of_week, starts_on, routine_id) VALUES
('MONDAY', DATE '2027-01-03', NULL),
('WEDNESDAY', DATE '2027-01-03', NULL),
('FRIDAY', DATE '2027-01-03', NULL),
('SUNDAY', DATE '2027-01-03', '00000000-0000-4000-8000-000000000012'),
('TUESDAY', DATE '2027-01-03', '00000000-0000-4000-8000-000000000009'),
('TUESDAY', DATE '2027-01-17', '00000000-0000-4000-8000-000000000006'),
('THURSDAY', DATE '2027-01-03', '00000000-0000-4000-8000-000000000010'),
('THURSDAY', DATE '2027-01-17', '00000000-0000-4000-8000-000000000007'),
('SATURDAY', DATE '2027-01-03', '00000000-0000-4000-8000-000000000011'),
('SATURDAY', DATE '2027-01-17', '00000000-0000-4000-8000-000000000008');
