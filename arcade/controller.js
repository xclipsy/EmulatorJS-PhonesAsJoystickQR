import { getControlLayout, getSystemMeta } from "./systems.js";
import { soundEngine } from "./sound.js";
import {
    PACKET_PING,
    PACKET_PONG,
    PACKET_HAPTIC,
    encodeSnapshot,
    decodeHaptic
} from "./input-protocol.js";

const STUN_SERVERS = [
    { urls: "stun:stun.l.google.com:19302" },
    { urls: "stun:stun1.l.google.com:19302" },
    { urls: "stun:stun.cloudflare.com:3478" }
];

const els = {
    joinScreen: document.getElementById("join-screen"),
    padScreen: document.getElementById("pad-screen"),
    padMain: document.getElementById("pad-main"),
    roomInput: document.getElementById("room-input"),
    nickInput: document.getElementById("nickname-input"),
    slotPicker: document.getElementById("slot-picker"),
    playBtn: document.getElementById("play-btn"),
    joinError: document.getElementById("join-error"),
    badgeSlot: document.getElementById("badge-slot"),
    badgeNick: document.getElementById("badge-nick"),
    badgePing: document.getElementById("badge-ping"),
    systemPill: document.getElementById("system-pill"),
    shouldersRow: document.getElementById("shoulders-row"),
    leftZone: document.getElementById("left-zone"),
    centerZone: document.getElementById("center-zone"),
    centerButtons: document.getElementById("center-buttons"),
    rightZone: document.getElementById("right-zone"),
    editBtn: document.getElementById("edit-btn"),
    editToolbar: document.getElementById("edit-toolbar"),
    lefthandBtn: document.getElementById("lefthand-btn"),
    dpadModeBtn: document.getElementById("dpadmode-btn"),
    scaleRange: document.getElementById("scale-range"),
    opacityRange: document.getElementById("opacity-range"),
    deadzoneRange: document.getElementById("deadzone-range"),
    resetLayoutBtn: document.getElementById("reset-layout-btn"),
    doneEditBtn: document.getElementById("done-edit-btn"),
    turboBtn: document.getElementById("turbo-btn"),
    vibrateBtn: document.getElementById("vibrate-btn"),
    fullscreenBtn: document.getElementById("fullscreen-btn"),
    leaveBtn: document.getElementById("leave-btn")
};

const VIB_MODES = ["strong", "soft", "off"];
const VIB_LABELS = { strong: "VIB: FUERTE", soft: "VIB: SUAVE", off: "VIB: OFF" };

const state = {
    roomId: "",
    nickname: "",
    token: "",
    preferredSlot: null,
    slot: 0,
    peerId: null,
    system: "nes",
    vibMode: localStorage.getItem("phonestick_vib") || "strong",
    turboEnabled: false,
    editMode: false,
    swapSourceIndex: null,
    intentionalLeave: false,
    ws: null,
    pc: null,
    dc: null,
    transport: "WS-BIN",
    rttAvg: null,
    rttJitter: 0,
    seq: 0,
    buttonMask: 0,
    heldButtons: new Set(),
    turboFlip: false,
    axes: { lx: 0, ly: 0, rx: 0, ry: 0 },
    pingTimer: null,
    keepaliveTimer: null,
    turboTimer: null,
    reconnectTimer: null,
    wakeLock: null,
    custom: null
};

function defaultCustomLayout() {
    return {
        leftHanded: false,
        dpad4Way: false,
        scale: 100,
        opacity: 100,
        deadzone: 8,
        faceOrder: null,
        zoneOffsets: {}
    };
}

function loadCustomLayout(systemId) {
    try {
        const raw = localStorage.getItem(`phonestick_layout_${systemId}`);
        if (!raw) return defaultCustomLayout();
        return { ...defaultCustomLayout(), ...JSON.parse(raw) };
    } catch {
        return defaultCustomLayout();
    }
}

function saveCustomLayout() {
    if (!state.custom) return;
    localStorage.setItem(`phonestick_layout_${state.system}`, JSON.stringify(state.custom));
}

