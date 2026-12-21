// Simulación física de la incubadora + réplica de la lógica del firmware del Arduino.
//
// Modelo térmico (un nodo, la cámara):
//   C · dT/dt = Q_foco − UA · (T − T_amb)
//   C  ≈ 4500 J/K  aire (≈130 J/K) + paredes de MDF, bandeja y huevos que se calientan con él
//   UA ≈ 4.2 W/K   puerta cerrada · +2.5 W/K con ventilador · 34 W/K con la puerta abierta
// El foco no entrega su calor al instante: filamento y reflector agregan un retardo τ ≈ 6 s.
// La sonda DS18B20 responde con τ ≈ 10 s y resolución de 12 bits (0.0625 °C).
import { CFG, ALARM, clamp, roundTo } from './config.js';
import { firingFor } from './triac.js';

const C_TH = 4500;
const UA_CLOSED = 4.2;
const UA_FAN = 2.5;
const UA_DOOR = 34;
const TAU_LAMP = 6;
const TAU_PROBE = 10;
const DT = 0.1;        // paso de integración (s de simulación)
const CTRL_DT = 1.0;   // el Arduino lee, controla y envía la trama una vez por segundo

export class IncubatorSim {
  constructor() {
    this.sp = CFG.SP_DEFAULT;
    this.door = false;
    this.sensorFault = false;
    this.reset(CFG.T_AMB);
  }

  reset(T0 = CFG.T_AMB) {
    this.time = 0;
    this.T = T0;          // temperatura real de la cámara
    this.Tprobe = T0;     // temperatura en la sonda
    this.Tmeas = T0;      // última lectura del DS18B20
    this.Qlamp = 0;       // calor que el foco está entregando (W)
    this.out = 0;         // salida del PI (%)
    this.pTerm = 0;
    this.I = 0;           // término integral (%)
    this.fan = 0;
    this.alarm = ALARM.OK;
    this.reachedSp = false;
    this.acc = 0;
    this.firing = firingFor(0);
  }

  setSetpoint(v) {
    this.sp = clamp(roundTo(v, CFG.SP_STEP), CFG.SP_MIN, CFG.SP_MAX);
    return this.sp;
  }

  /** Avanza la simulación `seconds` segundos. Llama a onFrame con cada trama de 1 s. */
  advance(seconds, onFrame) {
    let remaining = seconds;
    while (remaining > 1e-9) {
      const h = Math.min(DT, remaining);
      this.#integrate(h);
      remaining -= h;
      this.acc += h;
      if (this.acc >= CTRL_DT - 1e-9) {
        this.acc -= CTRL_DT;
        this.#controlStep();
        onFrame?.(this.frame());
      }
    }
  }

  #integrate(h) {
    this.time += h;
    const Qtarget = this.firing.watts;
    this.Qlamp += (Qtarget - this.Qlamp) * (1 - Math.exp(-h / TAU_LAMP));
    const UA = this.door ? UA_DOOR : UA_CLOSED + (this.fan ? UA_FAN : 0);
    const dT = (this.Qlamp - UA * (this.T - CFG.T_AMB)) / C_TH;
    this.T += dT * h;
    this.Tprobe += (this.T - this.Tprobe) * (1 - Math.exp(-h / TAU_PROBE));
  }

  #controlStep() {
    const sp = this.sp;

    // 1. Lectura DS18B20 (12 bits) con un poco de ruido de medición
    if (this.sensorFault) {
      this.Tmeas = NaN;
    } else {
      const noise = (Math.random() - 0.5) * 0.06;
      this.Tmeas = roundTo(this.Tprobe + noise, 0.0625);
    }
    const T = this.Tmeas;

    // 2. Alarmas, igual que el firmware
    if (!Number.isFinite(T)) this.alarm = ALARM.SENSOR;
    else {
      if (T >= sp - 0.1) this.reachedSp = true;
      if (T > sp + CFG.ALARM_HIGH) this.alarm = ALARM.HIGH;
      else if (this.reachedSp && T < sp - CFG.ALARM_LOW) this.alarm = ALARM.LOW;
      else this.alarm = ALARM.OK;
    }

    // 3. Control PI con anti-windup por integración condicional
    if (this.alarm === ALARM.SENSOR || this.alarm === ALARM.HIGH) {
      this.out = 0;
      this.pTerm = 0;
      this.fan = 1;
    } else {
      const e = sp - T;
      const p = CFG.KP * e;
      let iNext = this.I + CFG.KI * e * CTRL_DT;
      const u = p + iNext;
      if ((u > 100 && e > 0) || (u < 0 && e < 0)) iNext = this.I; // saturado: no integrar
      this.I = clamp(iNext, 0, 100);
      this.pTerm = p;
      this.out = clamp(p + this.I, 0, 100);

      // 4. Ventilador con histéresis
      if (T > sp + CFG.FAN_ON_ABOVE) this.fan = 1;
      else if (T < sp) this.fan = 0;
    }

    this.firing = firingFor(this.out);
  }

  /** Trama equivalente a la que envía el Arduino: T=..;SP=..;F=..;V=..;A=.. */
  frame() {
    return {
      t: Number.isFinite(this.Tmeas) ? Math.round(this.Tmeas * 10) / 10 : NaN,
      sp: Math.round(this.sp * 10) / 10,
      f: Math.round(this.out),
      v: this.fan,
      a: this.alarm,
      extra: {
        door: this.door,
        pTerm: this.pTerm,
        iTerm: this.I,
        tChamber: this.T,
        simTime: this.time,
      },
    };
  }
}
