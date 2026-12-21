// Interfaz: conecta TelemetryService con las tarjetas, el gemelo digital y las gráficas.
import { CFG, ALARM, ALARM_TEXT, clamp, roundTo, fmt1 } from './config.js';
import { firingFor } from './triac.js';
import { TelemetryService, servedByS2 } from './telemetry.js';
import { TrendChart, WaveChart } from './charts.js';
import { OscScope } from './scope.js';
import { PARTS, liveText } from './twin-parts.js';

const $ = (id) => document.getElementById(id);
const svc = new TelemetryService();
const trend = new TrendChart($('trendCanvas'), $('trendTip'), (ts) => svc.timeLabel(ts));
const wave = new WaveChart($('waveCanvas'));
const scope = new OscScope($('oscCanvas'));

let twin = null;
let twinState = { frac: 0, fan: 0, green: false, red: false, blink: false, door: false };
let speed = 1;

// El 3D se carga aparte: si WebGL falla, el resto de la página sigue funcionando.
import('./twin.js')
  .then(({ IncubatorTwin }) => {
    twin = new IncubatorTwin($('twinCanvas'));
    twin.update(twinState);
    twin.onPick = showPart;
    twin.onFrame = placeCard;
    $('twinExpand').hidden = false;
    if (location.search.includes('debug')) window.__twin = twin;
    renderLcd();
  })
  .catch((err) => {
    console.error('Gemelo 3D no disponible:', err);
    $('twinFallback').hidden = false;
  });

/* ------------------------------------------------------------------ */
/* Lecturas                                                            */
/* ------------------------------------------------------------------ */
function renderSample(s) {
  const tOk = Number.isFinite(s.t);
  const diff = tOk ? s.t - s.sp : NaN;
  const inBand = tOk && Math.abs(diff) <= CFG.BAND;

  // Temperatura
  $('tVal').textContent = fmt1(s.t);
  $('hudT').textContent = fmt1(s.t);
  const pill = $('tState');
  if (s.a !== ALARM.OK) setPill(pill, 'alarm', `Alarma ${ALARM_TEXT[s.a] ?? s.a}`);
  else if (inBand) setPill(pill, 'ok', 'En rango ±0.5 °C');
  else setPill(pill, 'out', 'Fuera de rango');
  $('tDelta').textContent = tOk ? `${diff >= 0 ? '+' : '−'}${Math.abs(diff).toFixed(1)} °C` : '—';
  setFanPill(s.v);
  setDoorPill(svc.isSim ? svc.door : null);
  $('tempCard').dataset.live = String(inBand && s.a === ALARM.OK);
  $('tempCard').dataset.state = s.a !== ALARM.OK ? 'alarm' : 'ok';

  const pos = (v) => `${clamp(((v - CFG.SP_MIN) / (CFG.SP_MAX - CFG.SP_MIN)) * 100, 0, 100)}%`;
  $('scSp').style.left = pos(s.sp);
  $('scBand').style.left = pos(s.sp - CFG.BAND);
  $('scBand').style.width = `${(2 * CFG.BAND * 100) / (CFG.SP_MAX - CFG.SP_MIN)}%`;
  $('scT').style.left = tOk ? pos(s.t) : '0%';
  $('scT').style.opacity = tOk ? 1 : 0.25;

  // Set point (sin pisar lo que el usuario está escribiendo o enviando)
  if (!sp.editing && !sp.busy) {
    sp.value = s.sp;
    $('spInput').value = fmt1(s.sp);
    if (!svc.prev) spStatus('idle');
  }

  // Potencia y TRIAC
  const fire = firingFor(s.f);
  $('pPct').textContent = s.f;
  $('pW').textContent = Math.round(fire.watts);
  setGauge(s.f);
  $('pDelay').textContent = fire.on ? `${fire.delayMs.toFixed(2)} ms` : 'Sin disparo';
  $('pAlpha').textContent = fire.on ? `${Math.round(fire.deg)}°` : '—';
  $('pVrms').textContent = `${Math.round(fire.vrms)} V`;
  const x = s.extra;
  $('pPI').textContent = x ? `P ${x.pTerm.toFixed(1)} · I ${x.iTerm.toFixed(1)} %` : 'Solo en simulación';
  setHudLamp(fire.on);
  wave.set(fire);
  scope.set(fire);
  setOscReadout(fire, s.f);

  // Gemelo digital
  twinState = {
    frac: fire.frac,
    fan: s.v,
    green: inBand && s.a === ALARM.OK,
    red: !inBand && s.a === ALARM.OK,
    blink: s.a !== ALARM.OK,
    door: svc.isSim ? svc.door : false,
  };
  twin?.update(twinState);
  setTwinLive({ t: s.t, sp: s.sp, f: s.f, v: s.v, a: s.a, deg: fire.on ? fire.deg : null, ms: fire.on ? fire.delayMs : null, vrms: fire.vrms });
  renderLcd();

  $('rawFrame').textContent = `T=${tOk ? s.t.toFixed(1) : '-127.0'};SP=${s.sp.toFixed(1)};F=${s.f};V=${s.v};A=${s.a}`;
  trend.setData(svc.history, s.ts);
}

