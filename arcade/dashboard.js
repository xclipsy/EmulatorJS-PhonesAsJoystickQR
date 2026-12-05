import {
    ALL_SYSTEMS,
    detectSystemFromFilename,
    getSystemMeta,
    getSystemAspect
} from "./systems.js";
import { HostJoystickBridge } from "./host-bridge.js";
import { SpatialNavigator } from "./ui-nav.js";

const TAB_ORDER = ["consoles", "qr", "roms", "settings"];

const NEOSTATION_ORDER = [
    "arcade", "atari2600", "nes", "pce", "segaMD",
    "gb", "segaGG", "snes", "segaSaturn", "psx",
    "n64", "gba", "nds", "ngp", "psp",
    "3ds", "ws", "vb", "segaCD", "mame",
    "atari7800", "lynx", "jaguar", "c64", "amiga", "dos"
];

const VALID_THEMES = new Set(["lethal-purple", "lethal-cyan", "clounet"]);

const savedSettings = (() => {
    try {
        return JSON.parse(localStorage.getItem("phonestick_settings") || "{}");
    } catch {
        return {};
    }
})();

const state = {
    activeTab: "consoles",
    selectedSystem: "nes",
    filterByConsole: false,
    selectedRomFile: null,
    selectedLocalRomPath: "",
    localRoms: [],
    serverHealthy: false,
    publicUrl: null,
    selectedLanIp: location.hostname || "127.0.0.1",
    port: location.port || "8000",
    roomId: "----",
    players: [],
    ambientCache: new Map(),
    bootWatchdog: null,
    ambilightTimer: null,
    settings: {
        theme: VALID_THEMES.has(savedSettings.theme) ? savedSettings.theme : "lethal-purple",
        shader: savedSettings.shader || "disabled",
        aspect: savedSettings.aspect || "auto",
        ambilight: savedSettings.ambilight || "soft",
        vsync: savedSettings.vsync || "enabled",
        fps: savedSettings.fps || "hide",
        threads: savedSettings.threads || "auto",
        debug: savedSettings.debug || "off"
    }
};

const els = {
    playersPill: document.getElementById("players-pill"),
    clockReadout: document.getElementById("clock-readout"),
    btnLb: document.getElementById("btn-lb"),
    btnRb: document.getElementById("btn-rb"),
    tabs: Array.from(document.querySelectorAll(".ns-tab")),
    consoleGrid: document.getElementById("console-grid"),
    qrSystemBadge: document.getElementById("qr-system-badge"),
    qrFrame: document.getElementById("qr-frame"),
    lanSelect: document.getElementById("lan-select"),
    qrUrlBox: document.getElementById("qr-url-box"),
    copyUrlBtn: document.getElementById("copy-url-btn"),
    playersGrid: document.getElementById("players-grid"),
    romPanelTitle: document.getElementById("rom-panel-title"),
    romAspectBadge: document.getElementById("rom-aspect-badge"),
    preflightAlert: document.getElementById("preflight-alert"),
    dropzone: document.getElementById("rom-dropzone"),
    romInput: document.getElementById("rom-input"),
    biosInput: document.getElementById("bios-input"),
    romInfo: document.getElementById("rom-selected-info"),
    launchBtn: document.getElementById("launch-btn"),
    romSearch: document.getElementById("rom-search"),
    localRomsList: document.getElementById("local-roms-list"),
    footerRoom: document.getElementById("footer-room"),
    emulatorStage: document.getElementById("emulator-stage"),
    ambilightCanvas: document.getElementById("ambilight-canvas"),
    viewportBezel: document.getElementById("viewport-bezel"),
    hudSystem: document.getElementById("hud-system"),
    hudPlayers: document.getElementById("hud-players"),
    hudRestartBtn: document.getElementById("hud-restart-btn"),
    hudQrBtn: document.getElementById("hud-qr-btn"),
    hudExitBtn: document.getElementById("hud-exit-btn"),
    watchdogBanner: document.getElementById("watchdog-banner"),
    watchdogMsg: document.getElementById("watchdog-msg"),
    watchdogRetryBtn: document.getElementById("watchdog-retry-btn"),
    watchdogExitBtn: document.getElementById("watchdog-exit-btn"),
    qrModal: document.getElementById("qr-modal"),
    qrModalFrame: document.getElementById("qr-modal-frame"),
    qrModalUrl: document.getElementById("qr-modal-url"),
    qrModalClose: document.getElementById("qr-modal-close"),
    setTheme: document.getElementById("set-theme"),
    setShader: document.getElementById("set-shader"),
    setAspect: document.getElementById("set-aspect"),
    setAmbilight: document.getElementById("set-ambilight"),
    setVsync: document.getElementById("set-vsync"),
    setFps: document.getElementById("set-fps"),
    setThreads: document.getElementById("set-threads"),
    setDebug: document.getElementById("set-debug")
};

