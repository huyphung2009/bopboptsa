import { Check, Coffee, Copy, HeartHandshake, Maximize2, Sparkles, X, ZoomIn } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import {
  fetchRecentDonations,
  MSB_SUPPORT_ACCOUNT,
  MSB_SUPPORT_BANK,
  MSB_SUPPORT_OWNER,
  subscribeDonations,
  type DonationRecord,
} from '../lib/supportService';

interface SupportModalProps {
  isOpen: boolean;
  studentName?: string;
  onClose: () => void;
}

const SUPPORT_PRESETS = [
  {
    id: 'milk-tea',
    emoji: '🧋',
    label: 'Trà sữa tiếp sức làm đề TSA/HSA/V-ACT',
    amountHint: 'Tùy tâm',
    note: 'Donate Parabol i3',
  },
  {
    id: 'server',
    emoji: '⚡',
    label: 'Góp chút năng lượng duy trì server',
    amountHint: 'Tùy tâm',
    note: 'PARABOL Duy tri server',
  },
  {
    id: 'thanks',
    emoji: '🌸',
    label: 'Cảm ơn bộ đề & tính năng hay',
    amountHint: 'Tùy tâm',
    note: 'PARABOL Cam on bo de hay',
  },
];

function buildMsbVietQrUrl(addInfo: string): string {
  const info = encodeURIComponent(addInfo.trim() || 'Donate Parabol i3');
  const owner = encodeURIComponent(MSB_SUPPORT_OWNER);
  return `https://img.vietqr.io/image/MSB-${MSB_SUPPORT_ACCOUNT}-compact2.png?accountName=${owner}&addInfo=${info}`;
}

