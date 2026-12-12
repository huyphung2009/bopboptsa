#!/usr/bin/env python3
"""
Strict TSA Autonomous PDF -> JSON & Image Pipeline.

Features:
1. Unified storage in `pdf_inbox/`, tracked via `processed_log.json` (filename + SHA-256).
2. Optional Google Drive folder/file download via `gdown` (`--drive-url`), skipping logged files.
3. 300 DPI rendering via PyMuPDF (`fitz`) and figure/graph/diagram cropping with 20px safety padding
   saved to `public/images/exams/<exam_id>/` and linked via `media_url`.
4. Gemini (`gemini-flash-latest` via `google-genai`) extraction enforcing strict TSA schema:
   - 3 sections: MATH_THINKING, READING_COMP, SCIENTIFIC_THINKING
   - 5 types: single_choice, multiple_choice, true_false, drag_and_drop, short_answer
     (with input_type, unit, accepted_answers)
5. Duplicate image prevention: if question.passage_id is not None and question.media_url == passage.media_url,
   strip it from the question (keep on passage only). Also supports cleaning all existing JSONs.
6. TSA Handbook PDFs (`SÃ¡ch TSA`, `Cáº©m nang`, etc.):
   - Extracts rubric, 3 cognitive levels (M1/M2/M3), taxonomy, scoring/percentile benchmarks -> `tsa_rubric.json`
   - Extracts 100% of example/practice questions into `bank/*.json` and `public/exams/`.
"""

from __future__ import annotations

import argparse
import hashlib
import io
import json
import os
import re
import shutil
import sys
import time
import unicodedata
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import pymupdf as fitz  # PyMuPDF
from dotenv import load_dotenv
from google import genai
from google.genai import types
from PIL import Image

if sys.platform == "win32":
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    sys.stderr.reconfigure(encoding="utf-8", errors="replace")

ROOT = Path(__file__).resolve().parent.parent
PDF_INBOX = ROOT / "pdf_inbox"
GDRIVE_DIR = PDF_INBOX / "gdrive"
PROCESSED_LOG_PATH = ROOT / "processed_log.json"
BANK_DIR = ROOT / "bank"
PUBLIC_EXAMS_DIR = ROOT / "public" / "exams"
PUBLIC_IMAGES_EXAMS_DIR = ROOT / "public" / "images" / "exams"
MANIFEST_PATH = PUBLIC_EXAMS_DIR / "manifest.json"
RUBRIC_PATH = ROOT / "tsa_rubric.json"
PUBLIC_RUBRIC_PATH = ROOT / "public" / "tsa_rubric.json"

GEMINI_MODEL = "gemini-3.7-flash"
DPI_RENDER = 300
DPI_AI_PREVIEW = 150
CROP_PADDING_PX = 20

VALID_SECTIONS = ("MATH_THINKING", "READING_COMP", "SCIENTIFIC_THINKING")
SECTION_TITLES = {
    "MATH_THINKING": "Pháº§n 1: TÆ° duy ToÃ¡n há»c",
    "READING_COMP": "Pháº§n 2: TÆ° duy Äá»c hiá»ƒu",
    "SCIENTIFIC_THINKING": "Pháº§n 3: TÆ° duy Khoa há»c",
}
SECTION_DURATIONS = {
    "MATH_THINKING": 60,
    "READING_COMP": 30,
    "SCIENTIFIC_THINKING": 60,
}
VALID_TYPES = (
    "single_choice",
    "multiple_choice",
    "true_false",
    "drag_and_drop",
    "short_answer",
)

HANDBOOK_PATTERN = re.compile(
    r"(cáº©m\s*nang|cam\s*nang|sÃ¡ch\s*tsa|sach\s*tsa|tá»•ng\s*Ã´n|110\s*chá»§\s*Ä‘á»|ebook|red-series)",
    re.IGNORECASE,
)


def load_env_key() -> str:
    load_dotenv(ROOT / ".env")
    key = os.getenv("GEMINI_API_KEY", "").strip()
    if not key:
        raise RuntimeError("GEMINI_API_KEY is not set in .env")
    return key


def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(1024 * 1024), b""):
            h.update(chunk)
    return h.hexdigest()


def slugify(text: str, max_len: int = 48) -> str:
    norm = unicodedata.normalize("NFD", text)
    ascii_str = "".join(c for c in norm if unicodedata.category(c) != "Mn")
    ascii_str = ascii_str.replace("Ä‘", "d").replace("Ä", "D").lower()
    slug = re.sub(r"[^a-z0-9]+", "-", ascii_str).strip("-")
    return slug[:max_len].strip("-") or "tsa-exam"


def load_processed_log() -> dict[str, Any]:
    if PROCESSED_LOG_PATH.exists():
        try:
            data = json.loads(PROCESSED_LOG_PATH.read_text(encoding="utf-8"))
            if isinstance(data, dict):
                data.setdefault("files", {})
                data.setdefault("by_filename", {})
                return data
        except Exception:
            pass
    return {"files": {}, "by_filename": {}}


def save_processed_log(log: dict[str, Any]) -> None:
    PROCESSED_LOG_PATH.write_text(
        json.dumps(log, ensure_ascii=False, indent=2), encoding="utf-8"
    )


def is_already_processed(path: Path, file_hash: str, log: dict[str, Any]) -> bool:
    if file_hash in log.get("files", {}):
        return True
    rel = path.relative_to(PDF_INBOX).as_posix() if PDF_INBOX in path.parents else path.name
    if rel in log.get("by_filename", {}) or path.name in log.get("by_filename", {}):
        return True
    return False


def mark_processed(
    path: Path,
    file_hash: str,
    log: dict[str, Any],
    *,
    kind: str,
    exam_id: str | None = None,
    questions_added: int = 0,
) -> None:
    rel = path.relative_to(PDF_INBOX).as_posix() if PDF_INBOX in path.parents else path.name
    entry = {
        "filename": path.name,
        "relative_path": rel,
        "sha256": file_hash,
        "processed_at": datetime.now(timezone.utc).isoformat(),
        "kind": kind,
        "exam_id": exam_id,
        "questions_added": questions_added,
    }
    log.setdefault("files", {})[file_hash] = entry
    log.setdefault("by_filename", {})[rel] = file_hash
    log["by_filename"][path.name] = file_hash
    save_processed_log(log)


