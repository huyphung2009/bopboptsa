#!/usr/bin/env python3
"""Five PDF workers, native API clusters, durable ID reservations and Git checkpoints."""
from __future__ import annotations
import argparse
import hashlib
import importlib.util
import json
import os
import shutil
import subprocess
import sys
import tempfile
import threading
import time
from collections import deque
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent.parent
REPORT = HERE / 'review_report.json'
STATE = HERE / 'processed_pdfs.json'
ID_STATE = HERE / 'id_reservations.json'
STAGES = ('step1_extract.py', 'step2_redraw_images.py', 'step3_solve.py', 'step4_validate.py')
REQUIRED = ('requests', 'dotenv', 'matplotlib', 'PIL', 'openai', 'fitz')
REPORT_LOCK = threading.Lock()
GIT_LOCK = threading.Lock()
ARGS = argparse.Namespace(bounded=False, no_git=False, max_pages=None, from_dedup=None, skip_health_check=False)


def parse_args():
    parser = argparse.ArgumentParser(description='Run the TSA PDF pipeline safely or in legacy mode.')
    parser.add_argument('--bounded', action='store_true', help='Process at most max_pages from each PDF via a temporary bounded copy.')
    parser.add_argument('--no-git', action='store_true', help='Disable all Git staging, commit, pull, and push calls.')
    parser.add_argument('--max-pages', type=int, default=None, help='Maximum pages per bounded PDF run (default: 25).')
    parser.add_argument('--from-dedup', type=Path, default=None, help='Process only PDF files listed in a dedup report pending array.')
    parser.add_argument('--skip-health-check', action='store_true', help='Use all configured clusters without preflight pings.')
    args = parser.parse_args()
    if args.max_pages is not None and args.max_pages < 1:
        parser.error('--max-pages must be at least 1')
    if args.max_pages is not None:
        args.bounded = True
    if args.bounded and args.max_pages is None:
        args.max_pages = 25
    return args


def page_count(pdf):
    import fitz
    with fitz.open(pdf) as document:
        return len(document)


def bounded_pdf(pdf, destination, max_pages):
    import fitz
    with fitz.open(pdf) as source:
        if len(source) <= max_pages:
            shutil.copy2(pdf, destination)
            return len(source)
        with fitz.open() as clipped:
            clipped.insert_pdf(source, from_page=0, to_page=max_pages - 1)
            clipped.save(destination)
        return max_pages


def read_json(path, default):
    return json.loads(path.read_text(encoding='utf-8-sig')) if path.exists() else default


