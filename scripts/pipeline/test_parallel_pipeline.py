"""Offline tests for native API routing and parallel PDF orchestration."""
import io
import json
import os
import tempfile
import threading
import time
import unittest
from concurrent.futures import ThreadPoolExecutor
from contextlib import redirect_stdout
from pathlib import Path
from unittest.mock import Mock, patch
import common
import run_all


class ParallelPipelineTests(unittest.TestCase):
    def test_empty_bank_ids_start_at_100000(self):
        with tempfile.TemporaryDirectory() as d, patch.object(run_all, 'ID_STATE', Path(d) / 'ids.json'):
            self.assertEqual(run_all.IdAllocator(0).reserve(1), 100000)

    def test_concurrent_id_ranges_survive_restart(self):
        with tempfile.TemporaryDirectory() as d, patch.object(run_all, 'ID_STATE', Path(d) / 'ids.json'):
            allocator = run_all.IdAllocator(107486)
            with ThreadPoolExecutor(max_workers=5) as pool:
                starts = list(pool.map(lambda _: allocator.reserve(7), range(50)))
            ids = [number for start in starts for number in range(start, start + 7)]
            self.assertEqual(len(set(ids)), 350)
            self.assertEqual(sorted(ids), list(range(107487, 107837)))
            self.assertEqual(run_all.IdAllocator(107486).reserve(1), 107837)

    def test_native_protocols(self):
        import requests
        cluster = {'id': '1', 'base_url': 'https://claude.test', 'api_key': 'test', 'model': 'test-model', 'protocol': 'anthropic'}
        response = Mock(ok=True)
        response.json.return_value = {'content': [{'type': 'text', 'text': '```json\n{"ok":true}\n```'}]}
        with patch.object(requests, 'post', return_value=response) as post:
            self.assertEqual(common.cluster_request(cluster, 'ping', ping=True), {'ok': True})
            self.assertEqual(post.call_args.args[0], 'https://claude.test/v1/messages')
        cluster.update(id='2', base_url='https://codex.test/v1', protocol='openai-responses')
        response.json.return_value = {'status': 'completed', 'output': [{'content': [{'type': 'output_text', 'text': '{"ok":true}'}]}]}
        with patch.object(requests, 'post', return_value=response) as post:
            self.assertEqual(common.cluster_request(cluster, 'ping', ping=True), {'ok': True})
            self.assertTrue(post.call_args.args[0].endswith('/v1/responses'))
        response.json.return_value['status'] = 'incomplete'
        with patch.object(requests, 'post', return_value=response), self.assertRaisesRegex(RuntimeError, 'incomplete'):
            common.cluster_request(cluster, 'ping')

    def test_retry_transient_statuses_with_backoff(self):
        import requests
        cluster = {'id': '1', 'base_url': 'https://example.test/v1', 'api_key': 'key', 'model': 'model', 'protocol': 'openai-responses'}
        failures = [Mock(ok=False, status_code=status) for status in (429, 502, 503, 504)]
        success = Mock(ok=True)
        success.json.return_value = {'status': 'completed', 'output': [{'content': [{'type': 'output_text', 'text': '{"ok":true}'}]}]}
        with patch.object(requests, 'post', side_effect=failures + [success]), patch.object(common.time, 'sleep') as sleep, patch.object(common, 'pace_request'):
            self.assertEqual(common.cluster_request(cluster, 'test'), {'ok': True})
        self.assertEqual([call.args[0] for call in sleep.call_args_list], [5, 15, 30, 60])

    def test_openai_chat_completions_protocol(self):
        import requests
        cluster = {'id': '1', 'base_url': 'https://example.test/v1', 'api_key': 'key', 'model': 'model', 'protocol': 'openai'}
        response = Mock(ok=True)
        response.json.return_value = {'choices': [{'finish_reason': 'stop', 'message': {'content': '{"ok":true}'}}]}
        with patch.object(requests, 'post', return_value=response) as post, patch.object(common, 'pace_request'):
            self.assertEqual(common.cluster_request(cluster, 'test'), {'ok': True})
        self.assertEqual(post.call_args.args[0], 'https://example.test/v1/chat/completions')
        self.assertEqual(post.call_args.kwargs['json']['messages'][-1]['content'], 'test')

    def test_timeout_retries_and_paces_each_attempt(self):
        import requests
        cluster = {'id': '1', 'base_url': 'https://example.test/v1', 'api_key': 'key', 'model': 'model', 'protocol': 'openai-responses'}
        response = Mock(ok=True)
        response.json.return_value = {'output': [{'content': [{'type': 'output_text', 'text': '{"ok":true}'}]}]}
        with patch.object(requests, 'post', side_effect=[requests.Timeout(), response]), patch.object(common.time, 'sleep') as sleep, patch.object(common, 'pace_request') as pace:
            self.assertEqual(common.cluster_request(cluster, 'test'), {'ok': True})
        self.assertEqual(pace.call_count, 2)
        sleep.assert_called_once_with(5)

    def test_permanent_http_error_does_not_retry(self):
        import requests
        cluster = {'id': '1', 'base_url': 'https://example.test/v1', 'api_key': 'key', 'model': 'model', 'protocol': 'openai-responses'}
        with patch.object(requests, 'post', return_value=Mock(ok=False, status_code=401)) as post, patch.object(common, 'pace_request'):
            with self.assertRaisesRegex(RuntimeError, 'HTTP 401'):
                common.cluster_request(cluster, 'test')
        self.assertEqual(post.call_count, 1)

    def test_provider_preference_and_failover(self):
        clusters = [{'id': '1'}, {'id': '2'}]
        with patch.object(common, 'configured_clusters', return_value=clusters), patch.dict(os.environ, {'PIPELINE_ACTIVE_CLUSTERS': '1,2', 'PIPELINE_PREFERRED_CLUSTER': '2'}), patch.object(common, 'cluster_request', side_effect=[RuntimeError('HTTP 503'), {'ok': True}]) as request:
            self.assertEqual(common.clustered_json('test', retries=0), {'ok': True})
            self.assertEqual([c.args[0]['id'] for c in request.call_args_list], ['2', '1'])

    def test_one_worker_git_every_ten_and_restart(self):
        with tempfile.TemporaryDirectory() as d:
            root = Path(d); inbox = root / 'in'; inbox.mkdir()
            for number in range(11):
                (inbox / f'{number}.pdf').write_bytes(str(number).encode())
            active = maximum = 0
            mutex = threading.Lock()
            providers = []
            def process(*args, **kwargs):
                nonlocal active, maximum
                with mutex:
                    active += 1; maximum = max(maximum, active); providers.append(args[-1])
                time.sleep(.03)
                with mutex: active -= 1
                return True
            def publish():
                self.assertTrue(run_all.GIT_LOCK.locked())
            env = {'INPUT_PDF_DIR': str(inbox), 'OUTPUT_JSON_DIR': str(root / 'bank'), 'PUBLIC_IMG_DIR': str(root / 'public'), 'LEGACY_JSON_DIR': ''}
            with patch.dict(os.environ, env), patch.object(run_all, 'STATE', root / 'state.json'), patch.object(run_all, 'ID_STATE', root / 'ids.json'), patch.object(run_all, 'healthy_clusters', return_value=['1', '2']), patch.object(common, 'scan_ids', return_value=(107486, {}, [])), patch.object(run_all, 'process_pdf', side_effect=process), patch.object(run_all, 'publish_batch', side_effect=publish) as git, redirect_stdout(io.StringIO()):
                self.assertEqual(run_all.main(), 0)
                self.assertEqual(maximum, 1)
                self.assertEqual(providers.count('1'), 6)
                self.assertEqual(providers.count('2'), 5)
                self.assertEqual(git.call_count, 2)
                self.assertEqual(len(json.loads((root / 'state.json').read_text())), 11)
                self.assertEqual(run_all.main(), 0)
                self.assertEqual(git.call_count, 2)

    def test_remap_ids_and_image_names(self):
        with tempfile.TemporaryDirectory() as d, patch.object(run_all, 'ID_STATE', Path(d) / 'ids.json'):
            root = Path(d); source = root / '.work/step1/exam.json'
            image = root / '.work/images/000001_1.png'; image.parent.mkdir(parents=True)
            image.write_bytes(b'image')
            common.write(source, {'sections': [{'questions': [{'question_id': '000001', 'content': 'test', 'question_type': 'single_choice', 'images': [{'_local': str(image)}]}]}]})
            with redirect_stdout(io.StringIO()):run_all.assign_ids(root, run_all.IdAllocator(107486))
            question = next(common.questions(common.read(source)))
            self.assertEqual(question['question_id'], '107487')
            self.assertEqual(Path(question['images'][0]['_local']).name, '107487_1.png')
            self.assertTrue(Path(question['images'][0]['_local']).exists())


