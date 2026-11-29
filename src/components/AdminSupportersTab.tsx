import { Edit3, Pin, Plus, RefreshCw, Save, Trash2, X } from 'lucide-react';
import React, { useCallback, useEffect, useState } from 'react';
import {
  deleteSupporter,
  fetchSupporters,
  upsertSupporter,
  type SupporterRecord,
} from '../lib/supportService';

const BADGE_PRESETS = [
  'Tiếp sức mùa thi',
  'Mời dev trà sữa',
  'Góp sức server',
  'Sĩ tử 2k8',
];

export const AdminSupportersTab: React.FC = () => {
  const [supporters, setSupporters] = useState<SupporterRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [editingId, setEditingId] = useState<string | undefined>(undefined);
  const [displayName, setDisplayName] = useState('');
  const [message, setMessage] = useState('');
  const [badge, setBadge] = useState('Tiếp sức mùa thi');
  const [isPinned, setIsPinned] = useState(false);

  const loadSupporters = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    const res = await fetchSupporters(100);
    setSupporters(res.supporters);
    if (res.errorMessage) setErrorMsg(res.errorMessage);
    setLoading(false);
  }, []);

  useEffect(() => {
    void loadSupporters();
  }, [loadSupporters]);

  const resetForm = () => {
    setEditingId(undefined);
    setDisplayName('');
    setMessage('');
    setBadge('Tiếp sức mùa thi');
    setIsPinned(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    if (!displayName.trim()) {
      setErrorMsg('Vui lòng nhập tên hiển thị người ủng hộ.');
      return;
    }

    setSaving(true);
    try {
      const res = await upsertSupporter({
        id: editingId,
        display_name: displayName,
        message,
        badge,
        is_pinned: isPinned,
      });
      if (!res.ok) {
        setErrorMsg(res.errorMessage || 'Không thể lưu vào bảng supporters.');
        return;
      }
      setSuccessMsg(
        editingId
          ? `Đã cập nhật vinh danh "${displayName.trim()}".`
          : `Đã thêm "${displayName.trim()}" vào Bảng Vàng Tiếp Sức!`
      );
      resetForm();
      await loadSupporters();
    } finally {
      setSaving(false);
    }
  };

  const handleTogglePin = async (item: SupporterRecord) => {
    const res = await upsertSupporter({
      id: item.id,
      display_name: item.display_name,
      message: item.message,
      badge: item.badge,
      is_pinned: !item.is_pinned,
    });
    if (res.ok) await loadSupporters();
  };

  const handleDelete = async (item: SupporterRecord) => {
    if (!window.confirm(`Xóa "${item.display_name}" khỏi Bảng Vàng Tiếp Sức?`)) {
      return;
    }
    const res = await deleteSupporter(item.id);
    if (res.ok) {
      if (editingId === item.id) resetForm();
      await loadSupporters();
    } else if (res.errorMessage) {
      setErrorMsg(res.errorMessage);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg sm:text-xl font-medium text-[#2a161b] dark:text-white">
            Quản lý Vinh danh (Tiếp sức)
          </h2>
          <p className="text-xs text-[#876870] dark:text-[#c49ba3] mt-0.5">
            Thêm, ghim hoặc chỉnh sửa danh sách Bảng Vàng Tiếp Sức trên bảng{' '}
            <code className="font-mono">public.supporters</code> (không hiển thị số tiền).
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadSupporters()}
          className="btn btn-pill btn-sm"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Làm mới
        </button>
      </div>

      {errorMsg && (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-700">
          {errorMsg}
        </div>
      )}
      {successMsg && (
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-700">
          {successMsg}
        </div>
      )}

      {/* Quick Add / Edit Form */}
      <form
        onSubmit={handleSubmit}
        className="glass-card rounded-[24px] p-5 sm:p-6 space-y-4"
      >
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-xs font-bold uppercase tracking-[0.14em] text-crimson flex items-center gap-1.5">
            {editingId ? <Edit3 className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
            {editingId ? 'Chỉnh sửa lời vinh danh' : 'Thêm người tiếp sức mới'}
          </h3>
          {editingId && (
            <button
              type="button"
              onClick={resetForm}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#876870] hover:text-crimson cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
              Hủy sửa
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-[#5e4249] mb-1">
              Tên hiển thị (`display_name`) *
            </label>
            <input
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="VD: Minh Anh 2k8, Bạn ẩn danh..."
              className="w-full rounded-2xl border border-[var(--line)] bg-white px-3.5 py-2 text-sm text-[#2a161b] focus:border-crimson focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#5e4249] mb-1">
              Nhãn / Danh hiệu tùy chọn (`badge`)
            </label>
            <input
              type="text"
              value={badge}
              onChange={(e) => setBadge(e.target.value)}
              placeholder="VD: Tiếp sức mùa thi"
              className="w-full rounded-2xl border border-[var(--line)] bg-white px-3.5 py-2 text-sm text-[#2a161b] focus:border-crimson focus:outline-none"
            />
            <div className="flex flex-wrap gap-1.5 mt-1.5">
              {BADGE_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setBadge(preset)}
                  className={`rounded-full px-2.5 py-0.5 text-[10.5px] font-semibold border cursor-pointer transition-colors ${
                    badge === preset
                      ? 'bg-crimson text-white border-crimson'
                      : 'bg-[#fff9fa] text-[#5e4249] border-[var(--line)] hover:border-crimson/40'
                  }`}
                >
                  {preset}
                </button>
              ))}
            </div>
          </div>

          <div className="md:col-span-2">
            <label className="block text-xs font-semibold text-[#5e4249] mb-1">
              Lời nhắn (`message`)
            </label>
            <input
              type="text"
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="VD: Cảm ơn ad đã làm kho đề TSA xịn quá!"
              className="w-full rounded-2xl border border-[var(--line)] bg-white px-3.5 py-2 text-sm text-[#2a161b] focus:border-crimson focus:outline-none"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#2a161b] cursor-pointer select-none">
            <input
              type="checkbox"
              checked={isPinned}
              onChange={(e) => setIsPinned(e.target.checked)}
              className="h-4 w-4 accent-crimson cursor-pointer"
            />
            <Pin className="w-3.5 h-3.5 text-amber-600" />
            Ghim lên đầu (`is_pinned`)
          </label>

          <button
            type="submit"
            disabled={saving}
            className="btn btn-crimson btn-sm disabled:opacity-60"
          >
            <Save className="w-3.5 h-3.5" />
            {saving
              ? 'Đang lưu...'
              : editingId
                ? 'Lưu thay đổi'
                : 'Thêm vào Bảng Vàng'}
          </button>
        </div>
      </form>

      {/* Supporters List */}
      <div className="glass-card rounded-[24px] p-5 sm:p-6 space-y-3">
        <h3 className="text-xs font-bold uppercase tracking-[0.14em] text-[#876870]">
          Danh sách hiện tại ({supporters.length})
        </h3>

        {supporters.length === 0 ? (
          <p className="text-xs text-[#876870] py-6 text-center">
            Chưa có người tiếp sức nào trong bảng `supporters`.
          </p>
        ) : (
          <div className="space-y-2.5">
            {supporters.map((item) => (
              <div
                key={item.id}
                className={`rounded-2xl border p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                  item.is_pinned
                    ? 'border-amber-300 bg-amber-50/60'
                    : 'border-[var(--line)] bg-white'
                }`}
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    {item.is_pinned && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 border border-amber-300 px-2 py-0.5 text-[10px] font-bold text-amber-900">
                        📌 Đã ghim
                      </span>
                    )}
                    <span className="text-sm font-bold text-[#2a161b]">
                      {item.display_name}
                    </span>
                    {item.badge && (
                      <span className="rounded-full bg-[#ffeff1] border border-[#dc263e]/20 px-2.5 py-0.5 text-[10.5px] font-semibold text-crimson">
                        {item.badge}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-[#5e4249]">{item.message}</p>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => void handleTogglePin(item)}
                    className={`btn btn-pill btn-sm ${
                      item.is_pinned ? 'border-amber-300 bg-amber-50 text-amber-900' : ''
                    }`}
                    title={item.is_pinned ? 'Bỏ ghim' : 'Ghim lên đầu'}
                  >
                    <Pin className="w-3.5 h-3.5" />
                    {item.is_pinned ? 'Bỏ ghim' : 'Ghim'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingId(item.id);
                      setDisplayName(item.display_name);
                      setMessage(item.message);
                      setBadge(item.badge || '');
                      setIsPinned(Boolean(item.is_pinned));
                    }}
                    className="btn btn-pill btn-sm"
                  >
                    <Edit3 className="w-3.5 h-3.5 text-crimson" />
                    Sửa
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDelete(item)}
                    className="inline-flex items-center gap-1 rounded-full border border-rose-200 bg-rose-50 hover:bg-rose-100 px-3 py-1.5 text-xs font-semibold text-rose-700 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Xóa
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