function applyCustomVars() {
    const c = state.custom || defaultCustomLayout();
    document.documentElement.style.setProperty("--btn-scale", String(c.scale / 100));
    document.documentElement.style.setProperty("--pad-opacity", String(c.opacity / 100));
    els.padMain.classList.toggle("lefthanded", Boolean(c.leftHanded));
    els.lefthandBtn.textContent = c.leftHanded ? "Zurdo: ON" : "Zurdo: OFF";
    els.dpadModeBtn.textContent = c.dpad4Way ? "D-Pad: 4-Dir" : "D-Pad: 8-Dir";
    els.scaleRange.value = String(c.scale);
    els.opacityRange.value = String(c.opacity);
    els.deadzoneRange.value = String(c.deadzone);

    for (const zoneEl of document.querySelectorAll("[data-zone]")) {
        const key = zoneEl.dataset.zone;
        const off = c.zoneOffsets?.[key] || { x: 0, y: 0 };
        zoneEl.style.transform = `translate(${off.x}px, ${off.y}px)`;
    }
}

function haptic(baseMs = 12) {
    if (state.vibMode === "off" || !navigator.vibrate) return;
    const mult = state.vibMode === "soft" ? 0.6 : 1.3;
    navigator.vibrate(Math.max(4, Math.round(baseMs * mult)));
}

function sendRaw(buf) {
    if (state.dc && state.dc.readyState === "open") {
        state.dc.send(buf);
        state.transport = "WebRTC";
        return;
    }
    if (state.ws && state.ws.readyState === WebSocket.OPEN) {
        state.ws.send(buf);
        state.transport = "WS-BIN";
    }
}

function transmitSnapshot(duplicateOnce = true) {
    state.seq = (state.seq + 1) & 0xffff;
    const buf = encodeSnapshot({
        slot: state.slot,
        seq: state.seq,
        buttonMask: state.buttonMask,
        lx: state.axes.lx,
        ly: state.axes.ly,
        rx: state.axes.rx,
        ry: state.axes.ry
    });
    sendRaw(buf);

    if (duplicateOnce) {
        setTimeout(() => {
            state.seq = (state.seq + 1) & 0xffff;
            sendRaw(encodeSnapshot({
                slot: state.slot,
                seq: state.seq,
                buttonMask: state.buttonMask,
                lx: state.axes.lx,
                ly: state.axes.ly,
                rx: state.axes.rx,
                ry: state.axes.ry
            }));
        }, 8);
    }
    syncKeepalive();
}

function syncKeepalive() {
    const anyActive = state.buttonMask !== 0
        || state.axes.lx !== 0
        || state.axes.ly !== 0
        || state.axes.rx !== 0
        || state.axes.ry !== 0;

    if (anyActive && !state.keepaliveTimer) {
        state.keepaliveTimer = setInterval(() => transmitSnapshot(false), 50);
    } else if (!anyActive && state.keepaliveTimer) {
        clearInterval(state.keepaliveTimer);
        state.keepaliveTimer = null;
    }
}

function setBit(buttonId, pressed) {
    const bit = (1 << buttonId) >>> 0;
    const nextMask = pressed
        ? ((state.buttonMask | bit) >>> 0)
        : ((state.buttonMask & ~bit) >>> 0);
    if (nextMask !== state.buttonMask) {
        state.buttonMask = nextMask;
        transmitSnapshot(true);
    }
}

function syncTurboTimer() {
    if (state.turboEnabled && state.heldButtons.size > 0 && !state.turboTimer) {
        state.turboTimer = setInterval(() => {
            state.turboFlip = !state.turboFlip;
            let mask = state.buttonMask;
            for (const btnId of state.heldButtons) {
                const bit = (1 << btnId) >>> 0;
                mask = state.turboFlip ? ((mask | bit) >>> 0) : ((mask & ~bit) >>> 0);
            }
            state.buttonMask = mask;
            transmitSnapshot(false);
        }, 55);
    } else if ((!state.turboEnabled || state.heldButtons.size === 0) && state.turboTimer) {
        clearInterval(state.turboTimer);
        state.turboTimer = null;
    }
}

function startPingLoop() {
    clearInterval(state.pingTimer);
    state.pingTimer = setInterval(() => {
        const buf = new ArrayBuffer(9);
        const view = new DataView(buf);
        view.setUint8(0, PACKET_PING);
        view.setFloat64(1, performance.now());
        sendRaw(buf);
    }, 1000);
}

