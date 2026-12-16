#!/usr/bin/env python3
"""Run pending PDFs in batches, isolating failures and publishing each batch."""
from __future__ import annotations
import hashlib
import importlib.util
import json
import os
import shutil
import subprocess
import sys
import tempfile
import time
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent.parent
REPORT = HERE / "review_report.json"
STATE = HERE / "processed_pdfs.json"
STAGES = ("step1_extract.py", "step2_redraw_images.py", "step3_solve.py", "step4_validate.py")
REQUIRED = {"requests": "requests", "dotenv": "python-dotenv", "matplotlib": "matplotlib", "PIL": "pillow", "openai": "openai", "fitz": "pymupdf"}


def read_json(path, default):
    return json.loads(path.read_text(encoding="utf-8")) if path.exists() else default


def write_json(path, value):
    temporary = path.with_suffix(path.suffix + ".tmp")
    temporary.write_text(json.dumps(value, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    temporary.replace(path)


def record_error(file, stage, error):
    entries = read_json(REPORT, [])
    entries.append({"file": str(file), "stage": stage, "reason": str(error), "time": time.strftime("%Y-%m-%dT%H:%M:%S%z")})
    write_json(REPORT, entries)
    print(f"ERROR {file} [{stage}]: {error}", flush=True)


def publish_batch():
    def git(*args, **kwargs):
        return subprocess.run(["git", *args], cwd=ROOT, check=True, timeout=180, **kwargs)
    try:
        git("add", "bank/", "public/")
        diff = subprocess.run(["git", "diff", "--cached", "--quiet", "--", "bank/", "public/"], cwd=ROOT, timeout=30)
        if diff.returncode == 1:
            git("commit", "-m", "chore(auto): cap nhat lo de TSA", "--", "bank/", "public/")
        elif diff.returncode != 0:
            raise RuntimeError(f"git diff exited {diff.returncode}")
        git("pull", "--rebase", "--autostash")
        git("push")
    except (OSError, subprocess.SubprocessError, RuntimeError) as exc:
        record_error("git", "publish", exc)


def highest_id(directory):
    highest = int(os.getenv("MAX_ID", "0") or 0)
    for path in directory.rglob("*.json"):
        try:
            data = read_json(path, {})
            def scan(value):
                nonlocal highest
                if isinstance(value, dict):
                    ident = str(value.get("question_id", value.get("id", "")))
                    if len(ident) == 6 and ident.isdigit() and any(k in value for k in ("content", "prompt", "question_type")):
                        highest = max(highest, int(ident))
                    for child in value.values():
                        scan(child)
                elif isinstance(value, list):
                    for child in value:
                        scan(child)
            scan(data)
        except (OSError, ValueError):
            continue
    return highest


def fingerprint(pdf):
    digest = hashlib.sha256()
    with pdf.open("rb") as stream:
        for chunk in iter(lambda: stream.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def process_pdf(pdf, output, image_dir, max_id):
    stage = "prepare"
    try:
        with tempfile.TemporaryDirectory(prefix="tsa-pdf-") as temporary:
            work = Path(temporary)
            inbox, out = work / "input", work / "output"
            inbox.mkdir(); out.mkdir()
            # Stable unique stem avoids collisions between nested folders.
            stem = pdf.stem + "_" + hashlib.sha256(str(pdf).encode()).hexdigest()[:10]
            shutil.copy2(pdf, inbox / (stem + ".pdf"))
            env = {**os.environ, "INPUT_PDF_DIR": str(inbox), "OUTPUT_JSON_DIR": str(out), "PUBLIC_IMG_DIR": str(image_dir), "MAX_ID": str(max_id), "PYTHONUNBUFFERED": "1", "PYTHONIOENCODING": "utf-8"}
            for stage in STAGES:
                print(f"\n=== {pdf.name}: {stage} ===", flush=True)
                # Stream progress while retaining a bounded error tail for the report.
                with tempfile.TemporaryFile(mode="w+", encoding="utf-8") as log:
                    with subprocess.Popen([sys.executable, "-u", str(HERE / stage)], cwd=ROOT, env=env, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, encoding="utf-8", errors="replace") as child:
                        for line in child.stdout:
                            print(line, end="", flush=True)
                            log.write(line)
                        code = child.wait()
                    if code:
                        log.seek(0)
                        raise RuntimeError(f"{stage} exited {code}: {log.read()[-8000:]}")
            results = [p for p in out.glob("*.json") if p.name not in {"review_report.json", "manifest.json"}]
            if not results:
                raise RuntimeError("No validated exam JSON produced")
            for result in results:
                shutil.copy2(result, output / result.name)
    except Exception as exc:
        record_error(pdf, stage, exc)
        time.sleep(5)
        return False
    return True


def main():
    missing = [package for module, package in REQUIRED.items() if importlib.util.find_spec(module) is None]
    if missing:
        subprocess.run([sys.executable, "-m", "pip", "install", "-r", str(HERE / "requirements.txt")], check=True)
    from dotenv import load_dotenv
    load_dotenv(HERE / ".env")
    input_value = os.getenv("INPUT_PDF_DIR", "").strip() or str(ROOT / "pdf_inbox")
    if not input_value or not Path(input_value).is_dir():
        raise ValueError("INPUT_PDF_DIR must point to an existing directory")
    output = Path(os.getenv("OUTPUT_JSON_DIR", "").strip() or ROOT / "bank").resolve()
    images = Path(os.getenv("PUBLIC_IMG_DIR", "").strip() or ROOT / "public" / "images" / "exams").resolve()
    output.mkdir(parents=True, exist_ok=True); images.mkdir(parents=True, exist_ok=True)
    completed = read_json(STATE, {})
    pending = []
    for pdf in sorted(Path(input_value).resolve().rglob("*")):
        if not pdf.is_file() or pdf.suffix.lower() != ".pdf":
            continue
        try:
            signature = fingerprint(pdf)
            if completed.get(str(pdf)) != signature:
                pending.append((pdf, signature))
        except Exception as exc:
            record_error(pdf, "discover", exc)
            time.sleep(5)
    print(f"Pending PDFs: {len(pending)}; batch size: 5", flush=True)
    for start in range(0, len(pending), 5):
        print(f"Batch {start // 5 + 1}", flush=True)
        for pdf, signature in pending[start:start + 5]:
            if process_pdf(pdf, output, images, highest_id(output)):
                completed[str(pdf)] = signature
                write_json(STATE, completed)
        publish_batch()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
