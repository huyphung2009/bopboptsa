"""Unit tests for scripts/pipeline/clean_local.py."""
from __future__ import annotations

import json
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import clean_local  # noqa: E402


class CleanLocalTests(unittest.TestCase):
    def test_strip_watermarks(self) -> None:
        raw = (
            "TSA 2027 Luyện Thi Đánh Giá Tư Duy TSA 15 Trang Hệ Thống LABSTUDY "
            "Làm chủ tri thức bứt phá tư duy Câu 1: Tính $1+1$.\n"
            "Học tương tác S-REAL trên Classin Xem lại bài giảng và làm bài tập trên ssstudy.vn\n"
            "THẤT BẠI trong chuẩn bị là chuẩn bị cho một THẤT BẠI"
        )
        cleaned = clean_local.strip_watermarks(raw)
        self.assertNotIn("LABSTUDY", cleaned)
        self.assertNotIn("Classin", cleaned)
        self.assertNotIn("ssstudy.vn", cleaned)
        self.assertNotIn("THẤT BẠI trong chuẩn bị", cleaned)
        self.assertIn("Câu 1: Tính $1+1$.", cleaned)

    def test_check_rejection_rules(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            public_dir = Path(tmp)
            # 1. Font error
            q_font = {"id": 100001, "section": "TOAN", "content": "Hàm số \u220e(x) không liên tục"}
            self.assertIn("broken_math_font", clean_local.check_rejection(q_font, "toan.json", public_dir))

            # 2. DOC_HIEU missing passage
            q_dh = {"id": 100002, "section": "DOC_HIEU", "passage_text": "   ", "content": "Ý chính của đoạn văn trên là gì?"}
            self.assertIn("doc_hieu_missing_passage", clean_local.check_rejection(q_dh, "doc_hieu.json", public_dir))

            # 3. Drag-drop empty options
            q_dd = {"id": 100003, "section": "TOAN", "question_type": "Keo_tha", "options": [], "content": "Kéo thả đáp án thích hợp vào ô trống."}
            self.assertIn("drag_drop_empty_options", clean_local.check_rejection(q_dd, "toan.json", public_dir))

            # 4. Missing figure file & missing figure reference
            q_fig_file = {"id": 100004, "section": "TOAN", "figures": ["/exam-images/missing.png"], "content": "Cho đồ thị hàm số như hình vẽ."}
            self.assertTrue(any(r.startswith("missing_figure_file:") for r in clean_local.check_rejection(q_fig_file, "toan.json", public_dir)))

            q_fig_ref = {"id": 100005, "section": "TOAN", "figures": [], "content": "Cho đồ thị như hình vẽ bên."}
            self.assertIn("missing_figure_reference", clean_local.check_rejection(q_fig_ref, "toan.json", public_dir))

            # 5. Valid question passes
            q_ok = {"id": 100006, "section": "TOAN", "question_type": "Trac_nghiem_1_dap_an", "figures": [], "content": "Tính giá trị biểu thức $2+2$."}
            self.assertEqual([], clean_local.check_rejection(q_ok, "toan.json", public_dir))

    def test_parse_tail_answer_table_and_blocks(self) -> None:
        tail = "Đáp Án.\n1. C\n2. D\n3\n16419\n"
        table = clean_local._parse_tail_answer_table(tail)
        self.assertEqual(table[1], "C")
        self.assertEqual(table[2], "D")
        self.assertEqual(table[3], "16419")

        body = (
            "Câu 1. Tìm giá trị lớn nhất của hàm số trên đoạn [0; 2].\n"
            "Đáp án đúng là \"145,6 | 145.6\"\n"
            "Lời giải\n"
            "Ta tính đạo hàm và thay biên.\n"
        )
        blocks = clean_local._parse_question_blocks(body)
        self.assertEqual(len(blocks), 1)
        self.assertEqual(blocks[0]["answer"], "145,6 | 145.6")
        self.assertIn("Ta tính đạo hàm", blocks[0]["solution"])

    def test_process_file_writes_rejected(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            bank_path = root / "toan.json"
            rejected_path = root / "rejected" / "toan.json"
            items = [
                {"id": 100001, "section": "TOAN", "content": "Tính giá trị hàm số $f(x) = x + 1$ tại $x = 2$.", "figures": [], "options": [{"id": "A", "text": "1"}, {"id": "B", "text": "2"}, {"id": "C", "text": "3"}, {"id": "D", "text": "4"}], "answer": "A"},
                {"id": 100002, "section": "TOAN", "content": "Tính giá trị hàm số \u220e(x) tại x = 1.", "figures": [], "answer": "42"},
            ]
            bank_path.write_text(json.dumps(items, ensure_ascii=False), encoding="utf-8")
            stats = clean_local.process_file(bank_path, rejected_path, root, {}, {}, skip_pdf=True, dry_run=False)
            self.assertEqual(stats["kept"], 1)
            self.assertEqual(stats["rejected"], 1)
            self.assertEqual(len(json.loads(bank_path.read_text(encoding="utf-8"))), 1)
            rej = json.loads(rejected_path.read_text(encoding="utf-8"))
            self.assertEqual(len(rej), 1)
            self.assertEqual(rej[0]["reject_reasons"], ["broken_math_font"])


if __name__ == "__main__":
    unittest.main()
