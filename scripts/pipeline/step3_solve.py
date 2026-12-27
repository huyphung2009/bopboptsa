"""Solve clean TSA questions in text-only batches of 10 (no heavy PDF/images).

Supports two modes:
1. Bank cleaning & solving mode (default CLI):
   - Reads `bank/toan.json`, `bank/doc_hieu.json`, `bank/khoa_hoc.json`
   - Optionally limits to the first N unique PDFs (`--limit N`)
   - Applies `clean_local` (watermark removal, rejection of `∎`, missing
     `DOC_HIEU` passage, empty drag-drop `options`, missing figures, plus
     local PDF answer-table mapping)
   - Groups remaining clean questions missing `answer` or `explanation` into
     text-only JSON batches of 10 and calls `chat_json` (no images/PDFs)
   - Enforces concise 3-4 line Vietnamese `explanation` with `$ ... $` LaTeX
   - Moves any question whose `answer` cannot be finalized to `bank_rejected/`
   - Writes passing questions to `bank_clean/`
2. Legacy `.work/step2` exam stage mode (`--legacy-stage` or `run(cfg)`).
"""
from __future__ import annotations

import argparse
import copy
import json
import re
import sys
import time
from collections import OrderedDict
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path

from common import (
    ROOT,
    chat_json,
    config,
    configured_clusters,
    meta,
    read,
    require,
    stage_files,
    write,
)
from clean_local import (
    build_pdf_index,
    check_rejection,
    clean_question_strings,
    map_pdf_answers,
)

BATCH_SIZE = 10
INVALID_ANSWERS = {"", "CHUA_CO_DAP_AN", "KHONG_XAC_DINH", "N/A", "NONE", "NULL"}


def valid_answer(q, value):
    kind = q.get('question_type')
    options = {o['id'] for o in q.get('options', [])}
    if kind == 'single_choice':
        return isinstance(value, str) and value in options
    if kind == 'multiple_choice':
        return isinstance(value, list) and bool(value) and all(isinstance(v, str) and v in options for v in value) and len(value) == len(set(value))
    if kind == 'true_false':
        return isinstance(value, dict) and set(value) == {s['id'] for s in q.get('sub_items', [])} and all(isinstance(v, bool) for v in value.values())
    if kind == 'drag_and_drop':
        blanks = set(re.findall(r'\[(blank_\w+)\]', q.get('content', '')))
        return isinstance(value, dict) and bool(value) and (not blanks or set(value) == blanks) and all(v in q.get('drag_pool', []) for v in value.values())
    return kind == 'short_answer' and isinstance(value, str) and bool(value.strip())


def normalized(value):
    if isinstance(value, list):
        return sorted(value)
    if isinstance(value, str):
        return value.strip().replace(',', '.')
    return value


def solve_group(group, passage, cfg):
    # common.chat_json uses the preferred healthy Claude/Codex cluster, with failover.
    payload = copy.deepcopy(group)
    for q in payload:
        q.pop('correct_answer', None)
        q.pop('explanation', None)
    prompt = '''Solve each question independently step by step before deciding final answer. Use the shared passage where applicable. Return {answers:[{question_id,reasoning,correct_answer,explanation}]}. reasoning and explanation are Vietnamese, show the derivation and final answer. For true_false correct_answer is {subitem_id:boolean}; multiple_choice array; drag_and_drop blank map; short_answer string. If official_answer exists, independently compute first, report your computed correct_answer even if different, then explanation must honestly discuss and prove the official key when possible; if key appears wrong explicitly explain disagreement, never invent proof. Keep LaTeX. INPUT: '''
    for attempt in range(4):
        try:
            response = chat_json(cfg, prompt + json.dumps({'passage': passage, 'questions': payload}, ensure_ascii=False), retries=4)
            answers = response['answers']
            by_id = {a['question_id']: a for a in answers}
            if len(answers) != len(group) or set(by_id) != {q['question_id'] for q in group}:
                raise ValueError('Incomplete group')
            result = []
            for original in group:
                q = copy.deepcopy(original)
                answer = by_id[q['question_id']]
                computed = answer['correct_answer']
                official = q.get('official_answer')
                if not valid_answer(q, computed) or (official is not None and not valid_answer(q, official)):
                    raise ValueError('Answer shape invalid')
                if not answer.get('reasoning') or not answer.get('explanation'):
                    raise ValueError('Missing derivation')
                q['correct_answer'] = official if official is not None else computed
                q['explanation'] = answer['explanation']
                q['answer_meta'] = meta(official is not None, official is not None and normalized(computed) != normalized(official))
                if q['answer_meta']['key_conflict']:
                    q['_computed_answer'] = computed
                if q['question_type'] == 'true_false':
                    for item in q['sub_items']:
                        item['correct_answer'] = q['correct_answer'][item['id']]
                if q['question_type'] == 'short_answer':
                    q['accepted_answers'] = [q['correct_answer']]
                result.append(q)
            return result
        except RuntimeError:
            raise
        except (ValueError, KeyError, TypeError):
            if attempt == 3:
                raise RuntimeError('Group failed JSON/answer validation after 3 retries') from None
            time.sleep(min(2 ** attempt, 8))


