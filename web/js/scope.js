// Osciloscopio de 4 canales sobre canvas 2D, 60 FPS mientras la vista está abierta.
// CH1 red 120 V / 60 Hz · CH2 cruce por cero (PC817) · CH3 compuerta (MOC3021 → BTA16) · CH4 tensión en el foco.
import { CFG } from './config.js';

const HALF = CFG.HALF_CYCLE_MS;           // 8.33 ms
const PERIOD = 2 * HALF;                  // 16.67 ms
const DIV_X = 10, DIV_Y = 8;
const ZC_HALF_W = 0.25;                   // ms a cada lado del cruce por cero
const GATE_W = 0.3;                       // ms de pulso de compuerta
const MONO = '600 11px "JetBrains Mono", ui-monospace, monospace';

const css = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
const mod = (a, n) => ((a % n) + n) % n;

export class OscScope {
  constructor(canvas) {
    this.canvas = canvas;
    this.ch = { 1: true, 2: true, 3: true, 4: true };
    this.tb = 2;                 // ms/div
    this.running = true;
    this.target = { on: false, delayMs: HALF };
    this.shown = { on: false, delayMs: HALF }; // lo que se dibuja (sigue al objetivo con suavizado)
    this.raf = 0;
    this.last = 0;
  }

  /** Recibe el disparo actual (firingFor). Con STOP la pantalla queda congelada. */
  set(fire) {
    this.target = { on: fire.on, delayMs: fire.on ? fire.delayMs : HALF };
  }

  setRunning(run) { this.running = run; }
  setTimebase(msPerDiv) { this.tb = msPerDiv; }
  toggle(n) { this.ch[n] = !this.ch[n]; return this.ch[n]; }

  start() {
    if (this.raf) return;
    this.colors = { c1: css('--ch1'), c2: css('--ch2'), c3: css('--ch3'), c4: css('--ch4'), muted: css('--muted'), bad: css('--bad') };
    this.last = performance.now();
    const loop = (now) => {
      const dt = Math.min((now - this.last) / 1000, 0.1);
      this.last = now;
      if (this.running) {
        const k = 1 - Math.exp(-dt * 8);
        this.shown.on = this.target.on;
        this.shown.delayMs += (this.target.delayMs - this.shown.delayMs) * k;
      }
      this.draw();
      this.raf = requestAnimationFrame(loop);
    };
    this.raf = requestAnimationFrame(loop);
  }

  stop() {
    cancelAnimationFrame(this.raf);
    this.raf = 0;
  }

