# 🐣 Incubadora inteligente · Control de temperatura por TRIAC + IoT

**Ganador · Categoría Nivel PRO · Feria de proyectos UNITEC (diciembre 2026)**
Proyecto de **Electrónica de Potencia**, Ingeniería Mecatrónica (equipo de 3).

Una incubadora que mantiene **37.5 °C** regulando un foco de **250 W** conectado a **120 V AC** con **control por ángulo de fase**. Un **Arduino UNO** ejecuta un **control PI** y dispara un **TRIAC** sincronizado con la red. Un **ESP32-S2** crea su propia red WiFi y sirve una **página web con telemetría en vivo y un gemelo digital 3D**, que funciona **sin internet**.

![Página IoT con el gemelo digital 3D](docs/capturas/pagina_escritorio_top.png)

> 🎥 **Video del proyecto funcionando:** _[agrega aquí el link al video]_

---

## ✨ Funciones principales

| | |
|---|---|
| 🌡️ **Control automático** | Control PI con anti-windup. Setpoint ajustable de 30 a 40 °C, guardado en EEPROM |
| 💡 **Potencia continua, no on/off** | El TRIAC recorta cada semiciclo de la red (ángulo de fase) para regular el foco de 0 a 80 % |
| 📐 **Potencia linealizada** | El firmware invierte la curva real P(α) = 1 − α/π + sin(2α)/2π, así "50 %" es realmente la mitad de la energía |
| 📱 **Control desde el celular** | El ESP32-S2 crea la red `Incubadora` y sirve la página en `192.168.4.1`, sin internet |
| 🧊 **Gemelo digital 3D** | Three.js: maqueta, rayos X, vista explosionada y PCBs en 3D con datos en vivo por componente |
| 📈 **Telemetría y osciloscopio** | Gráfica de respuesta del control, forma de onda del disparo y osciloscopio de 4 canales |
| 🌀 **Ventilador inteligente** | Segundo TRIAC con histéresis: entra a SP + 0.3 °C y corrige el sobrepaso |
| 🚨 **Alarmas y panel local** | Temperatura alta, baja o sensor desconectado. LCD 16×2, botones y buzzer |
| 🛡️ **Seguridad en 120 V** | Aislamiento con optoacopladores, fusible, termostato bimetálico independiente del software y disipador |
| 🛠️ **Hardware propio** | Multisim → protoboard → Proteus ISIS/ARES → dos PCBs de una cara fabricadas con ácido |

---

## 🧩 Arquitectura

```mermaid
flowchart LR
  subgraph RED["Red 120 V AC · 60 Hz"]
    L[Fase] --> F[Fusible 4 A] --> SW[Interruptor]
  end
  subgraph PCB1["PCB 1 · Potencia (120 V)"]
    SW --> KSD[Termostato KSD301 60 °C] --> FOCO[Foco 250 W] --> Q1[TRIAC Q1 BTA16]
    SW --> VENT[Ventilador AC] --> Q2[TRIAC Q2 BTA16]
    SW --> ZCD[Detector de cruce por cero<br>puente 1N4007 + PC817]
    U1[MOC3021] --> Q1
    U3[MOC3041] --> Q2
  end
  subgraph PCB2["PCB 2 · Control (5 V)"]
    UNO[Arduino UNO<br>PI + Timer1]
    DS[DS18B20] --> UNO
    UNO --> LCD[LCD 16x2 I²C]
    BTN[Botones] --> UNO
    UNO --> BZ[Buzzer]
  end
  ZCD -- "ZC · D2" --> UNO
  UNO -- "D3" --> U1
  UNO -- "D5" --> U3
  UNO <-- "Serie 9600" --> S2[LOLIN S2 Mini<br>ESP32-S2]
  S2 -- "WiFi AP · HTTP" --> CEL[Celular<br>Página IoT + gemelo 3D]
```

