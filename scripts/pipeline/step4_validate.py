"""Offline review and optional non-destructive legacy metadata migration."""
import argparse
import copy
import re
from pathlib import Path
from common import *
from step3_solve import valid_answer

def math_errors(text):
    # Ignore literal escaped dollars; enforce paired inline and display delimiters.
    tokens = re.findall(r'(?<!\\)(?:\\\\)*\$\$|(?<!\\)(?:\\\\)*\$', text)
    active = None
    for token in tokens:
        delimiter = '$$' if token.endswith('$$') else '$'
        if active is None:
            active = delimiter
        elif active == delimiter:
            active = None
        else:
            return True
    return active is not None

def strings(value):
    if isinstance(value, str):
        yield value
    elif isinstance(value, dict):
        for k, v in value.items():
            if not k.startswith('_') and k not in {'url', 'badge_label'}:
                yield from strings(v)
    elif isinstance(value, list):
        for v in value:
            yield from strings(v)

def validate(exam, public):
    errors = []
    if not exam.get('exam_id') or not exam.get('title') or not isinstance(exam.get('total_duration_minutes'), (int, float)) or exam['total_duration_minutes'] <= 0:
        errors.append({'id': None, 'reasons': ['invalid_exam_header']})
    for sec in exam.get('sections', []):
        if not sec.get('section_id') or not sec.get('section_name') or not isinstance(sec.get('duration_minutes'), (int, float)) or sec['duration_minutes'] <= 0:
            errors.append({'id': sec.get('section_id'), 'reasons': ['invalid_section_header']})
    seen = set()
    for item in records(exam):
        ident = item.get('question_id', item.get('passage_id'))
        reasons = []
        if item.get('question_id'):
            if not item.get('content') or not isinstance(item.get('images'), list):
                reasons.append('missing_content_or_images')
            if not re.fullmatch(r'[0-9]{6}', str(ident)) or ident in seen:
                reasons.append('invalid_or_duplicate_id')
            seen.add(ident)
            if item.get('_solve_error') or not valid_answer(item, item.get('correct_answer')):
                reasons.append('missing_or_invalid_answer')
            metadata = item.get('answer_meta')
            if not metadata or metadata.get('source') not in {'official_key', 'ai_generated'}:
                reasons.append('missing_answer_meta')
            elif metadata != meta(metadata['source'] == 'official_key', metadata.get('key_conflict', False)):
                reasons.append('inconsistent_answer_meta')
            if metadata and metadata.get('key_conflict'):
                reasons.append('official_key_conflict')
            if not item.get('explanation'):
                reasons.append('missing_explanation')
        if any(math_errors(text) for text in strings(item)):
            reasons.append('unbalanced_katex_dollars')
        for image in item.get('images', []):
            url = image.get('url', '') if isinstance(image, dict) else image
            target = (Path(public) / url.lstrip('/')).resolve()
            if not url.startswith('/') or url.startswith('//') or not target.is_relative_to(Path(public).resolve()) or not target.is_file():
                reasons.append('missing_or_unsafe_image:' + url)
            if isinstance(image, dict) and image.get('needs_manual_check'):
                reasons.append('image_needs_manual_check:' + url)
        if reasons:
            errors.append({'id': ident, 'reasons': reasons, 'question': item})
    for sec in exam.get('sections', []):
        passages = {p['passage_id'] for p in sec.get('passages', [])}
        for q in sec.get('questions', []):
            if q.get('passage_id') and q['passage_id'] not in passages:
                errors.append({'id': q['question_id'], 'reasons': ['missing_passage'], 'question': q})
    return errors

def migrate(cfg):
    require(cfg, 'LEGACY_JSON_DIR', 'OUTPUT_JSON_DIR')
    # Unknown historical provenance is conservatively AI/unverified, never falsely official.
    migrated = Path(cfg['OUTPUT_JSON_DIR']) / 'migrated_legacy'
    roots = [p.resolve() for p in legacy_roots(cfg['LEGACY_JSON_DIR'])]
    if any(migrated.resolve().is_relative_to(root) for root in roots):
        raise ValueError('Migration destination must be outside legacy root')
    count = 0
    for path in json_files(*roots):
        data = read(path)
        changed = False
        for q in questions(data):
            if 'answer_meta' not in q:
                q['answer_meta'] = meta()
                q['_legacy_provenance_unknown'] = True
                changed = True
                count += 1
        if changed:
            root = next(r for r in roots if path.is_relative_to(r))
            write(migrated / root.name / path.relative_to(root), data)
    return count

def public_copy(data):
    if isinstance(data, dict):
        return {k: public_copy(v) for k, v in data.items() if not k.startswith('_') and k not in {'official_answer', 'official_evidence'}}
    if isinstance(data, list):
        return [public_copy(v) for v in data]
    return data

def run(cfg, migrate_legacy=False):
    require(cfg, 'OUTPUT_JSON_DIR', 'PUBLIC_IMG_DIR')
    output = Path(cfg['OUTPUT_JSON_DIR'])
    output.mkdir(parents=True, exist_ok=True)
    migrated_count = migrate(cfg) if migrate_legacy else 0
    paths = json_files(cfg['LEGACY_JSON_DIR'], cfg['OUTPUT_JSON_DIR'])
    _, owners, duplicates = scan_ids(paths)
    report = {'legacy_defaults_added': migrated_count, 'duplicate_ids': duplicates, 'issues': []}
    fatal = False
    for path in stage_files(cfg, 'step3'):
        exam = read(path)
        issues = validate(exam, cfg['PUBLIC_IMG_DIR'])
        dest = output / (exam['exam_id'] + '.json')
        for q in questions(exam):
            ident = q['question_id']
            if ident in owners and Path(owners[ident]) != dest.resolve():
                issues.append({'id': ident, 'reasons': ['id_collision_with_legacy'], 'question': q})
            owners[ident] = str(dest.resolve())
        report['issues'].extend({'file': str(path), **issue} for issue in issues)
        blockers = any(any(reason not in {'official_key_conflict'} and not reason.startswith('image_needs_manual_check:') for reason in issue['reasons']) for issue in issues)
        if blockers:
            fatal = True
            continue
        write(dest, public_copy(exam))
    # Validate physical images and KaTeX in historical files too, without changing them.
    for path in json_files(cfg['LEGACY_JSON_DIR']):
        for q in questions(read(path)):
            reasons = []
            if migrate_legacy and 'answer_meta' not in q:
                reasons.append('legacy_provenance_unknown_defaulted_in_migrated_copy')
            if any(math_errors(s) for s in strings(q)):
                reasons.append('legacy_unbalanced_katex_dollars')
            for img in q.get('images', []):
                url = img.get('url', '') if isinstance(img, dict) else img
                if isinstance(url, str) and url.startswith('/') and not (Path(cfg['PUBLIC_IMG_DIR']) / url.lstrip('/')).is_file():
                    reasons.append('legacy_missing_image:' + url)
            if q.get('_legacy_provenance_unknown'):
                reasons.append('legacy_provenance_unknown')
            if reasons:
                report['issues'].append({'file': str(path), 'id': q.get('question_id', q.get('id')), 'reasons': reasons, 'question': q})
    write(output / 'review_report.json', report)
    print(f'Review: {len(report["issues"])} issues, {len(duplicates)} historical duplicate IDs')
    return 2 if fatal else 0

if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--migrate-legacy', action='store_true')
    args = parser.parse_args()
    raise SystemExit(run(config(), args.migrate_legacy))