function handleIncomingBinary(buf) {
    const u8 = new Uint8Array(buf);
    if (u8[0] === PACKET_HAPTIC) {
        const hap = decodeHaptic(u8);
        if (hap) haptic(hap.durationMs);
        return;
    }
    if (u8[0] !== PACKET_PONG || buf.byteLength < 9) return;
    const view = new DataView(buf);
    const rtt = Math.max(0.5, performance.now() - view.getFloat64(1));
    if (state.rttAvg === null) {
        state.rttAvg = rtt;
    } else {
        state.rttJitter = state.rttJitter * 0.7 + Math.abs(rtt - state.rttAvg) * 0.3;
        state.rttAvg = state.rttAvg * 0.75 + rtt * 0.25;
    }
    els.badgePing.textContent = `${state.transport} ${state.rttAvg.toFixed(0)}ms`;
}

// Vector SVG glyphs for PlayStation symbols and N64 C-buttons matching LethalTheme-ES
const FACE_GLYPH_SVGS = {
    "△": `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linejoin="round"><polygon points="12,4.5 20,18.5 4,18.5"/></svg>`,
    "○": `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6"><circle cx="12" cy="12" r="7.2"/></svg>`,
    "×": `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round"><path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/></svg>`,
    "□": `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linejoin="round"><rect x="5.5" y="5.5" width="13" height="13" rx="1.8"/></svg>`,
    "C▲": `<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 6l7 11H5z"/></svg>`,
    "C▼": `<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 18L5 7h14z"/></svg>`,
    "C◄": `<svg viewBox="0 0 24 24" fill="currentColor"><path d="M6 12l11-7v14z"/></svg>`,
    "C►": `<svg viewBox="0 0 24 24" fill="currentColor"><path d="M18 12L7 19V5z"/></svg>`
};

function renderFaceGlyph(label) {
    if (FACE_GLYPH_SVGS[label]) return FACE_GLYPH_SVGS[label];
    return `<span>${label}</span>`;
}

// Capture pointer on down and never release on pointerleave so slight thumb drift never drops input
function bindButtonEl(el, buttonId, hapticMs = 12, allowTurbo = false, faceIndex = null) {
    const activePointers = new Set();

    el.addEventListener("pointerdown", (e) => {
        e.preventDefault();
        if (state.editMode) {
            if (faceIndex !== null) handleFaceSwapTap(faceIndex, el);
            return;
        }
        try { el.setPointerCapture(e.pointerId); } catch {}
        activePointers.add(e.pointerId);
        if (activePointers.size === 1) {
            el.classList.add("pressed");
            haptic(hapticMs);
            if (allowTurbo && state.turboEnabled) {
                state.heldButtons.add(buttonId);
                syncTurboTimer();
            }
            setBit(buttonId, true);
        }
    });

    const release = (e) => {
        if (!activePointers.has(e.pointerId)) return;
        activePointers.delete(e.pointerId);
        if (activePointers.size === 0) {
            el.classList.remove("pressed");
            state.heldButtons.delete(buttonId);
            syncTurboTimer();
            setBit(buttonId, false);
        }
    };

    el.addEventListener("pointerup", release);
    el.addEventListener("pointercancel", release);
    el.addEventListener("lostpointercapture", release);
}

function handleFaceSwapTap(faceIndex, el) {
    if (state.swapSourceIndex === null) {
        state.swapSourceIndex = faceIndex;
        el.classList.add("swap-selected");
        haptic(8);
        return;
    }
    const prevIdx = state.swapSourceIndex;
    state.swapSourceIndex = null;
    if (prevIdx === faceIndex) {
        el.classList.remove("swap-selected");
        return;
    }
    const layout = getControlLayout(state.system);
    const order = state.custom.faceOrder
        ? [...state.custom.faceOrder]
        : layout.face.map((_, idx) => idx);
    const tmp = order[prevIdx];
    order[prevIdx] = order[faceIndex];
    order[faceIndex] = tmp;
    state.custom.faceOrder = order;
    saveCustomLayout();
    haptic(18);
    renderControllerLayout(state.system);
}

