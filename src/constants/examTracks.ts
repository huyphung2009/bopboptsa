export type ExamTrackId = 'TSA' | 'HSA' | 'V-ACT' | 'THPT';

export const EXAM_TRACKS: Record<ExamTrackId, {
  label: string;
  description: string;
  primary: string;
  hover: string;
  soft: string;
  gradient: string;
  targetDate: string;
}> = {
  TSA: { label: 'Đánh giá tư duy (ĐHBK Hà Nội)', description: 'Đánh giá tư duy TSA', primary: '#cd1627', hover: '#b51221', soft: '#fef2f2', gradient: 'from-[#b91423] via-[#cd1627] to-[#e11d48]', targetDate: '2027-01-17T08:00:00+07:00' },
  HSA: { label: 'Đánh giá năng lực ĐHQG Hà Nội', description: 'Đánh giá năng lực HSA', primary: '#15803d', hover: '#166534', soft: '#f0fdf4', gradient: 'from-[#14532d] via-[#15803d] to-[#16a34a]', targetDate: '2027-03-15T08:00:00+07:00' },
  'V-ACT': { label: 'Đánh giá năng lực ĐHQG TP.HCM', description: 'Đánh giá năng lực V-ACT', primary: '#1d4ed8', hover: '#1e40af', soft: '#eff6ff', gradient: 'from-[#1e3a8a] via-[#1d4ed8] to-[#2563eb]', targetDate: '2027-03-29T08:00:00+07:00' },
  THPT: { label: 'Tốt nghiệp THPT Quốc gia', description: 'Tốt nghiệp THPT Quốc gia', primary: '#7c3aed', hover: '#6d28d9', soft: '#f5f3ff', gradient: 'from-[#5b21b6] via-[#7c3aed] to-[#8b5cf6]', targetDate: '2027-06-25T08:00:00+07:00' },
};
