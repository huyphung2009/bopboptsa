"""Strict output validator for TSA question bank items.

Locks the required schema and quality contract:
- Required non-empty `question`, `answer`, and `explanation` (concise LaTeX `$ ... $`)
- Single-choice `A`/`B`/`C`/`D` must have at least 4 `options`
- True/False must have 4 statements (`a`, `b`, `c`, `d`)
- `DOC_HIEU` must have a non-empty `passage`
- Forbids `[M1]`/`[M2]`/`[M3]`, `[Dedu - TSA]`, watermarks, `∎`/`||`/`{}` font errors,
  and Reading/Science questions misclassified as `TOAN`.
"""
from __future__ import annotations

import re
from typing import Any

FORBIDDEN_TAG_RE = re.compile(
    r"\[M[123]\]|\[Mức\s*[123]\]|\(HSA\s*&\s*TSA\s*VN\)|"
    r"[\[(]\s*[DB]edu\s*[-–—]\s*TSA\s*\d*\s*[\])]|"
    r"\b(?:Hệ\s+Thống\s+)?LABSTUDY(?:\.vn)?\b|\bssstudy\.vn\b|\bClassin\b|"
    r"THẤT\s+BẠI\s+trong\s+chuẩn\s+bị|KHÓA\s*H\s*ỌC\s*:|KHÓA\s+LUYỆN\s+THI|"
    r"ÔN\s+THI\s+ĐÁNH\s+GIÁ\s+TƯ\s+DUY|ĐH\s*BK\s*HN",
    re.IGNORECASE,
)
BROKEN_FONT_RE = re.compile(r"\u220e|[\uE000-\uF8FF]|\|\|\s*\|\||\|\||\{\s*\}")
DISJOINT_MATH_RE = re.compile(
    r"(?:^|\s)(?:[A-Za-z0-9+\-*/=()]|\{\})(?:\s+(?:[A-Za-z0-9+\-*/=()]|\{\})){5,}(?=\s|$)"
)
LEAKED_SOL_RE = re.compile(
    r"(?:Đáp\s+án\s+đúng\s+là|Phương\s+pháp\s+giải|Lời\s+giải(?:\s+chi\s+tiết)?|Hướng\s+dẫn\s+giải)",
    re.IGNORECASE,
)
NON_MATH_READING_RE = re.compile(
    r"(?:Theo\s+đoạn|đoạn\s*\[|nhân\s+vật|tác\s+giả|văn\s+bản|bài\s+đọc|tác\s+phẩm|ý\s+chính|bài\s+báo|văn\s+học|xã\s+hội)",
    re.IGNORECASE,
)
NON_MATH_SCIENCE_RE = re.compile(
    r"(?:dung\s+dịch|bão\s+hòa|chất\s+tan|hòa\s+tan|\bNaCl\b|muối\s+ăn|phản\s+ứng|nguyên\s+tử|phân\s+tử|tế\s+bào|điện\s+trở|enzim|quang\s+hợp|khí\s+hậu|sinh\s+vật|\bđất\b|\bGPT-4\b)",
    re.IGNORECASE,
)
MATH_SIGNAL_RE = re.compile(
    r"(?:\$|hàm\s+số|phương\s+trình|bất\s+phương\s+trình|tích\s+phân|nguyên\s+hàm|đạo\s+hàm|giới\s+hạn|\blim\b|xác\s+suất|tổ\s+hợp|tam\s+giác|\bhình\b|vectơ|tọa\s+độ|mặt\s+phẳng|đường\s+thẳng|số\s+nguyên|nghiệm|diện\s+tích|thể\s+tích|cấp\s+số|\blog\b|\bsin\b|\bcos\b|tập\s+hợp|chia\s+hết|số\s+phức|bao\s+nhiêu\s+cách|cách\s+xếp|cách\s+chọn|số\s+cách|mỗi\s+cặp|bao\s+nhiêu\s+người|\d+\s*[+\-*/^=]\s*\d+)",
    re.IGNORECASE,
)
DOTS_ONLY_RE = re.compile(r"^\s*[.\-_…\s]+\s*$")
JUNK_ANSWER_RE = re.compile(r"Kéo\s+biểu\s+thức|\[Dedu|Chọn\s+đáp\s+án", re.IGNORECASE)
MATH_OR_NUM_ANSWER_RE = re.compile(r"[0-9$\\+\-*/^=()\[\]π]|^(?:[ABCD]|Đúng|Sai)$", re.IGNORECASE)


