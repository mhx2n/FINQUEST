'use strict';

/*
 * Builds the static bundle for Cloudflare Pages into dist/.
 * - copies public/ files
 * - hides admin.html behind the secret vault path (<secret>.html)
 * - writes _headers for no-cache + basic security headers
 */

const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const SRC = path.join(ROOT, 'public');
const OUT = path.join(ROOT, 'dist');
const SECRET = (process.env.FINQUEST_ADMIN_PATH || 'fx-vault-7q2').replace(/^\/+/, '').replace(/\.html$/, '');
const SECRET_FILE = SECRET.endsWith('.html') ? SECRET : SECRET + '.html';

fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });

for (const name of fs.readdirSync(SRC)) {
  const from = path.join(SRC, name);
  if (!fs.statSync(from).isFile()) continue;
  if (name === 'admin.html') {
    // Only reachable at the secret vault path on Pages.
    fs.copyFileSync(from, path.join(OUT, SECRET_FILE));
    continue;
  }
  fs.copyFileSync(from, path.join(OUT, name));
}

fs.writeFileSync(
  path.join(OUT, '404.html'),
  [
    '<!DOCTYPE html>',
    '<html lang="bn"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1">',
    '<title>404 — FINQUEST</title>',
    '<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#05070f;color:#eaf2ff;font-family:system-ui,sans-serif;text-align:center}',
    'b{font-size:64px;background:linear-gradient(135deg,#b9ff3f,#4fe7ff);-webkit-background-clip:text;background-clip:text;color:transparent}',
    'a{color:#b9ff3f;text-decoration:none}</style></head>',
    '<body><div><b>404</b><p>এই পথটা খুঁজে পাওয়া যায়নি।</p><p><a href="/">← FINQUEST-এ ফিরে যাও</a></p></div></body></html>',
  ].join('\n')
);

fs.writeFileSync(
  path.join(OUT, '_headers'),
  [
    '/*',
    '  Cache-Control: no-cache',
    '  X-Content-Type-Options: nosniff',
    '  X-Frame-Options: DENY',
    '  Referrer-Policy: same-origin',
    '',
  ].join('\n')
);

console.log('Pages build ready in dist/ (vault file: ' + SECRET_FILE + ')');