function bindZoneDrag(zoneEl) {
    let dragPtr = null;
    let startX = 0;
    let startY = 0;
    let origX = 0;
    let origY = 0;

    zoneEl.addEventListener("pointerdown", (e) => {
        if (!state.editMode) return;
        if (e.target.closest(".face-btn")) return;
        e.preventDefault();
        dragPtr = e.pointerId;
        zoneEl.setPointerCapture(dragPtr);
        startX = e.clientX;
        startY = e.clientY;
        const key = zoneEl.dataset.zone;
        const cur = state.custom.zoneOffsets?.[key] || { x: 0, y: 0 };
        origX = cur.x;
        origY = cur.y;
    });

    zoneEl.addEventListener("pointermove", (e) => {
        if (!state.editMode || e.pointerId !== dragPtr) return;
        const snap = (v) => Math.round(v / 8) * 8;
        const nx = Math.max(-120, Math.min(120, snap(origX + (e.clientX - startX))));
        const ny = Math.max(-90, Math.min(90, snap(origY + (e.clientY - startY))));
        const key = zoneEl.dataset.zone;
        state.custom.zoneOffsets[key] = { x: nx, y: ny };
        zoneEl.style.transform = `translate(${nx}px, ${ny}px)`;
    });

    const endDrag = (e) => {
        if (e.pointerId !== dragPtr) return;
        dragPtr = null;
        saveCustomLayout();
    };
    zoneEl.addEventListener("pointerup", endDrag);
    zoneEl.addEventListener("pointercancel", endDrag);
}

function createDpad() {
    const pad = document.createElement("div");
    pad.className = "dpad-pad";
    pad.innerHTML = `
        <div class="dpad-arm dpad-up">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 15l6-6 6 6"/></svg>
        </div>
        <div class="dpad-arm dpad-down">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6 6-6"/></svg>
        </div>
        <div class="dpad-arm dpad-left">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 6l-6 6 6 6"/></svg>
        </div>
        <div class="dpad-arm dpad-right">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 6l6 6-6 6"/></svg>
        </div>
        <div class="dpad-center"></div>
    `;

    const arms = {
        up: pad.querySelector(".dpad-up"),
        down: pad.querySelector(".dpad-down"),
        left: pad.querySelector(".dpad-left"),
        right: pad.querySelector(".dpad-right")
    };

    const active = { up: false, down: false, left: false, right: false };
    const idMap = { up: 4, down: 5, left: 6, right: 7 };
    let pointerId = null;

    const applyDirs = (next) => {
        let changed = false;
        let mask = state.buttonMask;
        for (const dir of ["up", "down", "left", "right"]) {
            if (active[dir] !== next[dir]) {
                active[dir] = next[dir];
                arms[dir].classList.toggle("active", next[dir]);
                const bit = (1 << idMap[dir]) >>> 0;
                mask = next[dir] ? ((mask | bit) >>> 0) : ((mask & ~bit) >>> 0);
                if (next[dir]) haptic(6);
                changed = true;
            }
        }
        if (changed) {
            state.buttonMask = mask;
            transmitSnapshot(true);
        }
    };

    const updateFromPoint = (clientX, clientY) => {
        const rect = pad.getBoundingClientRect();
        const dx = clientX - (rect.left + rect.width / 2);
        const dy = clientY - (rect.top + rect.height / 2);
        const dist = Math.hypot(dx, dy);
        if (dist < rect.width * 0.1) {
            applyDirs({ up: false, down: false, left: false, right: false });
            return;
        }

        const angle = Math.atan2(dy, dx) * (180 / Math.PI);
        if (state.custom?.dpad4Way) {
            applyDirs({
                right: angle >= -45 && angle < 45,
                down: angle >= 45 && angle < 135,
                left: angle >= 135 || angle < -135,
                up: angle >= -135 && angle < -45
            });
        } else {
            applyDirs({
                right: angle > -67.5 && angle < 67.5,
                down: angle > 22.5 && angle < 157.5,
                left: angle > 112.5 || angle < -112.5,
                up: angle < -22.5 && angle > -157.5
            });
        }
    };

    pad.addEventListener("pointerdown", (e) => {
        if (state.editMode) return;
        e.preventDefault();
        pointerId = e.pointerId;
        try { pad.setPointerCapture(pointerId); } catch {}
        updateFromPoint(e.clientX, e.clientY);
    });

    pad.addEventListener("pointermove", (e) => {
        if (state.editMode || e.pointerId !== pointerId) return;
        updateFromPoint(e.clientX, e.clientY);
    });

    const reset = (e) => {
        if (e.pointerId !== pointerId) return;
        pointerId = null;
        applyDirs({ up: false, down: false, left: false, right: false });
    };

    pad.addEventListener("pointerup", reset);
    pad.addEventListener("pointercancel", reset);
    pad.addEventListener("lostpointercapture", reset);

    return pad;
}

