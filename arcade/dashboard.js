import {
    FEATURED_SYSTEMS,
    ALL_SYSTEMS,
    detectSystemFromFilename,
    getSystemMeta,
    getControlLayout
} from "./systems.js";
import { soundEngine } from "./sound.js";
import { HostJoystickBridge } from "./host-bridge.js";

const state = {
    selectedSystem: "nes",
    selectedRomFile: null,
    selectedLocalRomPath: "",
    publicUrl: null,
    selectedLanIp: location.hostname || "127.0.0.1",
    port: location.port || "8000",
    roomId: "----",
    players: []
};

const els = {
    headline: document.getElementById("hero-headline"),
    roomPill: document.getElementById("nav-room-pill"),
    playersPill: document.getElementById("nav-players-pill"),
    muteBtn: document.getElementById("mute-btn"),
    qrImg: document.getElementById("qr-frame"),
    qrUrlBox: document.getElementById("qr-url-box"),
    copyUrlBtn: document.getElementById("copy-url-btn"),
    lanSelect: document.getElementById("lan-select"),
    playersGrid: document.getElementById("players-grid"),
    featuredGrid: document.getElementById("featured-grid"),
    systemSearch: document.getElementById("system-search"),
    systemsList: document.getElementById("systems-list"),
    activeSystemPill: document.getElementById("active-system-pill"),
    dropzone: document.getElementById("rom-dropzone"),
    romInput: document.getElementById("rom-input"),
    biosInput: document.getElementById("bios-input"),
    romInfo: document.getElementById("rom-selected-info"),
    localRomsSelect: document.getElementById("local-roms-select"),
    localRomsBox: document.getElementById("local-roms-box"),
    threadsToggle: document.getElementById("threads-toggle"),
    threadsLabel: document.getElementById("threads-label"),
    debugToggle: document.getElementById("debug-toggle"),
    launchBtn: document.getElementById("launch-btn"),
    emulatorStage: document.getElementById("emulator-stage"),
    hudPlayers: document.getElementById("hud-players"),
    hudSystem: document.getElementById("hud-system"),
    hudQrBtn: document.getElementById("hud-qr-btn"),
    hudExitBtn: document.getElementById("hud-exit-btn"),
    qrModal: document.getElementById("qr-modal"),
    qrModalFrame: document.getElementById("qr-modal-frame"),
    qrModalUrl: document.getElementById("qr-modal-url"),
    qrModalClose: document.getElementById("qr-modal-close")
};

let prevPlayerCount = 0;

const bridge = new HostJoystickBridge({
    onStateChange: (snapshot) => {
        state.roomId = snapshot.roomId || "----";
        state.players = snapshot.players || [];
        if (state.players.length > prevPlayerCount) {
            soundEngine.playConnect();
        }
        prevPlayerCount = state.players.length;
        renderConnectionState();
        refreshQr();
    },
    onActivity: ({ slot }) => {
        pulseSlot(slot);
    }
});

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
    if (!state.roomId || state.roomId === "----") return;
    const url = getControllerUrl();
    els.qrUrlBox.textContent = url;
    els.qrModalUrl.textContent = url;

    try {
        const res = await fetch(`/api/qr?text=${encodeURIComponent(url)}`);
        if (!res.ok) return;
        const svg = await res.text();
        els.qrImg.innerHTML = svg;
        els.qrModalFrame.innerHTML = svg;
    } catch {
        // Ignore transient fetch errors while switching IP
    }
}

function pulseSlot(slot) {
    const card = els.playersGrid.querySelector(`[data-slot="${slot}"]`);
    const chip = els.hudPlayers.querySelector(`[data-slot="${slot}"]`);
    for (const el of [card, chip]) {
        if (!el) continue;
        el.classList.add("pulse", "flash");
        clearTimeout(el._pulseTimer);
        el._pulseTimer = setTimeout(() => el.classList.remove("pulse", "flash"), 120);
    }
}

