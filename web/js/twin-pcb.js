// PCBs del gemelo 3D, copiadas de los ARES (PCB 1 potencia 110×80 mm, PCB 2 control 104×66 mm),
// más los módulos Arduino UNO y LOLIN S2 Mini. Todo se arma en milímetros; quien lo usa escala ×0.001.
// Coordenadas en mm desde la esquina superior izquierda del ARES; «y» del ARES = +z en 3D (hacia el frente).
// Cada malla de un componente lleva userData.part = id de twin-parts.js.
// Sin J13, R14 ni R15: las luces no están conectadas.

export const POWER_LAYOUT = {
  id: 'pcbP', title: 'PCB POTENCIA', w: 110, h: 80,
  thick: [
    [[2.75, 2.45], [45.75, 2.45], [45.75, 7.45]],
    [[2.75, 2.45], [2.75, 76.5], [42.45, 76.5], [42.45, 72.7]],
    [[8, 13.95], [45.75, 13.95]],
    [[8, 13.95], [8, 40], [13.95, 40]],
    [[8, 21.95], [31, 21.95], [45, 35.85], [45, 73.5]],
    [[27.4, 76.5], [27.4, 70]],
  ],
  thin: [
    [[83, 22.2], [108, 22.2], [108, 54.9], [104, 54.9]],
    [[83, 24.7], [98, 24.7], [104, 30.7], [104, 44.75]],
    [[83, 47.2], [100.3, 47.2], [104, 44.75]],
    [[83, 65.3], [90.95, 65.3], [90.95, 49.8]],
    [[96.15, 67.85], [104, 60]],
    [[53.8, 40], [58.65, 44.75], [73, 44.75]],
    [[50.35, 51.95], [52.55, 49.8], [73, 49.8]],
    [[47.5, 62.65], [73, 62.65]],
    [[67.3, 74.5], [73, 67.85]],
    [[61, 20.95], [73, 20.95]],
    [[55, 13], [64, 7], [69, 7], [69, 20]],
  ],
  labels: [['120 V AC', 20, 78.6], ['5 V DC', 88, 78.6], ['BARRERA', 74, 14.6]],
  items: [
    { id: 'J1', ref: 'J1 RED', kind: 'term', x: 2.85, y: 4.15, w: 11.5, h: 7.6, n: 2 },
    { id: 'F1', ref: 'FUSE1', kind: 'fuse', x: 15, y: 4.75, w: 26.5, h: 6.35 },
    { id: 'J2', ref: 'J2 KSD', kind: 'term', x: 10.75, y: 18.2, w: 11.5, h: 7.5, n: 2 },
    { id: 'J3', ref: 'J3 FOCO', kind: 'term', x: 22.8, y: 18.2, w: 11.5, h: 7.5, n: 2 },
    { id: 'J5', ref: 'J5 VENT', kind: 'term', x: 10.75, y: 36.25, w: 11.5, h: 7.5, n: 2 },
    { id: 'R3C6', ref: 'R3', kind: 'res', x: 12.35, y: 51.4, w: 3.2, h: 8.35, vert: true },
    { id: 'R3C6', ref: 'C6', kind: 'film', x: 11.5, y: 65, w: 5, h: 12 },
    { id: 'Q2', ref: 'Q2', kind: 'to220', x: 24.85, y: 65.5, w: 10.2, h: 4.5 },
    { id: 'Q1', ref: 'Q1', kind: 'to220', x: 39.9, y: 65.5, w: 10.2, h: 4.5 },
    { id: 'RG', ref: 'R2', kind: 'res', x: 39, y: 38.35, w: 9.3, h: 3.2 },
    { id: 'RG', ref: 'R1', kind: 'res', x: 35.5, y: 50.4, w: 9.35, h: 3.15 },
    { id: 'RG', ref: 'R6', kind: 'res', x: 40.35, y: 56.4, w: 8.45, h: 3.15 },
    { id: 'R5', ref: 'R5', kind: 'res', x: 55.4, y: 72.9, w: 8.45, h: 3.15 },
    { id: 'R78', ref: 'R8', kind: 'res', x: 49.2, y: 5.85, w: 8.45, h: 3.2 },
    { id: 'R78', ref: 'R7', kind: 'res', x: 49.2, y: 12.35, w: 8.45, h: 3.2 },
    { id: 'DB', ref: 'D1', kind: 'diode', x: 54.5, y: 19.55, w: 5.15, h: 2.85 },
    { id: 'DB', ref: 'D3', kind: 'diode', x: 54.5, y: 25.5, w: 5.15, h: 2.85 },
    { id: 'DB', ref: 'D2', kind: 'diode', x: 63.65, y: 10, w: 2.75, h: 5.15, vert: true },
    { id: 'DB', ref: 'D4', kind: 'diode', x: 68.6, y: 19.35, w: 2.75, h: 5.15, vert: true },
    { id: 'U2', ref: 'U2 PC817', kind: 'dip', x: 73, y: 20.85, w: 10, h: 5.15 },
    { id: 'U3', ref: 'U3 MOC3041', kind: 'dip', x: 73, y: 43.35, w: 10, h: 7.85 },
    { id: 'U1', ref: 'U1 MOC3021', kind: 'dip', x: 73, y: 61.4, w: 10, h: 7.85 },
    { id: 'SLOT', ref: '', kind: 'slot', x: 77.2, y: 16, w: 1.6, h: 58 },
    { id: 'R910', ref: 'R10', kind: 'res', x: 88.35, y: 48.5, w: 5.6, h: 2.45 },
    { id: 'R910', ref: 'R9', kind: 'res', x: 88.35, y: 66.5, w: 5.6, h: 2.45 },
    { id: 'J46', ref: 'J4/J6', kind: 'term', x: 100.25, y: 41.5, w: 7.6, h: 21.65, n: 4, vert: true },
  ],
  // Disipador de 75 × 36 mm fuera del borde frontal; Q1 y Q2 se doblan hacia él
  heatsink: { x: 12, y: 81.5, w: 75, h: 36 },
};

