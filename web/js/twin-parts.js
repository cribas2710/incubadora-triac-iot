// Fichas de los componentes que se pueden tocar en el gemelo 3D (pantalla completa).
// n: nombre · r: referencia corta · d: qué hace · live(s): estado en vivo.
// Las luces (J13, R14, R15, LEDs Calor / En rango) no están conectadas y no se listan.

const f1 = (x) => (Number.isFinite(x) ? x.toFixed(1) : '--.-');
const fire = (s) => (s.deg == null || s.ms == null ? 'Sin disparo' : `α ${Math.round(s.deg)}° · ${s.ms.toFixed(2)} ms`);
const vrms = (s) => (Number.isFinite(s.vrms) ? `${Math.round(s.vrms)} V eficaces` : '—');
const pct = (s) => (Number.isFinite(s.f) ? `${Math.round(s.f)} %` : '—');

export const PARTS = {
  // Maqueta
  lamp: { n: 'Foco 250 W', r: 'Carga', d: 'Calienta la cámara. Su potencia la regula el TRIAC Q1 recortando cada semiciclo de la red.', live: (s) => `${pct(s)} · ${vrms(s)}` },
  fan: { n: 'Ventilador AC', r: 'Carga', d: 'Mueve el aire para que la temperatura sea pareja. Lo enciende el TRIAC Q2 cuando el Arduino lo pide.', live: (s) => (s.v ? 'Encendido' : 'Apagado') },
  probe: { n: 'Sonda DS18B20', r: 'Sensor', d: 'Sensor digital sumergible. Mide la temperatura del aire y la manda al Arduino por un solo cable (1-Wire).', live: (s) => `${f1(s.t)} °C` },
  lcd: { n: 'Pantalla LCD 16×2', r: 'I²C', d: 'Muestra temperatura, set point, potencia y alarmas en la maqueta. Va por I²C (A4/A5).', live: (s) => `T:${f1(s.t)}C SP:${f1(s.sp)}C` },
  door: { n: 'Puerta trasera', r: 'MDF', d: 'Puerta de madera maciza con bisagra a la izquierda. Se abre hacia atrás. Tócala de nuevo para abrirla o cerrarla.' },
  pcbP: { n: 'PCB de potencia', r: '110×80 mm', d: 'Lado de 120 V: fusible, TRIACs, optoacopladores y detector de cruce por cero. Elige «PCB de potencia» para verla de cerca.', live: fire },
  pcbC: { n: 'PCB de control', r: '104×66 mm', d: 'Lado de 5 V: une el Arduino UNO con la sonda, los botones, el LCD, el buzzer y la S2 Mini. Elige «PCB de control» para verla de cerca.', live: () => 'Trama cada 1 s' },
  uno: { n: 'Arduino UNO', r: 'Control', d: 'Lee la sonda, calcula el control PI y dispara el TRIAC del foco en el ángulo justo de cada semiciclo.', live: (s) => `PI → ${pct(s)}` },
  s2: { n: 'LOLIN S2 Mini', r: 'WiFi', d: 'Crea la red «Incubadora», sirve esta página y pasa los datos entre la página y el Arduino.', live: () => '192.168.4.1' },

  // PCB de potencia
  J1: { n: 'J1 · Entrada de red', r: 'N · L', d: 'Bornera donde entra la red de 120 V AC.', live: () => '120 V AC' },
  F1: { n: 'FUSE1 · Puente', r: 'Fusible externo', d: 'En la placa va puenteado. El fusible real (4 A lento, 5×20) está en un portafusible en el cable de entrada.' },
  J2: { n: 'J2 · Termostato KSD', r: 'Seguridad', d: 'Termostato bimetálico KSD301 de 60 °C (normalmente cerrado), en serie solo con el foco. Si la cámara se sobrecalienta corta el foco, aunque falle el Arduino; el ventilador sigue funcionando.' },
  J3: { n: 'J3 · Salida al foco', r: 'L · RET', d: 'Bornera del foco de 250 W. Recibe la onda recortada por Q1.', live: vrms },
  J5: { n: 'J5 · Salida al ventilador', r: 'L · RET', d: 'Bornera del ventilador AC, controlado por Q2.', live: (s) => (s.v ? 'Con tensión' : 'Sin tensión') },
  R3C6: { n: 'R3 + C6 · Snubber', r: 'RC', d: 'Red RC sobre el TRIAC del ventilador. Frena los picos que genera el motor al apagarse y evita disparos falsos.' },
  Q1: { n: 'Q1 · TRIAC BTA16-600B', r: 'Foco', d: 'Regula el foco por ángulo de fase y se apaga solo en cada cruce por cero. Lleva un disipador de aluminio aletado.', live: fire },
  Q2: { n: 'Q2 · TRIAC BTA16-600B', r: 'Ventilador', d: 'Enciende y apaga el ventilador. Con la corriente del ventilador no necesita disipador.', live: (s) => (s.v ? 'Conduciendo' : 'Bloqueado') },
  HS: { n: 'Disipador', r: 'Aluminio', d: 'Aluminio con aletas sobre Q1. Saca el calor del TRIAC del foco (≈ 1.7 W a plena potencia).' },
  U1: { n: 'U1 · MOC3021', r: 'Optotriac', d: 'Dispara la compuerta de Q1. No tiene detector de cruce por cero, así que puede disparar en cualquier ángulo. Aísla los 5 V de los 120 V.', live: (s) => (s.ms == null ? 'Sin disparo' : `Pulso a ${s.ms.toFixed(2)} ms`) },
  U2: { n: 'U2 · PC817', r: 'Optoacoplador', d: 'Detector de cruce por cero: avisa al Arduino cada vez que la red pasa por 0 V, 120 veces por segundo.', live: () => 'Pulso cada 8.33 ms' },
  U3: { n: 'U3 · MOC3041', r: 'Optotriac', d: 'Dispara Q2 del ventilador. Trae detector de cruce por cero, así que enciende sin picos.', live: (s) => (s.v ? 'Activo' : 'Inactivo') },
  DB: { n: 'D1–D4 · Puente rectificador', r: '1N4007', d: 'Rectifica la red para que el PC817 vea los dos semiciclos y marque cada cruce por cero.' },
  R78: { n: 'R7 · R8', r: 'Alta tensión', d: 'Limitan la corriente de la red hacia el detector de cruce por cero.' },
  RG: { n: 'R1 · R2 · R6', r: 'Compuerta', d: 'R1 (180 Ω, MT2 → pin 6 del MOC3041) y R2 (180 Ω, pin 4 → compuerta de Q2) limitan el disparo del ventilador. R6 (1 kΩ ½ W) va de la compuerta a MT1 de Q1 y evita disparos falsos.' },
  R5: { n: 'R5', r: '180 Ω ½ W', d: 'Va de MT2 de Q1 al pin 6 del MOC3021. Limita la corriente del pulso de compuerta del foco.' },
  R910: { n: 'R9 · R10', r: 'Lado 5 V', d: 'Limitan la corriente del LED interno de cada optoacoplador desde los pines del Arduino.' },
  J46: { n: 'J4 · Hacia control', r: 'D3 · ZC · D5 · GND', d: 'Señales de 5 V que llegan de la PCB de control: disparo del foco (D3), ventilador (D5) y cruce por cero (ZC).' },
  SLOT: { n: 'Ranura de aislamiento', r: 'Barrera', d: 'Corte en la placa que separa el lado de 120 V del lado de 5 V para que no salte un arco.' },

  // PCB de control
  J10: { n: 'J10 · Arduino D4–D9', r: 'Cabecera', d: 'Cables hacia el Arduino UNO: disparo, cruce por cero, ventilador, botones y buzzer.' },
  J11: { n: 'J11 · Arduino D10–A1', r: 'Cabecera', d: 'Resto de pines: I²C del LCD (A4/A5), 5 V, GND y el puerto serie con la S2 (A0/A1).' },
  BZ1: { n: 'BZ1 · Buzzer', r: 'D9', d: 'Suena con las alarmas de temperatura alta, baja o falla de la sonda.', live: (s) => (s.a ? 'Sonando' : 'En silencio') },
  R12: { n: 'R12 · Pull-up 10 kΩ', r: 'ZC', d: 'Mantiene en alto la señal de cruce por cero (D2) hasta que el PC817 la cambia.' },
  R13: { n: 'R13 · Pull-up 4.7 kΩ', r: 'Sonda', d: 'Resistencia que necesita la línea de datos 1-Wire de la DS18B20 (D4) para funcionar.' },
  RDIV: { n: 'R16 · R19 · Divisor', r: '1 kΩ / 2.2 kΩ', d: 'Baja la señal TX del Arduino de 5 V a 3.4 V para no dañar la S2 Mini.' },
  C3: { n: 'C3 · Electrolítico', r: 'Filtro 5 V', d: 'Reserva de energía que suaviza las caídas de 5 V cuando suena el buzzer o arranca el LCD.' },
  C45: { n: 'C4 · C5', r: '100 nF', d: 'Capacitores de desacople. Filtran el ruido de alta frecuencia en la alimentación.' },
  J8: { n: 'J8 · Sonda', r: 'VDD · GND · DQ', d: 'Bornera donde se conecta el cable de la DS18B20.', live: (s) => `${f1(s.t)} °C` },
  J14: { n: 'J14 · Disparo y cruce', r: 'D3 · ZC', d: 'Lleva el pulso de disparo del foco y trae el cruce por cero desde la PCB de potencia (J4 pines 1–2).' },
  J16: { n: 'J16 · Ventilador', r: 'D5 · GND', d: 'Orden de encendido del ventilador hacia el MOC3041 y tierra común (J4 pines 3–4).', live: (s) => (s.v ? 'ON' : 'OFF') },
  J12: { n: 'J12 · Botones', r: 'SET · SUBIR · BAJAR', d: 'Pulsadores del panel para cambiar el set point sin la página.' },
  J9: { n: 'J9 · LCD I²C', r: 'SDA · SCL', d: 'Bus de 4 hilos hacia la pantalla 16×2 del panel frontal.' },
  J15: { n: 'J15 · S2 Mini', r: 'GPIO 17 · 18', d: 'Puerto serie a 9600 baudios con la S2: manda la trama cada segundo y recibe el set point.', live: (s) => `T=${f1(s.t)};SP=${f1(s.sp)}…` },
};

/** Estado en vivo de un componente, o '' si no tiene. Nunca devuelve NaN. */
export function liveText(id, s) {
  const p = PARTS[id];
  return p?.live && s ? p.live(s) : '';
}
