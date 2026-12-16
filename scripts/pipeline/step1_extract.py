"""MinerU extraction and conservative cleanup; no guessed official keys."""
from __future__ import annotations
import hashlib
import io
import re
import shutil
import subprocess
import time
import zipfile
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import requests
from common import *

def clean_markdown(text, pdf=None):
    pages = re.split(r'\f|<!--\s*page(?:break|\s+\d+)\s*-->', text, flags=re.I)
    edges = Counter()
    for page in pages:
        lines = [s.strip() for s in page.splitlines() if s.strip()]
        edges.update(set(lines[:2] + lines[-2:]))
    repeated = {s for s, n in edges.items() if len(pages) > 1 and n >= max(2, len(pages) * .6) and len(s) < 140 and not re.search(r'[$|=]|^(?:Câu|[A-D][.)])', s, re.I)}
    if pdf is not None:
        import fitz
        with fitz.open(pdf) as doc:
            pdf_edges = Counter()
            for page in doc:
                lines = [line.strip() for line in page.get_text().splitlines() if line.strip()]
                pdf_edges.update(set(lines[:2] + lines[-2:]))
            repeated.update(s for s, n in pdf_edges.items() if len(doc) > 1 and n >= max(2, len(doc) * .6) and len(s) < 140 and not re.search(r'[$|=]|^(?:Câu|[A-D][.)])', s, re.I))
    noise = re.compile(r'^(?:#{1,6}\s*)?(?:trang\s+\d+(?:\s*/\s*\d+)?|page\s+\d+(?:\s+of\s+\d+)?|chúc\s+(?:các\s+)?(?:em|bạn).*|(?:nguồn|sưu tầm|biên soạn bởi)\s*[:：].*|(?:tham gia|đăng ký|liên hệ)\s+(?:nhóm|khóa|khoá|học|zalo).*|(?:https?://)?(?:www\.)?(?:facebook\.com|zalo\.me)/.*)$', re.I)
    branding = re.compile(r'^(?:LABSTUDY\s*|Luyện\s+Thi\s+Đánh\s+Giá\s+Tư\s+Duy\s+TSA\b[^\n]*)$', re.I)
    return '\n'.join(line for line in text.splitlines() if line.strip() not in repeated and not noise.match(line.strip()) and not branding.match(line.strip()))

def local_extract(pdf, out):
    """Extract embedded text and images locally; never render whole pages."""
    import fitz
    out.mkdir(parents=True, exist_ok=True)
    pages = []
    with fitz.open(pdf) as document:
        for number, page in enumerate(document, 1):
            text = page.get_text(sort=True)
            images = []
            for index, image in enumerate(page.get_images(full=True), 1):
                extracted = document.extract_image(image[0])
                name = f"page_{number}_image_{index}.{extracted['ext']}"
                (out / name).write_bytes(extracted['image'])
                images.append(f"![Page {number} image {index}]({name})")
            pages.append(text + "\n" + "\n".join(images))
    if not any(page.strip() for page in pages):
        raise ValueError("Local extraction found no embedded text/images; OCR required")
    destination = out / 'full.md'
    destination.write_text("\n\f\n".join(pages), encoding='utf-8')
    print(f"Local PDF extraction completed: {pdf.name}", flush=True)
    return destination


def mineru_extract(pdf, out, cfg):
    try:
        return _mineru_extract(pdf, out, cfg)
    except requests.HTTPError as exc:
        if exc.response is None or exc.response.status_code not in (401, 403):
            raise
        print(f"MinerU HTTP {exc.response.status_code}; using local PDF extraction: {pdf.name}", flush=True)
        return local_extract(pdf, out)