export const CONTROL_LAYOUT = {
  id: 'pcbC', title: 'PCB CONTROL 5 V', w: 104, h: 66,
  thick: [
    [[11.1, 62.8], [100, 62.8]],
    [[2.65, 2.65], [66.3, 2.65], [66.3, 13.95], [87.3, 27.85], [87.3, 61.25]],
    [[2.65, 2.65], [2.65, 52.8], [6, 56.1]],
  ],
  thin: [
    [[26, 7], [26, 9.85], [16.2, 20], [16.2, 56.1]],
    [[28.6, 7], [28.6, 9.85], [22, 16.7], [22, 56.1]],
    [[31.1, 7], [27.05, 14.15], [27.05, 56.1]],
    [[33.65, 7], [32.2, 11.35], [32.2, 56.1]],
    [[36.25, 7], [36.25, 36.45], [43.85, 44], [43.85, 56.1]],
    [[38.75, 7], [38.75, 33.5], [46.35, 41.1], [46.35, 56.1]],
    [[41.3, 7], [41.3, 31], [48.9, 38.6], [48.9, 56.1]],
    [[43.85, 7], [43.85, 20]],
    [[61.15, 7], [61.15, 20], [76.05, 34.85], [76.05, 56.1]],
    [[63.75, 7], [63.75, 18], [78.65, 32.85], [78.65, 56.1]],
    [[71.3, 7], [71.3, 4], [98.05, 4], [98.05, 16.15], [100, 18]],
    [[73.85, 7], [73.85, 9.5], [86.4, 9.5], [91.1, 14.15]],
  ],
  labels: [],
  items: [
    { id: 'J10', ref: 'J10', kind: 'hdr', x: 24.8, y: 5.8, w: 20.4, h: 2.5, n: 8 },
    { id: 'J11', ref: 'J11', kind: 'hdr', x: 54.8, y: 5.8, w: 20.4, h: 2.5, n: 8 },
    { id: 'BZ1', ref: 'BZ1', kind: 'buzz', x: 41.7, y: 14, w: 12, h: 12 },
    { id: 'R12', ref: 'R12', kind: 'res', x: 12.3, y: 28.5, w: 9.3, h: 3.15 },
    { id: 'R13', ref: 'R13', kind: 'res', x: 8.35, y: 40.85, w: 5.55, h: 2.4 },
    { id: 'RDIV', ref: 'R16', kind: 'res', x: 89.85, y: 16.35, w: 2.4, h: 5.65, vert: true },
    { id: 'RDIV', ref: 'R19', kind: 'res', x: 89.85, y: 29, w: 2.4, h: 5.6, vert: true },
    { id: 'C3', ref: 'C3', kind: 'ecap', x: 81.25, y: 30.65, w: 6.7, h: 6.7 },
    { id: 'C45', ref: 'C4', kind: 'cap', x: 81, y: 38.45, w: 7.1, h: 3.25 },
    { id: 'C45', ref: 'C5', kind: 'cap', x: 81, y: 44.5, w: 7.1, h: 3.25 },
    { id: 'J8', ref: 'J8 SONDA', kind: 'term', x: 2.85, y: 52.3, w: 16, h: 7.55, n: 3 },
    { id: 'J14', ref: 'J14', kind: 'term', x: 19.45, y: 52.3, w: 9.6, h: 7.55, n: 2 },
    { id: 'J16', ref: 'J16', kind: 'term', x: 30.35, y: 52.3, w: 10.1, h: 7.55, n: 2 },
    { id: 'J12', ref: 'J12 BOTONES', kind: 'hdr', x: 42.5, y: 54.8, w: 10.1, h: 2.5, n: 4 },
    { id: 'J9', ref: 'J9 LCD', kind: 'hdr', x: 74.8, y: 54.8, w: 10.1, h: 2.5, n: 4 },
    { id: 'J15', ref: 'J15 S2', kind: 'hdr', x: 99, y: 17.25, w: 2.5, h: 9, n: 3, vert: true },
  ],
};

