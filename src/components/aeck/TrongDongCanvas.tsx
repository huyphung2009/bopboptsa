import { useEffect, useRef } from 'react';

const TRONG_DONG_SRC = '/aeck/trongdong.svg';

/**
 * Cherry-picked from AECK's RouterWrapper (TrongDongCanvas).
 * Defers drawing the decorative Trống Đồng SVG onto a HiDPI canvas
 * until after page load / idle so it never blocks initial paint.
 */
export function TrongDongCanvas() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawnSizeRef = useRef(0);

  useEffect(() => {
    let cancelled = false;
    let image: HTMLImageElement | null = null;
    let resizeTimer: number | undefined;

    const draw = () => {
      const canvas = canvasRef.current;
      if (!canvas || !image) return;
      const rectWidth = canvas.getBoundingClientRect().width;
      if (!rectWidth) return;

      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      const size = Math.round(rectWidth * dpr);
      if (Math.abs(drawnSizeRef.current - size) < 8) return;

      drawnSizeRef.current = size;
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.clearRect(0, 0, size, size);
      ctx.drawImage(image, 0, 0, size, size);
      canvas.style.opacity = '1';
    };

    const loadImage = () => {
      if (cancelled) return;
      image = new Image();
      image.decoding = 'async';
      image.onload = () => {
        if (!cancelled) draw();
      };
      image.src = TRONG_DONG_SRC;
    };

    const scheduleLoad = () => {
      const win = window as Window & {
        requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      };
      if (typeof win.requestIdleCallback === 'function') {
        win.requestIdleCallback(loadImage, { timeout: 2000 });
      } else {
        window.setTimeout(loadImage, 200);
      }
    };

    if (document.readyState === 'complete') {
      scheduleLoad();
    } else {
      window.addEventListener('load', scheduleLoad, { once: true });
    }

    const onResize = () => {
      window.clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(draw, 250);
    };

    window.addEventListener('resize', onResize, { passive: true });
    return () => {
      cancelled = true;
      window.clearTimeout(resizeTimer);
      window.removeEventListener('load', scheduleLoad);
      window.removeEventListener('resize', onResize);
    };
  }, []);

  return (
    <div className="global-bg-trongdong nen-canvas" aria-hidden="true">
      <canvas ref={canvasRef} className="nen-trong-dong-ve" aria-hidden="true" />
    </div>
  );
}
