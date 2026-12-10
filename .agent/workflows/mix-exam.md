---
description: Trộn đề TSA từ 3 kho bank/toan.json, bank/doc_hieu.json, bank/khoa_hoc.json giữ trọn cụm ngữ liệu & phần hình, xuất vào exams/
---

# Quy trình Trộn đề TSA Chuẩn Ma Trận (`/mix-exam`)

1. **Đọc 3 file kho & Xác định chế độ trộn**:
   - Đọc `bank/toan.json`, `bank/doc_hieu.json`, `bank/khoa_hoc.json`.
   - Hỗ trợ 4 chế độ:
     - `FULL_100_CAU`: Toán 40 câu (60p) + Đọc hiểu 20 câu (30p) + Khoa học 40 câu (60p).
     - `TOAN_40`: 40 câu Toán từ `bank/toan.json`.
     - `DOC_HIEU_20`: 20 câu Đọc hiểu từ `bank/doc_hieu.json` (bốc theo **cụm 10 câu** cùng `passage_id`, giữ nguyên `passage_text`).
     - `KHOA_HOC_40`: 40 câu Khoa học từ `bank/khoa_hoc.json` (chia theo phân môn `LY` / `HOA` / `SINH`, bốc trọn **cụm 5 câu** cùng `passage_id` kèm `passage_text` và `figures`).

2. **Chuẩn ma trận & Không trùng ID**:
   - Tuyệt đối không trùng `id` 6 chữ số trong cùng 1 đề.
   - Tỉ lệ độ khó mục tiêu: `M1` ~25%, `M2` ~45%, `M3` ~30%.
   - Tỉ lệ chuyên đề Toán: Giải tích & Hàm số ~38–40%, Tổ hợp - Xác suất - Thống kê ~22–25%, Hình học & Oxyz ~22–25%, Đại số - Dãy số - Số học ~15%.
   - Nếu kho thiếu câu ở ô ma trận hoặc cụm nào, tự bù hợp lý từ nhóm gần nhất và ghi chú rõ trong bảng kiểm kê.

3. **Xuất file đề vào `exams/` & In báo cáo**:
   - Lưu file đề vào `exams/` (ví dụ `exams/de-tsa-mix-YYYYMMDD-HHMM.md`).
   - Xuất đầy đủ:
     1. Bảng kiểm kê ma trận + danh sách ID 6 chữ số (kèm ghi chú bù nếu có).
     2. Nội dung đề thi hoàn chỉnh (gồm `passage_text` và `figures` cho các cụm Đọc hiểu/Khoa học, đánh số Câu 1 $\rightarrow$ Câu N kèm `[ID: xxxxxx]`, **ẩn độ khó `M1/M2/M3` và ẩn đáp án**).
     3. Bảng đáp án đối chiếu cuối đề theo Câu và ID 6 chữ số.