**Cómo funciona el disparo:**
1. El detector de cruce por cero avisa al Arduino 120 veces por segundo, en cada paso de la red por 0 V.
2. El PI calcula el % de potencia y una tabla lo convierte en un retardo de 0.8 a 7.5 ms.
3. El **Timer1** cuenta ese retardo y da un pulso de 200 µs en la compuerta del TRIAC (vía MOC3021).
4. El TRIAC conduce hasta el final del semiciclo y se apaga solo. El proceso se repite cada 8.33 ms.

![Osciloscopio de la página: red, cruce por cero, pulso de compuerta y voltaje en el foco](docs/capturas/osciloscopio.png)

---

## 🔌 Hardware

| Bloque | Componentes clave |
|---|---|
| Potencia | 2× TRIAC **BTA16-600B**, **MOC3021** (foco, fase aleatoria), **MOC3041** (ventilador, cruce por cero), snubber 47 Ω + 10 nF |
| Cruce por cero | Puente 4× **1N4007** + 2× 33 kΩ ½ W + **PC817** |
| Control | **Arduino UNO**, sonda **DS18B20**, LCD 16×2 I²C, 3 botones, buzzer |
| IoT | **LOLIN S2 Mini (ESP32-S2)**, enlace serie con divisor 5 V → 3.3 V |
| Protecciones | Fusible 4 A lento, interruptor en la fase, **KSD301 60 °C** en serie con el foco, disipador de aluminio en Q1 |

### PCBs (diseñadas en Proteus ARES, fabricadas con ácido)

| PCB 1 · Potencia (120 V) | PCB 2 · Control (5 V) |
|---|---|
| ![Cobre PCB de potencia](hardware/pcb/pcb1_potencia_cobre.png) | ![Cobre PCB de control](hardware/pcb/pcb2_control_cobre.png) |

Los PDF originales de Proteus para imprimir y transferir están en [`hardware/pcb/`](hardware/pcb/).

### Construcción

| Pruebas en protoboard | PCB grabada | PCB de potencia con disipador |
|---|---|---|
| ![](docs/fotos/prueba_protoboard.jpg) | ![](docs/fotos/pcb_potencia_cobre.jpg) | ![](docs/fotos/pcb_potencia_disipador.jpg) |

| Disipador de Q1 | PCB montada | Electrónica integrada |
|---|---|---|
| ![](docs/fotos/disipador_q1.jpg) | ![](docs/fotos/pcb_potencia_montada.jpg) | ![](docs/fotos/montaje_electronica.jpg) |

---

## 📱 Página IoT

HTML, CSS y JavaScript con módulos, **sin frameworks**. Three.js va incluido localmente para que funcione sin internet. Ocupa **313 KB comprimidos** dentro del ESP32-S2.

| Gemelo 3D: vista explosionada | PCB de potencia en 3D | Vista en el celular |
|---|---|---|
| ![](docs/capturas/gemelo_3d_explosionado.png) | ![](docs/capturas/gemelo_pcb_potencia.png) | ![](docs/capturas/celular_2.png) |

- **Modo IoT Real:** lee la S2 cada segundo (`GET /api/status`) y manda el setpoint (`POST /api/setpoint`). Muestra una confirmación cuando el Arduino lo acepta.
- **Modo Simulación:** modelo térmico más una réplica del PI del Arduino. Sirve para probar la página sin hardware.

**Protocolo serie Arduino ↔ S2 (9600 baudios):**
```
Arduino → S2   T=37.4;SP=37.5;F=23;V=0;A=0      (cada 1 s)
S2 → Arduino   SP=37.6
```

---

## 📊 Resultados

- Alcanza y mantiene **37.5 °C**; el ventilador corrige el sobrepaso.
- Detector de cruce por cero estable: **120 pulsos/s**.
- Voltaje en la carga según el retardo (carga de prueba de 40 W): **2 ms → 92 V · 4 ms → 61 V · 6 ms → 29 V**.
- Cambio de setpoint desde el celular confirmado por el Arduino en ~1 s.
- Pruebas continuas de más de 20 min con el foco de 250 W.

