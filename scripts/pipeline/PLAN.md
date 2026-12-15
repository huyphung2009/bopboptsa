# Pipeline PDF ? JSON v? badge ??p ?n AI

Tri?n khai t?i `bopboptsa` trong workspace hi?n t?i. Python 3.10+; dependency tr?c ti?p theo `requirements.txt`.

## C?u h?nh ?? d?

- Ngu?n key: `D:/bopbop-tsa/bopboptsa/.env`. Gemini key ???c ?nh x? sang `VISION_API_KEY`; adapter m?c ??nh Gemini OpenAI-compatible, model `gemini-2.5-flash`. C? th? ??i provider qua bi?n h? th?ng `VISION_BASE_URL`, `VISION_MODEL`.
- Input: `D:/bopbop-tsa/bopboptsa/pdf_inbox` (?? t?n t?i).
- Legacy: `D:/bopbop-tsa/bopboptsa/bank;D:/Json PARABOL`. D?u `;` ph?n c?ch nhi?u th? m?c.
- Output: `pipeline_output` trong repo workspace; public images: `public/pipeline` trong workspace.
- ?? d? 228 JSON, max_id=107486, ID ti?p theo=107487, kh?ng th?y tr?ng ID. M?i l?n ch?y t?nh l?i t? legacy, output v? checkpoint gi? ch?.
- Ch?a t?m th?y `MINERU_API_TOKEN`, `DEEPSEEK_BASE_URL`, `DEEPSEEK_API_KEY`: ?? tr?ng, kh?ng d?ng nh?m key provider kh?c. Model gi?i c? ??nh `deepseek-v4.1-flash-1017`; endpoint ng??i d?ng ?i?n ph?i h? tr? t?n n?y.
- `.env`, m?i tr??ng Python, output v? ?nh sinh ra ??u ???c gitignore. Kh?ng commit key.

## Module v? lu?ng ch?y

1. `step1_extract.py`: API MinerU upload/poll/download ZIP an to?n ho?c CLI `mineru -p ... -o ...`; Markdown LaTeX, crop ?nh, l?c d?ng r?c v? header/footer l?p theo trang PDF; DeepSeek c?u tr?c th?nh schema m?u, n?i passage, tr?ch official_answer c? tr?ch d?n nguy?n v?n t? t?i li?u. Thi?u c?u so v?i marker ho?c ph?n h?i b? c?t th? d?ng, kh?ng xu?t ?? thi?u ?m th?m.
2. `step2_redraw_images.py`: Vision ph?n lo?i CLEAN/CHART_WATERMARKED/COMPLEX_ILLUSTRATION. D? li?u t?a ?? c? c?u tr?c ???c v? b?ng matplotlib trong subprocess timeout 45s, 2 l?n retry; kh?ng th?c thi code t?y ? do AI tr?. ?nh ph?c t?p/l?i gi? crop g?c v? b?t needs_manual_check. ?nh v? l?i c?ng ch? duy?t ?? tr?nh tin nh?m d? li?u AI.
3. `step3_solve.py`: 5 worker, m?i c?u ??n ho?c nh?m passage m?t request, 3 l?n retry JSON/ki?u ??p ?n; checkpoint m?i 10 c?u v? cu?i ??. Official key gi? nguy?n d? AI t?nh kh?c; key_conflict=true v? computed answer n?m trong review. C?u kh?ng key d?ng ??p ?n/l?i gi?i AI. C?u l?i n?m trong checkpoint v? review ?? ch?y l?i.
4. `step4_validate.py`: ki?m tra root/section, ID, ??p ?n, metadata, passage, d?u dollar KaTeX, ?nh v?t l?, va ch?m legacy; ghi review_report.json. L?i c?u tr?c/??p ?n/?nh thi?u ch?n xu?t c? ??; c?nh b?o duy?t ?nh/key conflict v?n xu?t nh?ng c?n trong report.
5. `run_all.py`: kh?a writer, ch?y tu?n t? b?n b??c. Checkpoint theo SHA-256 PDF, ch?y l?i kh?ng g?i l?i b??c ?? ho?n t?t. ??i n?i dung PDF ???c coi l? ngu?n m?i.

