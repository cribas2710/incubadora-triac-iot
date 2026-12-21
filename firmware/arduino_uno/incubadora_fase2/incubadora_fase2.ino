/*
  INCUBADORA - FASE 2: PROGRAMA COMPLETO
  -------------------------------------------------------------
  Todo lo de la fase 1B + el disparo por angulo de fase del foco:
    - Cruce por cero (PC817) en D2 -> interrupcion.
    - Timer1 cuenta el retardo y da un pulso de 200 us en D3 (MOC3021).
    - La potencia del PI (0-100 %) se convierte en retardo usando la
      curva real de potencia de un recorte de fase (no lineal).
    - Ventilador ON/OFF en D5 (MOC3041, cruce por cero).
    - Sin red (no llegan cruces): el foco no se dispara y el LCD lo avisa.
    - S2 Mini: envia T=..;SP=..;F=..;V=..;A=.. y acepta "SP=38.0".
      Los caracteres hacia la S2 se mandan de uno en uno en momentos
      en que no hay disparo pendiente, para no mover el angulo.

  Pines: D2 ZC, D3 foco, D4 sonda, D5 ventilador, D6/D7/D8 botones,
         D9 buzzer, D10 LED rojo, D12 LED verde, A0/A1 S2, A4/A5 LCD.
  Librerias: OneWire, DallasTemperature, LiquidCrystal I2C (Frank de Brabander).
*/

#include <Wire.h>
#include <LiquidCrystal_I2C.h>
#include <OneWire.h>
#include <DallasTemperature.h>
#include <EEPROM.h>
#include <SoftwareSerial.h>

// ---------------- Pines ----------------
const uint8_t PIN_ZC     = 2;
const uint8_t PIN_FOCO   = 3;   // PD3
const uint8_t PIN_SONDA  = 4;
const uint8_t PIN_VENT   = 5;
const uint8_t BTN_SET    = 6;
const uint8_t BTN_SUBIR  = 7;
const uint8_t BTN_BAJAR  = 8;
const uint8_t PIN_BUZZER = 9;
const uint8_t LED_ROJO   = 10;
const uint8_t LED_VERDE  = 12;
const uint8_t S2_RX      = A0;
const uint8_t S2_TX      = A1;

// ---------------- Configuracion ----------------
#define BUZZER_ACTIVO 1         // 1 = activo, 0 = pasivo (tone)
#define LCD_DIR 0x27            // si el LCD no muestra nada, prueba 0x3F

const float SP_MIN = 30.0, SP_MAX = 40.0, SP_DEF = 37.5;
const float PASO_SP     = 0.1;
const float BANDA_OK    = 0.5;
const float ALARMA_ALTA = 2.0;
const float ALARMA_BAJA = 3.0;
const float VENT_ON     = 0.3;
const float VENT_OFF    = 0.0;

// Control PI (se afina con la carga real: lata+cautin o gabinete+foco)
const float KP = 25.0;   // % por °C
const float KI = 0.5;    // % por °C·s
const float POT_MAX = 80.0;

// Disparo por fase (red de 60 Hz -> semiciclo 8333 us)
const unsigned int SEMICICLO_US = 8333;
const unsigned int ADELANTO_ZC_US = 400; // el pulso del PC817 sube antes del cero real
const unsigned int RET_MIN_US = 800;     // maxima potencia
const unsigned int RET_MAX_US = 7500;    // minima potencia
const unsigned int PULSO_TICKS = 400;    // 200 us (Timer1 a 0.5 us/tick)

const int EEPROM_DIR = 0;

// ---------------- Objetos ----------------
LiquidCrystal_I2C lcd(LCD_DIR, 16, 2);
OneWire oneWire(PIN_SONDA);
DallasTemperature sensores(&oneWire);
SoftwareSerial s2(S2_RX, S2_TX);

// ---------------- Estado ----------------
float temp = NAN, setpoint = SP_DEF;
float integral = 0, potencia = 0;
bool  ventOn = false, sensorOK = false, editando = false;
bool  llegoAlSP = false, silenciado = false, redOK = false;
enum Alarma { NINGUNA, ALTA, BAJA, SENSOR } alarma = NINGUNA;
unsigned long tPedido = 0, tControl = 0, tLcd = 0, tS2 = 0;
uint16_t tablaRet[101];          // retardo en us para 0..100 % de potencia

// Compartido con las interrupciones
volatile uint16_t ticksDisparo = 0;       // 0 = foco apagado
volatile uint16_t retardoTotalUs = 0;
volatile uint8_t  estadoPulso = 0;
volatile unsigned long tUltZC = 0, tEventoZC = 0, tEventoPulso = 0;
volatile bool flagZC = false, flagPulso = false;