def _mineru_extract(pdf, out, cfg):
    out.mkdir(parents=True, exist_ok=True)
    if cfg['MINERU_API_TOKEN']:
        headers = {'Authorization': 'Bearer ' + cfg['MINERU_API_TOKEN']}
        base = 'https://mineru.net/api/v4'
        response = requests.post(base + '/file-urls/batch', headers=headers, json={'files': [{'name': pdf.name, 'data_id': pdf.stem}], 'model_version': 'vlm'}, timeout=60)
        response.raise_for_status()
        payload = response.json()
        if payload.get('code') != 0:
            raise RuntimeError('MinerU upload request rejected')
        batch = payload['data']['batch_id']
        with pdf.open('rb') as stream:
            requests.put(payload['data']['file_urls'][0], data=stream, timeout=600).raise_for_status()
        deadline = time.monotonic() + 1800
        while time.monotonic() < deadline:
            response = requests.get(base + '/extract-results/batch/' + batch, headers=headers, timeout=60)
            response.raise_for_status()
            results = response.json()['data']['extract_result']
            item = results[0] if results else {}
            if item.get('state') == 'failed':
                raise RuntimeError('MinerU extraction failed')
            if item.get('state') == 'done':
                archive = requests.get(item['full_zip_url'], timeout=600)
                archive.raise_for_status()
                with zipfile.ZipFile(io.BytesIO(archive.content)) as z:
                    for entry in z.infolist():
                        if not (out / entry.filename).resolve().is_relative_to(out.resolve()):
                            raise ValueError('Unsafe archive path')
                    z.extractall(out)
                break
            time.sleep(5)
        else:
            raise TimeoutError('MinerU timeout (30 minutes)')
    else:
        exe = shutil.which('mineru')
        if not exe:
            raise ValueError('Thiếu MINERU_API_TOKEN và CLI mineru trong môi trường Python')
        subprocess.run([exe, '-p', str(pdf), '-o', str(out)], check=True, timeout=1800)
    markdowns = sorted(out.rglob('*.md'))
    if not markdowns:
        raise ValueError('MinerU did not produce Markdown')
    return next((p for p in markdowns if p.name == 'full.md'), max(markdowns, key=lambda p: p.stat().st_size))

def key_table(md):
    """Deterministic single-choice key rows: paired columns or transposed tables."""
    heading = re.search(r'(?im)^\s*(?:#{1,6}\s*)?(?:\*\*)?(?:BẢNG\s+)?(?:ĐÁP\s+ÁN|ANSWER\s+KEY)(?:\*\*)?\s*[.:：]?\s*$', md)
    if not heading:
        return {}, ''
    tail = md[heading.start():]
    found, ambiguous = {}, set()
    def put(number, letter):
        number = str(int(number))
        if number in found and found[number] != letter:
            ambiguous.add(number)
        found[number] = letter
    rows = []
    for line in tail.splitlines():
        cells = [c.strip().strip('*') for c in line.strip().strip('|').split('|')]
        if len(cells) > 1:
            rows.append(cells)
            for i in range(len(cells) - 1):
                if re.fullmatch(r'\d+', cells[i]) and re.fullmatch(r'[ABCD]', cells[i+1]):
                    put(cells[i], cells[i+1])
        for number, letter in re.findall(r'(?<!\d)(\d+)\s*[.):-]\s*([ABCD])\b', line):
            put(number, letter)
        for number, letter in re.findall(r'(?<![\w.])(\d+)\s+([ABCD])(?=\s|$)', line):
            put(number, letter)
    meaningful = [row for row in rows if not all(re.fullmatch(r'[:\- ]*', c) for c in row)]
    for previous, current in zip(meaningful, meaningful[1:]):
        if len(previous) == len(current) and previous[0].lower() in {'câu', 'question', 'câu hỏi'}:
            for number, letter in zip(previous[1:], current[1:]):
                if re.fullmatch(r'\d+', number) and re.fullmatch(r'[ABCD]', letter):
                    put(number, letter)
    return {n: a for n, a in found.items() if n not in ambiguous}, tail