def mark_root_inbox_as_processed(log: dict[str, Any]) -> int:
    """Record already-processed root PDFs moved from processed_pdfs/ if not yet logged."""
    count = 0
    for p in sorted(PDF_INBOX.glob("*.pdf")):
        h = sha256_file(p)
        if not is_already_processed(p, h, log):
            mark_processed(p, h, log, kind="legacy_processed", exam_id=None, questions_added=0)
            count += 1
    return count


def download_drive_url(drive_url: str, log: dict[str, Any]) -> list[Path]:
    """Download public Google Drive folder or file into pdf_inbox/gdrive/ using gdown."""
    import gdown

    GDRIVE_DIR.mkdir(parents=True, exist_ok=True)
    before = {p.resolve() for p in PDF_INBOX.rglob("*.pdf")}

    is_folder = "/folders/" in drive_url or "drive.google.com/drive/u/" in drive_url and "/folders/" in drive_url
    if is_folder:
        downloaded = gdown.download_folder(
            url=drive_url,
            output=str(GDRIVE_DIR),
            quiet=False,
            use_cookies=False,
            remaining_ok=True,
        )
        paths = [Path(p) for p in (downloaded or []) if str(p).lower().endswith(".pdf")]
    else:
        out_path = gdown.download(url=drive_url, output=str(GDRIVE_DIR) + os.sep, quiet=False, fuzzy=True)
        paths = [Path(out_path)] if out_path and str(out_path).lower().endswith(".pdf") else []

    after = {p.resolve() for p in PDF_INBOX.rglob("*.pdf")}
    new_files = sorted(after - before)
    for p in paths:
        if p.exists() and p.resolve() not in after:
            new_files.append(p.resolve())

    # Deduplicate & skip files already in processed_log.json
    kept: list[Path] = []
    for p in new_files:
        if not p.exists():
            continue
        h = sha256_file(p)
        if is_already_processed(p, h, log):
            continue
        kept.append(p)
    return kept


def clean_duplicate_images_in_exam_dict(data: dict[str, Any]) -> tuple[dict[str, Any], int]:
    """
    Enforce: If question.passage_id is not None and question.media_url == passage.media_url
    (or in passage.images), remove it from the question.
    """
    passages = data.get("passages") or []
    questions = data.get("questions") or []
    passage_imgs: dict[str, set[str]] = {}
    for p in passages:
        if not isinstance(p, dict):
            continue
        pid = str(p.get("id") or p.get("passage_id") or "").strip()
        if not pid:
            continue
        imgs = set()
        if isinstance(p.get("media_url"), str) and p["media_url"].strip():
            imgs.add(p["media_url"].strip())
        for im in p.get("images") or []:
            if isinstance(im, str) and im.strip():
                imgs.add(im.strip())
        passage_imgs[pid] = imgs

    cleaned_count = 0
    for q in questions:
        if not isinstance(q, dict):
            continue
        pid = q.get("passage_id") if q.get("passage_id") is not None else q.get("passageId")
        if pid is None or str(pid).strip() == "":
            continue
        p_set = passage_imgs.get(str(pid).strip(), set())
        if not p_set:
            continue

        changed = False
        q_media = q.get("media_url")
        if isinstance(q_media, str) and q_media.strip() in p_set:
            q["media_url"] = None
            changed = True

        q_imgs = q.get("images")
        if isinstance(q_imgs, list):
            filtered = [im for im in q_imgs if not (isinstance(im, str) and im.strip() in p_set)]
            if len(filtered) != len(q_imgs):
                q["images"] = filtered
                changed = True
            if q.get("media_url") is None and filtered:
                q["media_url"] = filtered[0]

        if changed:
            cleaned_count += 1

    return data, cleaned_count


def clean_all_existing_json_files() -> dict[str, int]:
    """Clean duplicate passage/question images across public/exams/*.json and bank/*.json."""
    exams_cleaned = 0
    questions_cleaned = 0

    if PUBLIC_EXAMS_DIR.exists():
        for json_path in sorted(PUBLIC_EXAMS_DIR.glob("*.json")):
            if json_path.name == "manifest.json":
                continue
            try:
                data = json.loads(json_path.read_text(encoding="utf-8"))
                if not isinstance(data, dict):
                    continue
                _, cnt = clean_duplicate_images_in_exam_dict(data)
                if cnt > 0:
                    json_path.write_text(
                        json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8"
                    )
                    exams_cleaned += 1
                    questions_cleaned += cnt
            except Exception:
                continue

    if BANK_DIR.exists():
        for bname in ("toan.json", "doc_hieu.json", "khoa_hoc.json"):
            bp = BANK_DIR / bname
            if not bp.exists():
                continue
            try:
                items = json.loads(bp.read_text(encoding="utf-8"))
                if not isinstance(items, list):
                    continue
                # Build passage figure sets per passage_id if present
                passage_figs: dict[str, set[str]] = {}
                for it in items:
                    if not isinstance(it, dict):
                        continue
                    pid = it.get("passage_id")
                    if pid and isinstance(it.get("passage_figures"), list):
                        passage_figs.setdefault(str(pid), set()).update(
                            str(x) for x in it["passage_figures"] if x
                        )
                changed = 0
                for it in items:
                    if not isinstance(it, dict):
                        continue
                    pid = it.get("passage_id")
                    if not pid:
                        continue
                    p_set = passage_figs.get(str(pid), set())
                    if not p_set:
                        continue
                    if isinstance(it.get("media_url"), str) and it["media_url"] in p_set:
                        it["media_url"] = None
                        changed += 1
                    if isinstance(it.get("figures"), list):
                        new_figs = [f for f in it["figures"] if str(f) not in p_set]
                        if len(new_figs) != len(it["figures"]):
                            it["figures"] = new_figs
                            changed += 1
                if changed > 0:
                    bp.write_text(
                        json.dumps(items, ensure_ascii=False, indent=2), encoding="utf-8"
                    )
                    questions_cleaned += changed
            except Exception:
                continue

    return {"exams_cleaned": exams_cleaned, "questions_cleaned": questions_cleaned}


def render_page_image(page: fitz.Page, dpi: int) -> Image.Image:
    zoom = dpi / 72.0
    pix = page.get_pixmap(matrix=fitz.Matrix(zoom, zoom), alpha=False)
    return Image.open(io.BytesIO(pix.tobytes("png"))).convert("RGB")


