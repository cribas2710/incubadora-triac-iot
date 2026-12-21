# TRASPASO · Página IoT de la incubadora TRIAC

Guía para quien siga el proyecto (persona o IA). Léela antes que el `README.md`.
Fecha: 9 dic 2026 (gemelo 3D ampliado) · Presentación: **11 dic 2026**.

## 1. Qué es

Página web de monitoreo y control de una incubadora casera para Electrónica de Potencia:

- **Arduino UNO** con `Incubadora_Fase_2.ino`: lee una sonda DS18B20, controla un foco de 250 W con
  TRIAC por ángulo de fase (control PI), maneja un ventilador, alarmas, LCD y botones.
- **LOLIN S2 Mini (ESP32-S2)**: crea la red WiFi `Incubadora`, sirve esta página desde LittleFS en
  `http://192.168.4.1` y hace de puente entre la página y el Arduino.
- **La página** («Incubadora Inteligente»): gemelo 3D de la cámara (Three.js) con temperatura,
  ventilador y foco encima, lecturas en vivo, gráfica, onda del TRIAC, osciloscopio de 4 canales,
  registro de eventos y cambio de setpoint. Funciona en celular y laptop **sin internet**: no usa CDN,
  todo va local.

No hay React, Vite ni compilación. Es HTML, CSS y JavaScript con módulos ES. `package.json` solo
dice `{"type":"module"}` para que Node ejecute las herramientas de `tools/`. No hace falta `npm install`.

## 2. Respuestas rápidas

**¿Funciona sola con datos de prueba?** Sí. Tiene dos modos:

- **Simulación**: modelo térmico del gabinete y réplica del PI, alarmas y ventilador del Arduino.
  Se abre con `node tools/serve.mjs` → http://localhost:8080
- **IoT Real**: lee la S2 Mini. Sin hardware se prueba con una S2 falsa:
  `node tools/mock_s2.mjs` → http://localhost:8090/?s2=same

Verificado el 7 dic 2026: la S2 falsa responde `/api/status` y `/api/setpoint`, y el setpoint nuevo
aparece en la trama siguiente.

**¿Cómo pide los datos?** Por HTTP con *polling* cada 1 s. No usa WebSocket.

| Método | Ruta | Cuerpo | Respuesta |
|---|---|---|---|
| GET | `/api/status` | — | `{"ok":true,"raw":"T=37.4;SP=37.5;F=23;V=0;A=0","seq":2,"age_ms":383,"uptime_ms":2479,"clients":1,"pending_sp":null}` |
| POST | `/api/setpoint` | `sp=37.6` (`application/x-www-form-urlencoded`) | `{"ok":true,"sp":37.6}` · error 400/503: `{"ok":false,"error":"..."}` |

- `raw` es la última línea que mandó el Arduino, sin modificar.
- `seq` sube con cada trama; la página ignora una respuesta si `seq` no cambió.
- `age_ms` = ms desde la última trama. Si pasa de 3500, la página muestra "datos viejos".
- El setpoint se marca **confirmado** solo cuando una trama posterior trae ese `SP`. Si en 6 s no
  llega, la página avisa que el Arduino no lo confirmó.

## 3. Lo que ya existe (no hay que escribirlo de cero)

| Pieza | Archivo | Estado |
|---|---|---|
| Página | `web/` | Terminada, probada en simulación y con la S2 falsa |
| Programa de la S2 Mini | `firmware/s2_mini_incubadora/s2_mini_incubadora.ino` | Cargado y probado en la placa el 9 dic (red, página y API). Falta probarlo con el UNO conectado |
| Archivos para LittleFS | `firmware/s2_mini_incubadora/data/` | Ya generados el 9 dic (.gz, ≈ 313 KB) desde la versión actual de `web/` |
| Programa del Arduino | `arduino_uno/Incubadora_Fase_2.ino` (copia incluida en el zip) | Ya envía la trama y acepta `SP=xx.x` |
| Parche de setpoint | `firmware/parche_setpoint_desde_s2/` | **No hace falta con Fase 2**: era para la versión 1B |

## 4. Protocolo serie Arduino ↔ S2 Mini

- 9600 baudios, 8N1. En el UNO es `SoftwareSerial s2(A0, A1)`; en la S2 es `Serial1` con RX=GPIO18, TX=GPIO17.
- **Arduino → S2**, una línea por segundo:
  `T=36.9;SP=37.5;F=42;V=0;A=0\n`
  - `T` temperatura °C con 1 decimal, o `nan` si la sonda falla
  - `SP` setpoint °C · `F` potencia del foco 0–100 % · `V` ventilador 0/1
  - `A` alarma: 0 ninguna, 1 ALTA, 2 BAJA, 3 SENSOR
