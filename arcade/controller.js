import { getControlLayout, getSystemMeta } from "./systems.js";
import { soundEngine } from "./sound.js";

const els = {
    joinScreen: document.getElementById("join-screen"),
    padScreen: document.getElementById("pad-screen"),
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
    centerButtons: document.getElementById("center-buttons"),
    rightZone: document.getElementById("right-zone"),
    vibrateBtn: document.getElementById("vibrate-btn"),
    fullscreenBtn: document.getElementById("fullscreen-btn"),
    leaveBtn: document.getElementById("leave-btn")
};

const state = {
    roomId: "",
    nickname: "",
    preferredSlot: null,
    slot: 0,
    peerId: null,
    system: "nes",
    vibrate: true,
    ws: null,
    pc: null,
    dc: null,
    transport: "WS-BIN",
    pingTimer: null,
    wakeLock: null,
    axes: { lx: 0, ly: 0, rx: 0, ry: 0 }
};

function haptic(ms = 10) {
    if (state.vibrate && navigator.vibrate) {
        navigator.vibrate(ms);
    }
}

function sendBinary(buf) {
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

function sendButton(buttonId, value) {
    const packet = new Uint8Array(5);
    packet[0] = 0x01;
    packet[1] = state.slot;
    packet[2] = buttonId;
    packet[3] = (value >> 8) & 0xff;
    packet[4] = value & 0xff;
    sendBinary(packet.buffer);
}

function sendAxes() {
    const toI8 = (v) => Math.max(-127, Math.min(127, Math.round(v * 127))) & 0xff;
    const packet = new Uint8Array(6);
    packet[0] = 0x02;
    packet[1] = state.slot;
    packet[2] = toI8(state.axes.lx);
    packet[3] = toI8(state.axes.ly);
    packet[4] = toI8(state.axes.rx);
    packet[5] = toI8(state.axes.ry);
    sendBinary(packet.buffer);
}

function startPingLoop() {
    clearInterval(state.pingTimer);
    state.pingTimer = setInterval(() => {
        const buf = new ArrayBuffer(9);
        const view = new DataView(buf);
        view.setUint8(0, 0x10);
        view.setFloat64(1, performance.now());
        sendBinary(buf);
    }, 1500);
}

function handlePong(buf) {
    if (buf.byteLength < 9) return;
    const view = new DataView(buf);
    if (view.getUint8(0) !== 0x11) return;
    const sent = view.getFloat64(1);
    const rtt = Math.max(0.5, performance.now() - sent);
    els.badgePing.textContent = `⚡ ${state.transport} ${rtt.toFixed(1)}ms`;
}

function bindButtonEl(el, buttonId, pressedValue = 1) {
    const activePointers = new Set();

    const press = (e) => {
        e.preventDefault();
        activePointers.add(e.pointerId);
        if (activePointers.size === 1) {
            el.classList.add("pressed");
            haptic(10);
            sendButton(buttonId, pressedValue);
        }
    };

    const release = (e) => {
        if (!activePointers.has(e.pointerId)) return;
        activePointers.delete(e.pointerId);
        if (activePointers.size === 0) {
            el.classList.remove("pressed");
            sendButton(buttonId, 0);
        }
    };

    el.addEventListener("pointerdown", press);
    el.addEventListener("pointerup", release);
    el.addEventListener("pointercancel", release);
    el.addEventListener("pointerleave", release);
}

// 8-way slideable D-Pad so players can roll thumbs between diagonals without lifting
function createDpad() {
    const pad = document.createElement("div");
    pad.className = "dpad-pad";
    pad.innerHTML = `
        <div class="dpad-arm dpad-up" data-dir="up">▲</div>
        <div class="dpad-arm dpad-down" data-dir="down">▼</div>
        <div class="dpad-arm dpad-left" data-dir="left">◄</div>
        <div class="dpad-arm dpad-right" data-dir="right">►</div>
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
        for (const dir of ["up", "down", "left", "right"]) {
            if (active[dir] !== next[dir]) {
                active[dir] = next[dir];
                arms[dir].classList.toggle("active", next[dir]);
                sendButton(idMap[dir], next[dir] ? 1 : 0);
                if (next[dir]) haptic(6);
            }
        }
    };

    const updateFromPoint = (clientX, clientY) => {
        const rect = pad.getBoundingClientRect();
        const dx = clientX - (rect.left + rect.width / 2);
        const dy = clientY - (rect.top + rect.height / 2);
        const dist = Math.hypot(dx, dy);
        const deadzone = rect.width * 0.1;

        if (dist < deadzone) {
            applyDirs({ up: false, down: false, left: false, right: false });
            return;
        }

        const angle = Math.atan2(dy, dx) * (180 / Math.PI);
        applyDirs({
            right: angle > -67.5 && angle < 67.5,
            down: angle > 22.5 && angle < 157.5,
            left: angle > 112.5 || angle < -112.5,
            up: angle < -22.5 && angle > -157.5
        });
    };

    pad.addEventListener("pointerdown", (e) => {
        e.preventDefault();
        pointerId = e.pointerId;
        pad.setPointerCapture(pointerId);
        updateFromPoint(e.clientX, e.clientY);
    });

    pad.addEventListener("pointermove", (e) => {
        if (e.pointerId !== pointerId) return;
        updateFromPoint(e.clientX, e.clientY);
    });

    const reset = (e) => {
        if (e.pointerId !== pointerId) return;
        pointerId = null;
        applyDirs({ up: false, down: false, left: false, right: false });
    };

    pad.addEventListener("pointerup", reset);
    pad.addEventListener("pointercancel", reset);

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
            sendAxes();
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
        if (Math.hypot(nx, ny) < 0.08) {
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
        e.preventDefault();
        pointerId = e.pointerId;
        base.setPointerCapture(pointerId);
        haptic(8);
        updateStick(e.clientX, e.clientY);
    });

    base.addEventListener("pointermove", (e) => {
        if (e.pointerId !== pointerId) return;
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
        sendAxes();
    };

    base.addEventListener("pointerup", reset);
    base.addEventListener("pointercancel", reset);

    return base;
}

function renderControllerLayout(systemId) {
    state.system = systemId;
    const meta = getSystemMeta(systemId);
    const layout = getControlLayout(systemId);
    document.documentElement.style.setProperty("--pad-accent", layout.theme || "#ff6bd6");
    els.systemPill.textContent = `${meta.name} · ${layout.label}`;

    // Shoulders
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
        bindButtonEl(btn, s.id, 1);
        (s.side === "left" ? leftGroup : rightGroup).appendChild(btn);
    }
    els.shouldersRow.append(leftGroup, rightGroup);

    // Left Zone (Stick / D-Pad)
    els.leftZone.innerHTML = "";
    if (layout.leftStick) {
        els.leftZone.appendChild(createAnalogStick("left"));
    }
    if (!layout.leftStick || layout.dpad || systemId === "psx" || systemId === "psp") {
        els.leftZone.appendChild(createDpad());
    }

    // Center Meta Buttons (SELECT / START / COIN / MODE)
    els.centerButtons.innerHTML = "";
    for (const c of layout.center) {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "meta-btn";
        btn.textContent = c.label;
        bindButtonEl(btn, c.id, 1);
        els.centerButtons.appendChild(btn);
    }

    // Right Zone (Face Buttons + Optional Right Stick)
    els.rightZone.innerHTML = "";
    if (layout.rightStick) {
        els.rightZone.appendChild(createAnalogStick("right"));
    }

    if (layout.faceStyle === "n64") {
        const wrap = document.createElement("div");
        wrap.className = "face-n64";

        const ab = document.createElement("div");
        ab.className = "n64-ab";
        const cCluster = document.createElement("div");
        cCluster.className = "n64-c-cluster";

        for (const f of layout.face) {
            const btn = document.createElement("button");
            btn.type = "button";
            btn.className = `face-btn pos-${f.pos}`;
            btn.style.setProperty("--btn-color", f.color);
            btn.textContent = f.label;
            bindButtonEl(btn, f.id, f.analogValue || 1);
            if (f.pos.startsWith("c-")) {
                cCluster.appendChild(btn);
            } else {
                ab.appendChild(btn);
            }
        }
        wrap.append(ab, cCluster);
        els.rightZone.appendChild(wrap);
    } else {
        const cluster = document.createElement("div");
        cluster.className = `face-${layout.faceStyle}`;
        for (const f of layout.face) {
            const btn = document.createElement("button");
            btn.type = "button";
            btn.className = `face-btn ${f.pos ? `pos-${f.pos}` : ""}`;
            btn.style.setProperty("--btn-color", f.color || "#ff6bd6");
            btn.textContent = f.label;
            bindButtonEl(btn, f.id, f.analogValue || 1);
            cluster.appendChild(btn);
        }
        els.rightZone.appendChild(cluster);
    }
}

async function handleOffer(sdp) {
    if (typeof RTCPeerConnection === "undefined") return;
    if (state.pc) {
        try { state.pc.close(); } catch {}
    }

    const pc = new RTCPeerConnection({
        iceServers: [{ urls: "stun:stun.l.google.com:19302" }]
    });
    state.pc = pc;

    pc.ondatachannel = (event) => {
        const dc = event.channel;
        dc.binaryType = "arraybuffer";
        state.dc = dc;

        dc.onopen = () => {
            state.transport = "WebRTC";
            els.badgePing.textContent = "⚡ WebRTC P2P";
        };
        dc.onclose = () => {
            state.transport = "WS-BIN";
            state.dc = null;
        };
        dc.onmessage = (msgEvt) => {
            if (msgEvt.data instanceof ArrayBuffer) {
                handlePong(msgEvt.data);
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

function connectAndPlay() {
    const roomId = els.roomInput.value.trim().toUpperCase();
    const nickname = els.nickInput.value.trim() || "PLAYER";
    if (!roomId) {
        els.joinError.textContent = "Ingresa el código de sala del Dashboard.";
        soundEngine.playError();
        return;
    }

    localStorage.setItem("phonestick_nickname", nickname);
    state.roomId = roomId;
    state.nickname = nickname;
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

    const proto = location.protocol === "https:" ? "wss:" : "ws:";
    const ws = new WebSocket(`${proto}//${location.host}`);
    ws.binaryType = "arraybuffer";
    state.ws = ws;

    ws.onopen = () => {
        ws.send(JSON.stringify({
            type: "JOIN",
            roomId: state.roomId,
            nickname: state.nickname,
            preferredSlot: state.preferredSlot
        }));
    };

    ws.onmessage = async (event) => {
        if (event.data instanceof ArrayBuffer) {
            handlePong(event.data);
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
                els.badgeSlot.textContent = `P${msg.slot + 1}`;
                els.badgeNick.textContent = msg.nickname;
                els.joinScreen.style.display = "none";
                els.padScreen.classList.add("active");
                renderControllerLayout(msg.system || state.system);
                startPingLoop();
                haptic(25);
                break;

            case "JOIN_ERROR":
                els.joinError.textContent = msg.error || "No se pudo unir a la sala.";
                soundEngine.playError();
                ws.close();
                break;

            case "SYSTEM_UPDATE":
                if (msg.system) {
                    renderControllerLayout(msg.system);
                    haptic(15);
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
                disconnect();
                els.joinError.textContent = "La consola cerró la sesión.";
                break;
        }
    };

    ws.onerror = () => {
        els.joinError.textContent = "Error de red con el servidor local.";
    };
}

function disconnect() {
    clearInterval(state.pingTimer);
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

function init() {
    const params = new URLSearchParams(location.search);
    if (params.get("room")) {
        els.roomInput.value = params.get("room").toUpperCase();
    }
    if (params.get("system")) {
        state.system = params.get("system");
    }

    const savedNick = localStorage.getItem("phonestick_nickname");
    if (savedNick) {
        els.nickInput.value = savedNick;
    }

    els.slotPicker.addEventListener("click", (e) => {
        const btn = e.target.closest(".slot-opt");
        if (!btn) return;
        els.slotPicker.querySelectorAll(".slot-opt").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        const val = btn.dataset.slot;
        state.preferredSlot = val === "auto" ? null : Number(val);
    });

    els.playBtn.addEventListener("click", connectAndPlay);

    els.vibrateBtn.addEventListener("click", () => {
        state.vibrate = !state.vibrate;
        els.vibrateBtn.textContent = state.vibrate ? "VIB: ON" : "VIB: OFF";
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
}

init();
