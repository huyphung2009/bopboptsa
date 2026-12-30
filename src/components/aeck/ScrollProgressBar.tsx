import { useEffect, useRef } from 'react';

/**
 * Cherry-picked from AECK's TopNav reading progress bar.
 * Updates transform scaleX directly on the DOM node for smooth 60fps scrolling.
 */
export function ScrollProgressBar() {
  const barRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const update = () => {
      const doc = document.documentElement;
      const scrollable = doc.scrollHeight - doc.clientHeight;
      const progress = scrollable > 0 ? Math.min(1, Math.max(0, doc.scrollTop / scrollable)) : 0;
      if (barRef.current) {
        barRef.current.style.transform = `scaleX(${progress})`;
        barRef.current.style.opacity = progress > 0.002 ? '1' : '0';
      }
    };

    update();
    window.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update, { passive: true });
    return () => {
      window.removeEventListener('scroll', update);
      window.removeEventListener('resize', update);
    };
  }, []);

  return (
    <div
      className="pointer-events-none absolute inset-x-0 -bottom-px z-10 h-[3px] overflow-hidden"
      aria-hidden="true"
    >
      <div
        ref={barRef}
        className="h-full w-full origin-left"
        style={{
          transform: 'scaleX(0)',
          opacity: 0,
          background: 'linear-gradient(90deg, #a8111f 0%, #cd1627 55%, #f43f5e 100%)',
          boxShadow: '0 0 10px rgba(205, 22, 39, 0.5)',
          transition: 'transform 0.16s ease-out, opacity 0.25s ease',
          willChange: 'transform',
        }}
      />
    </div>
  );
}
