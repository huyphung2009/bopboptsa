"""Bank cleanup v2: remove ad banners / drag-drop button images, strip A./B./C./D. prefixes,
normalize whitespace, reject incomplete context/table questions, and re-validate with validator.py.
"""
from __future__ import annotations

import json
import pathlib
import re
import sys
from collections import Counter

from PIL import Image

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from validator import validate_question  # noqa: E402

OPT_PREFIX_RE = re.compile(r"^[A-D]\.\s*")
BANNER_NAME_RE = re.compile(r"(?:ssstudy|labstudy|aeck|hsaedu|tailieuchuan|banner)", re.IGNORECASE)


def norm_ws(s: str) -> str:
    return re.sub(r"\s+", " ", s).strip()


def is_junk_image(im_path: str, is_doc_hieu_drag: bool) -> bool:
    if not isinstance(im_path, str) or not im_path.strip():
        return True
    if BANNER_NAME_RE.search(im_path):
        # Note: some PDFs have ssstudy/aeck in filename prefix; only check actual image dims/colors below
        pass
    p = pathlib.Path("public") / im_path.lstrip("/")
    if not p.exists():
        return True
    try:
        with Image.open(p) as img:
            w, h = img.size
            if h <= 0:
                return True
            if (w / h) > 3.2:
                return True
            # Drag-drop word pills in DOC_HIEU are small button cutouts, not real figures
            if is_doc_hieu_drag and h < 180 and w < 600:
                return True
            # Red-background ad banner heuristic (sample resized 32x32)
            rgb = img.convert("RGB").resize((32, 32))
            pixels = list(rgb.getdata())
            red_px = sum(1 for r, g, b in pixels if r > 175 and g < 85 and b < 85)
            if (red_px / len(pixels)) > 0.45 and (w / h) > 2.0:
                return True
    except Exception:
        return True
    return False


def clean_question(q: dict) -> dict:
    q = dict(q)
    # 1. Clean whitespace on question, options, answer, wordBank, statements
    for field in ("question", "prompt", "content"):
        if isinstance(q.get(field), str):
            q[field] = norm_ws(q[field])

    if isinstance(q.get("options"), list):
        cleaned_opts = []
        for o in q["options"]:
            if isinstance(o, str):
                o2 = OPT_PREFIX_RE.sub("", norm_ws(o)).strip()
                cleaned_opts.append(o2)
            else:
                cleaned_opts.append(o)
        q["options"] = cleaned_opts

    if isinstance(q.get("wordBank"), list):
        q["wordBank"] = [norm_ws(str(w)) for w in q["wordBank"] if norm_ws(str(w))]

    if isinstance(q.get("statements"), list):
        new_stmts = []
        for st in q["statements"]:
            if isinstance(st, dict):
                st2 = dict(st)
                if isinstance(st2.get("text"), str):
                    st2["text"] = norm_ws(st2["text"])
                new_stmts.append(st2)
            else:
                new_stmts.append(st)
        q["statements"] = new_stmts

    for ans_key in ("answer", "correctAnswer"):
        val = q.get(ans_key)
        if isinstance(val, str):
            q[ans_key] = norm_ws(val)
        elif isinstance(val, list):
            q[ans_key] = [
                [norm_ws(str(x)) if isinstance(x, str) else x for x in a] if isinstance(a, list)
                else (norm_ws(str(a)) if isinstance(a, str) else a)
                for a in val
            ]
        elif isinstance(val, dict):
            q[ans_key] = {k: (norm_ws(v) if isinstance(v, str) else v) for k, v in val.items()}

    # 2. Remove banner / drag-drop button images
    is_dh_drag = (
        str(q.get("section", "")).upper() == "DOC_HIEU"
        and str(q.get("question_type", "")) == "Keo_tha"
    )
    raw_imgs = []
    if q.get("image"):
        raw_imgs.append(q["image"])
    if q.get("image_url"):
        raw_imgs.append(q["image_url"])
    raw_imgs.extend(q.get("images") or [])

    kept_imgs = []
    for im in raw_imgs:
        if im not in kept_imgs and not is_junk_image(im, is_dh_drag):
            kept_imgs.append(im)

    if "image" in q:
        if kept_imgs:
            q["image"] = kept_imgs[0]
        else:
            q.pop("image", None)
    if "image_url" in q:
        if kept_imgs:
            q["image_url"] = kept_imgs[0]
        else:
            q.pop("image_url", None)
    if "images" in q:
        q["images"] = kept_imgs

    return q


def main() -> int:
    bank_path = pathlib.Path("public/tsa-math-bank.json")
    bank = json.loads(bank_path.read_text(encoding="utf-8"))

    valid: list[dict] = []
    rejected: list[dict] = []
    err_counts: Counter[str] = Counter()

    for item in bank:
        cleaned = clean_question(item)
        errs = validate_question(cleaned)
        if errs:
            cleaned["_errors"] = errs
            rejected.append(cleaned)
            for e in errs:
                err_counts[e] += 1
        else:
            valid.append(cleaned)

    bank_path.write_text(json.dumps(valid, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    rej_dir = pathlib.Path("bank_rejected")
    rej_dir.mkdir(exist_ok=True)
    (rej_dir / "rejected_v2.json").write_text(
        json.dumps(rejected, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )

    sec_counts = Counter(q.get("section") for q in valid)
    print(f"fix_bank_v2: before={len(bank)}, valid={len(valid)}, rejected={len(rejected)}")
    print("Sections:", dict(sec_counts))
    if err_counts:
        print("Rejected reasons:", dict(err_counts))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
