import test from 'node:test';
import assert from 'node:assert/strict';
import { importQuestionsToBank, formatBankAnswer, extractRoundingNote } from '../src/lib/tsaMathBank.ts';
import { isMarqueeSupporter } from '../src/utils/marquee.ts';

test('preserves interchange passage and image URL', () => {
  const [q] = importQuestionsToBank([{ id: 100001, question: 'Câu hỏi', passage: 'Ngữ liệu $x$', image_url: 'https://example.com/a.png', answer: '$x$', explanation: 'Lời giải ngắn.' }], []).added;
  assert.equal(q.group_content, 'Ngữ liệu $x$');
  assert.deepEqual(q.images, ['https://example.com/a.png']);
});

test('filters out invalid questions missing answer, explanation, passage for DOC_HIEU, or containing ∎', () => {
  const { added } = importQuestionsToBank([
    { id: 100010, section: 'TOAN', question: 'Thiếu đáp án', explanation: 'Có lời giải' },
    { id: 100011, section: 'TOAN', question: 'Đáp án rỗng', answer: 'CHUA_CO_DAP_AN', explanation: 'Có lời giải' },
    { id: 100012, section: 'TOAN', question: 'Thiếu lời giải', answer: 'A' },
    { id: 100013, section: 'TOAN', question: 'Lỗi font ∎', answer: 'A', explanation: 'Có lời giải' },
    { id: 100014, section: 'DOC_HIEU', question: 'Đọc hiểu thiếu ngữ liệu', answer: 'A', explanation: 'Có lời giải' },
    { id: 100015, section: 'DOC_HIEU', passage: 'Đoạn văn hợp lệ', question: 'Đọc hiểu hợp lệ', answer: 'A', explanation: 'Có lời giải' },
  ], []);
  assert.equal(added.length, 1);
  assert.equal(added[0].id, 100015);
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