const T = 1.6; // espesor de la placa (mm)
const PX = 8; // resolución de la textura (px por mm)

function mats(THREE) {
  const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.6, metalness: 0, ...o });
  return {
    fr4: std(0x1a5a31, { roughness: 0.7 }),
    term: std(0x3d88c4, { roughness: 0.5 }),
    screw: std(0x9aa3ab, { roughness: 0.35, metalness: 0.8 }),
    res: std(0xe7d6b0, { roughness: 0.5 }),
    band: [std(0x7a4a1f), std(0x111111), std(0xc0392b), std(0xc9a04f, { metalness: 0.6 })],
    black: std(0x161618, { roughness: 0.45 }),
    metal: std(0xb9bec4, { roughness: 0.3, metalness: 0.85 }),
    sink: std(0x2a2c31, { roughness: 0.45, metalness: 0.6 }),
    gold: std(0xd4b25e, { roughness: 0.3, metalness: 0.9 }),
    ecap: std(0x1e2f6b, { roughness: 0.4 }),
    cer: std(0xd9a25a, { roughness: 0.55 }),
    film: std(0xb8372b, { roughness: 0.45 }),
    glass: new THREE.MeshStandardMaterial({ color: 0xe8f2f4, roughness: 0.05, transparent: true, opacity: 0.45 }),
    white: std(0xeeeeee),
  };
}

