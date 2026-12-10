# Module test suite

`module_tests.sql` exercises announcements, polls, committees, quizzes,
elections and projects **as real users with RLS enforced** (it switches to the
`authenticated` role and sets `request.jwt.claims`). It runs inside the demo
set (University of Lagos — Class of 2008, demo.owner / demo.member), tags every
row it creates `ZZTEST`, and deletes them all at the end of the same block.

Run it in the Supabase SQL editor (or via the MCP `execute_sql` tool) and read
the final `select`. Every row should have `expect = got`.

Results on 2026-12-10 before `supabase/pending/0027_quiz_play_and_elections.sql`:
23/27 pass. The four failures are all fixed by that migration:

| # | Test | Expected | Got |
|---|------|----------|-----|
| 18 | Member can read the quiz answer key via API | 0 | 1 |
| 19 | Member writes own quiz score directly | blocked | ALLOWED |
| 21 | Member self-approves as election candidate | blocked | ALLOWED |
| 23 | Ballot puts President candidate under Treasurer | rejected | ACCEPTED |