def crop_figure_300dpi(
    page: fitz.Page,
    bbox_norm: list[float],
    out_path: Path,
    padding_px: int = CROP_PADDING_PX,
) -> str | None:
    """
    Crop normalized bbox [ymin, xmin, ymax, xmax] (0-1000) from 300 DPI page render
    with 20px safety padding. Returns web-relative path or None if invalid.
    """
    if not isinstance(bbox_norm, (list, tuple)) or len(bbox_norm) != 4:
        return None
    try:
        ymin, xmin, ymax, xmax = [float(v) for v in bbox_norm]
    except (TypeError, ValueError):
        return None

    # Clamp normalized coords
    ymin = max(0.0, min(1000.0, ymin))
    xmin = max(0.0, min(1000.0, xmin))
    ymax = max(0.0, min(1000.0, ymax))
    xmax = max(0.0, min(1000.0, xmax))
    if ymax - ymin < 15 or xmax - xmin < 15:
        return None
    # Prevent accidental full-page screenshot (>92% width AND >92% height)
    if (ymax - ymin) > 920 and (xmax - xmin) > 920:
        return None

    img = render_page_image(page, DPI_RENDER)
    w, h = img.size
    x0 = max(0, int((xmin / 1000.0) * w) - padding_px)
    y0 = max(0, int((ymin / 1000.0) * h) - padding_px)
    x1 = min(w, int((xmax / 1000.0) * w) + padding_px)
    y1 = min(h, int((ymax / 1000.0) * h) + padding_px)
    if x1 - x0 < 20 or y1 - y0 < 20:
        return None

    out_path.parent.mkdir(parents=True, exist_ok=True)
    cropped = img.crop((x0, y0, x1, y1))
    cropped.save(out_path, format="PNG", optimize=True)
    rel = out_path.relative_to(ROOT / "public").as_posix()
    return f"/{rel}"


def call_gemini_json(
    client: genai.Client,
    contents: list[Any],
    system_instruction: str,
    retries: int = 4,
) -> dict[str, Any]:
    last_err: Exception | None = None
    for attempt in range(retries):
        try:
            resp = client.models.generate_content(
                model=GEMINI_MODEL,
                contents=contents,
                config=types.GenerateContentConfig(
                    system_instruction=system_instruction,
                    response_mime_type="application/json",
                    temperature=0.1,
                ),
            )
            raw_text = (resp.text or "").strip()
            if not raw_text:
                raise ValueError("Empty response text from Gemini")
            # Strip markdown fences if any
            if raw_text.startswith("```"):
                raw_text = re.sub(r"^```(?:json)?\s*", "", raw_text)
                raw_text = re.sub(r"\s*```$", "", raw_text)
            try:
                return json.loads(raw_text)
            except json.JSONDecodeError:
                start_i = raw_text.find("{")
                end_i = raw_text.rfind("}")
                if start_i != -1 and end_i > start_i:
                    return json.loads(raw_text[start_i : end_i + 1])
                raise
        except Exception as e:
            last_err = e
            msg = str(e)
            if "429" in msg or "RESOURCE_EXHAUSTED" in msg:
                wait = 45
            else:
                wait = min(30, 2 ** (attempt + 1))
            time.sleep(wait)
    raise RuntimeError(f"Gemini call failed after {retries} attempts: {last_err}")


EXAM_SYSTEM_PROMPT = """Báº¡n lÃ  chuyÃªn gia sá»‘ hÃ³a Ä‘á» thi ÄÃ¡nh giÃ¡ TÆ° duy (TSA - Äáº¡i há»c BÃ¡ch khoa HÃ  Ná»™i).
HÃ£y trÃ­ch xuáº¥t 100% nguyÃªn báº£n cÃ¢u há»i, ngá»¯ liá»‡u, báº£ng sá»‘ liá»‡u (dáº¡ng Markdown/HTML table sáº¡ch), cÃ´ng thá»©c toÃ¡n/hÃ³a/lÃ½ (chuáº©n LaTeX `$...$` hoáº·c `$$...$$`).
TUYá»†T Äá»I KHÃ”NG:
- KhÃ´ng tÃ³m táº¯t, khÃ´ng cáº¯t bá»›t cÃ¢u, khÃ´ng tá»± bá»‹a cÃ¢u hoáº·c bá»‹a Ä‘Ã¡p Ã¡n.
- KhÃ´ng giá»¯ láº¡i header/footer, sá»‘ trang, watermark, hoáº·c kháº©u hiá»‡u Ä‘á»™ng viÃªn.
- Náº¿u cÃ¢u khÃ´ng cÃ³ Ä‘Ã¡p Ã¡n trong Ä‘á», ghi `correctOption: "CHUA_CO_DAP_AN"` hoáº·c `accepted_answers: ["CHUA_CO_DAP_AN"]`.

Cáº¤U TRÃšC Báº®T BUá»˜C (JSON):
{
  "title": "TÃªn Ä‘á» thi",
  "passages": [
    {
      "id": "p1",
      "title": "TiÃªu Ä‘á» ngá»¯ liá»‡u / thÃ­ nghiá»‡m",
      "sectionId": "READING_COMP" | "SCIENTIFIC_THINKING" | "MATH_THINKING",
      "content": "ToÃ n vÄƒn ngá»¯ liá»‡u 100% nguyÃªn báº£n...",
      "figure_page": 1,
      "figure_bbox": [ymin, xmin, ymax, xmax]
    }
  ],
  "questions": [
    {
      "question_number": 1,
      "sectionId": "MATH_THINKING" | "READING_COMP" | "SCIENTIFIC_THINKING",
      "type": "single_choice" | "multiple_choice" | "true_false" | "drag_and_drop" | "short_answer",
      "passage_id": "p1" | null,
      "prompt": "Ná»™i dung cÃ¢u há»i nguyÃªn báº£n (vá»›i drag_and_drop dÃ¹ng [[blank_1]], [[blank_2]]...)",
      "options": [{"id": "A", "text": "..."}, ...],
      "correctOption": "A",
      "correct_answers": ["A", "C"],
      "statements": [{"id": "a", "text": "...", "correct": true}, ...],
      "wordBank": ["tá»« 1", "tá»« 2"],
      "blanks": [{"id": "blank_1", "correctWord": "tá»« 1"}],
      "input_type": "number" | "text",
      "unit": "cm" | null,
      "accepted_answers": ["12.5", "12,5"],
      "topic": "Giai_tich_Ham_so | ...",
      "difficulty": "M1" | "M2" | "M3",
      "subject": "LY" | "HOA" | "SINH" | null,
      "explanation": "[Dáº¡ng cÃ¢u & Cáº¥p Ä‘á»™: ...]\\n[Báº«y thÆ°á»ng gáº·p: ...]\\n[Giáº£i chi tiáº¿t]: ...\\n[Loáº¡i trá»« Ä‘Ã¡p Ã¡n nhiá»…u]: ...",
      "figure_page": 2,
      "figure_bbox": [ymin, xmin, ymax, xmax]
    }
  ]
}

QUY Táº®C HÃŒNH áº¢NH (`figure_page`, `figure_bbox`):
- `figure_page` lÃ  sá»‘ trang PDF thá»±c táº¿ (1-indexed theo danh sÃ¡ch trang Ä‘Æ°á»£c gá»­i).
- `figure_bbox` lÃ  tá»a Ä‘á»™ chuáº©n hÃ³a `[ymin, xmin, ymax, xmax]` tá»« 0 Ä‘áº¿n 1000 CHá»ˆ BAO QUANH vÃ¹ng hÃ¬nh váº½/Ä‘á»“ thá»‹/sÆ¡ Ä‘á»“/báº£ng áº£nh thá»±c táº¿ (KHÃ”NG chá»¥p cáº£ trang chá»¯). Náº¿u khÃ´ng cÃ³ hÃ¬nh, Ä‘á»ƒ `figure_page: null, figure_bbox: null`.
- Náº¿u hÃ¬nh thuá»™c ngá»¯ liá»‡u (`passage`), chá»‰ gáº¯n `figure_bbox` vÃ o `passage`, KHÃ”NG gáº¯n láº¡i vÃ o cÃ¡c cÃ¢u há»i con cÃ³ `passage_id` Ä‘Ã³.
"""


