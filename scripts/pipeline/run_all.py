#!/usr/bin/env python3
"""Five PDF workers, native API clusters, durable ID reservations and Git checkpoints."""
from __future__ import annotations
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
    """Caller holds GIT_LOCK, shared with bank/public publication."""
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


def process_pdf(pdf, output, image_dir, allocator, cluster, *, code_dir=None):
    stage = 'prepare'
    try:
        with tempfile.TemporaryDirectory(prefix='tsa-pdf-') as temporary:
            work = Path(temporary)
            inbox, out, images = work / 'input', work / 'output', work / 'public'
            inbox.mkdir(); out.mkdir(); images.mkdir()
            stem = pdf.stem + '_' + hashlib.sha256(str(pdf).encode()).hexdigest()[:10]
            shutil.copy2(pdf, inbox / (stem + '.pdf'))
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
    from common import configured_clusters, cluster_request
    def ping(cluster):
        try:
            reply = cluster_request(cluster, 'Return only JSON: {"ok": true}', ping=True)
            if reply.get('ok') is not True:
                raise RuntimeError('Ping JSON missing ok=true')
            print(f"Cluster {cluster['id']} ping OK: {cluster['base_url']} / {cluster['model']}", flush=True)
            return cluster['id']
        except Exception as exc:
            print(f"Cluster {cluster['id']} disabled: {exc}", flush=True)
            return None
    clusters = configured_clusters()
    with ThreadPoolExecutor(max_workers=2) as pool:
        return [number for number in pool.map(ping, clusters) if number]


def main():
    if any(importlib.util.find_spec(module) is None for module in REQUIRED):
        print('Missing pipeline dependency; no packages will be downloaded.', flush=True)
        return 2
    from dotenv import load_dotenv
    from common import scan_ids, json_files
    load_dotenv(HERE / '.env')
    active = healthy_clusters()
    if not active:
        print('Pipeline paused: no text API cluster passed ping.', flush=True)
        return 2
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
    for pdf in sorted(source.rglob('*')):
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
