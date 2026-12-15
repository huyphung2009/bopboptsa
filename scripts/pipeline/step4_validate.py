#!/usr/bin/env python3
"""Validate TSA exam JSONs and optionally migrate legacy answer metadata."""
from __future__ import annotations
import argparse
import json
import os
import re
from pathlib import Path
from dotenv import load_dotenv

HERE = Path(__file__).resolve().parent
load_dotenv(HERE / ".env")


def questions_in(data):
    if isinstance(data, dict) and isinstance(data.get("sections"), list):
        for section in data["sections"]:
            if isinstance(section, dict):
                yield from (q for q in section.get("questions", []) if isinstance(q, dict))
    elif isinstance(data, dict):
        yield from (q for q in data.get("questions", []) if isinstance(q, dict))
    elif isinstance(data, list):
        yield from (q for q in data if isinstance(q, dict))


def add_answer_meta(question):
    question.setdefault("answer_meta", {
        "source": "legacy", "is_ai_answer": False, "badge_label": None,
        "key_conflict": False,
    })
    return question


def validate_exam(data, base_dir: Path):
    errors, seen = [], set()
    for question in questions_in(data):
        qid = str(question.get("question_id", question.get("id", "")))
        def report(code, message):
            errors.append({"question_id": qid or None, "code": code, "message": message})
        if qid and qid in seen:
            report("duplicate_id", f"Trùng question ID: {qid}")
        if qid:
            seen.add(qid)
        text = json.dumps(question, ensure_ascii=False)
        if text.count("$") % 2:
            report("unbalanced_dollar", "Số dấu $ không cân bằng")
        refs = question.get("images", [])
        if question.get("media_url"):
            refs = [*refs, question["media_url"]]
        for ref in refs:
            if not isinstance(ref, str):
                continue
            rel = ref.lstrip("/").replace("\\", "/")
            candidates = [base_dir / rel, base_dir / "public" / rel, base_dir / "public" / "images" / "exams" / Path(rel).name]
            if not any(path.is_file() for path in candidates):
                report("missing_image", f"Không tìm thấy ảnh: {ref}")
    return errors


def migrate(directory: Path):
    changed = 0
    for path in directory.rglob("*.json"):
        try:
            data = json.loads(path.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError):
            continue
        dirty = False
        for q in questions_in(data):
            if "answer_meta" not in q:
                add_answer_meta(q)
                dirty = True
        if dirty:
            path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
            changed += 1
    return changed


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--migrate-legacy", action="store_true")
    args = parser.parse_args()
    root = HERE.parent.parent
    legacy_value = os.getenv("LEGACY_JSON_DIR", "").strip()
    legacy = Path(legacy_value) if legacy_value else None
    out = Path(os.getenv("OUTPUT_JSON_DIR", str(root / "data" / "output")))
    if args.migrate_legacy:
        if legacy is None or not legacy.is_dir():
            parser.error("--migrate-legacy requires LEGACY_JSON_DIR to be an existing directory")
        print(f"Migrated JSON files: {migrate(legacy)}")
    errors, seen_ids = [], set()
    if out.is_dir():
        for path in sorted(out.rglob("*.json")):
            if path.name == "review_report.json":
                continue
            try:
                exam_errors = validate_exam(json.loads(path.read_text(encoding="utf-8")), root)
                for question in questions_in(json.loads(path.read_text(encoding="utf-8"))):
                    qid = str(question.get("question_id", question.get("id", "")))
                    if qid and qid in seen_ids:
                        exam_errors.append({"question_id": qid, "code": "duplicate_id", "message": f"Trùng ID toàn cục: {qid}"})
                    elif qid:
                        seen_ids.add(qid)
                errors.extend({"file": str(path), **e} for e in exam_errors)
            except (OSError, json.JSONDecodeError) as exc:
                errors.append({"file": str(path), "question_id": None, "code": "invalid_json", "message": str(exc)})
    report = out / "review_report.json"
    report.parent.mkdir(parents=True, exist_ok=True)
    report.write_text(json.dumps(errors, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"Review report: {report} ({len(errors)} issue(s))")
    return 1 if errors else 0

if __name__ == "__main__":
    raise SystemExit(main())
