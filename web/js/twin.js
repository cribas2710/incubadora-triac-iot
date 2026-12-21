// Gemelo digital 3D de la incubadora (Three.js r170, servido localmente para la S2 Mini).
// Copia de la maqueta real: cajón de control de MDF, travesaño gris, cámara de vidrio con
// frente transparente y puerta de madera atrás, foco campana al centro, sonda DS18B20 y piso con ranuras.
// Dentro del cajón: PCB de potencia, PCB de control, Arduino UNO y S2 Mini; ventilador en el techo.
// (Ubicación del interior y del ventilador = supuesto; ver docs/2026-12-09-gemelo-ampliado-design.md.)
// Unidades en metros. Gabinete 0.50 (x) × 0.65 (y) × 0.40 (z); el frente mira hacia +z.
import * as THREE from '../vendor/three.module.min.js';
import { OrbitControls } from '../vendor/OrbitControls.js';
import { POWER_LAYOUT, CONTROL_LAYOUT, buildPcb, buildUno, buildS2 } from './twin-pcb.js';

const W = 0.5, H = 0.65, D = 0.4;
const Y_PLINTH = 0.07, Y_CEIL = 0.45, Y_BAND = 0.52;
const PANEL_H = H - Y_BAND;
const FRONT = D / 2;
const POST = 0.026;
const YAW0 = 0.34, PITCH0 = 0.14;
const BOARDS = new Set(['pcbP', 'pcbC']);
const ELECTRONICS = new Set(['pcbP', 'pcbC', 'mcu']);

const COL = {
  wood: 0xc89d6c,
  woodLight: 0xe2c08d,
  gray: 0x6e7175,
  post: 0x2f2e2c,
  red: 0xc9302c,
  black: 0x111214,
};

// Separación de cada grupo con la vista explosionada al 100 % (m)
const EXPLODE = {
  frame: [0, 0, 0],
  plinth: [0, -0.06, 0],
  band: [0, 0.1, 0],
  drawer: [0, 0.22, 0],
  glassL: [-0.18, 0, 0],
  glassR: [0.18, 0, 0],
  glassF: [0, 0, 0.2],
  door: [0, 0, -0.22],
  lamp: [0, -0.06, 0],
  probe: [0.05, -0.02, 0.05],
  fan: [0.22, 0, -0.08],
  pcbP: [-0.2, 0.42, 0],
  pcbC: [0.2, 0.42, 0.02],
  mcu: [0.34, 0.36, -0.05],
};

