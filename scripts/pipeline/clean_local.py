"""Local deterministic cleaner for TSA question banks (no AI calls).

1. Strips watermarks (LABSTUDY, ssstudy.vn, Classin, THẤT BẠI trong chuẩn bị...)
   from all text fields using regex.
2. Moves corrupted/incomplete questions to `bank_rejected/`:
   - Font error character `∎`
   - `DOC_HIEU` questions missing `passage` / `passage_text`
   - Drag-drop (`Keo_tha` / `drag_drop`) questions with empty `options`
   - Questions missing required figures (broken local path or explicit figure
     reference with empty `figures`)
3. Extracts answer tables and solutions from the tail / key blocks of source
   PDFs using regex and maps them into questions missing `answer` / `solution`.
"""
from __future__ import annotations

import argparse
import json
import re
import sys
from pathlib import Path
from typing import Any

import pymupdf

ROOT = Path(__file__).resolve().parents[2]

# ---------------------------------------------------------------------------
# 1. Watermark regex patterns
# ---------------------------------------------------------------------------
WATERMARK_PATTERNS: tuple[re.Pattern[str], ...] = (
    # LABSTUDY full header/footer and variants
    re.compile(
        r"(?:TSA\s*\d{4}\s*)?Luyện\s+Thi\s+Đánh\s+Giá\s+Tư\s+Duy\s+TSA"
        r"(?:\s*\d+\s*Trang)?(?:\s*Hệ\s+Thống\s+LABSTUDY)?"
        r"(?:\s*Làm\s+chủ\s+tri\s+thức\s+bứt\s+phá\s+tư\s+duy)?",
        re.IGNORECASE,
    ),
    re.compile(
        r"(?:Làm\s+chủ\s+tri\s+thức\s+bứt\s+phá\s+tư\s+duy\s*)?"
        r"(?:\d+\s*Trang\s*)?Hệ\s+Thống\s+LABSTUDY"
        r"(?:\s*Làm\s+chủ\s+tri\s+thức\s+bứt\s+phá\s+tư\s+duy)?",
        re.IGNORECASE,
    ),
    re.compile(r"\b(?:Hệ\s+Thống\s+)?LABSTUDY(?:\.vn)?\b", re.IGNORECASE),
    # Classin / ssstudy.vn full banner and partial variants
    re.compile(
        r"(?:(?:TƯ\s+DUY\s+)?ĐẠI\s+HỌC\s+BÁCH\s+KHOA\s+HÀ\s+NỘI\s*\(TSA\)\s*)?"
        r"Học\s+tương\s+tác\s+S-REAL\s+trên\s+Classin\s*"
        r"Xem\s+lại\s+bài\s+giảng\s+và\s+làm\s+bài\s+tập\s+trên\s+ssstudy\.vn"
        r"(?:\s*TSA)?(?:\s*Trên\s+bước\s+đường\s+thành\s+công,\s*không\s+có\s+"
        r"(?:dấu|bước)\s+chân\s+của\s+(?:kẻ|những\s+con\s+người)\s+lười\s+biếng\.?)?",
        re.IGNORECASE,
    ),
    re.compile(r"Học\s+tương\s+tác\s+S-REAL\s+trên\s+Classin", re.IGNORECASE),
    re.compile(
        r"Xem\s+lại\s+bài\s+giảng\s+và\s+làm\s+bài\s+tập\s+trên\s+ssstudy\.vn",
        re.IGNORECASE,
    ),
    re.compile(
        r"Trên\s+bước\s+đường\s+thành\s+công,\s*không\s+có\s+(?:dấu|bước)\s+chân\s+"
        r"của\s+(?:kẻ|những\s+con\s+người)\s+lười\s+biếng\.?",
        re.IGNORECASE,
    ),
    re.compile(r"\bssstudy\.vn\b", re.IGNORECASE),
    re.compile(r"\bClassin\b", re.IGNORECASE),
    # BEDU / motivation footer watermark
    re.compile(
        r"THẤT\s+BẠI\s+trong\s+chuẩn\s+bị\s+là\s+chuẩn\s+bị\s+cho\s+một\s+THẤT\s+BẠI\.?",
        re.IGNORECASE,
    ),
    re.compile(r"THẤT\s+BẠI\s+trong\s+chuẩn\s+bị[^\n]*", re.IGNORECASE),
    re.compile(
        r"Khóa\s+học\s+chỉ\s+dành\s+cho\s+học\s+sinh\s+có\s+MỤC\s+TIÊU[^\n]*",
        re.IGNORECASE,
    ),
    # Extra watermarks & tags requested
    re.compile(r"KHÓA\s*H\s*ỌC\s*:?", re.IGNORECASE),
    re.compile(r"KHÓA\s+LUYỆN\s+THI", re.IGNORECASE),
    re.compile(
        r"ÔN\s+THI\s+ĐÁNH\s+GIÁ\s+TƯ\s+DUY(?:\s*ĐH\s*BK\s*HN(?:\s*\d{4})?)?",
        re.IGNORECASE,
    ),
    re.compile(r"ĐH\s*BK\s*HN(?:\s*\d{4})?", re.IGNORECASE),
    re.compile(r"[\[(]\s*[DB]edu\s*[-–—]\s*TSA\s*\d*\s*[\])]", re.IGNORECASE),
)

