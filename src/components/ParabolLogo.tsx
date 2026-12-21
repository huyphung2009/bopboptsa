import React from 'react';

interface ParabolLogoProps {
  size?: number;
  showText?: boolean;
  className?: string;
}

export const ParabolLogo: React.FC<ParabolLogoProps> = ({
  size = 26,
  showText = true,
  className = '',
}) => {
  return (
    <span
      className={`inline-flex items-center gap-2 transition-transform duration-200 hover:scale-105 ${className}`}
    >
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 64 64"
        fill="none"
        width={size}
        height={size}
        className="shrink-0"
        aria-hidden="true"
      >
        <path
          d="M12 54C14.5 32 23 14.5 32 10C41 14.5 49.5 32 52 54"
          stroke="#cd1627"
          strokeWidth="6.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      {showText && (
        <span className="font-sans text-[16px] font-bold tracking-tight text-[#E11D48]">
          ParabolVN
        </span>
      )}
    </span>
  );
};