  draw() {
    const c = this.canvas;
    const dpr = Math.min(devicePixelRatio || 1, 2);
    const w = c.clientWidth, h = c.clientHeight;
    if (!w || !h) return;
    if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) {
      c.width = Math.round(w * dpr);
      c.height = Math.round(h * dpr);
    }
    const g = c.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, w, h);
    const C = this.colors;
    const dx = w / DIV_X, dy = h / DIV_Y;
    const px = (v) => Math.round(v) + 0.5;

    // Retícula: divisiones, ejes centrales y subdivisiones de 1/5
    g.lineWidth = 1;
    g.strokeStyle = 'rgba(255,255,255,0.06)';
    g.beginPath();
    for (let i = 1; i < DIV_X; i++) { g.moveTo(px(i * dx), 0); g.lineTo(px(i * dx), h); }
    for (let j = 1; j < DIV_Y; j++) { g.moveTo(0, px(j * dy)); g.lineTo(w, px(j * dy)); }
    g.stroke();
    g.strokeStyle = 'rgba(255,255,255,0.16)';
    g.beginPath();
    const cx = px(w / 2), cy = px(h / 2);
    g.moveTo(cx, 0); g.lineTo(cx, h);
    g.moveTo(0, cy); g.lineTo(w, cy);
    for (let i = 1; i < DIV_X * 5; i++) { const x = px((i * dx) / 5); g.moveTo(x, cy - 3); g.lineTo(x, cy + 3); }
    for (let j = 1; j < DIV_Y * 5; j++) { const y = px((j * dy) / 5); g.moveTo(cx - 3, y); g.lineTo(cx + 3, y); }
    g.stroke();

    // Tiempo: disparo del osciloscopio en el cruce por cero de subida, 0.5 div a la derecha del borde
    const span = DIV_X * this.tb;
    const t0 = -0.5 * this.tb;
    const tAt = (x) => t0 + (x / w) * span;
    const s = this.shown;
    const vN = (ms) => Math.sin((2 * Math.PI * ms) / PERIOD);
    const conducts = (ms) => s.on && mod(ms, HALF) >= s.delayMs;

    const yMid = dy * 2.9, amp = dy * 2.5;          // ±170 Vp = 2.5 div
    const yGate = dy * 6.5, yZc = dy * 7.6, hi = dy * 0.65;

    const N = Math.ceil(w * 2);
    const trace = (color, lw, fy, glow) => {
      g.strokeStyle = color;
      g.lineWidth = lw;
      g.lineJoin = 'round';
      g.shadowColor = color;
      g.shadowBlur = glow;
      g.beginPath();
      for (let i = 0; i <= N; i++) {
        const x = (i / N) * w;
        const y = fy(tAt(x));
        i ? g.lineTo(x, y) : g.moveTo(x, y);
      }
      g.stroke();
      g.shadowBlur = 0;
    };

    if (this.ch[1]) trace(C.c1 + '8c', 1.2, (ms) => yMid - vN(ms) * amp, 0);
    if (this.ch[4]) trace(C.c4, 2, (ms) => yMid - (conducts(ms) ? vN(ms) : 0) * amp, 6);
    if (this.ch[3]) trace(C.c3, 1.6, (ms) => {
      const m = mod(ms, HALF);
      return yGate - (s.on && m >= s.delayMs && m < s.delayMs + GATE_W ? hi : 0);
    }, 4);
    if (this.ch[2]) trace(C.c2, 1.6, (ms) => {
      const m = mod(ms, HALF);
      return yZc - (m < ZC_HALF_W || m > HALF - ZC_HALF_W ? hi : 0);
    }, 4);

    // Marcadores de referencia de cada canal en el borde izquierdo
    g.font = MONO;
    g.textBaseline = 'middle';
    const marker = (n, y, color) => {
      if (!this.ch[n]) return;
      g.fillStyle = color;
      g.beginPath(); g.moveTo(0, y - 6); g.lineTo(9, y); g.lineTo(0, y + 6); g.fill();
    };
    marker(1, yMid, C.c1); marker(3, yGate, C.c3); marker(2, yZc, C.c2);

    // Marca de disparo (trigger) arriba
    const xT = (-t0 / span) * w;
    g.fillStyle = C.muted;
    g.beginPath(); g.moveTo(xT - 5, 0); g.lineTo(xT + 5, 0); g.lineTo(xT, 7); g.fill();

    // Nombre de cada canal junto a su traza: analógicos arriba, digitales sobre su línea base
    g.textAlign = 'left';
    const label = (n, color, text, y) => {
      if (!this.ch[n]) return;
      g.fillStyle = 'rgba(5,5,5,0.8)';
      g.fillRect(10, y - 8, g.measureText(text).width + 8, 16);
      g.fillStyle = color;
      g.fillText(text, 14, y);
    };
    label(1, C.c1, 'CH1 Red 120 V · ±170 Vp', 16);
    label(4, C.c4, 'CH4 Voltaje en el foco', 32);
    label(3, C.c3, 'CH3 Gate TRIAC', yGate - hi - 10);
    label(2, C.c2, 'CH2 Cruce por cero', yZc - hi - 10);
    g.textAlign = 'right';
    g.fillStyle = C.muted;
    g.fillText(`${this.tb} ms/div`, w - 10, h - 12);
    if (!this.running) { g.fillStyle = C.bad; g.fillText('STOP', w - 10, 16); }
  }
}
