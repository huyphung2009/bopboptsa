#!/usr/bin/env python3
"""Build a non-mutating SHA-256 PDF coverage report for the TSA pipeline."""
from __future__ import annotations

import hashlib
import json
import os
import re
from collections import defaultdict
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent.parent
REPORT = HERE / "pdf_dedup_report.json"
PDF_ROOT = ROOT / "pdf_inbox"
PROGRESS = HERE / "book_progress.json"
PROCESSED = HERE / "processed_pdfs.json"


def sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as stream:
        for chunk in iter(lambda: stream.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def load_json(path: Path, default):
    try:
        return json.loads(path.read_text(encoding="utf-8-sig"))
    except (FileNotFoundError, json.JSONDecodeError):
        return default


def norm(value: str) -> str:
    return re.sub(r"[^a-z0-9]+", " ", value.casefold()).strip()


def source_values(value):
    if isinstance(value, str):
        yield value
    elif isinstance(value, dict):
        for key, child in value.items():
            if key.casefold() in {"source_pdf", "source_file", "pdf", "file", "path", "provenance", "source"}:
                yield from source_values(child)
            elif key.startswith("_") and "pdf" in key.casefold():
                yield from source_values(child)
            elif isinstance(child, (dict, list)):
                yield from source_values(child)
    elif isinstance(value, list):
        for child in value:
            yield from source_values(child)


def main():
    pdfs = sorted(PDF_ROOT.rglob("*.pdf")) if PDF_ROOT.is_dir() else []
    by_hash = defaultdict(list)
    for path in pdfs:
        by_hash[sha256(path)].append(path)

    processed = load_json(PROCESSED, {})
    processed_hashes = {str(value) for value in processed.values() if isinstance(value, str) and re.fullmatch(r"[0-9a-f]{64}", value)}
    progress = load_json(PROGRESS, {})
    completed_sources = set()
    for key, value in progress.items() if isinstance(progress, dict) else []:
        if key == "discovery" or not isinstance(value, dict):
            continue
        if value.get("completed") is True or value.get("completed_dh_kh") is True:
            completed_sources.add(norm(key))

    output_roots = [ROOT / "bank", ROOT / "public" / "exams"]
    output_hashes = set()
    output_sources = set()
    provenance_files = []
    for root in output_roots:
        if not root.is_dir():
            continue
        for path in root.rglob("*.json"):
            if path.name in {"manifest.json", "review_report.json"} or ".work" in path.parts:
                continue
            data = load_json(path, None)
            if data is None:
                continue
            for value in source_values(data):
                text = str(value)
                match = re.search(r"(?i)([0-9a-f]{64})", text)
                if match:
                    output_hashes.add(match.group(1).lower())
                if "pdf" in text.casefold() or "provenance" in text.casefold():
                    output_sources.add(norm(Path(text).name))
            provenance_files.append(str(path.relative_to(ROOT)))

    covered_hashes = processed_hashes | output_hashes
    covered = []
    pending = []
    duplicates = []
    for digest, paths in sorted(by_hash.items()):
        entries = [str(path.relative_to(ROOT)) for path in paths]
        source_names = {norm(path.name), *(norm(path.stem) for path in paths)}
        reasons = []
        if digest in covered_hashes:
            reasons.append("sha256_seen_in_processed_or_output_provenance")
        if source_names & completed_sources:
            reasons.append("source_matches_completed_book_progress")
        if len(paths) > 1:
            duplicates.append({"sha256": digest, "canonical": entries[0], "duplicates": entries[1:]})
            reasons.append("duplicate_content_in_pdf_inbox")
        record = {"sha256": digest, "files": entries, "pages": None, "coverage_reasons": reasons}
        if reasons and any(reason != "duplicate_content_in_pdf_inbox" for reason in reasons):
            covered.append(record)
        else:
            pending.append(record)

    report = {
        "generated_by": "scripts/pipeline/dedup_pdfs.py",
        "pdf_root": str(PDF_ROOT.relative_to(ROOT)),
        "counts": {
            "files_scanned": len(pdfs),
            "unique_sha256": len(by_hash),
            "covered_unique": len(covered),
            "pending_unique": len(pending),
            "duplicate_groups": len(duplicates),
            "processed_hashes": len(processed_hashes),
            "output_provenance_files_scanned": len(provenance_files),
        },
        "pending": pending,
        "covered": covered,
        "duplicates": duplicates,
        "notes": [
            "This report is informational and does not modify ingestion state or exam outputs.",
            "A source-name match is conservative; SHA-256 is authoritative when available.",
            "Pending means not covered by processed/output provenance and not solely a duplicate of another inbox file.",
        ],
    }
    REPORT.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(report["counts"], ensure_ascii=False, sort_keys=True))


if __name__ == "__main__":
    main()