// Envio a la S2 caracter por caracter
char txBuf[48]; uint8_t txLen = 0, txPos = 0;
char rxBuf[16]; uint8_t rxLen = 0;

// Botones (antes de cualquier funcion, para los prototipos del IDE)
struct Boton { uint8_t pin; bool estable; bool lectura; unsigned long tCambio, tPres, tRep; };
Boton bSet   = {BTN_SET,   HIGH, HIGH, 0, 0, 0};
Boton bSubir = {BTN_SUBIR, HIGH, HIGH, 0, 0, 0};
Boton bBajar = {BTN_BAJAR, HIGH, HIGH, 0, 0, 0};

// ---------------- Interrupciones ----------------
void isrCruce() {
  unsigned long ahora = micros();
  if (ahora - tUltZC < 4000) return;      // filtra rebotes
  tUltZC = ahora;
  tEventoZC = ahora; flagZC = true;
  if (ticksDisparo) {
    TCNT1 = 0;
    OCR1A = ticksDisparo;
    TIFR1 = _BV(OCF1A);
    estadoPulso = 0;
    TIMSK1 |= _BV(OCIE1A);
  }
}

ISR(TIMER1_COMPA_vect) {
  if (estadoPulso == 0) {                 // inicio del pulso de compuerta
    PORTD |= _BV(PD3);
    OCR1A = TCNT1 + PULSO_TICKS;
    estadoPulso = 1;
  } else {                                // fin del pulso
    PORTD &= ~_BV(PD3);
    TIMSK1 &= ~_BV(OCIE1A);
    tEventoPulso = micros(); flagPulso = true;
  }
}

// ---------------- Potencia -> retardo ----------------
// Fraccion de potencia de un recorte de fase con angulo a (0..pi)
float potenciaDeAngulo(float a) { return 1.0 - a / PI + sin(2.0 * a) / (2.0 * PI); }

void calcularTabla() {
  for (int i = 0; i <= 100; i++) {
    float objetivo = i / 100.0, lo = 0, hi = PI;
    for (int k = 0; k < 30; k++) {        // biseccion
      float m = (lo + hi) / 2;
      if (potenciaDeAngulo(m) > objetivo) lo = m; else hi = m;
    }
    float us = (lo + hi) / 2 / PI * SEMICICLO_US;
    tablaRet[i] = (uint16_t)constrain(us, RET_MIN_US, RET_MAX_US);
  }
}

void aplicarDisparo() {
  int idx = (int)(potencia + 0.5);
  uint16_t r = (redOK && idx >= 1) ? tablaRet[constrain(idx, 0, 100)] : 0;
  uint16_t total = r ? r + ADELANTO_ZC_US : 0;
  noInterrupts();
  ticksDisparo = total * 2;
  retardoTotalUs = total;
  interrupts();
}

bool presionado(Boton &b, bool repetir) {
  unsigned long ahora = millis();
  bool r = digitalRead(b.pin);
  if (r != b.lectura) { b.lectura = r; b.tCambio = ahora; }
  if (ahora - b.tCambio > 30 && b.estable != b.lectura) {
    b.estable = b.lectura;
    if (b.estable == LOW) { b.tPres = b.tRep = ahora; return true; }
  }
  if (repetir && b.estable == LOW && ahora - b.tPres > 600 && ahora - b.tRep > 120) {
    b.tRep = ahora; return true;
  }
  return false;
}

// ---------------- Buzzer y EEPROM ----------------
void buzzer(bool on) {
#if BUZZER_ACTIVO
  digitalWrite(PIN_BUZZER, on);
#else
  if (on) tone(PIN_BUZZER, 2500); else noTone(PIN_BUZZER);
#endif
}
void bip(int ms) { buzzer(true); delay(ms); buzzer(false); }

void cargarSetpoint() {
  float v; EEPROM.get(EEPROM_DIR, v);
  setpoint = (isnan(v) || v < SP_MIN || v > SP_MAX) ? SP_DEF : v;
}
void guardarSetpoint() {
  float v; EEPROM.get(EEPROM_DIR, v);
  if (v != setpoint) EEPROM.put(EEPROM_DIR, setpoint);
}

