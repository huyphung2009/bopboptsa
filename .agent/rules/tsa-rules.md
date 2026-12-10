---
trigger: always_on
---

# Quy tắc bắt buộc cho Hệ thống Ngân hàng Đề TSA (3 kho riêng: Toán / Đọc hiểu / Khoa học)

1. **ID 6 chữ số duy nhất toàn hệ thống**:
   - Mỗi câu hỏi phải có `"id"` là số nguyên gồm đúng 6 chữ số từ `100000` đến `999999`.
   - Tuyệt đối không trùng `"id"` với bất kỳ câu hỏi nào đang có trong **cả 3 file**: `bank/toan.json`, `bank/doc_hieu.json`, `bank/khoa_hoc.json`.

2. **Bảo toàn 100% nguyên bản & Sạch tiêu đề/chân trang**:
   - Giữ nguyên vẹn 100% số lượng câu hỏi, ngữ liệu, bảng số liệu, biểu đồ, hình vẽ và công thức toán/khoa học (chuẩn hóa bằng LaTeX `$...$` / `$$...$$`).
   - Tuyệt đối KHÔNG cắt bớt câu, KHÔNG gộp câu, KHÔNG tự bịa câu hoặc bịa đáp án.
   - Bắt buộc lọc bỏ các dòng header/footer, số trang, watermark và câu khẩu hiệu động viên ở đầu/cuối trang PDF (ví dụ: *"THẤT BẠI trong chuẩn bị..."*, *"Practice makes perfect"*, *"Chinh phục kì thi..."*).
   - Chỉ cắt đúng vùng hình vẽ/đồ thị/sơ đồ thực tế (300 DPI + lề 20px), **TUYỆT ĐỐI KHÔNG** chụp nguyên cả trang chữ PDF làm ảnh minh họa.
   - Đảm bảo giữ đủ `options` (A/B/C/D), `statements` (a/b/c/d Đúng/Sai), `wordBank` + `blanks` (`[[blank_1]]`) cho mọi câu hỏi tương tác.
   - Nếu đề gốc chưa có đáp án hoặc thiếu đáp án, ghi rõ `"answer": "CHUA_CO_DAP_AN"`.

3. **Cấu trúc bắt buộc cho từng phần**:

   - **Phần Toán (`bank/toan.json` — 40 câu/đề)**:
     - `"section"`: `"TOAN"`
     - `"topic"`: `"Giai_tich_Ham_so"` | `"To_hop_Xac_suat_Thong_ke"` | `"Hinh_hoc_Oxyz"` | `"Dai_so_Day_so_So_hoc"`
     - `"difficulty"`: `"M1"` (Tái hiện) | `"M2"` (Suy luận) | `"M3"` (Bậc cao)
     - `"question_type"`: `"Trac_nghiem_1_dap_an"` | `"Chon_nhieu_dap_an"` | `"Dung_Sai_4_y"` | `"Keo_tha"` | `"Dien_dap_an_ngan"`
     - `"figures"`: danh sách đường dẫn ảnh/mô tả hình nếu câu có đồ thị/hình vẽ (hoặc `[]`)
     - `"content"`, `"options"`, `"answer"`, `"format_note"`, `"solution"`

   - **Phần Đọc hiểu (`bank/doc_hieu.json` — 20 câu/đề, cụm 10 câu/ngữ liệu)**:
     - `"section"`: `"DOC_HIEU"`
     - `"passage_id"`: mã bài đọc/ngữ liệu (ví dụ `"DH_01"`, `"DH_02"`)
     - `"passage_text"`: toàn văn ngữ liệu bài đọc (giữ nguyên 100%, không tóm tắt)
     - Đi theo từng ngữ liệu và **cụm 10 câu** của ngữ liệu đó; nếu 1 bài đọc có 10 câu thì giữ trọn cụm 10 câu cùng `passage_id`, không xé lẻ ngữ liệu.
     - `"topic"`: `"Y_chinh_Tieu_de"` | `"Chi_tiet"` | `"Tu_vung_Ngu_canh"` | `"Cau_truc_Doan"` | `"Giong_dieu_Thai_do"` | `"Suy_luan_Ham_y"` | `"Danh_gia_Lap_luan"`
     - `"difficulty"`: `"M1"` | `"M2"` | `"M3"`
     - `"question_type"`: `"Trac_nghiem_1_dap_an"` | `"Chon_nhieu_dap_an"` | `"Dung_Sai_4_y"` | `"Keo_tha"` | `"Dien_dap_an_ngan"`
     - `"content"`, `"options"`, `"answer"`, `"format_note"`, `"solution"`

   - **Phần Khoa học (`bank/khoa_hoc.json` — 40 câu/đề, cụm 5 câu/bài+hình)**:
     - `"section"`: `"KHOA_HOC"`
     - `"subject"`: `"LY"` (Vật lý) | `"HOA"` (Hóa học) | `"SINH"` (Sinh học) — **bắt buộc**.
     - `"passage_id"`: mã cụm bài đọc/thí nghiệm (ví dụ `"KH_LY_01"`, `"KH_HOA_01"`, `"KH_SINH_01"`)
     - `"passage_text"`: toàn văn bài đọc/mô tả thí nghiệm/bảng số liệu
     - `"figures"`: danh sách mô tả hình/biểu đồ/sơ đồ hoặc đường dẫn ảnh trích xuất từ PDF (300 DPI + lề an toàn 20px) gắn với **cụm 5 câu** của bài/hình đó. Khi trộn đề ưu tiên giữ trọn cụm 5 câu đi cùng bài đọc/hình để không mất ngữ cảnh và không mất phần hình.
     - `"topic"`: `"Bieu_do_So_lieu"` | `"Thi_nghiem_Nghien_cuu"` | `"Tranh_luan_Quan_diem"` | `"Tinh_toan_Lien_mon"`
     - `"difficulty"`: `"M1"` | `"M2"` | `"M3"`
     - `"question_type"`: `"Trac_nghiem_1_dap_an"` | `"Chon_nhieu_dap_an"` | `"Dung_Sai_4_y"` | `"Keo_tha"` | `"Dien_dap_an_ngan"`
     - `"content"`, `"options"`, `"answer"`, `"format_note"`, `"solution"`

4. **Quyền chạy lệnh Terminal**:
   - Được phép tự chạy lệnh terminal (Node.js / Python / pip) để đọc PDF, render trang/cắt hình ảnh khi có hình vẽ/biểu đồ/sơ đồ, và xử lý JSON vào 3 file kho.