// Shared 16x16 canvas for extracting dominant background/accent color from each PNG icon
const colorSampleCanvas = document.createElement("canvas");
colorSampleCanvas.width = 16;
colorSampleCanvas.height = 16;
const colorSampleCtx = colorSampleCanvas.getContext("2d", { willReadFrequently: true });

function applyImageAmbientColor(img, tile, cacheKey) {
    const cached = state.ambientCache.get(cacheKey);
    if (cached) {
        tile.style.setProperty("--tile-accent", cached.accent);
        tile.style.setProperty("--tile-glow", cached.glow);
        return;
    }
    if (!colorSampleCtx) return;
    try {
        colorSampleCtx.clearRect(0, 0, 16, 16);
        colorSampleCtx.drawImage(img, 0, 0, 16, 16);
        const data = colorSampleCtx.getImageData(0, 0, 16, 16).data;
        let rSum = 0;
        let gSum = 0;
        let bSum = 0;
        let wSum = 0;

        for (let i = 0; i < data.length; i += 4) {
            const a = data[i + 3];
            if (a < 120) continue;
            const r = data[i];
            const g = data[i + 1];
            const b = data[i + 2];
            const max = Math.max(r, g, b);
            const min = Math.min(r, g, b);
            const sat = max === 0 ? 0 : (max - min) / max;
            const lum = (r + g + b) / 3;
            if (lum < 22 || lum > 245) continue;
            const weight = 0.25 + sat * 2.5 + (lum / 255) * 0.5;
            rSum += r * weight;
            gSum += g * weight;
            bSum += b * weight;
            wSum += weight;
        }

        if (wSum > 0) {
            const boost = 1.18;
            const r = Math.min(255, Math.round((rSum / wSum) * boost));
            const g = Math.min(255, Math.round((gSum / wSum) * boost));
            const b = Math.min(255, Math.round((bSum / wSum) * boost));
            const result = {
                accent: `rgb(${r}, ${g}, ${b})`,
                glow: `rgba(${r}, ${g}, ${b}, 0.48)`
            };
            state.ambientCache.set(cacheKey, result);
            tile.style.setProperty("--tile-accent", result.accent);
            tile.style.setProperty("--tile-glow", result.glow);
        }
    } catch {
        // Fallback stays on system accent
    }
}


function pulseBumper(btn) {
    if (!btn) return;
    btn.classList.add("bumper-pulse");
    clearTimeout(btn._pulseTimer);
    btn._pulseTimer = setTimeout(() => btn.classList.remove("bumper-pulse"), 160);
}

const nav = new SpatialNavigator({
    onTabStep: (delta) => {
        pulseBumper(delta < 0 ? els.btnLb : els.btnRb);
        const idx = TAB_ORDER.indexOf(state.activeTab);
        const next = (idx + delta + TAB_ORDER.length) % TAB_ORDER.length;
        switchTab(TAB_ORDER[next], delta);
    },
    onBack: () => {
        if (els.qrModal.classList.contains("open")) {
            els.qrModal.classList.remove("open");
            return;
        }
        if (state.activeTab !== "consoles") {
            switchTab("consoles", -1);
        }
    },
    onQuickRom: () => switchTab("roms", 1)
});

const bridge = new HostJoystickBridge({
    onStateChange: (snapshot) => {
        state.roomId = snapshot.roomId || "----";
        state.players = snapshot.players || [];
        renderConnectionState();
        refreshQr();
    },
    onActivity: ({ slot }) => pulseSlot(slot),
    onMenuInput: ({ buttonId, pressed }) => nav.handlePhoneButton(buttonId, pressed)
});

function saveSettings() {
    localStorage.setItem("phonestick_settings", JSON.stringify(state.settings));
}

function applyTheme() {
    document.documentElement.setAttribute("data-theme", state.settings.theme);
}