- **S2 → Arduino**: `SP=37.6\n`. El Arduino acepta 30.0–40.0 °C, redondea a 0.1, lo guarda en EEPROM
  y lo devuelve en su trama siguiente.
- SoftwareSerial no recibe mientras transmite. Por eso la S2 manda el comando justo **después** de
  recibir una trama completa y lo reintenta hasta 4 veces si no ve el `SP` nuevo.

## 5. Conexiones

```
UNO A1 (TX) ──[1 kΩ]──┬── S2 GPIO18 (RX)        divisor 5 V → 3.4 V
                      └──[2.2 kΩ]── GND
UNO A0 (RX) ───────────── S2 GPIO17 (TX)        3.3 V basta como "alto" para el UNO
UNO GND     ───────────── S2 GND                tierra común obligatoria
```

La S2 Mini se alimenta por su propio USB-C. **No unir el 5 V del Arduino con la S2.**

## 6. Pasos que faltan

1. **Cargar la página en la S2 Mini (LittleFS).**
   - Si se cambió algo en `web/`, regenerar: `node tools/build_data.mjs`.
   - Arduino IDE 1.8: placa **LOLIN S2 Mini**, *USB CDC On Boot* = Enabled, *Partition Scheme* =
     Default 4MB with spiffs. Plugin *ESP32 Sketch Data Upload* → elegir **LittleFS**.
   - Arduino IDE 2.x: el plugin anterior no funciona; usar *arduino-littlefs-upload*
     (Ctrl+Shift+P → "Upload LittleFS to Pico/ESP8266/ESP32").
2. **Subir `s2_mini_incubadora.ino`.** Para entrar en modo carga: mantener el botón 0, presionar RST,
   soltar, elegir el puerto COM nuevo, subir y presionar RST.
3. **Comprobar la S2 sola.** Monitor serie a 115200: debe imprimir `Red WiFi: Incubadora -> http://192.168.4.1`.
   Conectarse a la red `Incubadora` (clave `incubadora2026`) y abrir http://192.168.4.1. La página
   debe decir "aún no recibe tramas del Arduino".
4. **Cablear al UNO** (sección 5) con `Incubadora_Fase_2.ino` cargado. El LED de la S2 (GPIO15)
   parpadea con cada trama, y la página pasa a "en línea".
5. **Probar el setpoint** desde la página: debe aparecer en el LCD y en el registro
   "Arduino confirmó el set point".
6. **Plan B para la defensa:** si el WiFi falla, el Arduino sigue controlando solo, y la página
   en modo Simulación sirve para explicar el sistema.

## 7. Detalles a revisar

- `web/js/config.js` usa `DELAY_MIN_MS: 1.0`, pero el Arduino Fase 2 usa `RET_MIN_US = 800` (0.8 ms).
  Solo cambia el dibujo de la onda del TRIAC en la página. Para igualarlo, poner `0.8` y regenerar `data/`.
- Mientras el UNO recibe el comando `SP=` (8 caracteres, ≈ 1 ms cada uno), SoftwareSerial bloquea
  interrupciones y puede correr el disparo de uno o dos semiciclos. Pasa solo al cambiar el setpoint.
- Si se cambia un parámetro del Arduino (rango de SP, KP, KI, alarmas), cambiarlo también en
  `web/js/config.js`. Es el único lugar de la página donde viven esos números.

## 8. Interfaz (rediseño del 8 dic)

- Cabecera: título centrado, selector Simulación / IoT Real, ícono de onda (arriba a la derecha) para
  el **modo osciloscopio** y menú «⋯» (arriba a la izquierda, solo en Simulación) con Arranque en
  frío, Desconectar sonda y velocidad ×1/×5/×20. Ya no hay botón para abrir la puerta.
- Set point: se toca el número y se escribe (teclado numérico en celular, siempre con punto decimal).
- Temperatura actual: «Ver más» muestra conexión, estado, Δ set point, ventilador, sensor de puerta
  y la última trama recibida (antes estaba en el pie de página).
- Disparo del TRIAC: el botón (i) abre la explicación de la gráfica.
- La versión anterior de la interfaz no va en el zip; está en `respaldo/web_v2/` en la carpeta original.

## 9. Gemelo 3D ampliado (9 dic)

- **Vista normal:** el mismo modelo, ahora sobre un fondo de estudio gris carbón con cuadrícula y sombra.
  Arrastrar gira en cualquier dirección y en el celular se hace zoom con dos dedos. La rueda del mouse
  NO hace zoom aquí: baja la página. Botón «Ampliar 3D» abajo a la derecha.
