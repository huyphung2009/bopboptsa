---
name: bopbop-tsa
description: Use when editing BopBop-TSA frontend, IRT visibility, Supabase migrations, question data, or PDF extraction pipeline.
---

# BopBop-TSA Project Skill

## Repository & deployment
- Root: `D:\bopbop-tsa\bopboptsa`; `main` deploys to `bopboptsa.vercel.app`.
- Before committing frontend changes, run `npm run build`; compile Python pipeline scripts with `python -m py_compile`.
- Keep changes and responses concise.

## Frontend and IRT
- Keep navigation links and the `Khởi điểm` badge on one line; use compact gaps, `whitespace-nowrap`, and truncate display names without clipping labels.
- Global visibility is `public.app_settings.hide_irt` (row `id = 1`); per-exam visibility is `public.exams.irt_release_mode`. Super Admin `kienphung15101981@gmail.com` always sees scores.
- When hidden, mask IRT scores on results, the homepage goal card, leaderboards, and attempt history. The Super Admin toggle states `Đang ẨN điểm IRT với học sinh` or `Đang HIỆN điểm IRT`.
- In the UI, format missing answers and blank slots in Vietnamese rather than displaying raw keys; filter spam/test messages from the homepage marquee.

## Question quality and interchange
- Every exported question must contain a real, nonempty `answer` and a nonempty `explanation`. Solve unanswered questions and verify the result before export; do not invent an answer. If it cannot be verified, exclude the question and report it for review.
- Explanations are concise, 3–4 lines, with valid LaTeX for mathematical notation. Escape backslashes correctly in JSON.
- Never export `CHUA_CO_DAP_AN` as an answer or placeholder.
- Every reading-comprehension question must contain its complete relevant `passage`; never export it without the passage.
- Exclude questions containing the font-error character `∎`; report them for review rather than exporting corrupted text.
- The Antigravity interchange contract is documented in `.agent-sync/TASK_ANTI.md`; distinguish that contract from the frontend's actual internal model.

## Supabase
- Store migrations in `supabase/migrations/`.
- Restrict Super Admin write policies to `lower(auth.jwt() ->> 'email') = 'kienphung15101981@gmail.com'`.

## PDF-to-JSON pipeline
- API configuration is in `scripts/pipeline/.env`: `CLUSTER_1_BASE_URL`, `CLUSTER_1_API_KEY`, `CLUSTER_1_MODEL`, and `CLUSTER_1_PROTOCOL` (`anthropic` or `openai`). Never commit secrets.
- Default to 1–2 workers and approximately 1.5 seconds between requests. Back off 5, 15, 30, then 60 seconds for HTTP 429/502/503/504 or timeouts.
- Assign sequential unique six-digit question IDs starting at `100000`.
- When MinerU fails and PyMuPDF is used, reconstruct broken math as valid LaTeX where supported by context; strip watermarks, headers and footers such as `LABSTUDY` and `Luyện Thi Đánh Giá Tư Duy TSA`. Separate solutions from question stems.
- Run `step3_solve.py` for missing answers; apply the question-quality rules above before exporting.
