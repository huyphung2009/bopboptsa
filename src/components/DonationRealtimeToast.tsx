import { X } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { subscribeDonations, type DonationRecord } from '../lib/supportService';

interface DonationRealtimeToastProps {
  /** Compact ultra-light corner mode during active timed/anti-cheat exams */
  compact?: boolean;
}

export const DonationRealtimeToast: React.FC<DonationRealtimeToastProps> = ({
  compact = false,
}) => {
  const [activeDonation, setActiveDonation] = useState<DonationRecord | null>(null);

  useEffect(() => {
    let hideTimer: number | undefined;
    const unsubscribe = subscribeDonations((donation) => {
      setActiveDonation(donation);
      if (hideTimer) window.clearTimeout(hideTimer);
      hideTimer = window.setTimeout(() => {
        setActiveDonation((prev) => (prev?.id === donation.id ? null : prev));
      }, 7000);
    });

    return () => {
      if (hideTimer) window.clearTimeout(hideTimer);
      unsubscribe();
    };
  }, []);

  if (!activeDonation) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className={`fixed bottom-4 left-4 z-[70] rounded-2xl border border-[#dc263e]/25 bg-white/95 dark:bg-[#1b0d13]/95 backdrop-blur-md shadow-[0_18px_45px_-16px_rgba(38,17,24,0.38)] transition-all ${
        compact ? 'max-w-[260px] px-3 py-2 text-[11px]' : 'max-w-sm px-4 py-3 text-xs'
      }`}
    >
      <div className="flex items-start justify-between gap-2.5">
        <div className="min-w-0">
          <div className="font-bold text-crimson dark:text-[#fbbac3] leading-snug">
            ✨ Cảm ơn {activeDonation.sender_name || 'Một sĩ tử Parabol'} vừa tiếp sức cho Parabol!
          </div>
          {!compact && activeDonation.message && (
            <p className="mt-1 text-[#5e4249] dark:text-[#ebc9cf] line-clamp-2 leading-relaxed">
              &quot;{activeDonation.message}&quot;
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={() => setActiveDonation(null)}
          className="grid h-6 w-6 place-items-center rounded-full text-[#876870] hover:text-crimson hover:bg-[#ffeff1] shrink-0 cursor-pointer"
          aria-label="Đóng thông báo"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
};