BROKEN_FONT_RE = re.compile(
    r"\u220e|[\uE000-\uF8FF]|\|\|\s*\|\||\{\s*\}"
)
DISJOINT_MATH_RE = re.compile(
    r"(?:^|\s)(?:[A-Za-z0-9+\-*/=()]|\{\})(?:\s+(?:[A-Za-z0-9+\-*/=()]|\{\})){5,}(?=\s|$)"
)
LEAKED_SOL_RE = re.compile(
    r"(Đáp\s+án\s+đúng\s+là|Phương\s+pháp\s+giải|Lời\s+giải(?:\s+chi\s+tiết)?|Hướng\s+dẫn\s+giải)",
    re.IGNORECASE,
)
VALID_START_RE = re.compile(r"^[A-ZÀ-ỸĐ0-9$\(\[\{\"'“‘]")
JUNK_ANSWER_RE = re.compile(r"Kéo\s+biểu\s+thức|\[Dedu|Chọn\s+đáp\s+án", re.IGNORECASE)
LEAKED_JUNK_SNIPPET_RE = re.compile(
    r"(?:Đáp\s+án\s+|ĐÁNH\s+GIÁ\s+Đúng\s+hay\s+Sai|o\s+Đúng\s*\|\s*Sai|\|\s*A\.\s*Đúng\s*\|\s*B\.\s*Sai)",
    re.IGNORECASE,
)
CAU_PREFIX_RE = re.compile(r"^\s*Câu\s+\d+\s*[:.]\s*", re.IGNORECASE)
NON_MATH_READING_RE = re.compile(
    r"(?:Theo\s+đoạn|đoạn\s*\[|nhân\s+vật|tác\s+giả|văn\s+bản|bài\s+đọc|tác\s+phẩm|ý\s+chính|bài\s+báo|văn\s+học|xã\s+hội)",
    re.IGNORECASE,
)
NON_MATH_SCIENCE_RE = re.compile(
    r"(?:dung\s+dịch|bão\s+hòa|chất\s+tan|hòa\s+tan|\bNaCl\b|muối\s+ăn|phản\s+ứng|nguyên\s+tử|phân\s+tử|tế\s+bào|điện\s+trở|enzim|quang\s+hợp|khí\s+hậu|sinh\s+vật|\bđất\b|\bGPT-4\b)",
    re.IGNORECASE,
)
MATH_SIGNAL_RE = re.compile(
    r"(?:\$|hàm\s+số|phương\s+trình|bất\s+phương\s+trình|tích\s+phân|nguyên\s+hàm|đạo\s+hàm|giới\s+hạn|\blim\b|xác\s+suất|tổ\s+hợp|tam\s+giác|\bhình\b|vectơ|tọa\s+độ|mặt\s+phẳng|đường\s+thẳng|số\s+nguyên|nghiệm|diện\s+tích|thể\s+tích|cấp\s+số|\blog\b|\bsin\b|\bcos\b|tập\s+hợp|chia\s+hết|số\s+phức|\d+\s*[+\-*/^=]\s*\d+)",
    re.IGNORECASE,
)
DOTS_ONLY_ANSWER_RE = re.compile(r"^\s*[.\-_…\s]+\s*$")
MATH_OR_NUM_ANSWER_RE = re.compile(r"[0-9$\\+\-*/^=()\[\]π]|^(?:[ABCD]|Đúng|Sai)$", re.IGNORECASE)
TF_ANSWER_PATTERN_RE = re.compile(r"\ba\)\s*(?:Đúng|Sai)\b", re.IGNORECASE)

