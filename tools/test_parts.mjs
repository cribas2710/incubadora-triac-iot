// Prueba de los datos de componentes del gemelo 3D.  Uso: node tools/test_parts.mjs
import assert from 'node:assert/strict';
import { PARTS, liveText } from '../web/js/twin-parts.js';

const IDS = [
  'lamp', 'fan', 'probe', 'lcd', 'door', 'pcbP', 'pcbC', 'uno', 's2',
  'J1', 'F1', 'J2', 'J3', 'J5', 'R3C6', 'Q1', 'Q2', 'U1', 'U2', 'U3', 'DB', 'R78', 'RG', 'R5', 'R910', 'J46', 'SLOT',
  'J10', 'J11', 'BZ1', 'R12', 'R13', 'RDIV', 'C3', 'C45', 'J8', 'J14', 'J16', 'J12', 'J9', 'J15',
];

for (const id of IDS) {
  const p = PARTS[id];
  assert.ok(p, `falta ${id}`);
  for (const k of ['n', 'r', 'd']) assert.ok(typeof p[k] === 'string' && p[k].trim(), `${id}.${k} vacío`);
}
for (const id of Object.keys(PARTS)) {
  assert.ok(!/^(J13|R14|R15)/.test(id) && !/led/i.test(id), `no debe existir ${id} (luces sin conectar)`);
}

const base = { t: 37.4, sp: 37.5, f: 56, v: 0, a: 0, deg: 92, ms: 4.24, vrms: 83 };
assert.equal(liveText('probe', { ...base, t: NaN }), '--.- °C');
assert.equal(liveText('Q1', { ...base, deg: null, ms: null }), 'Sin disparo');
assert.equal(liveText('F1', base), '');
assert.equal(liveText('no-existe', base), '');
assert.ok(!/NaN|undefined|null/.test(IDS.map((id) => liveText(id, { t: NaN, sp: NaN, f: NaN, v: 0, a: 0, deg: null, ms: null, vrms: NaN })).join(' ')), 'sin datos no debe mostrar NaN');
assert.equal(liveText('Q1', base), 'α 92° · 4.24 ms');

console.log('OK');
