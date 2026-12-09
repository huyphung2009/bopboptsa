---
description: Tra cứu câu hỏi theo ID 6 chữ số trên cả 3 file bank/toan.json, bank/doc_hieu.json, bank/khoa_hoc.json
---

# Quy trình Tra cứu Câu hỏi theo ID 6 chữ số (`/lookup-id`)

1. **Nhận danh sách ID**:
   - Trích xuất toàn bộ các mã ID 6 chữ số (`100000`–`999999`) từ yêu cầu của người dùng.

2. **Tìm kiếm trên cả 3 kho**:
   - Quét lần lượt `bank/toan.json`, `bank/doc_hieu.json` và `bank/khoa_hoc.json` để tìm chính xác từng câu hỏi có `"id"` trùng khớp.

3. **Hiển thị đầy đủ kết quả**:
   - Với mỗi ID tìm thấy, hiển thị:
     - **Mã ID 6 chữ số** & **File nguồn** (`toan.json` / `doc_hieu.json` / `khoa_hoc.json`)
     - **Phân loại**: `section`, `subject` (nếu Khoa học), `topic`, `difficulty`, `question_type`, `passage_id`
     - **Ngữ liệu (`passage_text`) & Phần hình (`figures`)** (nếu có)
     - **Nội dung câu hỏi (`content`) & các lựa chọn (`options`)**
     - **Đáp án chuẩn (`answer`)** (hoặc `"CHUA_CO_DAP_AN"`)
     - **Lưu ý định dạng / bẫy (`format_note`)** & **Lời giải chi tiết (`solution`)**
   - Báo rõ nếu có mã ID nào không tồn tại trong cả 3 file kho.
