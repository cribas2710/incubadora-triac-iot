/*
  PRUEBA DEL LADO DE 120 V
  - Cuenta los cruces por cero (D2): con red deben ser ~120 por segundo.
  - Dispara el MOC3021 / TRIAC del calefactor (D3) con un retardo fijo.
  - Enciende y apaga el MOC3041 / TRIAC del ventilador (D5).

  Monitor serie a 9600. Escribe y presiona Enter:
    0      -> calefactor apagado
    1 .. 7 -> retardo de disparo en ms (1 = mucha potencia, 7 = poca)
    v      -> ventilador ON / OFF
*/

const byte ZC = 2, FOCO = 3, VENT = 5;

volatile unsigned long cruces = 0, tCruce = 0;
volatile bool disparar = false;
volatile unsigned int retardoUs = 0;   // 0 = calefactor apagado

void cruce() {
  cruces++;
  if (retardoUs) { tCruce = micros(); disparar = true; }
}

void setup() {
  pinMode(ZC, INPUT);
  pinMode(FOCO, OUTPUT); digitalWrite(FOCO, LOW);
  pinMode(VENT, OUTPUT); digitalWrite(VENT, LOW);
  Serial.begin(9600);
  attachInterrupt(digitalPinToInterrupt(ZC), cruce, RISING);
  Serial.println("0 = apagado | 1..7 = retardo en ms (1 = mucha potencia, 7 = poca) | v = ventilador");
}

void loop() {
  // Disparo del TRIAC del calefactor
  noInterrupts();
  bool d = disparar; unsigned long t0 = tCruce; unsigned int r = retardoUs;
  interrupts();
  if (d && micros() - t0 >= r) {
    digitalWrite(FOCO, HIGH); delayMicroseconds(200); digitalWrite(FOCO, LOW);
    disparar = false;
  }

  // Reporte cada segundo
  static unsigned long tp = 0;
  if (millis() - tp >= 1000) {
    tp = millis();
    noInterrupts(); unsigned long c = cruces; cruces = 0; interrupts();
    Serial.print("Cruces/s: "); Serial.print(c);
    Serial.print("  retardo: "); Serial.print(retardoUs / 1000); Serial.print(" ms");
    Serial.print("  ventilador: "); Serial.println(digitalRead(VENT) ? "ON" : "OFF");
  }

  // Comandos
  if (Serial.available()) {
    char c = Serial.read();
    if (c >= '0' && c <= '7') { noInterrupts(); retardoUs = (c - '0') * 1000U; interrupts(); }
    if (c == 'v') digitalWrite(VENT, !digitalRead(VENT));
  }
}