---

## 🧠 Lecciones aprendidas

- **Depurar midiendo, no adivinando.** En un circuito serie, el elemento abierto se queda con casi todo el voltaje: así se localizó un detector de cruce por cero abierto (88 V en el puente, 0 V en las resistencias).
- **El FR4 se carboniza.** Una resistencia de compuerta se quemó tres veces. La causa era una pista de compuerta cortada y carbón conductor entre pads cercanos a MT2. Se resolvió limpiando, verificando en Ω y usando una resistencia de ½ W.
- **La térmica importa.** El BTA16 disipa ~1.7 W con 250 W de carga; en TO-220 sin disipador eso es casi el límite. Se añadió un disipador y la potencia se limitó al 80 %.
- **Las interrupciones compiten.** `SoftwareSerial` bloquea interrupciones ~1 ms por carácter. La trama se envía un carácter a la vez, en ventanas seguras del semiciclo, para no retrasar el disparo.
- **El hardware barato tiene trucos.** La LOLIN S2 Mini perdía la red WiFi por su antena; se estabilizó bajando la potencia de transmisión a 8.5 dBm.

---

## 📁 Estructura del repositorio

```
firmware/
  arduino_uno/
    incubadora_fase2/        ← programa final (PI + ángulo de fase + panel + enlace con la S2)
    fase1_control/           ← fase 1: control y panel sin 120 V
    fase1b_enlace_s2/        ← fase 1B: envío de datos a la S2
    prueba_120V/             ← prueba de la etapa de potencia (cuenta cruces, retardo manual)
  s2_mini/
    s2_mini_incubadora_embebido/  ← versión usada: la página va dentro del programa
    s2_mini_incubadora_littlefs/  ← alternativa: la página en LittleFS (carpeta data/)
web/                         ← página IoT (HTML, CSS, JS, Three.js)
tools/                       ← servidor local, S2 simulada, generadores y prueba
hardware/pcb/                ← cobre de las PCBs (PDF de Proteus + PNG)
docs/
  DOCUMENTACION_COMPLETA.md  ← documentación técnica detallada
  pagina_iot/                ← notas de diseño de la página
  fotos/ · capturas/
```

## ▶️ Cómo probarlo

**La página, sin hardware** (requiere Node.js 18+):
```bash
npm run sim      # http://localhost:8080  → modo simulación
npm run mock     # http://localhost:8090/?s2=same  → S2 simulada, para probar el modo IoT Real
npm test         # revisa las fichas del gemelo 3D
```

**Arduino UNO:** abrir `firmware/arduino_uno/incubadora_fase2/incubadora_fase2.ino`. Librerías: OneWire, DallasTemperature y LiquidCrystal_I2C.

**ESP32-S2:**
1. Abrir `firmware/s2_mini/s2_mini_incubadora_embebido/`.
2. Configurar la placa *LOLIN S2 Mini* con *USB CDC On Boot = Enabled*.
3. Para entrar en modo carga: mantener **0**, presionar **RST**, soltar.
4. Al cambiar algo en `web/`, regenerar la página con `npm run build:embebido`.

---

## ⚠️ Seguridad

Este proyecto trabaja con **120 V AC**, que pueden causar lesiones graves. Es un proyecto académico y **no es una guía para replicar sin supervisión**. Si lo estudias o adaptas:
- respeta el aislamiento de los optoacopladores;
- haz todo cambio desenchufado;
- prueba primero con una carga pequeña y protegida;
- nunca midas entre pines muy juntos con el circuito energizado.

## 👥 Equipo

- [Integrante 1](https://www.linkedin.com/)
- [Integrante 2](https://www.linkedin.com/)
- [Integrante 3](https://www.linkedin.com/)

Ingeniería Mecatrónica · UNITEC San Pedro Sula · Electrónica de Potencia, 2026.

## 📄 Licencia

[MIT](LICENSE)
