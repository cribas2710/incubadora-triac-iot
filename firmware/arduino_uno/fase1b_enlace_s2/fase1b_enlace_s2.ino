/*
  S2 MINI - RECEPTOR DE PRUEBA
  Recibe del Arduino (9600 baudios) lineas como:
    T=25.3;SP=37.5;F=100;V=0;A=0
  y las muestra ordenadas en el Monitor serie (115200).
  LED azul (GPIO15): parpadea con cada linea recibida.

  Placa: LOLIN S2 Mini · USB CDC On Boot: Enabled
  Cables: GPIO18 (RX) <- divisor R16/R19 <- A1 del Arduino
          GPIO17 (TX) -> A0 del Arduino
          GND comun
*/

const int PIN_RX = 18;
const int PIN_TX = 17;
const int LED    = 15;

String linea;
unsigned long tUltima = 0, tAviso = 0;

void setup() {
  Serial.begin(115200);
  Serial1.begin(9600, SERIAL_8N1, PIN_RX, PIN_TX);
  pinMode(LED, OUTPUT);
  delay(1500);
  Serial.println("S2 Mini lista. Esperando datos del Arduino...");
}

// Saca el valor de una clave en "T=25.3;SP=37.5;..."
String valor(const String &l, const String &clave) {
  int i = l.indexOf(clave + "=");
  if (i < 0) return "?";
  i += clave.length() + 1;
  int f = l.indexOf(';', i);
  return f < 0 ? l.substring(i) : l.substring(i, f);
}

void procesar(const String &l) {
  const char *alarmas[] = {"ninguna", "TEMP. ALTA", "TEMP. BAJA", "SIN SENSOR"};
  int a = valor(l, "A").toInt();
  if (a < 0 || a > 3) a = 0;
  Serial.printf("Recibido: %-32s | T %s C  SP %s C  Foco %s %%  Vent %s  Alarma %s\n",
                l.c_str(), valor(l, "T").c_str(), valor(l, "SP").c_str(), valor(l, "F").c_str(),
                valor(l, "V") == "1" ? "ON" : "OFF", alarmas[a]);
  digitalWrite(LED, HIGH); delay(40); digitalWrite(LED, LOW);
  tUltima = millis();
}

void loop() {
  while (Serial1.available()) {
    char c = Serial1.read();
    if (c == '\n') { linea.trim(); if (linea.length()) procesar(linea); linea = ""; }
    else if (c >= 32 && c < 127 && linea.length() < 60) linea += c;
    else if (c != '\r') { Serial.println("Dato raro: revisa GND comun y velocidad (9600)"); linea = ""; }
  }
  if (millis() - tUltima > 3000 && millis() - tAviso > 3000) {
    tAviso = millis();
    Serial.println("Sin datos hace 3 s: revisa A1 -> R16 -> GPIO18, GND comun y que el Arduino este encendido");
  }
}
