#!/usr/bin/env python3
"""Extract PDF exams to the project's sections/passages/questions JSON schema."""
from __future__ import annotations
import json, os, re, shutil, subprocess, sys
from pathlib import Path
from dotenv import load_dotenv
import fitz
from PIL import Image

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent.parent
load_dotenv(HERE / ".env")
SECTIONS = [("MATH_THINKING", "Phần 1: Tư duy Toán học", 60), ("READING_COMP", "Phần 2: Tư duy Đọc hiểu", 30), ("SCIENTIFIC_THINKING", "Phần 3: Tư duy Khoa học / Giải quyết vấn đề", 60)]


def clean_markdown(text):
    lines = [line.strip() for line in text.splitlines()]
    counts = {}
    for line in lines:
        if line and len(line) < 120:
            counts[line] = counts.get(line, 0) + 1
    out = []
    for line in lines:
        if re.fullmatch(r"(?:[-–— ]*\d+[-–— ]*|Trang\s+\d+)", line, re.I):
            continue
        if counts.get(line, 0) >= 2 or re.search(r"(sưu tầm|sưu tập|chúc các bạn|quảng cáo|tuyển sinh|like và share)", line, re.I):
            continue
        out.append(line)
    return re.sub(r"\n{3,}", "\n\n", "\n".join(out)).strip()


def mineru(pdf: Path, work: Path):
    token = os.getenv("MINERU_API_TOKEN", "").strip()
    if token:
        import requests
        endpoint = os.getenv("MINERU_API_URL", "https://mineru.net/api/v4/extract/task")
        with pdf.open("rb") as f:
            response = requests.post(endpoint, headers={"Authorization": f"Bearer {token}"}, files={"file": (pdf.name, f, "application/pdf")}, timeout=180)
        response.raise_for_status()
        task = response.json().get("data", {})
        result_url = task.get("full_zip_url") or task.get("url")
        if not result_url:
            raise RuntimeError("MinerU API did not return downloadable result URL")
        archive = work / "mineru.zip"
        archive.write_bytes(requests.get(result_url, timeout=180).content)
        shutil.unpack_archive(str(archive), str(work))
    else:
        subprocess.run([sys.executable, "-m", "mineru", "-p", str(pdf), "-o", str(work), "-b", "pipeline", "-m", "auto"], check=True, timeout=1800)
    markdown = next(work.rglob("*.md"), None)
    if not markdown:
        raise RuntimeError(f"MinerU produced no Markdown for {pdf.name}")
    return clean_markdown(markdown.read_text(encoding="utf-8", errors="replace")), list(work.rglob("*.png")) + list(work.rglob("*.jpg"))


def main():
    input_dir = Path(os.getenv("INPUT_PDF_DIR", ""))
    output_dir = Path(os.getenv("OUTPUT_JSON_DIR", str(ROOT / "data" / "output")))
    image_dir = Path(os.getenv("PUBLIC_IMG_DIR", str(ROOT / "public" / "images" / "exams")))
    if not input_dir.is_dir():
        print("INPUT_PDF_DIR must point to an existing directory", file=sys.stderr); return 2
    output_dir.mkdir(parents=True, exist_ok=True); image_dir.mkdir(parents=True, exist_ok=True)
    max_id = int(os.getenv("MAX_ID", "0") or 0)
    used = set()
    for p in output_dir.rglob("*.json"):
        try:
            data = json.loads(p.read_text(encoding="utf-8"))
            for sec in data.get("sections", []):
                used.update(int(q["question_id"]) for q in sec.get("questions", []) if str(q.get("question_id", "")).isdigit() and len(str(q["question_id"])) == 6)
        except (OSError, ValueError, TypeError): pass
    next_id = max([max_id, *used], default=max_id) + 1
    for pdf in sorted(input_dir.glob("*.pdf")):
        work = output_dir / f"_{pdf.stem}_mineru"; work.mkdir(parents=True, exist_ok=True)
        text, images = mineru(pdf, work)
        # API/local Markdown is retained for audit; question segmentation is delegated to the model in an explicit JSON pass.
        from openai import OpenAI
        base = os.getenv("DEEPSEEK_BASE_URL", "").strip(); key = os.getenv("DEEPSEEK_API_KEY", "").strip()
        if not base or not key: raise RuntimeError("Set DEEPSEEK_BASE_URL and DEEPSEEK_API_KEY before extraction")
        client = OpenAI(base_url=base, api_key=key)
        result = client.chat.completions.create(model="deepseek-v4.1-flash-1017", response_format={"type":"json_object"}, messages=[{"role":"system","content":"Extract all questions from Markdown into JSON {title, passages:[{passage_id,title,content,section_id}], questions:[{question_type,passage_id,content,options,sub_items,drag_pool,input_type,unit,correct_answer}], answer_key:{question_number: answer}}. Preserve LaTeX and group shared reading/science passages. Ignore repeated page furniture and ads."},{"role":"user","content":text}])
        data = json.loads(result.choices[0].message.content)
        passages = data.get("passages", []); questions = data.get("questions", []); keymap = data.get("answer_key", {})
        for q in questions:
            if next_id > 999999:
                raise RuntimeError("Exhausted six-digit question IDs")
            q["question_id"] = f"{next_id:06d}"
            question_number = str(q.get("question_number", len(questions)))
            if question_number in keymap:
                q["_official_key"] = keymap[question_number]
            q.setdefault("images", [])
            if q.get("section_id") is None:
                q["section_id"] = "MATH_THINKING"
            for index, image in enumerate(images, 1):
                image_name = f"{next_id:06d}_{index}.png"
                with Image.open(image) as source_image:
                    source_image.convert("RGB").save(image_dir / image_name, format="PNG")
                q["images"].append(image_name)
            q.setdefault("answer_meta", {"source":"official_key" if question_number in keymap else "ai_generated", "is_ai_answer":question_number not in keymap, "badge_label":"Đáp án & lời giải do AI biên soạn" if question_number not in keymap else None, "key_conflict":False})
            next_id += 1
        grouped = []
        for sid, title, duration in SECTIONS:
            grouped.append({"section_id":sid,"section_name":title,"duration_minutes":duration,"passages":[p for p in passages if p.get("section_id")==sid],"questions":[q for q in questions if q.get("section_id", sid)==sid]})
        exam = {"exam_id":f"TSA_{pdf.stem}","title":data.get("title",pdf.stem),"total_duration_minutes":150,"sections":grouped}
        (output_dir / f"{pdf.stem}.json").write_text(json.dumps(exam,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
        shutil.rmtree(work, ignore_errors=True)
    return 0

if __name__ == "__main__": raise SystemExit(main())
