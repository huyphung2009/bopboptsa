import tempfile
import unittest
from pathlib import Path

from common import read, write, questions
from step4_validate import migrate, validate


class ValidateTests(unittest.TestCase):
    def test_migration_preserves_answers_and_marks_unknown_provenance(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            source = root / 'legacy' / 'exam.json'
            original = {'sections': [{'questions': [{'question_id': '100000', 'question_type': 'short_answer', 'content': 'x', 'correct_answer': 'B', 'explanation': 'proof'}]}]}
            write(source, original)
            self.assertEqual(migrate({'LEGACY_JSON_DIR': str(source.parent), 'OUTPUT_JSON_DIR': str(root / 'out')}), 1)
            self.assertEqual(read(source), original)
            migrated = next(questions(read(root / 'out' / 'migrated_legacy' / 'legacy' / 'exam.json')))
            self.assertEqual(migrated['correct_answer'], 'B')
            self.assertEqual(migrated['explanation'], 'proof')
            self.assertEqual(migrated['answer_meta']['source'], 'ai_generated')
            self.assertTrue(migrated['_legacy_provenance_unknown'])

    def test_validation_reports_missing_image_unbalanced_math_and_duplicate_id(self):
        exam = {'sections': [{'questions': [
            {'question_id': '100000', 'content': '$x', 'images': ['missing.png']},
            {'question_id': '100000', 'content': 'ok', 'images': []},
        ]}]}
        with tempfile.TemporaryDirectory() as directory:
            issues = validate(exam, Path(directory))
        reasons = {reason for issue in issues for reason in issue['reasons']}
        self.assertIn('unbalanced_katex_dollars', reasons)
        self.assertIn('invalid_or_duplicate_id', reasons)
        self.assertIn('missing_or_unsafe_image:missing.png', reasons)


if __name__ == '__main__':
    unittest.main()