function hasWebGL2() {
    try {
        const c = document.createElement("canvas");
        return Boolean(c.getContext("webgl2"));
    } catch {
        return false;
    }
}

function switchTab(tabId, direction = 0) {
    if (!TAB_ORDER.includes(tabId)) return;
    const prevIdx = TAB_ORDER.indexOf(state.activeTab);
    const nextIdx = TAB_ORDER.indexOf(tabId);
    const dir = direction !== 0 ? direction : (nextIdx >= prevIdx ? 1 : -1);

    state.activeTab = tabId;
    els.tabs.forEach((btn) => btn.classList.toggle("active", btn.dataset.tab === tabId));

    document.querySelectorAll(".ns-tab-panel").forEach((panel) => {
        const isActive = panel.id === `panel-${tabId}`;
        panel.classList.remove("active", "anim-left", "anim-right");
        if (isActive) {
            void panel.offsetWidth;
            panel.classList.add("active", dir >= 0 ? "anim-right" : "anim-left");
        }
    });

    requestAnimationFrame(() => nav.focusItem(0, false));
}

function getControllerUrl() {
    const isRemote = !["localhost", "127.0.0.1"].includes(location.hostname);
    const base = state.publicUrl
        || (isRemote ? location.origin : `http://${state.selectedLanIp}:${state.port}`);
    const params = new URLSearchParams({
        room: state.roomId,
        system: state.selectedSystem
    });
    return `${base}/controller.html?${params.toString()}`;
}

async function refreshQr() {
    if (!state.serverHealthy || !state.roomId || state.roomId === "----") return;
    const url = getControllerUrl();
    els.qrUrlBox.textContent = url;
    els.qrModalUrl.textContent = url;

    try {
        const res = await fetch(`/api/qr?text=${encodeURIComponent(url)}`);
        if (!res.ok) return;
        const svg = await res.text();
        els.qrFrame.innerHTML = svg;
        els.qrModalFrame.innerHTML = svg;
    } catch {
        // Ignore transient network errors
    }
}

function pulseSlot(slot) {
    for (const root of [els.playersGrid, els.hudPlayers]) {
        const item = root.querySelector(`[data-slot="${slot}"]`);
        if (!item) continue;
        item.classList.add("pulse");
        clearTimeout(item._pulseTimer);
        item._pulseTimer = setTimeout(() => item.classList.remove("pulse"), 120);
    }
}

function renderConnectionState() {
    els.footerRoom.textContent = state.roomId;
    els.playersPill.textContent = `${state.players.length}/4`;

    const slotByIdx = new Map(state.players.map((p) => [p.slot, p]));
    els.playersGrid.innerHTML = "";
    els.hudPlayers.innerHTML = "";

    for (let i = 0; i < 4; i++) {
        const p = slotByIdx.get(i);
        const card = document.createElement("div");
        card.className = `ns-player-card ${p ? "connected" : ""}`;
        card.dataset.slot = String(i);

        if (p) {
            card.innerHTML = `
                <div style="display:flex; justify-content:space-between; align-items:center;">
                    <strong class="p-nick" style="font-size:14px;"></strong>
                    <span class="ns-pill online" style="padding:2px 8px; font-size:11px;">P${i + 1} · ${p.transport}</span>
                </div>
                <div style="display:flex; justify-content:space-between; align-items:center; font-size:11.5px; color:var(--ns-muted);">
                    <span>Perdidos: ${p.dropped || 0}</span>
                    <div style="display:flex; gap:6px;">
                        <button type="button" class="ns-icon-btn btn-vib" style="padding:3px 8px; font-size:11px;">Vibrar</button>
                        <button type="button" class="ns-icon-btn btn-kick" style="padding:3px 8px; font-size:11px;">Quitar</button>
                    </div>
                </div>
            `;
            card.querySelector(".p-nick").textContent = p.nickname;
            card.querySelector(".btn-vib").addEventListener("click", () => bridge.sendHaptic(i, 220, 40));
            card.querySelector(".btn-kick").addEventListener("click", () => bridge.kickPlayer(i));
        } else {
            card.innerHTML = `
                <div style="display:flex; justify-content:space-between; align-items:center;">
                    <strong style="color:var(--ns-muted);">Ranura P${i + 1}</strong>
                    <span style="font-size:11px; color:var(--ns-muted);">Libre</span>
                </div>
                <div style="font-size:11.5px; color:var(--ns-muted);">Escanea el QR para conectar</div>
            `;
        }
        els.playersGrid.appendChild(card);

        const hudChip = document.createElement("span");
        hudChip.className = `ns-pill ${p ? "online" : ""}`;
        hudChip.dataset.slot = String(i);
        hudChip.textContent = p ? `P${i + 1}: ${p.nickname} (${p.transport})` : `P${i + 1}: --`;
        els.hudPlayers.appendChild(hudChip);
    }
}