function boardTexture(THREE, L) {
  const c = document.createElement('canvas');
  c.width = L.w * PX;
  c.height = L.h * PX;
  const g = c.getContext('2d');
  g.fillStyle = '#1f6b3a';
  g.fillRect(0, 0, c.width, c.height);
  g.lineCap = 'round';
  g.lineJoin = 'round';
  g.strokeStyle = '#c9a04f';
  const path = (pts, w) => {
    g.lineWidth = w * PX;
    g.beginPath();
    pts.forEach(([x, y], i) => (i ? g.lineTo(x * PX, y * PX) : g.moveTo(x * PX, y * PX)));
    g.stroke();
  };
  L.thick.forEach((p) => path(p, 2.4));
  L.thin.forEach((p) => path(p, 0.9));
  // Pads bajo cada componente
  g.fillStyle = '#d8b25c';
  const pad = (x, y, r = 1.1) => { g.beginPath(); g.arc(x * PX, y * PX, r * PX, 0, Math.PI * 2); g.fill(); };
  for (const it of L.items) {
    const cx = it.x + it.w / 2, cy = it.y + it.h / 2;
    if (it.kind === 'res' || it.kind === 'diode') {
      if (it.vert) { pad(cx, it.y - 1); pad(cx, it.y + it.h + 1); } else { pad(it.x - 1, cy); pad(it.x + it.w + 1, cy); }
    } else if (it.kind === 'term') {
      for (let i = 0; i < it.n; i++) it.vert ? pad(cx, it.y + (it.h / it.n) * (i + 0.5), 1.4) : pad(it.x + (it.w / it.n) * (i + 0.5), cy, 1.4);
    } else if (it.kind === 'dip') {
      for (let i = 0; i < 3; i++) { pad(it.x + 0.6, it.y + 1 + i * ((it.h - 2) / 2), 0.8); pad(it.x + it.w - 0.6, it.y + 1 + i * ((it.h - 2) / 2), 0.8); }
    }
  }
  // Serigrafía
  g.fillStyle = 'rgba(240,245,236,0.92)';
  g.textBaseline = 'bottom';
  g.font = `700 ${2.6 * PX}px Inter, system-ui, sans-serif`;
  const [tx, ty] = L.id === 'pcbP' ? [82, 6] : [3, 4.6];
  g.fillText(L.title, tx * PX, ty * PX);
  g.font = `600 ${2.1 * PX}px "JetBrains Mono", ui-monospace, monospace`;
  for (const it of L.items) if (it.ref) g.fillText(it.ref, (it.x) * PX, (it.y - 0.5) * PX);
  for (const [t, x, y] of L.labels) g.fillText(t, x * PX, y * PX);
  // Ranura (dibujada encima para que se lea negra)
  for (const it of L.items) if (it.kind === 'slot') { g.fillStyle = '#060706'; g.fillRect(it.x * PX, it.y * PX, it.w * PX, it.h * PX); }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/** Arma una PCB con sus componentes. Devuelve un grupo en mm, con la placa centrada en el origen. */
export function buildPcb(THREE, L) {
  const M = mats(THREE);
  const grp = new THREE.Group();
  grp.userData.board = L.id;
  const top = new THREE.MeshStandardMaterial({ map: boardTexture(THREE, L), roughness: 0.55, metalness: 0.05 });
  const board = new THREE.Mesh(new THREE.BoxGeometry(L.w, T, L.h), [M.fr4, M.fr4, top, M.fr4, M.fr4, M.fr4]);
  board.position.y = T / 2;
  board.userData.part = L.id;
  grp.add(board);

  const ox = -L.w / 2, oz = -L.h / 2;
  const add = (it, geo, mat, x, y, z, rot) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(ox + x, T + y, oz + z);
    if (rot) m.rotation.set(rot[0], rot[1], rot[2]);
    m.userData.part = it.id;
    grp.add(m);
    return m;
  };

  for (const it of L.items) {
    const cx = it.x + it.w / 2, cz = it.y + it.h / 2;
    switch (it.kind) {
      case 'term': {
        add(it, new THREE.BoxGeometry(it.w, 10, it.h), M.term, cx, 5, cz);
        for (let i = 0; i < it.n; i++) {
          const s = new THREE.CylinderGeometry(1.4, 1.4, 0.6, 16);
          it.vert ? add(it, s, M.screw, cx, 10.2, it.y + (it.h / it.n) * (i + 0.5)) : add(it, s, M.screw, it.x + (it.w / it.n) * (i + 0.5), 10.2, cz);
        }
        break;
      }
      case 'res': {
        const len = (it.vert ? it.h : it.w) - 0.4;
        const rot = it.vert ? [Math.PI / 2, 0, 0] : [0, 0, Math.PI / 2];
        add(it, new THREE.CylinderGeometry(1.25, 1.25, len, 14), M.res, cx, 1.6, cz, rot);
        [-0.28, -0.1, 0.08, 0.3].forEach((u, i) => {
          const b = new THREE.CylinderGeometry(1.32, 1.32, 0.5, 14);
          it.vert ? add(it, b, M.band[i], cx, 1.6, cz + u * len, rot) : add(it, b, M.band[i], cx + u * len, 1.6, cz, rot);
        });
        break;
      }
      case 'diode': {
        const len = (it.vert ? it.h : it.w) - 0.6;
        const rot = it.vert ? [Math.PI / 2, 0, 0] : [0, 0, Math.PI / 2];
        add(it, new THREE.CylinderGeometry(1.2, 1.2, len, 12), M.black, cx, 1.4, cz, rot);
        const b = new THREE.CylinderGeometry(1.25, 1.25, 0.5, 12);
        it.vert ? add(it, b, M.metal, cx, 1.4, cz + len * 0.35, rot) : add(it, b, M.metal, cx + len * 0.35, 1.4, cz, rot);
        break;
      }
      case 'dip': {
        add(it, new THREE.BoxGeometry(it.w - 2.4, 3.4, it.h - 0.6), M.black, cx, 2.2, cz);
        add(it, new THREE.CylinderGeometry(0.45, 0.45, 0.1, 10), M.white, it.x + 2, 3.95, it.y + 1.2);
        break;
      }
      case 'to220': {
        // Doblado 90°: patas planas hasta el borde y el cuerpo acostado sobre el disipador
        const hs = L.heatsink, z0 = hs.y + 3;
        for (const dx of [-2.54, 0, 2.54]) add(it, new THREE.BoxGeometry(0.8, 0.5, z0 - cz + 1), M.metal, cx + dx, 0.4, (cz + z0) / 2);
        add(it, new THREE.BoxGeometry(it.w, 1.3, 15), M.metal, cx, 0.65, z0 + 7.5);
        add(it, new THREE.BoxGeometry(it.w, 4.5, 9.2), M.black, cx, 1.3 + 2.25, z0 + 4.6);
        break;
      }
      case 'hdr': {
        const long = it.vert ? it.h : it.w;
        add(it, it.vert ? new THREE.BoxGeometry(2.5, 2.5, long) : new THREE.BoxGeometry(long, 2.5, 2.5), M.black, cx, 1.25, cz);
        for (let i = 0; i < it.n; i++) {
          const p = new THREE.BoxGeometry(0.64, 8.5, 0.64);
          const u = (long / it.n) * (i + 0.5);
          it.vert ? add(it, p, M.gold, cx, 3.5, it.y + u) : add(it, p, M.gold, it.x + u, 3.5, cz);
        }
        break;
      }
      case 'buzz':
        add(it, new THREE.CylinderGeometry(6, 6, 9.5, 32), M.black, cx, 4.75, cz);
        add(it, new THREE.CylinderGeometry(1, 1, 0.2, 12), M.metal, cx, 9.6, cz);
        break;
      case 'ecap':
        add(it, new THREE.CylinderGeometry(3.35, 3.35, 11, 24), M.ecap, cx, 5.5, cz);
        add(it, new THREE.CylinderGeometry(3.0, 3.0, 0.2, 24), M.metal, cx, 11.05, cz);
        break;
      case 'cap':
        add(it, new THREE.CylinderGeometry(2.4, 2.4, 1.6, 20), M.cer, cx, 3.6, cz, [Math.PI / 2, 0, 0]);
        break;
      case 'film':
        add(it, new THREE.BoxGeometry(it.w, 9, it.h), M.film, cx, 4.5, cz);
        break;
      case 'fuse':
        add(it, new THREE.CylinderGeometry(2.6, 2.6, it.w - 8, 18), M.glass, cx, 3.6, cz, [0, 0, Math.PI / 2]);
        for (const s of [-1, 1]) {
          add(it, new THREE.CylinderGeometry(2.75, 2.75, 5, 18), M.metal, cx + s * ((it.w - 8) / 2), 3.6, cz, [0, 0, Math.PI / 2]);
          add(it, new THREE.BoxGeometry(3, 3, it.h - 0.6), M.metal, cx + s * ((it.w - 8) / 2), 1.5, cz);
        }
        break;
      case 'slot': {
        // Zona invisible para poder tocar la ranura
        const m = add(it, new THREE.BoxGeometry(it.w + 2, 1, it.h), new THREE.MeshBasicMaterial({ visible: false }), cx, 0.5, cz);
        m.userData.hitOnly = true;
        break;
      }
    }
  }

  if (L.heatsink) {
    // Acostado al nivel de la placa, aletas hacia abajo, para no tapar los componentes
    const hs = L.heatsink, cx = hs.x + hs.w / 2, it = { id: 'HS' };
    add(it, new THREE.BoxGeometry(hs.w, 3, hs.h), M.sink, cx, -1.5, hs.y + hs.h / 2);
    for (let i = 0; i < 12; i++) add(it, new THREE.BoxGeometry(1.6, 14, hs.h), M.sink, hs.x + 2 + i * ((hs.w - 4) / 11), -10, hs.y + hs.h / 2);
  }
  return grp;
}

