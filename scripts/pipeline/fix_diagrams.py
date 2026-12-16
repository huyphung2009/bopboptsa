"""Pure-Python diagram cleaner & tag stripper for public/tsa-math-bank.json.

1. Strips `[M1]`, `[M2]`, `[M3]`, `(HSA & TSA VN)`, and `Bài <N>.` from question text
   while preserving `difficulty`/`level` metadata.
2. Scans all referenced images in `public/tsa-math-bank.json` using Pillow + NumPy:
   - Detects A4 full-page PDF captures or text-heavy page screenshots.
   - Isolates and crops the main diagram/graph bounding box (excluding surrounding
     horizontal text lines) with a 16px margin.
   - Rejects questions whose images cannot be cleanly cropped or remain full-page
     PDF/text pages into `bank_rejected/tsa-math-bank.json`.
"""
from __future__ import annotations

import argparse
import json
import re
import sys
from pathlib import Path
from typing import Any

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]

DISPLAY_TAG_PATTERNS: tuple[re.Pattern[str], ...] = (
    re.compile(r"\[M[123]\]\s*", re.IGNORECASE),
    re.compile(r"\[Mức\s*[123]\]\s*", re.IGNORECASE),
    re.compile(r"\(HSA\s*&\s*TSA\s*VN\)\s*", re.IGNORECASE),
    re.compile(r"(?:^|\s)Bài\s+\d+\s*\.\s*", re.IGNORECASE),
)


def strip_display_tags(text: str) -> str:
    cleaned = text
    for pat in DISPLAY_TAG_PATTERNS:
        cleaned = pat.sub(" ", cleaned)
    return re.sub(r"[ \t]{2,}", " ", cleaned).strip()


def _horizontal_bands(ink: np.ndarray) -> list[tuple[int, int]]:
    """Return (y0, y1) inclusive-exclusive row bands containing ink pixels."""
    row_has_ink = ink.any(axis=1)
    bands: list[tuple[int, int]] = []
    in_band = False
    start = 0
    for y, val in enumerate(row_has_ink):
        if val and not in_band:
            start = y
            in_band = True
        elif not val and in_band:
            bands.append((start, y))
            in_band = False
    if in_band:
        bands.append((start, len(row_has_ink)))
    return bands


def _merge_nearby_bands(bands: list[tuple[int, int]], max_gap: int = 12) -> list[tuple[int, int]]:
    if not bands:
        return []
    merged = [bands[0]]
    for y0, y1 in bands[1:]:
        py0, py1 = merged[-1]
        if y0 - py1 <= max_gap:
            merged[-1] = (py0, y1)
        else:
            merged.append((y0, y1))
    return merged


def is_full_page_pdf(im: Image.Image) -> tuple[bool, float]:
    """Detect whether an image looks like a full A4 PDF page or text-heavy sheet."""
    w, h = im.size
    if w <= 0 or h <= 0:
        return True, 1.0
    gray = np.asarray(im.convert("L"))
    ink = gray < 235
    bands = _horizontal_bands(ink)
    thin_text_bands = sum(1 for y0, y1 in bands if 4 <= (y1 - y0) <= 32)
    text_ratio = thin_text_bands / max(len(bands), 1)

    aspect = h / w
    if (aspect >= 1.28 and h >= 850) or (w >= 1100 and h >= 1400):
        return True, text_ratio
    if len(bands) >= 10 and text_ratio >= 0.72 and h >= 650:
        return True, text_ratio
    return False, text_ratio


def crop_diagram_bbox(im: Image.Image, margin: int = 16) -> Image.Image | None:
    """Isolate and crop the primary non-text diagram/graph bounding box."""
    w, h = im.size
    gray = np.asarray(im.convert("L"))
    ink = gray < 235
    if not ink.any():
        return None

    # Merge nearby vertical ink bands; text lines stay thin (<= 34px) while diagrams are tall
    raw_bands = _horizontal_bands(ink)
    # Keep bands that are either tall graphic regions (> 38px) or close clusters of graphic strokes
    graphic_bands = [(y0, y1) for y0, y1 in _merge_nearby_bands(raw_bands, max_gap=10) if (y1 - y0) >= 65]
    if not graphic_bands:
        return None

    # Pick the largest graphic band by ink pixel count
    best_band = max(graphic_bands, key=lambda b: int(ink[b[0] : b[1], :].sum()))
    y0, y1 = best_band
    sub_ink = ink[y0:y1, :]
    col_has_ink = sub_ink.any(axis=0)
    xs = np.where(col_has_ink)[0]
    if xs.size == 0:
        return None
    x0, x1 = int(xs[0]), int(xs[-1]) + 1

    cw, ch = x1 - x0, y1 - y0
    if cw < 60 or ch < 60:
        return None

    crop_box = (
        max(0, x0 - margin),
        max(0, y0 - margin),
        min(w, x1 + margin),
        min(h, y1 + margin),
    )
    cropped = im.crop(crop_box)
    still_full, text_ratio = is_full_page_pdf(cropped)
    if still_full and text_ratio >= 0.65:
        return None
    return cropped


