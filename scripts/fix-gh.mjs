import fs from 'fs';
let s = fs.readFileSync('scripts/extract-github-scan.mjs', 'utf8');

// 1. Giam tu 2 trang -> 1 trang/lan, scale 1.1 cho nhe token
s = s.replace('scale: 1.4', 'scale: 1.1')
     .replace('p += 2', 'p += 1')
     .replace('Math.min(p + 1, doc.numPages)', 'p');

// 2. In thang loi thay vi nuot loi + tu va LaTeX truoc khi JSON.parse
s = s.replace(
  "if (!res.ok) throw new Error('HTTP ' + res.status);",
  "if (!res.ok) { const t = await res.text(); throw new Error('HTTP ' + res.status + ': ' + t.slice(0, 160)); }"
).replace(
  'return JSON.parse(raw);',
  "try { return JSON.parse(raw); } catch { return JSON.parse(raw.replace(/\\\\(?![\\\\\"\\/bfnrtu])/g, '\\\\\\\\')); }"
).replace(
  '} catch (err) {',
  '} catch (err) { console.log("  [GH ERR]", err.message.slice(0, 140));'
);

fs.writeFileSync('scripts/extract-github-scan.mjs', s);
console.log('DA FIX GITHUB WORKER!');