function createAnalogStick(which = "left") {
    const base = document.createElement("div");
    base.className = "stick-base";
    const knob = document.createElement("div");
    knob.className = "stick-knob";
    base.appendChild(knob);

    let pointerId = null;
    let rafPending = false;

    const scheduleSend = () => {
        if (rafPending) return;
        rafPending = true;
        requestAnimationFrame(() => {
            rafPending = false;
            transmitSnapshot(false);
        });
    };

    const updateStick = (clientX, clientY) => {
        const rect = base.getBoundingClientRect();
        const maxR = rect.width * 0.36;
        let dx = clientX - (rect.left + rect.width / 2);
        let dy = clientY - (rect.top + rect.height / 2);
        const dist = Math.hypot(dx, dy);

        if (dist > maxR) {
            dx = (dx / dist) * maxR;
            dy = (dy / dist) * maxR;
        }
        knob.style.transform = `translate(${dx}px, ${dy}px)`;

        let nx = dx / maxR;
        let ny = dy / maxR;
        const dz = (state.custom?.deadzone || 8) / 100;
        if (Math.hypot(nx, ny) < dz) {
            nx = 0;
            ny = 0;
        }

        if (which === "left") {
            state.axes.lx = nx;
            state.axes.ly = ny;
        } else {
            state.axes.rx = nx;
            state.axes.ry = ny;
        }
        scheduleSend();
    };

    base.addEventListener("pointerdown", (e) => {
        if (state.editMode) return;
        e.preventDefault();
        pointerId = e.pointerId;
        try { base.setPointerCapture(pointerId); } catch {}
        haptic(8);
        updateStick(e.clientX, e.clientY);
    });

    base.addEventListener("pointermove", (e) => {
        if (state.editMode || e.pointerId !== pointerId) return;
        updateStick(e.clientX, e.clientY);
    });

    const reset = (e) => {
        if (e.pointerId !== pointerId) return;
        pointerId = null;
        knob.style.transform = "translate(0px, 0px)";
        if (which === "left") {
            state.axes.lx = 0;
            state.axes.ly = 0;
        } else {
            state.axes.rx = 0;
            state.axes.ry = 0;
        }
        transmitSnapshot(true);
    };

    base.addEventListener("pointerup", reset);
    base.addEventListener("pointercancel", reset);
    base.addEventListener("lostpointercapture", reset);

    return base;
}

