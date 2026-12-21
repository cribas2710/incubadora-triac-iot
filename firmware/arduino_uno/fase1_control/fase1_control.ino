/*
  INCUBADORA - FASE 1B: CONTROL + ENLACE CON LA S2 MINI
  -----------------------------------------------------
  Prueba todo lo de 5 V sin conectar nada de 120 V:
    - Sensor DS18B20 (D4)        - LCD 16x2 I2C (A4 SDA, A5 SCL)
    - Botones SET/SUBIR/BAJAR    - LED rojo (D10) y LED verde (D12)
    - Buzzer (D9)
    - Enlace serie con la S2 Mini: A1 (TX, por divisor 1k/2.2k) -> GPIO18,
      GPIO17 -> A0 (RX). GND comun. Envia una linea por segundo:
      T=25.3;SP=37.5;F=100;V=0;A=0   (A: 0 ok, 1 alta, 2 baja, 3 sensor)
  El control PI ya calcula la potencia del foco (0-100 %) y si el
  ventilador debe encenderse. En esta fase solo se MUESTRA en el LCD
  y se ve en D3 / D5 (puedes poner un LED + 220 ohm en cada uno).
  En la fase 2 se reemplaza la salida de D3 por el disparo por fase.

  Librerias (Herramientas > Administrar bibliotecas):
    - OneWire                  (Paul Stoffregen)
    - DallasTemperature        (Miles Burton)
    - LiquidCrystal I2C        (Frank de Brabander)
*/

#include <Wire.h>
#include <LiquidCrystal_I2C.h>
#include <OneWire.h>
#include <DallasTemperature.h>
#include <EEPROM.h>
#include <SoftwareSerial.h>

// ---------------- Pines (iguales a la PCB de control) ----------------
const uint8_t PIN_ZC     = 2;   // cruce por cero (fase 2)
const uint8_t PIN_FOCO   = 3;   // MOC3021 -> TRIAC del foco
const uint8_t PIN_SONDA  = 4;   // DS18B20 (DQ) con 4.7 k a 5 V
const uint8_t PIN_VENT   = 5;   // MOC3041 -> TRIAC del ventilador
const uint8_t BTN_SET    = 6;
const uint8_t BTN_SUBIR  = 7;
const uint8_t BTN_BAJAR  = 8;
const uint8_t PIN_BUZZER = 9;
const uint8_t LED_ROJO   = 10;
const uint8_t LED_VERDE  = 12;
const uint8_t S2_RX      = A0;  // <- GPIO17 de la S2
const uint8_t S2_TX      = A1;  // -> divisor -> GPIO18 de la S2

// ---------------- Configuracion ----------------
#define BUZZER_ACTIVO 1         // 1 = buzzer activo, 0 = pasivo (usa tone)
#define LCD_DIR 0x27            // si el LCD no muestra nada, prueba 0x3F

const float SP_MIN = 30.0, SP_MAX = 40.0, SP_DEF = 37.5;  // °C
const float PASO_SP     = 0.1;   // °C por pulsacion
const float BANDA_OK    = 0.5;   // ± °C para considerar "en rango" (LED verde)
const float ALARMA_ALTA = 2.0;   // alarma si T > SP + 2.0
const float ALARMA_BAJA = 3.0;   // alarma si T < SP - 3.0 (solo despues de llegar al SP)
const float VENT_ON     = 0.3;   // ventilador ON si T > SP + 0.3
const float VENT_OFF    = 0.0;   // ventilador OFF si T < SP

// Control PI (punto de partida; se afina con la incubadora real)
const float KP = 25.0;   // % por °C de error
const float KI = 0.5;    // % por (°C * s)

const int EEPROM_DIR = 0;

// ---------------- Objetos ----------------
LiquidCrystal_I2C lcd(LCD_DIR, 16, 2);
OneWire oneWire(PIN_SONDA);
DallasTemperature sensores(&oneWire);
SoftwareSerial s2(S2_RX, S2_TX);

// ---------------- Estado ----------------
float temp = NAN, setpoint = SP_DEF;
float integral = 0, potencia = 0;   // potencia del foco en %
bool  ventOn = false, sensorOK = false, editando = false;
bool  llegoAlSP = false, silenciado = false;
enum Alarma { NINGUNA, ALTA, BAJA, SENSOR } alarma = NINGUNA;
unsigned long tPedido = 0, tControl = 0, tLcd = 0, tS2 = 0;

