"""Offline behavior tests: python -m unittest discover -s scripts/pipeline -p test_*.py"""
import copy
import tempfile
import unittest
import io
import zipfile
from pathlib import Path
from unittest.mock import patch, Mock
import common
import step1_extract as extract
import step2_redraw_images as images
import step3_solve as solve
import step4_validate as validate

def question(ident='107487'):
    return {'question_id': ident, 'passage_id': None, 'question_type': 'single_choice', 'content': 'Giải $x+1=2$.', 'options': [{'id': 'A', 'text': '1'}, {'id': 'B', 'text': '2'}], 'images': [], 'official_answer': None}

def exam(q):
    return {'exam_id': 'test', 'title': 'test', 'total_duration_minutes': 60, 'sections': [{'section_id': 'MATH', 'section_name': 'Toán', 'duration_minutes': 60, 'passages': [], 'questions': [q]}]}

class PipelineTests(unittest.TestCase):
    def test_mineru_api_upload_poll_and_archive(self):
        with tempfile.TemporaryDirectory() as d:
            root = Path(d); pdf = root / 'đề.pdf'; pdf.write_bytes(b'pdf')
            buffer = io.BytesIO()
            with zipfile.ZipFile(buffer, 'w') as archive:
                archive.writestr('full.md', 'Câu 1. x')
            upload = Mock(); upload.json.return_value = {'code': 0, 'data': {'batch_id': 'batch', 'file_urls': ['https://upload.test']}}
            poll = Mock(); poll.json.return_value = {'data': {'extract_result': [{'state': 'done', 'full_zip_url': 'https://archive.test'}]}}
            downloaded = Mock(content=buffer.getvalue())
            with patch.object(extract.requests, 'post', return_value=upload), patch.object(extract.requests, 'put') as put, patch.object(extract.requests, 'get', side_effect=[poll, downloaded]):
                result = extract.mineru_extract(pdf, root / 'out', {'MINERU_API_TOKEN': 'test'})
            self.assertEqual(result.name, 'full.md')
            self.assertEqual(put.call_count, 1)
            self.assertIn('Câu 1.', result.read_text(encoding='utf-8'))

    def test_mineru_cli_arguments_keep_windows_spaces(self):
        with tempfile.TemporaryDirectory() as d:
            root = Path(d); out = root / 'thư mục output'; out.mkdir()
            (out / 'full.md').write_text('Câu 1.', encoding='utf-8')
            pdf = root / 'đề thi.pdf'
            with patch.object(extract.shutil, 'which', return_value='mineru.exe'), patch.object(extract.subprocess, 'run') as run:
                extract.mineru_extract(pdf, out, {'MINERU_API_TOKEN': ''})
            self.assertEqual(run.call_args.args[0], ['mineru.exe', '-p', str(pdf), '-o', str(out)])
            self.assertEqual(run.call_args.kwargs['timeout'], 1800)

    def test_max_id_multiple_roots_and_option_ids(self):
        with tempfile.TemporaryDirectory() as d:
            root = Path(d)
            a, b = root / 'cũ có dấu', root / 'old'
            common.write(a / 'one.json', exam(question('107486')))
            common.write(b / 'two.json', [{'id': 107485, 'prompt': 'x', 'correctAnswer': 'A', 'options': [{'id': '999999', 'text': 'not question'}]}])
            highest, _, _ = common.scan_ids(common.json_files(str(a) + ';' + str(b)))
            self.assertEqual(highest, 107486)

    def test_corrupt_legacy_stops_scan(self):
        with tempfile.TemporaryDirectory() as d:
            p = Path(d) / 'bad.json'
            p.write_text('{', encoding='utf-8')
            with self.assertRaises(ValueError):
                common.scan_ids([p])

    def test_cleanup_preserves_math_and_removes_noise(self):
        text = 'Header\nCâu 1. $x=2$\nTrang 1\fHeader\nCâu 2. y\nChúc các em thi tốt!'
        result = extract.clean_markdown(text)
        self.assertNotIn('Header', result)
        self.assertNotIn('Chúc', result)
        self.assertIn('$x=2$', result)

    def test_cleanup_labstudy_headers_without_dropping_questions(self):
        text = 'LABSTUDY\nLuyện Thi Đánh Giá Tư Duy TSA 2025\nCâu 1. LABSTUDY là gì?\nA. $|x|$'
        result = extract.clean_markdown(text)
        self.assertNotIn('LABSTUDY\n', result)
        self.assertNotIn('Luyện Thi Đánh Giá Tư Duy TSA 2025', result)
        self.assertIn('Câu 1. LABSTUDY là gì?', result)
        self.assertIn('$|x|$', result)

    def test_extraction_prompt_guides_fitz_reconstruction(self):
        q = question('1')
        with patch.object(extract, 'chat_json', return_value=exam(q)) as api:
            extract.structure('Câu 1. x', {})
        prompt = api.call_args.args[1].lower()
        self.assertIn('pymupdf', prompt)
        self.assertIn('solution', prompt)
        self.assertIn('latex', prompt)

    def test_key_table_transposed_and_ambiguous(self):
        keys, _ = extract.key_table('ĐÁP ÁN\n| Câu | 1 | 2 |\n|---|---|---|\n| Đáp án | A | B |')
        self.assertEqual(keys, {'1': 'A', '2': 'B'})
        keys, _ = extract.key_table('ĐÁP ÁN\n1.A 2.B\n1.C')
        self.assertEqual(keys, {'2': 'B'})

    def test_official_key_locked_on_conflict(self):
        q = question(); q['official_answer'] = 'B'
        answer = {'answers': [{'question_id': q['question_id'], 'correct_answer': 'A', 'reasoning': 'x=1', 'explanation': 'Key B khác kết quả tính A.'}]}
        with patch.object(solve, 'chat_json', return_value=answer):
            result = solve.solve_group([q], None, {})[0]
        self.assertEqual(result['correct_answer'], 'B')
        self.assertEqual(result['answer_meta'], common.meta(True, True))
        self.assertIsNone(result['answer_meta']['badge_label'])

    def test_ai_metadata_and_bad_json_retries(self):
        q = question()
        answer = {'answers': [{'question_id': q['question_id'], 'correct_answer': 'A', 'reasoning': 'x=1', 'explanation': 'Trừ 1 ở hai vế.'}]}
        with patch.object(solve, 'chat_json', side_effect=[{}, answer]) as api, patch.object(solve.time, 'sleep'):
            result = solve.solve_group([q], None, {})[0]
        self.assertEqual(api.call_count, 2)
        self.assertEqual(result['answer_meta']['badge_label'], common.BADGE)

    def test_all_four_attempts_exhausted(self):
        with patch.object(solve, 'chat_json', return_value={}) as api, patch.object(solve.time, 'sleep'):
            with self.assertRaises(RuntimeError):
                solve.solve_group([question()], None, {})
        self.assertEqual(api.call_count, 4)

    def test_migration_no_api_no_source_mutation(self):
        with tempfile.TemporaryDirectory() as d:
            root = Path(d); legacy = root / 'old'; output = root / 'new'
            common.write(legacy / 'exam.json', exam(question()))
            before = (legacy / 'exam.json').read_bytes()
            with patch.object(common, 'chat_json', side_effect=AssertionError('API forbidden')):
                self.assertEqual(validate.migrate({'LEGACY_JSON_DIR': str(legacy), 'OUTPUT_JSON_DIR': str(output)}), 1)
            self.assertEqual(before, (legacy / 'exam.json').read_bytes())
            migrated = common.read(output / 'migrated_legacy' / 'old' / 'exam.json')
            self.assertTrue(next(common.questions(migrated))['answer_meta']['is_ai_answer'])

    def test_katex_delimiters(self):
        for text in ['$a$ $$b$$', r'Giá \$5 và $x$', '$$a\nb$$']:
            self.assertFalse(validate.math_errors(text), text)
        for text in ['$x', '$$x$', '$a$$']:
            self.assertTrue(validate.math_errors(text), text)

    def test_image_failure_preserves_original(self):
        from PIL import Image
        with tempfile.TemporaryDirectory() as d:
            root = Path(d); source = root / '107487_1.png'
            Image.new('RGB', (20, 20), 'white').save(source)
            image = {'_local': str(source)}
            response = {'classification': 'CHART_WATERMARKED', 'confident': True, 'spec': {}}
            with patch.object(images, 'chat_json', return_value=response), patch.object(images.subprocess, 'run', side_effect=images.subprocess.TimeoutExpired('render', 45)) as proc:
                images.process_image(image, 'graph', {'PUBLIC_IMG_DIR': str(root / 'public')})
            self.assertEqual(proc.call_count, 3)
            self.assertFalse(image['is_redrawn'])
            self.assertTrue(image['needs_manual_check'])
            self.assertTrue((root / 'public/pipeline/107487_1.png').is_file())

    def test_unsafe_image_and_duplicate_flagged(self):
        q = question(); q.update(correct_answer='A', explanation='ok', answer_meta=common.meta())
        q['images'] = [{'url': '/../secret.png', 'needs_manual_check': True}]
        data = exam(q); data['sections'][0]['questions'].append(copy.deepcopy(q))
        with tempfile.TemporaryDirectory() as d:
            issues = validate.validate(data, d)
        self.assertTrue(any('invalid_or_duplicate_id' in issue['reasons'] for issue in issues))
        self.assertTrue(any(any('missing_or_unsafe_image' in r for r in issue['reasons']) for issue in issues))

    def test_restart_does_not_resolve_completed_answers(self):
        q = question(); q.update(correct_answer='A', explanation='ok', answer_meta=common.meta())
        with tempfile.TemporaryDirectory() as d:
            root = Path(d)
            common.write(root / '.work/step2/exam.json', exam(question()))
            common.write(root / '.work/step3/exam.json', exam(q))
            with patch.object(solve, 'chat_json', side_effect=AssertionError('Already complete')):
                solve.run({'OUTPUT_JSON_DIR': d, 'DEEPSEEK_BASE_URL': 'test', 'DEEPSEEK_API_KEY': 'test'})
            self.assertEqual(next(common.questions(common.read(root / '.work/step3/exam.json')))['correct_answer'], 'A')

    def test_controlled_renderer(self):
        with tempfile.TemporaryDirectory() as d:
            target = Path(d) / 'graph.png'
            images.render({'series': [{'x': [0, 1, 2], 'y': [0, 1, 4], 'kind': 'line'}]}, target)
            self.assertGreater(target.stat().st_size, 1000)

    def test_full_pipeline_and_restart_with_mock_services(self):
        from PIL import Image
        with tempfile.TemporaryDirectory() as d:
            root = Path(d)
            cfg = {'INPUT_PDF_DIR': str(root / 'PDF có dấu'), 'LEGACY_JSON_DIR': str(root / 'legacy'), 'OUTPUT_JSON_DIR': str(root / 'output'), 'PUBLIC_IMG_DIR': str(root / 'public'), 'DEEPSEEK_BASE_URL': 'mock', 'DEEPSEEK_API_KEY': 'mock', 'VISION_API_KEY': 'mock', 'MINERU_API_TOKEN': ''}
            Path(cfg['INPUT_PDF_DIR']).mkdir()
            (Path(cfg['INPUT_PDF_DIR']) / 'đề thi.pdf').write_bytes(b'fake pdf')
            common.write(root / 'legacy/old.json', exam(question('107486')))
            md = root / 'mineru/full.md'; md.parent.mkdir()
            md.write_text('Câu 1. Tính x.', encoding='utf-8')
            Image.new('RGB', (20, 20), 'white').save(md.parent / 'fig.png')
            q = question('1'); q['images'] = [{'url': 'fig.png'}]
            structured = exam(q)
            with patch.object(extract, 'mineru_extract', return_value=md), patch.object(extract, 'clean_markdown', return_value='Câu 1. Tính x.'), patch.object(extract, 'structure', return_value=structured):
                extract.run(cfg)
            with patch.object(images, 'chat_json', return_value={'classification': 'CLEAN', 'confident': True}):
                images.run(cfg)
            response = {'answers': [{'question_id': '107487', 'correct_answer': 'A', 'reasoning': 'x=1', 'explanation': 'Trừ 1 hai vế.'}]}
            with patch.object(solve, 'chat_json', return_value=response):
                solve.run(cfg)
            self.assertEqual(validate.run(cfg), 0)
            files = list((root / 'output').glob('PDF_*.json'))
            self.assertEqual(len(files), 1)
            output = common.read(files[0]); final = next(common.questions(output))
            self.assertEqual(final['question_id'], '107487')
            self.assertEqual(final['answer_meta'], common.meta())
            self.assertTrue((root / 'public/pipeline/107487_1.png').is_file())
            with patch.object(extract, 'mineru_extract', side_effect=AssertionError('already extracted')), patch.object(images, 'chat_json', side_effect=AssertionError('already processed')), patch.object(solve, 'chat_json', side_effect=AssertionError('already solved')):
                extract.run(cfg); images.run(cfg); solve.run(cfg)
            self.assertEqual(validate.run(cfg), 0)

if __name__ == '__main__':
    unittest.main()