def normalize_extracted_exam(
    exam_id: str,
    title: str,
    raw_passages: list[dict[str, Any]],
    raw_questions: list[dict[str, Any]],
    doc: fitz.Document,
) -> tuple[dict[str, Any], int]:
    """Convert Gemini output into strict TSA JSON and crop 300 DPI + 20px figures."""
    img_dir = PUBLIC_IMAGES_EXAMS_DIR / exam_id
    fig_counter = 0
    cropped_count = 0

    passages: list[dict[str, Any]] = []
    seen_p_ids: set[str] = set()
    for idx, p in enumerate(raw_passages):
        if not isinstance(p, dict):
            continue
        pid = str(p.get("id") or f"p{idx + 1}").strip()
        if pid in seen_p_ids:
            continue
        seen_p_ids.add(pid)
        sec_id = str(p.get("sectionId") or "READING_COMP").strip()
        if sec_id not in VALID_SECTIONS:
            sec_id = "READING_COMP"

        media_url: str | None = None
        images: list[str] = []
        fpage = p.get("figure_page")
        fbbox = p.get("figure_bbox")
        if isinstance(fpage, int) and 1 <= fpage <= len(doc) and isinstance(fbbox, list):
            fig_counter += 1
            out_img = img_dir / f"fig_{fig_counter:03d}.png"
            cropped_rel = crop_figure_300dpi(doc[fpage - 1], fbbox, out_img)
            if cropped_rel:
                media_url = cropped_rel
                images = [cropped_rel]
                cropped_count += 1

        passages.append(
            {
                "id": pid,
                "title": str(p.get("title") or f"Ngá»¯ liá»‡u {idx + 1}").strip(),
                "section": SECTION_TITLES[sec_id],
                "sectionId": sec_id,
                "content": str(p.get("content") or "").strip(),
                "media_url": media_url,
                "images": images,
            }
        )

    questions: list[dict[str, Any]] = []
    for idx, q in enumerate(raw_questions):
        if not isinstance(q, dict):
            continue
        sec_id = str(q.get("sectionId") or "MATH_THINKING").strip()
        if sec_id not in VALID_SECTIONS:
            sec_id = "MATH_THINKING"

        qtype = str(q.get("type") or "single_choice").strip().lower()
        if qtype == "multiple_choice_multi":
            qtype = "multiple_choice"
        if qtype == "drag_drop":
            qtype = "drag_and_drop"
        if qtype not in VALID_TYPES:
            qtype = "single_choice"

        pid_raw = q.get("passage_id")
        pid = str(pid_raw).strip() if pid_raw not in (None, "", "null") else None

        media_url = None
        images = []
        fpage = q.get("figure_page")
        fbbox = q.get("figure_bbox")
        if isinstance(fpage, int) and 1 <= fpage <= len(doc) and isinstance(fbbox, list):
            fig_counter += 1
            out_img = img_dir / f"fig_{fig_counter:03d}.png"
            cropped_rel = crop_figure_300dpi(doc[fpage - 1], fbbox, out_img)
            if cropped_rel:
                media_url = cropped_rel
                images = [cropped_rel]
                cropped_count += 1

        q_obj: dict[str, Any] = {
            "id": f"{exam_id}-q{idx + 1:03d}",
            "type": qtype,
            "section": SECTION_TITLES[sec_id],
            "sectionId": sec_id,
            "passage_id": pid,
            "passageId": pid,
            "prompt": str(q.get("prompt") or "").strip(),
            "media_url": media_url,
            "images": images,
            "topic": q.get("topic") or "Tong_hop",
            "difficulty": q.get("difficulty") if q.get("difficulty") in ("M1", "M2", "M3") else "M2",
            "subject": q.get("subject"),
            "explanation": str(q.get("explanation") or "").strip(),
            "points": 1,
        }

        if qtype in ("single_choice", "multiple_choice"):
            opts = q.get("options") if isinstance(q.get("options"), list) else []
            q_obj["options"] = opts
            if qtype == "single_choice":
                q_obj["correctOption"] = str(q.get("correctOption") or "CHUA_CO_DAP_AN").strip()
            else:
                ca = q.get("correct_answers") or q.get("correctAnswers") or []
                q_obj["correctAnswers"] = [str(x) for x in ca] if isinstance(ca, list) else []
        elif qtype == "true_false":
            q_obj["statements"] = q.get("statements") if isinstance(q.get("statements"), list) else []
        elif qtype == "drag_and_drop":
            q_obj["wordBank"] = q.get("wordBank") if isinstance(q.get("wordBank"), list) else []
            q_obj["blanks"] = q.get("blanks") if isinstance(q.get("blanks"), list) else []
        elif qtype == "short_answer":
            q_obj["input_type"] = q.get("input_type") if q.get("input_type") in ("number", "text") else "number"
            q_obj["unit"] = q.get("unit") if q.get("unit") else None
            acc = q.get("accepted_answers") or q.get("correctAnswers") or ["CHUA_CO_DAP_AN"]
            q_obj["accepted_answers"] = [str(x) for x in acc] if isinstance(acc, list) else [str(acc)]
            q_obj["correctAnswers"] = q_obj["accepted_answers"]

        questions.append(q_obj)

    active_sec_ids = [s for s in VALID_SECTIONS if any(q["sectionId"] == s for q in questions)]
    if not active_sec_ids:
        active_sec_ids = list(VALID_SECTIONS)
    sections = [
        {
            "id": s,
            "title": SECTION_TITLES[s],
            "duration_minutes": SECTION_DURATIONS[s],
        }
        for s in active_sec_ids
    ]

    exam_obj = {
        "id": exam_id,
        "title": title,
        "description": f"Äá» TSA chuáº©n hÃ³a 300 DPI ({len(questions)} cÃ¢u).",
        "exam_type": "TSA",
        "section": "Tá»•ng há»£p" if len(sections) > 1 else sections[0]["title"],
        "duration_minutes": sum(s["duration_minutes"] for s in sections),
        "anti_cheat": True,
        "sections": sections,
        "passages": passages,
        "questions": questions,
        "created_at": datetime.now(timezone.utc).isoformat(),
    }

    exam_obj, _ = clean_duplicate_images_in_exam_dict(exam_obj)
    return exam_obj, cropped_count


