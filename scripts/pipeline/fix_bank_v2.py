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
LEAKED_PASSAGE_RE = re.compile(
    r"(?:Đọc\s+thông\s+tin\s+sau\s+đây|Dựa\s+vào\s+thông\s+tin\s+dưới\s+đây|trả\s+lời\s+các\s+câu\s+hỏi\s+từ\s+câu)",
    re.IGNORECASE,
)
C20_PASSAGE_IMG_RE = re.compile(r"_c20_\d+\.png$", re.IGNORECASE)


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
            s = norm_ws(val)
            s = re.sub(r"^a,\s*", "", s, flags=re.IGNORECASE)
            s = re.sub(r"^Ô\s*trống\s*\d*\s*:\s*", "", s, flags=re.IGNORECASE).strip()
            q[ans_key] = s
        elif isinstance(val, list):
            # Convert [[k, v], ...] pairs to string (single non-T/F) or dict (T/F or multi)
            if val and all(isinstance(a, list) and len(a) == 2 for a in val):
                if len(val) == 1 and str(val[0][1]).strip().lower() not in {"đúng", "sai"}:
                    s = norm_ws(str(val[0][1]))
                    s = re.sub(r"^a,\s*", "", s, flags=re.IGNORECASE)
                    s = re.sub(r"^Ô\s*trống\s*\d*\s*:\s*", "", s, flags=re.IGNORECASE).strip()
                    q[ans_key] = s
                else:
                    q[ans_key] = {
                        norm_ws(str(k)): (v if isinstance(v, bool) else norm_ws(str(v)))
                        for k, v in val
                    }
            else:
                q[ans_key] = [
                    norm_ws(str(a)) if isinstance(a, str) else a
                    for a in val
                ]
        elif isinstance(val, dict):
            q[ans_key] = {k: (norm_ws(v) if isinstance(v, str) else v) for k, v in val.items()}

    if isinstance(q.get("acceptedAnswers"), list):
        deduped_acc = []
        seen_num = set()
        for a in q["acceptedAnswers"]:
            s = norm_ws(str(a))
            key = s.replace(",", ".")
            if s and key not in seen_num:
                seen_num.add(key)
                deduped_acc.append(s)
        q["acceptedAnswers"] = deduped_acc

    if q.get("id") == 101775:
        q["answer"] = "C"
        q["explanation"] = (
            "Mức phản ứng là tập hợp các kiểu hình của cùng một kiểu gen tương ứng với các môi trường khác nhau; "
            "yếu tố quy định mức phản ứng của cơ thể là kiểu gen của cơ thể. Chọn C."
        )

    if q.get("id") in {101460, 101461, 101462, 101463}:
        q["images"] = ["/diagrams/101460.svg"]
        q["image_url"] = "/diagrams/101460.svg"
        q["passage"] = (
            "Thuốc thử iot kali iodua (IKI) có thể được sử dụng để phát hiện sự có mặt của tinh bột trong dung dịch. "
            "IKI thường có màu vàng nhạt; khi có mặt tinh bột, nó chuyển sang màu xanh đậm. Do đó, IKI có thể được sử dụng "
            "để kiểm tra sự hiện diện và hoạt động của enzyme amylase, enzyme này phá vỡ tinh bột thành maltose "
            "(maltose không ảnh hưởng đến màu của IKI). Sử dụng cùng một nồng độ enzyme, thời gian cho màu xanh lam biến mất "
            "càng lâu thì hoạt tính amylase càng giảm.\n"
            "Amylase thường có ở động vật có xương sống ở hai dạng hoạt động trong các bộ phận khác nhau của đường tiêu hóa. "
            "Amylase nước bọt được tuyến nước bọt tiết ra và phân hủy tinh bột trong miệng, có độ pH hơi acid. "
            "Pancreatic amylase được sản xuất bởi tuyến tụy và được giải phóng vào ruột non, nơi nó cũng tương tự phá vỡ các phân tử tinh bột còn lại thành maltose.\n"
            "Đồ thị sau cho thấy kết quả của một thí nghiệm được thiết kế để kiểm tra hoạt động của một dạng amylase ở các độ pH và nhiệt độ khác nhau."
        )

    if isinstance(q.get("group_title"), str) and re.match(r"^[A-Z0-9_-]{3,}$", q["group_title"].strip()):
        q["group_title"] = ""

    if q.get("id") == 100447:
        q["images"] = ["/diagrams/100447.svg"]
        q["image_url"] = "/diagrams/100447.svg"
        if "image" in q:
            q["image"] = "/diagrams/100447.svg"

    # 2. Clean leaked next-passage text from explanation & fix 102074
    if isinstance(q.get("explanation"), str):
        expl = q["explanation"]
        m_leak = LEAKED_PASSAGE_RE.search(expl)
        if m_leak:
            expl = expl[: m_leak.start()].strip()
        q["explanation"] = expl

    if q.get("id") == 102074:
        q["images"] = ["/tsa_images/13_c7_1.png"]
        q["image"] = "/tsa_images/13_c7_1.png"
        q["explanation"] = (
            "Giấy bắt đầu trượt so với li khi lực tác dụng đạt ngưỡng ma sát trượt: "
            "$F_{\\text{mst}} = \\mu mg = 0{,}3 \\cdot 0{,}05 \\cdot 10 = 0{,}15\\text{ N}$.\n"
            "Với hệ số ma sát giữa giấy và bàn $\\mu' = 0{,}2$, lực kéo tối thiểu là "
            "$F = (\\mu + \\mu')mg = (0{,}3 + 0{,}2) \\cdot 0{,}05 \\cdot 10 = 0{,}25\\text{ N}$. Chọn B."
        )

    # 3. Remove banner / drag-drop button images & leaked c20_* passage images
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

    # Replace contaminated 8_c35_1.png with clean SVG /diagrams/101877.svg
    kept_imgs = ["/diagrams/101877.svg" if im == "/tsa_images/8_c35_1.png" else im for im in kept_imgs]
    if q.get("id") == 101877:
        kept_imgs = ["/diagrams/101877.svg"]

    # If a KHOA_HOC question has both leaked c20_* passage images and its own question image(s), drop c20_*
    if str(q.get("section", "")).upper() == "KHOA_HOC" and len(kept_imgs) >= 2:
        non_c20 = [im for im in kept_imgs if not C20_PASSAGE_IMG_RE.search(im)]
        if non_c20:
            kept_imgs = non_c20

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
        # Filter short standalone KHOA_HOC trivia without passage or figures
        sec = str(cleaned.get("section") or "").upper()
        stem = (cleaned.get("question") or cleaned.get("prompt") or cleaned.get("content") or "").strip()
        passage = (cleaned.get("passage") or cleaned.get("passage_text") or cleaned.get("group_content") or "").strip()
        has_img = bool(cleaned.get("image") or cleaned.get("image_url") or cleaned.get("images"))
        if sec == "KHOA_HOC" and len(stem) < 120 and not passage and not has_img:
            errs.append("short_standalone_khoa_hoc")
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
