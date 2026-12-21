// S2 Mini de mentira para probar el modo "IoT Real" sin hardware.
// Sirve la página y la misma API que el firmware, con tramas generadas por el simulador.
// Uso:  node tools/mock_s2.mjs   ->  abre http://localhost:8090/?s2=same
//       Escribe "corte" + Enter en la consola para simular que el Arduino deja de enviar.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { IncubatorSim } from '../web/js/simulator.js';

const root = fileURLToPath(new URL('../web/', import.meta.url));
const port = Number(process.env.PORT) || 8090;
const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.woff2': 'font/woff2' };

const sim = new IncubatorSim();
let raw = '', seq = 0, lastMs = 0, pending = null, cut = false;
sim.advance(8 * 60, () => {});
setInterval(() => {
  if (cut) return;
  sim.advance(1, (fr) => {
    raw = `T=${Number.isFinite(fr.t) ? fr.t.toFixed(1) : '-127.0'};SP=${fr.sp.toFixed(1)};F=${fr.f};V=${fr.v};A=${fr.a}`;
    seq++;
    lastMs = Date.now();
    if (pending !== null) { sim.setSetpoint(pending); pending = null; } // el Arduino lo aplica tras la trama
  });
}, 1000);
process.stdin.on('data', (d) => { if (String(d).trim() === 'corte') { cut = !cut; console.log(cut ? 'Arduino sin tramas' : 'Arduino enviando'); } });

const json = (res, code, obj) => {
  res.writeHead(code, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(obj));
};

createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  if (url.pathname === '/api/status') {
    return json(res, 200, { ok: true, raw, seq, age_ms: raw ? Date.now() - lastMs : -1, uptime_ms: Math.round(process.uptime() * 1000), clients: 1, pending_sp: pending });
  }
  if (url.pathname === '/api/setpoint' && req.method === 'POST') {
    let body = '';
    for await (const c of req) body += c;
    const sp = parseFloat(new URLSearchParams(body).get('sp'));
    if (!(sp >= 30 && sp <= 40)) return json(res, 400, { ok: false, error: 'Rango permitido 30.0-40.0 C' });
    if (cut) return json(res, 503, { ok: false, error: 'El Arduino no esta enviando tramas' });
    pending = Math.round(sp * 10) / 10;
    return json(res, 200, { ok: true, sp: pending });
  }
  let path = decodeURIComponent(url.pathname);
  if (path.endsWith('/')) path += 'index.html';
  const file = normalize(join(root, path));
  if (!file.startsWith(normalize(root))) { res.writeHead(403).end(); return; }
  try {
    const body = await readFile(file);
    res.writeHead(200, { 'Content-Type': types[extname(file)] || 'application/octet-stream' });
    res.end(body);
  } catch {
    res.writeHead(404).end();
  }
}).listen(port, () => console.log(`S2 Mini simulada en http://localhost:${port}/?s2=same`));
