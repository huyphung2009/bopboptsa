"""Diagram bounding-box cropper for Step 2 (forbids saving full-page A4 PDF images)."""
from __future__ import annotations

from pathlib import Path
from PIL import Image

from fix_diagrams import crop_diagram_bbox, is_full_page_pdf


def save_cropped_diagram(source_path: Path, target_path: Path) -> bool:
    """Crop diagram bounding box and save to target_path.

    Returns False (and does not save) if source_path is an inseparable full-page PDF.
    """
    with Image.open(source_path) as im:
        full_page, _ = is_full_page_pdf(im)
        if full_page:
            cropped = crop_diagram_bbox(im)
            if cropped is None:
                return False
            out = cropped.convert("RGB")
        else:
            out = im.convert("RGB")

    target_path.parent.mkdir(parents=True, exist_ok=True)
    out.save(target_path)
    return True
