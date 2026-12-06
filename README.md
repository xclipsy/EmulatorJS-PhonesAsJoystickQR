<div align="center">
  <img src="docs/screenshots/logo.png" alt="PhoneStick Logo" width="88" />
  <h1>PhoneStick — EmulatorJS PhonesAsJoystickQR</h1>
  <p><strong>Turn any phone into a low-latency retro controller by scanning a QR code.</strong></p>
  <p>
    <em>Fork of <a href="https://github.com/EmulatorJS/EmulatorJS">EmulatorJS</a> · Visual design inspired by <a href="https://github.com/iisu-network/iiSU">iiSU</a> and <a href="https://github.com/LucasAlexandrou/LethalTheme-ES">LethalTheme-ES</a></em>
  </p>
</div>

---

## What Is PhoneStick?

**PhoneStick** is a fork of **EmulatorJS** designed for browser gaming with up to **4 phones (P1–P4)** used simultaneously as wireless controllers, without installing any native apps on the phones.

Open the dashboard on your PC (on a local network or deployed to the cloud with Render), scan the **QR code**, enter a **nickname**, and press **PLAY**. The phone automatically adapts its touch layout to the selected console and sends input directly to the RetroArch WASM core.

---

## Platform Screenshots

### Console Selector (26 systems + `ALL`)
![Console selector](docs/screenshots/consoles.png)

### QR Pairing and P1–P4 Slots
![QR pairing](docs/screenshots/qr-pairing.png)

### Phone Connection and Touch Controls
<p align="center">
  <img src="docs/screenshots/mobile-join.png" alt="Mobile join screen" width="260" />
  &nbsp;&nbsp;&nbsp;
  <img src="docs/screenshots/mobile-pad.png" alt="Phone touch controller" width="520" />
</p>

---

## Technical Architecture and Features

### 1. Ultra-Low-Latency Transport (`WebRTC` + `WS-BIN`)
- **Primary P2P channel:** `RTCDataChannel` configured for unordered delivery without retransmissions (`ordered: false, maxRetransmits: 0`) using multiple STUN servers and automatic `restartIce()`.
- **Automatic fallback:** Binary WebSocket (`ws`) with `perMessageDeflate: false` and `socket.setNoDelay(true)` (Nagle disabled).
- **`0x04` snapshot protocol (12 bytes):** Instead of individual events that can be lost and leave a button stuck, each packet sends the complete 32-bit button mask (`0–29`), 4 analog axes (`int8`), and a `uint16` sequence number.
  - Each change is sent every `8 ms`, keeps a `50 ms` keepalive while buttons are active, and includes a `500 ms` host watchdog that releases input if a device loses its connection.
- **Direct WASM injection:** The host decodes the snapshot and calls `GameManager.simulateInput(player, buttonId, value)` directly (`Module.cwrap("simulate_input", ...)`) without intermediate polling.

### 2. Adaptive and Customizable Controls
- **Console-specific mapping:** Dedicated layouts for NES, SNES, N64 (analog stick + Z + C-buttons), GBA, GB, NDS, PSX (DualShock), PSP, Mega Drive / Arcade (6 buttons), Atari, PC Engine, and more.
- **Live editor (`⚙ EDIT`):** Swap buttons (`A ↔ B`, `X ↔ Y`), enable **left-handed** mode, switch between **4- and 8-direction** D-pads, adjust **size (85–125%)**, **opacity**, and **dead zone**, enable **Turbo**, and save console-specific settings in `localStorage`.
- **Remote navigation:** Player `P1` can navigate the main menu (`LB` / `RB`, D-pad, `A`, `B`) directly from the phone.
- **Haptic vibration:** Different profiles by button type and remote `0x03` packets from the host.

### 3. Interface, Emulation Quality, and Aspect Ratio
- **Visual design:** Based on the aesthetics of **iiSU** and **LethalTheme-ES** (`CalSans.ttf`, `dark-bg.png`, console icons, and automatic extraction of each card's dominant ambient color).
- **`4:3` and console-specific aspect ratios:** Automatic ratio adjustment (`4:3` for N64/NES/SNES/PSX, `3:2` for GBA, `10:9` for GB, `16:9` for PSP) with a soft opaque background, clean N64 overscan cropping, and optional dynamic ambient lighting.
- **Quality and stability:** Shader presets (`crt-easymode`, `crt-aperture`, `2xScaleHQ`, `4xScaleHQ`), VSync, FPS counter, preflight validation of `crossOriginIsolated`/`WebGL2`, and a startup watchdog.

---

## Local Installation and Usage

```bash
# 1. Clone the repository
git clone https://github.com/xclipsy/EmulatorJS-PhonesAsJoystickQR.git
cd EmulatorJS-PhonesAsJoystickQR

# 2. Install dependencies (skip the optional bulk core download)
npm install --omit=optional

# 3. Start the HTTP + WebSocket + QR server
npm start
```

Open `http://localhost:8000` on your PC. ROMs placed in the `./roms/` folder appear automatically in the library; you can also drag any ROM directly into the browser.

### Automated Tests
```bash
npm test
```
Runs `tests/input-protocol.test.js`, which validates `0x04` encoding, sequence overflow, 20% packet-loss simulation without stuck buttons, `0x03` haptics, and token-based reconnection in `server.js`.

### Render Deployment
The project includes a ready-to-use `render.yaml` for deployment as a Node.js Web Service, with `/api/health` and automatic HTTPS/WSS detection so the QR code works across networks.

---

## Fork and Contribute!

This project began as an open experiment around **EmulatorJS** and is designed to keep growing with the community:
- Want to add support for more consoles, improve the visuals, optimize compression, or add new touch-controller features?
- **Fork the repository**, create a branch (`git checkout -b feature/my-improvement`), and open a pull request.

> **Contribution note ([AGENTS.md](AGENTS.md)):** This fork maintains EmulatorJS's **GPL-3.0** license. If you use AI assistance in your commits or pull requests, include `Assisted-by: <model-name>` at the end of the message.
