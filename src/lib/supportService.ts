import { supabase } from './supabase';

export const MSB_SUPPORT_ACCOUNT = '80002888864';
export const MSB_SUPPORT_BANK = 'MSB (Ngân hàng TMCP Hàng Hải Việt Nam)';
export const MSB_SUPPORT_OWNER = 'PHUNG TAT GIA HUY';

export interface DonationRecord {
  id: string;
  transaction_id?: string;
  sender_name: string;
  message: string;
  amount?: number;
  created_at?: string;
}

export async function fetchRecentDonations(
  limit = 10
): Promise<DonationRecord[]> {
  try {
    const { data, error } = await supabase
      .from('donations')
      .select('id, transaction_id, sender_name, message, amount, created_at')
      .order('created_at', { ascending: false })
      .limit(limit);

    if (error || !data) return [];
    return data as DonationRecord[];
  } catch {
    return [];
  }
}

export function subscribeDonations(
  onNewDonation: (donation: DonationRecord) => void
): () => void {
  const channel = supabase
    .channel('realtime-donations')
    .on(
      'postgres_changes',
      {
        event: 'INSERT',
        schema: 'public',
        table: 'donations',
      },
      (payload) => {
        const record = payload.new as DonationRecord | undefined;
        if (record) {
          onNewDonation(record);
        }
      }
    )
    .subscribe();

  return () => {
    void supabase.removeChannel(channel);
  };
}