def load_existing_6digit_ids() -> set[int]:
    used: set[int] = set()
    if not BANK_DIR.exists():
        return used
    for bname in ("toan.json", "doc_hieu.json", "khoa_hoc.json"):
        bp = BANK_DIR / bname
        if not bp.exists():
            continue
        try:
            items = json.loads(bp.read_text(encoding="utf-8"))
            if isinstance(items, list):
                for it in items:
                    if isinstance(it, dict) and isinstance(it.get("id"), int):
                        used.add(it["id"])
        except Exception:
            pass
    return used


def next_unique_6digit_id(used: set[int]) -> int:
    import random

    for _ in range(10000):
        cand = random.randint(100000, 999999)
        if cand not in used:
            used.add(cand)
            return cand
    for cand in range(100000, 1000000):
        if cand not in used:
            used.add(cand)
            return cand
    raise RuntimeError("Exhausted 6-digit IDs")


def append_exam_to_bank(exam_obj: dict[str, Any], source_name: str) -> dict[str, int]:
    """Append extracted questions into bank/toan.json, bank/doc_hieu.json, bank/khoa_hoc.json."""
    BANK_DIR.mkdir(parents=True, exist_ok=True)
    used_ids = load_existing_6digit_ids()

    passages_by_id = {p["id"]: p for p in exam_obj.get("passages", []) if isinstance(p, dict)}
    buckets: dict[str, list[dict[str, Any]]] = {
        "toan.json": [],
        "doc_hieu.json": [],
        "khoa_hoc.json": [],
    }
    for fname in list(buckets.keys()):
        fp = BANK_DIR / fname
        if fp.exists():
            try:
                data = json.loads(fp.read_text(encoding="utf-8"))
                if isinstance(data, list):
                    buckets[fname] = data
            except Exception:
                pass

    type_map = {
        "single_choice": "Trac_nghiem_1_dap_an",
        "multiple_choice": "Chon_nhieu_dap_an",
        "true_false": "Dung_Sai_4_y",
        "drag_and_drop": "Keo_tha",
        "short_answer": "Dien_dap_an_ngan",
    }

    added = {"toan": 0, "doc_hieu": 0, "khoa_hoc": 0}
    for q in exam_obj.get("questions", []):
        sec = q.get("sectionId", "MATH_THINKING")
        pid = q.get("passage_id")
        p_obj = passages_by_id.get(pid) if pid else None
        q_figs = q.get("images") or []
        if q.get("type") == "single_choice":
            ans = q.get("correctOption", "CHUA_CO_DAP_AN")
        elif q.get("type") == "multiple_choice":
            ans = q.get("correctAnswers", [])
        elif q.get("type") == "true_false":
            ans = [bool(s.get("correct")) for s in q.get("statements", [])]
        elif q.get("type") == "drag_and_drop":
            ans = q.get("blanks", [])
        else:
            ans = q.get("accepted_answers", ["CHUA_CO_DAP_AN"])

        entry: dict[str, Any] = {
            "id": next_unique_6digit_id(used_ids),
            "source": source_name,
            "topic": q.get("topic", "Tong_hop"),
            "difficulty": q.get("difficulty", "M2"),
            "question_type": type_map.get(q.get("type", "single_choice"), "Trac_nghiem_1_dap_an"),
            "content": q.get("prompt", ""),
            "options": q.get("options", []),
            "statements": q.get("statements"),
            "wordBank": q.get("wordBank"),
            "blanks": q.get("blanks"),
            "input_type": q.get("input_type"),
            "unit": q.get("unit"),
            "accepted_answers": q.get("accepted_answers"),
            "answer": ans,
            "solution": q.get("explanation", ""),
            "figures": q_figs,
            "media_url": q.get("media_url"),
        }

        if sec == "MATH_THINKING":
            entry["section"] = "TOAN"
            buckets["toan.json"].append(entry)
            added["toan"] += 1
        elif sec == "READING_COMP":
            entry["section"] = "DOC_HIEU"
            entry["passage_id"] = pid
            entry["passage_text"] = p_obj.get("content", "") if p_obj else ""
            buckets["doc_hieu.json"].append(entry)
            added["doc_hieu"] += 1
        else:
            entry["section"] = "KHOA_HOC"
            entry["subject"] = q.get("subject") or "LY"
            entry["passage_id"] = pid
            entry["passage_text"] = p_obj.get("content", "") if p_obj else ""
            if p_obj and p_obj.get("images"):
                entry["passage_figures"] = p_obj["images"]
            buckets["khoa_hoc.json"].append(entry)
            added["khoa_hoc"] += 1

    for fname, items in buckets.items():
        (BANK_DIR / fname).write_text(
            json.dumps(items, ensure_ascii=False, indent=2), encoding="utf-8"
        )

    # Sync public/tsa-math-bank.json so "Äá»“ng bá»™ kho chuáº©n" on web reflects new questions immediately
    rebuild_script = ROOT / "scripts" / "rebuild-web-bank.mjs"
    if rebuild_script.exists():
        import subprocess

        subprocess.run(["node", str(rebuild_script)], cwd=str(ROOT), check=False)

    return added


