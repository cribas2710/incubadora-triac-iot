# Incubadora inteligente con control de temperatura por TRIAC (ángulo de fase) + IoT

> **Para la IA que lea esto:** este documento describe de punta a punta un proyecto de ingeniería que **ya está terminado y presentado**. Explica qué es, por qué se tomó cada decisión, cómo está hecho el hardware y el software, qué herramientas y artefactos se produjeron, qué problemas reales aparecieron y cómo se resolvieron. Úsalo para entender **qué sabe hacer su autor** y para continuar, documentar o explicar el proyecto sin el historial de la conversación original.
>
> El autor prefiere **español** en conversaciones técnicas, explicaciones **primero conceptuales y luego prácticas**, y trabajar por **fases / MVP**.

---

## Índice

1. [Resumen ejecutivo](#1-resumen-ejecutivo)
2. [Contexto académico y resultado](#2-contexto-académico-y-resultado)
3. [Qué problema resuelve](#3-qué-problema-resuelve)
4. [Arquitectura del sistema](#4-arquitectura-del-sistema)
5. [Teoría aplicada](#5-teoría-aplicada)
6. [Lista completa de componentes (BOM)](#6-lista-completa-de-componentes-bom)
7. [Etapa de potencia (120 V AC) — diseño detallado](#7-etapa-de-potencia-120-v-ac--diseño-detallado)
8. [Etapa de control (5 V DC) — diseño detallado](#8-etapa-de-control-5-v-dc--diseño-detallado)
9. [Mapa de pines](#9-mapa-de-pines)
10. [Firmware del Arduino UNO](#10-firmware-del-arduino-uno)
11. [Módulo IoT: LOLIN S2 Mini (ESP32-S2)](#11-módulo-iot-lolin-s2-mini-esp32-s2)
12. [Página web IoT «Incubadora Inteligente»](#12-página-web-iot-incubadora-inteligente)
13. [PCBs: diseño en Proteus y fabricación](#13-pcbs-diseño-en-proteus-y-fabricación)
14. [Maqueta física y montaje](#14-maqueta-física-y-montaje)
15. [Metodología por fases (cómo se construyó)](#15-metodología-por-fases-cómo-se-construyó)
16. [Pruebas y mediciones](#16-pruebas-y-mediciones)
17. [Problemas reales y cómo se resolvieron](#17-problemas-reales-y-cómo-se-resolvieron)
18. [Artefactos y herramientas producidas](#18-artefactos-y-herramientas-producidas)
19. [Seguridad eléctrica](#19-seguridad-eléctrica)
20. [Operación (cómo se usa)](#20-operación-cómo-se-usa)
21. [Mejoras futuras](#21-mejoras-futuras)
22. [Habilidades demostradas](#22-habilidades-demostradas)
23. [Glosario](#23-glosario)

---

## 1. Resumen ejecutivo

Se diseñó y construyó una **incubadora de huevos con control automático de temperatura**. Un **foco incandescente de 250 W** calienta la cámara y su potencia se regula de forma continua con un **TRIAC BTA16-600B** mediante **control por ángulo de fase**, sincronizado con la red de **120 V / 60 Hz** gracias a un **detector de cruce por cero** con optoacoplador. Un **Arduino UNO** mide la temperatura con una sonda **DS18B20** y ejecuta un **control PI**. Convierte el porcentaje de potencia en un retardo de disparo usando la **curva real de potencia del recorte de fase**, no una aproximación lineal.

Un **ventilador AC** controlado por un segundo TRIAC corrige los sobrepasos de temperatura. El sistema incluye **panel local** (LCD 16×2, botones, buzzer), **alarmas** y **protecciones independientes del microcontrolador**: fusible y termostato bimetálico KSD301.

Como extra se añadió un módulo **ESP32-S2 (LOLIN S2 Mini)** que crea su propia red WiFi y sirve una **página web de monitoreo y control** que funciona **sin internet**. La página tiene:
- telemetría en vivo y gráfica de respuesta;
- forma de onda del disparo del TRIAC y modo osciloscopio;
- cambio de setpoint desde el celular;
- un **gemelo digital 3D** de la incubadora y de sus PCBs (Three.js).

Todo el hardware se fabricó en **dos PCBs propias de una cara**: potencia (120 V) y control (5 V). Se diseñaron en **Proteus (ISIS/ARES)** y se grabaron con ácido. Antes se validó todo por etapas en **Multisim** y en **protoboard**.

**Resultado:** el sistema alcanza y mantiene **37.5 °C** (setpoint de incubación), el ventilador corrige el sobrepaso, y el proyecto **ganó en la categoría «nivel PRO» de la feria de proyectos** de la universidad.

---

## 2. Contexto académico y resultado

| Dato | Valor |
|---|---|
| Autor | Marzell Cribas, Ingeniería Mecatrónica, 4.º año, UNITEC (San Pedro Sula, Honduras) |
| Curso | Electrónica de Potencia |
| Equipo | 3 integrantes |
| Entrega / presentación | 11 de diciembre de 2026, con prototipo funcionando |
| Resultado | **Ganador, categoría nivel PRO, feria de proyectos** |
| Red eléctrica | Honduras, 120 V AC, 60 Hz |
| Base física | Gabinete de incubadora prestado (estructura, foco y ventilador reutilizados). Toda la electrónica es propia |
| Flujo de trabajo exigido | Componentes → simulación en Multisim → protoboard → Proteus (ISIS + ARES) → PCB grabada con ácido (una cara) → montaje y prueba final |

---

## 3. Qué problema resuelve

Una incubadora de huevos necesita mantener la temperatura **estable** alrededor de **37.5 °C** (±0.5 °C). Un termostato on/off simple produce oscilaciones grandes: el calefactor está al 100 % o al 0 %. Este proyecto **regula la potencia de forma continua** (0–100 %) recortando la onda de la red en cada semiciclo. Así entrega exactamente la energía necesaria, con un control PI que reduce el error en estado estable.

Requisitos que se cumplieron:
- Setpoint por defecto **37.5 °C**, ajustable **30–40 °C** en pasos de 0.1 °C, guardado en EEPROM.
- Regulación continua del calefactor por **ángulo de fase**.
- Ventilador para homogeneizar el aire y corregir sobrepasos.
- **Panel local**: LCD, botones SET / SUBIR / BAJAR, buzzer.
- **Alarmas**: temperatura alta, temperatura baja y sensor desconectado.
- **Protección independiente** del software: fusible y termostato KSD301 de 60 °C.
- **Aislamiento galvánico** completo entre los 120 V y la electrónica de 5 V.
- Extra: **monitoreo y control inalámbrico** desde el celular, sin depender de internet.

---

## 4. Arquitectura del sistema

### 4.1 Diagrama de bloques

```mermaid
flowchart LR
  subgraph RED["Red 120 V AC · 60 Hz"]
    L[Fase L] --> F[Fusible 4 A lento\nportafusible externo]
    F --> SW[Interruptor general]
  end

  subgraph PCB1["PCB 1 · Potencia (120 V)"]
    SW --> KSD[KSD301 60 °C NC]
    KSD --> FOCO[Foco 250 W]
    FOCO --> Q1[TRIAC Q1 BTA16]
    SW --> VENT[Ventilador AC 110 V]
    VENT --> Q2[TRIAC Q2 BTA16]
    SW --> ZCD[33 kΩ + puente 1N4007\n+ PC817]
    U1[MOC3021\nfase aleatoria] --> Q1
    U3[MOC3041\ncruce por cero] --> Q2
  end

  subgraph PCB2["PCB 2 · Control (5 V)"]
    UNO[Arduino UNO\nPI + disparo por fase]
    DS[DS18B20] --> UNO
    UNO --> LCD[LCD 16x2 I2C]
    BTN[Botones SET/SUBIR/BAJAR] --> UNO
    UNO --> BZ[Buzzer]
  end

  ZCD -- "ZC (D2)" --> UNO
  UNO -- "D3" --> U1
  UNO -- "D5" --> U3
  UNO <-- "Serie 9600 (A0/A1)" --> S2[LOLIN S2 Mini\nESP32-S2]
  S2 -- "WiFi AP 'Incubadora'\nhttp://192.168.4.1" --> CEL[Celular / laptop\nPágina IoT + gemelo 3D]
```

### 4.2 Diagrama eléctrico simplificado

```
                         120 V AC                                       5 V DC (aislado por optoacopladores)
 Clavija L ─ Fusible 4 A ─ Interruptor ─┬─ J2 KSD301 (60 °C NC) ─ J3 Foco 250 W ─ MT2 Q1 ─ MT1 ─ N
                                        │                                 ▲ G ◄── MOC3021 ◄── R9 180 Ω ◄── D3
                                        ├─ J5 Ventilador 110 V ────────── MT2 Q2 ─ MT1 ─ N
                                        │      (snubber R3 47 Ω + C6 10 nF de MT2 a N)
                                        │                                 ▲ G ◄── MOC3041 ◄── R10 180 Ω ◄── D5
                                        └─ R7 33 kΩ ─ puente 4×1N4007 ─ R8 33 kΩ ─ N
                                                        └── LED del PC817 ──► transistor ──► ZC (D2, pull-up 10 kΩ)

 Arduino UNO ── DS18B20 (D4) · LCD I²C (A4/A5) · botones (D6–D8) · buzzer (D9)
     └── SoftwareSerial A1 ─[1 kΩ/2.2 kΩ]→ GPIO18 S2 · GPIO17 S2 → A0 · GND común
```

### 4.3 Reparto en dos placas

- **PCB 1 · Potencia (120 V):** TRIACs, optoacopladores, detector de cruce por cero, borneras de red, foco, termostato y ventilador.
- **PCB 2 · Control (5 V):** une el Arduino UNO, conectado con cables Dupont, con la sonda, el LCD, los botones, el buzzer y la S2 Mini. Incluye pull-ups, el divisor de voltaje y los capacitores de filtro.
- Las dos placas se unen **solo** por 4 hilos de baja tensión: **D3, ZC, D5 y GND** (J4 en potencia ↔ J14 + J16 en control). El aislamiento entre 120 V y 5 V lo dan los tres optoacopladores (MOC3021, MOC3041 y PC817).

---

## 5. Teoría aplicada

### 5.1 Control por ángulo de fase

La red de 60 Hz tiene semiciclos de **8.333 ms**. En cada semiciclo, el TRIAC se dispara después de un retardo *t* contado desde el cruce por cero. El ángulo de disparo es α = 2π·60·*t*, y el TRIAC conduce desde α hasta el final del semiciclo, cuando se apaga solo porque la corriente pasa por cero.

- Retardo corto → ángulo pequeño → casi toda la onda pasa → **mucha potencia**.
- Retardo largo → ángulo grande → solo pasa la "cola" de la onda → **poca potencia**.

### 5.2 Curva de potencia (por qué no es lineal)

En una carga resistiva, la potencia relativa en función del ángulo es:

```
P(α) / P_max = 1 − α/π + sin(2α) / (2π)
```

Si el retardo se mapeara linealmente contra el porcentaje, "50 %" no daría la mitad de la energía. El firmware **invierte esta curva por bisección** al arrancar y genera una tabla de 101 valores (0–100 %) con el retardo exacto en µs, limitado entre **800 µs** (potencia máxima) y **7500 µs** (mínima). Así, el porcentaje que calcula el PI es **potencia real**.

### 5.3 Detección de cruce por cero

Un puente de diodos rectifica la red (limitada por dos resistencias de 33 kΩ) y alimenta el LED de un **PC817**. Cerca del cero de la onda el voltaje no alcanza para encender el LED, el transistor deja de conducir y la salida sube (pull-up de 10 kΩ). Eso produce **un pulso por cada cruce: 120 pulsos por segundo**. El flanco llega un poco **antes** del cero real, así que el firmware añade una compensación (`ADELANTO_ZC_US = 400 µs`).

### 5.4 Disparo aislado

- **MOC3021** (optotriac **sin** detector de cruce por cero): puede disparar en **cualquier ángulo**, así que es el adecuado para el control por fase del foco.
- **MOC3041** (optotriac **con** detector de cruce por cero): solo enciende cerca del cero, así que da un encendido on/off limpio y sin picos para el ventilador.
- El pulso de compuerta dura **200 µs**: con eso el TRIAC se engancha (latch) y luego sigue conduciendo solo.

### 5.5 Snubber y cargas inductivas

El ventilador es una **carga inductiva**: corriente y voltaje están desfasados. Al apagarse, el TRIAC puede ver picos de dV/dt que lo vuelven a disparar sin querer. Una red **RC snubber** (47 Ω + 10 nF) entre MT2 y MT1 (N) absorbe esos picos. El foco es resistivo y no lo necesita.

### 5.6 Control PI

```
error = setpoint − temperatura
P     = KP · error                         (KP = 25 %/°C)
I    += KI · error · dt                    (KI = 0.5 %/(°C·s)), con anti-windup: I limitado a 0–POT_MAX
salida = constrain(P + I, 0, POT_MAX)   (POT_MAX = 80 %)
```

El término integral elimina el error en estado estable: el foco queda trabajando en el porcentaje justo para compensar las pérdidas de la cámara. El ventilador actúa como acción correctiva con histéresis.

### 5.7 Disipación en el TRIAC

En conducción, un TRIAC pierde aproximadamente P ≈ V_T0·I_prom + r_d·I_rms². Con el foco de 250 W (~2.1 A rms), el BTA16 disipa **~1.5–1.7 W** a plena potencia. Un encapsulado TO-220 sin disipador sube unos **60 °C por watt**: casi 125 °C, el límite del componente. Por eso **Q1 necesita disipador** (ver §17).

---

## 6. Lista completa de componentes (BOM)

### 6.1 Potencia (PCB 1)

| Ref. | Componente | Valor / modelo | Función |
|---|---|---|---|
| J1 | Bornera 2 pines (5.08 mm) | — | Entrada de red: pin 2 = L, pin 1 = N |
| FUSE1 | Puente de alambre en la placa | — | El fusible real (**4 A lento, 5×20**) va en un **portafusible externo** en el cable de entrada |
| J2 | Bornera 2 pines | — | **Termostato KSD301 60 °C NC**, en serie **solo con el foco** |
| J3 | Bornera 2 pines | — | Foco 250 W (socket E27 de porcelana, cables de fibra de vidrio) |
| J5 | Bornera 2 pines | — | Ventilador AC 110 V (cables agrupados rojo+azul / verde+negro) |
| J4 | Bornera 4 pines | D3 · ZC · D5 · GND | Unión con la PCB de control |
| Q1 | TRIAC | **BTA16-600B** (pestaña aislada) | Foco, por ángulo de fase. **Con disipador de aluminio aletado** |
| Q2 | TRIAC | **BTA16-600B** | Ventilador on/off |
| U1 | Optotriac | **MOC3021** | Disparo de Q1 (fase aleatoria) |
| U3 | Optotriac | **MOC3041** | Disparo de Q2 (cruce por cero) |
| U2 | Optoacoplador | **PC817** | Detector de cruce por cero |
| D1–D4 | Diodos | **1N4007** | Puente rectificador del detector |
| R7, R8 | Resistencias | **33 kΩ ½ W** | Limitan la corriente de la red al puente / PC817 |
| R5 | Resistencia | **180 Ω ½ W** | MT2 de Q1 → pin 6 del MOC3021 (limita el pulso de compuerta) |
| R6 | Resistencia | **1 kΩ ½ W** | Compuerta–MT1 de Q1 (evita disparos falsos). Originalmente ¼ W; ver §17 |
| R1 | Resistencia | **180 Ω ½ W** | MT2 de Q2 → pin 6 del MOC3041 |
| R2 | Resistencia | **180 Ω ½ W** | Pin 4 del MOC3041 → compuerta de Q2 (R1 + R2 = 360 Ω en el lazo de disparo) |
| R9 | Resistencia | **180 Ω** | LED del MOC3021 desde D3 |
| R10 | Resistencia | **180 Ω** | LED del MOC3041 desde D5 |
| R3 | Resistencia | **47 Ω** | Snubber del ventilador |
| C6 | Capacitor de película | **10 nF (103), ≥ 400 V** | Snubber del ventilador |
| — | Disipador | Aluminio aletado reciclado | Para Q1, sujeto con presión mecánica y aislado con cinta en las caras cercanas a otros componentes |

> **Notas:** todas las resistencias que ven 120 V son de **½ W**. En la protoboard, el lazo de disparo del ventilador se armó con las dos resistencias de 180 Ω en serie del lado del pin 6. En la PCB se repartió una de cada lado (R1 al pin 6 y R2 a la compuerta) para cruzar la pista del foco **sin puentes**. Eléctricamente es equivalente: 360 Ω en el mismo lazo serie.

### 6.2 Control (PCB 2)

| Ref. | Componente | Valor | Función |
|---|---|---|---|
| J10 | Tira de pines 8 (2.54 mm) | D4, D3, D2, D5, D6, D7, D8, D9 | Al Arduino (Dupont) |
| J11 | Tira de pines 8 | D10, D12, A4, A5, 5V, GND, A0, A1 | Al Arduino (Dupont) |
| J14 | Bornera 2 pines | D3, ZC | A J4 pines 1–2 |
| J16 | Bornera 2 pines | D5, GND | A J4 pines 3–4 |
| J8 | Bornera 3 pines | VDD, GND, DQ | Sonda DS18B20 |
| J12 | Tira 4 | SET, SUBIR, BAJAR, COM | Botones |
| J13 | Bornera 3 pines | LED R, LED V, GND | LEDs (previstos; en la versión final no se conectaron) |
| J9 | Tira 4 | SDA, SCL, GND, VCC | LCD I²C |
| J15 | Tira 3 | 17, 18, GND | S2 Mini |
| R12 | Resistencia | **10 kΩ** | Pull-up de la señal de cruce por cero (D2) |
| R13 | Resistencia | **4.7 kΩ** | Pull-up 1-Wire de la DS18B20 (D4) |
| R14, R15 | Resistencias | 330 Ω | LEDs |
| R16 / R19 | Resistencias | **1 kΩ / 2.2 kΩ** | Divisor 5 V → ~3.4 V hacia GPIO18 de la S2 |
| C3 | Electrolítico | 100 µF | Filtro del riel de 5 V |
| C4, C5 | Cerámicos | 100 nF | Desacople |
| BZ1 | Buzzer activo | 5 V | Alarmas (D9) |

### 6.3 Módulos y periféricos

| Elemento | Detalle |
|---|---|
| Arduino UNO | Clon con CH340. Alimentado por **cargador USB de 5 V** (o adaptador de 9 V al jack) |
| LOLIN S2 Mini | ESP32-S2, alimentada por **su propio USB-C** (cargador de celular). Solo comparte GND con el Arduino |
| DS18B20 | Sonda impermeable (rojo VDD, negro GND, amarillo DQ) |
| LCD 16×2 I²C | Dirección 0x27 |
| Botones | 3 pulsadores a GND con `INPUT_PULLUP` |
| Foco | Incandescente / reflector **250 W**, E27, socket de porcelana |
| Ventilador | AC 110 V, 120 mm |
| KSD301 | 60 °C, normalmente cerrado, lengüetas faston, montado arriba en la cámara |
| Portafusible | Panel, con fusible cerámico **4 A lento (T4AH250V), 5×20** |
| Interruptor | Basculante KCD1, en la fase |
| Cableado de 120 V | 18 AWG (conductores de cable de poder), punteras (ferrules) en las borneras |

---

## 7. Etapa de potencia (120 V AC) — diseño detallado

### 7.1 Camino del foco

```
L → portafusible 4 A → interruptor → J1-2 → (FUSE1 puenteado) → J2 (KSD301) → J3 → foco → J3 → MT2 Q1 → [TRIAC] → MT1 Q1 → N (J1-1)
```

- El TRIAC está del lado del **neutro**: el foco tiene L de un lado, y el TRIAC cierra el lazo hacia N.
- El orden de los elementos en serie no importa eléctricamente.
- **Consecuencia de seguridad:** con el TRIAC apagado, **los dos contactos del socket del foco quedan a potencial de línea**. Siempre se desenchufa antes de cambiar el foco.

### 7.2 Disparo de Q1 (foco)

```
D3 ─ R9 180 Ω ─ MOC3021 pin 1 (ánodo) · pin 2 (cátodo) ─ GND
MT2 Q1 ─ R5 180 Ω ─ MOC3021 pin 6 · pin 4 ─ G Q1
                                          G Q1 ─ R6 1 kΩ ─ MT1 Q1
```

Cuando D3 da el pulso, el optotriac interno conduce: la corriente sale de MT2, pasa por R5 y el MOC, entra a la compuerta y Q1 se engancha en microsegundos. R6 da un camino de baja impedancia entre G y MT1 que evita disparos falsos por ruido.

### 7.3 Ventilador

```
L → J5-1 → ventilador → J5-2 → MT2 Q2 → MT1 Q2 → N
MT2 Q2 ─ R1 180 Ω ─ MOC3041 pin 6 · pin 4 ─ R2 180 Ω ─ G Q2
MT2 Q2 ─ R3 47 Ω ─ C6 10 nF ─ N     (snubber)
D5 ─ R10 180 Ω ─ MOC3041 pin 1 · pin 2 ─ GND
```

### 7.4 Detector de cruce por cero

```
L (después del fusible, ANTES del KSD301) ─ R7 33 kΩ ─ AC1 ┐
                                                          ├ puente 4×1N4007 ─ + → PC817 pin 1 / − → PC817 pin 2
N ─ R8 33 kΩ ─ AC2 ───────────────────────────────────────┘
PC817 pin 4 (colector) → J4-2 (ZC) → D2 del Arduino (pull-up R12 10 kΩ en la placa de control)
PC817 pin 3 (emisor)   → GND
```

El detector toma la fase **antes** del termostato, así que el Arduino sigue viendo los cruces aunque el KSD301 abra.

### 7.5 Distribución de voltajes en el lazo del detector (usado para depurar)

Con el detector funcionando, en ACV: ~60 V en R7, ~60 V en R8 y apenas 1–3 V en el puente + PC817. **En un circuito serie, el elemento abierto se queda con casi todo el voltaje.** Esa regla permitió localizar fallas (§17).

### 7.6 Pines de los semiconductores

- **BTA16 (TO-220), de frente:** pin 1 MT1 (izquierda), pin 2 MT2 (centro), pin 3 G (derecha). Pestaña **aislada** en la serie BTA, no así en la BTB.
- **MOC3021 / MOC3041 (DIP-6):** 1 ánodo, 2 cátodo, 3 NC, 4 salida (→ compuerta), 5 NC (o sustrato), 6 salida (→ resistencia hacia MT2).
- **PC817 (DIP-4):** 1 ánodo, 2 cátodo, 3 emisor, 4 colector. El pin 1 está marcado con un punto.
- **Puente de diodos:** + = unión de las dos franjas (cátodos de D1 y D2); − = unión de los dos ánodos (D3 y D4); AC1 y AC2 = nodos mixtos.

---

## 8. Etapa de control (5 V DC) — diseño detallado

- **Alimentación:** el Arduino recibe 5 V por USB (cargador de celular) o 9 V por el jack. Su pin 5V alimenta el riel de la PCB de control (J11-5), filtrado con C3 100 µF y C4/C5 100 nF.
- **Sonda DS18B20:** bus 1-Wire en D4 con pull-up de 4.7 kΩ (R13). Conversión de 12 bits no bloqueante, cada ~800 ms.
- **Cruce por cero:** entra por D2 (interrupción externa, flanco de subida) con pull-up de 10 kΩ (R12).
- **LCD I²C** en A4/A5.
- **Botones** D6, D7 y D8 a GND con `INPUT_PULLUP`: sin botón conectado el pin queda en alto, y el sistema funciona igual.
- **Buzzer** en D9.
- **Enlace con la S2 Mini:**
  - A1 (TX SoftwareSerial) → R16 1 kΩ → nodo → GPIO18 (RX de la S2); nodo → R19 2.2 kΩ → GND, para quedar en ~3.4 V;
  - GPIO17 (TX de la S2) → A0 (RX del UNO), directo: 3.3 V es un "alto" válido para el UNO;
  - GND común. **El 5 V del Arduino nunca se une a la S2.**

---

## 9. Mapa de pines

### Arduino UNO

| Pin | Función |
|---|---|
| D2 | Cruce por cero (PC817), interrupción `RISING` |
| D3 | Disparo del MOC3021 (foco). Manipulado directo con `PORTD` (PD3) dentro de la ISR |
| D4 | DS18B20 (1-Wire) |
| D5 | MOC3041 (ventilador on/off) |
| D6 / D7 / D8 | Botones SET / SUBIR / BAJAR |
| D9 | Buzzer |
| D10 / D12 | LEDs rojo / verde (previstos) |
| A4 / A5 | LCD I²C SDA / SCL |
| A0 | RX SoftwareSerial ← GPIO17 de la S2 |
| A1 | TX SoftwareSerial → divisor → GPIO18 de la S2 |
| D0 / D1 | Libres: son del USB; usarlos rompe la carga de programas |

### LOLIN S2 Mini

| Pin | Función |
|---|---|
| GPIO18 | RX de `Serial1` (desde el divisor del UNO) |
| GPIO17 | TX de `Serial1` (hacia A0 del UNO) |
| GPIO15 | LED interno: parpadea con cada trama |
| USB-C | Alimentación propia y programación (*USB CDC On Boot* = Enabled) |

---

## 10. Firmware del Arduino UNO

### 10.1 Versiones (evolución por fases)

| Archivo | Qué hace |
|---|---|
| `incubadora_fase1_control.ino` | Fase 1: todo lo de 5 V (sonda, PI, LCD, botones, alarmas, EEPROM). PWM en D3 solo como indicador visual |
| `incubadora_fase1b_s2.ino` | Fase 1 + envío de la trama a la S2 por SoftwareSerial A0/A1 |
| `prueba_120V.ino` | Programa de prueba de la etapa de potencia: cuenta cruces por segundo; comandos `0`–`7` = retardo en ms; `v` alterna el ventilador |
| **`incubadora_fase2.ino`** | **Programa final**: PI + disparo real por ángulo de fase con Timer1 + ventilador + panel + alarmas + enlace con la S2 (envío y recepción de setpoint) |

Librerías: OneWire, DallasTemperature, LiquidCrystal_I2C, SoftwareSerial y EEPROM.

### 10.2 Constantes principales (fase 2)

```cpp
const float SP_MIN = 30.0, SP_MAX = 40.0, SP_DEF = 37.5;
const float PASO_SP = 0.1;
const float BANDA_OK = 0.5;      // "en rango" = ±0.5 °C
const float ALARMA_ALTA = 2.0;   // T > SP + 2 °C
const float ALARMA_BAJA = 3.0;   // T < SP − 3 °C (solo después de haber llegado al SP)
const float VENT_ON = 0.3;       // ventilador ON si T > SP + 0.3 °C
const float VENT_OFF = 0.0;      // ventilador OFF si T < SP
const float KP = 25.0;           // %/°C
const float KI = 0.5;            // %/(°C·s)
const float POT_MAX = 80.0;      // límite de potencia del foco (cuida la temperatura de Q1)
const unsigned int SEMICICLO_US   = 8333;
const unsigned int ADELANTO_ZC_US = 400;   // el PC817 avisa antes del cero real
const unsigned int RET_MIN_US     = 800;   // potencia máxima
const unsigned int RET_MAX_US     = 7500;  // potencia mínima
const unsigned int PULSO_TICKS    = 400;   // 200 µs (Timer1 a 0.5 µs/tick)
```

### 10.3 Disparo por fase con interrupciones y Timer1

```cpp
// Timer1: prescaler 8 → 0.5 µs por tick. TCCR1A = 0; TCCR1B = _BV(CS11);
void isrCruce() {                         // interrupción en D2, flanco de subida
  unsigned long ahora = micros();
  if (ahora - tUltZC < 4000) return;      // filtro anti-rebote (medio semiciclo)
  tUltZC = ahora; flagZC = true;
  if (ticksDisparo) {                     // 0 = no disparar (sin red o potencia < 1 %)
    TCNT1 = 0; OCR1A = ticksDisparo;      // retardo total = retardo de tabla + adelanto
    TIFR1 = _BV(OCF1A); estadoPulso = 0;
    TIMSK1 |= _BV(OCIE1A);
  }
}
ISR(TIMER1_COMPA_vect) {
  if (estadoPulso == 0) {                 // inicio del pulso de compuerta
    PORTD |= _BV(PD3); OCR1A = TCNT1 + PULSO_TICKS; estadoPulso = 1;
  } else {                                // fin del pulso (200 µs)
    PORTD &= ~_BV(PD3); TIMSK1 &= ~_BV(OCIE1A); flagPulso = true;
  }
}
```

- **Tabla de retardos:** al arrancar, por bisección sobre `P(α) = 1 − α/π + sin(2α)/(2π)` se calcula `tablaRet[0..100]` en µs, limitada a 800–7500 µs.
- **Detección de red:** si no hay cruces en los últimos 100 ms (`redOK = false`), no se dispara y el LCD muestra **"Sin red"**.

### 10.4 Lógica de control y estados

- Lectura de la DS18B20 no bloqueante. Si falla → alarma **SENSOR**: foco 0 %, ventilador ON, integral a 0.
- PI cada lectura, con anti-windup (integral limitada a 0–POT_MAX).
- Ventilador con histéresis: ON a SP + 0.3 °C, OFF por debajo de SP.
- Alarmas:
  - **ALTA** (T > SP + 2): foco 0 %, ventilador ON, buzzer;
  - **BAJA** (T < SP − 3, solo después de haber llegado al SP);
  - **SENSOR**.
  - El primer botón presionado silencia el buzzer.
- Setpoint con botones: **SET** entra o sale del modo edición; **SUBIR/BAJAR** ±0.1 °C, con repetición rápida si se mantiene presionado; se guarda en **EEPROM**.
- LCD: `T:37.4C SP:37.5C` / `Foco: 63% V:OFF`, alternando con el mensaje de alarma.

### 10.5 Comunicación con la S2 sin estropear el disparo

`SoftwareSerial` **deshabilita interrupciones ~1 ms por carácter**, y eso retrasaría el pulso de compuerta. Solución:
- La trama se envía **un carácter a la vez**, solo en **ventanas seguras** del semiciclo: justo después del cruce si el disparo es tarde, o justo después del pulso si queda tiempo suficiente antes del siguiente cruce.
- La trama de ~30 caracteres se completa en unos pocos semiciclos, una vez por segundo.
- Recepción: acepta `SP=xx.x\n` entre 30 y 40 °C, lo redondea a 0.1, lo guarda en EEPROM y lo devuelve en la trama siguiente, como confirmación.
- Después de `s2.begin(9600)` se hace `pinMode(A0, INPUT)` para quitar el pull-up interno, que podía alimentar parásitamente a la S2 por su pin TX.

### 10.6 Protocolo serie (9600 8N1)

- **Arduino → S2**, una línea por segundo: `T=36.9;SP=37.5;F=42;V=0;A=0\n`
  - `T`: temperatura en °C con un decimal, o `nan` si la sonda falla;
  - `SP`: setpoint;
  - `F`: potencia del foco, 0–100 %;
  - `V`: ventilador, 0/1;
  - `A`: alarma (0 ninguna, 1 ALTA, 2 BAJA, 3 SENSOR).
- **S2 → Arduino:** `SP=37.6\n`.

---

## 11. Módulo IoT: LOLIN S2 Mini (ESP32-S2)

- Crea un **punto de acceso WiFi propio**: red **`Incubadora`**, clave `incubadora2026`, página en **`http://192.168.4.1`**. **No depende de internet ni de la red del lugar.**
- Lee las tramas del Arduino por `Serial1` (RX=18, TX=17) y las expone por HTTP:

| Método | Ruta | Cuerpo | Respuesta |
|---|---|---|---|
| GET | `/api/status` | — | `{"ok":true,"raw":"T=37.4;SP=37.5;F=23;V=0;A=0","seq":2,"age_ms":383,"uptime_ms":2479,"clients":1,"pending_sp":null}` |
| POST | `/api/setpoint` | `sp=37.6` | `{"ok":true,"sp":37.6}`, o error 400/503 |

- El setpoint se manda al Arduino **justo después** de recibir una trama completa (cuando el UNO no está transmitiendo) y se **reintenta** hasta que una trama lo confirma.
- **Dos versiones del firmware:**
  1. `s2_mini_incubadora.ino` + carpeta `data/`: la página se graba aparte en **LittleFS**, con un plugin del IDE o con `mklittlefs` + `esptool`.
  2. **`s2_mini_incubadora_embebido.ino` + `web_files.h`**: la página va **dentro del programa** como arreglos `PROGMEM` gzip, generados con `tools/build_embebido.mjs`. Se sube en **un solo paso desde el Arduino IDE**. Es la versión que se usó.
- **Ajuste crítico de hardware:** `WiFi.setTxPower(WIFI_POWER_8_5dBm)` después de `softAP`. La LOLIN S2 Mini tiene la antena mal acoplada y su regulador sufre con la potencia máxima: la red se caía y la página abría sin JavaScript. Con 8.5 dBm quedó estable. También: canal fijo (6), `WiFi.setSleep(false)`, y se imprime `esp_reset_reason()` al arrancar para diagnosticar reinicios.
- **Carga del firmware:** placa *LOLIN S2 Mini*, *USB CDC On Boot = Enabled*. Modo carga: mantener **0**, presionar **RST**, soltar; el COM cambia de número. Al terminar, esptool avisa que no pudo reiniciar (normal en USB nativo): hay que presionar **RST**. *Partition Scheme* "Huge APP" si el sketch no cabe.

---

## 12. Página web IoT «Incubadora Inteligente»

### 12.1 Tecnología

- HTML + CSS + **JavaScript puro con módulos ES**, sin frameworks ni compilación.
- **Three.js r170** y OrbitControls **locales**, sin CDN: funciona sin internet desde la S2. Fuentes Inter y JetBrains Mono también locales.
- Peso total comprimido: **~313 KB** en gzip. Three.js es el archivo más grande, con ~168 KB.
- Obtiene los datos por **HTTP polling cada 1 s**. Ignora respuestas repetidas (`seq`) y marca "datos viejos" si `age_ms` > 3.5 s.

### 12.2 Modos

- **IoT Real:** datos de la S2. Se activa sola cuando la página la sirve la propia S2.
- **Simulación:** modelo térmico de la cámara más una réplica del PI, las alarmas y el ventilador del Arduino. Sirve como **plan B** en una demostración y para explicar el sistema. Opciones: arranque en frío, desconectar sonda y velocidad ×1/×5/×20.

### 12.3 Secciones de la interfaz

1. **Gemelo digital 3D** de la incubadora: gabinete, foco, sonda, ventilador, puerta trasera y LCD con texto en vivo. Muestra el foco y el ventilador encendidos o apagados según los datos reales.
2. **Power** y estado del enlace con la ESP32-S2.
3. **Set point:** botones + / − y entrada numérica. Confirmación «Arduino confirmó el set point», o aviso si no confirma en 6 s.
4. **Temperatura actual:** barra 30–40 °C, Δ respecto al setpoint, ventilador, sensor y "Ver más" con la última trama.
5. **Potencia del foco:** medidor 0–100 %, W sobre 250 W, retardo de disparo en ms sobre 8.33 ms, ángulo α, V rms en el foco y términos PI (solo en simulación).
6. **Disparo del TRIAC:** onda de la red y la porción conducida, con marcas de ZC y el pulso en D3.
7. **Respuesta del control:** gráfica de temperatura, setpoint, banda ±0.5 °C, potencia, ventilador y alarmas, con ventanas de 2, 10 y 30 min.
8. **Modo osciloscopio** de 4 canales: red, cruce por cero, pulso de compuerta y voltaje en el foco.
9. **Registro de eventos.**

### 12.4 Gemelo 3D ampliado (pantalla completa)

- Botón **«Ampliar 3D»** → pantalla completa con distribución de "isla flotante".
- Modos: **Maqueta completa · Rayos X / interior · PCB de potencia · PCB de control · Paredes sólidas**.
- **Vista explosionada** con un slider de 0 a 100 %.
- PCBs, Arduino UNO y S2 Mini modelados en 3D, con posiciones copiadas en mm de los layouts de ARES. Pistas y serigrafía como textura.
- **Fichas por componente:** tocar una pieza muestra nombre, referencia, qué hace y **estado en vivo**. Por ejemplo, Q1 muestra α y ms del disparo actual; la sonda, la temperatura.
- Telemetría lateral, ventilador animado y partículas de aire en Rayos X.
- Prueba automática `tools/test_parts.mjs`: que existan todas las fichas y que nunca se muestre `NaN` sin datos.

### 12.5 Herramientas del proyecto web

| Herramienta | Uso |
|---|---|
| `tools/serve.mjs` | Servidor local en modo simulación (localhost:8080) |
| `tools/mock_s2.mjs` | S2 Mini falsa para probar el modo IoT sin hardware (localhost:8090/?s2=same) |
| `tools/build_data.mjs` | `web/` → `data/` gzip para LittleFS |
| `tools/build_embebido.mjs` | `web/` → `web_files.h` para la versión embebida |
| `tools/test_parts.mjs` | Prueba de las fichas del gemelo |

### 12.6 Estructura de archivos

```
web/index.html · css/app.css
web/js/config.js      parámetros (SP, PI, alarmas, IP, polling) — deben coincidir con el Arduino
web/js/telemetry.js   capa de datos: simulación o S2
web/js/main.js        interfaz
web/js/twin.js        gemelo 3D (modos, explosión, cámara, selección)
web/js/twin-pcb.js    PCBs, UNO y S2 en 3D
web/js/twin-parts.js  fichas de componentes
web/js/charts.js      gráfica de respuesta y onda del TRIAC
web/js/scope.js       osciloscopio
web/js/simulator.js   modelo térmico + PI
web/js/triac.js       potencia % ↔ retardo
web/vendor/           three.module.min.js, OrbitControls.js
firmware/             sketches de la S2 (LittleFS y embebido)
arduino_uno/          programa final del UNO
```

---

## 13. PCBs: diseño en Proteus y fabricación

### 13.1 Proceso

1. **Multisim:** simulación del canal del foco (250 W) y del ventilador (modelo R + L, ~184 mA).
2. **Proteus ISIS:** esquemáticos de las dos placas, con designadores coherentes con el layout.
3. **Proteus ARES:** layout de una cara (Bottom Copper).
4. **Fabricación casera:** impresión del Bottom Copper (sin espejo para planchado), transferencia térmica, grabado con **ácido**, perforado y soldadura.

### 13.2 Criterios de diseño

- Pistas de 120 V separadas entre sí (ideal 1.5–2 mm) y **separación de ≥ 6 mm entre el lado de 120 V y el de 5 V**.
- Los optoacopladores **cruzan la barrera de aislamiento**: el lado de 120 V va hacia los TRIAC, y el de 5 V hacia J4.
- **Sin puentes de alambre** como objetivo. Para cruzar pistas en una placa de una cara se pasa **por debajo del cuerpo de una resistencia**. Esa fue la razón para repartir R1/R2 en el canal del ventilador: cada conexión que cruza la pista gruesa del foco necesita su propia resistencia "puente".
- Huellas: TRIAC TO-220 (paso 2.54 mm), DIL06 / DIL04 para los optos, resistencias de ½ W con paso de 15–20 mm (huellas RES60/RES80, o *Make Package* a 20.32 mm), borneras de 5.08 mm (TBLOCK-I2/I3/I4) y tiras de pines de 2.54 mm (CONN-SIL).
- En simulación se aterriza el neutro; en el proyecto de PCB, la tierra (GROUND) solo va en el lado DC.

### 13.3 Placa de potencia (PCB 1)

Borneras J1, J2, J3, J5 (2 pines) y J4 (4 pines); Q1, Q2, U1, U2, U3, D1–D4; R1–R10; C6. FUSE1 con huella pequeña: se dejó **puenteada**, porque el fusible real va en un portafusible en el cable de entrada.

### 13.4 Placa de control (PCB 2)

Tiras de pines J10/J11 al Arduino; J14 + J16 (dos borneras de 2 pines, que juntas equivalen a una de 4) hacia J4; J8 y J13 de 3 pines; J9, J12 y J15 en tira de pines. Componentes pasivos: R12, R13, R14, R15, R16, R19, C3, C4, C5 y BZ1. Diseño de referencia de **104 × 66 mm sin puentes** (DRC limpio).

### 13.5 Herramientas propias de diseño (Python)

Para generar layouts de referencia y documentación, se escribieron scripts en Python:
- `layout.py`: huellas, posiciones y redes de cada placa;
- `manual.py`: enrutado y chequeo de reglas (clearance AC/DC, violaciones, redes abiertas);
- `ares_svg.py`: render estilo ARES a SVG/PNG;
- `sch.py` / `sch2.py`: esquemáticos estilo ISIS a SVG/PNG.

---

## 14. Maqueta física y montaje

- **Gabinete:** incubadora prestada de ~50 cm de ancho × 59 cm de alto, con piso de 47 × 36 cm. La cámara tiene paredes de vidrio y una puerta trasera de madera.
- **Calefactor:** foco de 250 W en socket de porcelana, colgado en la cámara.
- **Sonda DS18B20** en el centro de la cámara, a la altura de los huevos, sin luz directa del foco ni chorro directo del ventilador.
- **KSD301** atornillado en la parte alta de la cámara, a 8–10 cm del foco, sin iluminación directa.
- **Ventilador** de 120 mm en la parte superior.
- **Compartimento superior** con la electrónica: PCB de potencia, PCB de control, Arduino y S2 Mini, sobre una **capa aislante de cartón** que separa las placas del gabinete metálico. Se recomendó usar separadores para la PCB de potencia.
- **Disipador de aluminio aletado** para Q1. La pestaña del TRIAC se presiona contra el aluminio, metal con metal. Las caras del disipador cercanas a otros componentes se aislaron con cinta, y se verificó con continuidad que el disipador no toque ningún nodo.
- **Panel frontal:** LCD 16×2 y botones.
- **Alimentación:** clavija → portafusible → interruptor general → PCB de potencia. Arduino y S2 con cargadores USB de 5 V en la misma regleta.

---

## 15. Metodología por fases (cómo se construyó)

1. **Diseño y selección de componentes:** valores calculados (resistencias de compuerta, divisor, snubber, potencias, disipación).
2. **Simulación** en Multisim del lado de potencia.
3. **Protoboard por etapas**, con una guía interactiva propia de 6 etapas:
   1. Arduino + panel (5 V).
   2. Lado de 120 V **sin red**: revisión con multímetro.
   3. Red: canal del foco usando un **cautín de 40 W como carga**, con un **cautín de 30 W en serie como protección** en la primera conexión.
   4. Ventilador AC.
   5. Sistema completo.
   6. S2 Mini.
4. **Firmware incremental:** fase 1 (control y panel) → fase 1B (enlace con la S2) → programa de prueba de 120 V → **fase 2** (disparo real por fase).
5. **Proteus ISIS + ARES** y fabricación de las PCBs.
6. **Montaje en el gabinete** con el foco real, disipador y protecciones.
7. **Página IoT:** primero modo simulación, luego S2 falsa en Node y al final hardware real.
8. **Pruebas finales** de integración y ensayo de la presentación.

> Principio de trabajo: **cada etapa se verifica con mediciones antes de avanzar**: continuidad, resistencia, prueba de diodo, voltajes AC y DC, conteo de cruces.

---

## 16. Pruebas y mediciones

| Prueba | Resultado |
|---|---|
| Lado de control (LCD, sonda, botones, buzzer) | ✅ |
| Enlace serie Arduino → S2 | ✅ Trama `T=26.3;SP=37.5;F=100;V=0;A=0` recibida |
| Detector de cruce por cero | ✅ **120 cruces/s** |
| Canal del foco con cautín de 40 W, voltaje en ACV según el retardo | **0 ms → 0 V · 6 ms → 28.6 V · 4 ms → 61.1 V · 2 ms → 92.2 V** (tendencia correcta; el multímetro no es true RMS) |
| Ventilador ON/OFF con comando `v` | ✅ |
| Configuración R1/R2 repartida (como en la PCB) probada en protoboard | ✅ |
| Lazo PI con cautín en lata | ✅ Subió suave hasta 37.5 °C con la potencia en ~71–73 %. El ventilador entró al pasar de 37.8 °C |
| PCBs finales con foco de 250 W | ✅ Llega al setpoint; el ventilador corrige el sobrepaso; estable en pruebas de ~20 min |
| Página IoT con el hardware real | ✅ Datos en vivo iguales al LCD; cambio de setpoint confirmado por el Arduino |
| Alarma de sensor | ✅ Desconectar la sonda → "SIN SENSOR", foco 0 % y `--.-` en la página |
| Térmica de Q1 | Sin disipador se calentó demasiado en ~20 min → se instaló el disipador |

---

## 17. Problemas reales y cómo se resolvieron

Esta sección muestra el **proceso de depuración**, que fue la parte más formativa del proyecto.

1. **DS18B20 quemada:** la sonda suelta (TO-92) se conectó invertida y se dañó. Se usó la sonda impermeable y se documentó la polaridad.
2. **Puertos COM y carga de la S2:** el COM cambia de número al entrar en modo carga, y el IDE apuntaba al puerto equivocado. Además, el cable de A0 conectado impedía que la PC reconociera la S2. Se fijó un procedimiento: desconectar J15 al programar y usar la secuencia 0 + RST.
3. **Jumpers corridos un pin** (A1/A2) en el enlace serie: no llegaban datos. Se corrigió revisando pin por pin.
4. **60 cruces en lugar de 120:** un jumper del pin 1 del PC817 estaba corrido, y el puente solo rectificaba media onda. Se encontró con la idea de "AC1/AC2" y continuidad.
5. **0 cruces:** el portafusible estaba flojo y un cable de alimentación desconectado. En otra ocasión, en la PCB, el lazo del detector estaba abierto en el puente o el PC817: **88 V entre AC1 y AC2** mientras R7 y R8 marcaban 0 V. Aplicando "el elemento abierto se queda con el voltaje" se localizó y reparó.
6. **Ventilador siempre encendido:** el neutro estaba en **MT2 en lugar de MT1**. Se encontró midiendo y siguiendo el camino de la corriente.
7. **Descarga leve al tocar el interruptor:** terminales de 120 V expuestos. Se aislaron todos los terminales: bornera, interruptor y portafusible.
8. **Multímetro en DCV en vez de ACV:** daba lecturas sin sentido. Quedó como lección de método.
9. **Foco sin encender en la PCB:** el termostato no estaba conectado en J2, y el circuito del foco estaba abierto. Se puenteó J2 para las pruebas y luego se conectó el KSD301.
10. **R6 (1 kΩ ¼ W) se quemó tres veces**, la primera con llama. El análisis:
    - si Q1 no conduce, la corriente se va por MT2 → R5 → MOC → G → R6 → MT1, y R6 recibe ~10–14 W;
    - se encontró la **pista de compuerta cortada** (pin 4 del MOC → G de Q1 sin continuidad), probablemente dañada por el calor;
    - después, **carbonización del FR4** entre los pads de R6 y la pista de MT2, que pasa justo entre ellos: el carbón conduce, sobre todo caliente.
    - **Solución:** reparar la pista, raspar y limpiar el carbón, verificar en **Ω (no en continuidad)** que MT2 ↔ pads de R6 = OL, y montar una **R6 de 1 kΩ ½ W**. Funcionó.
    - **Lecciones:** R6 actuó como "fusible"; una resistencia de 1 kΩ no hace pitar el modo continuidad; nunca medir con puntas sueltas entre pines de un TO-220 energizado.
11. **MOC3021 posiblemente dañado** tras los incidentes: la prueba de diodo del LED daba un valor anómalo. Se comparó con el MOC3041 sano con el mismo multímetro.
12. **Q1 demasiado caliente** a los ~20 min con 250 W: se calculó la disipación (~1.7 W → +100 °C sin disipador) y se montó un disipador de aluminio aletado. Se aisló con cinta por fuera, nunca entre la pestaña y el aluminio, y se verificó que no tocara el MOC3021 ni otros nodos. Además se limitó la potencia máxima del foco al 80 % en el firmware (`POT_MAX`).
13. **Red WiFi de la S2 que se caía:** la página abría sin JavaScript. Causa: antena mal acoplada y caídas de voltaje en la LOLIN S2 Mini. Solución: `setTxPower(8.5 dBm)`.
14. **"No encontrado: /" en la página:** se había subido la versión LittleFS sin la imagen de archivos. Se detectó por el **tamaño del binario** (726 KB frente a ~1 MB esperado) y se creó la **versión embebida**, que se sube en un solo paso.
15. **Textos técnicos del gemelo 3D:** se revisaron contra el hardware real. R12/R13 estaban invertidas, la descripción del KSD301 decía que cortaba toda la línea y aparecía un J6 que no existe. Se corrigieron con una prueba automática.

---

## 18. Artefactos y herramientas producidas

| Artefacto | Descripción |
|---|---|
| **Guía de montaje en protoboard** (página interactiva) | 6 etapas, con dibujo de cada protoboard, fichas por componente, checklists de verificación y simulación. Versión final con el cautín como carga y el canal del ventilador R1/R2 |
| **Gemelo digital 3D** (página) | Gabinete real, ambas PCBs, Arduino cableado, S2 Mini |
| **Visor 3D de las PCBs** | Placas de potencia y control con inspección por pieza y por red |
| **Documento Proteus** | Tablas de componentes ISIS/ARES, reglas, coordenadas y guía de montaje en Proteus |
| **Imágenes estilo ISIS y ARES** | Esquemáticos y layouts de las dos placas, con los designadores finales |
| **PDF de diseño** | Figuras de Multisim y Proteus |
| **Scripts Python de PCB** | Layout, enrutado con DRC y render SVG/PNG estilo ARES e ISIS |
| **Firmware** | Fase 1, 1B, prueba de 120 V, fase 2 (final), receptor de prueba de la S2, firmware de la S2 (LittleFS y embebido) |
| **Página IoT** | Proyecto web completo, con herramientas Node (servidor, S2 falsa, build y pruebas) |
| **Documentación** | `PROYECTO_INCUBADORA.md` (contexto), `TRASPASO.md` y `CAMBIOS_*.md` de la página IoT, y este documento |
| **Guion de presentación** | Exposición de 5 minutos en 3 partes, guion de la demostración y preguntas probables |

---

## 19. Seguridad eléctrica

1. El aislamiento entre 120 V y 5 V **solo** lo dan los optoacopladores. Nunca se conecta la tierra del Arduino, la laptop o el osciloscopio al lado de 120 V.
2. El lado de 120 V se prueba **por etapas**: primero sin red, con continuidad; luego con una **carga en serie de protección**; un solo integrante manipula; **todo cambio se hace desenchufado**.
3. En protoboard, solo cargas de ≤ ~100 W. El foco de 250 W solo en PCB.
4. Nada de jumpers Dupont en el lado de 120 V: cable de **18 AWG**, punteras y termoencogible.
5. **Fusible en la fase**, interruptor en la fase y **KSD301 en serie con el foco**, independiente del software.
6. Placas **separadas del gabinete metálico**. Se verifica en continuidad que J1 ↔ gabinete = OL.
7. **Disipador obligatorio** en el TRIAC del foco. Con un BTA (pestaña aislada) no hace falta mica.
8. La S2 Mini trabaja a **3.3 V**: TX del Arduino siempre por el divisor, y el 5 V del Arduino nunca va a la S2.
9. No medir con puntas sueltas entre pines muy juntos con la placa energizada; usar caimanes conectados antes de encender.
10. Con el TRIAC del lado del neutro, el socket del foco puede tener 120 V aunque el foco esté apagado.

---

## 20. Operación (cómo se usa)

1. Revisar con todo apagado: foco enroscado, sonda y KSD301 en la cámara, cables entre placas.
2. Encender en orden: **Arduino** (cargador USB) → **S2 Mini** (cargador USB-C) → **red** (interruptor general).
3. En el celular: datos móviles apagados → red **Incubadora** → **http://192.168.4.1**.
4. Ajustar el setpoint desde la página o con SET / SUBIR / BAJAR.
5. Para apagar: red → S2 → Arduino.
6. Para depurar: Serial Plotter a 9600 (temperatura, setpoint, potencia) con el Arduino conectado a la laptop por USB.

---

## 21. Mejoras futuras

- Bajar más la potencia máxima (hoy `POT_MAX = 80 %`) o usar un foco de 100–150 W si alcanza la temperatura, para reducir el calor de Q1.
- Montar Q1 con un **tornillo M3** al disipador, en lugar de presión mecánica.
- Separadores de nylon para las placas y caja dedicada para la electrónica, con ventilación.
- Ranura de aislamiento física en la PCB de potencia y pistas de 120 V más anchas (1.5–2 mm).
- **Sensor de humedad** (DHT22 / SHT31) y control de humedad.
- **Volteo automático de huevos** con un servo o motor paso a paso.
- Historial en la nube (Firebase / Supabase) y notificaciones al celular.
- Autotuning del PI, o un modelo de la planta identificado con datos reales (MATLAB / Simulink).
- PCB de doble cara fabricada profesionalmente.

---

## 22. Habilidades demostradas

| Área | Evidencia en el proyecto |
|---|---|
| Electrónica de potencia | Control por ángulo de fase con TRIAC, detección de cruce por cero, optoaislamiento, snubber, disipación térmica |
| Sistemas embebidos | Interrupciones externas, Timer1 a nivel de registros, ISR con `PORTD`, comunicación serie sin romper la temporización crítica, EEPROM, 1-Wire, I²C |
| Control automático | PI con anti-windup, linealización de la planta (inversión de la curva de potencia), histéresis |
| IoT | ESP32-S2 como punto de acceso y servidor HTTP, API REST, protocolo con confirmación y reintentos, página que funciona sin internet |
| Desarrollo web | JavaScript modular sin frameworks, Three.js (gemelo digital 3D con vista explosionada y fichas en vivo), gráficas en tiempo real, simulador térmico |
| Diseño de PCB | Proteus ISIS/ARES, una cara sin puentes, reglas de aislamiento AC/DC, fabricación casera con ácido |
| Simulación | Multisim (potencia), simulador propio en la página |
| Herramientas y automatización | Scripts Python para layout, DRC y render; herramientas Node para pruebas, mock del hardware y build |
| Depuración y seguridad | Diagnóstico sistemático con multímetro, análisis de fallas (carbonización, pista abierta, térmica), protocolos de prueba seguros en 120 V |
| Trabajo en equipo y comunicación | Proyecto de 3 personas, presentación ganadora en la feria de proyectos (nivel PRO) |

---

## 23. Glosario

- **TRIAC:** semiconductor bidireccional que conduce corriente alterna después de recibir un pulso en su compuerta, y se apaga solo cuando la corriente pasa por cero.
- **Ángulo de fase (α):** punto del semiciclo en que se dispara el TRIAC.
- **Cruce por cero (ZC):** instante en que la onda de la red pasa por 0 V. Ocurre 120 veces por segundo a 60 Hz.
- **Optotriac / optoacoplador:** dispositivo que transmite una señal con luz entre dos circuitos aislados eléctricamente.
- **Snubber:** red RC que protege a un semiconductor de los picos de voltaje.
- **PI:** controlador proporcional-integral.
- **Anti-windup:** límite del término integral para que no se acumule de más mientras la salida está saturada.
- **Gemelo digital:** representación virtual del sistema físico, alimentada con sus datos en vivo.
- **AP (punto de acceso):** modo en que el ESP32 crea su propia red WiFi.
- **LittleFS:** sistema de archivos en la memoria flash del ESP32.
- **MT1 / MT2 / G:** terminales principales y compuerta del TRIAC.