function countRomsForSystem(systemId) {
    let count = 0;
    for (const r of state.localRoms) {
        if (detectSystemFromFilename(r.name) === systemId) count++;
    }
    return count;
}

function bindTileArtwork(tile, imgPath, cacheKey, fallbackHex) {
    tile.style.setProperty("--tile-accent", fallbackHex);
    tile.style.setProperty("--tile-glow", `${fallbackHex}75`);
    const img = tile.querySelector("img");
    if (!img) return;
    if (img.complete && img.naturalWidth > 0) {
        applyImageAmbientColor(img, tile, cacheKey);
    } else {
        img.addEventListener("load", () => applyImageAmbientColor(img, tile, cacheKey), { once: true });
    }
}

function renderConsoleGrid() {
    els.consoleGrid.innerHTML = "";

    // Tile 0: ALL using LethalTheme-ES auto-allgames.png
    const allTile = document.createElement("button");
    allTile.type = "button";
    allTile.className = "ns-tile";
    allTile.dataset.navItem = "true";
    const totalLabel = state.localRoms.length ? `ALL (${state.localRoms.length})` : "ALL";
    allTile.innerHTML = `
        <div class="ns-tile-icon">
            <img src="assets/systems/all.png" alt="Todas las consolas" loading="eager">
        </div>
        <span class="ns-tile-title">${totalLabel}</span>
    `;
    bindTileArtwork(allTile, "assets/systems/all.png", "all", "#8762b8");
    allTile.addEventListener("click", () => {
        state.filterByConsole = false;
        renderLocalRoms();
        switchTab("roms", 1);
    });
    els.consoleGrid.appendChild(allTile);

    const orderedSystems = NEOSTATION_ORDER
        .map((id) => ALL_SYSTEMS.find((s) => s.id === id))
        .filter(Boolean);

    for (const sys of orderedSystems) {
        const romCount = countRomsForSystem(sys.id);
        const tile = document.createElement("button");
        tile.type = "button";
        tile.className = `ns-tile ${state.selectedSystem === sys.id ? "selected" : ""}`;
        tile.dataset.navItem = "true";

        const label = romCount > 0 ? `${sys.name} (${romCount})` : sys.name;
        const imgSrc = `assets/systems/${sys.id}.png`;
        tile.innerHTML = `
            <div class="ns-tile-icon">
                <img src="${imgSrc}" alt="${sys.name}" loading="lazy">
            </div>
            <span class="ns-tile-title">${label}</span>
        `;
        bindTileArtwork(tile, imgSrc, sys.id, sys.accent);

        tile.addEventListener("click", () => {
            selectSystem(sys.id);
            state.filterByConsole = true;
            renderLocalRoms();
            switchTab("roms", 1);
        });
        els.consoleGrid.appendChild(tile);
    }
}

function validatePreflight(systemId) {
    const meta = getSystemMeta(systemId);
    const warnings = [];
    if (meta.requiresThreads && !window.crossOriginIsolated) {
        warnings.push(`${meta.name} requiere aislamiento COOP/COEP (SharedArrayBuffer) para multihilo.`);
    }
    if (meta.requiresWebGL2 && !hasWebGL2()) {
        warnings.push(`${meta.name} requiere soporte de aceleración gráfica WebGL2 en tu navegador.`);
    }
    if (warnings.length > 0) {
        els.preflightAlert.textContent = warnings.join(" ");
        els.preflightAlert.classList.add("visible");
    } else {
        els.preflightAlert.textContent = "";
        els.preflightAlert.classList.remove("visible");
    }
}

