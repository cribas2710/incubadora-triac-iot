// Capa de datos. La interfaz solo habla con TelemetryService; nunca sabe si los datos
// vienen del simulador o de la LOLIN S2 Mini.
//
// Contrato con la S2 Mini (ver firmware/s2_mini_incubadora):
//   GET  /api/status   -> {"ok":true,"raw":"T=25.3;SP=37.5;F=100;V=0;A=0","seq":123,"age_ms":420,...}
//   POST /api/setpoint  (application/x-www-form-urlencoded)  sp=37.6
//                      -> {"ok":true,"sp":37.6}   o   {"ok":false,"error":"..."}
import { CFG, ALARM, ALARM_TEXT, clamp, roundTo, fmt1 } from './config.js';
import { IncubatorSim } from './simulator.js';

const HISTORY_SEC = 30 * 60;
const PREROLL_SEC = 11 * 60;

/** Decodifica la trama exacta del Arduino: T=25.3;SP=37.5;F=100;V=0;A=0 */
export function parseFrame(line) {
  if (typeof line !== 'string') return null;
  const o = {};
  for (const part of line.trim().split(';')) {
    const i = part.indexOf('=');
    if (i < 1) continue;
    o[part.slice(0, i).trim().toUpperCase()] = part.slice(i + 1).trim();
  }
  if (!('T' in o) || !('SP' in o)) return null;
  const num = (s) => { const v = parseFloat(s); return Number.isFinite(v) ? v : NaN; };
  let t = num(o.T);
  if (t <= -100 || t >= 125) t = NaN; // DS18B20 desconectado devuelve -127
  return {
    t,
    sp: num(o.SP),
    f: clamp(Math.round(num(o.F) || 0), 0, 100),
    v: o.V === '1' ? 1 : 0,
    a: parseInt(o.A, 10) || 0,
    extra: null,
  };
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function fetchWithTimeout(url, opts = {}) {
  const ctrl = new AbortController();
  const id = setTimeout(() => ctrl.abort(), CFG.REQ_TIMEOUT_MS);
  try {
    return await fetch(url, { ...opts, signal: ctrl.signal, cache: 'no-store' });
  } finally {
    clearTimeout(id);
  }
}

/* ------------------------------------------------------------------ */
/* Adaptador 1: simulación física en el navegador                     */
/* ------------------------------------------------------------------ */
export class SimulationAdapter {
  kind = 'sim';

  constructor() {
    this.sim = new IncubatorSim();
    this.speed = 1;
    this.timer = null;
  }

  start(sink) {
    this.sink = sink;
    sink.link('sim');
    sink.event('info', `Arranque en frío desde ${fmt1(CFG.T_AMB)} °C (ambiente)`, 0);
    // Historia inicial: los primeros 11 minutos ya transcurridos, para abrir en estado de trabajo.
    this.sim.advance(PREROLL_SEC, (fr) => sink.sample(fr, fr.extra.simTime));
    this.last = performance.now();
    this.timer = setInterval(() => this.#tick(), 100);
  }

  #tick() {
    const now = performance.now();
    const dt = Math.min((now - this.last) / 1000, 1); // si la pestaña estuvo oculta, no saltar
    this.last = now;
    this.sim.advance(dt * this.speed, (fr) => this.sink.sample(fr, fr.extra.simTime));
  }

  stop() {
    clearInterval(this.timer);
    this.timer = null;
  }

  async setSetpoint(v) {
    return { ok: true, sp: this.sim.setSetpoint(v), confirmed: true };
  }

  setDoor(open) { this.sim.door = !!open; }
  setSpeed(x) { this.speed = x; }
  setSensorFault(on) { this.sim.sensorFault = !!on; }

  coldStart() {
    const { time, sp, door } = this.sim;
    this.sim.reset(CFG.T_AMB);
    Object.assign(this.sim, { time, sp, door });
  }

  get now() { return this.sim.time; }
  get door() { return this.sim.door; }
}

/* ------------------------------------------------------------------ */
/* Adaptador 2: LOLIN S2 Mini (ESP32-S2) por HTTP                      */
/* ------------------------------------------------------------------ */
export class S2MiniAdapter {
  kind = 'iot';

  constructor(base) {
    this.base = base;
    this.alive = false;
    this.lastSeq = null;
  }

  start(sink) {
    this.sink = sink;
    this.alive = true;
    sink.link('connecting', this.hostLabel);
    this.#loop();
  }

  stop() { this.alive = false; }

  get hostLabel() { return this.base ? this.base.replace(/^https?:\/\//, '') : location.host; }

  async #loop() {
    while (this.alive) {
      const t0 = performance.now();
      await this.#poll();
      await sleep(Math.max(0, CFG.POLL_MS - (performance.now() - t0)));
    }
  }

  async #poll() {
    try {
      const res = await fetchWithTimeout(`${this.base}/api/status`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const j = await res.json();
      if (!this.alive) return;
      const fr = j.raw ? parseFrame(j.raw) : null;
      if (!fr) { this.sink.link('nodata', this.hostLabel); return; }
      const stale = typeof j.age_ms === 'number' && j.age_ms > CFG.STALE_MS;
      this.sink.link(stale ? 'stale' : 'online', this.hostLabel);
      if (j.seq === undefined || j.seq !== this.lastSeq) {
        this.lastSeq = j.seq;
        if (!stale) this.sink.sample(fr, performance.now() / 1000);
      }
    } catch (err) {
      if (this.alive) this.sink.link('offline', this.hostLabel);
    }
  }

  async setSetpoint(v) {
    const res = await fetchWithTimeout(`${this.base}/api/setpoint`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: `sp=${v.toFixed(1)}`,
    });
    const j = await res.json().catch(() => ({}));
    if (!res.ok || !j.ok) throw new Error(j.error || `HTTP ${res.status}`);
    return { ok: true, sp: j.sp ?? v, confirmed: false };
  }

  get now() { return performance.now() / 1000; }
}

/** true si la página la sirve la propia S2 Mini (o el simulador tools/mock_s2.mjs con ?s2=same). */
export function servedByS2() {
  if (new URLSearchParams(location.search).get('s2') === 'same') return true;
  const h = location.hostname;
  return location.protocol === 'http:' && !!h && h !== 'localhost' && h !== '127.0.0.1';
}

/** Si la página la sirve la S2 Mini, la API está en el mismo origen; si no, en 192.168.4.1. */
export function defaultS2Base() {
  const custom = new URLSearchParams(location.search).get('s2');
  if (custom && custom !== 'same') return custom.replace(/\/$/, '');
  return servedByS2() ? '' : CFG.S2_HOST;
}

/* ------------------------------------------------------------------ */
/* Servicio                                                            */
/* ------------------------------------------------------------------ */
export class TelemetryService {
  constructor() {
    this.listeners = {};
    this.adapter = null;
    this.mode = null;
    this.history = [];
    this.latest = null;
    this.prev = null;
    this.linkState = 'sim';
    this.spRequest = null;
    this.inBandOnce = false;
  }

  on(type, fn) { (this.listeners[type] ||= []).push(fn); return this; }
  #emit(type, payload) { (this.listeners[type] || []).forEach((fn) => fn(payload)); }

  setMode(mode) {
    if (mode === this.mode) return;
    this.adapter?.stop();
    this.mode = mode;
    this.history = [];
    this.latest = this.prev = null;
    this.spRequest = null;
    this.inBandOnce = false;
    this.#emit('reset', mode);
    this.adapter = mode === 'sim' ? new SimulationAdapter() : new S2MiniAdapter(defaultS2Base());
    const sink = {
      sample: (fr, ts) => this.#onSample(fr, ts),
      link: (state, detail) => this.#onLink(state, detail),
      event: (type, text, ts) => this.#log(type, text, ts),
    };
    if (mode === 'iot') this.#log('link', 'Modo IoT Real: buscando la S2 Mini');
    this.adapter.start(sink);
  }

  /** Tiempo para etiquetas: transcurrido en simulación, hora local en IoT. */
  timeLabel(ts) {
    if (this.mode === 'sim') {
      const s = Math.max(0, Math.round(ts));
      const hh = String(Math.floor(s / 3600)).padStart(2, '0');
      const mm = String(Math.floor((s % 3600) / 60)).padStart(2, '0');
      const ss = String(s % 60).padStart(2, '0');
      return `T+${hh}:${mm}:${ss}`;
    }
    const d = new Date(Date.now() - (this.adapter.now - ts) * 1000);
    return d.toLocaleTimeString('es-HN', { hour12: false });
  }

  get now() { return this.adapter?.now ?? 0; }

  #log(type, text, ts = this.now) {
    this.#emit('event', { type, text, ts, label: this.timeLabel(ts) });
  }

  #onLink(state, detail) {
    if (state === this.linkState) return;
    const was = this.linkState;
    this.linkState = state;
    this.#emit('link', { state, detail });
    if (this.mode !== 'iot') return;
    const msg = {
      online: `S2 Mini en línea (${detail})`,
      offline: `Sin conexión con la S2 Mini (${detail})`,
      stale: 'La S2 Mini responde, pero el Arduino dejó de enviar tramas',
      nodata: 'La S2 Mini responde, pero aún no recibe tramas del Arduino',
    }[state];
    if (msg && was !== state) this.#log('link', msg);
  }

  #onSample(fr, ts) {
    const s = { ts, t: fr.t, sp: fr.sp, f: fr.f, v: fr.v, a: fr.a, extra: fr.extra };
    const p = this.latest;
    this.prev = p;
    this.latest = s;
    this.history.push(s);
    const cut = ts - HISTORY_SEC;
    while (this.history.length && this.history[0].ts < cut) this.history.shift();

    // Eventos derivados de comparar tramas consecutivas (sirven igual en ambos modos)
    if (p) {
      if (s.v !== p.v) this.#log('fan', s.v ? 'Ventilador AC encendido' : 'Ventilador AC apagado', ts);
      if (s.a !== p.a) {
        if (s.a) this.#log('alarm', `Alarma ${ALARM_TEXT[s.a] ?? s.a}${this.#alarmDetail(s)}`, ts);
        else this.#log('ok', `Alarma ${ALARM_TEXT[p.a] ?? p.a} despejada`, ts);
      }
      if (this.mode === 'iot' && Math.abs(s.sp - p.sp) > 0.05 && !this.spRequest) {
        this.#log('sp', `Set point cambiado en el panel: ${fmt1(p.sp)} → ${fmt1(s.sp)} °C`, ts);
      }
    }
    const inBand = Number.isFinite(s.t) && Math.abs(s.t - s.sp) <= CFG.BAND;
    if (inBand && !this.inBandOnce) {
      this.inBandOnce = true;
      this.#log('ok', `Temperatura en rango por primera vez: ${fmt1(s.t)} °C`, ts);
    }

    // Confirmación del set point enviado a la S2 Mini
    const r = this.spRequest;
    if (r) {
      if (Math.abs(s.sp - r.value) < 0.05) {
        this.spRequest = null;
        this.#emit('setpoint', { state: 'confirmed', value: r.value });
        this.#log('sp', `Arduino confirmó el set point: ${fmt1(r.value)} °C`, ts);
      } else if (performance.now() > r.deadline) {
        this.spRequest = null;
        this.#emit('setpoint', { state: 'timeout', value: r.value, actual: s.sp });
        this.#log('alarm', `El Arduino no confirmó ${fmt1(r.value)} °C; sigue en ${fmt1(s.sp)} °C`, ts);
      }
    }

    this.#emit('sample', s);
  }

  #alarmDetail(s) {
    if (s.a === ALARM.HIGH) return `: ${fmt1(s.t)} °C supera SP + ${CFG.ALARM_HIGH} °C. Foco apagado`;
    if (s.a === ALARM.LOW) return `: ${fmt1(s.t)} °C por debajo de SP − ${CFG.ALARM_LOW} °C`;
    if (s.a === ALARM.SENSOR) return ': DS18B20 sin lectura. Foco 0 %, ventilador ON';
    return '';
  }

  /** Cambia el set point. Valida 30.0–40.0 °C en pasos de 0.1 °C. */
  async requestSetpoint(value) {
    const v = clamp(roundTo(value, CFG.SP_STEP), CFG.SP_MIN, CFG.SP_MAX);
    const before = this.latest?.sp;
    this.#emit('setpoint', { state: 'sending', value: v });
    try {
      const r = await this.adapter.setSetpoint(v);
      if (r.confirmed) {
        this.#emit('setpoint', { state: 'confirmed', value: r.sp });
        if (before === undefined || Math.abs(before - r.sp) > 0.05) {
          this.#log('sp', `Set point ${before !== undefined ? fmt1(before) + ' → ' : ''}${fmt1(r.sp)} °C`);
        }
      } else {
        this.spRequest = { value: r.sp, deadline: performance.now() + CFG.SP_CONFIRM_MS };
        this.#emit('setpoint', { state: 'waiting', value: r.sp });
        this.#log('sp', `Set point ${fmt1(r.sp)} °C enviado a la S2 Mini`);
      }
    } catch (err) {
      this.#emit('setpoint', { state: 'error', value: v, message: err.message });
      this.#log('alarm', `No se pudo enviar el set point: ${err.message}`);
    }
  }

  /* Controles que solo existen en simulación */
  get isSim() { return this.mode === 'sim'; }
  setDoor(open) {
    if (!this.isSim) return;
    this.adapter.setDoor(open);
    this.#log('door', open ? 'Puerta abierta: entra aire a 26 °C' : 'Puerta cerrada');
  }
  setSpeed(x) {
    if (!this.isSim) return;
    this.adapter.setSpeed(x);
    this.#log('info', `Velocidad de simulación ×${x}`);
  }
  setSensorFault(on) {
    if (!this.isSim) return;
    this.adapter.setSensorFault(on);
    this.#log(on ? 'alarm' : 'info', on ? 'Sonda DS18B20 desconectada (falla simulada)' : 'Sonda DS18B20 reconectada');
  }
  coldStart() {
    if (!this.isSim) return;
    this.adapter.coldStart();
    this.inBandOnce = false;
    this.#log('info', `Arranque en frío desde ${fmt1(CFG.T_AMB)} °C`);
  }
  get door() { return this.isSim ? this.adapter.door : null; }
}