/** Arduino UNO (68.6 × 53.4 mm). */
export function buildUno(THREE) {
  const M = mats(THREE);
  const g = new THREE.Group();
  const part = (m) => { m.userData.part = 'uno'; g.add(m); return m; };
  const c = document.createElement('canvas');
  c.width = 549; c.height = 427;
  const x = c.getContext('2d');
  x.fillStyle = '#1d5fa8'; x.fillRect(0, 0, c.width, c.height);
  x.fillStyle = 'rgba(255,255,255,0.9)'; x.font = '700 64px Inter, system-ui, sans-serif'; x.fillText('UNO', 300, 250);
  x.font = '600 22px Inter, system-ui, sans-serif'; x.fillText('ARDUINO', 300, 290);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const top = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.55 });
  const blue = new THREE.MeshStandardMaterial({ color: 0x1d5fa8, roughness: 0.6 });
  part(new THREE.Mesh(new THREE.BoxGeometry(68.6, 1.6, 53.4), [blue, blue, top, blue, blue, blue])).position.y = 0.8;
  const at = (geo, mat, px, py, pz) => { const m = part(new THREE.Mesh(geo, mat)); m.position.set(px - 34.3, py, pz - 26.7); return m; };
  at(new THREE.BoxGeometry(16, 11, 12), M.metal, 6, 7.1, 38);
  at(new THREE.BoxGeometry(13.5, 11, 9), M.black, 4, 7.1, 8);
  at(new THREE.BoxGeometry(35, 3.5, 7.5), M.black, 44, 3.4, 33);
  at(new THREE.BoxGeometry(41, 8.5, 2.5), M.black, 44, 5.85, 2.5);
  at(new THREE.BoxGeometry(33, 8.5, 2.5), M.black, 50, 5.85, 51);
  return g;
}

/** LOLIN S2 Mini (34.3 × 25.4 mm). */
export function buildS2(THREE) {
  const M = mats(THREE);
  const g = new THREE.Group();
  const part = (m) => { m.userData.part = 's2'; g.add(m); return m; };
  part(new THREE.Mesh(new THREE.BoxGeometry(34.3, 1.2, 25.4), new THREE.MeshStandardMaterial({ color: 0x6b2f7e, roughness: 0.55 }))).position.y = 0.6;
  const can = part(new THREE.Mesh(new THREE.BoxGeometry(16, 2.4, 12), M.metal)); can.position.set(4, 2.4, 0);
  const usb = part(new THREE.Mesh(new THREE.BoxGeometry(7.5, 3.3, 9), M.metal)); usb.position.set(-14.5, 2.85, 0);
  for (const z of [-11, 11]) { const h = part(new THREE.Mesh(new THREE.BoxGeometry(30, 2.5, 2.5), M.black)); h.position.set(1, 2.45, z); }
  return g;
}