// ---------------- Botones con antirrebote y repeticion ----------------
struct Boton {
  uint8_t pin; bool estable; bool lectura;
  unsigned long tCambio, tPres, tRep;
};
Boton bSet   = {BTN_SET,   HIGH, HIGH, 0, 0, 0};
Boton bSubir = {BTN_SUBIR, HIGH, HIGH, 0, 0, 0};
Boton bBajar = {BTN_BAJAR, HIGH, HIGH, 0, 0, 0};

// true al presionar; si 'repetir', tambien repite mientras se mantiene
bool presionado(Boton &b, bool repetir) {
  unsigned long ahora = millis();
  bool r = digitalRead(b.pin);
  if (r != b.lectura) { b.lectura = r; b.tCambio = ahora; }
  if (ahora - b.tCambio > 30 && b.estable != b.lectura) {
    b.estable = b.lectura;
    if (b.estable == LOW) { b.tPres = b.tRep = ahora; return true; }
  }
  if (repetir && b.estable == LOW && ahora - b.tPres > 600 && ahora - b.tRep > 120) {
    b.tRep = ahora;
    return true;
  }
  return false;
}

// ---------------- Buzzer ----------------
void buzzer(bool on) {
#if BUZZER_ACTIVO
  digitalWrite(PIN_BUZZER, on);
#else
  if (on) tone(PIN_BUZZER, 2500); else noTone(PIN_BUZZER);
#endif
}

void bip(int ms) { buzzer(true); delay(ms); buzzer(false); }

// ---------------- EEPROM ----------------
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
  Serial.begin(9600);
  s2.begin(9600);

  pinMode(PIN_ZC, INPUT);              // pull-up externo (R12) en la placa
  pinMode(PIN_FOCO, OUTPUT);
  pinMode(PIN_VENT, OUTPUT);
  pinMode(PIN_BUZZER, OUTPUT);
  pinMode(LED_ROJO, OUTPUT);
  pinMode(LED_VERDE, OUTPUT);
  pinMode(BTN_SET, INPUT_PULLUP);
  pinMode(BTN_SUBIR, INPUT_PULLUP);
  pinMode(BTN_BAJAR, INPUT_PULLUP);
  analogWrite(PIN_FOCO, 0);
  digitalWrite(PIN_VENT, LOW);

  lcd.init();
  lcd.backlight();
  lcd.setCursor(0, 0); lcd.print("  INCUBADORA   ");
  lcd.setCursor(0, 1); lcd.print(" Fase 1 control ");

  // Prueba de LEDs y buzzer al encender
  digitalWrite(LED_ROJO, HIGH); delay(300);
  digitalWrite(LED_ROJO, LOW);  digitalWrite(LED_VERDE, HIGH); delay(300);
  digitalWrite(LED_VERDE, LOW);
  bip(100);

  cargarSetpoint();

  sensores.begin();
  sensores.setResolution(12);           // 0.0625 °C, 750 ms por lectura
  sensores.setWaitForConversion(false); // no bloquear el programa
  sensores.requestTemperatures();
  tPedido = millis();

  delay(700);
  lcd.clear();
  Serial.println("T,SP,Foco%");
}

// ---------------- Lectura del sensor (sin bloquear) ----------------
bool leerSensor() {
  if (millis() - tPedido < 800) return false;
  float t = sensores.getTempCByIndex(0);
  sensores.requestTemperatures();
  tPedido = millis();

  if (t == DEVICE_DISCONNECTED_C || t < -20 || t > 100) {
    sensorOK = false;
    temp = NAN;
  } else {
    sensorOK = true;
    temp = t;
  }
  return true;
}

// ---------------- Control PI + ventilador + alarmas ----------------
void controlar() {
  unsigned long ahora = millis();
  float dt = (tControl == 0) ? 0.8 : (ahora - tControl) / 1000.0;
  tControl = ahora;

  if (!sensorOK) {                       // seguridad: sin sensor, foco apagado
    potencia = 0; integral = 0; ventOn = true;
    alarma = SENSOR;
    return;
  }

  float error = setpoint - temp;

  // PI con anti-windup: solo integra si la salida no esta saturada
  float p = KP * error;
  float salida = p + integral;
  if ((salida < 100 || error < 0) && (salida > 0 || error > 0)) {
    integral += KI * error * dt;
    integral = constrain(integral, 0, 100);
  }
  potencia = constrain(p + integral, 0, 100);

  // Ventilador con histeresis
  if (temp > setpoint + VENT_ON) ventOn = true;
  else if (temp < setpoint + VENT_OFF) ventOn = false;

  // Alarmas
  if (temp >= setpoint - 0.2) llegoAlSP = true;
  Alarma nueva = NINGUNA;
  if (temp > setpoint + ALARMA_ALTA) { nueva = ALTA; potencia = 0; ventOn = true; }
  else if (llegoAlSP && temp < setpoint - ALARMA_BAJA) nueva = BAJA;
  if (nueva == NINGUNA) silenciado = false;   // se reactiva para la proxima
  alarma = nueva;
}

