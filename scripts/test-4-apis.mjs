import fs from 'fs';
const env = fs.existsSync('.env') ? fs.readFileSync('.env', 'utf8') : '';
const getKey = (re) => (env.match(re) || [])[1] || '';

async function ping(name, url, headers, body) {
  try {
    const r = await fetch(url, { method: 'POST', headers, body: JSON.stringify(body) });
    const txt = await r.text();
    console.log(`\n=== ${name} (HTTP ${r.status}) ===\n`, txt.slice(0, 260));
  } catch (e) { console.log(`\n=== ${name} ERR ===`, e.message); }
}

const gem = getKey(/(?:GEMINI_API_KEY|GOOGLE_API_KEY)\s*=\s*["']?([^\s"'\r\n]+)/);
await ping('GEMMA 4', `https://generativelanguage.googleapis.com/v1beta/models/gemma-4-31b-it:generateContent?key=${gem}`, {'Content-Type':'application/json'}, {contents:[{parts:[{text:'Tra ve JSON: [{"a":1}]'}]}]});

const coh = getKey(/COHERE_API_KEY\s*=\s*["']?([^\s"'\r\n]+)/);
await ping('COHERE', 'https://api.cohere.com/v2/chat', {'Authorization':`Bearer ${coh}`,'Content-Type':'application/json'}, {model:'command-a-03-2025', messages:[{role:'user',content:'Tra ve JSON: [{"a":1}]'}]});

const cf = getKey(/(?:CLOUDFLARE_API_TOKEN|CF_API_TOKEN)\s*=\s*["']?([^\s"'\r\n]+)/);
await ping('CLOUDFLARE', 'https://api.cloudflare.com/client/v4/accounts/b3338b129782eadad2b67c1f8f5df171/ai/run/@cf/meta/llama-3.3-70b-instruct-fp8-fast', {'Authorization':`Bearer ${cf}`,'Content-Type':'application/json'}, {messages:[{role:'user',content:'Tra ve JSON: [{"a":1}]'}]});

const gh = getKey(/(?:GITHUB_TOKEN|GH_TOKEN)\s*=\s*["']?([^\s"'\r\n]+)/);
await ping('GITHUB', 'https://models.inference.ai.azure.com/chat/completions', {'Authorization':`Bearer ${gh}`,'Content-Type':'application/json'}, {model:'gpt-4o-mini', messages:[{role:'user',content:'Tra ve JSON: [{"a":1}]'}]});
