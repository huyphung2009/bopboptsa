"""Five workers, passage-group requests, three retries, checkpoints every ten answers."""
import copy
from concurrent.futures import ThreadPoolExecutor, as_completed
from common import *

def valid_answer(q, value):
    kind = q.get('question_type')
    options = {o['id'] for o in q.get('options', [])}
    if kind == 'single_choice':
        return isinstance(value, str) and value in options
    if kind == 'multiple_choice':
        return isinstance(value, list) and bool(value) and all(isinstance(v, str) and v in options for v in value) and len(value) == len(set(value))
    if kind == 'true_false':
        return isinstance(value, dict) and set(value) == {s['id'] for s in q.get('sub_items', [])} and all(isinstance(v, bool) for v in value.values())
    if kind == 'drag_and_drop':
        blanks = set(re.findall(r'\[(blank_\w+)\]', q.get('content', '')))
        return isinstance(value, dict) and bool(value) and (not blanks or set(value) == blanks) and all(v in q.get('drag_pool', []) for v in value.values())
    return kind == 'short_answer' and isinstance(value, str) and bool(value.strip())

def normalized(value):
    if isinstance(value, list):
        return sorted(value)
    if isinstance(value, str):
        return value.strip().replace(',', '.')
    return value

def solve_group(group, passage, cfg):
    # common.chat_json uses the preferred healthy Claude/Codex cluster, with failover.
    payload = copy.deepcopy(group)
    for q in payload:
        q.pop('correct_answer', None)
        q.pop('explanation', None)
    prompt = '''Solve each question independently step by step before deciding final answer. Use the shared passage where applicable. Return {answers:[{question_id,reasoning,correct_answer,explanation}]}. reasoning and explanation are Vietnamese, show the derivation and final answer. For true_false correct_answer is {subitem_id:boolean}; multiple_choice array; drag_and_drop blank map; short_answer string. If official_answer exists, independently compute first, report your computed correct_answer even if different, then explanation must honestly discuss and prove the official key when possible; if key appears wrong explicitly explain disagreement, never invent proof. Keep LaTeX. INPUT: '''
    for attempt in range(4):
        try:
            response = chat_json(cfg, prompt + json.dumps({'passage': passage, 'questions': payload}, ensure_ascii=False), retries=4)
            answers = response['answers']
            by_id = {a['question_id']: a for a in answers}
            if len(answers) != len(group) or set(by_id) != {q['question_id'] for q in group}:
                raise ValueError('Incomplete group')
            result = []
            for original in group:
                q = copy.deepcopy(original)
                answer = by_id[q['question_id']]
                computed = answer['correct_answer']
                official = q.get('official_answer')
                if not valid_answer(q, computed) or (official is not None and not valid_answer(q, official)):
                    raise ValueError('Answer shape invalid')
                if not answer.get('reasoning') or not answer.get('explanation'):
                    raise ValueError('Missing derivation')
                q['correct_answer'] = official if official is not None else computed
                q['explanation'] = answer['explanation']
                q['answer_meta'] = meta(official is not None, official is not None and normalized(computed) != normalized(official))
                if q['answer_meta']['key_conflict']:
                    q['_computed_answer'] = computed
                if q['question_type'] == 'true_false':
                    for item in q['sub_items']:
                        item['correct_answer'] = q['correct_answer'][item['id']]
                if q['question_type'] == 'short_answer':
                    q['accepted_answers'] = [q['correct_answer']]
                result.append(q)
            return result
        except RuntimeError:
            raise
        except (ValueError, KeyError, TypeError):
            if attempt == 3:
                raise RuntimeError('Group failed JSON/answer validation after 3 retries') from None
            time.sleep(min(2 ** attempt, 8))

def run(cfg):
    if not configured_clusters():
        require(cfg, 'DEEPSEEK_BASE_URL', 'DEEPSEEK_API_KEY')
    for source in stage_files(cfg, 'step2'):
        dest = Path(cfg['OUTPUT_JSON_DIR']) / '.work' / 'step3' / source.name
        exam = read(dest) if dest.exists() else read(source)
        groups = []
        for sec in exam['sections']:
            grouped = {}
            for q in sec['questions']:
                if not q.get('answer_meta') or q.get('_solve_error'):
                    grouped.setdefault(q.get('passage_id') or q['question_id'], []).append(q)
            for key, group in grouped.items():
                passage = next((p for p in sec.get('passages', []) if p['passage_id'] == key), None)
                groups.append((group, passage))
        completed = 0
        with ThreadPoolExecutor(max_workers=2) as pool:
            jobs = {pool.submit(solve_group, group, passage, cfg): group for group, passage in groups}
            for future in as_completed(jobs):
                group = jobs[future]
                try:
                    solved = {q['question_id']: q for q in future.result()}
                    for q in group:
                        answer = solved[q['question_id']]
                        q.clear()
                        q.update(answer)
                        q.pop('_solve_error', None)
                except Exception:
                    for q in group:
                        q['_solve_error'] = 'API/JSON/answer validation failed; rerun to retry'
                for _ in group:
                    completed += 1
                    if completed % 10 == 0:
                        write(dest, exam)
        write(dest, exam)

if __name__ == '__main__':
    run(config())
