"""Audit all images in public/tsa-math-bank.json:
1. For TOAN: if prompt/question lacks figure keywords, strip unneeded image/image_url/images.
2. Point 100464 to /diagrams/100464.svg.
3. Detect remaining clipped TOAN images (dark border pixels > 4%) and report up to 25 candidates.
"""
from __future__ import annotations

import json
import pathlib
import re
from PIL import Image

FIG_KW_RE = re.compile(
    r"(?:hình\s+vẽ|hình\s+bên|hình\s+dưới|hình\s+sau|như\s+hình|hình\s+\d+|"
    r"đồ\s+thị|bảng\s+biến\s+thiên|bảng\s+số\s+liệu|bảng\s+thống\s+kê|"
    r"biểu\s+đồ|sơ\s+đồ|mô\s+hình|mặt\s+cắt)",
    re.IGNORECASE,
)


def edge_score(path: pathlib.Path) -> tuple[float, int, int] | None:
    if not path.exists():
        return None
    try:
        with Image.open(path) as img:
            gray = img.convert("L")
            w, h = gray.size
            if w < 10 or h < 10:
                return None
            px = gray.load()
            dark = 180
            t = sum(1 for x in range(w) for y in (0, 1) if px[x, y] < dark) / (2 * w)
            b = sum(1 for x in range(w) for y in (h - 2, h - 1) if px[x, y] < dark) / (2 * w)
            l = sum(1 for y in range(h) for x in (0, 1) if px[x, y] < dark) / (2 * h)
            r = sum(1 for y in range(h) for x in (w - 2, w - 1) if px[x, y] < dark) / (2 * h)
            return round(max(t, b, l, r), 3), w, h
    except Exception:
        return None


def main() -> int:
    bank_path = pathlib.Path("public/tsa-math-bank.json")
    bank = json.loads(bank_path.read_text(encoding="utf-8"))

    stripped_no_kw = 0
    for q in bank:
        if q.get("id") == 100464:
            q["images"] = ["/diagrams/100464.svg"]
            q["image_url"] = "/diagrams/100464.svg"
            if "image" in q:
                q["image"] = "/diagrams/100464.svg"
            continue

        sec = str(q.get("section") or "").upper()
        stem = (q.get("question") or q.get("prompt") or q.get("content") or "").strip()
        has_imgs = bool(q.get("image") or q.get("image_url") or q.get("images"))
        if sec == "TOAN" and has_imgs and not FIG_KW_RE.search(stem):
            q.pop("image", None)
            q.pop("image_url", None)
            if "images" in q:
                q["images"] = []
            stripped_no_kw += 1

    bank_path.write_text(json.dumps(bank, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    # Scan remaining clipped TOAN images
    clipped = []
    seen = set()
    for q in bank:
        if str(q.get("section") or "").upper() != "TOAN":
            continue
        imgs = ([q["image"]] if q.get("image") else []) + ([q["image_url"]] if q.get("image_url") else []) + (q.get("images") or [])
        for im in imgs:
            if not isinstance(im, str) or im.endswith(".svg") or im in seen:
                continue
            seen.add(im)
            res = edge_score(pathlib.Path("public") / im.lstrip("/"))
            if res and res[0] > 0.04:
                clipped.append((res[0], q["id"], im, res[1], res[2], (q.get("prompt") or q.get("question") or "")[:75]))

    clipped.sort(reverse=True)
    print(f"Purged unneeded images from {stripped_no_kw} TOAN questions without figure keywords.")
    print(f"Remaining clipped TOAN images (edge > 0.04): {len(clipped)}")
    for score, qid, im, w, h, pr in clipped[:25]:
        print(f"  ID {qid} {im} ({w}x{h}) edge={score} | {pr}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
