import assert from 'node:assert/strict';
import { test, after } from 'node:test';
import { createServer } from 'vite';

const server = await createServer({ configFile: false, server: { middlewareMode: true } });
const { importQuestionsToBank } = await server.ssrLoadModule('/src/lib/tsaMathBank.ts');
after(() => server.close());

const base = {
  id: 108001,
  section: 'TOAN',
  topic: 'Dai_so_Day_so_So_hoc',
  difficulty: 'M1',
  question: 'Tính giá trị của biểu thức $1+1$.',
  explanation: 'Ta có $1+1=2$.',
};

function importOne(question: Record<string, unknown>) {
  return importQuestionsToBank([question], [], 'test', { trustedPrebuilt: true });
}

test('accepts drag-drop answer maps without multiple-choice options', () => {
  const result = importOne({
    ...base,
    question_type: 'Keo_tha',
    wordBank: ['2'],
    question: 'Điền kết quả vào chỗ trống: ___',
    answer: { '1': '2' },
  });
  assert.equal(result.bank.length, 1);
  assert.equal(result.rejected, 0);
  assert.deepEqual(result.bank[0].correctAnswer, { '1': '2' });
  assert.deepEqual(result.bank[0].blanks, [{ id: '1', correctWord: '2' }]);
  assert.deepEqual(result.bank[0].wordBank, ['2']);
});

test('accepts drag-drop answer arrays without multiple-choice options', () => {
  const result = importOne({
    ...base,
    question_type: 'Keo_tha',
    question: 'Điền kết quả: [blank_1]',
    answer: ['$2$'],
  });
  assert.equal(result.bank.length, 1);
  assert.equal(result.rejected, 0);
});

test('accepts short-answer text without multiple-choice options', () => {
  const result = importOne({
    ...base,
    question_type: 'Dien_dap_an_ngan',
    answer: '2',
  });
  assert.equal(result.bank.length, 1);
  assert.equal(result.rejected, 0);
});

test('accepts a true-false answer map without options', () => {
  const result = importOne({
    ...base,
    question_type: 'Dung_Sai_4_y',
    question: 'Xét đúng sai: $1+1=2$.',
    statements: [
      { id: 'a', text: '$1+1=2$', correct: true },
      { id: 'b', text: '$1+1=3$', correct: false },
    ],
    answer: { a: true, b: false },
  });
  assert.equal(result.bank.length, 1);
  assert.equal(result.rejected, 0);
});

test('accepts true-false statements stored with single-choice type', () => {
  const result = importOne({
    ...base,
    question_type: 'Trac_nghiem_1_dap_an',
    question: 'Xét các mệnh đề: (a) $1+1=2$; (b) $1+1=3$.',
    statements: [
      { id: 'a', text: '$1+1=2$' },
      { id: 'b', text: '$1+1=3$' },
    ],
    answer: 'a: Đúng; b: Sai',
  });
  assert.equal(result.bank.length, 1);
  assert.equal(result.rejected, 0);
});

test('accepts a fill-in text answer stored with single-choice type', () => {
  const result = importOne({
    ...base,
    question_type: 'Trac_nghiem_1_dap_an',
    section: 'DOC_HIEU',
    group_content: 'Một ngữ liệu đủ dài để trả lời câu hỏi đọc hiểu.',
    question: 'Điền từ thích hợp: ______.',
    answer: 'lí trí; tình cảm',
  });
  assert.equal(result.bank.length, 1);
  assert.equal(result.rejected, 0);
});

test('still rejects records with a missing answer', () => {
  const result = importOne({
    ...base,
    question_type: 'Dien_dap_an_ngan',
  });
  assert.equal(result.bank.length, 0);
  assert.equal(result.rejected, 1);
  assert.equal(result.rejectionReasons['thiếu answer'], 1);
});
