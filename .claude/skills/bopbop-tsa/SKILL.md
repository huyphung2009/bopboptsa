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
- **Data hygiene v2 (enforced by `scripts/pipeline/validator.py` & `fix_bank_v2.py`)**:
  - Forbid ad/promo banner images (`width/height > 3.2`, red-background center banners like `SSSTUDY`/`LABSTUDY`/`AECK`/`HSAEDU`/`Tailieuchuan`) and drag-and-drop button image cutouts; `Keo_tha` questions must use a text `wordBank` whose entries match `answer`/`correctAnswer`.
  - Strip any `^[A-D]\.\s*` prefix from `options` so the UI never renders `A. A.`.
  - Normalize whitespace (`re.sub(r'\s+', ' ', s).strip()`) across `question`, `options`, `answer`, `wordBank`, and `statements`.
  - Reject questions referencing missing context/tables/experiments (`Bảng 2`, `Bảng 3`, `Hình 2`, `thí nghiệm 2`, `3 thí nghiệm`, `đoạn [`, `bài đọc`) when `passage` or `images` lacks them.
  - **SVG vector diagram redrawing**: Use `scripts/pipeline/detect_bad_crops.py` to detect clipped or text-contaminated math/science figure crops. Redraw clipped geometry, graphs, and variation tables as crisp vector SVGs in `public/diagrams/<id>.svg` with generous padding, zero PDF text/watermarks, and accurate labels/dashed hidden edges; visually verify before updating `images`/`image_url` in `public/tsa-math-bank.json`.
  - **Purge unneeded `TOAN` images**: Run `scripts/pipeline/audit_all_images.py`; `TOAN` questions whose prompt lacks figure keywords (`hình vẽ`, `đồ thị`, `bảng biến thiên`, `biểu đồ`, `sơ đồ`, etc.) must not carry `image`/`image_url`/`images` (enforced by `validator.py`).
  - **Cluster & passage integrity**: NEVER backfill/borrow `passage` or `image` by PDF filename; forbid duplicate paths in `images`; require standardized `passage_id` (`DH_XX`/`KH_XX`) for every `DOC_HIEU` and `KHOA_HOC` item; generate mixed exams by picking whole `passage_id` clusters (4–7 items for `KHOA_HOC`, 6–10 items for `DOC_HIEU`), keeping cluster questions contiguous and skipping 1–2 item stubs when full clusters exist.
- **TSA Exam Room UI Standards**:
  - Auto-enable resizable Split-Screen (`~52%` left / `~48%` right, draggable `35%–65%` on desktop `>= 1024px`, stacked vertically `< 1024px`) for `KHOA_HOC` and `DOC_HIEU` whenever `passage` or `images` is present; move all passage text + figures/tables to the left pane (`Ngữ liệu & Hình ảnh` with lightbox zoom) without duplicating them on the right pane, and collapse the Question Palette into a toggleable Drawer. Keep `TOAN` in 1-column layout + right Question Palette.
  - Standardize 4 TSA answer types: single/multi-choice (strip `A.`/`B.`/`C.`/`D.` prefixes), inline `___` short-answer input (trim, collapse spaces, case-insensitive), top `wordBank` tray drag-and-drop (`Keo_tha`), and 2-column Đúng/Sai radio table.
  - Hide `[ID: xxxxxx]` and `[M1]/[M2]/[M3]` from student views (show small `ID:` only in QTV Test Mode toolbar).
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