def _structure_document(md, cfg, context=""):
    # chat_json routes through the healthy Claude/Codex clusters selected by run_all.
    prompt = '''Extract the COMPLETE exam as JSON without solving. Never omit questions.
Root {exam_id,title,total_duration_minutes,sections:[{section_id,section_name,duration_minutes,passages:[{passage_id,title,content,images:[{url}]}],questions:[{question_id,source_number,passage_id,question_type,content,options:[{id,text}],sub_items:[{id,text}],drag_pool:[],input_type,unit,images:[{url}],official_answer,official_evidence}]}]}.
question_type: single_choice|multiple_choice|true_false|drag_and_drop|short_answer. Include only applicable fields. Group shared reading/science text in passages. Keep LaTeX and tables. Image url: EXACT relative Markdown image path; associate image with question OR passage. source_number: printed question number, including section prefix when numbers restart. Extract ONLY explicit final answer key into official_answer, with verbatim key entry in official_evidence; null if absent/ambiguous. For true_false official_answer is {subitem_id:boolean}; others: option string, array, blank map or short-answer string. Never guess keys. Remove obvious non-question advertising. DOCUMENT:\n'''
    if context:
        prompt += "CONTEXT ONLY (do not extract its questions):\n" + context + "\nTARGET DOCUMENT:\n"
    prompt += '''PyMuPDF text may have broken math symbols and line breaks: reconstruct braces, absolute value bars and other symbols as valid LaTeX only when supported by context; do not guess ambiguous notation. Strip LABSTUDY watermarks and Luyện Thi Đánh Giá Tư Duy TSA headers and footers. Separate solutions from question stems; do not treat worked solutions as an official answer key. Missing answers remain null for the solving stage.\n'''
    exam = chat_json(cfg, prompt + md)
    # Final question IDs belong to the runner, not to the language model.
    if isinstance(exam.get('exam'), dict) and 'sections' not in exam:
        exam = exam['exam']
    temporary_id = 0
    for section in exam.get('sections', []):
        for question in section.get('questions', []):
            temporary_id += 1
            question['question_id'] = str(temporary_id)
    qs = list(questions(exam))
    if not isinstance(exam.get('sections'), list) or not qs:
        raise ValueError(f'No structured questions; root fields: {sorted(exam)[:15]}')
    printed = re.findall(r'(?im)^\s*(?:#{1,6}\s*)?(?:\*\*)?Câu\s+(\d+)\s*[.:)]', md)
    if len(qs) < len(printed):
        raise ValueError('Extraction incomplete; split input PDF into smaller exams')
    deterministic, key_text = key_table(md)
    numbers = Counter(str(q.get('source_number', '')) for q in qs)
    for sec in exam['sections']:
        passages = {p['passage_id'] for p in sec.get('passages', [])}
        for q in sec.get('questions', []):
            number = str(q.get('source_number', ''))
            if q.get('question_type') == 'single_choice' and number in deterministic and numbers[number] == 1:
                q['official_answer'] = deterministic[number]
                q['official_evidence'] = key_text
            if q.get('passage_id') and q['passage_id'] not in passages:
                raise ValueError('Unresolved passage reference')
            if q.get('official_answer') is not None:
                evidence = q.get('official_evidence', '')
                if not evidence or re.sub(r'\s+', '', evidence) not in re.sub(r'\s+', '', md):
                    # Unsupported key claims must never be published as official.
                    q['_unverified_official_answer'] = q['official_answer']
                    q['official_answer'] = None
                    q['official_evidence'] = None
                    q['needs_manual_check'] = True
                    print(f'Question {number}: unverified official key; use labelled AI answer and manual review', flush=True)
    return exam

def split_exams(md):
    """Keep question runs and their answer tables together when numbering restarts."""
    headers = list(re.finditer(r'(?im)^\s*(?:#{1,6}\s*)?(?:\*\*)?C\u00e2u\s+(\d+)\s*[.:)]', md))
    boundaries = [0]
    previous = 0
    for header in headers:
        number = int(header.group(1))
        if number == 1 and previous > 1:
            boundaries.append(header.start())
        previous = number
    boundaries.append(len(md))
    return [md[a:b] for a, b in zip(boundaries, boundaries[1:]) if md[a:b].strip()]


def structure(md, cfg):
    parts = split_exams(md)
    if len(parts) < 2:
        return _structure_document(md, cfg)
    print(f'Structuring {len(parts)} question runs separately', flush=True)
    def extract_part(pair):
        index, part = pair
        context = parts[index - 1][-2500:] if index else ''
        active = [number for number in os.getenv('PIPELINE_ACTIVE_CLUSTERS', '').split(',') if number]
        preferred = os.getenv('PIPELINE_PREFERRED_CLUSTER', '')
        if preferred in active:
            active.remove(preferred)
            active.insert(0, preferred)
        for attempt, cluster in enumerate(active or ['']):
            try:
                result = _structure_document(part, {**cfg, '_TEXT_CLUSTER': cluster}, context)
                print(f'Structured part {index + 1}/{len(parts)}: {len(list(questions(result)))} questions', flush=True)
                return result
            except ValueError as exc:
                if attempt + 1 == len(active or ['']):
                    raise
                print(f'Part {index + 1} schema/evidence check failed ({exc}); retrying alternate cluster', flush=True)
    with ThreadPoolExecutor(max_workers=2) as pool:
        exams = list(pool.map(extract_part, enumerate(parts)))
    merged = {'exam_id': '', 'title': exams[0]['title'], 'total_duration_minutes': sum(exam['total_duration_minutes'] for exam in exams), 'sections': []}
    sections = {}
    number = 0
    for index, exam in enumerate(exams, 1):
        for section in exam['sections']:
            passages = {p['passage_id']: f'part{index}_{p["passage_id"]}' for p in section.get('passages', [])}
            for passage in section.get('passages', []):
                passage['passage_id'] = passages[passage['passage_id']]
            for q in section.get('questions', []):
                number += 1
                q['question_id'] = str(number)
                q['source_number'] = f'part{index}:' + str(q.get('source_number', number))
                if q.get('passage_id'):
                    q['passage_id'] = passages[q['passage_id']]
            sid = section['section_id']
            if sid in sections:
                target = sections[sid]
                target['questions'].extend(section.get('questions', []))
                target['passages'].extend(section.get('passages', []))
                target['duration_minutes'] += section['duration_minutes']
            else:
                sections[sid] = section
                merged['sections'].append(section)
    return merged