def run(cfg):
    if not configured_clusters():
        require(cfg, 'DEEPSEEK_BASE_URL', 'DEEPSEEK_API_KEY')
    for source in stage_files(cfg, 'step2'):
        dest = Path(cfg['OUTPUT_JSON_DIR']) / '.work' / 'step3' / source.name
        exam = read(dest) if dest.exists() else read(source)
        groups = []
        for sec in exam['sections']:
            grouped = {}
            for q in sec['questions']:
                if not q.get('answer_meta') or q.get('_solve_error'):
                    grouped.setdefault(q.get('passage_id') or q['question_id'], []).append(q)
            for key, group in grouped.items():
                passage = next((p for p in sec.get('passages', []) if p['passage_id'] == key), None)
                groups.append((group, passage))
        completed = 0
        with ThreadPoolExecutor(max_workers=2) as pool:
            jobs = {pool.submit(solve_group, group, passage, cfg): group for group, passage in groups}
            for future in as_completed(jobs):
                group = jobs[future]
                try:
                    solved = {q['question_id']: q for q in future.result()}
                    for q in group:
                        answer = solved[q['question_id']]
                        q.clear()
                        q.update(answer)
                        q.pop('_solve_error', None)
                except Exception:
                    for q in group:
                        q['_solve_error'] = 'API/JSON/answer validation failed; rerun to retry'
                for _ in group:
                    completed += 1
                    if completed % 10 == 0:
                        write(dest, exam)
        write(dest, exam)


# ---------------------------------------------------------------------------
# Text-only batch-10 solver for clean bank JSONs
# ---------------------------------------------------------------------------
def _base_pdf_name(source_pdf: str) -> str:
    return re.sub(r"\s*\([^)]*\)\s*$", "", source_pdf or "").strip()


def _has_valid_answer(ans) -> bool:
    if ans is None:
        return False
    if isinstance(ans, str):
        return ans.strip().upper() not in INVALID_ANSWERS
    if isinstance(ans, (list, dict)):
        return bool(ans)
    return True


def _get_explanation(q: dict) -> str:
    return (q.get("explanation") or q.get("solution") or "").strip()


def _clamp_explanation(text: str, max_lines: int = 4) -> str:
    lines = [ln.strip() for ln in (text or "").splitlines() if ln.strip()]
    if len(lines) <= max_lines:
        return "\n".join(lines)
    return "\n".join(lines[:max_lines])


def _compact_question_for_llm(q: dict, include_passage: bool = True) -> dict:
    """Build lightweight text-only payload (never includes images or PDF bytes)."""
    item = {
        "id": q["id"],
        "section": q.get("section") or q.get("subject") or "",
        "question_type": q.get("question_type") or q.get("type") or "",
        "content": q.get("content") or q.get("question") or "",
        "options": q.get("options") or [],
    }
    if _has_valid_answer(q.get("answer")):
        item["existing_answer"] = q["answer"]
    if include_passage:
        passage = (q.get("passage_text") or q.get("passage") or "").strip()
        if passage:
            item["passage"] = passage[:3500]
    return item