function renderControllerLayout(systemId) {
    state.system = systemId;
    state.swapSourceIndex = null;
    state.custom = loadCustomLayout(systemId);
    const meta = getSystemMeta(systemId);
    const layout = getControlLayout(systemId);

    document.documentElement.style.setProperty("--pad-accent", layout.theme || "#8762b8");
    els.systemPill.textContent = `${meta.name} · ${layout.label}`;
    applyCustomVars();

    // Shoulders (18ms trigger haptics)
    els.shouldersRow.innerHTML = "";
    const leftGroup = document.createElement("div");
    leftGroup.className = "shoulder-group";
    const rightGroup = document.createElement("div");
    rightGroup.className = "shoulder-group";

    for (const s of layout.shoulders) {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "shoulder-btn";
        btn.textContent = s.label;
        bindButtonEl(btn, s.id, 18, false, null);
        (s.side === "left" ? leftGroup : rightGroup).appendChild(btn);
    }
    els.shouldersRow.append(leftGroup, rightGroup);

    // Left Zone
    els.leftZone.innerHTML = "";
    if (layout.leftStick) {
        els.leftZone.appendChild(createAnalogStick("left"));
    }
    if (!layout.leftStick || layout.dpad || systemId === "psx" || systemId === "psp") {
        els.leftZone.appendChild(createDpad());
    }

    // Center Meta Buttons
    els.centerButtons.innerHTML = "";
    for (const c of layout.center) {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "meta-btn";
        btn.textContent = c.label;
        bindButtonEl(btn, c.id, 12, false, null);
        els.centerButtons.appendChild(btn);
    }

    // Right Zone (with customizable button order)
    els.rightZone.innerHTML = "";
    if (layout.rightStick) {
        els.rightZone.appendChild(createAnalogStick("right"));
    }

    const orderedFace = layout.face.map((slotTemplate, slotIdx) => {
        const mappedIdx = state.custom.faceOrder?.[slotIdx] ?? slotIdx;
        const mappedBtn = layout.face[mappedIdx] || slotTemplate;
        return {
            ...mappedBtn,
            pos: slotTemplate.pos,
            row: slotTemplate.row
        };
    });

    if (layout.faceStyle === "n64") {
        const wrap = document.createElement("div");
        wrap.className = "face-n64";
        const ab = document.createElement("div");
        ab.className = "n64-ab";
        const cCluster = document.createElement("div");
        cCluster.className = "n64-c-cluster";

        orderedFace.forEach((f, idx) => {
            const btn = document.createElement("button");
            btn.type = "button";
            btn.className = `face-btn pos-${f.pos}`;
            btn.style.setProperty("--btn-color", f.color);
            btn.innerHTML = renderFaceGlyph(f.label);
            btn.setAttribute("aria-label", f.label);
            bindButtonEl(btn, f.id, 12, true, idx);
            if (f.pos.startsWith("c-")) cCluster.appendChild(btn);
            else ab.appendChild(btn);
        });
        wrap.append(ab, cCluster);
        els.rightZone.appendChild(wrap);
    } else {
        const cluster = document.createElement("div");
        cluster.className = `face-${layout.faceStyle}`;
        orderedFace.forEach((f, idx) => {
            const btn = document.createElement("button");
            btn.type = "button";
            btn.className = `face-btn ${f.pos ? `pos-${f.pos}` : ""}`;
            btn.style.setProperty("--btn-color", f.color || "#8762b8");
            btn.innerHTML = renderFaceGlyph(f.label);
            btn.setAttribute("aria-label", f.label);
            bindButtonEl(btn, f.id, 12, true, idx);
            cluster.appendChild(btn);
        });
        els.rightZone.appendChild(cluster);
    }
}

async function handleOffer(sdp) {
    if (typeof RTCPeerConnection === "undefined") return;
    if (state.pc) {
        try { state.pc.close(); } catch {}
    }

    const pc = new RTCPeerConnection({
        iceServers: STUN_SERVERS,
        iceCandidatePoolSize: 4
    });
    state.pc = pc;

    pc.ondatachannel = (event) => {
        const dc = event.channel;
        dc.binaryType = "arraybuffer";
        state.dc = dc;

        dc.onopen = () => {
            state.transport = "WebRTC";
            els.badgePing.textContent = "WebRTC P2P";
            transmitSnapshot(false);
        };
        dc.onclose = () => {
            state.transport = "WS-BIN";
            state.dc = null;
        };
        dc.onmessage = (msgEvt) => {
            if (msgEvt.data instanceof ArrayBuffer) {
                handleIncomingBinary(msgEvt.data);
            }
        };
    };

    pc.onicecandidate = (event) => {
        if (event.candidate && state.ws?.readyState === WebSocket.OPEN) {
            state.ws.send(JSON.stringify({
                type: "SIGNAL_ICE",
                candidate: event.candidate
            }));
        }
    };

    await pc.setRemoteDescription(new RTCSessionDescription(sdp));
    const answer = await pc.createAnswer();
    await pc.setLocalDescription(answer);
    state.ws.send(JSON.stringify({
        type: "SIGNAL_ANSWER",
        sdp: pc.localDescription
    }));
}

