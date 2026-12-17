"""Detect potentially clipped or text-contaminated figure crops in public/tsa-math-bank.json.

Heuristics:
1. Edge-touching dark pixels along top/bottom/left/right 2px border (>3% dark pixels on an edge
   indicates clipped lines/labels touching the frame).
2. Very narrow horizontal strips or tall text-contaminated blocks.
"""
from __future__ import annotations

import json
import pathlib
from PIL import Image


def analyze_image(path: pathlib.Path) -> dict | None:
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

            top_dark = sum(1 for x in range(w) for y in (0, 1) if px[x, y] < dark) / (2 * w)
            bot_dark = sum(1 for x in range(w) for y in (h - 2, h - 1) if px[x, y] < dark) / (2 * w)
            left_dark = sum(1 for y in range(h) for x in (0, 1) if px[x, y] < dark) / (2 * h)
            right_dark = sum(1 for y in range(h) for x in (w - 2, w - 1) if px[x, y] < dark) / (2 * h)

            max_edge = max(top_dark, bot_dark, left_dark, right_dark)

            # Detect red answer-revealing highlight boxes from solution pages
            rgb = img.convert("RGB").resize((64, 64))
            rgb_px = list(rgb.getdata())
            red_box_px = sum(1 for r, g, b in rgb_px if r > 195 and g < 60 and b < 60) / len(rgb_px)

            if max_edge > 0.04 or red_box_px > 0.012:
                return {
                    "w": w,
                    "h": h,
                    "top": round(top_dark, 3),
                    "bot": round(bot_dark, 3),
                    "left": round(left_dark, 3),
                    "right": round(right_dark, 3),
                    "red_box": round(red_box_px, 3),
                    "score": round(max(max_edge, red_box_px * 5), 3),
                }
    except Exception:
        return None
    return None


def main() -> int:
    bank = json.loads(pathlib.Path("public/tsa-math-bank.json").read_text(encoding="utf-8"))
    findings = []
    seen = set()

    for q in bank:
        sec = (q.get("section") or "").upper()
        if sec not in {"TOAN", "KHOA_HOC"}:
            continue
        imgs = []
        if q.get("image"):
            imgs.append(q["image"])
        if q.get("image_url"):
            imgs.append(q["image_url"])
        imgs.extend(q.get("images") or [])

        for im in imgs:
            if not isinstance(im, str) or im.endswith(".svg") or im in seen:
                continue
            seen.add(im)
            res = analyze_image(pathlib.Path("public") / im.lstrip("/"))
            if res:
                findings.append({
                    "id": q["id"],
                    "section": sec,
                    "image": im,
                    "prompt": (q.get("prompt") or q.get("question") or "")[:90],
                    **res,
                })

    findings.sort(key=lambda x: (0 if x["section"] == "TOAN" else 1, -x["score"]))
    print(f"Found {len(findings)} candidate clipped/contaminated images (TOAN/KHOA_HOC):")
    for f in findings[:25]:
        print(f"  ID {f['id']} [{f['section']}] {f['image']} ({f['w']}x{f['h']}) edge={f['score']} (t={f['top']},b={f['bot']},l={f['left']},r={f['right']}) | {f['prompt']}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