function setPill(el, state, text) {
  el.dataset.state = state;
  $('tStateText').textContent = text;
}

function setFanPill(on) {
  $('fanPill').dataset.state = on ? 'fan' : 'idle';
  $('fanVal').textContent = on == null ? '—' : on ? 'ON' : 'OFF';
  $('hudFan').textContent = on ? 'ON' : 'OFF';
  $('hudFan').dataset.on = String(!!on);
}

function setHudLamp(on) {
  $('hudLamp').textContent = on ? 'ON' : 'OFF';
  $('hudLamp').dataset.on = String(on);
}

// null = modo IoT: el prototipo no tiene sensor de puerta
function setDoorPill(open) {
  $('doorPill').dataset.state = open ? 'open' : 'idle';
  $('doorVal').textContent = open == null ? 'Sin sensor' : open ? 'Abierta' : 'Cerrada';
}

// Lecturas del osciloscopio (se congelan con STOP, igual que la traza)
function setOscReadout(fire, pct) {
  if (!scope.running) return;
  $('oVrms').textContent = `${Math.round(fire.vrms)} V`;
  $('oAlpha').textContent = fire.on ? `${Math.round(fire.deg)}°` : '—';
  $('oDelay').textContent = fire.on ? `${fire.delayMs.toFixed(2)} ms` : '—';
  $('oPct').textContent = `${Math.round(pct)} %`;
}

function setGauge(pct) {
  $('pArc').setAttribute('stroke-dasharray', `${clamp(pct, 0, 100)} 100`);
  $('pMeter').setAttribute('aria-valuenow', pct);
  $('pMeter').closest('.card').dataset.live = String(pct > 0);
}

// LCD 16×2 igual que el firmware; con alarma alterna con el mensaje cada 2 s
function renderLcd() {
  const s = svc.latest;
  if (!twin) return;
  if (!s) { twin.setLcd('T:--.-C SP:--.-C', 'Esperando datos'); return; }
  if (s.a !== ALARM.OK && Math.floor(Date.now() / 2000) % 2) {
    twin.setLcd(`ALARMA: ${ALARM_TEXT[s.a] ?? s.a}`, 'Pulse un boton');
    return;
  }
  const t = Number.isFinite(s.t) ? s.t.toFixed(1) : '--.-';
  twin.setLcd(`T:${t}C SP:${s.sp.toFixed(1)}C`, `Foco:${String(s.f).padStart(3)}% V:${s.v ? 'ON' : 'OFF'}`);
}
setInterval(renderLcd, 500);

/* ------------------------------------------------------------------ */
/* Set point: escritura directa + botones con pulsación continua       */
/* ------------------------------------------------------------------ */
const sp = { value: CFG.SP_DEFAULT, editing: false, busy: false, flushTimer: null, okTimer: null };
const spInput = $('spInput');

// La píldora solo aparece mientras hay algo que avisar (envío, confirmación o error)
function spStatus(state, text = '') {
  const el = $('spStatus');
  el.dataset.state = state;
  el.hidden = state === 'idle';
  $('spStatusText').textContent = text;
}

function sendSetpoint(v) {
  clearTimeout(sp.flushTimer);
  sp.value = v;
  spInput.value = fmt1(v);
  svc.requestSetpoint(v);
}

function stepBy(dir) {
  const next = clamp(roundTo(sp.value + dir * CFG.SP_STEP, CFG.SP_STEP), CFG.SP_MIN, CFG.SP_MAX);
  if (next === sp.value) {
    spStatus('error', `Límite ${dir > 0 ? 'máximo' : 'mínimo'}: ${fmt1(next)} °C`);
    return;
  }
  sp.value = next;
  sp.busy = true;
  spInput.value = fmt1(next);
  spStatus('busy', 'Ajustando…');
  clearTimeout(sp.flushTimer);
  sp.flushTimer = setTimeout(() => sendSetpoint(sp.value), 450);
}