def write_json(path, value):
    path.parent.mkdir(parents=True, exist_ok=True)
    temporary = path.with_suffix(path.suffix + '.tmp')
    temporary.write_text(json.dumps(value, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    temporary.replace(path)


def record_error(file, stage, error):
    with REPORT_LOCK:
        entries = read_json(REPORT, [])
        entries.append({'file': str(file), 'stage': stage, 'reason': str(error), 'time': time.strftime('%Y-%m-%dT%H:%M:%S%z')})
        write_json(REPORT, entries)
    print(f'ERROR {file} [{stage}]: {error}', flush=True)


def publish_batch():
    """Publish only in legacy mode; safe modes never invoke Git."""
    if ARGS.no_git or ARGS.bounded:
        print('Git publish disabled by execution mode.', flush=True)
        return

    def git(*args):
        return subprocess.run(['git', *args], cwd=ROOT, check=True, timeout=180)
    try:
        git('add', 'bank/', 'public/')
        diff = subprocess.run(['git', 'diff', '--cached', '--quiet', '--', 'bank/', 'public/'], cwd=ROOT, timeout=30)
        if diff.returncode == 1:
            git('commit', '-m', 'chore(auto): cap nhat lo de TSA', '--', 'bank/', 'public/')
        elif diff.returncode != 0:
            raise RuntimeError(f'git diff exited {diff.returncode}')
        git('pull', '--rebase', '--autostash')
        git('push')
    except (OSError, subprocess.SubprocessError, RuntimeError) as exc:
        record_error('git', 'publish', exc)


class IdAllocator:
    def __init__(self, highest):
        self.lock = threading.Lock()
        self.highest = max(99999, highest, int(read_json(ID_STATE, {}).get('highest', 0)))

    def reserve(self, count):
        with self.lock:
            if count < 1 or self.highest + count > 999999:
                raise ValueError('Invalid/exhausted six-digit question ID range')
            start = self.highest + 1
            self.highest += count
            # Retain reservations across restarts, including IDs from failed PDFs.
            write_json(ID_STATE, {'highest': self.highest})
            return start


def assign_ids(out, allocator):
    from common import questions
    sources = sorted((out / '.work' / 'step1').glob('*.json'))
    if not sources:
        raise ValueError('Extract produced no stage1 JSON')
    for source in sources:
        exam = read_json(source, {})
        items = list(questions(exam))
        start = allocator.reserve(len(items))
        mapping = {str(q['question_id']): f'{start + i:06d}' for i, q in enumerate(items)}
        if len(mapping) != len(items):
            raise ValueError('Duplicate temporary question IDs')
        renamed = {}
        def remap(value):
            if isinstance(value, dict):
                if 'question_id' in value:
                    value['question_id'] = mapping[str(value['question_id'])]
                if value.get('_local'):
                    old = Path(value['_local'])
                    if str(old) not in renamed:
                        prefix, sep, rest = old.name.partition('_')
                        if prefix not in mapping or not sep:
                            raise ValueError('Image cannot be associated with question ID')
                        target = old.with_name(mapping[prefix] + '_' + rest)
                        old.rename(target)
                        renamed[str(old)] = str(target)
                    value['_local'] = renamed[str(old)]
                for child in value.values():
                    remap(child)
            elif isinstance(value, list):
                for child in value:
                    remap(child)
        remap(exam)
        write_json(source, exam)
        print(f'Allocated IDs {start:06d}-{start + len(items) - 1:06d}', flush=True)


def fingerprint(pdf):
    digest = hashlib.sha256()
    with pdf.open('rb') as stream:
        for chunk in iter(lambda: stream.read(1024 * 1024), b''):
            digest.update(chunk)
    return digest.hexdigest()


def dedup_pending_paths(report_path, source):
    report = read_json(report_path, {})
    pending = report.get('pending') if isinstance(report, dict) else None
    if not isinstance(pending, list):
        raise ValueError(f'Dedup report missing pending array: {report_path}')
    selected = []
    missing = []
    for item in pending:
        files = item.get('files') if isinstance(item, dict) else None
        if not isinstance(files, list) or not files:
            continue
        path = (ROOT / str(files[0])).resolve()
        if not path.is_relative_to(source):
            raise ValueError(f'Dedup PDF is outside INPUT_PDF_DIR: {path}')
        if path.is_file() and path.suffix.lower() == '.pdf':
            selected.append(path)
        else:
            missing.append(str(path))
    if missing:
        raise FileNotFoundError(f'Dedup report references missing PDFs: {len(missing)}')
    return selected


def process_pdf(pdf, output, image_dir, allocator, cluster, *, code_dir=None):
    stage = 'prepare'
    try:
        with tempfile.TemporaryDirectory(prefix='tsa-pdf-') as temporary:
            work = Path(temporary)
            inbox, out, images = work / 'input', work / 'output', work / 'public'
            inbox.mkdir(); out.mkdir(); images.mkdir()
            stem = pdf.stem + '_' + hashlib.sha256(str(pdf).encode()).hexdigest()[:10]
            input_pdf = inbox / (stem + '.pdf')
            if ARGS.bounded:
                pages = bounded_pdf(pdf, input_pdf, ARGS.max_pages)
            else:
                shutil.copy2(pdf, input_pdf)
                pages = page_count(input_pdf)
            print(f'Input {pdf.name}: {pages} page(s)', flush=True)
            env = {**os.environ, 'INPUT_PDF_DIR': str(inbox), 'OUTPUT_JSON_DIR': str(out), 'PUBLIC_IMG_DIR': str(images), 'PIPELINE_DEFER_IDS': '1', 'PIPELINE_PREFERRED_CLUSTER': cluster, 'PYTHONUNBUFFERED': '1', 'PYTHONIOENCODING': 'utf-8'}
            for stage in STAGES:
                if stage != STAGES[0]:
                    # The allocator already checked all historical/global IDs once.
                    env['LEGACY_JSON_DIR'] = ''
                print(f'=== {pdf.name}: {stage} [cluster {cluster}; {threading.current_thread().name}] ===', flush=True)
                tail = deque(maxlen=35)
                with subprocess.Popen([sys.executable, '-u', str(Path(code_dir or HERE) / stage)], cwd=ROOT, env=env, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, encoding='utf-8', errors='replace') as child:
                    for line in child.stdout:
                        print(f'[{pdf.name}] {line}', end='', flush=True)
                        tail.append(line)
                    code = child.wait()
                if code:
                    raise RuntimeError(f'{stage} exited {code}: {"".join(tail)[-8000:]}')
                if stage == STAGES[0]:
                    assign_ids(out, allocator)
                print(f'PASS {pdf.name}: {stage}', flush=True)
            results = [p for p in out.glob('*.json') if p.name not in {'review_report.json', 'manifest.json'}]
            if not results:
                raise RuntimeError('No validated exam JSON produced')
            with GIT_LOCK:
                for image in images.rglob('*'):
                    if image.is_file():
                        destination = image_dir / image.relative_to(images)
                        destination.parent.mkdir(parents=True, exist_ok=True)
                        shutil.copy2(image, destination)
                for result in results:
                    write_json(output / result.name, read_json(result, {}))
            print(f'COMPLETE {pdf.name}: extract -> redraw -> solve -> validate', flush=True)
    except Exception as exc:
        record_error(pdf, stage, exc)
        time.sleep(5)
        return False
    return True


def healthy_clusters():
    from common import cluster_models_health, configured_clusters
    def ping(cluster):
        try:
            details = cluster_models_health(cluster)
            print(
                f"Cluster {cluster['id']} health OK: method={details['method']} "
                f"url={details['url']} headers={','.join(details['header_names'])} "
                f"key_length={details['key_length']} model_count={details['model_count']} "
                f"model={cluster['model']}",
                flush=True,
            )
            return cluster['id']
        except Exception as exc:
            diagnostic = str(exc).encode('ascii', 'backslashreplace').decode('ascii')
            print(f"Cluster {cluster['id']} disabled: {diagnostic}", flush=True)
            return None
    clusters = configured_clusters()
    with ThreadPoolExecutor(max_workers=2) as pool:
        return [number for number in pool.map(ping, clusters) if number]


def main():
    global ARGS
    ARGS = parse_args()
    if any(importlib.util.find_spec(module) is None for module in REQUIRED):
        print('Missing pipeline dependency; no packages will be downloaded.', flush=True)
        return 2
    from dotenv import load_dotenv
    from common import scan_ids, json_files
    # Local pipeline configuration wins over stale process-level variables.
    load_dotenv(HERE / '.env', override=True)
    configured = [cluster['id'] for cluster in __import__('common').configured_clusters()]
    active = configured if ARGS.skip_health_check else healthy_clusters()
    if not active:
        print('Pipeline paused: no text API cluster passed ping.', flush=True)
        return 2
    if ARGS.skip_health_check:
        print(f'Health check skipped; configured clusters: {active}', flush=True)
    os.environ['PIPELINE_ACTIVE_CLUSTERS'] = ','.join(active)
    source = Path(os.getenv('INPUT_PDF_DIR', '').strip() or ROOT / 'pdf_inbox').resolve()
    if not source.is_dir():
        raise ValueError('INPUT_PDF_DIR must point to an existing directory')
    output = Path(os.getenv('OUTPUT_JSON_DIR', '').strip() or ROOT / 'bank').resolve()
    images = Path(os.getenv('PUBLIC_IMG_DIR', '').strip() or ROOT / 'public').resolve()
    output.mkdir(parents=True, exist_ok=True); images.mkdir(parents=True, exist_ok=True)
    highest, _, _ = scan_ids(json_files(os.getenv('LEGACY_JSON_DIR', ''), str(output)))
    allocator = IdAllocator(highest)
    completed = read_json(STATE, {})
    pending = []
    candidates = dedup_pending_paths(ARGS.from_dedup.resolve(), source) if ARGS.from_dedup else sorted(source.rglob('*'))
    if ARGS.from_dedup:
        print(f'Using dedup pending list: {len(candidates)} PDFs from {ARGS.from_dedup}', flush=True)
    for pdf in candidates:
        if not pdf.is_file() or pdf.suffix.lower() != '.pdf':
            continue
        try:
            signature = fingerprint(pdf)
            if completed.get(str(pdf)) != signature:
                pending.append((pdf, signature))
        except Exception as exc:
            record_error(pdf, 'discover', exc)
    print(f'Pending PDFs: {len(pending)}; parallel PDF workers: 1; clusters: {active}', flush=True)
    successes = failures = 0
    # Git autostash may temporarily replace tracked scripts while other workers run.
    # Workers import an immutable copy, with all settings inherited via their env.
    with tempfile.TemporaryDirectory(prefix='tsa-pipeline-code-') as code_dir, ThreadPoolExecutor(max_workers=1, thread_name_prefix='PDF') as pool:
        for script in HERE.glob('*.py'):
            shutil.copy2(script, Path(code_dir) / script.name)
        jobs = {pool.submit(process_pdf, pdf, output, images, allocator, active[i % len(active)], code_dir=code_dir): (pdf, signature) for i, (pdf, signature) in enumerate(pending)}
        for future in as_completed(jobs):
            pdf, signature = jobs[future]
            if future.result():
                successes += 1
                with GIT_LOCK:
                    # A bounded run processes only a temporary page prefix; never mark
                    # the full source PDF complete until an unbounded run finishes it.
                    if not ARGS.bounded:
                        completed[str(pdf)] = signature
                        write_json(STATE, completed)
                    if successes % 10 == 0:
                        publish_batch()
            else:
                failures += 1
            print(f'Progress: success={successes}, failed={failures}, pending={len(pending) - successes - failures}', flush=True)
    if successes % 10:
        with GIT_LOCK:
            publish_batch()
    print(f'Finished: success={successes}, failed={failures}', flush=True)
    return 1 if failures else 0


if __name__ == '__main__':
    raise SystemExit(main())