def solve_batch_10(batch: list[dict], cfg: dict) -> dict[int, dict]:
    """Send up to 10 clean text-only questions to the LLM and return {id: result}."""
    seen_passages: set[str] = set()
    payload = []
    for q in batch:
        pid = q.get("passage_id") or ""
        include_p = True
        if pid:
            if pid in seen_passages:
                include_p = False
            else:
                seen_passages.add(pid)
        item = _compact_question_for_llm(q, include_passage=include_p)
        if pid:
            item["passage_id"] = pid
        payload.append(item)

    prompt = (
        "Bạn là chuyên gia giải đề TSA (Toán, Đọc hiểu, Khoa học). "
        "Hãy giải chính xác từng câu hỏi trong mảng JSON dưới đây (dữ liệu thuần text, không có ảnh).\n"
        "Yêu cầu:\n"
        "1. Trả về JSON đúng cấu trúc: "
        '{"results": [{"id": <int>, "answer": <str|list|dict|null>, "explanation": "<string>"}]}.\n'
        "2. Nếu câu đã có `existing_answer`, hãy kiểm tra và giữ nguyên hoặc sửa nếu sai rõ ràng, rồi viết `explanation`.\n"
        "3. `answer`: Trắc nghiệm 1 đáp án -> \"A\"/\"B\"/\"C\"/\"D\"; "
        "Nhiều đáp án -> [\"A\", \"C\"]; Đúng/Sai 4 ý -> {\"a\": true, \"b\": false, ...}; "
        "Điền đáp án ngắn -> chuỗi số/từ ngắn; Kéo thả -> map hoặc chuỗi đáp án. "
        "Nếu câu thiếu dữ kiện hoặc không thể chốt đáp án chính xác, đặt \"answer\": null.\n"
        "4. `explanation`: Tiếng Việt, ngắn gọn tối đa 3-4 dòng, công thức toán/khoa học dùng LaTeX chuẩn `$ ... $`.\n\n"
        "INPUT:\n" + json.dumps(payload, ensure_ascii=False)
    )

    for attempt in range(3):
        try:
            resp = chat_json(cfg, prompt, image=None, retries=3)
            results = resp.get("results")
            if not isinstance(results, list):
                raise ValueError("Missing 'results' list")
            by_id = {}
            for r in results:
                if isinstance(r, dict) and "id" in r:
                    by_id[int(r["id"])] = r
            return by_id
        except Exception:
            if attempt == 2:
                raise
            time.sleep(2 ** attempt)
    return {}


