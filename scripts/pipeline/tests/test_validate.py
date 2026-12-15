import json
import tempfile
import unittest
from pathlib import Path

from step4_validate import add_answer_meta, validate_exam


class ValidateTests(unittest.TestCase):
    def test_migration_adds_default_meta_without_changing_answers(self):
        question = {"question_id": "000123", "correct_answer": "B", "explanation": "proof"}
        migrated = add_answer_meta(question)
        self.assertEqual(migrated["correct_answer"], "B")
        self.assertEqual(migrated["explanation"], "proof")
        self.assertEqual(migrated["answer_meta"]["source"], "legacy")
        self.assertFalse(migrated["answer_meta"]["is_ai_answer"])

    def test_validation_reports_missing_image_unbalanced_math_and_duplicate_id(self):
        exam = {"sections": [{"questions": [
            {"question_id": "000001", "content": "$x", "images": ["missing.png"]},
            {"question_id": "000001", "content": "ok"},
        ]}]}
        errors = validate_exam(exam, Path("/nonexistent"))
        codes = {error["code"] for error in errors}
        self.assertEqual(codes, {"missing_image", "unbalanced_dollar", "duplicate_id"})


if __name__ == "__main__":
    unittest.main()
