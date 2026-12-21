export type TsaSectionId = 'toan' | 'doc_hieu' | 'khoa_hoc';
export type TsaLevel = 'M1' | 'M2' | 'M3';

export const TSA_SECTIONS: Array<{
  id: TsaSectionId;
  title: string;
  questionCount: number;
  durationMinutes: number;
}> = [
  { id: 'toan', title: 'Toán', questionCount: 40, durationMinutes: 60 },
  { id: 'doc_hieu', title: 'Đọc hiểu', questionCount: 20, durationMinutes: 30 },
  { id: 'khoa_hoc', title: 'Khoa học', questionCount: 40, durationMinutes: 60 },
];

export const MATH_TOPIC_GROUPS = {
  'Đại số': [
    'Biểu thức đại số/đa thức/hằng đẳng thức/phân thức/căn thức',
    'Tập hợp, mệnh đề và biểu đồ Ven',
    'Hàm số và đồ thị',
    'Phương trình, hệ phương trình và định lý Viète',
    'Bất đẳng thức, bất phương trình và quy hoạch tuyến tính',
    'Dãy số, cấp số cộng và cấp số nhân',
    'Đại số tổ hợp và nhị thức Newton',
    'Hàm số lượng giác, công thức và phương trình lượng giác',
  ],
  'Số học': [
    'Số tự nhiên, số nguyên (chia hết, ước/bội, số nguyên tố, chữ số tận cùng)',
    'Số hữu tỷ, số thực',
    'Tỷ lệ, phần trăm, tỷ lệ thức và bài toán thực tế',
  ],
  'Giải tích': [
    'Giới hạn và hàm số liên tục',
    'Đạo hàm',
    'Ứng dụng đạo hàm để khảo sát và vẽ đồ thị hàm số',
    'Nguyên hàm, tích phân và ứng dụng',
    'Hàm số mũ và hàm số lôgarit',
  ],
  'Hình học và đo lường': [
    'Hình học phẳng cơ bản và hệ thức lượng trong tam giác',
    'Vectơ trong mặt phẳng',
    'Phương pháp tọa độ trong mặt phẳng Oxy',
    'Đường thẳng, mặt phẳng và quan hệ song song trong không gian',
    'Quan hệ vuông góc, khoảng cách, góc và thể tích trong không gian',
    'Khối tròn xoay (nón, trụ, cầu)',
    'Vectơ trong không gian',
    'Phương pháp tọa độ trong không gian Oxyz',
  ],
  'Xác suất và thống kê': [
    'Số gần đúng và sai số',
    'Các số đặc trưng của mẫu số liệu',
    'Mô tả và biểu diễn dữ liệu',
    'Xác suất cổ điển và các quy tắc tính xác suất',
    'Xác suất có điều kiện (toàn phần, công thức Bayes)',
  ],
} as const;

export const READING_SKILLS = [
  'Ý chính, chủ đề, nhan đề',
  'Tìm chi tiết, thông tin trong bài',
  'Suy luận, hàm ý',
  'Mục đích, quan điểm, thái độ và giọng văn tác giả',
  'Nghĩa của từ, cụm từ theo ngữ cảnh',
  'Quan hệ logic, nhân quả, chuỗi sự kiện và so sánh',
  'Đánh giá bằng chứng, lập luận và tích hợp thông tin',
] as const;

export const READING_GENRES = [
  'Văn bản báo chí',
  'Văn bản khoa học kỹ thuật / công nghệ',
  'Văn bản khoa học xã hội',
  'Văn bản văn học',
] as const;

export const SCIENCE_SKILLS = [
  'Xác định thứ nguyên, sai số và chữ số có nghĩa',
  'Nhận biết thông tin từ bảng số liệu và đồ thị',
  'Nhận biết và phân tích thông tin từ bài đọc khoa học',
  'Phân tích thông tin và tính toán đúng đơn vị',
  'Phân tích số liệu dạng bảng, đồ thị và số liệu bất thường',
  'Phân tích sơ đồ phản ứng hóa học',
  'Phân tích nguyên lý và luận điểm khoa học',
  'Phân tích thí nghiệm (dụng cụ, biến số, hiện tượng)',
  'Nguyên lý khoa học (mô hình, sơ đồ cơ chế)',
  'Biểu diễn và xử lý kết quả thực nghiệm',
] as const;

export const SCIENCE_DOMAINS = {
  'Cơ sở khoa học về Vật lý': [
    'Thứ nguyên, đơn vị và sai số đo lường',
    'Cơ học và Động lực học',
    'Dao động và Sóng',
    'Nhiệt học và Nhiệt động lực học',
    'Điện học và Điện từ học',
    'Quang học',
    'Vật lý hạt nhân và Thiên văn học',
  ],
  'Cơ sở khoa học về Hóa học': [
    'Cấu tạo nguyên tử, Bảng tuần hoàn và Liên kết hóa học',
    'Cân bằng hóa học, Nhiệt động và Tốc độ phản ứng',
    'Dung dịch, Độ tan và Điện phân',
    'Hóa học vô cơ và Công nghiệp',
    'Hóa học hữu cơ và Nhóm chức',
    'Peptide – Protein – Enzyme và Polymer',
  ],
  'Cơ sở khoa học về Sinh học': [
    'Vật chất của tế bào',
    'Cấu tạo, phân loại và chức năng tế bào',
    'Trao đổi vật chất và năng lượng ở tế bào',
    'Trao đổi thông tin giữa các tế bào',
    'Chu kỳ tế bào và nguyên phân',
    'Công nghệ tế bào',
    'Bệnh truyền nhiễm và các tác nhân gây bệnh',
    'Miễn dịch ở người và động vật',
    'Sinh học phân tử',
    'Vi sinh vật học',
  ],
} as const;
