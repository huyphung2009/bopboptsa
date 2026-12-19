# STATUS_CLAUDE

- Đã tạo migration `supabase/migrations/20261219000000_tsa_question_bank.sql` cho bảng `public.tsa_question_bank`, RLS đọc công khai và ghi chỉ Super Admin.
- Chức năng “Đồng bộ kho chuẩn” hiện lọc câu thiếu `answer`, thiếu `explanation`, chứa `∎`, câu `DOC_HIEU` thiếu `passage`, hoặc câu trắc nghiệm/kéo thả không có `options`; banner hiển thị tổng số câu bị loại và lý do.
- Dữ liệu hợp lệ được upsert lên `tsa_question_bank` và vẫn cập nhật kho local để các màn hình hiện tại dùng được.
- Đã chạy `npm run build`: thành công; còn cảnh báo bundle lớn hơn 500 kB.
- Chưa commit/push trong trạng thái này.
