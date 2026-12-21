/*
  Incubadora TRIAC · LOLIN S2 Mini (ESP32-S2) · VERSIÓN EMBEBIDA
  --------------------------------------------------------------
  Igual que s2_mini_incubadora.ino, pero la página va DENTRO del programa (web_files.h).
  No necesita el sistema de archivos de la placa ni el plugin "Sketch Data Upload":
  se sube una sola vez y listo.

  - Crea la red WiFi "Incubadora" (clave incubadora2026) y sirve la página en http://192.168.4.1
  - Recibe del Arduino UNO una línea por segundo:  T=25.3;SP=37.5;F=100;V=0;A=0
  - API:
      GET  /api/status    -> {"ok":true,"raw":"T=...","seq":12,"age_ms":340,"uptime_ms":...,"clients":1,"pending_sp":null}
      POST /api/setpoint  body: sp=37.6   -> {"ok":true,"sp":37.6}
    El setpoint se reenvía al Arduino como "SP=37.6\n" por GPIO17 -> A0 del UNO.

  Conexiones:
    GPIO18 (RX) <- divisor 1k/2.2k <- A1 del UNO (TX SoftwareSerial)
    GPIO17 (TX) -> A0 del UNO (RX SoftwareSerial, 3.3 V es "alto" para el UNO)
    GND común. La S2 se alimenta por su propio USB-C; NUNCA unir el 5V del Arduino.

  Arduino IDE:
    Placa: "LOLIN S2 Mini" · USB CDC On Boot: Enabled
    Partition Scheme: "Default 4MB with spiffs". Si al compilar dice "Sketch too big",
    elegir "Huge APP (3MB No OTA/1MB SPIFFS)".
    Modo carga: mantener 0, presionar RST, soltar, elegir el COM nuevo, subir y luego RST.

  Si se cambia algo en web/:  node tools/build_embebido.mjs  (regenera web_files.h)
*/
#include <WiFi.h>
#include <esp_system.h>
#include <WebServer.h>
#include "web_files.h"

const char *AP_SSID = "Incubadora";
const char *AP_PASS = "incubadora2026";   // mínimo 8 caracteres
const int   LED_PIN = 15;                 // LED interno de la S2 Mini

const float SP_MIN = 30.0, SP_MAX = 40.0;
const uint8_t SP_MAX_TRIES = 4;            // reintentos si el Arduino no confirma

WebServer server(80);

String   lineBuf;
String   lastFrame;
uint32_t lastFrameMs = 0;
uint32_t frameSeq = 0;
uint32_t ledOffAt = 0;

float    pendingSp = NAN;                  // setpoint pedido por la web y aún no confirmado
uint8_t  pendingTries = 0;

/* ------------------------------------------------------------------ */
/* Enlace serie con el Arduino                                         */
/* ------------------------------------------------------------------ */
float frameSetpoint(const String &f) {
  int i = f.indexOf("SP=");
  if (i < 0) return NAN;
  return f.substring(i + 3).toFloat();    // toFloat se detiene en el ';'
}

void sendSetpointToArduino(float sp) {
  char cmd[16];
  snprintf(cmd, sizeof(cmd), "SP=%.1f\n", sp);
  Serial1.print(cmd);
  Serial.print("-> Arduino: ");
  Serial.print(cmd);
}

void onFrame(const String &f) {
  lastFrame = f;
  lastFrameMs = millis();
  frameSeq++;
  digitalWrite(LED_PIN, HIGH);
  ledOffAt = millis() + 40;

  // SoftwareSerial del UNO no puede recibir mientras transmite. Justo después de una
  // trama completa el UNO queda ~1 s sin transmitir: es el momento seguro para enviar.
  if (!isnan(pendingSp)) {
    float sp = frameSetpoint(f);
    if (fabs(sp - pendingSp) < 0.05) {
      Serial.println("Setpoint confirmado por el Arduino");
      pendingSp = NAN;
    } else if (pendingTries < SP_MAX_TRIES) {
      pendingTries++;
      sendSetpointToArduino(pendingSp);
    } else {
      Serial.println("El Arduino no confirmó el setpoint; se descarta");
      pendingSp = NAN;
    }
  }
}

void readArduino() {
  while (Serial1.available()) {
    char c = (char)Serial1.read();
    if (c == '\n') {
      lineBuf.trim();
      if (lineBuf.startsWith("T=")) onFrame(lineBuf);
      lineBuf = "";
    } else if (c != '\r') {
      if (lineBuf.length() < 96) lineBuf += c;
      else lineBuf = "";                   // línea basura demasiado larga
    }
  }
}

