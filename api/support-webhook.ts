// Vercel Serverless Function: Webhook receiver for MSB (80002888864) incoming transactions
// Compatible with SePay / Casso / VietQR balance-change webhooks

const MSB_TARGET_ACCOUNT = '80002888864';

interface WebhookRequest {
  method?: string;
  headers: Record<string, string | string[] | undefined>;
  body?: Record<string, unknown>;
}

interface WebhookResponse {
  status: (code: number) => { json: (data: unknown) => void };
}

export default async function handler(req: WebhookRequest, res: WebhookResponse) {
  if (req.method !== 'POST') {
    res.status(405).json({ ok: false, error: 'Method Not Allowed' });
    return;
  }

  const expectedSecret = process.env.SUPPORT_WEBHOOK_SECRET;
  if (expectedSecret) {
    const authHeader = String(req.headers['authorization'] ?? '');
    const apiKeyHeader = String(req.headers['x-api-key'] ?? '');
    if (
      authHeader !== `Bearer ${expectedSecret}` &&
      authHeader !== `Apikey ${expectedSecret}` &&
      apiKeyHeader !== expectedSecret
    ) {
      res.status(401).json({ ok: false, error: 'Unauthorized' });
      return;
    }
  }

  const body = req.body ?? {};
  const accountNumber = String(
    body.accountNumber ?? body.account_number ?? body.subAccount ?? ''
  ).trim();

  // Strictly isolate to MSB 80002888864
  if (accountNumber && accountNumber !== MSB_TARGET_ACCOUNT) {
    res.status(200).json({ ok: true, ignored: true, reason: 'Account mismatch' });
    return;
  }

  const transferType = String(body.transferType ?? 'in').toLowerCase();
  if (transferType !== 'in') {
    res.status(200).json({ ok: true, ignored: true, reason: 'Outgoing transfer ignored' });
    return;
  }

  const amount = Number(body.transferAmount ?? body.amount ?? 0);
  const content = String(
    body.content ?? body.description ?? 'Donate Parabol i3'
  ).trim();
  const senderName = String(
    body.senderName ?? body.sender_name ?? 'Bạn ẩn danh'
  ).trim();

  const supabaseUrl = process.env.VITE_SUPABASE_URL;
  const serviceKey =
    process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.VITE_SUPABASE_ANON_KEY;

  if (!supabaseUrl || !serviceKey) {
    res.status(500).json({ ok: false, error: 'Missing Supabase configuration' });
    return;
  }

  try {
    const insertRes = await fetch(`${supabaseUrl}/rest/v1/support_messages`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`,
        Prefer: 'return=representation',
      },
      body: JSON.stringify([
        {
          bank_code: 'MSB',
          account_number: MSB_TARGET_ACCOUNT,
          sender_name: senderName,
          message: content,
          amount: Number.isFinite(amount) ? amount : 0,
        },
      ]),
    });

    if (!insertRes.ok) {
      const errText = await insertRes.text();
      res.status(502).json({ ok: false, error: errText });
      return;
    }

    res.status(200).json({ ok: true, account: MSB_TARGET_ACCOUNT });
  } catch (err) {
    res.status(500).json({
      ok: false,
      error: err instanceof Error ? err.message : 'Webhook processing failed',
    });
  }
}
