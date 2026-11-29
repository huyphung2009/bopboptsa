// Supabase Edge Function: sepay-webhook
// Receives SePay incoming bank transfer webhooks for MSB (80002888864)
// and upserts clean records into `public.donations`.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const MSB_TARGET_ACCOUNT = '80002888864';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function cleanTransferMessage(raw: string): string {
  let text = raw
    .replace(/\b(FT\d{10,}|MBVCB\.\d+\.\d+|IBFT|NAPAS247|VIETQR|QR\s*-\s*|TRACE\s*\d+)\b/gi, ' ')
    .replace(/\b\d{6,16}\b/g, (m) => (m.length >= 10 ? ' ' : m))
    .replace(/\s+/g, ' ')
    .trim();

  if (!text || text.length < 3) {
    return 'Tiếp sức mùa thi cùng Parabol';
  }
  return text.slice(0, 180);
}

function extractSenderName(
  body: Record<string, unknown>,
  rawContent: string
): string {
  const explicit = String(body.senderName ?? body.sender_name ?? '').trim();
  if (explicit) return explicit;

  // Try matching common Vietnamese transfer patterns like "NGUYEN VAN A chuyen tien" or "- Ten"
  const chuyenMatch = rawContent.match(
    /^([A-ZÀ-Ỹ][A-ZÀ-Ỹ\s]{3,40}?)\s+(?:chuyen\s+tien|ck|chuyen\s+khoan)/i
  );
  if (chuyenMatch?.[1]) {
    return chuyenMatch[1].trim();
  }

  return 'Một sĩ tử Parabol';
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ ok: false, error: 'Method Not Allowed' }), {
      status: 405,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  const webhookSecret = Deno.env.get('SEPAY_WEBHOOK_SECRET');
  if (webhookSecret) {
    const authHeader = req.headers.get('authorization') ?? '';
    if (authHeader.trim() !== `Apikey ${webhookSecret}`) {
      return new Response(JSON.stringify({ ok: false, error: 'Unauthorized' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }
  }

  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return new Response(JSON.stringify({ ok: false, error: 'Invalid JSON' }), {
      status: 400,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  const transferType = String(body.transferType ?? '').toLowerCase();
  if (transferType !== 'in') {
    return new Response(
      JSON.stringify({ ok: true, ignored: true, reason: 'Only incoming transfers processed' }),
      { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }

  const accountNumber = String(
    body.accountNumber ?? body.account_number ?? body.subAccount ?? ''
  ).trim();
  if (accountNumber && accountNumber !== MSB_TARGET_ACCOUNT) {
    return new Response(
      JSON.stringify({ ok: true, ignored: true, reason: 'Account mismatch' }),
      { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }

  const transactionId = String(body.id ?? body.referenceCode ?? '').trim();
  if (!transactionId) {
    return new Response(
      JSON.stringify({ ok: false, error: 'Missing transaction id / referenceCode' }),
      { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }

  const amount = Number(body.transferAmount ?? 0);
  const rawContent = String(body.content ?? body.description ?? '').trim();
  const message = cleanTransferMessage(rawContent);
  const senderName = extractSenderName(body, rawContent);

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!supabaseUrl || !serviceRoleKey) {
    return new Response(
      JSON.stringify({ ok: false, error: 'Missing Supabase server credentials' }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }

  const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey);
  const { error } = await supabaseAdmin.from('donations').upsert(
    [
      {
        transaction_id: transactionId,
        amount: Number.isFinite(amount) ? amount : 0,
        message,
        sender_name: senderName,
      },
    ],
    { onConflict: 'transaction_id' }
  );

  if (error) {
    return new Response(JSON.stringify({ ok: false, error: error.message }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  return new Response(
    JSON.stringify({ ok: true, transaction_id: transactionId }),
    { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
  );
});