function openSocket() {
    clearTimeout(state.reconnectTimer);
    const proto = location.protocol === "https:" ? "wss:" : "ws:";
    const ws = new WebSocket(`${proto}//${location.host}`);
    ws.binaryType = "arraybuffer";
    state.ws = ws;

    ws.onopen = () => {
        const savedToken = localStorage.getItem(`phonestick_tok_${state.roomId}`) || "";
        ws.send(JSON.stringify({
            type: "JOIN",
            roomId: state.roomId,
            nickname: state.nickname,
            token: savedToken,
            preferredSlot: state.preferredSlot
        }));
    };

    ws.onmessage = async (event) => {
        if (event.data instanceof ArrayBuffer) {
            handleIncomingBinary(event.data);
            return;
        }
        let msg;
        try {
            msg = JSON.parse(event.data);
        } catch {
            return;
        }

        switch (msg.type) {
            case "JOINED":
                state.slot = msg.slot;
                state.peerId = msg.peerId;
                if (msg.token) {
                    state.token = msg.token;
                    localStorage.setItem(`phonestick_tok_${state.roomId}`, msg.token);
                }
                els.badgeSlot.textContent = `P${msg.slot + 1}`;
                els.badgeNick.textContent = msg.nickname;
                els.joinScreen.style.display = "none";
                els.padScreen.classList.add("active");
                renderControllerLayout(msg.system || state.system);
                startPingLoop();
                haptic(22);
                break;

            case "JOIN_ERROR":
                state.intentionalLeave = true;
                els.joinError.textContent = msg.error || "No se pudo unir a la sala.";
                soundEngine.playError();
                ws.close();
                break;

            case "SYSTEM_UPDATE":
                if (msg.system) {
                    renderControllerLayout(msg.system);
                    haptic(16);
                }
                break;

            case "SIGNAL_OFFER":
                if (msg.sdp) await handleOffer(msg.sdp);
                break;

            case "SIGNAL_ICE":
                if (state.pc && msg.candidate) {
                    state.pc.addIceCandidate(new RTCIceCandidate(msg.candidate)).catch(() => {});
                }
                break;

            case "HOST_OFFLINE":
            case "KICKED":
                state.intentionalLeave = true;
                disconnect();
                els.joinError.textContent = "La sesión finalizó en la consola.";
                break;
        }
    };

    ws.onclose = () => {
        if (!state.intentionalLeave && state.roomId) {
            els.badgePing.textContent = "Reconectando...";
            state.reconnectTimer = setTimeout(openSocket, 1200);
        }
    };

    ws.onerror = () => {
        els.joinError.textContent = "Conectando con el servidor...";
    };
}

function connectAndPlay() {
    const roomId = els.roomInput.value.trim().toUpperCase();
    const nickname = els.nickInput.value.trim() || "PLAYER";
    if (!roomId) {
        els.joinError.textContent = "Ingresa el código de sala.";
        soundEngine.playError();
        return;
    }

    localStorage.setItem("phonestick_nickname", nickname);
    state.roomId = roomId;
    state.nickname = nickname;
    state.intentionalLeave = false;
    els.joinError.textContent = "Conectando...";

    soundEngine.playStart();
    if (document.documentElement.requestFullscreen) {
        document.documentElement.requestFullscreen().catch(() => {});
    }
    if (screen.orientation?.lock) {
        screen.orientation.lock("landscape").catch(() => {});
    }
    if (navigator.wakeLock?.request) {
        navigator.wakeLock.request("screen").then((wl) => (state.wakeLock = wl)).catch(() => {});
    }

    openSocket();
}

function disconnect() {
    state.intentionalLeave = true;
    clearTimeout(state.reconnectTimer);
    clearInterval(state.pingTimer);
    clearInterval(state.keepaliveTimer);
    clearInterval(state.turboTimer);
    state.keepaliveTimer = null;
    state.turboTimer = null;
    if (state.ws?.readyState === WebSocket.OPEN) {
        state.ws.send(JSON.stringify({ type: "LEAVE" }));
    }
    try { state.dc?.close(); } catch {}
    try { state.pc?.close(); } catch {}
    try { state.ws?.close(); } catch {}
    if (state.wakeLock) {
        state.wakeLock.release().catch(() => {});
        state.wakeLock = null;
    }
    els.padScreen.classList.remove("active");
    els.joinScreen.style.display = "flex";
}

