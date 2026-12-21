// Parámetros reales del proyecto (ver PROYECTO_INCUBADORA.md).
// Si cambian en el firmware del Arduino, se cambian aquí y en ningún otro lado.
export const CFG = {
  SP_MIN: 30.0,
  SP_MAX: 40.0,
  SP_STEP: 0.1,
  SP_DEFAULT: 37.5,

  KP: 25,            // %/°C
  KI: 0.5,           // %/(°C·s)

  BAND: 0.5,         // ±°C  -> LED verde "En rango"
  FAN_ON_ABOVE: 0.3, // ventilador ON si T > SP + 0.3
  ALARM_HIGH: 2.0,   // ALTA si T > SP + 2
  ALARM_LOW: 3.0,    // BAJA si T < SP - 3 (solo después de llegar al SP)

  P_MAX_W: 250,      // foco reflector 250 W
  V_RMS: 120,
  F_HZ: 60,
  HALF_CYCLE_MS: 1000 / 120, // 8.33 ms
  DELAY_MIN_MS: 1.0,         // máxima potencia
  DELAY_MAX_MS: 7.5,         // mínima potencia

  T_AMB: 26.0,
  CABINET_CM: '50 × 59 × 36',

  // Enlace con la LOLIN S2 Mini
  S2_HOST: 'http://192.168.4.1',
  POLL_MS: 1000,
  STALE_MS: 3500,    // sin trama del Arduino por más de esto = datos viejos
  REQ_TIMEOUT_MS: 2500,
  SP_CONFIRM_MS: 6000,
};

export const ALARM = { OK: 0, HIGH: 1, LOW: 2, SENSOR: 3 };
export const ALARM_TEXT = { 1: 'ALTA', 2: 'BAJA', 3: 'SENSOR' };

export const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
export const roundTo = (v, step) => Math.round(v / step) * step;
export const fmt1 = (v) => (Number.isFinite(v) ? v.toFixed(1) : '--.-');