- **Pantalla completa (isla flotante):**
  - modos arriba: Maqueta completa / Rayos X / PCB de potencia / PCB de control / Paredes sólidas;
  - slider «Vista explosionada» arriba a la izquierda;
  - telemetría arriba a la derecha;
  - «Minimizar» o Esc para salir;
  - girar, zoom y desplazar libres (OrbitControls, guardado en `web/vendor/`).
  Tocar una pieza abre su ficha (nombre, función y estado en vivo) con una línea guía. En Maqueta, tocar la
  puerta trasera la abre o la cierra. Al cambiar entre Simulación e IoT se sale solo.
- **Sin luces:** no se dibujan los LEDs Calor / En rango ni J13, R14 o R15, porque no están conectados.
- **Supuestos que hay que revisar** (los hizo Claude sin ver la maqueta por dentro):
  1. Las dos PCBs, el UNO y la S2 van acostados en el piso del cajón de MDF. El ventilador va en el techo
     de la cámara, atrás a la derecha.
  2. El disipador de 75×36 mm está acostado junto al borde de la PCB de potencia, con Q1 y Q2 doblados
     encima. Si en la maqueta está parado, se cambia en `web/js/twin-pcb.js` (`to220` y `heatsink`).
  3. Las funciones de cada componente se dedujeron de las pistas del ARES: J2 = termostato KSD de
     seguridad, R3+C6 = snubber del ventilador, R16/R19 = divisor hacia la S2, R13 = pull-up del cruce por
     cero, R1/R2/R6 = compuerta, R9/R10 = LED de los optos. **Corregir los textos en
     `web/js/twin-parts.js`**: cada componente tiene `n` (nombre), `r` (referencia), `d` (qué hace) y
     `live` (estado en vivo).
  4. Las posiciones de cada componente se copiaron del ARES en mm (`POWER_LAYOUT` y `CONTROL_LAYOUT` en
     `web/js/twin-pcb.js`).
- **Pruebas:** `node tools/test_parts.mjs` revisa que no falte ninguna ficha, que no haya LEDs y que sin
  datos no salga «NaN». Para depurar en el navegador, `?debug` en la URL deja el gemelo en `window.__twin`.
- Copia de la versión del 8 dic en `respaldo/web_v3/` (carpeta original, no va en el zip).

### Carga probada en la placa real (9 dic)

- Se cargó con `arduino-cli` (viene dentro del Arduino IDE 2) y `esptool`. La imagen LittleFS se armó con
  `mklittlefs -c data -p 256 -b 4096 -s 0x160000` y se grabó en 0x290000. El programa va en 0x10000, el
  bootloader en 0x1000 y las particiones en 0x8000.
- **Antena de la LOLIN S2 Mini:** viene mal acoplada de fábrica. Con la potencia por defecto la red se caía
  y la página abría sin JavaScript. El sketch ahora llama `WiFi.setTxPower(WIFI_POWER_8_5dBm)` justo
  después de `softAP`. Con eso, los 16 archivos cargan bien, también en paralelo, y la página funciona
  completa desde el celular.
- **Monitor serie:** abrir el puerto de la S2 (COM8) puede devolverla al modo carga, y entonces la red
  desaparece. Si pasa, desconecta y reconecta el USB o presiona RST.
- Después de grabar, la S2 se queda en modo carga (COM5). Para que arranque el programa hay que presionar
  RST, o correr `esptool --chip esp32s2 --port COM5 --before no_reset --after hard_reset read_mac`.

## 10. Mapa de archivos

```
TRASPASO.md                  esta guía
README.md                    resumen técnico y modelo de simulación
web/index.html               página
web/css/app.css              estilos
web/js/config.js             parámetros (SP, PI, alarmas, IP de la S2, tiempos de polling)
web/js/telemetry.js          capa de datos: simulación o S2 Mini; aquí está la conexión HTTP
web/js/main.js               interfaz
web/js/twin.js               gemelo 3D (modos, explosión, cámara, selección)
web/js/twin-pcb.js           PCBs, UNO y S2 en 3D (coordenadas del ARES)
web/js/twin-parts.js         fichas de los componentes (textos a revisar)
web/js/charts.js             gráfica de respuesta y onda del TRIAC
web/js/scope.js              modo osciloscopio (red, cruce por cero, gate, voltaje del foco)
web/js/simulator.js          modelo térmico + PI
web/js/triac.js              potencia % ↔ retardo de disparo
web/vendor/, web/fonts/      Three.js, OrbitControls y fuentes locales
firmware/s2_mini_incubadora/ sketch de la S2 + data/ para LittleFS
tools/serve.mjs              servidor local (simulación)
tools/mock_s2.mjs            S2 Mini falsa (escribe "corte" + Enter para simular que el Arduino se calla)
tools/build_data.mjs         web/ → firmware/s2_mini_incubadora/data/ en .gz
tools/test_parts.mjs         prueba de las fichas del gemelo
docs/                        diseño y plan del gemelo ampliado
arduino_uno/                 copia de Incubadora_Fase_2.ino (solo en el zip)
```
