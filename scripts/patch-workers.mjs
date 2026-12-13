import fs from 'fs';

let gh = fs.readFileSync('scripts/extract-github-scan.mjs', 'utf8');
gh = gh
  .replace('https://models.inference.ai.azure.com/chat/completions', 'https://models.github.ai/inference/chat/completions')
  .replace("['gpt-4o-mini', 'gpt-4o', 'Llama-3.2-90B-Vision-Instruct']", "['openai/gpt-4o-mini', 'openai/gpt-4o']");
fs.writeFileSync('scripts/extract-github-scan.mjs', gh);

let gm = fs.readFileSync('scripts/extract-text-pdfs.mjs', 'utf8');
gm = gm.replace(
  "let raw = data?.candidates?.[0]?.content?.parts?.[0]?.text || '[]';",
  "const parts = data?.candidates?.[0]?.content?.parts || []; let raw = parts.filter(p => !p.thought).map(p => p.text).join('') || parts[parts.length - 1]?.text || '[]';"
);
fs.writeFileSync('scripts/extract-text-pdfs.mjs', gm);

for (const f of ['scripts/extract-text-pdfs.mjs', 'scripts/extract-cohere-text.mjs', 'scripts/extract-github-scan.mjs']) {
  let s = fs.readFileSync(f, 'utf8');
  s = s.replace(
    'fs.writeFileSync(outFile, JSON.stringify(allQuestions, null, 2));',
    'if (allQuestions.length > 0) fs.writeFileSync(outFile, JSON.stringify(allQuestions, null, 2)); else console.log("  [BO QUA - 0 CAU] Khong luu checkpoint");'
  );
  fs.writeFileSync(f, s);
}

console.log('DA VA XONG CA 3 SCRIPT!');