function selectSystem(systemId) {
    state.selectedSystem = systemId;
    const meta = getSystemMeta(systemId);
    const aspect = getSystemAspect(systemId);

    els.qrSystemBadge.textContent = `${meta.name} · ${aspect.label}`;
    els.romPanelTitle.textContent = `Cargar Juego — ${meta.name}`;
    els.romAspectBadge.textContent = aspect.label;
    els.hudSystem.textContent = `${meta.name} · ${aspect.label}`;

    validatePreflight(systemId);
    bridge.setSystem(systemId, getSelectedGameName());
    renderConsoleGrid();
    refreshQr();
}

function getSelectedGameName() {
    if (state.selectedRomFile) {
        return state.selectedRomFile.name.replace(/\.[^.]+$/, "");
    }
    if (state.selectedLocalRomPath) {
        return state.selectedLocalRomPath.split("/").pop().replace(/\.[^.]+$/, "");
    }
    return "";
}

function handleRomSelection(file, localPath = "") {
    state.selectedRomFile = file;
    state.selectedLocalRomPath = localPath;
    const filename = file ? file.name : localPath.split("/").pop();
    if (!filename) {
        els.romInfo.textContent = "";
        return;
    }

    const detected = detectSystemFromFilename(filename);
    if (detected) {
        selectSystem(detected);
    } else {
        bridge.setSystem(state.selectedSystem, getSelectedGameName());
    }
    els.romInfo.textContent = `ROM lista: ${filename} (${getSystemMeta(state.selectedSystem).name})`;
}

function renderLocalRoms() {
    const query = els.romSearch.value.trim().toLowerCase();
    els.localRomsList.innerHTML = "";

    const list = state.localRoms.filter((r) => {
        if (state.filterByConsole) {
            const det = detectSystemFromFilename(r.name);
            if (det && det !== state.selectedSystem) return false;
        }
        if (query && !r.name.toLowerCase().includes(query)) return false;
        return true;
    });

    if (!list.length) {
        const empty = document.createElement("div");
        empty.style.cssText = "font-size:12.5px; color:var(--ns-muted); padding:14px 4px;";
        empty.textContent = state.localRoms.length
            ? "No hay ROMs que coincidan con este filtro."
            : "Coloca tus archivos ROM en la carpeta ./roms/ o arrástralos a la izquierda.";
        els.localRomsList.appendChild(empty);
        return;
    }

    for (const rom of list) {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "ns-icon-btn";
        btn.dataset.navItem = "true";
        btn.style.cssText = "display:flex; justify-content:space-between; align-items:center; padding:10px 12px; text-align:left;";
        btn.innerHTML = `<span>${rom.name}</span><span style="font-size:11px; color:var(--ns-muted);">${(rom.size / 1024).toFixed(0)} KB</span>`;
        btn.addEventListener("click", () => {
            els.romInput.value = "";
            handleRomSelection(null, rom.path);
        });
        els.localRomsList.appendChild(btn);
    }
}

async function waitHealthAndLoadInfo() {
    let healthy = false;
    for (let attempt = 0; attempt < 15; attempt++) {
        try {
            const hRes = await fetch("/api/health");
            if (hRes.ok) {
                healthy = true;
                break;
            }
        } catch {
            // Server still waking up on cold start
        }
        await new Promise((r) => setTimeout(r, 2000));
    }

    state.serverHealthy = healthy;
    if (!healthy) return;

    try {
        const res = await fetch("/api/server-info");
        if (!res.ok) return;
        const info = await res.json();
        state.publicUrl = info.publicUrl || null;
        state.port = String(info.port || location.port || "8000");
        state.selectedLanIp = info.lanIp || location.hostname || "127.0.0.1";

        els.lanSelect.innerHTML = "";
        if (state.publicUrl) {
            const pubOpt = document.createElement("option");
            pubOpt.value = "__PUBLIC__";
            pubOpt.textContent = `Cloud HTTPS (${state.publicUrl})`;
            els.lanSelect.appendChild(pubOpt);
        }
        const candidates = info.interfaces?.length
            ? info.interfaces
            : [{ name: "host", address: state.selectedLanIp }];
        for (const iface of candidates) {
            const opt = document.createElement("option");
            opt.value = iface.address;
            opt.textContent = `${iface.address} (${iface.name})`;
            els.lanSelect.appendChild(opt);
        }
        renderConnectionState();
        refreshQr();
    } catch {
        // Fallback ignored
    }
}

async function loadLocalRoms() {
    try {
        const res = await fetch("/api/roms");
        if (!res.ok) return;
        const data = await res.json();
        state.localRoms = data.roms || [];
        renderConsoleGrid();
        renderLocalRoms();
    } catch {
        state.localRoms = [];
    }
}