class LongDocumentTests(unittest.TestCase):
    def test_unverified_key_is_never_marked_official(self):
        import step1_extract as extract
        response = {'title': 'sample', 'total_duration_minutes': 60, 'sections': [{'section_id': 'MATH', 'section_name': 'Math', 'duration_minutes': 60, 'passages': [], 'questions': [{'content': 'Question', 'source_number': '1', 'question_type': 'single_choice', 'options': [{'id': 'A', 'text': '1'}], 'official_answer': 'A', 'official_evidence': 'not present in source'}]}]}
        with patch.object(extract, 'chat_json', return_value=response), redirect_stdout(io.StringIO()):
            exam = extract.structure('C\u00e2u 1. Question', {})
        question = next(common.questions(exam))
        self.assertIsNone(question['official_answer'])
        self.assertEqual(question['_unverified_official_answer'], 'A')
        self.assertTrue(question['needs_manual_check'])


    def test_plain_pdf_answer_table_heading_and_columns(self):
        import step1_extract as extract
        keys, evidence = extract.key_table('\u0110\u00e1p \u00c1n.\n  1  C    21  B\n  2  D    22  A')
        self.assertEqual(keys, {'1': 'C', '21': 'B', '2': 'D', '22': 'A'})
        self.assertTrue(evidence)

    def test_missing_model_ids_are_assigned_locally(self):
        import step1_extract as extract
        response = {'title': 'sample', 'total_duration_minutes': 60, 'sections': [{'section_id': 'MATH', 'section_name': 'Math', 'duration_minutes': 60, 'passages': [], 'questions': [{'content': 'Question', 'question_type': 'short_answer', 'official_answer': None}]}]}
        with patch.object(extract, 'chat_json', return_value=response):
            exam = extract.structure('C\u00e2u 1. Question', {})
        self.assertEqual(next(common.questions(exam))['question_id'], '1')

    def test_multi_exam_merge_preserves_passage_references(self):
        import copy
        import step1_extract as extract
        md = 'C\u00e2u 1. A\nC\u00e2u 2. B\nANSWER KEY\nC\u00e2u 1. C\nC\u00e2u 2. D'
        sample = {'title': 'exam', 'total_duration_minutes': 60, 'sections': [{'section_id': 'MATH', 'section_name': 'Math', 'duration_minutes': 60, 'passages': [{'passage_id': 'p', 'content': 'shared text'}], 'questions': [{'question_id': '1', 'question_type': 'short_answer', 'content': 'Question', 'passage_id': 'p', 'source_number': '1'}]}]}
        self.assertEqual(len(extract.split_exams(md)), 2)
        with patch.object(extract, '_structure_document', side_effect=lambda *a: copy.deepcopy(sample)), redirect_stdout(io.StringIO()):
            merged = extract.structure(md, {})
        qs = list(common.questions(merged))
        self.assertEqual([q['question_id'] for q in qs], ['1', '2'])
        self.assertEqual(len({q['passage_id'] for q in qs}), 2)
        self.assertEqual({q['passage_id'] for q in qs}, {p['passage_id'] for p in merged['sections'][0]['passages']})
        self.assertEqual(merged['total_duration_minutes'], 120)


if __name__ == '__main__':
    unittest.main()