function commitInput() {
  const raw = spInput.value.replace(',', '.').replace(/[^\d.]/g, '');
  const v = parseFloat(raw);
  if (!Number.isFinite(v) || v < CFG.SP_MIN || v > CFG.SP_MAX) {
    spInput.classList.remove('is-invalid');
    void spInput.offsetWidth;
    spInput.classList.add('is-invalid');
    spStatus('error', `Fuera de rango: usa ${fmt1(CFG.SP_MIN)}–${fmt1(CFG.SP_MAX)} °C`);
    spInput.value = fmt1(sp.value);
    return;
  }
  const r = roundTo(v, CFG.SP_STEP);
  if (Math.abs(r - (svc.latest?.sp ?? NaN)) < 0.05) { spInput.value = fmt1(r); return; }
  sp.busy = true;
  sendSetpoint(r);
}

spInput.addEventListener('focus', () => {
  sp.editing = true;
  requestAnimationFrame(() => spInput.select());
});
spInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') { e.preventDefault(); sp.editing = false; commitInput(); spInput.blur(); }
  else if (e.key === 'Escape') { sp.editing = false; spInput.value = fmt1(sp.value); spInput.blur(); }
  else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); stepBy(e.key === 'ArrowUp' ? 1 : -1); }
});
spInput.addEventListener('blur', () => {
  if (sp.editing) { sp.editing = false; commitInput(); }
});
spInput.addEventListener('wheel', (e) => { if (document.activeElement === spInput) e.preventDefault(); }, { passive: false });
spInput.addEventListener('animationend', () => spInput.classList.remove('is-invalid'));

function holdToRepeat(btn, dir) {
  let timer = null, count = 0;
  const stop = () => {
    clearTimeout(timer);
    timer = null;
    count = 0;
    btn.classList.remove('is-held');
  };
  btn.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    btn.setPointerCapture?.(e.pointerId);
    btn.classList.add('is-held');
    stepBy(dir);
    const loop = (delay) => {
      timer = setTimeout(() => { count++; stepBy(dir); loop(count > 25 ? 35 : count > 8 ? 70 : 120); }, delay);
    };
    loop(400);
  });
  ['pointerup', 'pointercancel', 'lostpointercapture'].forEach((ev) => btn.addEventListener(ev, stop));
  btn.addEventListener('click', (e) => { if (e.detail === 0) stepBy(dir); }); // teclado
  btn.addEventListener('contextmenu', (e) => e.preventDefault());
}
holdToRepeat($('spMinus'), -1);
holdToRepeat($('spPlus'), 1);

svc.on('setpoint', ({ state, value, actual, message }) => {
  clearTimeout(sp.okTimer);
  if (state === 'sending') { sp.busy = true; spStatus('busy', 'Enviando…'); }
  else if (state === 'waiting') { sp.busy = true; spStatus('busy', 'Esperando confirmación del Arduino…'); }
  else if (state === 'confirmed') {
    sp.busy = false;
    sp.value = value;
    if (!sp.editing) spInput.value = fmt1(value);
    spStatus('ok', svc.isSim ? `Aplicado ${fmt1(value)} °C` : 'Confirmado por el Arduino');
    sp.okTimer = setTimeout(() => spStatus('idle'), 3000);
  } else if (state === 'timeout') {
    sp.busy = false;
    sp.value = actual;
    spInput.value = fmt1(actual);
    spStatus('error', `Sin confirmación. Sigue en ${fmt1(actual)} °C`);
  } else if (state === 'error') {
    sp.busy = false;
    if (svc.latest) { sp.value = svc.latest.sp; spInput.value = fmt1(svc.latest.sp); }
    spStatus('error', `No se envió: ${message}`);
  }
});

/* ------------------------------------------------------------------ */
/* Enlace y modo                                                       */
/* ------------------------------------------------------------------ */
const LINK_TEXT = {
  sim: 'Modo simulación',
  connecting: 'Conectando con S2 Mini…',
  online: 'ESP32-S2 en línea',
  stale: 'Arduino sin tramas',
  nodata: 'Esperando tramas',
  offline: 'ESP32-S2 sin conexión',
};

