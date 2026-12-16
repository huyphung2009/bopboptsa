import test from 'node:test';
import assert from 'node:assert/strict';
import { importQuestionsToBank, formatBankAnswer, formatBankAnswerForLatex, extractRoundingNote, formatTopicLabel } from '../src/lib/tsaMathBank.ts';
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
    { id: 100015, section: 'DOC_HIEU', passage: 'Đoạn văn hợp lệ', question: 'Câu hỏi đọc hiểu hợp lệ đầy đủ.', options: [{ id: 'A', text: '1' }, { id: 'B', text: '2' }, { id: 'C', text: '3' }, { id: 'D', text: '4' }], answer: 'A', explanation: 'Có lời giải' },
    { id: 100016, section: 'TOAN', question: 'Câu hỏi bị lỗi || || trong đề.', answer: 'A', explanation: 'Có lời giải' },
    { id: 100017, section: 'TOAN', question: 'Cho dãy số {} n u thỏa mãn.', answer: 'A', explanation: 'Có lời giải' },
    { id: 100018, section: 'TOAN', question: 'Biểu thức 1 ( 2 2 ) - - f x x x bị lỗi.', answer: 'A', explanation: 'Có lời giải' },
    { id: 100019, section: 'TOAN', question: 'Quá ngắn', answer: 'A', explanation: 'Có lời giải' },
    { id: 100020, section: 'TOAN', question: 'cắt đầu chữ thường nên bị loại.', answer: 'A', explanation: 'Có lời giải' },
    { id: 100021, section: 'TOAN', question: 'Câu hỏi có đáp án rác hợp lệ.', answer: 'Kéo biểu thức vào ô trống', explanation: 'Có lời giải' },
    { id: 100022, section: 'TOAN', question: 'Câu hỏi trắc nghiệm thiếu lựa chọn.', options: [{ id: 'A', text: '1' }, { id: 'B', text: '2' }], answer: 'A', explanation: 'Có lời giải' },
    { id: 100023, section: 'TOAN', question: 'Câu hỏi Đúng/Sai thiếu mệnh đề.', type: 'true_false', statements: [{ id: 'a', text: 'Ý 1', correct: true }], answer: 'a) Đúng', explanation: 'Có lời giải' },
    { id: 100024, section: 'TOAN', question: 'Cho hàm số có đồ thị như Hình 1 bên dưới.', answer: '5', explanation: 'Có lời giải' },
    { id: 100025, section: 'TOAN', question: 'Đánh giá nhận định ĐÁNH GIÁ Đúng hay Sai sau đây.', answer: '5', explanation: 'Có lời giải' },
    { id: 100026, section: 'TOAN', question: 'Theo bài báo về GPT-4 trong xã hội hiện đại.', answer: '5', explanation: 'Có lời giải' },
    { id: 100027, section: 'TOAN', question: 'Tính giá trị hàm số tại x = 1.', answer: '......', explanation: 'Có lời giải' },
    { id: 100028, section: 'TOAN', question: 'Tìm nghiệm của phương trình x + 1 = 0.', answer: 'đất', explanation: 'Có lời giải' },
    { id: 100029, section: 'TOAN', question: 'Tìm giá trị lớn nhất của hàm số y = x + 1.', answer: 'Giá trị lớn nhất của biểu thức này dài hơn bốn mươi ký tự rất nhiều.', explanation: 'Có lời giải' },
    { id: 100030, section: 'TOAN', question: 'Hòa tan NaCl vào dung dịch bão hòa.', answer: '5', explanation: 'Có lời giải' },
  ], []);
  assert.equal(added.length, 2);
  assert.equal(added[0].id, 100015);
  assert.equal(added[1].id, 100030);
  assert.equal(added[1].section, 'KHOA_HOC');
  assert.equal(formatBankAnswerForLatex({ correctAnswer: '\\sqrt{3}' }), '$\\sqrt{3}$');
  assert.equal(formatTopicLabel('Giai_tich_Ham_so'), 'Giải tích & Hàm số');
  assert.equal(formatTopicLabel('Dai_so_So_hoc'), 'Đại số, Dãy số & Số học');
  assert.equal(formatTopicLabel('To_hop_Xac_suat'), 'Tổ hợp - Xác suất - Thống kê');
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