export const SupportModal: React.FC<SupportModalProps> = ({
  isOpen,
  studentName,
  onClose,
}) => {
  const [selectedPreset, setSelectedPreset] = useState(SUPPORT_PRESETS[0].id);
  const [transferNote, setTransferNote] = useState('Donate Parabol i3');
  const [qrZoomed, setQrZoomed] = useState(false);
  const [useStaticMsbImage, setUseStaticMsbImage] = useState(true);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [recentMessages, setRecentMessages] = useState<DonationRecord[]>([]);

  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    fetchRecentDonations(8).then((rows) => {
      if (!cancelled) setRecentMessages(rows);
    });
    const unsubscribe = subscribeDonations((newDonation) => {
      setRecentMessages((prev) => [newDonation, ...prev].slice(0, 8));
    });
    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const qrSrc = useStaticMsbImage
    ? '/support-qr-msb.jpg'
    : buildMsbVietQrUrl(transferNote);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => {
      setToastMsg((prev) => (prev === msg ? null : prev));
    }, 2400);
  };

  const handleCopy = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      showToast(`✓ Đã sao chép ${label}`);
    } catch {
      showToast('Không thể tự động sao chép, vui lòng copy thủ công');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#261118]/45 backdrop-blur-sm p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
    >
      <div className="relative w-full max-w-2xl rounded-[26px] border border-[var(--line)] bg-white/95 dark:bg-[#1b0d13]/95 shadow-[0_32px_90px_-28px_rgba(38,17,24,0.45)] overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-[var(--line)] bg-gradient-to-r from-[#fff5f7] via-[#fff8f9] to-[#ffeff3] dark:from-[#241219] dark:to-[#1b0d13]">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#ffeff1] border border-[#dc263e]/20 flex items-center justify-center text-lg">
              🧋
            </div>
            <div>
              <h3 className="text-base font-semibold text-[#2a161b] dark:text-[#fff2f4]">
                Nuôi Parabol qua mùa thi
              </h3>
              <p className="text-xs text-[#876870] dark:text-[#c49ba3]">
                Gửi một ly trà sữa tiếp sức server &amp; cập nhật bộ đề TSA / HSA / V-ACT
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="grid h-8 w-8 place-items-center rounded-full text-[#876870] hover:text-crimson hover:bg-[#ffeff1] transition-colors cursor-pointer"
            aria-label="Đóng"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Toast Notification */}
        {toastMsg && (
          <div className="mx-6 mt-4 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-800 flex items-center gap-2">
            <Check className="w-4 h-4 text-emerald-600 shrink-0" />
            {toastMsg}
          </div>
        )}

        {/* Body */}
        <div className="p-5 sm:p-6 overflow-y-auto custom-scrollbar grid grid-cols-1 md:grid-cols-12 gap-5 items-start">
          {/* Left: MSB VietQR / Napas 247 Card */}
          <div className="md:col-span-5 rounded-2xl border border-amber-200/80 bg-gradient-to-b from-[#fff7eb] via-[#ffefd6] to-[#ffe4bf] p-3 text-center space-y-2.5 shadow-xs">
            <div className="flex items-center justify-between px-1 text-[10.5px] font-bold uppercase tracking-wider text-amber-900">
              <span>MSB · VietQR</span>
              <span>Napas 247</span>
            </div>

            <div className="relative w-full rounded-2xl bg-white p-1 shadow-sm border border-amber-100">
              <button
                type="button"
                onClick={() => setQrZoomed(true)}
                className="block w-full cursor-zoom-in focus:outline-none"
                title="Bấm để phóng to mã QR"
              >
                <img
                  src={qrSrc}
                  alt={`Mã QR VietQR MSB ${MSB_SUPPORT_OWNER}`}
                  onError={() => {
                    if (useStaticMsbImage) setUseStaticMsbImage(false);
                  }}
                  className="w-full h-auto rounded-xl object-contain"
                />
              </button>
            </div>

            <div className="rounded-xl bg-white/85 border border-amber-100 px-3 py-2 space-y-1 text-xs">
              <div className="text-[11px] font-semibold text-amber-900">
                {MSB_SUPPORT_BANK}
              </div>
              <div className="font-bold text-[#2a161b] tracking-wide">
                {MSB_SUPPORT_OWNER}
              </div>
              <div className="flex items-center justify-center gap-1.5 font-mono text-amber-950 font-bold">
                <span>{MSB_SUPPORT_ACCOUNT}</span>
                <button
                  type="button"
                  onClick={() =>
                    void handleCopy(
                      MSB_SUPPORT_ACCOUNT,
                      `số tài khoản MSB ${MSB_SUPPORT_ACCOUNT}`
                    )
                  }
                  className="inline-flex items-center gap-1 rounded-full bg-white hover:bg-amber-50 border border-amber-200 px-2 py-0.5 text-[10px] font-sans font-semibold text-amber-900 cursor-pointer"
                  title="Sao chép số tài khoản MSB"
                >
                  <Copy className="w-3 h-3" />
                  Copy
                </button>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setQrZoomed(true)}
              className="w-full inline-flex items-center justify-center gap-1 rounded-full bg-white/90 hover:bg-white border border-amber-200 px-3 py-1.5 text-[11px] font-semibold text-amber-900 transition-colors cursor-pointer"
            >
              <ZoomIn className="w-3.5 h-3.5" />
              Phóng to mã QR
            </button>
          </div>

          {/* Right: Preset Messages + Copy Note + Live Feed */}
          <div className="md:col-span-7 space-y-4">
            <div className="space-y-2">
              <div className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#876870] flex items-center gap-1.5">
                <Coffee className="w-3.5 h-3.5 text-crimson" />
                Chọn nhanh lời nhắn tiếp sức
              </div>
              <div className="space-y-2">
                {SUPPORT_PRESETS.map((preset) => {
                  const active = selectedPreset === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => {
                        setSelectedPreset(preset.id);
                        const suffix =
                          preset.id === 'milk-tea' || !studentName?.trim()
                            ? ''
                            : ` - ${studentName.trim()}`;
                        setTransferNote(`${preset.note}${suffix}`);
                      }}
                      className={`w-full text-left rounded-2xl border px-3.5 py-2.5 transition-all flex items-center justify-between gap-2 cursor-pointer ${
                        active
                          ? 'border-crimson bg-[#ffeff1]/85 shadow-2xs'
                          : 'border-[var(--line)] bg-white hover:border-crimson/40'
                      }`}
                    >
                      <span className="text-xs font-semibold text-[#2a161b]">
                        <span className="mr-1.5">{preset.emoji}</span>
                        {preset.label}
                      </span>
                      <span className="text-[11px] font-mono text-[#876870] shrink-0">
                        {preset.amountHint}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="block text-[11px] font-semibold uppercase tracking-[0.14em] text-[#876870]">
                Nội dung chuyển khoản gợi ý
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={transferNote}
                  onChange={(e) => setTransferNote(e.target.value)}
                  className="flex-1 rounded-full border border-[var(--line)] bg-white px-4 py-2 text-xs font-mono text-[#2a161b] focus:border-crimson focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() =>
                    void handleCopy(transferNote.trim(), 'nội dung chuyển khoản')
                  }
                  className="btn btn-crimson btn-sm shrink-0"
                >
                  <Copy className="w-3.5 h-3.5" />
                  Copy lời nhắn
                </button>
              </div>
            </div>

            {recentMessages.length > 0 && (
              <div className="rounded-2xl border border-[var(--line)] bg-white p-3.5 space-y-2">
                <div className="text-[11px] font-bold uppercase tracking-wider text-crimson flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5" />
                  Lời nhắn tiếp sức mới nhất (MSB)
                </div>
                <div className="space-y-1.5 max-h-28 overflow-y-auto custom-scrollbar">
                  {recentMessages.map((msg) => (
                    <div
                      key={msg.id}
                      className="flex items-center justify-between gap-2 text-[11px] rounded-xl bg-[#fff9fa] px-2.5 py-1.5 border border-[var(--line)]"
                    >
                      <span className="truncate text-[#2a161b]">
                        <strong>{msg.sender_name}</strong>: {msg.message}
                      </span>
                      {msg.created_at && (
                        <span className="font-mono text-[10px] text-[#876870] shrink-0">
                          {new Date(msg.created_at).toLocaleDateString('vi-VN')}
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="rounded-2xl border border-[var(--line)] bg-[#fff9fa] p-3.5 text-[11.5px] text-[#5e4249] leading-relaxed flex items-start gap-2.5">
              <HeartHandshake className="w-4 h-4 text-crimson shrink-0 mt-0.5" />
              <p>
                Tùy hỉ bao nhiêu cũng quý — mọi sự ủng hộ đều hoàn toàn <strong>tự nguyện</strong>, không ràng buộc mức tiền, và được dùng để duy trì hạ tầng server, cập nhật kho đề thi <strong>TSA, HSA, V-ACT</strong> cùng các tính năng ôn luyện miễn phí cho cộng đồng.
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Lightbox Zoom QR */}
      {qrZoomed && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/75 p-4"
          onClick={() => setQrZoomed(false)}
        >
          <div className="relative max-w-sm w-full rounded-3xl bg-white p-4 text-center space-y-2 shadow-2xl">
            <img
              src={qrSrc}
              alt="QR VietQR MSB phóng to"
              className="w-full h-auto rounded-2xl"
            />
            <div className="text-xs font-bold text-[#2a161b]">
              MSB · {MSB_SUPPORT_OWNER} · {MSB_SUPPORT_ACCOUNT}
            </div>
            <button
              type="button"
              onClick={() => setQrZoomed(false)}
              className="btn btn-pill btn-sm"
            >
              <Maximize2 className="w-3.5 h-3.5" />
              Thu nhỏ
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
