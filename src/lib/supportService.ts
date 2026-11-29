import { supabase } from './supabase';

export const MSB_SUPPORT_ACCOUNT = '80002888864';
export const MSB_SUPPORT_BANK = 'MSB (Ngân hàng TMCP Hàng Hải Việt Nam)';
export const MSB_SUPPORT_OWNER = 'PHUNG TAT GIA HUY';

export interface SupporterRecord {
  id: string;
  display_name: string;
  message: string;
  badge?: string | null;
  is_pinned: boolean;
  created_at?: string;
}

export async function fetchSupporters(limit = 50): Promise<{
  supporters: SupporterRecord[];
  errorMessage?: string;
}> {
  try {
    const { data, error } = await supabase
      .from('supporters')
      .select('id, display_name, message, badge, is_pinned, created_at')
      .order('is_pinned', { ascending: false })
      .order('created_at', { ascending: false })
      .limit(limit);

    if (error) {
      return { supporters: [], errorMessage: error.message };
    }
    return { supporters: (data ?? []) as SupporterRecord[] };
  } catch (err) {
    return {
      supporters: [],
      errorMessage: err instanceof Error ? err.message : 'Không thể tải danh sách vinh danh',
    };
  }
}

export async function upsertSupporter(input: {
  id?: string;
  display_name: string;
  message: string;
  badge?: string | null;
  is_pinned: boolean;
}): Promise<{ ok: boolean; errorMessage?: string }> {
  try {
    const payload = {
      display_name: input.display_name.trim(),
      message: input.message.trim() || 'Tiếp sức mùa thi cùng Parabol',
      badge: input.badge?.trim() ? input.badge.trim() : null,
      is_pinned: Boolean(input.is_pinned),
    };

    const { error } = input.id
      ? await supabase.from('supporters').update(payload).eq('id', input.id)
      : await supabase.from('supporters').insert([payload]);

    if (error) {
      return { ok: false, errorMessage: error.message };
    }
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      errorMessage: err instanceof Error ? err.message : 'Lỗi lưu vinh danh',
    };
  }
}

export function subscribeSupporters(onChange: () => void): () => void {
  const channel = supabase
    .channel('public-supporters-changes')
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'supporters',
      },
      () => {
        onChange();
      }
    )
    .subscribe();

  return () => {
    void supabase.removeChannel(channel);
  };
}

export async function deleteSupporter(id: string): Promise<{
  ok: boolean;
  errorMessage?: string;
}> {
  try {
    const { error } = await supabase.from('supporters').delete().eq('id', id);
    if (error) {
      return { ok: false, errorMessage: error.message };
    }
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      errorMessage: err instanceof Error ? err.message : 'Lỗi xóa vinh danh',
    };
  }
}