MISSING_FIG_REF_RE = re.compile(
    r"(?:Hình\s+\d+|"
    r"như\s+hình\s+(?:vẽ\s+)?(?:bên|dưới|sau)?|"
    r"hình\s+vẽ\s+(?:bên|dưới|sau)|"
    r"đồ\s+thị\s+(?:bên|dưới|sau)|"
    r"bảng\s+biến\s+thiên\s+(?:bên|dưới|sau)|"
    r"sơ\s+đồ\s+(?:bên|dưới|sau)|"
    r"biểu\s+đồ\s+(?:bên|dưới|sau)|"
    r"hình\s+bên(?:\s+dưới)?)",
    re.IGNORECASE,
)

INLINE_IMAGE_RE = re.compile(r"!\[[^\]]*\]\([^)]+\)|<svg\b|<img\b", re.IGNORECASE)


def strip_watermarks(text: str) -> str:
    """Remove known watermarks and normalize leftover whitespace."""
    cleaned = text
    for pat in WATERMARK_PATTERNS:
        cleaned = pat.sub(" ", cleaned)
    if cleaned != text:
        cleaned = re.sub(r"[ \t]{2,}", " ", cleaned)
        cleaned = re.sub(r" *\n *", "\n", cleaned)
        cleaned = re.sub(r"\n{3,}", "\n\n", cleaned)
        cleaned = cleaned.strip()
    return cleaned


def clean_question_strings(obj: Any) -> tuple[Any, bool]:
    """Recursively strip watermarks from string values in a question dict."""
    if isinstance(obj, str):
        cleaned = strip_watermarks(obj)
        return cleaned, cleaned != obj
    if isinstance(obj, list):
        changed = False
        out = []
        for item in obj:
            new_item, item_changed = clean_question_strings(item)
            out.append(new_item)
            changed = changed or item_changed
        return out, changed
    if isinstance(obj, dict):
        changed = False
        out = {}
        for k, v in obj.items():
            if k in {"source_pdf", "id", "section", "subject", "question_type", "type"}:
                out[k] = v
                continue
            new_v, v_changed = clean_question_strings(v)
            out[k] = new_v
            changed = changed or v_changed
        return out, changed
    return obj, False


# ---------------------------------------------------------------------------
# 2. Rejection checks
# ---------------------------------------------------------------------------
def iter_strings(value: Any):
    if isinstance(value, str):
        yield value
    elif isinstance(value, list):
        for item in value:
            yield from iter_strings(item)
    elif isinstance(value, dict):
        for k, v in value.items():
            if not str(k).startswith("_"):
                yield from iter_strings(v)


def has_broken_math_font(text: str) -> bool:
    if not text:
        return False
    return bool(BROKEN_FONT_RE.search(text) or DISJOINT_MATH_RE.search(text))


def split_leaked_solution(q: dict[str, Any]) -> bool:
    """Try splitting leaked answer/solution from stem into explanation/solution.
    Returns False if leaked marker exists and cannot be cleanly separated.
    """
    field = "prompt" if "prompt" in q else ("content" if "content" in q else "question")
    stem = CAU_PREFIX_RE.sub("", (q.get(field) or "").strip()).strip()
    q[field] = stem

    sec = (q.get("section") or q.get("subject") or "").upper()
    if sec == "TOAN":
        has_passage = bool((q.get("passage_text") or q.get("passage") or q.get("group_content") or "").strip())
        if NON_MATH_READING_RE.search(stem):
            new_sec = "DOC_HIEU" if has_passage else "TOAN"
            if new_sec != "TOAN":
                if "section" in q:
                    q["section"] = new_sec
                if "subject" in q:
                    q["subject"] = new_sec
        elif NON_MATH_SCIENCE_RE.search(stem) and not MATH_SIGNAL_RE.search(stem):
            if "section" in q:
                q["section"] = "KHOA_HOC"
            if "subject" in q:
                q["subject"] = "KHOA_HOC"

    m = LEAKED_SOL_RE.search(stem)
    if not m:
        return True

    before = stem[: m.start()].strip()
    after = strip_watermarks(stem[m.end() :]).lstrip(" :.-\n\t").strip()
    if m.group(1).lower().startswith("đáp án đúng là"):
        return False
    if len(before) < 15 or len(after) < 12 or has_broken_math_font(after):
        return False

    q[field] = before
    if "prompt" in q:
        if not (q.get("explanation") or "").strip():
            q["explanation"] = after
    else:
        if not (q.get("solution") or "").strip():
            q["solution"] = after
    return True