function toggleEditMode(force) {
    state.editMode = typeof force === "boolean" ? force : !state.editMode;
    state.swapSourceIndex = null;
    els.padScreen.classList.toggle("editing", state.editMode);
    els.editToolbar.classList.toggle("open", state.editMode);
    els.editBtn.classList.toggle("active", state.editMode);
    if (!state.editMode) {
        document.querySelectorAll(".swap-selected").forEach((b) => b.classList.remove("swap-selected"));
    }
}

function init() {
    const params = new URLSearchParams(location.search);
    if (params.get("room")) {
        els.roomInput.value = params.get("room").toUpperCase();
    }
    if (params.get("system")) {
        state.system = params.get("system");
    }

    const savedNick = localStorage.getItem("phonestick_nickname");
    if (savedNick) els.nickInput.value = savedNick;
    els.vibrateBtn.textContent = VIB_LABELS[state.vibMode] || VIB_LABELS.strong;

    els.slotPicker.addEventListener("click", (e) => {
        const btn = e.target.closest(".slot-opt");
        if (!btn) return;
        els.slotPicker.querySelectorAll(".slot-opt").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        const val = btn.dataset.slot;
        state.preferredSlot = val === "auto" ? null : Number(val);
    });

    els.playBtn.addEventListener("click", connectAndPlay);

    els.editBtn.addEventListener("click", () => toggleEditMode());
    els.doneEditBtn.addEventListener("click", () => toggleEditMode(false));

    els.lefthandBtn.addEventListener("click", () => {
        state.custom.leftHanded = !state.custom.leftHanded;
        saveCustomLayout();
        applyCustomVars();
    });

    els.dpadModeBtn.addEventListener("click", () => {
        state.custom.dpad4Way = !state.custom.dpad4Way;
        saveCustomLayout();
        applyCustomVars();
    });

    els.scaleRange.addEventListener("input", () => {
        state.custom.scale = Number(els.scaleRange.value);
        applyCustomVars();
        saveCustomLayout();
    });

    els.opacityRange.addEventListener("input", () => {
        state.custom.opacity = Number(els.opacityRange.value);
        applyCustomVars();
        saveCustomLayout();
    });

    els.deadzoneRange.addEventListener("input", () => {
        state.custom.deadzone = Number(els.deadzoneRange.value);
        saveCustomLayout();
    });

    els.resetLayoutBtn.addEventListener("click", () => {
        localStorage.removeItem(`phonestick_layout_${state.system}`);
        renderControllerLayout(state.system);
        haptic(20);
    });

    els.turboBtn.addEventListener("click", () => {
        state.turboEnabled = !state.turboEnabled;
        els.turboBtn.textContent = state.turboEnabled ? "TURBO: ON" : "TURBO: OFF";
        els.turboBtn.classList.toggle("active", state.turboEnabled);
        syncTurboTimer();
    });

    els.vibrateBtn.addEventListener("click", () => {
        const nextIdx = (VIB_MODES.indexOf(state.vibMode) + 1) % VIB_MODES.length;
        state.vibMode = VIB_MODES[nextIdx];
        localStorage.setItem("phonestick_vib", state.vibMode);
        els.vibrateBtn.textContent = VIB_LABELS[state.vibMode];
        haptic(15);
    });

    els.fullscreenBtn.addEventListener("click", () => {
        if (document.fullscreenElement) {
            document.exitFullscreen().catch(() => {});
        } else {
            document.documentElement.requestFullscreen?.().catch(() => {});
        }
    });

    els.leaveBtn.addEventListener("click", disconnect);
    els.padScreen.addEventListener("contextmenu", (e) => e.preventDefault());

    document.querySelectorAll("[data-zone]").forEach((z) => bindZoneDrag(z));

    document.addEventListener("visibilitychange", () => {
        if (document.visibilityState === "visible" && state.roomId && !state.intentionalLeave) {
            if (!state.ws || state.ws.readyState !== WebSocket.OPEN) {
                openSocket();
            }
        }
    });
}

init();