function renderConnectionState() {
    els.roomPill.textContent = `SALA: ${state.roomId}`;
    els.playersPill.textContent = `JUGADORES: ${state.players.length}/4`;

    const slotByIdx = new Map(state.players.map((p) => [p.slot, p]));
    els.playersGrid.innerHTML = "";
    els.hudPlayers.innerHTML = "";

    for (let i = 0; i < 4; i++) {
        const p = slotByIdx.get(i);
        const div = document.createElement("div");
        div.className = `player-slot ${p ? "connected" : ""}`;
        div.dataset.slot = String(i);
        div.innerHTML = p
            ? `<div><span class="slot-badge">P${i + 1}</span> <span class="slot-nick"></span></div><span class="slot-transport">${p.transport}</span>`
            : `<div><span class="slot-badge">P${i + 1}</span> <span class="slot-transport">ESPERANDO QR...</span></div>`;
        if (p) {
            div.querySelector(".slot-nick").textContent = p.nickname;
        }
        els.playersGrid.appendChild(div);

        const chip = document.createElement("div");
        chip.className = `hud-chip ${p ? "on" : ""}`;
        chip.dataset.slot = String(i);
        chip.textContent = p ? `P${i + 1}: ${p.nickname} (${p.transport})` : `P${i + 1}: --`;
        els.hudPlayers.appendChild(chip);
    }
}

function getPreviewLabels(systemId) {
    const layout = getControlLayout(systemId);
    const items = [];
    if (layout.leftStick) items.push("L-STICK");
    items.push("D-PAD");
    layout.shoulders.forEach((s) => items.push(s.label));
    layout.face.slice(0, 6).forEach((b) => items.push(b.label));
    if (layout.rightStick) items.push("R-STICK");
    return items;
}

function renderFeaturedConsoles() {
    els.featuredGrid.innerHTML = "";
    for (const sys of FEATURED_SYSTEMS) {
        const card = document.createElement("button");
        card.type = "button";
        card.className = `cartridge-cover-card ${state.selectedSystem === sys.id ? "active" : ""}`;

        const chipsHtml = getPreviewLabels(sys.id)
            .map((lbl) => `<span class="map-chip">${lbl}</span>`)
            .join("");

        card.innerHTML = `
            <div class="console-card-pad">
                <div>
                    <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; margin-bottom:8px;">
                        <span class="font-pixel text-lg font-bold text-white">${sys.name}</span>
                        <span class="console-era-pill">${sys.era} · ${sys.year}</span>
                    </div>
                    <p class="hint" style="margin-bottom:10px;">${sys.tagline}</p>
                </div>
                <div class="map-chips">${chipsHtml}</div>
            </div>
        `;

        card.addEventListener("click", () => selectSystem(sys.id));
        els.featuredGrid.appendChild(card);
    }
}

function renderAllSystems(filter = "") {
    const query = filter.trim().toLowerCase();
    els.systemsList.innerHTML = "";
    const filtered = ALL_SYSTEMS.filter((s) => {
        if (!query) return true;
        return (
            s.name.toLowerCase().includes(query) ||
            s.fullName.toLowerCase().includes(query) ||
            s.id.toLowerCase().includes(query)
        );
    });

    for (const sys of filtered) {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = `sys-btn ${state.selectedSystem === sys.id ? "active" : ""}`;
        btn.innerHTML = `
            <strong>${sys.name}</strong>
            <small>${sys.era}${sys.requiresThreads ? " · THREADS" : ""}</small>
        `;
        btn.addEventListener("click", () => selectSystem(sys.id));
        els.systemsList.appendChild(btn);
    }
}

function selectSystem(systemId) {
    state.selectedSystem = systemId;
    const meta = getSystemMeta(systemId);
    const layout = getControlLayout(systemId);
    els.activeSystemPill.textContent = `${meta.name} (${layout.label})`;
    els.hudSystem.textContent = `CORE: ${meta.name}`;
    soundEngine.playSelect();
    bridge.setSystem(systemId, getSelectedGameName());
    renderFeaturedConsoles();
    renderAllSystems(els.systemSearch.value);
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
    els.romInfo.textContent = `ROM LISTA: ${filename} -> ${getSystemMeta(state.selectedSystem).name}`;
    soundEngine.playCoin();
}

async function loadServerInfo() {
    try {
        const res = await fetch("/api/server-info");
        if (!res.ok) return;
        const info = await res.json();
        state.publicUrl = info.publicUrl || null;
        state.port = String(info.port || location.port || "8000");
        state.selectedLanIp = info.lanIp || location.hostname || "127.0.0.1";

        els.lanSelect.innerHTML = "";
        const candidates = info.interfaces?.length
            ? info.interfaces
            : [{ name: "host", address: state.selectedLanIp }];

        for (const iface of candidates) {
            const opt = document.createElement("option");
            opt.value = iface.address;
            opt.textContent = `${iface.address} (${iface.name})`;
            els.lanSelect.appendChild(opt);
        }
        els.lanSelect.value = state.selectedLanIp;
        refreshQr();
    } catch {
        // Fallback when opened without API server
    }
}