def check_rejection(q: dict[str, Any], filename: str, public_dir: Path) -> list[str]:
    """Return list of rejection reason codes; empty list means keep."""
    reasons: list[str] = []

    if any(has_broken_math_font(s) for s in iter_strings(q)):
        reasons.append("broken_math_font")

    if any(LEAKED_JUNK_SNIPPET_RE.search(s) for s in iter_strings(q)):
        reasons.append("leaked_answer_or_eval_snippet")

    stem = (q.get("prompt") or q.get("content") or q.get("question") or "").strip()
    if len(stem) < 15 or not VALID_START_RE.match(stem):
        reasons.append("truncated_or_invalid_prompt")

    if LEAKED_SOL_RE.search(stem):
        reasons.append("leaked_answer_or_solution")

    section = (q.get("section") or q.get("subject") or "").upper()
    if section == "TOAN":
        if NON_MATH_READING_RE.search(stem) or NON_MATH_SCIENCE_RE.search(stem) or not MATH_SIGNAL_RE.search(stem):
            reasons.append("misclassified_non_math_subject")

    if section == "DOC_HIEU" or filename == "doc_hieu.json":
        passage = (q.get("passage_text") or q.get("passage") or q.get("group_content") or "").strip()
        if not passage:
            reasons.append("doc_hieu_missing_passage")

    qtype = q.get("question_type") or q.get("type") or ""
    if qtype in {"Keo_tha", "drag_drop"}:
        opts = q.get("options") or q.get("wordBank")
        if not opts:
            reasons.append("drag_drop_empty_options")

    ans = q.get("correctAnswer") if "correctAnswer" in q else q.get("answer")
    if isinstance(ans, str):
        ans_s = ans.strip()
        if (
            not ans_s
            or DOTS_ONLY_ANSWER_RE.match(ans_s)
            or ans_s in {"CHUA_CO_DAP_AN", "CHƯA CÓ ĐÁP ÁN GỐC"}
            or len(ans_s) > 100
            or JUNK_ANSWER_RE.search(ans_s)
        ):
            reasons.append("junk_or_invalid_answer")
        elif section == "TOAN" and not MATH_OR_NUM_ANSWER_RE.search(ans_s):
            reasons.append("junk_prose_answer_in_math")
        elif qtype in {"Dien_dap_an_ngan", "short_answer", "Trac_nghiem_1_dap_an", "single_choice"} and len(ans_s) > 40:
            reasons.append("answer_too_long")
        elif ans_s.upper() in {"A", "B", "C", "D"}:
            opts = q.get("options") or []
            if len(opts) < 4:
                reasons.append("single_choice_missing_4_options")
    elif ans is None or (isinstance(ans, (list, dict)) and len(ans) == 0):
        if filename == "tsa-math-bank.json":
            reasons.append("junk_or_invalid_answer")

    is_tf = qtype in {"Dung_Sai_4_y", "true_false"} or (
        isinstance(ans, str) and bool(TF_ANSWER_PATTERN_RE.search(ans))
    )
    if is_tf:
        stmts = q.get("statements") or q.get("sub_items") or []
        stmt_ids = {str(s.get("id", "")).strip().lower() for s in stmts if isinstance(s, dict)}
        if len(stmts) < 4 or not {"a", "b", "c", "d"}.issubset(stmt_ids):
            reasons.append("true_false_missing_4_statements")
        if isinstance(ans, str) and len(ans.strip()) > 40:
            reasons.append("true_false_answer_too_long")

    # Missing figure check: broken local file path OR explicit figure reference with no figures
    figs = q.get("figures")
    if not figs:
        figs = q.get("images") or q.get("group_images")
    if not figs and q.get("image_url"):
        figs = [q["image_url"]]
    figs = figs or []

    if figs:
        for fig in figs:
            url = fig.get("url", "") if isinstance(fig, dict) else str(fig)
            if url.startswith("/") and not url.startswith("//"):
                target = (public_dir / url.lstrip("/")).resolve()
                if not target.is_file():
                    reasons.append(f"missing_figure_file:{url}")
                    break
    else:
        combined = f"{stem}\n{q.get('passage_text') or q.get('passage') or q.get('group_content') or ''}"
        if MISSING_FIG_REF_RE.search(combined) and not INLINE_IMAGE_RE.search(combined):
            reasons.append("missing_figure_reference")

    return reasons