def process_bank(
    bank_path: Path,
    rejected_path: Path,
    public_dir: Path,
    dry_run: bool = False,
) -> dict[str, int]:
    data = json.loads(bank_path.read_text(encoding="utf-8-sig"))
    existing_rejected: list[dict[str, Any]] = []
    if rejected_path.is_file():
        existing_rejected = json.loads(rejected_path.read_text(encoding="utf-8-sig"))

    cropped_dir = public_dir / "exam-images" / "cropped"
    if not dry_run:
        cropped_dir.mkdir(parents=True, exist_ok=True)

    kept: list[dict[str, Any]] = []
    newly_rejected: list[dict[str, Any]] = []
    stats = {
        "total": len(data),
        "kept": 0,
        "rejected": 0,
        "tags_stripped": 0,
        "images_checked": 0,
        "images_cropped": 0,
    }
    crop_cache: dict[str, str | None] = {}

    for q in data:
        item = dict(q)
        for field in ("prompt", "question", "content"):
            if isinstance(item.get(field), str):
                cleaned = strip_display_tags(item[field])
                if cleaned != item[field]:
                    item[field] = cleaned
                    stats["tags_stripped"] += 1

        img_urls = list(
            dict.fromkeys(
                [u for u in (item.get("images") or []) + (item.get("group_images") or []) if isinstance(u, str) and u.strip()]
            )
        )
        reject_img = False
        new_urls: dict[str, str] = {}

        for url in img_urls:
            if not url.startswith("/"):
                continue
            stats["images_checked"] += 1
            if url in crop_cache:
                mapped = crop_cache[url]
                if mapped is None:
                    reject_img = True
                    break
                new_urls[url] = mapped
                continue

            src = (public_dir / url.lstrip("/")).resolve()
            if not src.is_file():
                crop_cache[url] = None
                reject_img = True
                break

            with Image.open(src) as im:
                full_page, _ = is_full_page_pdf(im)
                if not full_page:
                    crop_cache[url] = url
                    new_urls[url] = url
                    continue

                cropped = crop_diagram_bbox(im)
                if cropped is None:
                    crop_cache[url] = None
                    reject_img = True
                    break

                out_name = f"{src.stem}_crop.png"
                out_path = cropped_dir / out_name
                if not dry_run:
                    cropped.convert("RGB").save(out_path)
                rel = f"/exam-images/cropped/{out_name}"
                crop_cache[url] = rel
                new_urls[url] = rel
                stats["images_cropped"] += 1

        if reject_img:
            rej = dict(item)
            rej["reject_reasons"] = list(set(rej.get("reject_reasons", []) + ["full_page_pdf_or_unclean_diagram"]))
            newly_rejected.append(rej)
            stats["rejected"] += 1
            continue

        if new_urls:
            if isinstance(item.get("images"), list):
                item["images"] = [new_urls.get(u, u) for u in item["images"]]
            if isinstance(item.get("group_images"), list):
                item["group_images"] = [new_urls.get(u, u) for u in item["group_images"]]

        kept.append(item)
        stats["kept"] += 1

    if not dry_run:
        tmp = bank_path.with_suffix(".json.tmp")
        tmp.write_text(json.dumps(kept, ensure_ascii=False, indent=2), encoding="utf-8")
        tmp.replace(bank_path)

        if newly_rejected:
            merged_rej = existing_rejected + newly_rejected
            rejected_path.parent.mkdir(parents=True, exist_ok=True)
            rtmp = rejected_path.with_suffix(".json.tmp")
            rtmp.write_text(json.dumps(merged_rej, ensure_ascii=False, indent=2), encoding="utf-8")
            rtmp.replace(rejected_path)

    return stats


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Strip difficulty/tag clutter and crop/reject full-page PDF diagrams.")
    parser.add_argument("--bank", type=Path, default=ROOT / "public" / "tsa-math-bank.json")
    parser.add_argument("--rejected", type=Path, default=ROOT / "bank_rejected" / "tsa-math-bank.json")
    parser.add_argument("--public-dir", type=Path, default=ROOT / "public")
    parser.add_argument("--dry-run", action="store_true")
    args = parser.parse_args(argv)

    stats = process_bank(args.bank, args.rejected, args.public_dir, dry_run=args.dry_run)
    mode = "DRY-RUN" if args.dry_run else "SAVED"
    print(
        f"[{mode}] {args.bank.name}: total={stats['total']} kept={stats['kept']} "
        f"rejected={stats['rejected']} tags_stripped={stats['tags_stripped']} "
        f"images_checked={stats['images_checked']} images_cropped={stats['images_cropped']}"
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
