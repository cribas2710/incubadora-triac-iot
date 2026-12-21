// Relación potencia <-> ángulo de disparo para control por fase con carga resistiva.
// Potencia relativa entregada con disparo en α (rad) en cada semiciclo:
//   P(α)/Pmax = 1 − α/π + sin(2α)/(2π)
// La fase 2 del firmware debería usar esta misma curva (no un mapeo lineal).
import { CFG } from './config.js';

const HALF = CFG.HALF_CYCLE_MS;
export const ALPHA_MIN = (Math.PI * CFG.DELAY_MIN_MS) / HALF; // 1.0 ms  ≈ 21.6°
export const ALPHA_MAX = (Math.PI * CFG.DELAY_MAX_MS) / HALF; // 7.5 ms  ≈ 162°

export function powerFraction(alpha) {
  return 1 - alpha / Math.PI + Math.sin(2 * alpha) / (2 * Math.PI);
}

/**
 * Convierte la salida del PI (0–100 %) en el disparo real del TRIAC.
 * @returns {{on:boolean, alpha:number|null, deg:number|null, delayMs:number|null, frac:number, watts:number, vrms:number}}
 */
export function firingFor(pct) {
  if (!(pct > 0.5)) {
    return { on: false, alpha: null, deg: null, delayMs: null, frac: 0, watts: 0, vrms: 0 };
  }
  const target = Math.min(pct / 100, 1);
  let alpha;
  if (target >= powerFraction(ALPHA_MIN)) alpha = ALPHA_MIN;
  else if (target <= powerFraction(ALPHA_MAX)) alpha = ALPHA_MAX;
  else {
    let lo = ALPHA_MIN, hi = ALPHA_MAX; // la potencia baja al crecer α
    for (let i = 0; i < 40; i++) {
      const mid = (lo + hi) / 2;
      if (powerFraction(mid) > target) lo = mid; else hi = mid;
    }
    alpha = (lo + hi) / 2;
  }
  const frac = powerFraction(alpha);
  return {
    on: true,
    alpha,
    deg: (alpha * 180) / Math.PI,
    delayMs: (alpha / Math.PI) * HALF,
    frac,
    watts: frac * CFG.P_MAX_W,
    vrms: CFG.V_RMS * Math.sqrt(frac),
  };
}
