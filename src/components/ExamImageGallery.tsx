import { ChevronLeft, ChevronRight, X, ZoomIn } from 'lucide-react';
import React, { useEffect, useState } from 'react';

interface ExamImageGalleryProps {
  images?: string[];
  altPrefix?: string;
}

export const ExamImageGallery: React.FC<ExamImageGalleryProps> = ({
  images,
  altPrefix = 'Hình minh họa đề thi',
}) => {
  const [activeIndex, setActiveIndex] = useState<number | null>(null);

  useEffect(() => {
    if (activeIndex === null || !images || images.length === 0) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setActiveIndex(null);
      } else if (e.key === 'ArrowRight' && images.length > 1) {
        setActiveIndex((prev) => (prev === null ? 0 : (prev + 1) % images.length));
      } else if (e.key === 'ArrowLeft' && images.length > 1) {
        setActiveIndex((prev) =>
          prev === null ? 0 : (prev - 1 + images.length) % images.length
        );
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activeIndex, images]);

  if (!images || images.length === 0) return null;

  return (
    <>
      <div className="my-4 flex flex-col items-center gap-3">
        {images.map((src, idx) => (
          <button
            key={`${src}-${idx}`}
            type="button"
            onClick={() => setActiveIndex(idx)}
            className="group relative inline-flex max-w-full items-center justify-center overflow-hidden rounded-2xl border border-[var(--line)] bg-white p-2 shadow-xs transition-all hover:border-crimson/50 hover:shadow-md cursor-zoom-in"
            title="Bấm để phóng to hình ảnh"
          >
            <img
              src={src}
              alt={`${altPrefix} ${idx + 1}`}
              loading="lazy"
              className="mx-auto max-h-[420px] w-auto max-w-full rounded-xl object-contain"
            />
            <span className="pointer-events-none absolute right-3 bottom-3 inline-flex items-center gap-1 rounded-full bg-black/65 px-2.5 py-1 text-[11px] font-medium text-white opacity-0 transition-opacity group-hover:opacity-100">
              <ZoomIn className="h-3 w-3" />
              Phóng to
            </span>
          </button>
        ))}
      </div>

      {/* Fullscreen Lightbox */}
      {activeIndex !== null && images[activeIndex] && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setActiveIndex(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 backdrop-blur-xs"
        >
          <button
            type="button"
            onClick={() => setActiveIndex(null)}
            aria-label="Đóng ảnh phóng to"
            className="absolute top-4 right-4 rounded-full bg-white/15 p-2.5 text-white transition-colors hover:bg-white/25 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>

          {images.length > 1 && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setActiveIndex(
                  (activeIndex - 1 + images.length) % images.length
                );
              }}
              aria-label="Ảnh trước"
              className="absolute left-4 rounded-full bg-white/15 p-2.5 text-white transition-colors hover:bg-white/25 cursor-pointer"
            >
              <ChevronLeft className="h-6 w-6" />
            </button>
          )}

          <img
            src={images[activeIndex]}
            alt={`${altPrefix} ${activeIndex + 1}`}
            onClick={(e) => e.stopPropagation()}
            className="max-h-[90vh] max-w-[92vw] rounded-2xl bg-white object-contain p-2 shadow-2xl"
          />

          {images.length > 1 && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setActiveIndex((activeIndex + 1) % images.length);
              }}
              aria-label="Ảnh tiếp theo"
              className="absolute right-4 rounded-full bg-white/15 p-2.5 text-white transition-colors hover:bg-white/25 cursor-pointer"
            >
              <ChevronRight className="h-6 w-6" />
            </button>
          )}

          {images.length > 1 && (
            <div className="absolute bottom-4 rounded-full bg-black/60 px-3.5 py-1 text-xs font-mono text-white">
              {activeIndex + 1} / {images.length}
            </div>
          )}
        </div>
      )}
    </>
  );
};