// ---------------- Salidas ----------------
void actualizarSalidas() {
  // FASE 1: D3 con PWM solo para VER la potencia en un LED.
  analogWrite(PIN_FOCO, (int)(potencia * 2.55));
  digitalWrite(PIN_VENT, ventOn);

  bool enRango = sensorOK && fabs(temp - setpoint) <= BANDA_OK;
  digitalWrite(LED_VERDE, enRango);

  // Rojo: fijo si esta fuera de rango, parpadea si hay alarma
  bool parpadeo = (millis() / 250) % 2;
  if (alarma != NINGUNA) digitalWrite(LED_ROJO, parpadeo);
  else digitalWrite(LED_ROJO, !enRango);

  // Buzzer: pitidos intermitentes mientras haya alarma sin silenciar
  bool sonar = (alarma != NINGUNA) && !silenciado && ((millis() / 500) % 2);
  buzzer(sonar);
}

// ---------------- Botones ----------------
void leerBotones() {
  bool s = presionado(bSet, false);
  bool up = presionado(bSubir, true);
  bool dn = presionado(bBajar, true);

  if ((s || up || dn) && alarma != NINGUNA && !silenciado) {
    silenciado = true;                   // cualquier boton silencia la alarma
    return;
  }

  if (s) {
    editando = !editando;
    if (!editando) { guardarSetpoint(); bip(60); }
    lcd.clear();
    tLcd = 0;
  }
  if (editando && (up || dn)) {
    setpoint += up ? PASO_SP : -PASO_SP;
    setpoint = constrain(setpoint, SP_MIN, SP_MAX);
    setpoint = round(setpoint * 10) / 10.0;
    tLcd = 0;                            // refrescar ya
  }
}

// ---------------- LCD ----------------
void mostrar() {
  if (millis() - tLcd < 300) return;
  tLcd = millis();
  char a[8], b[8];

  if (editando) {
    dtostrf(setpoint, 4, 1, a);
    lcd.setCursor(0, 0); lcd.print("Ajustar SP:");
    lcd.print(a); lcd.print("C");
    lcd.setCursor(0, 1); lcd.print("+/-  SET=guardar");
    return;
  }

  // Linea 1:  T:37.4C SP:37.5C
  lcd.setCursor(0, 0);
  if (sensorOK) { dtostrf(temp, 4, 1, a); lcd.print("T:"); lcd.print(a); lcd.print("C "); }
  else lcd.print("T:--.-C ");
  dtostrf(setpoint, 4, 1, b);
  lcd.print("SP:"); lcd.print(b); lcd.print("C");

  // Linea 2: estado o alarma
  lcd.setCursor(0, 1);
  bool mostrarAlarma = (alarma != NINGUNA) && ((millis() / 1000) % 2);
  if (mostrarAlarma) {
    if (alarma == ALTA)   lcd.print("!! TEMP. ALTA !!");
    if (alarma == BAJA)   lcd.print("!! TEMP. BAJA !!");
    if (alarma == SENSOR) lcd.print("!! SIN SENSOR !!");
  } else {
    char l[17];
    snprintf(l, sizeof(l), "Foco:%3d%% V:%s ", (int)potencia, ventOn ? "ON " : "OFF");
    lcd.print(l);
  }
}

// ---------------- Envio a la S2 Mini ----------------
void enviarS2() {
  if (millis() - tS2 < 1000) return;
  tS2 = millis();
  char t[8], sp[8];
  if (sensorOK) dtostrf(temp, 1, 1, t); else strcpy(t, "nan");
  dtostrf(setpoint, 1, 1, sp);
  char l[48];
  snprintf(l, sizeof(l), "T=%s;SP=%s;F=%d;V=%d;A=%d\n", t, sp, (int)potencia, ventOn ? 1 : 0, (int)alarma);
  s2.print(l);
}

// ---------------- Loop ----------------
void loop() {
  leerBotones();

  if (leerSensor()) {
    controlar();
    // Para el Serial Plotter: Herramientas > Serial Plotter
    if (sensorOK) Serial.print(temp, 2); else Serial.print("nan");
    Serial.print(','); Serial.print(setpoint, 1);
    Serial.print(','); Serial.println(potencia, 0);
  }

  actualizarSalidas();
  mostrar();
  enviarS2();
}