/* ------------------------------------------------------------------ */
/* API                                                                 */
/* ------------------------------------------------------------------ */
void cors() {
  // Permite probar la página desde la laptop (http://localhost:8080) contra la S2 Mini
  server.sendHeader("Access-Control-Allow-Origin", "*");
  server.sendHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  server.sendHeader("Access-Control-Allow-Headers", "Content-Type");
  server.sendHeader("Cache-Control", "no-store");
}

void handleStatus() {
  cors();
  String j = "{\"ok\":true,\"raw\":\"";
  j += lastFrame;
  j += "\",\"seq\":";
  j += frameSeq;
  j += ",\"age_ms\":";
  j += lastFrame.length() ? (long)(millis() - lastFrameMs) : -1L;
  j += ",\"uptime_ms\":";
  j += millis();
  j += ",\"clients\":";
  j += WiFi.softAPgetStationNum();
  j += ",\"pending_sp\":";
  j += isnan(pendingSp) ? String("null") : String(pendingSp, 1);
  j += "}";
  server.send(200, "application/json", j);
}

void handleSetpoint() {
  cors();
  String arg = server.arg("sp");
  arg.replace(',', '.');
  float sp = arg.toFloat();
  bool numeric = arg.length() > 0 && (isdigit(arg[0]) || arg[0] == '.');
  if (!numeric || sp < SP_MIN || sp > SP_MAX) {
    server.send(400, "application/json", "{\"ok\":false,\"error\":\"Rango permitido 30.0-40.0 C\"}");
    return;
  }
  sp = roundf(sp * 10.0f) / 10.0f;
  if (!lastFrame.length() || millis() - lastFrameMs > 3500) {
    server.send(503, "application/json", "{\"ok\":false,\"error\":\"El Arduino no esta enviando tramas\"}");
    return;
  }
  pendingSp = sp;
  pendingTries = 0;   // se envía tras la próxima trama completa (ver onFrame)
  String j = "{\"ok\":true,\"sp\":" + String(sp, 1) + "}";
  server.send(200, "application/json", j);
}

void handleOptions() {
  cors();
  server.send(204);
}

/* ------------------------------------------------------------------ */
/* Archivos de la página (embebidos en web_files.h)                    */
/* ------------------------------------------------------------------ */
void handleFile() {
  String path = server.uri();
  if (path.endsWith("/")) path += "index.html";
  for (size_t k = 0; k < WEB_FILES_COUNT; k++) {
    const WebFile &w = WEB_FILES[k];
    if (path != w.path) continue;
    if (w.gz) server.sendHeader("Content-Encoding", "gzip");
    server.sendHeader("Cache-Control", path.endsWith(".html") ? "no-cache" : "max-age=86400");
    server.send_P(200, w.mime, (const char *)w.data, w.len);
    return;
  }
  server.send(404, "text/plain", "No encontrado: " + server.uri());
}

/* ------------------------------------------------------------------ */
void setup() {
  Serial.begin(115200);
  delay(300);
  Serial.print("Arranque. Motivo del reinicio: ");
  Serial.println((int)esp_reset_reason());   // 1=encendido, 3=software, 4/5/6=watchdog, 9=brownout (bajo voltaje)
  pinMode(LED_PIN, OUTPUT);
  Serial1.begin(9600, SERIAL_8N1, 18, 17);   // RX=18, TX=17

  WiFi.mode(WIFI_AP);
  WiFi.softAPConfig(IPAddress(192, 168, 4, 1), IPAddress(192, 168, 4, 1), IPAddress(255, 255, 255, 0));
  WiFi.softAP(AP_SSID, AP_PASS, 6, 0, 4);   // canal 6, red visible, hasta 4 clientes
  // La LOLIN S2 Mini se reinicia o pierde la red con la potencia WiFi máxima
  // (picos de corriente que bajan su regulador). Con 8.5 dBm alcanza de sobra para la sala.
  WiFi.setTxPower(WIFI_POWER_8_5dBm);
  WiFi.setSleep(false);
  Serial.print("Red WiFi: ");
  Serial.print(AP_SSID);
  Serial.print("  ->  http://");
  Serial.println(WiFi.softAPIP());

  server.on("/api/status", HTTP_GET, handleStatus);
  server.on("/api/setpoint", HTTP_POST, handleSetpoint);
  server.on("/api/setpoint", HTTP_OPTIONS, handleOptions);
  server.onNotFound(handleFile);
  server.begin();
}

void loop() {
  readArduino();
  server.handleClient();
  if (ledOffAt && (int32_t)(millis() - ledOffAt) >= 0) { digitalWrite(LED_PIN, LOW); ledOffAt = 0; }
}
