# Hợp đồng dữ liệu câu hỏi cho Antigravity

Xuất JSON UTF-8: một mảng các đối tượng câu hỏi, mỗi đối tượng có đủ các khóa sau. Đây là **hợp đồng trao đổi được yêu cầu**, không phải nguyên trạng kiểu nội bộ của frontend; cần chuyển đổi như bên dưới trước khi nhập ngân hàng câu hỏi.

| Trường | Kiểu | Quy tắc |
| --- | --- | --- |
| `id` | số nguyên | ID duy nhất gồm 6 chữ số, từ `100000` đến `999999`. |
| `subject` | chuỗi | Phần thi, ví dụ `TOAN`, `DOC_HIEU`, `KHOA_HOC`. |
| `topic` | chuỗi | Chủ đề phù hợp phần thi. |
| `level` | chuỗi | Mức độ câu hỏi. |
| `type` | chuỗi | Dạng câu hỏi; dùng `single_choice`, `multiple_choice_multi`, `true_false`, `drag_drop` hoặc `short_answer`. |
| `passage` | chuỗi hoặc `null` | Đoạn ngữ liệu đầy đủ liên quan; bắt buộc là chuỗi không rỗng cho câu đọc hiểu. Không có ngữ liệu thì `null`. |
| `image_url` | chuỗi hoặc `null` | URL hoặc đường dẫn ảnh liên quan; không có ảnh thì `null`. |
| `question` | chuỗi | Nội dung câu hỏi không rỗng, giữ LaTeX hợp lệ. |
| `options` | mảng | Các lựa chọn dạng `{ "id": "A", "text": "..." }`; dùng `[]` khi không có lựa chọn. |
| `answer` | chuỗi, mảng hoặc đối tượng | Đáp án đã kiểm chứng, không rỗng; phải phù hợp dạng câu hỏi. |
| `explanation` | chuỗi | Lời giải đúng, ngắn 3–4 dòng, LaTeX hợp lệ. |

**Chất lượng bắt buộc:** Không xuất `CHUA_CO_DAP_AN`; giải và kiểm chứng câu thiếu đáp án. Nếu không thể xác minh đáp án hoặc lời giải, loại câu khỏi dữ liệu xuất và báo để kiểm tra. Câu lỗi font chứa ký tự `∎` phải bị loại và báo kiểm tra. Không xuất câu đọc hiểu thiếu `passage`.

Ví dụ (ký tự xuống dòng và dấu gạch chéo LaTeX được escape theo JSON):

```json
[
  {
    "id": 100000,
    "subject": "TOAN",
    "topic": "Dai_so_Day_so_So_hoc",
    "level": "M1",
    "type": "single_choice",
    "passage": null,
    "image_url": null,
    "question": "Tính $1+1$.",
    "options": [{"id": "A", "text": "$2$"}, {"id": "B", "text": "$3$"}],
    "answer": "A",
    "explanation": "Ta có $1+1=2$.\nGiá trị cần tìm là $2$.\nChọn A."
  }
]
```

## Ánh xạ sang frontend hiện tại

Ngân hàng frontend dùng `TsaBankQuestion` trong `src/lib/tsaMathBank.ts`, không trực tiếp dùng toàn bộ các tên trường trong hợp đồng trên. Trước khi nhập, đổi `subject` → `section`, `level` → `difficulty`, `passage` → `group_content`, `image_url` → `images` (mảng rỗng hoặc một đường dẫn), `question` → `prompt`, `answer` → `correctAnswer`. `id`, `topic`, `type`, `options`, `explanation` được bộ nhập nhận; `type` được ánh xạ sang `question_type` nội bộ. Với câu đúng/sai hoặc kéo thả, cung cấp thêm cấu trúc `statements` hoặc `blanks`/`wordBank` theo `TsaBankQuestion` để frontend có đủ dữ liệu hiển thị.

Mô hình phòng thi `Question` trong `src/types/exam.ts` khác: dùng `prompt`, `images`, `passageId` liên kết với `Exam.passages`, và các trường đáp án phụ thuộc dạng câu. **Không nhập trực tiếp hợp đồng phẳng này vào editor đề:** bộ chuẩn hóa không đọc `answer`, có thể mặc định lựa chọn đầu tiên là đáp án đúng. Phải chuyển đáp án sang `correctOption`, `correctAnswers` hoặc cấu trúc tương ứng với dạng câu, và chuyển ngữ liệu thành `passages` kèm `passageId`.