def publish_exam_to_web(exam_obj: dict[str, Any]) -> None:
    PUBLIC_EXAMS_DIR.mkdir(parents=True, exist_ok=True)
    exam_id = exam_obj["id"]
    out_file = PUBLIC_EXAMS_DIR / f"{exam_id}.json"
    out_file.write_text(json.dumps(exam_obj, ensure_ascii=False, indent=2), encoding="utf-8")

    manifest: list[dict[str, Any]] = []
    if MANIFEST_PATH.exists():
        try:
            loaded = json.loads(MANIFEST_PATH.read_text(encoding="utf-8"))
            if isinstance(loaded, list):
                manifest = loaded
        except Exception:
            pass

    entry = {
        "id": exam_id,
        "title": exam_obj["title"],
        "file": f"/exams/{exam_id}.json",
        "exam_type": "TSA",
        "duration_minutes": exam_obj["duration_minutes"],
        "question_count": len(exam_obj.get("questions", [])),
        "created_at": exam_obj.get("created_at") or datetime.now(timezone.utc).isoformat(),
    }
    manifest = [m for m in manifest if m.get("id") != exam_id]
    manifest.append(entry)
    MANIFEST_PATH.write_text(
        json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8"
    )


def extract_pdf_exam(
    pdf_path: Path,
    client: genai.Client,
    *,
    exam_id_override: str | None = None,
    title_override: str | None = None,
    batch_size: int = 5,
    max_pages: int | None = None,
) -> tuple[dict[str, Any], int]:
    """Process a TSA exam or exercise PDF in page batches at 150 DPI preview + 300 DPI crop."""
    doc = fitz.open(pdf_path)
    total_pages = len(doc) if max_pages is None else min(len(doc), max_pages)
    exam_id = exam_id_override or f"tsa-{slugify(pdf_path.stem)}"
    title = title_override or pdf_path.stem

    all_passages: list[dict[str, Any]] = []
    all_questions: list[dict[str, Any]] = []

    for start in range(0, total_pages, batch_size):
        end = min(total_pages, start + batch_size)
        contents: list[Any] = []
        page_texts: list[str] = []

        for p_idx in range(start, end):
            page = doc[p_idx]
            p_num = p_idx + 1
            preview_img = render_page_image(page, DPI_AI_PREVIEW)
            buf = io.BytesIO()
            preview_img.save(buf, format="JPEG", quality=85)
            contents.append(
                types.Part.from_bytes(data=buf.getvalue(), mime_type="image/jpeg")
            )
            txt = page.get_text("text").strip()
            if txt:
                page_texts.append(f"--- TRANG {p_num} ---\n{txt[:4500]}")

        prompt_note = (
            f"ÄÃ¢y lÃ  cÃ¡c trang {start + 1} Ä‘áº¿n {end} (tá»•ng {total_pages} trang) cá»§a tÃ i liá»‡u '{pdf_path.name}'. "
            f"HÃ£y dÃ¹ng sá»‘ trang thá»±c táº¿ ({start + 1}..{end}) cho `figure_page`. "
            "TrÃ­ch xuáº¥t toÃ n bá»™ ngá»¯ liá»‡u vÃ  cÃ¢u há»i xuáº¥t hiá»‡n trong cÃ¡c trang nÃ y."
        )
        if page_texts:
            prompt_note += "\n\nText tham chiáº¿u tá»« PDF:\n" + "\n".join(page_texts)
        contents.append(prompt_note)

        batch_res = call_gemini_json(client, contents, EXAM_SYSTEM_PROMPT)
        if isinstance(batch_res.get("passages"), list):
            all_passages.extend(batch_res["passages"])
        if isinstance(batch_res.get("questions"), list):
            all_questions.extend(batch_res["questions"])

    exam_obj, cropped_count = normalize_extracted_exam(
        exam_id=exam_id,
        title=title,
        raw_passages=all_passages,
        raw_questions=all_questions,
        doc=doc,
    )
    doc.close()
    return exam_obj, cropped_count


