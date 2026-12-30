import type { ReactNode } from 'react';

const WAVE_PATTERN_SVG = `url("data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20width%3D%2280%22%20height%3D%2240%22%3E%3Cpath%20d%3D%22M-10%2030%20C10%2030%2010%2010%2030%2010%20S50%2030%2070%2030%20S90%2010%20110%2010%22%20fill%3D%22none%22%20stroke%3D%22%23fff%22%20stroke-width%3D%225%22%20stroke-linecap%3D%22round%22%2F%3E%3C%2Fsvg%3E")`;

interface WaveBannerProps {
  over?: string;
  title: string;
  subtitle?: ReactNode;
  lead?: ReactNode;
  side?: ReactNode;
  actions?: ReactNode;
  compact?: boolean;
  className?: string;
}

/**
 * Cherry-picked from AECK dashboard's WaveBanner & PageBanner.
 * Uses the diagonal wavy SVG pattern and local /mascot.png asset.
 */
export function WaveBanner({
  over,
  title,
  subtitle,
  lead,
  side,
  actions,
  compact = false,
  className = '',
}: WaveBannerProps) {
  return (
    <section
      className={`wave-banner relative overflow-hidden rounded-2xl text-left text-white shadow-sm ${className}`}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 overflow-hidden rounded-2xl"
      >
        <div
          className="wave-banner-wave absolute -inset-1/2 rotate-[-18deg]"
          style={{
            backgroundImage: WAVE_PATTERN_SVG,
            backgroundSize: '80px 40px',
          }}
        />
        <div
          className={`hidden sm:flex items-center justify-center rounded-2xl bg-white p-1 shadow-lg ring-2 ring-white/40 absolute right-4 md:right-6 top-1/2 -translate-y-1/2 ${
            compact ? 'h-[76px] w-[76px] md:h-[88px] md:w-[88px]' : 'h-[86px] w-[86px] md:h-[104px] md:w-[104px]'
          }`}
        >
          <img
            src="/mascot.png"
            alt=""
            draggable={false}
            className="h-full w-full rounded-xl object-contain select-none"
          />
        </div>
      </div>

      <div
        className={`relative grid items-center gap-4 px-5 sm:pr-28 md:px-7 md:pr-36 lg:gap-6 ${
          compact ? 'py-4 md:min-h-[116px]' : 'py-5 md:min-h-[136px]'
        } ${side ? 'lg:grid-cols-[minmax(0,1fr)_260px]' : ''}`}
      >
        <div className="flex min-w-0 items-center gap-4">
          {lead}
          <div className="min-w-0 flex-1">
            {over && <div className="mb-0.5 text-[13px] font-medium text-white/80">{over}</div>}
            <h1
              className={`m-0 line-clamp-2 font-black leading-snug text-white ${
                compact ? 'text-xl md:text-2xl' : 'text-xl md:text-[26px]'
              }`}
            >
              {title}
            </h1>
            {subtitle && (
              <div className="mt-1 text-[13px] leading-snug text-white/85 md:text-sm">
                {subtitle}
              </div>
            )}
            {actions && <div className="mt-3.5 flex flex-wrap items-center gap-2">{actions}</div>}
          </div>
        </div>

        {side && (
          <div className="rounded-xl border border-[var(--wb-line)] bg-[var(--wb-glass)] px-4 py-3 text-sm tabular-nums backdrop-blur-xs">
            {side}
          </div>
        )}
      </div>
    </section>
  );
}