svc.on('link', ({ state, detail }) => {
  const chip = $('linkChip');
  chip.dataset.state = state;
  $('linkText').textContent = LINK_TEXT[state] ?? state;
  chip.title = detail ? `S2 Mini: ${detail}` : '';

  const banner = $('banner');
  if (svc.isSim || state === 'online' || state === 'connecting') { banner.hidden = true; return; }
  let text;
  if (state === 'offline') {
    text = location.protocol === 'https:'
      ? 'Esta copia está en internet y el navegador no permite que llame a 192.168.4.1. Conecta el celular a la red WiFi «Incubadora» y abre http://192.168.4.1, donde la S2 Mini sirve esta misma página.'
      : `No hay respuesta de la S2 Mini en ${detail}. Conecta el celular o la laptop a la red WiFi «Incubadora» y revisa que la S2 Mini esté alimentada por su USB-C.`;
  } else if (state === 'stale') {
    text = 'La S2 Mini responde, pero el Arduino dejó de enviar tramas. Revisa el cable de A1 → divisor → GPIO18 y que el GND sea común.';
  } else {
    text = 'La S2 Mini responde, pero todavía no recibe tramas del Arduino. Revisa que el UNO esté encendido y que A1 llegue al GPIO18.';
  }
  $('bannerText').textContent = text;
  banner.hidden = false;
});

svc.on('reset', (mode) => {
  const sim = mode === 'sim';
  closeTwinFull();
  setTwinLive(null);
  $('simTools').hidden = !sim;
  closeMenu();
  $('oscMode').textContent = sim ? 'SIM' : 'IoT';
  $('sensorBtn').setAttribute('aria-pressed', 'false');
  $('sensorBtn').textContent = 'Desconectar sonda';
  sp.busy = false;
  spStatus(sim ? 'idle' : 'busy', sim ? '' : 'Esperando trama…');
  if (!sim) {
    for (const id of ['tVal']) $(id).textContent = '--.-';
    $('hudT').textContent = '--.-';
    $('tempCard').dataset.state = 'idle';
    setPill($('tState'), 'idle', 'Sin datos');
    $('tDelta').textContent = '—';
    setFanPill(null);
    setDoorPill(null);
    setHudLamp(false);
    $('pPct').textContent = '0';
    $('pW').textContent = '0';
    setGauge(0);
    twinState = { frac: 0, fan: 0, green: false, red: false, blink: false, door: false };
    twin?.update(twinState);
    wave.set(firingFor(0));
    scope.set(firingFor(0));
    setOscReadout(firingFor(0), 0);
  }
  trend.setData([], 0);
});

svc.on('sample', renderSample);

/* ------------------------------------------------------------------ */
/* Registro de eventos                                                 */
/* ------------------------------------------------------------------ */
const logEl = $('log');
svc.on('event', ({ type, text, label }) => {
  logEl.querySelector('.empty')?.remove();
  const li = document.createElement('li');
  li.dataset.type = type;
  const time = document.createElement('time');
  time.textContent = label;
  const span = document.createElement('span');
  span.textContent = text;
  li.append(time, span);
  logEl.prepend(li);
  while (logEl.children.length > 80) logEl.lastElementChild.remove();
});

/* ------------------------------------------------------------------ */
/* Controles                                                           */
/* ------------------------------------------------------------------ */
function radioGroup(el, attr, onPick) {
  el.addEventListener('click', (e) => {
    const b = e.target.closest('button[role="radio"]');
    if (!b || b.getAttribute('aria-checked') === 'true') return;
    el.querySelectorAll('button[role="radio"]').forEach((x) => x.setAttribute('aria-checked', String(x === b)));
    onPick(b.dataset[attr]);
  });
}
radioGroup($('modeSeg'), 'mode', (m) => svc.setMode(m));
radioGroup($('speedSeg'), 'speed', (x) => { speed = Number(x); svc.setSpeed(speed); });
radioGroup($('winSeg'), 'win', (w) => trend.setWindow(Number(w)));

$('coldBtn').addEventListener('click', () => svc.coldStart());
$('sensorBtn').addEventListener('click', (e) => {
  const on = e.currentTarget.getAttribute('aria-pressed') !== 'true';
  e.currentTarget.setAttribute('aria-pressed', String(on));
  e.currentTarget.textContent = on ? 'Reconectar sonda' : 'Desconectar sonda';
  svc.setSensorFault(on);
});
$('bannerBtn').addEventListener('click', () => {
  document.querySelector('#modeSeg [data-mode="sim"]').click();
});