# ---------------------------------------------------------------------------
# 3. PDF answer-table & solution extraction + mapping
# ---------------------------------------------------------------------------
def _norm_text(text: str) -> str:
    text = strip_watermarks(text or "").lower()
    text = re.sub(r"\\[a-z]+|\$+", " ", text)
    text = re.sub(r"[^\w\s]", " ", text)
    return re.sub(r"\s+", " ", text).strip()


def _token_set(text: str) -> frozenset[str]:
    return frozenset(_norm_text(text).split()[:25])


def _token_overlap_sets(ta: frozenset[str], tb: frozenset[str]) -> float:
    if not ta or not tb:
        return 0.0
    return len(ta & tb) / min(len(ta), len(tb))


def build_pdf_index(pdf_dir: Path) -> dict[str, Path]:
    index: dict[str, Path] = {}
    if not pdf_dir.is_dir():
        return index
    for p in sorted(pdf_dir.rglob("*.pdf")):
        index.setdefault(p.name.lower(), p)
    return index


def resolve_pdf_path(source_pdf: str, pdf_index: dict[str, Path]) -> Path | None:
    if not source_pdf:
        return None
    # Strip trailing parenthetical suffixes like " (Đề 01)"
    clean_src = re.sub(r"\s*\([^)]*\)\s*$", "", source_pdf).strip()
    candidate = ROOT / clean_src
    if candidate.is_file():
        return candidate
    name = Path(clean_src).name.lower()
    return pdf_index.get(name)


def _parse_tail_answer_table(tail_text: str) -> dict[int, str]:
    """Parse summary answer tables like `1. A`, `Câu 1: 42`, or 2-line columns."""
    answers: dict[int, str] = {}
    # Match explicit `Bảng Đáp Án` / `Đáp Án.` section if present
    m_head = re.search(r"(?:bảng\s+)?đáp\s+án\b", tail_text, re.IGNORECASE)
    region = tail_text[m_head.start():] if m_head else tail_text

    # Pattern 1: inline `1. A` / `Câu 1: 16419` / `22. a. Sai b. Sai`
    for m in re.finditer(
        r"(?:^|\n|\s)(?:Câu\s+)?(\d{1,3})\s*[.:]\s*([^\n]+)",
        region,
        re.IGNORECASE,
    ):
        num = int(m.group(1))
        val = m.group(2).strip()
        if 1 <= num <= 200 and val and not re.match(r"^(?:Đáp\s+Án|Câu)\b", val, re.I):
            answers.setdefault(num, val)

    # Pattern 2: columnar table (`1 \n C \n 21 \n 117`)
    lines = [ln.strip() for ln in region.splitlines() if ln.strip()]
    i = 0
    while i + 1 < len(lines):
        if re.fullmatch(r"\d{1,3}", lines[i]):
            num = int(lines[i])
            nxt = lines[i + 1]
            if (
                1 <= num <= 200
                and num not in answers
                and not re.fullmatch(r"(?:Câu|Đáp\s+Án)", nxt, re.I)
                and len(nxt) <= 120
            ):
                answers[num] = nxt
                i += 2
                continue
        i += 1
    return answers