def run(cfg):
    require(cfg, 'INPUT_PDF_DIR', 'LEGACY_JSON_DIR', 'OUTPUT_JSON_DIR')
    if not configured_clusters():
        require(cfg, 'DEEPSEEK_BASE_URL', 'DEEPSEEK_API_KEY')
    source = Path(cfg['INPUT_PDF_DIR'])
    if not source.is_dir():
        raise ValueError('INPUT_PDF_DIR không tồn tại')
    work = Path(cfg['OUTPUT_JSON_DIR']) / '.work'
    work.mkdir(parents=True, exist_ok=True)
    manifest_path = work / 'manifest.json'
    manifest = read(manifest_path) if manifest_path.exists() else {}
    # Parallel runner assigns final IDs under its shared lock after extraction.
    highest = 0 if os.getenv('PIPELINE_DEFER_IDS') == '1' else max(99999, scan_ids(json_files(cfg['LEGACY_JSON_DIR'], cfg['OUTPUT_JSON_DIR']))[0])
    reservations = list((work / 'step1').glob('*.json'))
    for reserved in reservations:
        highest = max(highest, *(int(q['question_id']) for q in questions(read(reserved))), 0)
    highest = max(highest, *(v.get('max_id', 0) for v in manifest.values()), 0)
    pdfs = sorted(p for p in source.rglob('*') if p.suffix.lower() == '.pdf')
    if not pdfs:
        raise ValueError('INPUT_PDF_DIR không có PDF')
    for pdf in pdfs:
        digest = hashlib.sha256(pdf.read_bytes()).hexdigest()
        destination = work / 'step1' / (digest + '.json')
        if destination.exists():
            continue
        md_path = mineru_extract(pdf, work / 'mineru' / digest, cfg)
        cleaned = clean_markdown(md_path.read_text(encoding='utf-8'), pdf)
        (md_path.parent / 'cleaned.md').write_text(cleaned, encoding='utf-8')
        exam = structure(cleaned, cfg)
        qs = list(questions(exam))
        if highest + len(qs) > 999999:
            raise ValueError('ID range exhausted (999999)')
        exam['exam_id'] = 'PDF_' + digest[:16]
        exam['_pdf_sha256'] = digest
        for q in qs:
            highest += 1
            q['question_id'] = f'{highest:06d}'
        for sec in exam['sections']:
            for item in [*sec.get('questions', []), *sec.get('passages', [])]:
                owner = item.get('question_id') or next((q['question_id'] for q in sec['questions'] if q.get('passage_id') == item.get('passage_id')), None)
                for index, image in enumerate(item.setdefault('images', []), 1):
                    src = (md_path.parent / image['url']).resolve()
                    if not src.is_relative_to(md_path.parent.resolve()) or not src.is_file() or not owner:
                        raise ValueError('Missing or unsafe extracted image')
                    from PIL import Image
                    target = work / 'images' / f'{owner}_{index}.png'
                    while target.exists():
                        index += 1
                        target = work / 'images' / f'{owner}_{index}.png'
                    target.parent.mkdir(parents=True, exist_ok=True)
                    with Image.open(src) as bitmap:
                        bitmap.convert('RGB').save(target)
                    image.update(url='', _local=str(target), is_redrawn=False, needs_manual_check=False)
        write(destination, exam)
        manifest[digest] = {'pdf': str(pdf), 'max_id': highest}
        write(manifest_path, manifest)
        print(f'Extracted {pdf.name}: {len(qs)} questions; max_id={highest:06d}')

if __name__ == '__main__':
    run(config())