/* ------------------------------------------------------------------ */
/* Menú ⋯ (solo simulación)                                            */
/* ------------------------------------------------------------------ */
const menuBtn = $('menuBtn');
const menuPanel = $('menuPanel');
function closeMenu() {
  menuPanel.hidden = true;
  menuBtn.setAttribute('aria-expanded', 'false');
}
menuBtn.addEventListener('click', () => {
  const open = menuPanel.hidden;
  menuPanel.hidden = !open;
  menuBtn.setAttribute('aria-expanded', String(open));
});
document.addEventListener('click', (e) => {
  if (!menuPanel.hidden && !e.target.closest('#simTools')) closeMenu();
});
$('coldBtn').addEventListener('click', closeMenu);

/* ------------------------------------------------------------------ */
/* Ver más                                                             */
/* ------------------------------------------------------------------ */
$('moreBtn').addEventListener('click', (e) => {
  const open = e.currentTarget.getAttribute('aria-expanded') !== 'true';
  e.currentTarget.setAttribute('aria-expanded', String(open));
  $('morePanel').classList.toggle('open', open);
  $('moreText').textContent = open ? 'Ver menos' : 'Ver más';
});

/* ------------------------------------------------------------------ */
/* Info del TRIAC                                                      */
/* ------------------------------------------------------------------ */
const waveInfo = $('waveInfo');
$('waveInfoBtn').addEventListener('click', () => waveInfo.showModal());
waveInfo.addEventListener('click', (e) => { if (e.target === waveInfo) waveInfo.close(); }); // clic fuera

/* ------------------------------------------------------------------ */
/* Osciloscopio                                                        */
/* ------------------------------------------------------------------ */
const osc = $('osc');
const oscTrace = $('oscTrace');
let oscClosing = 0;

function openOsc() {
  clearTimeout(oscClosing);
  closeMenu();
  osc.hidden = false;
  osc.classList.remove('is-closing');
  osc.classList.add('is-opening');
  oscTrace.classList.remove('is-on');
  void oscTrace.offsetWidth;
  oscTrace.classList.add('is-on');
  document.body.classList.add('osc-open');
  $('app').inert = true;
  $('oscBtn').setAttribute('aria-pressed', 'true');
  scope.start();
  $('oscBack').focus();
}

function closeOsc() {
  if (osc.hidden) return;
  osc.classList.remove('is-opening');
  osc.classList.add('is-closing');
  document.body.classList.remove('osc-open');
  $('app').inert = false;
  $('oscBtn').setAttribute('aria-pressed', 'false');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  oscClosing = setTimeout(() => {
    osc.hidden = true;
    osc.classList.remove('is-closing');
    oscTrace.classList.remove('is-on');
    scope.stop();
  }, reduce ? 0 : 320);
  $('oscBtn').focus();
}

$('oscBtn').addEventListener('click', openOsc);
$('oscBack').addEventListener('click', closeOsc);
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  if (twinFull) closeTwinFull();
  else if (!osc.hidden) closeOsc();
  else if (!menuPanel.hidden) { closeMenu(); menuBtn.focus(); }
});
$('oscRun').addEventListener('click', (e) => {
  const run = !scope.running;
  scope.setRunning(run);
  e.currentTarget.setAttribute('aria-pressed', String(!run));
  e.currentTarget.textContent = run ? 'RUN' : 'STOP';
  if (run && svc.latest) setOscReadout(firingFor(svc.latest.f), svc.latest.f);
});
document.querySelectorAll('.ch').forEach((b) => b.addEventListener('click', () => {
  b.setAttribute('aria-pressed', String(scope.toggle(b.dataset.ch)));
}));
radioGroup($('tbSeg'), 'tb', (x) => scope.setTimebase(Number(x)));

/* ------------------------------------------------------------------ */
/* Gemelo ampliado (pantalla completa)                                 */
/* ------------------------------------------------------------------ */
const twinStage = $('twinStage');
const twinCard = $('twinCard');
const twinLead = $('twinLead');
let twinFull = false;
let twinLive = null;

function openTwinFull() {
  if (!twin || twinFull) return;
  twinFull = true;
  twinStage.classList.add('is-full');
  document.body.classList.add('twin-open');
  $('twinFull').hidden = false;
  twin.setFull(true);
  $('twinMin').focus();
}

function closeTwinFull() {
  if (!twinFull) return;
  twinFull = false;
  twin?.setFull(false);
  showPart(null);
  setTwinView('maqueta');
  $('wallsBtn').setAttribute('aria-pressed', 'false');
  $('explode').value = '0';
  $('explodeOut').textContent = '0%';
  $('twinFull').hidden = true;
  twinStage.classList.remove('is-full');
  document.body.classList.remove('twin-open');
  $('twinExpand').focus();
}