RUBRIC_SYSTEM_PROMPT = """Báº¡n lÃ  chuyÃªn gia phÃ¢n tÃ­ch Cáº©m nang ÄÃ¡nh giÃ¡ TÆ° duy (TSA - ÄHBK HÃ  Ná»™i).
Tá»« cÃ¡c trang Cáº©m nang Ä‘Æ°á»£c cung cáº¥p, hÃ£y trÃ­ch xuáº¥t chuáº©n hÃ³a thÃ nh JSON rubric TSA gá»“m:
{
  "version": "2025-2026",
  "cognitive_levels": [
    {
      "code": "M1",
      "name": "TÆ° duy tÃ¡i hiá»‡n",
      "ratio_pct": 40,
      "irt_weight": 1.0,
      "verbs": ["..."],
      "description": "..."
    },
    {"code": "M2", "name": "TÆ° duy suy luáº­n", "ratio_pct": 30, "irt_weight": 1.3, "verbs": ["..."], "description": "..."},
    {"code": "M3", "name": "TÆ° duy báº­c cao", "ratio_pct": 30, "irt_weight": 1.65, "verbs": ["..."], "description": "..."}
  ],
  "sections": {
    "MATH_THINKING": {"title": "TÆ° duy ToÃ¡n há»c", "questions": 40, "duration_minutes": 60, "topics": ["..."]},
    "READING_COMP": {"title": "TÆ° duy Äá»c hiá»ƒu", "questions": 20, "duration_minutes": 30, "topics": ["..."]},
    "SCIENTIFIC_THINKING": {"title": "TÆ° duy Khoa há»c", "questions": 40, "duration_minutes": 60, "topics": ["..."]}
  },
  "percentile_benchmarks": [
    {"min_score": 85, "percentile_top": 1, "tier": "Top 1% Â· Xuáº¥t sáº¯c", "hust_readiness": "..."},
    {"min_score": 75, "percentile_top": 5, "tier": "Top 5% Â· Ráº¥t tá»‘t", "hust_readiness": "..."},
    {"min_score": 65, "percentile_top": 15, "tier": "Top 15% Â· KhÃ¡ giá»i", "hust_readiness": "..."},
    {"min_score": 55, "percentile_top": 35, "tier": "Top 35% Â· Trung bÃ¬nh khÃ¡", "hust_readiness": "..."},
    {"min_score": 45, "percentile_top": 60, "tier": "Top 60% Â· Trung bÃ¬nh", "hust_readiness": "..."},
    {"min_score": 0, "percentile_top": 80, "tier": "Cáº§n cá»§ng cá»‘ ná»n táº£ng", "hust_readiness": "..."}
  ],
  "explanation_template": {
    "steps": ["Dáº¡ng cÃ¢u & Cáº¥p Ä‘á»™", "Báº«y thÆ°á»ng gáº·p", "Giáº£i chi tiáº¿t (LaTeX)", "Loáº¡i trá»« Ä‘Ã¡p Ã¡n nhiá»…u"]
  }
}
"""


def process_handbook_pdf(pdf_path: Path, client: genai.Client) -> dict[str, Any]:
    """
    Process a TSA Handbook PDF:
      a) Extract rubric/taxonomy/benchmarks -> tsa_rubric.json & public/tsa_rubric.json
      b) Extract example/practice questions into question bank & web exam JSON.
    """
    doc = fitz.open(pdf_path)
    total_pages = len(doc)

    rubric_keywords = re.compile(
        r"(cáº¥p Ä‘á»™|tÃ¡i hiá»‡n|suy luáº­n|báº­c cao|báº£ng Ä‘iá»ƒm|phÃ¢n vá»‹|thang Ä‘iá»ƒm|cáº¥u trÃºc|irt|ma tráº­n|thá»i gian lÃ m bÃ i)",
        re.IGNORECASE,
    )
    exercise_keywords = re.compile(
        r"(cÃ¢u\s+\d+|vÃ­ dá»¥\s+\d+|bÃ i táº­p|lá»i giáº£i|Ä‘Ã¡p Ã¡n|chá»§ Ä‘á»\s+\d+)",
        re.IGNORECASE,
    )

    rubric_pages: list[int] = []
    exercise_pages: list[int] = []

    for i in range(total_pages):
        txt = doc[i].get_text("text")
        if rubric_keywords.search(txt) and len(rubric_pages) < 12:
            rubric_pages.append(i)
        if exercise_keywords.search(txt):
            exercise_pages.append(i)

    # Fallback if scanned PDF (no embedded text)
    if not rubric_pages and total_pages > 0:
        rubric_pages = list(range(min(8, total_pages)))

    # a) Extract/update tsa_rubric.json
    rubric_contents: list[Any] = []
    for p_idx in rubric_pages[:10]:
        img = render_page_image(doc[p_idx], DPI_AI_PREVIEW)
        buf = io.BytesIO()
        img.save(buf, format="JPEG", quality=85)
        rubric_contents.append(types.Part.from_bytes(data=buf.getvalue(), mime_type="image/jpeg"))
    rubric_contents.append(
        f"TrÃ­ch xuáº¥t rubric, 3 cáº¥p Ä‘á»™ tÆ° duy, phÃ¢n bá»‘ chá»§ Ä‘á» vÃ  báº£ng Ä‘iá»ƒm/phÃ¢n vá»‹ TSA tá»« {pdf_path.name}."
    )
    rubric_data = call_gemini_json(client, rubric_contents, RUBRIC_SYSTEM_PROMPT)
    rubric_data["source"] = pdf_path.name
    rubric_data["updated_at"] = datetime.now(timezone.utc).isoformat()
    RUBRIC_PATH.write_text(json.dumps(rubric_data, ensure_ascii=False, indent=2), encoding="utf-8")
    PUBLIC_RUBRIC_PATH.parent.mkdir(parents=True, exist_ok=True)
    shutil.copy2(RUBRIC_PATH, PUBLIC_RUBRIC_PATH)
    print(f"[HANDBOOK] Saved tsa_rubric.json from {len(rubric_pages[:10])} pages", flush=True)

    # b) Extract example/practice questions
    if not exercise_pages:
        exercise_pages = list(range(total_pages))
    print(f"[HANDBOOK] Extracting exercises from {len(exercise_pages)}/{total_pages} pages...", flush=True)

    exam_id = f"tsa-handbook-{slugify(pdf_path.stem)}"
    all_passages: list[dict[str, Any]] = []
    all_questions: list[dict[str, Any]] = []

    batch_size = 5
    batches = [exercise_pages[i : i + batch_size] for i in range(0, len(exercise_pages), batch_size)]

    # Pre-render preview JPEGs & extract text on main thread (PyMuPDF doc is not thread-safe)
    prepared_batches: list[tuple[list[int], list[Any]]] = []
    for batch in batches:
        contents: list[Any] = []
        txts: list[str] = []
        for p_idx in batch:
            p_num = p_idx + 1
            img = render_page_image(doc[p_idx], DPI_AI_PREVIEW)
            buf = io.BytesIO()
            img.save(buf, format="JPEG", quality=80)
            contents.append(types.Part.from_bytes(data=buf.getvalue(), mime_type="image/jpeg"))
            t = doc[p_idx].get_text("text").strip()
            if t:
                txts.append(f"--- TRANG {p_num} ---\n{t[:3000]}")
        contents.append(
            f"TrÃ­ch xuáº¥t 100% cÃ¢u há»i vÃ­ dá»¥ vÃ  bÃ i táº­p luyá»‡n táº­p tá»« cÃ¡c trang {[x + 1 for x in batch]} cá»§a '{pdf_path.name}'. "
            "Náº¿u trang chá»‰ lÃ  má»¥c lá»¥c/bÃ¬a/lÃ½ thuyáº¿t khÃ´ng cÃ³ cÃ¢u há»i, tráº£ vá» passages: [], questions: []. "
            "DÃ¹ng Ä‘Ãºng sá»‘ trang thá»±c táº¿ cho `figure_page`.\n" + "\n".join(txts)
        )
        prepared_batches.append((batch, contents))

    def _run_prepared(item: tuple[list[int], list[Any]]) -> tuple[list[dict[str, Any]], list[dict[str, Any]]]:
        batch, contents = item
        try:
            res = call_gemini_json(client, contents, EXAM_SYSTEM_PROMPT)
            return (
                res.get("passages") if isinstance(res.get("passages"), list) else [],
                res.get("questions") if isinstance(res.get("questions"), list) else [],
            )
        except Exception as e:
            print(f"[WARN] Skipped batch {[x + 1 for x in batch]}: {e}", flush=True)
            return [], []

    from concurrent.futures import ThreadPoolExecutor

    with ThreadPoolExecutor(max_workers=2) as pool:
        for p_list, q_list in pool.map(_run_prepared, prepared_batches):
            all_passages.extend(p_list)
            all_questions.extend(q_list)
            time.sleep(4.0)

    if all_questions:
        exam_obj, cropped = normalize_extracted_exam(
            exam_id=exam_id,
            title=f"Cáº©m nang & BÃ i táº­p TSA: {pdf_path.stem}",
            raw_passages=all_passages,
            raw_questions=all_questions,
            doc=doc,
        )
        doc.close()
        publish_exam_to_web(exam_obj)
        added = append_exam_to_bank(exam_obj, pdf_path.name)
        return {
            "exam_id": exam_id,
            "questions": len(exam_obj["questions"]),
            "cropped": cropped,
            "bank_added": added,
        }

    doc.close()
    return {"exam_id": exam_id, "questions": 0, "cropped": 0, "bank_added": {}}


