// Prévia local da calculadora de batalha, SEM Foundry e SEM dados da campanha.
// Sobe um servidor com um Foundry de mentira e fichas inventadas. Uso: node tools/battle-preview.mjs [porta]
import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(fileURLToPath(new URL('..', import.meta.url)));
const page = `<!doctype html><html lang="pt-BR"><meta charset="utf-8"><title>Prévia — calculadora de batalha (dados inventados)</title>
<link rel="stylesheet" href="/styles/battle.css"><link rel="stylesheet" href="/styles/filter-popover.css"><link rel="stylesheet" href="/styles/quedaco-palette.css">
<style>body{margin:0;background:#090d13;color:#edf1f6;font:14px system-ui}.application{display:flex;flex-direction:column;position:absolute;inset:8px;border:1px solid #35485b;background:#11151c}
.window-header{display:flex;align-items:center;gap:8px;flex:0 0 36px;padding:0 12px}.window-header h1{font:14px system-ui;margin:0}.window-content{flex:1;min-height:0}
#toast{position:fixed;right:16px;bottom:16px;max-width:360px;display:grid;gap:6px;z-index:9}#toast div{padding:8px 12px;border-radius:8px;background:#272f3a;border:1px solid #46505e}
dialog{background:#1c232d;color:#edf1f6;border:1px solid #46505e;border-radius:12px;padding:16px}</style>
<div id="toast"></div><script type="module" src="/tools/battle-preview-runtime.mjs"></script></html>`;

const server = http.createServer(async (req, res) => {
  try {
    const pathname = new URL(req.url, 'http://localhost').pathname;
    if (pathname === '/') { res.setHeader('Content-Type', 'text/html; charset=utf-8'); return res.end(page); }
    if (!/^\/(src|styles|tools)\//.test(pathname)) throw Error('Denied');
    const file = path.resolve(root, '.' + decodeURIComponent(pathname));
    if (!file.startsWith(root + path.sep)) throw Error('Denied');
    res.setHeader('Content-Type', ({ '.mjs': 'text/javascript', '.css': 'text/css' })[path.extname(file)] ?? 'application/octet-stream');
    res.end(await fs.readFile(file));
  } catch { res.statusCode = 404; res.end('Not found'); }
});
const port = Number(process.argv[2]) || 0;
server.listen(port, '127.0.0.1', () => console.log(`http://127.0.0.1:${server.address().port}`));
