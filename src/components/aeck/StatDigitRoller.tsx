import { useEffect, useRef, useState } from 'react';

interface StatDigitRollerProps {
  value: string;
}

const DIGIT_STRIP = Array.from({ length: 30 }, (_, i) => i % 10);
const LOOPS = 2;

/**
 * Cherry-picked from AECK's LandingPage odometer stat digit roller.
 * Triggers once when scrolled into view via IntersectionObserver.
 */
export function StatDigitRoller({ value }: StatDigitRollerProps) {
  const containerRef = useRef<HTMLSpanElement | null>(null);
  const [visible, setVisible] = useState(() => typeof IntersectionObserver === 'undefined');

  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { threshold: 0.25 }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const chars = value.split('');

  return (
    <span ref={containerRef}>
      <span className="inline-flex items-end leading-[1.1]" aria-hidden="true">
        {chars.map((char, idx) => {
          if (char < '0' || char > '9') {
            return <span key={`sep-${idx}`}>{char}</span>;
          }
          const digitOrder = chars
            .slice(0, idx + 1)
            .filter((c) => c >= '0' && c <= '9').length;
          const stop = LOOPS * 10 + Number(char);
          const duration = 900 + digitOrder * 130;
          return (
            <span key={`digit-${idx}-${value}`} className="stat-digit">
              <span
                className={visible ? 'stat-digit__col' : 'block'}
                style={
                  visible
                    ? ({
                        '--stop': stop,
                        '--dur': `${duration}ms`,
                      } as React.CSSProperties)
                    : { transform: `translateY(${Number(char) * -1.1}em)` }
                }
              >
                {DIGIT_STRIP.map((d, sIdx) => (
                  <span key={sIdx}>{d}</span>
                ))}
              </span>
            </span>
          );
        })}
      </span>
      <span className="sr-only">{value}</span>
    </span>
  );
}