function applyStageAspect(systemId) {
    const meta = getSystemMeta(systemId);
    const sysAspect = getSystemAspect(systemId);
    const cached = state.ambientCache.get(systemId);
    els.emulatorStage.style.setProperty("--stage-tint", cached ? cached.glow : `${meta.accent}28`);

    els.viewportBezel.classList.remove("stretch");
    if (state.settings.aspect === "stretch") {
        els.viewportBezel.classList.add("stretch");
    } else if (state.settings.aspect === "4:3") {
        els.viewportBezel.style.setProperty("--game-aspect", "4 / 3");
    } else if (state.settings.aspect === "16:9") {
        els.viewportBezel.style.setProperty("--game-aspect", "16 / 9");
    } else {
        els.viewportBezel.style.setProperty("--game-aspect", sysAspect.css);
    }
}

function startAmbilightLoop() {
    clearInterval(state.ambilightTimer);
    if (state.settings.ambilight !== "ambilight") {
        els.ambilightCanvas.classList.remove("enabled");
        return;
    }
    const ctx = els.ambilightCanvas.getContext("2d");
    els.ambilightCanvas.classList.add("enabled");
    state.ambilightTimer = setInterval(() => {
        const emuCanvas = document.querySelector("#game canvas");
        if (!emuCanvas) return;
        try {
            ctx.drawImage(emuCanvas, 0, 0, 32, 18);
        } catch {
            // WebGL buffer draw skipped if unavailable
        }
    }, 250);
}

function launchEmulator() {
    const romUrl = state.selectedRomFile || state.selectedLocalRomPath;
    if (!romUrl) {
        els.romInfo.textContent = "Selecciona primero un archivo ROM para iniciar.";
        return;
    }

    const meta = getSystemMeta(state.selectedSystem);
    nav.enabled = false;

    const gameName = getSelectedGameName();
    bridge.setSystem(state.selectedSystem, gameName);
    applyStageAspect(state.selectedSystem);

    const display = document.getElementById("display");
    display.innerHTML = `<div id="game"></div>`;
    els.watchdogBanner.classList.remove("visible");
    els.emulatorStage.classList.add("active");

    const useThreads = state.settings.threads === "auto"
        ? Boolean(window.crossOriginIsolated && meta.requiresThreads)
        : false;

    window.EJS_player = "#game";
    window.EJS_gameName = gameName;
    window.EJS_biosUrl = els.biosInput.files[0] || "";
    window.EJS_gameUrl = romUrl;
    window.EJS_core = state.selectedSystem;
    window.EJS_pathtodata = "data/";
    window.EJS_paths = {
        "emulator.min.js": "data/src/emulator.js",
        "emulator.min.css": "data/emulator.css"
    };
    window.EJS_backgroundColor = "transparent";
    window.EJS_startOnLoaded = true;
    window.EJS_DEBUG_XX = state.settings.debug === "on";
    window.EJS_threads = useThreads;
    window.EJS_askBeforeExit = false;
    window.EJS_defaultOptions = {
        shader: state.settings.shader,
        vsync: state.settings.vsync,
        fps: state.settings.fps
    };

    clearTimeout(state.bootWatchdog);
    state.bootWatchdog = setTimeout(() => {
        if (!window.EJS_emulator?.started) {
            els.watchdogBanner.classList.add("visible");
        }
    }, 45000);

    window.EJS_onGameStart = () => {
        clearTimeout(state.bootWatchdog);
        els.watchdogBanner.classList.remove("visible");
        startAmbilightLoop();
        bridge.broadcastHaptic(200, 28);
    };

    window.EJS_onExit = () => {
        exitToMenu();
    };

    const existing = document.getElementById("ejs-loader-script");
    if (existing) existing.remove();
    const script = document.createElement("script");
    script.id = "ejs-loader-script";
    script.src = "data/loader.js";
    script.onerror = () => {
        els.watchdogMsg.textContent = "No se pudo cargar data/loader.js.";
        els.watchdogBanner.classList.add("visible");
    };
    document.body.appendChild(script);
}

function exitToMenu() {
    clearTimeout(state.bootWatchdog);
    clearInterval(state.ambilightTimer);
    location.reload();
}

