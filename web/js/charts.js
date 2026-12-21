// Gráficas en canvas 2D, sin librerías (todo debe caber y funcionar sin internet en la S2 Mini).
import { CFG, fmt1 } from './config.js';

const css = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
const palette = () => ({
  fg: css('--fg'), muted: css('--muted'), dim: css('--dim'), grid: css('--grid'),
  accent: css('--accent'), fan: css('--fan'), bad: css('--bad'), card: css('--card'),
});
const MONO = '11px "JetBrains Mono", ui-monospace, monospace';

function setupCanvas(canvas) {
  const dpr = Math.min(devicePixelRatio || 1, 2);
  const r = canvas.getBoundingClientRect();
  const w = Math.max(1, r.width), h = Math.max(1, r.height);
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
  }
  const g = canvas.getContext('2d');
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, w, h);
  return { g, w, h };
}

const withAlpha = (hex, a) => {
  const n = parseInt(hex.replace('#', ''), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
};

/* ------------------------------------------------------------------ */
/* Tendencia: temperatura arriba, potencia abajo, mismo eje de tiempo  */
/* ------------------------------------------------------------------ */
export class TrendChart {
  constructor(canvas, tooltip, timeLabel) {
    this.canvas = canvas;
    this.tip = tooltip;
    this.timeLabel = timeLabel;
    this.windowSec = 600;
    this.data = [];
    this.now = 0;
    this.hoverX = null;
    this.pending = false;
    new ResizeObserver(() => this.draw()).observe(canvas);
    canvas.addEventListener('pointermove', (e) => {
      const r = canvas.getBoundingClientRect();
      this.hoverX = e.clientX - r.left;
      this.draw();
    });
    canvas.addEventListener('pointerleave', () => { this.hoverX = null; this.tip.hidden = true; this.draw(); });
  }

  setWindow(sec) { this.windowSec = sec; this.draw(); }

  setData(history, now) {
    this.data = history;
    this.now = now;
    if (this.pending) return;
    this.pending = true;
    requestAnimationFrame(() => { this.pending = false; this.draw(); });
  }

  draw() {
    const { g, w, h } = setupCanvas(this.canvas);
    const P = palette();
    const L = 44, R = 14, T = 22, B = 24, GAP = 30, FAN_H = 5;
    const plotW = w - L - R;
    const avail = h - T - B - GAP - FAN_H - 8;
    const h1 = Math.round(avail * 0.64), h2 = avail - h1;
    const y1 = T, y2 = T + h1 + GAP, yFan = y2 + h2 + 6;
    const t0 = this.now - this.windowSec;
    const pts = this.data.filter((d) => d.ts >= t0 - 2);
    const X = (ts) => L + ((ts - t0) / this.windowSec) * plotW;

    // Escala de temperatura
    let lo = Infinity, hi = -Infinity;
    for (const d of pts) {
      if (Number.isFinite(d.t)) { lo = Math.min(lo, d.t); hi = Math.max(hi, d.t); }
      lo = Math.min(lo, d.sp - 1); hi = Math.max(hi, d.sp + 1);
    }
    if (!Number.isFinite(lo)) { lo = 25; hi = 40; }
    lo = Math.floor(lo); hi = Math.ceil(hi);
    if (hi - lo < 3) hi = lo + 3;
    const step = hi - lo > 8 ? 2 : 1;
    lo = Math.floor(lo / step) * step;
    const Y1 = (v) => y1 + h1 - ((v - lo) / (hi - lo)) * h1;
    const Y2 = (v) => y2 + h2 - (v / 100) * h2;

    g.font = MONO;
    g.textBaseline = 'middle';

    // Títulos de panel
    g.fillStyle = P.muted;
    g.textAlign = 'left';
    g.fillText('°C', 8, y1 - 12);
    g.fillText('Potencia %', L, y2 - 13);

    // Rejilla y etiquetas del panel de temperatura
    g.lineWidth = 1;
    for (let v = lo; v <= hi + 1e-9; v += step) {
      const y = Math.round(Y1(v)) + 0.5;
      g.strokeStyle = P.grid;
      g.beginPath(); g.moveTo(L, y); g.lineTo(L + plotW, y); g.stroke();
      g.fillStyle = P.muted;
      g.textAlign = 'right';
      g.fillText(String(v), L - 8, y);
    }
    for (const v of [0, 50, 100]) {
      const y = Math.round(Y2(v)) + 0.5;
      g.strokeStyle = P.grid;
      g.beginPath(); g.moveTo(L, y); g.lineTo(L + plotW, y); g.stroke();
      g.fillStyle = P.muted;
      g.textAlign = 'right';
      g.fillText(String(v), L - 8, y);
    }

    // Eje de tiempo
    g.textAlign = 'center';
    const ticks = plotW < 340 ? 2 : plotW < 560 ? 3 : 5;
    for (let i = 0; i <= ticks; i++) {
      const ts = t0 + (i / ticks) * this.windowSec;
      const x = X(ts);
      const ago = this.now - ts;
      const txt = this.windowSec >= 300 ? `−${Math.round(ago / 60)} min` : `−${Math.round(ago)} s`;
      g.fillStyle = P.muted;
      g.textAlign = i === 0 ? 'left' : i === ticks ? 'right' : 'center';
      g.fillText(i === ticks ? 'ahora' : txt, x, h - 10);
    }

    if (pts.length < 2) {
      g.fillStyle = P.muted;
      g.textAlign = 'center';
      g.fillText('Esperando tramas del Arduino…', L + plotW / 2, y1 + h1 / 2);
      return;
    }

    g.save();
    g.beginPath();
    g.rect(L, 0, plotW, h);
    g.clip();

    // Periodos con alarma
    g.fillStyle = withAlpha(P.bad, 0.1);
    this.#runs(pts, (d) => d.a !== 0, (a, b) => g.fillRect(X(a), y1, Math.max(2, X(b) - X(a)), h1));

    // Set point (referencia, gris punteado, escalonado)
    g.setLineDash([5, 4]);
    g.strokeStyle = P.muted;
    g.lineWidth = 1.5;
    g.beginPath();
    pts.forEach((d, i) => {
      const x = X(d.ts), y = Y1(d.sp);
      if (!i) g.moveTo(x, y); else { g.lineTo(x, Y1(pts[i - 1].sp)); g.lineTo(x, y); }
    });
    g.stroke();
    g.setLineDash([]);

    // Temperatura: área suave + línea de 2 px
    const tPts = pts.filter((d) => Number.isFinite(d.t));
    if (tPts.length > 1) {
      const grd = g.createLinearGradient(0, y1, 0, y1 + h1);
      grd.addColorStop(0, withAlpha(P.accent, 0.16));
      grd.addColorStop(1, withAlpha(P.accent, 0));
      g.fillStyle = grd;
      g.beginPath();
      tPts.forEach((d, i) => (i ? g.lineTo(X(d.ts), Y1(d.t)) : g.moveTo(X(d.ts), Y1(d.t))));
      g.lineTo(X(tPts.at(-1).ts), y1 + h1);
      g.lineTo(X(tPts[0].ts), y1 + h1);
      g.fill();
      g.strokeStyle = P.accent;
      g.lineWidth = 2;
      g.lineJoin = 'round';
      g.beginPath();
      tPts.forEach((d, i) => (i ? g.lineTo(X(d.ts), Y1(d.t)) : g.moveTo(X(d.ts), Y1(d.t))));
      g.stroke();
    }

    // Potencia del foco
    const grd2 = g.createLinearGradient(0, y2, 0, y2 + h2);
    grd2.addColorStop(0, withAlpha(P.accent, 0.32));
    grd2.addColorStop(1, withAlpha(P.accent, 0.04));
    g.fillStyle = grd2;
    g.beginPath();
    g.moveTo(X(pts[0].ts), Y2(0));
    pts.forEach((d) => g.lineTo(X(d.ts), Y2(d.f)));
    g.lineTo(X(pts.at(-1).ts), Y2(0));
    g.fill();
    g.strokeStyle = P.accent;
    g.lineWidth = 1.5;
    g.beginPath();
    pts.forEach((d, i) => (i ? g.lineTo(X(d.ts), Y2(d.f)) : g.moveTo(X(d.ts), Y2(d.f))));
    g.stroke();

    // Franja del ventilador
    g.fillStyle = withAlpha(P.dim, 0.35);
    g.fillRect(L, yFan, plotW, FAN_H);
    g.fillStyle = P.fan;
    this.#runs(pts, (d) => d.v === 1, (a, b) => g.fillRect(X(a), yFan, Math.max(2, X(b) - X(a)), FAN_H));
    g.restore();

    // Punto final con anillo del color de la tarjeta
    const last = pts.at(-1);
    if (Number.isFinite(last.t)) this.#dot(g, X(last.ts), Y1(last.t), P);
    this.#dot(g, X(last.ts), Y2(last.f), P);

    // Hover: cruz + tooltip
    if (this.hoverX !== null && this.hoverX >= L && this.hoverX <= L + plotW) {
      const ts = t0 + ((this.hoverX - L) / plotW) * this.windowSec;
      let best = pts[0];
      for (const d of pts) if (Math.abs(d.ts - ts) < Math.abs(best.ts - ts)) best = d;
      const x = X(best.ts);
      g.strokeStyle = withAlpha(P.fg, 0.35);
      g.lineWidth = 1;
      g.beginPath(); g.moveTo(x + 0.5, y1); g.lineTo(x + 0.5, yFan + FAN_H); g.stroke();
      if (Number.isFinite(best.t)) this.#dot(g, x, Y1(best.t), P);
      this.#dot(g, x, Y2(best.f), P);
      this.tip.hidden = false;
      this.tip.innerHTML =
        `<span class="tt-time">${this.timeLabel(best.ts)}</span>` +
        `<span><i class="sw sw-t"></i>Temperatura <b>${fmt1(best.t)} °C</b></span>` +
        `<span><i class="sw sw-sp"></i>Set point <b>${fmt1(best.sp)} °C</b></span>` +
        `<span><i class="sw sw-p"></i>Potencia <b>${best.f} %</b></span>` +
        `<span><i class="sw sw-fan"></i>Ventilador <b>${best.v ? 'ON' : 'OFF'}</b></span>`;
      const tw = this.tip.offsetWidth;
      let left = x + 12;
      if (left + tw > w) left = x - tw - 12;
      this.tip.style.left = `${Math.max(0, left)}px`;
      this.tip.style.top = `${y1 + 4}px`;
    }
  }

  #runs(pts, pred, paint) {
    let start = null;
    pts.forEach((d, i) => {
      if (pred(d) && start === null) start = d.ts;
      const endHere = start !== null && (!pred(d) || i === pts.length - 1);
      if (endHere) { paint(start, d.ts); start = null; }
    });
  }

  #dot(g, x, y, P) {
    g.fillStyle = P.card;
    g.beginPath(); g.arc(x, y, 6, 0, Math.PI * 2); g.fill();
    g.fillStyle = P.accent;
    g.beginPath(); g.arc(x, y, 4, 0, Math.PI * 2); g.fill();
  }
}