export class IncubatorTwin {
  constructor(canvas) {
    this.canvas = canvas;
    this.state = { frac: 0, fan: 0, door: false };
    this.doorAngle = 0;
    this.doorOpen = false;
    this.visible = true;
    this.reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

    this.full = false;
    this.mode = 'maqueta';
    this.solid = false;
    this.explode = 0;
    this.explodeGoal = 0;
    this.shellA = 1;
    this.glassA = 0.12;
    this.selected = null;
    this.userMoved = false;
    this.tween = null;
    /** @type {(id: string|null) => void} */
    this.onPick = null;
    /** @type {() => void} */
    this.onFrame = null;

    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'low-power' });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(28, 1, 0.01, 20);
    this.target = new THREE.Vector3(0, H / 2 - 0.01, 0.03);

    this.#lights();
    this.#ground();
    this.#build();
    this.#index();
    this.#applyExplode();
    this.#controls();

    this.ro = new ResizeObserver(() => this.#resize());
    this.ro.observe(canvas.parentElement);
    this.io = new IntersectionObserver(([e]) => { this.visible = e.isIntersecting; });
    this.io.observe(canvas);
    this.#resize();

    this.clock = new THREE.Clock();
    this.renderer.setAnimationLoop(() => this.#frame());
  }

  /* ---------------- escena ---------------- */

  #lights() {
    this.scene.add(new THREE.HemisphereLight(0xfff4e6, 0x2b2520, 1.15));
    const key = new THREE.DirectionalLight(0xfff1de, 1.8);
    key.position.set(1.2, 1.7, 1.9);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    Object.assign(key.shadow.camera, { left: -0.7, right: 0.7, top: 0.7, bottom: -0.7, near: 1, far: 5 });
    key.shadow.bias = -0.0008;
    key.shadow.normalBias = 0.01;
    key.target.position.set(0, H / 2, 0);
    this.scene.add(key, key.target);
    const rim = new THREE.DirectionalLight(0xbfd2ff, 0.4);
    rim.position.set(-1.5, 0.8, -1.2);
    this.scene.add(rim);
  }

  // Piso de estudio: cuadrícula que se desvanece hacia el horizonte + sombra real del gabinete
  #ground() {
    const c = document.createElement('canvas');
    c.width = c.height = 1024;
    const g = c.getContext('2d');
    const cells = 40, step = 1024 / cells;
    for (let i = 0; i <= cells; i++) {
      g.strokeStyle = i % 5 === 0 ? 'rgba(255,255,255,0.16)' : 'rgba(255,255,255,0.075)';
      g.lineWidth = i % 5 === 0 ? 1.6 : 1;
      const p = Math.round(i * step) + 0.5;
      g.beginPath(); g.moveTo(p, 0); g.lineTo(p, 1024); g.stroke();
      g.beginPath(); g.moveTo(0, p); g.lineTo(1024, p); g.stroke();
    }
    g.globalCompositeOperation = 'destination-in';
    const fade = g.createRadialGradient(512, 512, 60, 512, 512, 512);
    fade.addColorStop(0, 'rgba(0,0,0,1)');
    fade.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = fade;
    g.fillRect(0, 0, 1024, 1024);
    const tex = new THREE.CanvasTexture(c);
    tex.anisotropy = 8;
    const grid = new THREE.Mesh(new THREE.PlaneGeometry(4, 4), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, toneMapped: false }));
    grid.rotation.x = -Math.PI / 2;
    grid.position.y = 0.0002;
    this.scene.add(grid);

    const shadow = new THREE.Mesh(new THREE.PlaneGeometry(4, 4), new THREE.ShadowMaterial({ opacity: 0.35 }));
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.0006;
    shadow.receiveShadow = true;
    this.scene.add(shadow);

    // Sombra de contacto suave bajo el zócalo
    const contact = new THREE.Mesh(
      new THREE.PlaneGeometry(1.0, 0.85),
      new THREE.MeshBasicMaterial({ map: this.#radialTexture('rgba(0,0,0,0.55)', 'rgba(0,0,0,0)'), transparent: true, depthWrite: false })
    );
    contact.rotation.x = -Math.PI / 2;
    contact.position.set(0, 0.0009, 0.02);
    this.scene.add(contact);
  }

  #std(color, opts = {}) {
    return new THREE.MeshStandardMaterial({ color, roughness: 0.78, metalness: 0.0, ...opts });
  }

  #box(w, h, d, mat, x, y, z, parent = this.root) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    parent.add(m);
    return m;
  }

  #group(name) {
    const g = new THREE.Group();
    this.root.add(g);
    if (EXPLODE[name]) this.parts[name] = { obj: g, off: new THREE.Vector3(...EXPLODE[name]) };
    return g;
  }

  #build() {
    const root = (this.root = new THREE.Group());
    this.scene.add(root);
    this.parts = {};

    const woodMap = this.#woodTexture();
    // Materiales de la carcasa separados para poder hacerlos translúcidos en Rayos X
    const woodShell = this.#std(COL.wood, { map: woodMap });
    const grayShell = this.#std(COL.gray, { roughness: 0.6, metalness: 0.2 });
    const gray = this.#std(COL.gray, { roughness: 0.6, metalness: 0.2 });
    const post = this.#std(COL.post, { roughness: 0.55, metalness: 0.2 });
    const black = this.#std(COL.black, { roughness: 0.5 });
    this.shellMats = [woodShell, grayShell];

    // Zócalo gris con ranura al frente (con el piso interior y sus ranuras)
    const gPlinth = this.#group('plinth');
    this.#box(W, Y_PLINTH, D, grayShell, 0, Y_PLINTH / 2, 0, gPlinth);
    this.#box(0.18, 0.016, 0.004, this.#std(0x46484c), 0, Y_PLINTH * 0.42, FRONT + 0.001, gPlinth);

    // Travesaño gris y cajón de control de MDF
    const bandH = Y_BAND - Y_CEIL;
    const gBand = this.#group('band');
    this.#box(W, bandH, D, grayShell, 0, Y_CEIL + bandH / 2, 0, gBand);
    const gDrawer = this.#group('drawer');
    this.#box(W, PANEL_H, D, woodShell, 0, Y_BAND + PANEL_H / 2, 0, gDrawer);

    // Dos indicadores rojos cuadrados y el interruptor basculante entre ellos
    const yB = Y_CEIL + bandH / 2;
    const redMat = this.#std(COL.red, { roughness: 0.45 });
    this.#box(0.03, 0.026, 0.006, redMat, 0.055, yB, FRONT + 0.003, gBand);
    this.#box(0.03, 0.026, 0.006, redMat, 0.175, yB, FRONT + 0.003, gBand);
    this.#box(0.026, 0.04, 0.004, black, 0.115, yB, FRONT + 0.002, gBand);
    const sw = this.#box(0.018, 0.03, 0.01, this.#std(0xe0413a, { emissive: 0xff3b2f, emissiveIntensity: 0.5, roughness: 0.35 }), 0.115, yB, FRONT + 0.007, gBand);
    sw.rotation.x = -0.18;

    // Postes esquineros: los del frente grises (marco), los de atrás oscuros
    const postH = Y_CEIL - Y_PLINTH, yP = Y_PLINTH + postH / 2;
    const gFrame = this.#group('frame');
    for (const sx of [-1, 1]) {
      this.#box(POST, postH, POST, gray, sx * (W / 2 - POST / 2), yP, FRONT - POST / 2, gFrame);
      this.#box(POST, postH, POST, post, sx * (W / 2 - POST / 2), yP, -FRONT + POST / 2, gFrame);
    }

    // Paredes de vidrio/acrílico: laterales y frente (la puerta de madera va atrás)
    this.glass = new THREE.MeshStandardMaterial({
      color: 0xdbe7ee, transparent: true, opacity: 0.12, roughness: 0.06, metalness: 0.1,
      side: THREE.DoubleSide, depthWrite: false,
    });
    const sideGeo = new THREE.PlaneGeometry(D - 2 * POST, postH);
    for (const [sx, name] of [[-1, 'glassL'], [1, 'glassR']]) {
      const g = new THREE.Mesh(sideGeo, this.glass);
      g.rotation.y = Math.PI / 2;
      g.position.set(sx * (W / 2 - 0.004), yP, 0);
      this.#group(name).add(g);
    }
    const front = new THREE.Mesh(new THREE.PlaneGeometry(W - 2 * POST, postH), this.glass);
    front.position.set(0, yP, FRONT - 0.004);
    this.#group('glassF').add(front);
    // Cantos finos para que el vidrio se lea contra el fondo oscuro
    this.edgeMat = new THREE.LineBasicMaterial({ color: 0xcfe0ea, transparent: true, opacity: 0.22 });
    this.edges = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(W - 0.008, postH, D - 0.008)), this.edgeMat);
    this.edges.position.y = yP;
    root.add(this.edges);

    this.#buildPanel(gDrawer, woodShell);
    this.#buildInterior(black, gPlinth);
    this.#buildFan();
    this.#buildDoor(woodShell);
    this.#buildElectronics();
    this.#buildWires();
    this.#buildAir();

    // Sombras: solo las piezas opacas
    root.traverse((o) => {
      if (o.isMesh && !o.material.transparent && o.material.visible !== false && !o.isLine) o.castShadow = true;
    });
    // La electrónica y los cables van dentro del cajón: su sombra no se ve y cuesta mucho en un celular
    for (const o of [this.parts.pcbP.obj, this.parts.pcbC.obj, this.parts.mcu.obj, this.wires, this.fanRotor]) {
      o.traverse((m) => { m.castShadow = false; });
    }
  }

  #buildPanel(gDrawer, woodShell) {
    // Frente del cajón: textura con rotulación, LCD y botones (sin LEDs: no están conectados)
    const yC = Y_BAND + PANEL_H / 2;
    this.panelMat = this.#std(0xffffff, { map: this.#panelTexture(), roughness: 0.8 });
    this.shellMats.push(this.panelMat);
    const front = new THREE.Mesh(new THREE.PlaneGeometry(W, PANEL_H), this.panelMat);
    front.position.set(0, yC, FRONT + 0.0012);
    gDrawer.add(front);

    const at = (u, v, dz = 0) => new THREE.Vector3(-W / 2 + u * W, H - v * PANEL_H, FRONT + dz);

    // LCD 16×2 azul con su propio canvas para actualizar solo el texto
    this.lcdCanvas = document.createElement('canvas');
    this.lcdCanvas.width = 512;
    this.lcdCanvas.height = 136;
    this.lcdTex = new THREE.CanvasTexture(this.lcdCanvas);
    this.lcdTex.colorSpace = THREE.SRGBColorSpace;
    this.lcdTex.anisotropy = 4;
    const lcd = new THREE.Mesh(new THREE.PlaneGeometry(0.1, 0.027), new THREE.MeshBasicMaterial({ map: this.lcdTex, toneMapped: false }));
    lcd.position.copy(at(0.2, 0.56, 0.0032));
    lcd.userData.part = 'lcd';
    gDrawer.add(lcd);
    this.setLcd('T:--.-C SP:--.-C', 'Iniciando...   ');

    // Pulsadores Set / Subir / Bajar
    const capMat = this.#std(0x222428, { roughness: 0.35, metalness: 0.3 });
    const ringMat = this.#std(0x55585e, { roughness: 0.4, metalness: 0.6 });
    for (const u of [0.47, 0.56, 0.65]) {
      const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.004, 28), ringMat);
      ring.rotation.x = Math.PI / 2;
      ring.position.copy(at(u, 0.5, 0.002));
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.0085, 0.0092, 0.01, 28), capMat);
      cap.rotation.x = Math.PI / 2;
      cap.position.copy(at(u, 0.5, 0.006));
      gDrawer.add(ring, cap);
    }
  }

  #buildInterior(black, gPlinth) {
    const yC = Y_CEIL;

    // Piso de madera clara con 4 columnas de ranuras en la mitad derecha
    const inW = W - 2 * POST, inD = D - 2 * POST;
    const floor = this.#box(inW, 0.012, inD, this.#std(COL.woodLight, { roughness: 0.85 }), 0, Y_PLINTH + 0.006, 0, gPlinth);
    floor.receiveShadow = true;
    const holeMat = new THREE.MeshBasicMaterial({ color: 0x15110d });
    const holeGeo = new THREE.CircleGeometry(0.0062, 18);
    for (let i = 0; i < 4; i++) {
      for (let j = 0; j < 5; j++) {
        const h = new THREE.Mesh(holeGeo, holeMat);
        h.rotation.x = -Math.PI / 2;
        h.scale.set(1.25, 1, 1);
        h.position.set(0.045 + i * 0.038, Y_PLINTH + 0.0125, -0.085 + j * 0.036);
        gPlinth.add(h);
      }
    }

    // Foco reflector tipo campana blanca esmerilada, colgando del centro del techo
    const lamp = new THREE.Group();
    lamp.position.set(0, yC, 0);
    this.#group('lamp').add(lamp);
    const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.003, 0.003, 0.03, 10), black);
    cord.position.y = -0.015;
    const socket = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.016, 0.026, 20), this.#std(0x2b2b2d, { roughness: 0.5 }));
    socket.position.y = -0.04;
    lamp.add(cord, socket);
    const prof = [];
    for (let i = 0; i <= 20; i++) {
      const t = i / 20;
      prof.push(new THREE.Vector2(0.016 + 0.062 * Math.pow(t, 1.6), -0.05 - 0.085 * Math.pow(t, 0.8)));
    }
    this.bellMat = new THREE.MeshStandardMaterial({
      color: 0xf3f0ea, roughness: 0.55, metalness: 0.05, side: THREE.DoubleSide,
      emissive: 0xffb860, emissiveIntensity: 0,
    });
    lamp.add(new THREE.Mesh(new THREE.LatheGeometry(prof, 48), this.bellMat));
    this.bulbMat = new THREE.MeshStandardMaterial({ color: 0xfff1d6, emissive: 0xffa44a, emissiveIntensity: 0, roughness: 0.3 });
    const bulb = new THREE.Mesh(new THREE.CircleGeometry(0.076, 40), this.bulbMat);
    bulb.rotation.x = Math.PI / 2;
    bulb.position.y = -0.134;
    lamp.add(bulb);
    this.lampLight = new THREE.PointLight(0xffa24f, 0, 0, 2);
    this.lampLight.position.y = -0.16;
    lamp.add(this.lampLight);
    this.glow = new THREE.Sprite(new THREE.SpriteMaterial({
      map: this.#radialTexture('rgba(255,196,120,0.95)', 'rgba(255,150,50,0)'),
      blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0,
    }));
    this.glow.position.y = -0.15;
    lamp.add(this.glow);
    lamp.traverse((o) => { if (o.isMesh) o.userData.part = 'lamp'; });

    // Sonda DS18B20 impermeable: cable y funda negros, a la derecha del foco
    const gProbe = this.#group('probe');
    const cableLen = 0.2;
    const px = 0.11, pz = 0.03;
    const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.0024, 0.0024, cableLen, 10), black);
    cable.position.set(px, yC - cableLen / 2, pz);
    const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.0045, 0.0045, 0.04, 16), this.#std(0x0b0b0c, { roughness: 0.35, metalness: 0.3 }));
    tip.position.set(px, yC - cableLen - 0.018, pz);
    cable.userData.part = tip.userData.part = 'probe';
    gProbe.add(cable, tip);
  }

  // Ventilador axial de 80 mm en el techo, atrás a la derecha, soplando hacia abajo
  #buildFan() {
    const g = new THREE.Group();
    g.position.set(0.15, Y_CEIL - 0.0135, -0.11);
    this.#group('fan').add(g);
    const frame = this.#std(0x1a1b1e, { roughness: 0.55 });
    const s = 0.08, t = 0.006, h = 0.025;
    for (const [w, d, x, z] of [[s, t, 0, -s / 2 + t / 2], [s, t, 0, s / 2 - t / 2], [t, s, -s / 2 + t / 2, 0], [t, s, s / 2 - t / 2, 0]]) {
      this.#box(w, h, d, frame, x, 0, z, g);
    }
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) this.#box(0.012, h, 0.012, frame, sx * 0.034, 0, sz * 0.034, g);
    this.fanRotor = new THREE.Group();
    g.add(this.fanRotor);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.02, 24), this.#std(0x222326, { roughness: 0.4 }));
    this.fanRotor.add(hub);
    const bladeMat = this.#std(0x2a2b2f, { roughness: 0.5 });
    for (let i = 0; i < 7; i++) {
      const b = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.002, 0.012), bladeMat);
      b.position.set(0.026, 0, 0);
      b.rotation.x = 0.45;
      const arm = new THREE.Group();
      arm.rotation.y = (i / 7) * Math.PI * 2;
      arm.add(b);
      this.fanRotor.add(arm);
    }
    const grill = this.#std(0x55585e, { roughness: 0.35, metalness: 0.6 });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.03, 0.0012, 6, 32), grill);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = -h / 2 - 0.001;
    g.add(ring);
    for (const r of [0, Math.PI / 2]) {
      const bar = this.#box(0.07, 0.0016, 0.0016, grill, 0, -h / 2 - 0.001, 0, g);
      bar.rotation.y = r;
    }
    g.traverse((o) => { if (o.isMesh) o.userData.part = 'fan'; });
  }

  #buildDoor(woodShell) {
    // Puerta trasera de madera maciza; bisagra en el borde izquierdo (visto de frente), abre hacia atrás
    this.doorPivot = new THREE.Group();
    this.doorPivot.position.set(-W / 2, 0, -FRONT - 0.009);
    this.#group('door').add(this.doorPivot);
    const dH = Y_CEIL - Y_PLINTH, t = 0.016;
    const door = this.#box(W, dH, t, woodShell, W / 2, Y_PLINTH + dH / 2, 0, this.doorPivot);
    door.userData.part = 'door';
  }

  // PCBs, UNO y S2 acostados en el piso del cajón de MDF
  #buildElectronics() {
    const y = Y_BAND + 0.006;
    const place = (obj, name, x, z) => {
      obj.scale.setScalar(0.001);
      obj.position.set(x, y, z);
      this.#group(name).add(obj);
      return obj;
    };
    this.boards = {
      pcbP: place(buildPcb(THREE, POWER_LAYOUT), 'pcbP', -0.12, -0.03),
      pcbC: place(buildPcb(THREE, CONTROL_LAYOUT), 'pcbC', 0.06, 0.07),
    };
    place(buildUno(THREE), 'mcu', 0.07, -0.06);
    const s2 = buildS2(THREE);
    s2.scale.setScalar(0.001);
    s2.position.set(0.19, y, -0.06);
    this.parts.mcu.obj.add(s2);
  }

  // Cableado interno: casi todo corre dentro del travesaño; se ve en Rayos X
  #buildWires() {
    this.wires = new THREE.Group();
    this.root.add(this.wires);
    const tube = (pts, color, r = 0.0022) => {
      const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)));
      const m = new THREE.Mesh(new THREE.TubeGeometry(curve, 40, r, 8, false), this.#std(color, { roughness: 0.5 }));
      this.wires.add(m);
    };
    const yc = Y_CEIL + 0.002, yb = Y_BAND + 0.012;
    tube([[-0.11, yb, 0.0], [-0.08, Y_BAND - 0.02, 0.0], [-0.02, Y_CEIL + 0.02, 0.0], [0, yc, 0]], 0x15161a);
    tube([[-0.1, yb, -0.06], [0.02, Y_BAND - 0.03, -0.1], [0.12, Y_CEIL + 0.02, -0.11], [0.15, yc - 0.004, -0.11]], 0x1f3f8a);
    tube([[0.03, yb, 0.08], [0.08, Y_BAND - 0.03, 0.05], [0.11, Y_CEIL + 0.02, 0.03], [0.11, yc, 0.03]], 0x0b0b0c, 0.0018);
    // Puente de señales control → potencia y cables al UNO / S2
    tube([[-0.065, yb + 0.006, -0.01], [-0.02, yb + 0.02, 0.03], [0.02, yb + 0.012, 0.075]], 0xd9a441, 0.0016);
    tube([[0.07, yb + 0.004, 0.04], [0.07, yb + 0.03, 0.0], [0.07, yb + 0.01, -0.04]], 0xc0392b, 0.0014);
    tube([[0.11, yb + 0.004, 0.06], [0.16, yb + 0.03, 0.0], [0.19, yb + 0.006, -0.05]], 0xe8e8e8, 0.0014);
  }

  // Partículas de aire que bajan del ventilador (solo en Rayos X con el ventilador encendido)
  #buildAir() {
    const n = 140;
    this.airPos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) this.#spawnAir(i, Math.random());
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.airPos, 3));
    this.airMat = new THREE.PointsMaterial({ color: 0x9fd2e6, size: 0.005, transparent: true, opacity: 0, depthWrite: false });
    this.air = new THREE.Points(geo, this.airMat);
    this.root.add(this.air);
  }

  #spawnAir(i, life = 0) {
    const a = this.airPos;
    a[i * 3] = 0.15 + (Math.random() - 0.5) * 0.06;
    a[i * 3 + 1] = Y_CEIL - 0.03 - life * (Y_CEIL - Y_PLINTH - 0.05);
    a[i * 3 + 2] = -0.11 + (Math.random() - 0.5) * 0.06;
  }

  /* ---------------- texturas ---------------- */

  #woodTexture() {
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    const g = c.getContext('2d');
    g.fillStyle = '#ffffff';
    g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 70; i++) {
      g.strokeStyle = `rgba(120,80,30,${0.012 + Math.random() * 0.025})`;
      g.lineWidth = 1 + Math.random() * 2;
      g.beginPath();
      const y = Math.random() * 256;
      g.moveTo(0, y);
      g.bezierCurveTo(80, y + Math.random() * 10 - 5, 170, y + Math.random() * 10 - 5, 256, y);
      g.stroke();
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    return tex;
  }

  #radialTexture(inner, outer) {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const g = c.getContext('2d');
    const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    grd.addColorStop(0, inner);
    grd.addColorStop(1, outer);
    g.fillStyle = grd;
    g.fillRect(0, 0, 128, 128);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  #panelTexture() {
    const c = document.createElement('canvas');
    c.width = 1600;
    c.height = Math.round((1600 * PANEL_H) / W);
    this.panelCanvas = c;
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    this.panelTex = tex;
    this.#drawPanel();
    document.fonts?.ready.then(() => { this.#drawPanel(); this.#drawLcd(); });
    return tex;
  }

  #drawPanel() {
    const c = this.panelCanvas, g = c.getContext('2d');
    const w = c.width, h = c.height;
    const bg = g.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#d4ab78');
    bg.addColorStop(1, '#c89d6c');
    g.fillStyle = bg;
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#2a2017';
    g.font = '700 36px Inter, system-ui, sans-serif';
    g.textAlign = 'left';
    g.fillText('INCUBADORA · control por ángulo de fase', 40, 64);
    g.font = '500 22px Inter, system-ui, sans-serif';
    g.textAlign = 'right';
    g.fillText('2 TRIAC BTA16-600B · Arduino UNO', w - 70, 62);
    g.textAlign = 'center';
    g.font = '600 22px Inter, system-ui, sans-serif';
    for (const [t, u] of [['Set', 0.47], ['Subir', 0.56], ['Bajar', 0.65]]) g.fillText(t, u * w, 0.78 * h);
    // Marco del módulo LCD (PCB verde y bisel oscuro)
    const lx = 0.2 * w, ly = 0.56 * h, lw = (0.1 / W) * w + 22, lh = (0.027 / PANEL_H) * h + 22;
    g.fillStyle = '#2d8a4c';
    g.fillRect(lx - lw / 2 - 10, ly - lh / 2 - 10, lw + 20, lh + 20);
    g.fillStyle = '#121418';
    g.fillRect(lx - lw / 2, ly - lh / 2, lw, lh);
    // Rejilla lateral de ventilación
    g.strokeStyle = 'rgba(60,40,20,0.35)';
    g.lineWidth = 4;
    for (let i = 0; i < 7; i++) {
      g.beginPath();
      g.moveTo(w - 46, 0.3 * h + i * 18);
      g.lineTo(w - 22, 0.25 * h + i * 18);
      g.stroke();
    }
    this.panelTex.needsUpdate = true;
  }

  setLcd(line1, line2) {
    const l1 = line1.padEnd(16).slice(0, 16), l2 = line2.padEnd(16).slice(0, 16);
    if (l1 === this.lcd1 && l2 === this.lcd2) return;
    this.lcd1 = l1;
    this.lcd2 = l2;
    this.#drawLcd();
  }

  #drawLcd() {
    const c = this.lcdCanvas, g = c.getContext('2d');
    const bg = g.createLinearGradient(0, 0, 0, c.height);
    bg.addColorStop(0, '#2f63ec');
    bg.addColorStop(1, '#1f4fd4');
    g.fillStyle = bg;
    g.fillRect(0, 0, c.width, c.height);
    g.fillStyle = 'rgba(255,255,255,0.05)';
    const cw = (c.width - 24) / 16;
    for (let r = 0; r < 2; r++) for (let i = 0; i < 16; i++) g.fillRect(12 + i * cw + 1, 12 + r * 58 + 2, cw - 2, 52);
    g.fillStyle = '#eaf1ff';
    g.font = '600 46px "JetBrains Mono", ui-monospace, monospace';
    g.textBaseline = 'middle';
    g.textAlign = 'center';
    [this.lcd1 || '', this.lcd2 || ''].forEach((line, r) => {
      for (let i = 0; i < 16; i++) g.fillText(line[i] || ' ', 12 + i * cw + cw / 2, 40 + r * 58);
    });
    this.lcdTex.needsUpdate = true;
  }

  /* ---------------- estado ---------------- */

  /** frac: potencia real del foco 0–1; fan 0/1; door (simulación). green/red/blink se ignoran: no hay LEDs. */
  update(s) { Object.assign(this.state, s); }

  /** Pantalla completa: navegación libre y herramientas; al salir vuelve todo a la vista normal. */
  setFull(on) {
    this.full = on;
    this.setNavMode(on ? 'full' : 'normal');
    this.#applyExplode();
    if (!on) {
      this.setMode('maqueta');
      this.setExplode(0, true);
      this.setSolid(false);
      this.doorOpen = false;
      this.tween = null;
      this.userMoved = false;
      this.#placeHome();
    }
  }

  /** 'maqueta' | 'xray' | 'pcbP' | 'pcbC' */
  setMode(m) {
    const prev = this.mode;
    this.mode = m;
    this.select(null);
    if (m !== 'maqueta') this.doorOpen = false;
    this.#applyExplode();
    if (BOARDS.has(m)) this.#focusBoard(m, 0.8);
    else if (BOARDS.has(prev)) this.#frameExplode(0.8, true);
  }

  setSolid(on) { this.solid = on; }

  /** k: 0–1. instant = sin animación. */
  setExplode(k, instant = false) {
    this.explodeGoal = Math.max(0, Math.min(1, k));
    if (instant || this.reduceMotion) { this.explode = this.explodeGoal; this.#applyExplode(); }
    if (BOARDS.has(this.mode)) this.#focusBoard(this.mode, 0.35);
    else this.#frameExplode(instant ? 0.01 : 0.45);
  }

  // Aleja la cámara y sube el centro para que entren las piezas separadas.
  // fromHome: usa el ángulo inicial (al volver de una PCB o con doble clic); si no, mantiene el actual.
  #frameExplode(dur, fromHome = false) {
    const k = this.explodeGoal;
    const tgt = this.target.clone().add(new THREE.Vector3(0, 0.18 * k, 0));
    const from = fromHome ? this.#homePos() : this.camera.position;
    const dir = from.clone().sub(fromHome ? this.target : this.controls.target).normalize();
    this.#tweenTo(tgt.clone().addScaledVector(dir, this.radius * (1 + 0.7 * k)), tgt, dur);
  }

  /** Resalta un componente (o nada con null). */
  select(id) {
    this.selected = id;
    this.selObjs = id ? this.#objectsFor(id) : [];
    this.selHelper.visible = this.selObjs.length > 0;
  }

  /** Posición en pantalla (px CSS, relativa al canvas) del centro de un componente. */
  anchorOf(id = this.selected) {
    const objs = id === this.selected ? this.selObjs : this.#objectsFor(id);
    if (!objs?.length) return null;
    const box = this.#boxOf(objs);
    const p = box.getCenter(new THREE.Vector3()).project(this.camera);
    const r = this.canvas.getBoundingClientRect();
    const visible = p.z < 1 && Math.abs(p.x) <= 1.05 && Math.abs(p.y) <= 1.05;
    return { x: (p.x + 1) / 2 * r.width, y: (1 - p.y) / 2 * r.height, visible };
  }

  /* ---------------- cámara e interacción ---------------- */

  #controls() {
    const c = (this.controls = new OrbitControls(this.camera, this.canvas));
    c.target.copy(this.target);
    c.enableDamping = true;
    c.dampingFactor = 0.08;
    c.rotateSpeed = 0.7;
    c.zoomSpeed = 0.8;
    c.maxPolarAngle = Math.PI / 2 - 0.03;
    c.addEventListener('start', () => { this.userMoved = true; this.tween = null; });

    this.blockWheel = (e) => e.stopPropagation();
    this.setNavMode('normal');

    // Resaltado del componente elegido
    this.selBox = new THREE.Box3();
    this.selHelper = new THREE.Box3Helper(this.selBox, 0xe8c574);
    this.selHelper.material.depthTest = false;
    this.selHelper.material.transparent = true;
    this.selHelper.material.opacity = 0.9;
    this.selHelper.renderOrder = 10;
    this.selHelper.visible = false;
    this.scene.add(this.selHelper);

    // Tocar sin arrastrar = elegir un componente (solo en pantalla completa)
    let down = null;
    this.canvas.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY }; });
    this.canvas.addEventListener('pointerup', (e) => {
      if (!down || !this.full) return;
      const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y);
      down = null;
      if (moved > 5) return;
      const id = this.#pick(e);
      if (id === 'door' && this.mode === 'maqueta') this.doorOpen = !this.doorOpen;
      const next = id && id === this.selected && id !== 'door' ? null : id;
      this.select(next);
      this.onPick?.(next);
    });
    this.canvas.addEventListener('dblclick', () => {
      if (BOARDS.has(this.mode)) this.#focusBoard(this.mode, 0.6);
      else this.#frameExplode(0.6, true);
    });
  }

  /** 'normal': girar libre + pellizco (la rueda baja la página); 'full': girar, zoom y desplazar. */
  setNavMode(mode) {
    const c = this.controls, full = mode === 'full';
    c.enablePan = full;
    c.enableZoom = true;
    this.canvas.style.touchAction = full ? 'none' : 'pan-y';
    const host = this.canvas.parentElement;
    host.removeEventListener('wheel', this.blockWheel, { capture: true });
    if (!full) host.addEventListener('wheel', this.blockWheel, { capture: true });
    this.#limits();
  }

  #limits() {
    const c = this.controls, r = this.radius || 2;
    c.minDistance = this.full ? 0.12 : r * 0.55;
    c.maxDistance = this.full ? r * 2.2 : r * 1.5;
  }

  #homePos() {
    const r = this.radius, cp = Math.cos(PITCH0);
    return new THREE.Vector3(
      this.target.x + r * cp * Math.sin(YAW0),
      this.target.y + r * Math.sin(PITCH0),
      this.target.z + r * cp * Math.cos(YAW0)
    );
  }

  #placeHome() {
    this.camera.position.copy(this.#homePos());
    this.controls.target.copy(this.target);
    this.controls.update();
  }

  #tweenTo(pos, tgt, dur) {
    if (this.reduceMotion) dur = 0.01;
    this.tween = { p0: this.camera.position.clone(), t0: this.controls.target.clone(), p1: pos, t1: tgt, k: 0, dur, start: performance.now() };
  }

  #focusBoard(id, dur) {
    const board = this.boards[id];
    // Centro de la placa con la explosión final (no la actual, que todavía se está moviendo)
    const center = board.position.clone().addScaledVector(this.parts[id].off, this.explodeGoal);
    center.y += 0.008;
    const tv = Math.tan(THREE.MathUtils.degToRad(this.camera.fov) / 2);
    const dist = Math.max(0.062 / (tv * this.camera.aspect), 0.07 / tv);
    const dir = new THREE.Vector3(0, Math.sin(THREE.MathUtils.degToRad(55)), Math.cos(THREE.MathUtils.degToRad(55)));
    this.#tweenTo(center.clone().addScaledVector(dir, dist), center, dur);
  }

  #pick(e) {
    const r = this.canvas.getBoundingClientRect();
    const ndc = new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    const ray = new THREE.Raycaster();
    ray.setFromCamera(ndc, this.camera);
    const hits = ray.intersectObject(this.root, true);
    for (const h of hits) {
      const o = h.object;
      if (!o.isMesh || !this.#shown(o)) continue;
      const m = o.material;
      const part = this.#partOf(o);
      if (m.transparent && m.opacity < 0.3 && !o.userData.hitOnly) continue; // vidrio o carcasa en Rayos X
      if (!part) return null; // algo opaco tapa la vista
      return part;
    }
    return null;
  }

  #shown(o) {
    for (let p = o; p; p = p.parent) if (!p.visible) return false;
    return true;
  }

  // En Maqueta / Rayos X una PCB se elige completa; en su vista, por componente
  #partOf(o) {
    let part = null, board = null;
    for (let p = o; p; p = p.parent) {
      if (!part && p.userData.part) part = p.userData.part;
      if (p.userData.board) board = p.userData.board;
    }
    if (board && !BOARDS.has(this.mode)) return board;
    return part;
  }

  #objectsFor(id) {
    if (BOARDS.has(id) && !BOARDS.has(this.mode)) return [this.boards[id]];
    const out = [];
    this.root.traverse((o) => { if (o.isMesh && o.userData.part === id) out.push(o); });
    return out;
  }

  #boxOf(objs) {
    const box = new THREE.Box3(), tmp = new THREE.Box3();
    box.makeEmpty();
    for (const o of objs) box.union(tmp.setFromObject(o));
    return box;
  }

  #index() {
    // Mallas de la carcasa que se vuelven translúcidas juntas
    this.shellMeshes = [];
    this.root.traverse((o) => { if (o.isMesh && this.shellMats.includes(o.material)) this.shellMeshes.push(o); });
  }

  #resize() {
    const box = this.canvas.parentElement.getBoundingClientRect();
    const w = Math.max(1, box.width), h = Math.max(1, box.height);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    // Encuadre: el gabinete llena el alto del escenario; en pantallas angostas manda el ancho
    // (con espacio para la puerta abierta).
    const tv = Math.tan(THREE.MathUtils.degToRad(this.camera.fov) / 2);
    const th = tv * this.camera.aspect;
    this.radius = Math.max((H / 2 + 0.085) / tv, 0.46 / th) + D / 2;
    this.#limits();
    if (BOARDS.has(this.mode)) { if (!this.tween) this.#focusBoard(this.mode, 0.01); } // p. ej. al girar el celular
    else if (!this.userMoved && !this.tween) this.#placeHome();
  }

  /* ---------------- animación ---------------- */

  #applyExplode() {
    const k = this.explode;
    for (const { obj, off } of Object.values(this.parts)) obj.position.copy(off).multiplyScalar(k);
    // En la vista de una PCB solo queda esa placa: el resto se oculta para que nada la tape
    const iso = BOARDS.has(this.mode) ? this.mode : null;
    // La electrónica solo se dibuja cuando se puede ver (dentro del cajón opaco es puro costo)
    const elec = this.full && (this.mode !== 'maqueta' || this.explode > 0.001 || this.explodeGoal > 0);
    for (const [name, { obj }] of Object.entries(this.parts)) {
      obj.visible = iso ? name === iso : ELECTRONICS.has(name) ? elec : true;
    }
    this.wires.visible = this.full && this.mode === 'xray' && k < 0.02;
    this.edges.visible = k < 0.02 && !iso;
  }

  #setAlpha(mat, a) {
    mat.opacity = a;
    const t = a < 0.995;
    if (mat.transparent !== t) {
      mat.transparent = t;
      mat.depthWrite = !t;
      mat.needsUpdate = true;
    }
  }

  #frame() {
    const dt = Math.min(this.clock.getDelta(), 0.1);
    if (!this.visible || document.hidden) return;
    const s = this.state, ease = (r) => 1 - Math.exp(-dt * r);

    // Cámara: transición suave hacia una PCB o de vuelta
    if (this.tween) {
      const tw = this.tween;
      tw.k = Math.min(1, (performance.now() - tw.start) / (tw.dur * 1000)); // reloj real: termina a tiempo aunque el equipo vaya lento
      const e = tw.k < 0.5 ? 2 * tw.k * tw.k : 1 - Math.pow(-2 * tw.k + 2, 2) / 2;
      this.camera.position.lerpVectors(tw.p0, tw.p1, e);
      this.controls.target.lerpVectors(tw.t0, tw.t1, e);
      if (tw.k >= 1) this.tween = null;
    }

    // Vista explosionada
    if (Math.abs(this.explodeGoal - this.explode) > 1e-4) {
      this.explode += (this.explodeGoal - this.explode) * ease(7);
      if (Math.abs(this.explodeGoal - this.explode) < 1e-3) this.explode = this.explodeGoal;
      this.#applyExplode();
    }

    // Carcasa y vidrio según el modo
    const inside = this.mode !== 'maqueta';
    const shellGoal = this.full && this.mode === 'xray' ? 0.18 : 1;
    const glassGoal = this.solid && !inside ? 0.85 : inside ? 0.05 : 0.12;
    this.shellA += (shellGoal - this.shellA) * ease(6);
    this.glassA += (glassGoal - this.glassA) * ease(6);
    for (const m of this.shellMats) this.#setAlpha(m, this.shellA > 0.99 ? 1 : this.shellA);
    for (const o of this.shellMeshes) o.castShadow = this.shellA > 0.99;
    this.glass.opacity = this.glassA;
    this.glass.roughness = this.solid && !inside ? 0.6 : 0.06;
    this.edgeMat.opacity = 0.22 * Math.min(1, this.glassA / 0.12);

    // Puerta trasera: gira ≈ 105° hacia atrás con amortiguación suave
    const goal = s.door || this.doorOpen ? 1.83 : 0;
    this.doorAngle = this.reduceMotion ? goal : this.doorAngle + (goal - this.doorAngle) * ease(4);
    this.doorPivot.rotation.y = this.doorAngle;

    // Foco: resplandor dorado proporcional a la potencia real entregada
    const f = Math.max(0, Math.min(1, s.frac));
    this.lampLevel = (this.lampLevel ?? f) + (f - (this.lampLevel ?? f)) * ease(3);
    const L = this.lampLevel;
    this.bulbMat.emissiveIntensity = 0.05 + L * 3.4;
    this.bellMat.emissiveIntensity = L * 0.35;
    this.lampLight.intensity = L * 0.32;
    this.glow.material.opacity = Math.min(1, L * 1.3);
    const gs = 0.2 + L * 0.42;
    this.glow.scale.set(gs, gs, 1);

    // Ventilador y aire
    this.fanSpeed = (this.fanSpeed ?? 0) + ((s.fan ? 1 : 0) - (this.fanSpeed ?? 0)) * ease(1.5);
    this.fanRotor.rotation.y += dt * this.fanSpeed * (this.reduceMotion ? 4 : 28);
    const airGoal = this.full && this.mode === 'xray' && s.fan && this.explode < 0.05 ? 0.75 : 0;
    this.airMat.opacity += (airGoal - this.airMat.opacity) * ease(4);
    this.air.visible = this.airMat.opacity > 0.01;
    if (this.air.visible) {
      const a = this.airPos, n = a.length / 3;
      for (let i = 0; i < n; i++) {
        const y = a[i * 3 + 1];
        a[i * 3 + 1] -= dt * (0.09 + (i % 5) * 0.012);
        a[i * 3] += (0 - a[i * 3]) * dt * 0.35 + Math.sin(y * 30 + i) * dt * 0.01;
        a[i * 3 + 2] += (0.02 - a[i * 3 + 2]) * dt * 0.3;
        if (a[i * 3 + 1] < Y_PLINTH + 0.02) this.#spawnAir(i);
      }
      this.air.geometry.attributes.position.needsUpdate = true;
    }

    // Resaltado
    if (this.selHelper.visible) this.selBox.copy(this.#boxOf(this.selObjs)).expandByScalar(0.002);

    this.controls.update();
    this.renderer.render(this.scene, this.camera);
    this.onFrame?.();
  }
}