async function loadLocalRoms() {
    try {
        const res = await fetch("/api/roms");
        if (!res.ok) return;
        const data = await res.json();
        const roms = data.roms || [];
        if (!roms.length) {
            els.localRomsBox.style.display = "none";
            return;
        }
        els.localRomsBox.style.display = "block";
        els.localRomsSelect.innerHTML = `<option value="">-- Elegir ROM de ./roms/ (${roms.length}) --</option>`;
        for (const r of roms) {
            const opt = document.createElement("option");
            opt.value = r.path;
            opt.textContent = r.name;
            els.localRomsSelect.appendChild(opt);
        }
    } catch {
        els.localRomsBox.style.display = "none";
    }
}

function launchEmulator() {
    const romUrl = state.selectedRomFile || state.selectedLocalRomPath;
    if (!romUrl) {
        soundEngine.playError();
        els.romInfo.textContent = "Primero selecciona o arrastra un archivo ROM (.nes, .sfc, .gba, .z64, .zip...)";
        return;
    }

    soundEngine.playStart();
    const gameName = getSelectedGameName();
    bridge.setSystem(state.selectedSystem, gameName);

    const display = document.getElementById("display");
    display.innerHTML = `<div id="game"></div>`;
    els.emulatorStage.classList.add("active");

    window.EJS_player = "#game";
    window.EJS_gameName = gameName;
    window.EJS_biosUrl = els.biosInput.files[0] || "";
    window.EJS_gameUrl = romUrl;
    window.EJS_core = state.selectedSystem;
    window.EJS_pathtodata = "data/";
    window.EJS_startOnLoaded = true;
    window.EJS_DEBUG_XX = els.debugToggle.checked;
    window.EJS_threads = Boolean(window.SharedArrayBuffer && els.threadsToggle.checked);
    window.EJS_askBeforeExit = false;
    window.EJS_onExit = () => {
        els.emulatorStage.classList.remove("active");
    };

    const existing = document.getElementById("ejs-loader-script");
    if (existing) existing.remove();
    const script = document.createElement("script");
    script.id = "ejs-loader-script";
    script.src = "data/loader.js";
    document.body.appendChild(script);
}

function init() {
    if (!window.SharedArrayBuffer) {
        els.threadsLabel.style.display = "none";
    }

    els.muteBtn.addEventListener("click", () => {
        const muted = soundEngine.toggleMute();
        els.muteBtn.textContent = muted ? "SFX: OFF" : "SFX: ON";
    });

    els.lanSelect.addEventListener("change", () => {
        state.selectedLanIp = els.lanSelect.value;
        refreshQr();
    });

    els.copyUrlBtn.addEventListener("click", async () => {
        const url = getControllerUrl();
        try {
            await navigator.clipboard.writeText(url);
            els.copyUrlBtn.textContent = "COPIADO!";
            setTimeout(() => (els.copyUrlBtn.textContent = "COPIAR LINK"), 1400);
        } catch {
            // Clipboard fallback ignored
        }
    });

    els.systemSearch.addEventListener("input", (e) => {
        renderAllSystems(e.target.value);
    });

    els.romInput.addEventListener("change", () => {
        if (els.romInput.files[0]) {
            els.localRomsSelect.value = "";
            handleRomSelection(els.romInput.files[0], "");
        }
    });

    els.localRomsSelect.addEventListener("change", () => {
        if (els.localRomsSelect.value) {
            els.romInput.value = "";
            handleRomSelection(null, els.localRomsSelect.value);
        }
    });

    els.dropzone.addEventListener("dragover", (e) => {
        e.preventDefault();
        els.dropzone.classList.add("dragover");
    });
    els.dropzone.addEventListener("dragleave", () => {
        els.dropzone.classList.remove("dragover");
    });
    els.dropzone.addEventListener("drop", (e) => {
        e.preventDefault();
        els.dropzone.classList.remove("dragover");
        const file = e.dataTransfer?.files?.[0];
        if (file) {
            handleRomSelection(file, "");
        }
    });

    els.launchBtn.addEventListener("click", launchEmulator);

    els.hudQrBtn.addEventListener("click", () => els.qrModal.classList.add("open"));
    els.qrModalClose.addEventListener("click", () => els.qrModal.classList.remove("open"));
    els.qrModal.addEventListener("click", (e) => {
        if (e.target === els.qrModal) els.qrModal.classList.remove("open");
    });
    els.hudExitBtn.addEventListener("click", () => location.reload());

    selectSystem("nes");
    renderConnectionState();
    bridge.connect("nes");
    loadServerInfo();
    loadLocalRoms();
}

init();