function updateClock() {
    const now = new Date();
    const hh = String(now.getHours()).padStart(2, "0");
    const mm = String(now.getMinutes()).padStart(2, "0");
    els.clockReadout.textContent = `${hh}:${mm}`;
}

function bindSettingsControls() {
    els.setTheme.value = state.settings.theme;
    els.setShader.value = state.settings.shader;
    els.setAspect.value = state.settings.aspect;
    els.setAmbilight.value = state.settings.ambilight;
    els.setVsync.value = state.settings.vsync;
    els.setFps.value = state.settings.fps;
    els.setThreads.value = state.settings.threads;
    els.setDebug.value = state.settings.debug;

    const map = [
        [els.setTheme, "theme", applyTheme],
        [els.setShader, "shader"],
        [els.setAspect, "aspect"],
        [els.setAmbilight, "ambilight"],
        [els.setVsync, "vsync"],
        [els.setFps, "fps"],
        [els.setThreads, "threads"],
        [els.setDebug, "debug"]
    ];

    for (const [el, key, cb] of map) {
        el.addEventListener("change", () => {
            state.settings[key] = el.value;
            saveSettings();
            if (cb) cb();
        });
    }
}

function init() {
    applyTheme();
    bindSettingsControls();
    updateClock();
    setInterval(updateClock, 15000);

    els.tabs.forEach((btn) => {
        btn.addEventListener("click", () => switchTab(btn.dataset.tab));
    });
    els.btnLb.addEventListener("click", () => nav.onTabStep(-1));
    els.btnRb.addEventListener("click", () => nav.onTabStep(1));

    const logoHome = document.getElementById("logo-home");
    const goToConsoles = () => {
        state.filterByConsole = false;
        renderLocalRoms();
        if (state.activeTab !== "consoles") switchTab("consoles", -1);
    };
    logoHome.addEventListener("click", goToConsoles);
    logoHome.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            goToConsoles();
        }
    });

    els.lanSelect.addEventListener("change", () => {
        if (els.lanSelect.value === "__PUBLIC__") {
            state.publicUrl = location.origin;
        } else {
            state.publicUrl = null;
            state.selectedLanIp = els.lanSelect.value;
        }
        refreshQr();
    });

    els.copyUrlBtn.addEventListener("click", async () => {
        try {
            await navigator.clipboard.writeText(getControllerUrl());
            els.copyUrlBtn.textContent = "¡Copiado!";
            setTimeout(() => (els.copyUrlBtn.textContent = "Copiar enlace del mando"), 1400);
        } catch {
            // Clipboard unavailable
        }
    });

    els.romInput.addEventListener("change", () => {
        if (els.romInput.files[0]) handleRomSelection(els.romInput.files[0], "");
    });
    els.romSearch.addEventListener("input", renderLocalRoms);

    els.dropzone.addEventListener("dragover", (e) => {
        e.preventDefault();
        els.dropzone.classList.add("dragover");
    });
    els.dropzone.addEventListener("dragleave", () => els.dropzone.classList.remove("dragover"));
    els.dropzone.addEventListener("drop", (e) => {
        e.preventDefault();
        els.dropzone.classList.remove("dragover");
        const file = e.dataTransfer?.files?.[0];
        if (file) handleRomSelection(file, "");
    });

    els.launchBtn.addEventListener("click", launchEmulator);

    els.hudRestartBtn.addEventListener("click", () => {
        if (window.EJS_emulator?.gameManager?.restart) {
            window.EJS_emulator.gameManager.restart();
            bridge.broadcastHaptic(180, 20);
        }
    });
    els.hudQrBtn.addEventListener("click", () => els.qrModal.classList.add("open"));
    els.qrModalClose.addEventListener("click", () => els.qrModal.classList.remove("open"));
    els.qrModal.addEventListener("click", (e) => {
        if (e.target === els.qrModal) els.qrModal.classList.remove("open");
    });
    els.hudExitBtn.addEventListener("click", exitToMenu);
    els.watchdogRetryBtn.addEventListener("click", launchEmulator);
    els.watchdogExitBtn.addEventListener("click", exitToMenu);

    selectSystem("nes");
    renderConnectionState();
    renderLocalRoms();
    bridge.connect("nes");
    waitHealthAndLoadInfo();
    loadLocalRoms();
    requestAnimationFrame(() => nav.focusItem(1, false));
}

init();