def run_bank_pipeline(
    bank_dir: Path,
    out_dir: Path,
    rejected_dir: Path,
    pdf_dir: Path,
    public_dir: Path,
    files: list[str],
    limit_pdfs: int | None = None,
    workers: int = 2,
) -> None:
    cfg = config()
    if not configured_clusters():
        require(cfg, "DEEPSEEK_BASE_URL", "DEEPSEEK_API_KEY")

    pdf_index = build_pdf_index(pdf_dir)
    pdf_cache: dict[Path, dict] = {}

    # Load all requested bank files first to determine the first N PDFs consistently
    loaded: OrderedDict[str, list[dict]] = OrderedDict()
    allowed_pdfs: set[str] | None = None
    if limit_pdfs is not None and limit_pdfs > 0:
        ordered_pdfs: OrderedDict[str, None] = OrderedDict()
        for name in files:
            p = bank_dir / name
            if not p.is_file():
                continue
            items = read(p)
            loaded[name] = items
            for q in items:
                base = _base_pdf_name(q.get("source_pdf") or "")
                if base:
                    ordered_pdfs.setdefault(base, None)
                    if len(ordered_pdfs) >= limit_pdfs:
                        break
            if len(ordered_pdfs) >= limit_pdfs:
                break
        allowed_pdfs = set(ordered_pdfs.keys())
        print(f"[INFO] Limiting to first {len(allowed_pdfs)} PDFs: {sorted(allowed_pdfs)}", flush=True)

    for name in files:
        p = bank_dir / name
        if not p.is_file():
            print(f"[SKIP] Missing {p}")
            continue
        items = loaded.get(name) if name in loaded else read(p)
        if allowed_pdfs is not None:
            items = [q for q in items if _base_pdf_name(q.get("source_pdf") or "") in allowed_pdfs]

        clean_pool: list[dict] = []
        rejected: list[dict] = []
        need_solve: list[dict] = []

        for item in items:
            q, _ = clean_question_strings(item)
            reasons = check_rejection(q, name, public_dir)
            if reasons:
                rej = dict(q)
                rej["reject_reasons"] = reasons
                rejected.append(rej)
                continue

            map_pdf_answers(q, pdf_cache, pdf_index)
            if not _has_valid_answer(q.get("answer")) or not _get_explanation(q):
                need_solve.append(q)
            else:
                q["explanation"] = _clamp_explanation(_get_explanation(q))
                clean_pool.append(q)

        batches = [need_solve[i : i + BATCH_SIZE] for i in range(0, len(need_solve), BATCH_SIZE)]
        print(
            f"[{name}] filtered={len(items)} pre_clean={len(clean_pool)} "
            f"pre_rejected={len(rejected)} to_solve={len(need_solve)} batches={len(batches)}",
            flush=True,
        )

        solved_count = 0
        unsolved_count = 0
        if batches:
            with ThreadPoolExecutor(max_workers=max(1, min(workers, 2))) as pool:
                future_map = {pool.submit(solve_batch_10, b, cfg): b for b in batches}
                for idx, fut in enumerate(as_completed(future_map), 1):
                    batch = future_map[fut]
                    try:
                        by_id = fut.result()
                    except Exception as exc:
                        print(f"  [WARN] Batch failed ({exc}); rejecting {len(batch)} questions", flush=True)
                        by_id = {}

                    for q in batch:
                        res = by_id.get(int(q["id"]))
                        ans = res.get("answer") if res else None
                        if not _has_valid_answer(ans):
                            ans = q.get("answer") if _has_valid_answer(q.get("answer")) else None
                        expl = _clamp_explanation((res or {}).get("explanation") or _get_explanation(q))

                        if _has_valid_answer(ans) and expl:
                            q["answer"] = ans
                            q["explanation"] = expl
                            q["solution"] = expl
                            clean_pool.append(q)
                            solved_count += 1
                        else:
                            rej = dict(q)
                            rej["reject_reasons"] = ["unsolved_answer"]
                            rejected.append(rej)
                            unsolved_count += 1

                    if idx % 5 == 0:
                        write(out_dir / name, clean_pool)
                        write(rejected_dir / name, rejected)

        write(out_dir / name, clean_pool)
        write(rejected_dir / name, rejected)
        print(
            f"[DONE] {name}: clean={len(clean_pool)} (solved={solved_count}) "
            f"rejected={len(rejected)} (unsolved={unsolved_count}) -> {out_dir / name}",
            flush=True,
        )


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Solve clean TSA questions in text-only batches of 10.")
    parser.add_argument("--legacy-stage", action="store_true", help="Run legacy .work/step2 exam stage mode.")
    parser.add_argument("--bank-dir", type=Path, default=ROOT / "bank")
    parser.add_argument("--out-dir", type=Path, default=ROOT / "bank_clean")
    parser.add_argument("--rejected-dir", type=Path, default=ROOT / "bank_rejected")
    parser.add_argument("--pdf-dir", type=Path, default=ROOT / "pdf_inbox")
    parser.add_argument("--public-dir", type=Path, default=ROOT / "public")
    parser.add_argument("--files", nargs="+", default=["toan.json", "doc_hieu.json", "khoa_hoc.json"])
    parser.add_argument("--limit", type=int, default=None, help="Limit to first N unique PDFs.")
    parser.add_argument("--workers", type=int, default=2, help="Concurrent API workers (1-2).")
    args = parser.parse_args(argv)

    if args.legacy_stage:
        run(config())
        return 0

    run_bank_pipeline(
        bank_dir=args.bank_dir,
        out_dir=args.out_dir,
        rejected_dir=args.rejected_dir,
        pdf_dir=args.pdf_dir,
        public_dir=args.public_dir,
        files=args.files,
        limit_pdfs=args.limit,
        workers=args.workers,
    )
    return 0


if __name__ == '__main__':
    sys.exit(main())
