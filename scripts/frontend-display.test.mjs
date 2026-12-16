import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatBankAnswer } from '../src/lib/tsaMathBank.ts';
import { isMarqueeSupporter } from '../src/utils/marquee.ts';

test('lọc bản ghi thử nghiệm rõ ràng, giữ lời ủng hộ hợp lệ', () => {
  assert.equal(isMarqueeSupporter({ display_name: 'test', message: 'hello' }), false);
  assert.equal(isMarqueeSupporter({ display_name: 'Lan', message: 'test 123' }), false);
  assert.equal(isMarqueeSupporter({ display_name: 'Lan', message: 'Chúc mọi người thi tốt!' }), true);
});

test('hiển thị nhãn đáp án thiếu thay vì mã nội bộ', () => {
  assert.equal(formatBankAnswer({ correctAnswer: 'CHUA_CO_DAP_AN' }), 'Chưa có đáp án');
});

test('hiển thị vị trí ô trống và giữ nội dung đáp án', () => {
  assert.equal(formatBankAnswer({ correctAnswer: { blank_1: 'Hà Nội', blank_2: 'Huế' } }), 'Ô trống 1: Hà Nội; Ô trống 2: Huế');
});
