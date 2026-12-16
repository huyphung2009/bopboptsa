import assert from 'node:assert/strict';
import { test, after } from 'node:test';
import { createServer } from 'vite';

const server = await createServer({ configFile: false, server: { middlewareMode: true } });
const { normalizeImportedExamJson } = await server.ssrLoadModule('/src/utils/examJsonNormalizer.ts');
process.on('exit', () => { void server.close(); });

test('preserves flat passage, image and answer in imported questions', () => {
  const { exam } = normalizeImportedExamJson({ title: 'Đề', questions: [
    { id: '100001', subject: 'DOC_HIEU', type: 'single_choice', passage: 'Đoạn $x$', image_url: '/image.png', question: 'Chọn?', options: { A: 'Một', B: '$x$' }, answer: 'B', explanation: 'Lời giải' },
  ] });
  const q = exam.questions[0];
  assert.equal(q.correctOption, 'B');
  assert.deepEqual(q.images, ['/image.png']);
  assert.equal(exam.passages.find((p) => p.id === q.passageId)?.content, 'Đoạn $x$');
});

test('preserves flat answers for short and drag drop questions', () => {
  const { exam } = normalizeImportedExamJson({ title: 'Đề', questions: [
    { id: '100001', type: 'short_answer', question: 'Tính', answer: '$2$' },
    { id: '100002', type: 'drag_drop', question: 'Điền [[blank_1]]', answer: { blank_1: '$x$' } },
  ] });
  assert.deepEqual(exam.questions[0].correctAnswers, ['$2$']);
  assert.deepEqual(exam.questions[1].blanks, [{ id: 'blank_1', correctWord: '$x$' }]);
});
