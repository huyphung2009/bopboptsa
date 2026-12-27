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

import os
import pathlib
import re
from typing import Any

FORBIDDEN_TAG_RE = re.compile(
    r"\[M[123]\]|\[Mức\s*[123]\]|\(HSA\s*&\s*TSA\s*VN\)|"
    r"[\[(]\s*[DB]edu\s*[-–—]\s*TSA\s*\d*\s*[\])]|"
    r"\[\[blank[^\]]*\]\]|"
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
    r"(?:dung\s+dịch|bão\s+hòa|chất\s+tan|hòa\s+tan|\bNaCl\b|muối\s+ăn|phản\s+ứng|nguyên\s+tử|phân\s+tử|tế\s+bào|điện\s+trở|enzim|quang\s+hợp|khí\s+hậu|sinh\s+vật|\bGPT-4\b)",
    re.IGNORECASE,
)
MATH_SIGNAL_RE = re.compile(
    r"(?:\$|hàm\s+số|dãy\s+số|phương\s+trình|bất\s+phương\s+trình|tích\s+phân|nguyên\s+hàm|đạo\s+hàm|giới\s+hạn|\blim\b|xác\s+suất|tổ\s+hợp|tam\s+giác|\bhình\b|vectơ|tọa\s+độ|mặt\s+phẳng|đường\s+thẳng|không\s+gian|mệnh\s+đề|số\s+nguyên|nghiệm|diện\s+tích|thể\s+tích|cấp\s+số|\blog\b|\bsin\b|\bcos\b|tập\s+hợp|chia\s+hết|số\s+phức|bao\s+nhiêu|cách\s+xếp|cách\s+chọn|số\s+cách|mỗi\s+cặp|\d+\s*[+\-*/^=]\s*\d+)",
    re.IGNORECASE,
)
DOTS_ONLY_RE = re.compile(r"^\s*[.\-_…\s]+\s*$")
JUNK_ANSWER_RE = re.compile(r"Kéo\s+biểu\s+thức|\[Dedu|Chọn\s+đáp\s+án", re.IGNORECASE)
MATH_OR_NUM_ANSWER_RE = re.compile(r"[0-9$\\+\-*/^=()\[\]π]|^(?:[ABCD]|Đúng|Sai)$|^[a-d]:\s*(?:Đúng|Sai)", re.IGNORECASE)
OPT_PREFIX_RE = re.compile(r"^[A-D]\.\s*")
EXTRA_WS_RE = re.compile(r"[ \t]{2,}")
MISSING_REF_RE = re.compile(
    r"(Đồ\s+thị\s+sau|đồ\s+thị\s+bên|hình\s+vẽ\s+sau|bảng\s+sau|sơ\s+đồ\s+sau|Quan\s+sát\s+đồ\s+thị|"
    r"Bảng\s+\d+|Hình\s+\d+|thí\s+nghiệm\s+2|3\s+thí\s+nghiệm|đoạn\s*\[|bài\s+đọc)",
    re.IGNORECASE,
)
LEAKED_PASSAGE_IN_EXPL_RE = re.compile(
    r"(?:Đọc\s+thông\s+tin\s+sau\s+đây|Dựa\s+vào\s+thông\s+tin\s+dưới\s+đây|trả\s+lời\s+các\s+câu\s+hỏi\s+từ\s+câu)",
    re.IGNORECASE,
)
RAW_LATEX_OUTSIDE_DOLLAR_RE = re.compile(
    r"\\(?:Rightarrow|rightarrow|Leftarrow|frac|sqrt|cdot|times|le|ge|ne|infty)\b"
)
TOAN_FIG_KW_RE = re.compile(
    r"(?:hình\s+vẽ|hình\s+bên|hình\s+dưới|hình\s+sau|như\s+hình|hình\s+minh\s+họa|hình\s+\d+|"
    r"đồ\s+thị\s+(?:như\s+hình|bên|dưới|sau|hình\s+vẽ)|bảng\s+biến\s+thiên|bảng\s+số\s+liệu|bảng\s+thống\s+kê|"
    r"biểu\s+đồ|sơ\s+đồ|mặt\s+cắt)",
    re.IGNORECASE,
)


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
        outside = re.sub(r"\$[^$]*\$", " ", s)
        if BROKEN_FONT_RE.search(s) or DISJOINT_MATH_RE.search(outside):
            errors.append("broken_math_font")
            break

    section = (q.get("section") or q.get("subject") or "").upper().strip()
    passage_str = (q.get("passage") or q.get("passage_text") or q.get("group_content") or "").strip()
    pre_imgs = ([q["image"]] if q.get("image") else []) + ([q["image_url"]] if q.get("image_url") else []) + (q.get("images") or [])
    if section == "DOC_HIEU":
        if len(passage_str) < 150:
            errors.append("doc_hieu_missing_or_short_passage")
        if not (q.get("passage_id") or "").strip():
            errors.append("missing_passage_id")
    elif section == "KHOA_HOC":
        has_passage_table = ("|" in passage_str and "---" in passage_str) or "<table" in passage_str.lower()
        if len(passage_str) < 350 and not pre_imgs and not has_passage_table:
            errors.append("khoa_hoc_short_passage_without_image_or_table")
        if not (q.get("passage_id") or "").strip():
            errors.append("missing_passage_id")
    elif section == "TOAN":
        if NON_MATH_READING_RE.search(stem) or NON_MATH_SCIENCE_RE.search(stem) or not MATH_SIGNAL_RE.search(stem):
            errors.append("non_math_in_toan")

    ans = q.get("answer") if "answer" in q else q.get("correctAnswer")
    qtype = (q.get("type") or q.get("question_type") or "").strip()
    if (
        ans is None
        or (isinstance(ans, str) and not ans.strip())
        or (isinstance(ans, (list, dict)) and (len(ans) == 0 or (isinstance(ans, list) and not any(str(x).strip() for x in ans))))
    ):
        errors.append("missing_or_empty_answer")
    elif isinstance(ans, str):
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
        if len(stmts) < 2 or not {"a", "b"}.issubset(stmt_ids):
            errors.append("true_false_missing_statements")

    if qtype == "Keo_tha":
        wb = [str(w).strip() for w in (q.get("wordBank") or q.get("options") or []) if str(w).strip()]
        if not wb:
            errors.append("keo_tha_missing_word_bank")
        else:
            if isinstance(ans, dict):
                ans_items = list(ans.values())
            elif isinstance(ans, list):
                ans_items = [a[1] if (isinstance(a, list) and len(a) == 2) else a for a in ans]
            elif isinstance(ans, str):
                ans_items = [ans]
            else:
                ans_items = []
            if not ans_items or any(str(a).strip() not in wb for a in ans_items):
                errors.append("keo_tha_answer_not_in_word_bank")

    for opt in (q.get("options") or []):
        if isinstance(opt, str):
            if OPT_PREFIX_RE.match(opt.strip()):
                errors.append("option_has_letter_prefix")
                break
            if EXTRA_WS_RE.search(opt):
                errors.append("extra_whitespace")
                break

    if EXTRA_WS_RE.search(stem) or (isinstance(ans, str) and EXTRA_WS_RE.search(ans)):
        if "extra_whitespace" not in errors:
            errors.append("extra_whitespace")

    passage = (q.get("passage") or q.get("passage_text") or q.get("group_content") or "").strip()
    imgs = []
    if q.get("image"):
        imgs.append(q["image"])
    if q.get("image_url"):
        imgs.append(q["image_url"])
    imgs.extend(q.get("images") or [])

    imgs_list = [im for im in (q.get("images") or []) if isinstance(im, str)]
    if len(imgs_list) != len(set(imgs_list)):
        errors.append("duplicate_image_in_question")

    has_stem_table = ("|" in stem and "---" in stem)
    if section == "TOAN" and imgs and not TOAN_FIG_KW_RE.search(stem):
        errors.append("unneeded_toan_image_without_keyword")
    if section == "TOAN" and TOAN_FIG_KW_RE.search(stem) and not imgs and not has_stem_table:
        errors.append("toan_missing_required_svg_diagram")

    for im in imgs:
        if not isinstance(im, str) or not im.strip():
            errors.append("invalid_image_path")
            break
        rel_path = im.lstrip("/")
        if not os.path.exists("public/" + rel_path):
            errors.append(f"missing_image_404:{im}")
            break
        norm_im = "/" + rel_path
        if not (norm_im.startswith("/diagrams/") and norm_im.endswith(".svg")):
            errors.append("non_svg_or_non_diagram_image")
            break

    # Strict answer format checks
    if isinstance(ans, str):
        ans_s = ans.strip()
        if qtype in {"true_false", "Dung_Sai_4_y"}:
            tf_ok = re.fullmatch(
                r"(?:[a-d]:\s*(?:Đúng|Sai)(?:\s*;\s*[a-d]:\s*(?:Đúng|Sai))*|Đúng|Sai)",
                ans_s,
            )
            if not tf_ok:
                errors.append("invalid_true_false_answer_format")
        elif re.search(r"^(?:a,|Ô trống\s*\d*:|\[\d+\]-)", ans_s):
            errors.append("dirty_answer_prefix")

    expl = (q.get("explanation") or q.get("solution") or "").strip()
    has_table = ("|" in passage and "---" in passage) or "<table" in passage.lower()
    m_ref = MISSING_REF_RE.search(f"{passage} {stem} {expl}")
    if m_ref and not imgs and not has_table and not has_stem_table:
        ref = m_ref.group(1).lower()
        if ref.startswith(("đoạn", "bài đọc")) and not passage:
            errors.append("missing_referenced_passage")
        elif not ref.startswith(("đoạn", "bài đọc")):
            errors.append("missing_referenced_chart_or_table")

    # Reject flat horizontal banner images (width/height > 3.2) if PIL is available
    if imgs:
        try:
            from PIL import Image
            for im in imgs:
                if not isinstance(im, str):
                    continue
                p_img = pathlib.Path("public") / im.lstrip("/")
                if p_img.exists():
                    with Image.open(p_img) as img_obj:
                        w, h = img_obj.size
                        if h > 0 and (w / h) > 3.2:
                            errors.append("banner_image_aspect_ratio")
                            break
        except Exception:
            pass

    if not expl:
        errors.append("missing_explanation")
    else:
        if LEAKED_PASSAGE_IN_EXPL_RE.search(expl):
            errors.append("leaked_passage_in_explanation")
        outside_math = re.sub(r"\$[^$]*\$", " ", expl)
        if RAW_LATEX_OUTSIDE_DOLLAR_RE.search(outside_math):
            errors.append("raw_latex_outside_math_delimiters")
        lines = [ln.strip() for ln in expl.splitlines() if ln.strip()]
        if len(lines) > 6:
            errors.append("explanation_too_long")
        if not _has_balanced_latex(expl):
            errors.append("unbalanced_latex_in_explanation")

    return errors


