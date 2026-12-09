---
description: Quét PDF mới trong pdf_inbox/, trích xuất đầy đủ text và hình vẽ/biểu đồ, gán ID 6 chữ số không trùng vào bank/toan.json, bank/doc_hieu.json, bank/khoa_hoc.json và chuyển PDF sang processed_pdfs/
---

# Quy trình Nhập đề PDF vào 3 Kho Ngân hàng TSA (`/import-pdf`)

1. **Quét `pdf_inbox/`**:
   - Kiểm tra tất cả các file `.pdf` mới trong thư mục `pdf_inbox/`. Nếu không có file nào, thông báo cho người dùng đặt file PDF vào `pdf_inbox/` rồi dừng.

2. **Đọc & Trích xuất toàn diện cả Text + Hình vẽ/Biểu đồ**:
   - Dùng công cụ terminal (Node.js `pdfjs-dist` + `@napi-rs/canvas` hoặc Python) để render trang PDF ở độ phân giải cao (tối thiểu 150–300 DPI).
   - Nếu có hình vẽ, đồ thị, sơ đồ thí nghiệm, bảng số liệu:
     - Cắt ảnh ở **300 DPI** kèm **lề an toàn 20px** xung quanh vào `public/exam-images/` và lưu đường dẫn + mô tả chi tiết vào trường `"figures"` để tuyệt đối không mất phần hình.
     - Bảng số liệu chuyển sang Markdown Table hoặc HTML `<table>` chuẩn; công thức toán/khoa học chuẩn hóa bằng LaTeX (`$...$`).
   - Giữ nguyên 100% số lượng câu hỏi và nội dung gốc. Nếu đề gốc chưa có đáp án, ghi `"answer": "CHUA_CO_DAP_AN"`.

3. **Gán ID 6 chữ số duy nhất & Phân luồng vào 3 file kho**:
   - Đọc toàn bộ `id` đang có ở **cả 3 file** `bank/toan.json`, `bank/doc_hieu.json`, `bank/khoa_hoc.json` để đảm bảo không trùng bất kỳ ID 6 chữ số (`100000`–`999999`) nào.
   - Ghi đúng phần vào đúng file:
     - **Toán** (`section: "TOAN"`) $\rightarrow$ `bank/toan.json`
     - **Đọc hiểu** (`section: "DOC_HIEU"`, gắn `passage_id`, `passage_text` giữ nguyên cụm 10 câu) $\rightarrow$ `bank/doc_hieu.json`
     - **Khoa học** (`section: "KHOA_HOC"`, bắt buộc `subject: "LY" | "HOA" | "SINH"`, gắn `passage_id`, `passage_text`, `figures` giữ nguyên cụm 5 câu) $\rightarrow$ `bank/khoa_hoc.json`

4. **Chuyển PDF sang `processed_pdfs/` & Báo cáo**:
   - Di chuyển các file `.pdf` đã xử lý xong từ `pdf_inbox/` sang `processed_pdfs/`.
   - Báo cáo chi tiết:
     - Số câu vừa thêm vào `bank/toan.json`, `bank/doc_hieu.json`, `bank/khoa_hoc.json` (chia rõ Lý / Hóa / Sinh).
     - Tổng số câu hiện có trong từng file kho và toàn hệ thống.
