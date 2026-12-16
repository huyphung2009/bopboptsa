import test from 'node:test';
import assert from 'node:assert/strict';
import { importQuestionsToBank, formatBankAnswer, extractRoundingNote, formatTopicLabel } from '../src/lib/tsaMathBank.ts';
import { isMarqueeSupporter } from '../src/utils/marquee.ts';

test('preserves interchange passage and image URL', () => {
  const [q] = importQuestionsToBank([{ id: 100001, question: 'Câu hỏi đọc hiểu mẫu đầy đủ.', passage: 'Ngữ liệu $x$', image_url: 'https://example.com/a.png', answer: '$x$', explanation: 'Lời giải ngắn gọn và rõ ràng.' }], []).added;
  assert.equal(q.group_content, 'Ngữ liệu $x$');
  assert.deepEqual(q.images, ['https://example.com/a.png']);
});

test('filters out invalid questions missing answer, explanation, passage for DOC_HIEU, or containing ∎', () => {
  const { added } = importQuestionsToBank([
    { id: 100010, section: 'TOAN', question: 'Câu hỏi thiếu đáp án hợp lệ.', explanation: 'Có lời giải' },
    { id: 100011, section: 'TOAN', question: 'Câu hỏi có đáp án chưa rõ.', answer: 'CHUA_CO_DAP_AN', explanation: 'Có lời giải' },
    { id: 100012, section: 'TOAN', question: 'Câu hỏi thiếu lời giải chi tiết.', answer: 'A' },
    { id: 100013, section: 'TOAN', question: 'Câu hỏi bị lỗi font ∎ trong đề.', answer: 'A', explanation: 'Có lời giải' },
    { id: 100014, section: 'DOC_HIEU', question: 'Câu hỏi đọc hiểu thiếu ngữ liệu.', answer: 'A', explanation: 'Có lời giải' },
    { id: 100015, section: 'DOC_HIEU', passage: 'Đoạn văn hợp lệ', question: 'Câu hỏi đọc hiểu hợp lệ đầy đủ.', answer: 'A', explanation: 'Có lời giải' },
    { id: 100016, section: 'TOAN', question: 'Câu hỏi bị lỗi || || trong đề.', answer: 'A', explanation: 'Có lời giải' },
    { id: 100017, section: 'TOAN', question: 'Cho dãy số {} n u thỏa mãn.', answer: 'A', explanation: 'Có lời giải' },
    { id: 100018, section: 'TOAN', question: 'Biểu thức 1 ( 2 2 ) - - f x x x bị lỗi.', answer: 'A', explanation: 'Có lời giải' },
    { id: 100019, section: 'TOAN', question: 'Quá ngắn', answer: 'A', explanation: 'Có lời giải' },
    { id: 100020, section: 'TOAN', question: 'cắt đầu chữ thường nên bị loại.', answer: 'A', explanation: 'Có lời giải' },
    { id: 100021, section: 'TOAN', question: 'Câu hỏi có đáp án rác hợp lệ.', answer: 'Kéo biểu thức vào ô trống', explanation: 'Có lời giải' },
  ], []);
  assert.equal(added.length, 1);
  assert.equal(added[0].id, 100015);
  assert.equal(formatTopicLabel('Giai_tich_Ham_so'), 'Giải tích & Hàm số');
  assert.equal(formatTopicLabel('Tinh_toan_Lien_mon'), 'Tính toán liên môn');
});

test('formats blank identifiers in textual answers', () => {
  assert.equal(formatBankAnswer({ correctAnswer: 'blank_1: $x$; blank_2: y' }), 'Ô trống 1: $x$; Ô trống 2: y');
});

test('does not add repeated all-or-nothing notices', () => {
  assert.equal(extractRoundingNote('Tính giá trị', 'Keo_tha'), '');
  assert.equal(extractRoundingNote('Tính giá trị', 'Keo_tha', 'Quy tắc All-or-Nothing: phải đúng toàn bộ các ý/ô mới được tính điểm tối đa. | làm tròn'), 'làm tròn');
});

test('filters test and junk messages without hiding normal messages', () => {
  const record = (message) => ({ display_name: 'An', message });
  assert.equal(isMarqueeSupporter(record('test test')), false);
  assert.equal(isMarqueeSupporter(record('aaaaaa')), false);
  assert.equal(isMarqueeSupporter(record('Chúc các bạn thi tốt!')), true);
});
