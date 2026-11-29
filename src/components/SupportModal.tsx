import { Check, Coffee, Copy, HeartHandshake, Maximize2, Sparkles, X, ZoomIn } from 'lucide-react';
import React, { useState } from 'react';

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
    note: 'Ung ho Parabol - Tra sua tiep suc de thi',
  },
  {
    id: 'server',
    emoji: '⚡',
    label: 'Góp chút năng lượng duy trì server',
    amountHint: 'Tùy tâm',
    note: 'Ung ho Parabol - Duy tri server',
  },
  {
    id: 'thanks',
    emoji: '🌸',
    label: 'Cảm ơn bộ đề & tính năng hay',
    amountHint: 'Tùy tâm',
    note: 'Ung ho Parabol - Cam on bo de hay',
  },
];

const QR_CANDIDATE_SRCS = ['/support-qr.png', '/support-qr.jpg', '/momo-qr.png', '/momo-qr.jpg'];

export const SupportModal: React.FC<SupportModalProps> = ({
  isOpen,
  studentName,
  onClose,
}) => {
  const defaultSuffix = studentName?.trim()
    ? ` - ${studentName.trim()}`
    : '';
  const [selectedPreset, setSelectedPreset] = useState(SUPPORT_PRESETS[0].id);
  const [transferNote, setTransferNote] = useState(
    `Ung ho Parabol${defaultSuffix}`
  );
  const [qrZoomed, setQrZoomed] = useState(false);
  const [qrSrcIndex, setQrSrcIndex] = useState(0);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const qrImageFailed = qrSrcIndex >= QR_CANDIDATE_SRCS.length;
  const activeQrSrc = QR_CANDIDATE_SRCS[qrSrcIndex] ?? '/support-qr.png';

  if (!isOpen) return null;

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
        <div className="p-6 overflow-y-auto custom-scrollbar grid grid-cols-1 md:grid-cols-12 gap-5 items-start">
          {/* Left: Pastel Pink MoMo / VietQR Card */}
          <div className="md:col-span-5 rounded-2xl border border-pink-200 bg-gradient-to-b from-[#fff0f6] via-[#ffe6f0] to-[#ffd9e8] p-4 text-center space-y-3 shadow-xs">
            <div className="flex items-center justify-between text-[10.5px] font-bold uppercase tracking-wider text-pink-800">
              <span>MoMo · VietQR</span>
              <span>Napas 247</span>
            </div>

            <div className="relative mx-auto w-full max-w-[210px] rounded-2xl bg-white p-2.5 shadow-sm border border-pink-100">
              {!qrImageFailed ? (
                <button
                  type="button"
                  onClick={() => setQrZoomed(true)}
                  className="block w-full cursor-zoom-in focus:outline-none"
                  title="Bấm để phóng to mã QR"
                >
                  <img
                    src={activeQrSrc}
                    alt="Mã QR MoMo / VietQR PHUNG TAT GIA HUY"
                    onError={() => setQrSrcIndex((i) => i + 1)}
                    className="w-full h-auto rounded-xl object-contain"
                  />
                </button>
              ) : (
                <div className="py-8 px-3 rounded-xl bg-[#fff7fa] border border-dashed border-pink-200 space-y-2">
                  <Sparkles className="w-7 h-7 text-pink-500 mx-auto" />
                  <div className="text-xs font-bold text-pink-900">
                    QR MoMo / VietQR / Napas 247
                  </div>
                  <div className="text-[11px] font-mono font-bold text-pink-700">
                    PHUNG TAT GIA HUY
                  </div>
                  <div className="text-xs font-mono font-bold text-[#2a161b]">
                    *******514
                  </div>
                </div>
              )}

              {!qrImageFailed && (
                <button
                  type="button"
                  onClick={() => setQrZoomed(true)}
                  className="mt-2 w-full inline-flex items-center justify-center gap-1 rounded-full bg-pink-50 hover:bg-pink-100 border border-pink-200 py-1 text-[11px] font-semibold text-pink-800 transition-colors cursor-pointer"
                >
                  <ZoomIn className="w-3.5 h-3.5" />
                  Phóng to mã QR
                </button>
              )}
            </div>

            <div className="space-y-1 text-xs">
              <div className="font-bold text-[#2a161b] tracking-wide">
                PHUNG TAT GIA HUY
              </div>
              <div className="flex items-center justify-center gap-1.5 font-mono text-pink-900 font-semibold">
                <span>*******514</span>
                <button
                  type="button"
                  onClick={() => void handleCopy('*******514', 'số tài khoản/SĐT đuôi 514')}
                  className="inline-flex items-center gap-1 rounded-full bg-white/90 hover:bg-white border border-pink-200 px-2 py-0.5 text-[10px] text-pink-800 cursor-pointer"
                  title="Sao chép số đuôi"
                >
                  <Copy className="w-3 h-3" />
                  Copy
                </button>
              </div>
            </div>
          </div>

          {/* Right: Preset Messages + Copy Note */}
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
                        setTransferNote(`${preset.note}${defaultSuffix}`);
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
      {qrZoomed && !qrImageFailed && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/75 p-4"
          onClick={() => setQrZoomed(false)}
        >
          <div className="relative max-w-sm w-full rounded-3xl bg-white p-4 text-center space-y-2 shadow-2xl">
            <img
              src={activeQrSrc}
              alt="QR MoMo / VietQR phóng to"
              className="w-full h-auto rounded-2xl"
            />
            <div className="text-xs font-bold text-[#2a161b]">
              PHUNG TAT GIA HUY · *******514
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
