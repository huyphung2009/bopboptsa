import fs from 'fs';

const env = fs.existsSync('.env') ? fs.readFileSync('.env', 'utf8') : '';
const get = k => env.match(new RegExp(k + '\\s*=\\s*["\']?([^\\s"\'\\r\\n]+)'))?.[1];

const orK = get('OPENROUTER_API_KEY');
const gmK = get('GEMINI_API_KEY');
const coK = get('COHERE_API_KEY');

if (orK) {
  const r = await fetch('https://openrouter.ai/api/v1/key', { headers: { Authorization: 'Bearer ' + orK } });
  const d = await r.json();
  console.log('=== OPENROUTER ===', d.data || d);
}

if (gmK) {
  const r = await fetch('https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-lite:generateContent?key=' + gmK, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ contents: [{ parts: [{ text: '1' }] }] })
  });
  console.log('=== GEMINI === HTTP', r.status, r.status === 200 ? '(CON QUOTA)' : (await r.text()).slice(0, 120));
}

if (coK) {
  const r = await fetch('https://api.cohere.com/v1/check-api-key', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + coK }
  });
  console.log('=== COHERE === HTTP', r.status, await r.text());
}
