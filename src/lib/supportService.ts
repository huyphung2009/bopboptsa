import { supabase } from './supabase';

export const MSB_SUPPORT_ACCOUNT = '80002888864';
export const MSB_SUPPORT_BANK = 'MSB (Ngân hàng TMCP Hàng Hải Việt Nam)';
export const MSB_SUPPORT_OWNER = 'PHUNG TAT GIA HUY';

export interface SupportMessageRecord {
  id: string;
  bank_code: string;
  account_number: string;
  sender_name: string;
  message: string;
  amount?: number;
  created_at?: string;
}

export async function fetchRecentSupportMessages(
  limit = 10
): Promise<SupportMessageRecord[]> {
  try {
    const { data, error } = await supabase
      .from('support_messages')
      .select('id, bank_code, account_number, sender_name, message, amount, created_at')
      .eq('account_number', MSB_SUPPORT_ACCOUNT)
      .order('created_at', { ascending: false })
      .limit(limit);

    if (error || !data) return [];
    return data as SupportMessageRecord[];
  } catch {
    return [];
  }
}

export function subscribeSupportMessages(
  onNewMessage: (msg: SupportMessageRecord) => void
): () => void {
  const channel = supabase
    .channel(`support-messages-${MSB_SUPPORT_ACCOUNT}`)
    .on(
      'postgres_changes',
      {
        event: 'INSERT',
        schema: 'public',
        table: 'support_messages',
        filter: `account_number=eq.${MSB_SUPPORT_ACCOUNT}`,
      },
      (payload) => {
        const record = payload.new as SupportMessageRecord | undefined;
        if (record && record.account_number === MSB_SUPPORT_ACCOUNT) {
          onNewMessage(record);
        }
      }
    )
    .subscribe();

  return () => {
    void supabase.removeChannel(channel);
  };
}