function setTwinView(view) {
  document.querySelectorAll('.twin-pill[data-view]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.view === view)));
}

// Telemetría de la pantalla completa (null = sin datos)
function setTwinLive(l) {
  twinLive = l;
  const num = (x) => (l && Number.isFinite(x) ? `${x.toFixed(1)} °C` : '--.- °C');
  $('ftT').textContent = num(l?.t);
  $('ftSp').textContent = num(l?.sp);
  const lamp = !!l && l.f > 0.5, fan = !!l && !!l.v;
  $('ftLamp').textContent = lamp ? 'ON' : 'OFF';
  $('ftLamp').dataset.on = String(lamp);
  $('ftFan').textContent = fan ? 'ON' : 'OFF';
  $('ftFan').dataset.on = String(fan);
  $('ftPct').textContent = l && Number.isFinite(l.f) ? `${Math.round(l.f)} %` : '— %';
  if (!twinCard.hidden) fillLive(twinCard.dataset.part);
}

function fillLive(id) {
  const text = twinLive ? liveText(id, twinLive) : PARTS[id]?.live ? 'Sin datos' : '';
  $('tcLive').textContent = text;
  $('tcLive').hidden = !text;
}

function showPart(id) {
  const p = id && PARTS[id];
  if (!p) {
    twinCard.hidden = true;
    twinLead.innerHTML = '';
    if (id === null) twin?.select(null);
    return;
  }
  twinCard.dataset.part = id;
  $('tcName').textContent = p.n;
  $('tcRef').textContent = p.r;
  $('tcDesc').textContent = p.d;
  fillLive(id);
  twinCard.hidden = false;
  placeCard();
}

// Ubica la ficha junto a la pieza y dibuja la línea guía (cada cuadro, para seguir la órbita)
function placeCard() {
  if (!twinFull || twinCard.hidden || !twin) return;
  if (matchMedia('(max-width: 720px)').matches) { twinCard.style.visibility = ''; twinLead.innerHTML = ''; return; }
  const a = twin.anchorOf();
  const W = twinStage.clientWidth, H = twinStage.clientHeight;
  if (!a || !a.visible) { twinCard.style.visibility = 'hidden'; twinLead.innerHTML = ''; return; }
  twinCard.style.visibility = '';
  const cw = twinCard.offsetWidth, ch = twinCard.offsetHeight;
  const right = a.x < W / 2;
  const x = right ? Math.min(a.x + 90, W - cw - 16) : Math.max(16, a.x - 90 - cw);
  const y = Math.max(120, Math.min(a.y - ch / 2, H - ch - 80));
  twinCard.style.left = `${x}px`;
  twinCard.style.top = `${y}px`;
  const ax = right ? x : x + cw, ay = y + 22;
  twinLead.setAttribute('viewBox', `0 0 ${W} ${H}`);
  twinLead.innerHTML = `<circle cx="${a.x}" cy="${a.y}" r="4"/><polyline points="${a.x},${a.y} ${(a.x + ax) / 2},${ay} ${ax},${ay}"/>`;
}

$('twinExpand').addEventListener('click', openTwinFull);
$('twinMin').addEventListener('click', closeTwinFull);
$('tcClose').addEventListener('click', () => showPart(null));
document.querySelectorAll('.twin-pill[data-view]').forEach((b) => b.addEventListener('click', () => {
  setTwinView(b.dataset.view);
  showPart(null);
  twin?.setMode(b.dataset.view);
}));
$('wallsBtn').addEventListener('click', (e) => {
  const on = e.currentTarget.getAttribute('aria-pressed') !== 'true';
  e.currentTarget.setAttribute('aria-pressed', String(on));
  twin?.setSolid(on);
});
$('explode').addEventListener('input', (e) => {
  const v = Number(e.target.value);
  $('explodeOut').textContent = `${v}%`;
  twin?.setExplode(v / 100);
});

// Modo inicial: IoT Real si la página la sirve la S2 Mini; #sim o #iot en el enlace lo fuerzan.
const startMode = location.hash === '#sim' ? 'sim' : location.hash === '#iot' || servedByS2() ? 'iot' : 'sim';
document.querySelectorAll('#modeSeg button').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.mode === startMode)));
svc.setMode(startMode);
