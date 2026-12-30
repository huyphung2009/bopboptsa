import {
  Award,
  BookOpen,
  CheckCircle2,
  Flame,
  Search,
  Shield,
  Trophy,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import campusImage from '../../../image/ảnh 2.png';

interface HeroShowcaseCarouselProps {
  examCount: number;
  totalQuestions: number;
  onJumpToExams: () => void;
  onOpenLeaderboard: () => void;
  onOpenRanks: () => void;
  onOpenBounty: () => void;
  onOpenIdLookup: () => void;
}

const SLIDE_COUNT = 4;
const AUTO_INTERVAL_MS = 5200;

/**
 * Cherry-picked from AECK's LandingPage 16:9 hero carousel.
 * Supports auto-advance (paused on hover), pill dot controls, and pointer swipe.
 * Uses only local assets plus live Parabol feature preview slides.
 */
export function HeroShowcaseCarousel({
  examCount,
  totalQuestions,
  onJumpToExams,
  onOpenLeaderboard,
  onOpenRanks,
  onOpenBounty,
  onOpenIdLookup,
}: HeroShowcaseCarouselProps) {
  const [active, setActive] = useState(0);
  const [paused, setPaused] = useState(false);
  const dragStartX = useRef<number | null>(null);

  useEffect(() => {
    if (paused) return;
    const timer = window.setInterval(() => {
      setActive((prev) => (prev + 1) % SLIDE_COUNT);
    }, AUTO_INTERVAL_MS);
    return () => window.clearInterval(timer);
  }, [paused]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    dragStartX.current = e.clientX;
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragStartX.current === null) return;
    const delta = e.clientX - dragStartX.current;
    dragStartX.current = null;
    if (Math.abs(delta) < 40) return;
    setActive((prev) =>
      delta < 0 ? (prev + 1) % SLIDE_COUNT : (prev - 1 + SLIDE_COUNT) % SLIDE_COUNT
    );
  };

  return (
    <div
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
    >
      <div
        style={{ touchAction: 'pan-y' }}
        onPointerDown={handlePointerDown}
        onPointerUp={handlePointerUp}
      >
        <div className="lp-float relative aspect-[16/9] overflow-hidden rounded-2xl border-2 border-[#0a1330] bg-white shadow-[0_14px_36px_-12px_rgba(10,19,48,0.28)] select-none">
          {/* Slide 1: Local HUST C1 Campus photo */}
          <div
            className={`absolute inset-0 transition-opacity duration-700 ${
              active === 0 ? 'opacity-100 z-10' : 'opacity-0 pointer-events-none'
            }`}
          >
            <img
              src={campusImage}
              alt="Parabol × AECK UI — Tòa nhà C1 Đại học Bách khoa Hà Nội"
              className="absolute inset-0 h-full w-full object-cover object-[center_26%]"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#0a1330]/90 via-[#0a1330]/35 to-transparent" />
            <div className="relative z-10 flex h-full flex-col justify-between p-4 sm:p-6 text-white">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full bg-[#cd1627] border border-white/40 px-2.5 py-0.5 text-[10px] sm:text-xs font-black uppercase tracking-wider">
                  TSA · HSA · V-ACT · THPTQG
                </span>
                <span className="rounded-full bg-white/90 px-2.5 py-0.5 text-[10px] sm:text-xs font-bold text-[#0a1330]">
                  {examCount} đề thi sẵn sàng
                </span>
              </div>
              <div>
                <h3 className="m-0 text-lg sm:text-2xl font-black leading-tight drop-shadow">
                  Kho đề sát cấu trúc 2026–2027
                </h3>
                <p className="mt-1 mb-0 text-xs sm:text-sm text-white/90 max-w-md line-clamp-2">
                  Luyện tập với {totalQuestions.toLocaleString('vi-VN')} câu hỏi đa dạng chuẩn
                  cấu trúc ĐHBK Hà Nội &amp; ĐHQG.
                </p>
                <button
                  type="button"
                  onClick={onJumpToExams}
                  className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-white px-3.5 py-1.5 text-xs font-bold text-[#0a1330] hover:bg-[#fbbf24] transition-colors cursor-pointer"
                >
                  <BookOpen className="w-3.5 h-3.5 text-[#cd1627]" />
                  Khám phá ngay
                </button>
              </div>
            </div>
          </div>

          {/* Slide 2: Phòng thi chuẩn máy tính & IRT */}
          <div
            className={`absolute inset-0 transition-opacity duration-700 ${
              active === 1 ? 'opacity-100 z-10' : 'opacity-0 pointer-events-none'
            }`}
          >
            <div className="aeck-grid-red flex h-full flex-col justify-between p-4 sm:p-6 text-white">
              <div className="flex items-center justify-between gap-2">
                <span className="rounded-full bg-[#fbbf24] border-2 border-[#0a1330] px-2.5 py-0.5 text-[10px] sm:text-xs font-black uppercase text-[#0a1330]">
                  Phòng thi mô phỏng thật
                </span>
                <span className="inline-flex items-center gap-1 rounded-full bg-white/20 px-2.5 py-0.5 text-[10px] sm:text-xs font-bold">
                  <Shield className="w-3 h-3" /> Giám sát 5 lớp
                </span>
              </div>
              <div className="grid grid-cols-3 gap-2 sm:gap-3 my-auto py-2">
                <div className="rounded-xl border-2 border-[#0a1330] bg-white p-2.5 sm:p-3 text-center text-[#0a1330] shadow-[0_3px_0_#0a1330]">
                  <div className="text-[10px] font-bold uppercase text-gray-500">Toán học</div>
                  <div className="mt-0.5 text-sm sm:text-lg font-black text-[#cd1627]">60 phút</div>
                  <div className="text-[10px] font-semibold text-gray-600">40 câu</div>
                </div>
                <div className="rounded-xl border-2 border-[#0a1330] bg-white p-2.5 sm:p-3 text-center text-[#0a1330] shadow-[0_3px_0_#0a1330]">
                  <div className="text-[10px] font-bold uppercase text-gray-500">Đọc hiểu</div>
                  <div className="mt-0.5 text-sm sm:text-lg font-black text-[#15803d]">30 phút</div>
                  <div className="text-[10px] font-semibold text-gray-600">20 câu</div>
                </div>
                <div className="rounded-xl border-2 border-[#0a1330] bg-white p-2.5 sm:p-3 text-center text-[#0a1330] shadow-[0_3px_0_#0a1330]">
                  <div className="text-[10px] font-bold uppercase text-gray-500">Khoa học</div>
                  <div className="mt-0.5 text-sm sm:text-lg font-black text-[#1d4ed8]">60 phút</div>
                  <div className="text-[10px] font-semibold text-gray-600">40 câu</div>
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] sm:text-xs font-bold text-white/95">
                <span className="inline-flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#fbbf24]" /> KaTeX LaTeX sắc nét
                </span>
                <span className="inline-flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#fbbf24]" /> 4 dạng câu hỏi chuẩn
                </span>
                <span className="hidden sm:inline-flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#fbbf24]" /> Máy tính &amp; nháp tích hợp
                </span>
              </div>
            </div>
          </div>

          {/* Slide 3: Bảng xếp hạng & 6 Cấp bậc XP */}
          <div
            className={`absolute inset-0 transition-opacity duration-700 ${
              active === 2 ? 'opacity-100 z-10' : 'opacity-0 pointer-events-none'
            }`}
          >
            <div className="aeck-grid-navy flex h-full flex-col justify-between p-4 sm:p-6 text-white">
              <div className="flex items-center justify-between">
                <span className="rounded-full bg-white px-2.5 py-0.5 text-[10px] sm:text-xs font-black uppercase text-[#0a1330]">
                  Gamification &amp; Xếp hạng
                </span>
                <Trophy className="w-5 h-5 text-[#fbbf24]" />
              </div>
              <div className="space-y-2 my-auto">
                <h3 className="m-0 text-lg sm:text-2xl font-black leading-tight">
                  Leo rank <span className="text-[#fbbf24]">6 cấp bậc</span> &amp; đua top XP
                </h3>
                <p className="m-0 text-xs sm:text-sm text-white/80 max-w-md">
                  Mỗi bài thi hoàn thành cộng XP theo điểm số và tốc độ. Mở khóa danh hiệu từ
                  Khởi điểm đến Huyền thoại Parabol.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={onOpenLeaderboard}
                  className="inline-flex items-center gap-1.5 rounded-full border-2 border-[#0a1330] bg-[#fbbf24] px-3.5 py-1.5 text-xs font-black text-[#0a1330] hover:bg-white transition-colors cursor-pointer"
                >
                  <Trophy className="w-3.5 h-3.5" /> Bảng xếp hạng
                </button>
                <button
                  type="button"
                  onClick={onOpenRanks}
                  className="inline-flex items-center gap-1.5 rounded-full border border-white/40 bg-white/10 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-white/20 transition-colors cursor-pointer"
                >
                  <Award className="w-3.5 h-3.5" /> Lộ trình XP
                </button>
              </div>
            </div>
          </div>

          {/* Slide 4: Truy nã câu khó & Tra ID 6 số */}
          <div
            className={`absolute inset-0 transition-opacity duration-700 ${
              active === 3 ? 'opacity-100 z-10' : 'opacity-0 pointer-events-none'
            }`}
          >
            <div className="aeck-grid-gold flex h-full flex-col justify-between p-4 sm:p-6 text-[#0a1330]">
              <div className="flex items-center justify-between">
                <span className="rounded-full border-2 border-[#0a1330] bg-white px-2.5 py-0.5 text-[10px] sm:text-xs font-black uppercase text-[#cd1627]">
                  Hệ sinh thái ôn luyện
                </span>
                <Flame className="w-5 h-5 text-[#cd1627]" />
              </div>
              <div className="space-y-2 my-auto">
                <h3 className="m-0 text-lg sm:text-2xl font-black leading-tight">
                  Truy nã câu khó · Tra ID 6 số · Sổ tay lỗi sai
                </h3>
                <p className="m-0 text-xs sm:text-sm font-medium text-[#0a1330]/80 max-w-md">
                  Tra nhanh từng câu hỏi bằng mã ID 6 chữ số duy nhất, gom câu sai vào sổ tay và
                  thử sức với các câu hỏi tỉ lệ đúng thấp nhất.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={onOpenBounty}
                  className="inline-flex items-center gap-1.5 rounded-full border-2 border-[#0a1330] bg-[#cd1627] px-3.5 py-1.5 text-xs font-bold text-white hover:bg-[#a8111f] transition-colors cursor-pointer"
                >
                  <Flame className="w-3.5 h-3.5" /> Truy nã câu khó
                </button>
                <button
                  type="button"
                  onClick={onOpenIdLookup}
                  className="inline-flex items-center gap-1.5 rounded-full border-2 border-[#0a1330] bg-white px-3.5 py-1.5 text-xs font-bold text-[#0a1330] hover:bg-gray-50 transition-colors cursor-pointer"
                >
                  <Search className="w-3.5 h-3.5 text-[#cd1627]" /> Tra ID câu hỏi
                </button>
              </div>
            </div>
          </div>

          <span className="lp-sheen" aria-hidden="true" />
        </div>
      </div>

      {/* Dot indicators */}
      <div className="mt-2.5 flex justify-center">
        {Array.from({ length: SLIDE_COUNT }).map((_, idx) => (
          <button
            key={idx}
            type="button"
            aria-label={`Slide ${idx + 1}`}
            onClick={() => setActive(idx)}
            className="group flex h-6 min-w-[24px] cursor-pointer items-center justify-center border-0 bg-transparent p-0 outline-none"
          >
            <span
              className={`block h-1.5 rounded-full transition-all duration-300 group-focus-visible:ring-2 group-focus-visible:ring-[#cd1627]/40 group-focus-visible:ring-offset-2 ${
                active === idx
                  ? 'w-6 bg-[#cd1627]'
                  : 'w-1.5 bg-gray-300 group-hover:bg-gray-400'
              }`}
            />
          </button>
        ))}
      </div>
    </div>
  );
}