## Schema

Gi? `exam_id`, `title`, `total_duration_minutes`, `sections`. M?i section gi? `section_id`, `section_name`, `duration_minutes`, `passages`, `questions`. C?u d?ng `question_id`, `passage_id`, `question_type`, `content`, c?c tr??ng t??ng ?ng single_choice/multiple_choice/true_false/drag_and_drop/short_answer nh? `tsa_sample_exam.json`.

- `images: [{url: string, is_redrawn: boolean, needs_manual_check: boolean}]`; kh?ng ?nh d?ng `[]`. URL `/pipeline/<id>_<index>.png` ho?c `_redrawn.png`; kh?ng l? ???ng d?n ? ??a trong JSON public.
- Official: `answer_meta={source:"official_key",is_ai_answer:false,badge_label:null,key_conflict:boolean}`.
- AI: `answer_meta={source:"ai_generated",is_ai_answer:true,badge_label:"??p ?n & l?i gi?i do AI bi?n so?n",key_conflict:false}`.
- True/false: correct_answer d?ng map trong checkpoint, ??ng b? xu?ng sub_items[*].correct_answer cho web.
- Metadata ???c gi? qua b? normalize JSON, b? chuy?n m?u v? ng?n h?ng; badge ch? xu?t hi?n khi is_ai_answer===true trong giao di?n ??p ?n/l?i gi?i.

## Quy t?c ID

Ch? l?y question-shaped record v?i `question_id` ho?c `id` l? s?/chu?i ??ng s?u ch? s?, kh?ng l?y ID options/passages ho?c b?c s? t? M01/R01/S01. max_id l? max s? nguy?n to?n b? th? m?c legacy/output v? checkpoint. C?p `f"{max_id+1:06d}"`, t?ng t?ng c?u; v??t 999999 th? d?ng. JSON h?ng d?ng scan. Gi? nguy?n ID c?. Ghi JSON nguy?n t?, gi? kh?a `.pipeline.lock` trong su?t run_all; n?u crash ki?m tra PID tr??c x?a kh?a c?.

## Ch?y v? migration

B?m ??p `CHAY_TU_DONG.bat`: t?o `.venv-pipeline`, bootstrap pip n?u thi?u, c?i requirements n?u thi?u import r?i ch?y b?n b??c. Token MinerU r?ng ch?n CLI local: c?n model/runtime MinerU ph? h?p m?y; c?i package kh?ng b?o ??m m? h?nh local ?? t?i ho?c c? GPU.

```bat
CHAY_TU_DONG.bat --check
CHAY_TU_DONG.bat --migrate-legacy
.venv-pipeline\Scripts\python.exe scripts\pipeline\step4_validate.py --migrate-legacy
.venv-pipeline\Scripts\python.exe -m unittest discover -s scripts/pipeline -p test_*.py -v
```

`--check` ch? d? c?u h?nh/ID, kh?ng g?i API. Migration offline kh?ng gi?i l?i v? kh?ng ghi ?? d? li?u ? D: xu?t b?n sao d??i `OUTPUT_JSON_DIR/migrated_legacy/<t?n th? m?c ngu?n>/`. B?n kh?ng c? ngu?n ch?ng minh ???c g?n m?c ??nh AI/unverified v? `_legacy_provenance_unknown=true`; kh?ng t? nh?n ??p ?n ch?nh th?c. Metadata s?n c? gi? nguy?n. Kh?ng nh?p ??ng th?i c? b?n ngu?n v? b?n migrated v?o ng?n h?ng v? ID gi? nguy?n.

Kh?ng t? ch?y x? l? to?n b? inbox ho?c migration v?o d? li?u th?t khi thi?u key. API MinerU/Gemini/DeepSeek c?n ki?m tra th?c t? sau khi ?i?n key; test t? ??ng d?ng mock ?? kh?ng t?n token. Tr?ch b?ng key v? gom passage d?a v?o model n?n v?n c?n ??c review_report tr??c ??a d? li?u v?o d?ng.
