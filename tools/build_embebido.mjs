// Convierte web/ en firmware/s2_mini/s2_mini_incubadora_embebido/web_files.h
// La página queda dentro del programa de la S2 (PROGMEM, gzip): se sube en un solo paso.
// Uso: node tools/build_embebido.mjs
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, extname } from 'node:path';
import { fileURLToPath } from "node:url";
import { gzipSync } from 'node:zlib';

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const WEB = join(ROOT, 'web');
const OUT = join(ROOT, 'firmware/s2_mini/s2_mini_incubadora_embebido/web_files.h');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.woff2': 'font/woff2',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
};
const NO_GZ = new Set(['.woff2', '.png']); // ya están comprimidos

const files = [];
(function walk(dir) {
  for (const name of readdirSync(dir).sort()) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p);
    else files.push(p);
  }
})(WEB);

let h = '// Generado por tools/build_embebido.mjs. No editar a mano.\n#pragma once\n#include <Arduino.h>\n\n';
const table = [];
let total = 0;
files.forEach((p, i) => {
  const ext = extname(p).toLowerCase();
  const path = '/' + relative(WEB, p).split(/[\\/]/).join('/');
  const raw = readFileSync(p);
  const gz = !NO_GZ.has(ext);
  const data = gz ? gzipSync(raw, { level: 9 }) : raw;
  total += data.length;
  h += `// ${path}${gz ? ' (gzip)' : ''} · ${data.length} bytes\nstatic const uint8_t f${i}[] PROGMEM = {\n`;
  for (let k = 0; k < data.length; k += 20) {
    h += '  ' + [...data.subarray(k, k + 20)].map((b) => '0x' + b.toString(16).padStart(2, '0')).join(',') + ',\n';
  }
  h = h.replace(/,\n$/, '\n') + '};\n\n';
  table.push(`  {"${path}", "${MIME[ext] || 'application/octet-stream'}", f${i}, ${data.length}, ${gz}}`);
});
h += 'struct WebFile { const char *path; const char *mime; const uint8_t *data; size_t len; bool gz; };\n';
h += `static const WebFile WEB_FILES[] = {\n${table.join(',\n')}\n};\n`;
h += `static const size_t WEB_FILES_COUNT = ${files.length};\n`;
writeFileSync(OUT, h);
console.log(`web_files.h: ${files.length} archivos, ${(total / 1024).toFixed(1)} KB comprimidos`);