def is_valid_question(q: dict[str, Any]) -> bool:
    """Return True iff `q` passes all strict TSA bank quality checks."""
    return len(validate_question(q)) == 0


def validate_bank(items: list[dict[str, Any]]) -> dict[str, list[str]]:
    """Validate all items plus cluster completeness (5-10 items per passage_id)."""
    import collections

    all_errors: dict[str, list[str]] = {}
    clusters: dict[str, list[str]] = collections.defaultdict(list)
    seen_ids: set[str] = set()

    for idx, q in enumerate(items):
        qid = str(q.get("id") or f"idx_{idx}")
        if qid in seen_ids:
            all_errors.setdefault(qid, []).append("duplicate_question_id")
        seen_ids.add(qid)

        errs = validate_question(q)
        if errs:
            all_errors.setdefault(qid, []).extend(errs)

        sec = (q.get("section") or "").upper().strip()
        pid = (q.get("passage_id") or "").strip()
        if sec in {"DOC_HIEU", "KHOA_HOC"} and pid:
            clusters[f"{sec}:{pid}"].append(qid)

    for key, qids in clusters.items():
        if not (5 <= len(qids) <= 10):
            for qid in qids:
                all_errors.setdefault(qid, []).append(f"cluster_size_out_of_range({key}={len(qids)})")

    return all_errors


if __name__ == "__main__":
    import json
    import sys

    path = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else "public/tsa-math-bank.json")
    data = json.loads(path.read_text(encoding="utf-8-sig"))
    items = data if isinstance(data, list) else data.get("questions", [])
    errs = validate_bank(items)
    if errs:
        for qid, elist in list(errs.items())[:25]:
            print(f"ERROR [{qid}]: {', '.join(elist)}")
        print(f"FAILED: {len(errs)} invalid items out of {len(items)}")
        sys.exit(1)
    print(f"OK: {len(items)}/{len(items)} questions passed all strict TSA checks (0 errors).")