// ---------------- Setup ----------------
void setup() {
  pinMode(PIN_FOCO, OUTPUT); digitalWrite(PIN_FOCO, LOW);
  pinMode(PIN_VENT, OUTPUT); digitalWrite(PIN_VENT, LOW);
  pinMode(PIN_ZC, INPUT);              // pull-up externo R12 (10 k)
  pinMode(PIN_BUZZER, OUTPUT);
  pinMode(LED_ROJO, OUTPUT);
  pinMode(LED_VERDE, OUTPUT);
  pinMode(BTN_SET, INPUT_PULLUP);
  pinMode(BTN_SUBIR, INPUT_PULLUP);
  pinMode(BTN_BAJAR, INPUT_PULLUP);

  Serial.begin(9600);
  s2.begin(9600);
  pinMode(S2_RX, INPUT);               // sin pull-up a 5 V hacia la S2

  calcularTabla();

  // Timer1 en modo normal, 0.5 us por tick (prescaler 8)
  noInterrupts();
  TCCR1A = 0; TCCR1B = _BV(CS11); TIMSK1 = 0;
  interrupts();
  attachInterrupt(digitalPinToInterrupt(PIN_ZC), isrCruce, RISING);

  lcd.init(); lcd.backlight();
  lcd.setCursor(0, 0); lcd.print("  INCUBADORA    ");
  lcd.setCursor(0, 1); lcd.print(" Fase 2 completa");
  digitalWrite(LED_ROJO, HIGH); delay(300);
  digitalWrite(LED_ROJO, LOW); digitalWrite(LED_VERDE, HIGH); delay(300);
  digitalWrite(LED_VERDE, LOW);
  bip(100);

  cargarSetpoint();
  sensores.begin();
  sensores.setResolution(12);
  sensores.setWaitForConversion(false);
  sensores.requestTemperatures();
  tPedido = millis();

  delay(700);
  lcd.clear();
  Serial.println("T,SP,Foco%");
}

// ---------------- Sensor ----------------
bool leerSensor() {
  if (millis() - tPedido < 800) return false;
  float t = sensores.getTempCByIndex(0);
  sensores.requestTemperatures();
  tPedido = millis();
  if (t == DEVICE_DISCONNECTED_C || t < -20 || t > 100) { sensorOK = false; temp = NAN; }
  else { sensorOK = true; temp = t; }
  return true;
}

// ---------------- Control PI + ventilador + alarmas ----------------
void controlar() {
  unsigned long ahora = millis();
  float dt = (tControl == 0) ? 0.8 : (ahora - tControl) / 1000.0;
  tControl = ahora;

  if (!sensorOK) { potencia = 0; integral = 0; ventOn = true; alarma = SENSOR; return; }

  float error = setpoint - temp;
  float p = KP * error;
  float salida = p + integral;
  if ((salida < 100 || error < 0) && (salida > 0 || error > 0)) {
    integral += KI * error * dt;
    integral = constrain(integral, 0, POT_MAX);
  }
  potencia = constrain(p + integral, 0, POT_MAX);

  if (temp > setpoint + VENT_ON) ventOn = true;
  else if (temp < setpoint + VENT_OFF) ventOn = false;

  if (temp >= setpoint - 0.2) llegoAlSP = true;
  Alarma nueva = NINGUNA;
  if (temp > setpoint + ALARMA_ALTA) { nueva = ALTA; potencia = 0; ventOn = true; }
  else if (llegoAlSP && temp < setpoint - ALARMA_BAJA) nueva = BAJA;
  if (nueva == NINGUNA) silenciado = false;
  alarma = nueva;
}

// ---------------- Salidas ----------------
void actualizarSalidas() {
  noInterrupts(); unsigned long u = tUltZC; interrupts();
  redOK = (u != 0) && (micros() - u < 100000UL);   // hubo cruce en los ultimos 100 ms

  aplicarDisparo();
  digitalWrite(PIN_VENT, ventOn);

  bool enRango = sensorOK && fabs(temp - setpoint) <= BANDA_OK;
  digitalWrite(LED_VERDE, enRango);
  bool parpadeo = (millis() / 250) % 2;
  if (alarma != NINGUNA) digitalWrite(LED_ROJO, parpadeo);
  else digitalWrite(LED_ROJO, !enRango);

  bool sonar = (alarma != NINGUNA) && !silenciado && ((millis() / 500) % 2);
  buzzer(sonar);
}

