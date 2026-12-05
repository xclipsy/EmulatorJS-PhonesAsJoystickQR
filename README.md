<div align="center">
  <img src="docs/screenshots/logo.png" alt="PhoneStick Logo" width="88" />
  <h1>PhoneStick — EmulatorJS PhonesAsJoystickQR</h1>
  <p><strong>Convierte cualquier celular en un mando retro de baja latencia escaneando un código QR.</strong></p>
  <p>
    <em>Fork de <a href="https://github.com/EmulatorJS/EmulatorJS">EmulatorJS</a> · Diseño visual inspirado en <a href="https://github.com/iisu-network/iiSU">iiSU</a> y <a href="https://github.com/LucasAlexandrou/LethalTheme-ES">LethalTheme-ES</a></em>
  </p>
</div>

---

## ¿Qué es PhoneStick?

**PhoneStick** es un fork de **EmulatorJS** pensado para jugar en el navegador usando hasta **4 teléfonos móviles simultáneos (P1–P4)** como mandos inalámbricos, sin instalar aplicaciones nativas en el celular.

Basta con abrir el dashboard en la PC (en red local o desplegado en la nube con Render), escanear el **código QR**, escribir un **Nickname** y pulsar **PLAY**. El celular adapta automáticamente su diseño táctil a la consola seleccionada y envía las pulsaciones directo al núcleo WASM de RetroArch.

---

## Capturas de la Plataforma

### Selector de Consolas (26 sistemas + `ALL`)
![Selector de Consolas](docs/screenshots/consoles.png)

### Emparejamiento por QR y Ranuras P1–P4
![Emparejamiento QR](docs/screenshots/qr-pairing.png)

### Conexión y Control Táctil desde el Celular
<p align="center">
  <img src="docs/screenshots/mobile-join.png" alt="Pantalla de unión móvil" width="260" />
  &nbsp;&nbsp;&nbsp;
  <img src="docs/screenshots/mobile-pad.png" alt="Mando táctil en celular" width="520" />
</p>

---

## Arquitectura Técnica y Funcionalidades

### 1. Transporte de Ultra-Baja Latencia (`WebRTC` + `WS-BIN`)
- **Canal principal P2P:** `RTCDataChannel` configurado en modo no ordenado y sin retransmisiones (`ordered: false, maxRetransmits: 0`) con múltiples servidores STUN y `restartIce()` automático.
- **Fallback automático:** WebSocket binario (`ws`) con `perMessageDeflate: false` y `socket.setNoDelay(true)` (Nagle desactivado).
- **Protocolo de Snapshots `0x04` (12 bytes):** En lugar de eventos sueltos que pueden perderse y dejar un botón pegado, cada paquete envía la máscara completa de 32 bits de botones (`0–29`), 4 ejes analógicos (`int8`) y un número de secuencia `uint16`.
  - Cada cambio se duplica a los `8 ms`, mantiene un *keepalive* de `50 ms` mientras haya botones activos y cuenta con un *watchdog* de `500 ms` en el host para liberar entradas si un dispositivo pierde señal.
- **Inyección directa en WASM:** El host decodifica el snapshot y llama directamente a `GameManager.simulateInput(player, buttonId, value)` (`Module.cwrap("simulate_input", ...)`), sin polling intermedio.

### 2. Controles Adaptativos y Personalizables
- **Mapeo por consola:** Layouts dedicados para NES, SNES, N64 (stick analógico + Z + C-Buttons), GBA, GB, NDS, PSX (DualShock), PSP, Mega Drive / Arcade (6 botones), Atari, PC Engine, etc.
- **Editor en vivo (`⚙ EDITAR`):** Permite intercambiar botones (`A ↔ B`, `X ↔ Y`), activar modo **Zurdo**, alternar D-Pad de **4 u 8 direcciones**, ajustar **tamaño (85–125 %)**, **opacidad**, **deadzone**, activar **Turbo** y guardar la configuración por consola en `localStorage`.
- **Navegación remota:** El jugador `P1` puede navegar el menú principal (`LB` / `RB`, cruceta, `A`, `B`) directamente desde el celular.
- **Vibración háptica:** Perfiles diferenciados por tipo de botón y paquetes remotos `0x03` desde el host.

### 3. Interfaz, Calidad de Emulación y Relación de Aspecto
- **Diseño visual:** Basado en la estética de **iiSU** y **LethalTheme-ES** (`CalSans.ttf`, `dark-bg.png`, iconos por consola y extracción automática del color ambiental dominante de cada tarjeta).
- **Escenario `4:3` / por consola:** Ajuste automático de proporción (`4:3` en N64/NES/SNES/PSX, `3:2` en GBA, `10:9` en GB, `16:9` en PSP) con fondo suave opaco, recorte limpio del *overscan* en N64 y opción de luz ambiental dinámica.
- **Calidad y estabilidad:** Presets de Shaders (`crt-easymode`, `crt-aperture`, `2xScaleHQ`, `4xScaleHQ`), VSync, contador de FPS, validación previa de `crossOriginIsolated`/`WebGL2` y *watchdog* de arranque.

---

## Instalación y Uso Local

```bash
# 1. Clonar el repositorio
git clone https://github.com/xclipsy/EmulatorJS-PhonesAsJoystickQR.git
cd EmulatorJS-PhonesAsJoystickQR

# 2. Instalar dependencias (omite la descarga masiva de cores opcionales)
npm install --omit=optional

# 3. Iniciar servidor HTTP + WebSocket + QR
npm start
```

Abre `http://localhost:8000` en tu PC. Si colocas ROMs en la carpeta `./roms/`, aparecerán automáticamente en la biblioteca; también puedes arrastrar cualquier ROM directamente al navegador.

### Pruebas Automatizadas
```bash
npm test
```
Ejecuta `tests/input-protocol.test.js` validando codificación `0x04`, desbordamiento de secuencia, simulación de 20 % de pérdida de paquetes sin botones pegados, hápticos `0x03` y reconexión por token en `server.js`.

### Despliegue en Render
El proyecto incluye `render.yaml` listo para desplegar como Web Service en Node.js con `/api/health` y detección automática de HTTPS/WSS para que el QR funcione desde cualquier red.

---

## ¡Haz tu Fork y Contribuye!

Este proyecto nació como un experimento abierto sobre **EmulatorJS** y está pensado para seguir creciendo con la comunidad:
- ¿Quieres añadir soporte para más consolas, mejorar la estética, optimizar la compresión o sumar nuevas funciones al mando táctil?
- **Haz un Fork**, crea tu rama (`git checkout -b feature/mi-mejora`) y abre un Pull Request.

> **Nota sobre contribuciones ([AGENTS.md](AGENTS.md)):** Este fork mantiene la licencia **GPL-3.0** de EmulatorJS. Si utilizas asistencia de IA en tus commits o Pull Requests, recuerda incluir `Assisted-by: <modelo>` al final del mensaje.