def _parse_question_blocks(full_text: str) -> list[dict[str, Any]]:
    """Extract `Câu N.` blocks along with inline `Đáp án` and `Lời giải` if present."""
    blocks: list[dict[str, Any]] = []
    headers = list(re.finditer(r"(?:^|\n)\s*Câu\s+(\d{1,3})\s*[.:]", full_text))
    for idx, m in enumerate(headers):
        num = int(m.group(1))
        start = m.end()
        end = headers[idx + 1].start() if idx + 1 < len(headers) else len(full_text)
        body = full_text[start:end]

        # Stem ends before Đáp án / Lời giải / Hướng dẫn giải
        stem = re.split(
            r"\n\s*(?:Đáp\s+án|Phương\s+pháp\s+giải|Lời\s+giải|Hướng\s+dẫn\s+giải)\b",
            body,
            maxsplit=1,
            flags=re.IGNORECASE,
        )[0]

        ans = ""
        m_exact = re.search(r'Đáp\s+án\s+đúng\s+là\s+"([^"]+)"', body, re.IGNORECASE)
        if m_exact:
            ans = m_exact.group(1).strip()
        else:
            m_ans = re.search(
                r"\n\s*Đáp\s+án(?:\s+đúng)?\s*[:.]?\s*([^\n]+)",
                body,
                re.IGNORECASE,
            )
            if m_ans:
                cand = m_ans.group(1).strip()
                if cand and not cand.startswith("") and not cand.startswith(""):
                    ans = cand
            if not ans:
                checked = re.findall(r"[]\s*([^\n]+)", body)
                if checked:
                    ans = "; ".join(c.strip() for c in checked)

        sol = ""
        m_sol = re.search(
            r"\n\s*(?:Lời\s+giải|Hướng\s+dẫn\s+giải)\s*[:.]?\s*(.*)",
            body,
            re.IGNORECASE | re.DOTALL,
        )
        if m_sol:
            sol = strip_watermarks(m_sol.group(1)).strip()

        blocks.append(
            {
                "num": str(num),
                "tokens": _token_set(stem[:400]),
                "answer": ans,
                "solution": sol,
            }
        )
    return blocks


def extract_pdf_keys(pdf_path: Path) -> dict[str, Any]:
    """Parse a PDF once into question stem blocks and tail answer table."""
    doc = pymupdf.open(pdf_path)
    try:
        pages = [doc[i].get_text("text") for i in range(len(doc))]
    finally:
        doc.close()

    full_text = "\n".join(pages)
    tail_pages = "\n".join(pages[max(0, len(pages) - 4) :])
    tail_answers = _parse_tail_answer_table(tail_pages)
    has_inline_keys = bool(
        re.search(r"(?:Đáp\s+án|Lời\s+giải|Hướng\s+dẫn\s+giải|[])", full_text, re.IGNORECASE)
    )
    if not tail_answers and not has_inline_keys:
        return {"tail_answers": {}, "blocks": []}
    blocks = _parse_question_blocks(full_text)
    return {"tail_answers": tail_answers, "blocks": blocks}


def map_pdf_answers(
    q: dict[str, Any],
    pdf_cache: dict[Path, dict[str, Any]],
    pdf_index: dict[str, Path],
) -> tuple[bool, bool]:
    """Map missing answer/solution from source PDF. Returns (ans_added, sol_added)."""
    needs_ans = not q.get("answer") or q.get("answer") == "CHUA_CO_DAP_AN"
    needs_sol = not (q.get("solution") or "").strip()
    if not needs_ans and not needs_sol:
        return False, False

    pdf_path = resolve_pdf_path(q.get("source_pdf") or "", pdf_index)
    if pdf_path is None:
        return False, False

    if pdf_path not in pdf_cache:
        pdf_cache[pdf_path] = extract_pdf_keys(pdf_path)
    parsed = pdf_cache[pdf_path]
    if not parsed["blocks"]:
        return False, False

    q_tokens = _token_set((q.get("content") or "")[:400])
    if not q_tokens:
        return False, False

    best_block = None
    best_score = 0.0
    for blk in parsed["blocks"]:
        score = _token_overlap_sets(q_tokens, blk["tokens"])
        if score > best_score:
            best_score = score
            best_block = blk

    if best_block is None or best_score < 0.65:
        return False, False

    ans_added = False
    sol_added = False
    if needs_ans:
        ans = best_block["answer"] or parsed["tail_answers"].get(int(best_block["num"]), "")
        if ans:
            q["answer"] = ans
            ans_added = True
    if needs_sol and best_block["solution"]:
        q["solution"] = best_block["solution"]
        sol_added = True

    return ans_added, sol_added