def _iter_strings(value: Any):
    if isinstance(value, str):
        yield value
    elif isinstance(value, list):
        for item in value:
            yield from _iter_strings(item)
    elif isinstance(value, dict):
        for k, v in value.items():
            if not str(k).startswith("_"):
                yield from _iter_strings(v)


def _has_balanced_latex(text: str) -> bool:
    unescaped = re.sub(r"\\\$", "", text)
    return unescaped.count("$") % 2 == 0


def validate_question(q: dict[str, Any]) -> list[str]:
    """Return a list of validation error codes; empty list means valid."""
    errors: list[str] = []
    if not isinstance(q, dict):
        return ["not_a_dict"]

    stem = (q.get("question") or q.get("prompt") or q.get("content") or "").strip()
    if len(stem) < 15:
        errors.append("missing_or_short_question")
    if LEAKED_SOL_RE.search(stem):
        errors.append("leaked_solution_in_question")

    for s in _iter_strings(q):
        if FORBIDDEN_TAG_RE.search(s):
            errors.append("forbidden_tag_or_watermark")
            break
    for s in _iter_strings(q):
        if BROKEN_FONT_RE.search(s) or DISJOINT_MATH_RE.search(s):
            errors.append("broken_math_font")
            break

    section = (q.get("subject") or q.get("section") or "").upper().strip()
    if section == "DOC_HIEU":
        passage = (q.get("passage") or q.get("passage_text") or q.get("group_content") or "").strip()
        if not passage:
            errors.append("doc_hieu_missing_passage")
    elif section == "TOAN":
        if NON_MATH_READING_RE.search(stem) or NON_MATH_SCIENCE_RE.search(stem) or not MATH_SIGNAL_RE.search(stem):
            errors.append("non_math_in_toan")

    ans = q.get("answer") if "answer" in q else q.get("correctAnswer")
    qtype = (q.get("type") or q.get("question_type") or "").strip()
    if isinstance(ans, str):
        ans_s = ans.strip()
        if (
            not ans_s
            or DOTS_ONLY_RE.match(ans_s)
            or ans_s in {"CHUA_CO_DAP_AN", "CHƯA CÓ ĐÁP ÁN GỐC"}
            or JUNK_ANSWER_RE.search(ans_s)
        ):
            errors.append("invalid_answer")
        elif section == "TOAN" and not MATH_OR_NUM_ANSWER_RE.search(ans_s):
            errors.append("prose_answer_in_toan")
        elif ans_s.upper() in {"A", "B", "C", "D"}:
            opts = q.get("options") or []
            if len(opts) < 4:
                errors.append("single_choice_missing_4_options")
        elif len(ans_s) > 40 and qtype in {"short_answer", "Dien_dap_an_ngan", "single_choice", "Trac_nghiem_1_dap_an"}:
            errors.append("answer_too_long")
    elif not ans:
        errors.append("missing_answer")

    if qtype in {"true_false", "Dung_Sai_4_y"}:
        stmts = q.get("statements") or q.get("sub_items") or []
        stmt_ids = {str(s.get("id", "")).strip().lower() for s in stmts if isinstance(s, dict)}
        if len(stmts) < 4 or not {"a", "b", "c", "d"}.issubset(stmt_ids):
            errors.append("true_false_missing_4_statements")

    expl = (q.get("explanation") or q.get("solution") or "").strip()
    if not expl:
        errors.append("missing_explanation")
    else:
        lines = [ln.strip() for ln in expl.splitlines() if ln.strip()]
        if len(lines) > 6:
            errors.append("explanation_too_long")
        if not _has_balanced_latex(expl):
            errors.append("unbalanced_latex_in_explanation")

    return errors


def is_valid_question(q: dict[str, Any]) -> bool:
    """Return True iff `q` passes all strict TSA bank quality checks."""
    return len(validate_question(q)) == 0