/* ------------------------------------------------------------------ */
/* Osciloscopio: tensión sobre el foco con disparo por ángulo de fase  */
/* ------------------------------------------------------------------ */
export class WaveChart {
  constructor(canvas) {
    this.canvas = canvas;
    this.firing = { on: false };
    new ResizeObserver(() => this.draw()).observe(canvas);
  }

  set(firing) {
    const prev = this.firing;
    this.firing = firing;
    if (prev.on !== firing.on || Math.abs((prev.delayMs ?? 0) - (firing.delayMs ?? 0)) > 0.01) this.draw();
  }

  draw() {
    const { g, w, h } = setupCanvas(this.canvas);
    const P = palette();
    const L = 46, R = 12, T = 14, B = 14;
    const pw = w - L - R, ph = h - T - B;
    const PERIOD = 2 * CFG.HALF_CYCLE_MS;
    const VPK = CFG.V_RMS * Math.SQRT2;
    const X = (ms) => L + (ms / PERIOD) * pw;
    const Y = (v) => T + ph / 2 - (v / (VPK * 1.12)) * (ph / 2);
    const vAt = (ms) => VPK * Math.sin((2 * Math.PI * ms) / PERIOD);
    const f = this.firing;

    g.font = MONO;
    g.textBaseline = 'middle';
    g.lineWidth = 1;

    for (const v of [VPK, 0, -VPK]) {
      const y = Math.round(Y(v)) + 0.5;
      g.strokeStyle = v === 0 ? withAlpha(P.fg, 0.16) : P.grid;
      g.beginPath(); g.moveTo(L, y); g.lineTo(L + pw, y); g.stroke();
      g.fillStyle = P.muted;
      g.textAlign = 'right';
      g.fillText(v === 0 ? '0 V' : `${v > 0 ? '+' : '−'}${Math.round(Math.abs(v))}`, L - 8, y);
    }

    // Red de 120 V: referencia punteada
    g.setLineDash([3, 4]);
    g.strokeStyle = P.dim;
    g.lineWidth = 1.2;
    g.beginPath();
    for (let i = 0; i <= 200; i++) {
      const ms = (i / 200) * PERIOD;
      i ? g.lineTo(X(ms), Y(vAt(ms))) : g.moveTo(X(ms), Y(vAt(ms)));
    }
    g.stroke();
    g.setLineDash([]);

    // Tensión sobre el foco: cero hasta el disparo, luego sigue a la red
    const conduct = (ms) => {
      if (!f.on) return false;
      const m = ms % CFG.HALF_CYCLE_MS;
      return m >= f.delayMs;
    };
    if (f.on) {
      g.fillStyle = withAlpha(P.accent, 0.22);
      for (const base of [0, CFG.HALF_CYCLE_MS]) {
        g.beginPath();
        g.moveTo(X(base + f.delayMs), Y(0));
        for (let i = 0; i <= 80; i++) {
          const ms = base + f.delayMs + (i / 80) * (CFG.HALF_CYCLE_MS - f.delayMs);
          g.lineTo(X(ms), Y(vAt(ms)));
        }
        g.lineTo(X(base + CFG.HALF_CYCLE_MS), Y(0));
        g.fill();
      }
    }
    g.strokeStyle = P.accent;
    g.lineWidth = 2;
    g.lineJoin = 'round';
    g.beginPath();
    let prevOn = null;
    for (let i = 0; i <= 400; i++) {
      const ms = (i / 400) * PERIOD;
      const on = conduct(ms);
      const v = on ? vAt(ms) : 0;
      if (i === 0) g.moveTo(X(ms), Y(v));
      else {
        if (on && prevOn === false) g.lineTo(X(ms), Y(0)); // flanco vertical del disparo
        g.lineTo(X(ms), Y(v));
      }
      prevOn = on;
    }
    g.stroke();

    // Cota del retardo
    if (f.on) {
      const yA = T + 8;
      g.strokeStyle = P.fg;
      g.lineWidth = 1;
      g.beginPath();
      g.moveTo(X(0), yA); g.lineTo(X(f.delayMs), yA);
      g.moveTo(X(0), yA - 4); g.lineTo(X(0), yA + 4);
      g.moveTo(X(f.delayMs), yA - 4); g.lineTo(X(f.delayMs), yA + 4);
      g.stroke();
      g.fillStyle = P.fg;
      g.textAlign = 'left';
      g.fillText(`${f.delayMs.toFixed(2)} ms · α ${Math.round(f.deg)}°`, X(f.delayMs) + 6, yA);
    } else {
      g.fillStyle = P.muted;
      g.textAlign = 'left';
      g.fillText('Sin disparo: foco al 0 %', L + 6, T + 8);
    }
  }
}