# ---------------------------------------------------------------------------
# Atomic JSON IO
# ---------------------------------------------------------------------------
def read_json(path: Path) -> Any:
    return json.loads(path.read_text(encoding="utf-8-sig"))


def write_json(path: Path, data: Any) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(path.suffix + ".tmp")
    tmp.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")
    tmp.replace(path)


def process_file(
    bank_path: Path,
    rejected_path: Path,
    public_dir: Path,
    pdf_index: dict[str, Path],
    pdf_cache: dict[Path, dict[str, Any]],
    *,
    skip_pdf: bool = False,
    dry_run: bool = False,
) -> dict[str, int]:
    data = read_json(bank_path)
    if not isinstance(data, list):
        raise ValueError(f"Expected JSON array in {bank_path}")

    kept: list[dict[str, Any]] = []
    rejected: list[dict[str, Any]] = []
    stats = {
        "total": len(data),
        "kept": 0,
        "rejected": 0,
        "watermarks_cleaned": 0,
        "answers_mapped": 0,
        "solutions_mapped": 0,
    }

    for item in data:
        cleaned_item, wm_changed = clean_question_strings(item)
        if wm_changed:
            stats["watermarks_cleaned"] += 1

        split_ok = split_leaked_solution(cleaned_item)
        reasons = check_rejection(cleaned_item, bank_path.name, public_dir)
        if not split_ok and "leaked_answer_or_solution" not in reasons:
            reasons.append("leaked_answer_or_solution")
        if reasons:
            rejected_item = dict(cleaned_item)
            rejected_item["reject_reasons"] = reasons
            rejected.append(rejected_item)
            stats["rejected"] += 1
            continue

        if not skip_pdf:
            ans_added, sol_added = map_pdf_answers(cleaned_item, pdf_cache, pdf_index)
            if ans_added:
                stats["answers_mapped"] += 1
            if sol_added:
                stats["solutions_mapped"] += 1

        kept.append(cleaned_item)
        stats["kept"] += 1

    if not dry_run:
        write_json(bank_path, kept)
        if rejected or rejected_path.exists():
            write_json(rejected_path, rejected)

    return stats


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Clean TSA JSON banks locally without AI.")
    parser.add_argument("--bank-dir", type=Path, default=ROOT / "bank")
    parser.add_argument("--rejected-dir", type=Path, default=ROOT / "bank_rejected")
    parser.add_argument("--pdf-dir", type=Path, default=ROOT / "pdf_inbox")
    parser.add_argument("--public-dir", type=Path, default=ROOT / "public")
    parser.add_argument(
        "--files",
        nargs="+",
        default=["toan.json", "doc_hieu.json", "khoa_hoc.json"],
    )
    parser.add_argument("--skip-pdf", action="store_true")
    parser.add_argument("--dry-run", action="store_true")
    args = parser.parse_args(argv)

    pdf_index = {} if args.skip_pdf else build_pdf_index(args.pdf_dir)
    pdf_cache: dict[Path, dict[str, Any]] = {}

    for name in args.files:
        bank_path = args.bank_dir / name
        if not bank_path.is_file():
            print(f"[SKIP] Missing {bank_path}")
            continue
        rejected_path = args.rejected_dir / name
        stats = process_file(
            bank_path,
            rejected_path,
            args.public_dir,
            pdf_index,
            pdf_cache,
            skip_pdf=args.skip_pdf,
            dry_run=args.dry_run,
        )
        mode = "DRY-RUN" if args.dry_run else "SAVED"
        print(
            f"[{mode}] {name}: total={stats['total']} kept={stats['kept']} "
            f"rejected={stats['rejected']} watermarks={stats['watermarks_cleaned']} "
            f"answers_mapped={stats['answers_mapped']} solutions_mapped={stats['solutions_mapped']}"
        )
    return 0


if __name__ == "__main__":
    sys.exit(main())