// ---------------- Botones ----------------
void leerBotones() {
  bool s = presionado(bSet, false);
  bool up = presionado(bSubir, true);
  bool dn = presionado(bBajar, true);

  if ((s || up || dn) && alarma != NINGUNA && !silenciado) { silenciado = true; return; }
  if (s) {
    editando = !editando;
    if (!editando) { guardarSetpoint(); bip(60); }
    lcd.clear(); tLcd = 0;
  }
  if (editando && (up || dn)) {
    setpoint += up ? PASO_SP : -PASO_SP;
    setpoint = constrain(setpoint, SP_MIN, SP_MAX);
    setpoint = round(setpoint * 10) / 10.0;
    tLcd = 0;
  }
}

// ---------------- LCD ----------------
void mostrar() {
  if (millis() - tLcd < 300) return;
  tLcd = millis();
  char a[8], b[8];

  if (editando) {
    dtostrf(setpoint, 4, 1, a);
    lcd.setCursor(0, 0); lcd.print("Ajustar SP:"); lcd.print(a); lcd.print("C");
    lcd.setCursor(0, 1); lcd.print("+/-  SET=guardar");
    return;
  }

  lcd.setCursor(0, 0);
  if (sensorOK) { dtostrf(temp, 4, 1, a); lcd.print("T:"); lcd.print(a); lcd.print("C "); }
  else lcd.print("T:--.-C ");
  dtostrf(setpoint, 4, 1, b);
  lcd.print("SP:"); lcd.print(b); lcd.print("C");

  lcd.setCursor(0, 1);
  bool mostrarAlarma = (alarma != NINGUNA) && ((millis() / 1000) % 2);
  char l[17];
  if (mostrarAlarma) {
    if (alarma == ALTA)   lcd.print("!! TEMP. ALTA !!");
    if (alarma == BAJA)   lcd.print("!! TEMP. BAJA !!");
    if (alarma == SENSOR) lcd.print("!! SIN SENSOR !!");
  } else if (!redOK) {
    snprintf(l, sizeof(l), "Sin red  V:%s  ", ventOn ? "ON " : "OFF");
    lcd.print(l);
  } else {
    snprintf(l, sizeof(l), "Foco:%3d%% V:%s ", (int)potencia, ventOn ? "ON " : "OFF");
    lcd.print(l);
  }
}

// ---------------- S2 Mini ----------------
void prepararS2() {
  if (millis() - tS2 < 1000 || txPos < txLen) return;
  tS2 = millis();
  char t[8], sp[8];
  if (sensorOK) dtostrf(temp, 1, 1, t); else strcpy(t, "nan");
  dtostrf(setpoint, 1, 1, sp);
  snprintf(txBuf, sizeof(txBuf), "T=%s;SP=%s;F=%d;V=%d;A=%d\n", t, sp, (int)potencia, ventOn ? 1 : 0, (int)alarma);
  txLen = strlen(txBuf); txPos = 0;
}

// Manda un caracter solo cuando no va a retrasar un disparo (cada uno tarda ~1 ms)
void enviarS2Caracter() {
  if (txPos >= txLen) return;
  noInterrupts();
  bool fz = flagZC, fp = flagPulso;
  unsigned long ez = tEventoZC, ep = tEventoPulso;
  unsigned int total = retardoTotalUs;
  flagZC = false; flagPulso = false;
  interrupts();

  unsigned long ahora = micros();
  bool ok = false;
  if (!redOK || total == 0) ok = true;                                   // no hay disparos
  else if (fz && total > 1700 && ahora - ez < 300) ok = true;            // antes del disparo
  else if (fp && (SEMICICLO_US - total - 200) > 1400 && ahora - ep < 300) ok = true; // despues
  if (ok) s2.write(txBuf[txPos++]);
}

// Comando desde la S2: "SP=38.0"
void leerS2() {
  while (s2.available()) {
    char c = s2.read();
    if (c == '\n' || c == '\r') {
      rxBuf[rxLen] = 0;
      if (rxLen > 3 && strncmp(rxBuf, "SP=", 3) == 0) {
        float v = atof(rxBuf + 3);
        if (v >= SP_MIN && v <= SP_MAX) {
          setpoint = round(v * 10) / 10.0;
          guardarSetpoint();
          tLcd = 0;
        }
      }
      rxLen = 0;
    } else if (rxLen < sizeof(rxBuf) - 1) rxBuf[rxLen++] = c;
  }
}

// ---------------- Loop ----------------
void loop() {
  leerBotones();
  leerS2();

  if (leerSensor()) {
    controlar();
    if (sensorOK) Serial.print(temp, 2); else Serial.print("nan");
    Serial.print(','); Serial.print(setpoint, 1);
    Serial.print(','); Serial.println(potencia, 0);
  }

  actualizarSalidas();
  mostrar();
  prepararS2();
  enviarS2Caracter();
}