def main() -> int:
    parser = argparse.ArgumentParser(description="Strict TSA PDF Ingestion Pipeline")
    parser.add_argument("--drive-url", default="", help="Optional Google Drive folder/file URL")
    parser.add_argument("--clean-existing", action="store_true", help="Clean duplicate images in existing JSONs")
    parser.add_argument("--mark-root-legacy", action="store_true", help="Mark root PDFs in pdf_inbox/ as already logged")
    parser.add_argument("--max-files", type=int, default=0, help="Max new PDFs to process in this run (0 = all)")
    parser.add_argument("--handbook-only", action="store_true", help="Process only TSA Handbook PDFs")
    parser.add_argument("--exam-only", action="store_true", help="Process only exam PDFs (skip handbooks)")
    parser.add_argument("--file", default="", help="Process a specific PDF path only")
    args = parser.parse_args()

    PDF_INBOX.mkdir(parents=True, exist_ok=True)
    log = load_processed_log()

    if args.mark_root_legacy:
        marked = mark_root_inbox_as_processed(log)
        print(f"[LOG] Marked {marked} legacy root PDFs in processed_log.json")

    if args.clean_existing:
        clean_stats = clean_all_existing_json_files()
        print(f"[CLEAN] Exams cleaned: {clean_stats['exams_cleaned']}, Questions deduplicated: {clean_stats['questions_cleaned']}")

    if args.drive_url.strip():
        print(f"[GDRIVE] Downloading from {args.drive_url.strip()} ...")
        dl_files = download_drive_url(args.drive_url.strip(), log)
        print(f"[GDRIVE] New PDFs downloaded: {len(dl_files)}")

    if args.file:
        candidates = [Path(args.file).resolve()]
    else:
        candidates = sorted(PDF_INBOX.rglob("*.pdf"))

    pending: list[tuple[Path, str]] = []
    for p in candidates:
        if not p.exists():
            continue
        h = sha256_file(p)
        if is_already_processed(p, h, log):
            continue
        is_hb = bool(HANDBOOK_PATTERN.search(str(p)))
        if args.handbook_only and not is_hb:
            continue
        if args.exam_only and is_hb:
            continue
        pending.append((p, h))

    if args.max_files > 0:
        pending = pending[: args.max_files]

    if not pending:
        print("[PIPELINE] No pending PDFs to process.")
        return 0

    api_key = load_env_key()
    client = genai.Client(api_key=api_key)

    summary = {
        "processed_pdfs": 0,
        "handbooks": 0,
        "exams": 0,
        "total_questions": 0,
        "total_images": 0,
        "errors": 0,
    }

    for pdf_path, file_hash in pending:
        is_hb = bool(HANDBOOK_PATTERN.search(str(pdf_path)))
        print(f"[PROCESSING] ({'HANDBOOK' if is_hb else 'EXAM'}) {pdf_path.name}")
        try:
            if is_hb:
                res = process_handbook_pdf(pdf_path, client)
                mark_processed(
                    pdf_path,
                    file_hash,
                    log,
                    kind="handbook",
                    exam_id=res["exam_id"],
                    questions_added=res["questions"],
                )
                summary["handbooks"] += 1
                summary["total_questions"] += res["questions"]
                summary["total_images"] += res["cropped"]
            else:
                exam_obj, cropped = extract_pdf_exam(pdf_path, client)
                publish_exam_to_web(exam_obj)
                append_exam_to_bank(exam_obj, pdf_path.name)
                q_cnt = len(exam_obj.get("questions", []))
                mark_processed(
                    pdf_path,
                    file_hash,
                    log,
                    kind="exam",
                    exam_id=exam_obj["id"],
                    questions_added=q_cnt,
                )
                summary["exams"] += 1
                summary["total_questions"] += q_cnt
                summary["total_images"] += cropped
            summary["processed_pdfs"] += 1
        except Exception as e:
            summary["errors"] += 1
            print(f"[ERROR] Failed {pdf_path.name}: {e}", file=sys.stderr)

    print(
        f"[SUMMARY] PDFs={summary['processed_pdfs']} (Handbooks={summary['handbooks']}, Exams={summary['exams']}), "
        f"Questions={summary['total_questions']}, Images={summary['total_images']}, Errors={summary['errors']}"
    )
    return 0 if summary["errors"] == 0 else 1


if __name__ == "__main__":
    raise SystemExit(main())


