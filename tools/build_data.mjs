// Copia web/ a firmware/s2_mini/s2_mini_incubadora_littlefs/data/ comprimiendo con gzip los archivos de texto.
// La S2 Mini sirve "archivo.gz" con Content-Encoding: gzip, así Three.js pasa de ~690 KB a ~175 KB.
// Uso:  node tools/build_data.mjs
import { readdir, readFile, writeFile, mkdir, rm } from 'node:fs/promises';
import { join, relative, extname, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';

const src = fileURLToPath(new URL('../web/', import.meta.url));
const out = fileURLToPath(new URL('../firmware/s2_mini/s2_mini_incubadora_littlefs/data/', import.meta.url));
const GZIP = new Set(['.html', '.css', '.js', '.json', '.svg']);

async function* walk(dir) {
  for (const e of await readdir(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) yield* walk(p); else yield p;
  }
}

await rm(out, { recursive: true, force: true });
let total = 0;
for await (const file of walk(src)) {
  const rel = relative(src, file).split('\\').join('/');
  const data = await readFile(file);
  const gz = GZIP.has(extname(file));
  const body = gz ? gzipSync(data, { level: 9 }) : data;
  const dest = join(out, gz ? `${rel}.gz` : rel);
  await mkdir(dirname(dest), { recursive: true });
  await writeFile(dest, body);
  total += body.length;
  console.log(`${(gz ? rel + '.gz' : rel).padEnd(40)} ${String((body.length / 1024).toFixed(1)).padStart(7)} KB`);
}
console.log(`\nTotal en LittleFS: ${(total / 1024).toFixed(1)} KB  ->  ${out}`);
