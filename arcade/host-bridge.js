// Host-side WebSocket + WebRTC DataChannel bridge with snapshot diffing & watchdog

import {
    PACKET_SNAPSHOT,
    PACKET_BUTTON_LEGACY,
    PACKET_AXES_LEGACY,
    PACKET_PING,
    PACKET_PONG,
    ANALOG_BUTTON_IDS,
    decodeSnapshot,
    diffSnapshot,
    isNewerSeq,
    missedPackets,
    encodeHaptic
} from "./input-protocol.js";

const STUN_SERVERS = [
    { urls: "stun:stun.l.google.com:19302" },
    { urls: "stun:stun1.l.google.com:19302" },
    { urls: "stun:stun.cloudflare.com:3478" }
];

const WATCHDOG_TIMEOUT_MS = 500;

export class HostJoystickBridge {
    constructor({ onStateChange, onActivity, onMenuInput } = {}) {
        this.onStateChange = onStateChange || (() => {});
        this.onActivity = onActivity || (() => {});
        this.onMenuInput = onMenuInput || (() => {});
        this.ws = null;
        this.roomId = sessionStorage.getItem("phonestick_host_room") || null;
        this.system = "nes";
        this.gameName = "";
        this.players = new Map();
        this.peers = new Map();
        this.slotState = new Map();
        this.reconnectTimer = null;
        this.watchdogTimer = setInterval(() => this.checkStuckInputs(), 120);
    }

    connect(initialSystem = "nes") {
        this.system = initialSystem;
        const proto = location.protocol === "https:" ? "wss:" : "ws:";
        const url = `${proto}//${location.host}`;
        this.ws = new WebSocket(url);
        this.ws.binaryType = "arraybuffer";

        this.ws.onopen = () => {
            this.ws.send(JSON.stringify({
                type: "HOST_REGISTER",
                roomId: this.roomId,
                system: this.system,
                gameName: this.gameName
            }));
        };

        this.ws.onmessage = (event) => {
            if (event.data instanceof ArrayBuffer) {
                this.handleBinaryPacket(new Uint8Array(event.data), "WS-BIN");
                return;
            }
            let msg;
            try {
                msg = JSON.parse(event.data);
            } catch {
                return;
            }
            this.handleJsonMessage(msg);
        };

        this.ws.onclose = () => {
            this.closeAllPeers();
            clearTimeout(this.reconnectTimer);
            this.reconnectTimer = setTimeout(() => this.connect(this.system), 1800);
        };
    }

    handleJsonMessage(msg) {
        switch (msg.type) {
            case "HOST_REGISTERED":
                this.roomId = msg.roomId;
                sessionStorage.setItem("phonestick_host_room", msg.roomId);
                this.syncPlayers(msg.players || []);
                break;

            case "PLAYER_JOINED":
                this.syncPlayers(msg.players || []);
                if (msg.player?.peerId) {
                    this.slotState.delete(msg.player.slot);
                    this.createPeerOffer(msg.player.peerId, msg.player.slot);
                    this.sendHaptic(msg.player.slot, 200, 30);
                }
                break;

            case "PLAYER_LEFT":
                this.releaseSlotInputs(msg.slot);
                this.slotState.delete(msg.slot);
                this.closePeer(msg.peerId);
                this.syncPlayers(msg.players || []);
                break;

            case "ROOM_UPDATE":
                this.syncPlayers(msg.players || []);
                break;

            case "SIGNAL_ANSWER": {
                const peer = this.peers.get(msg.fromPeerId);
                if (peer && msg.sdp) {
                    peer.pc.setRemoteDescription(new RTCSessionDescription(msg.sdp)).catch(() => {});
                }
                break;
            }

            case "SIGNAL_ICE": {
                const peer = this.peers.get(msg.fromPeerId);
                if (peer && msg.candidate) {
                    peer.pc.addIceCandidate(new RTCIceCandidate(msg.candidate)).catch(() => {});
                }
                break;
            }
        }
    }

    syncPlayers(playerList) {
        const nextMap = new Map();
        for (const p of playerList) {
            const prev = this.players.get(p.peerId);
            const st = this.slotState.get(p.slot);
            nextMap.set(p.peerId, {
                ...p,
                transport: p.reconnecting ? "RECON..." : (prev?.transport || "WS-BIN"),
                dropped: st?.dropped || 0
            });
        }
        this.players = nextMap;
        this.emitState();
    }

    async createPeerOffer(peerId, slot) {
        this.closePeer(peerId);
        if (typeof RTCPeerConnection === "undefined") return;

        const pc = new RTCPeerConnection({
            iceServers: STUN_SERVERS,
            iceCandidatePoolSize: 4
        });
        const dc = pc.createDataChannel("joystick", {
            ordered: false,
            maxRetransmits: 0
        });
        dc.binaryType = "arraybuffer";

        const entry = { pc, dc, slot };
        this.peers.set(peerId, entry);

        dc.onopen = () => {
            const player = this.players.get(peerId);
            if (player) {
                player.transport = "WebRTC";
                this.emitState();
            }
            this.sendHaptic(slot, 180, 22);
        };

        dc.onclose = () => {
            const player = this.players.get(peerId);
            if (player && !player.reconnecting) {
                player.transport = "WS-BIN";
                this.emitState();
            }
        };

        dc.onmessage = (event) => {
            if (!(event.data instanceof ArrayBuffer)) return;
            const bytes = new Uint8Array(event.data);
            if (bytes[0] === PACKET_PING) {
                const pong = new Uint8Array(bytes);
                pong[0] = PACKET_PONG;
                if (dc.readyState === "open") dc.send(pong.buffer);
                return;
            }
            // Enforce assigned slot so peers cannot spoof another player
            if (bytes.length >= 2) bytes[1] = slot;
            this.handleBinaryPacket(bytes, "WebRTC");
        };

        pc.onicecandidate = (event) => {
            if (event.candidate && this.ws?.readyState === WebSocket.OPEN) {
                this.ws.send(JSON.stringify({
                    type: "SIGNAL_ICE",
                    targetPeerId: peerId,
                    candidate: event.candidate
                }));
            }
        };

        pc.oniceconnectionstatechange = () => {
            if (pc.iceConnectionState === "failed" && typeof pc.restartIce === "function") {
                pc.restartIce();
            }
        };

        try {
            const offer = await pc.createOffer();
            await pc.setLocalDescription(offer);
            if (this.ws?.readyState === WebSocket.OPEN) {
                this.ws.send(JSON.stringify({
                    type: "SIGNAL_OFFER",
                    targetPeerId: peerId,
                    sdp: pc.localDescription
                }));
            }
        } catch {
            // WS binary fallback stays active
        }
    }

    sendHaptic(slot, intensity = 180, durationMs = 20) {
        for (const entry of this.peers.values()) {
            if (entry.slot === slot && entry.dc?.readyState === "open") {
                entry.dc.send(encodeHaptic(intensity, durationMs));
                return;
            }
        }
        if (this.ws?.readyState === WebSocket.OPEN) {
            const pkt = new Uint8Array([0x03, slot & 0x03, intensity & 0xff, durationMs & 0xff]);
            this.ws.send(pkt.buffer);
        }
    }

    broadcastHaptic(intensity = 160, durationMs = 18) {
        for (const p of this.players.values()) {
            this.sendHaptic(p.slot, intensity, durationMs);
        }
    }

    closePeer(peerId) {
        const entry = this.peers.get(peerId);
        if (!entry) return;
        try { entry.dc?.close(); } catch {}
        try { entry.pc?.close(); } catch {}
        this.peers.delete(peerId);
    }

    closeAllPeers() {
        for (const peerId of this.peers.keys()) {
            this.closePeer(peerId);
        }
    }

    setSystem(system, gameName = "") {
        this.system = system;
        this.gameName = gameName;
        if (this.ws?.readyState === WebSocket.OPEN) {
            this.ws.send(JSON.stringify({
                type: "HOST_SET_SYSTEM",
                system,
                gameName
            }));
        }
        this.broadcastHaptic(150, 16);
    }

    kickPlayer(slot) {
        if (this.ws?.readyState === WebSocket.OPEN) {
            this.ws.send(JSON.stringify({
                type: "HOST_KICK_PLAYER",
                slot
            }));
        }
    }

    handleBinaryPacket(bytes, transport) {
        if (bytes.length < 5) return;
        const type = bytes[0];
        const slot = bytes[1];
        if (slot > 3) return;

        for (const p of this.players.values()) {
            if (p.slot === slot && p.transport !== transport) {
                p.transport = transport;
                this.emitState();
            }
        }

        if (type === PACKET_SNAPSHOT && bytes.length >= 12) {
            const snap = decodeSnapshot(bytes);
            if (!snap) return;
            const prev = this.slotState.get(slot) || null;
            if (prev && !isNewerSeq(snap.seq, prev.seq)) {
                return;
            }

            const droppedAdd = prev ? missedPackets(snap.seq, prev.seq) : 0;
            const diff = diffSnapshot(prev, snap);
            this.slotState.set(slot, {
                ...snap,
                lastPacketAt: performance.now(),
                dropped: (prev?.dropped || 0) + droppedAdd
            });

            const gm = window.EJS_emulator?.gameManager;
            const inGame = Boolean(gm && typeof gm.simulateInput === "function" && window.EJS_emulator?.started);

            for (const ch of diff.buttonChanges) {
                if (inGame) {
                    const val = ch.pressed ? (ANALOG_BUTTON_IDS.has(ch.id) ? 0x7fff : 1) : 0;
                    gm.simulateInput(slot, ch.id, val);
                } else if (slot === 0) {
                    this.onMenuInput({ slot, buttonId: ch.id, pressed: ch.pressed });
                }
            }

            if (diff.axesChanged && inGame) {
                this.applyAxisPair(gm, slot, 16, 17, snap.lx);
                this.applyAxisPair(gm, slot, 18, 19, snap.ly);
                this.applyAxisPair(gm, slot, 20, 21, snap.rx);
                this.applyAxisPair(gm, slot, 22, 23, snap.ry);
            }

            if (diff.buttonChanges.length > 0 || diff.axesChanged) {
                this.onActivity({ slot, kind: "snapshot" });
            }
            return;
        }

        const gm = window.EJS_emulator?.gameManager;
        if (type === PACKET_BUTTON_LEGACY && bytes.length >= 5) {
            const buttonId = bytes[2];
            const value = (bytes[3] << 8) | bytes[4];
            if (gm && typeof gm.simulateInput === "function" && window.EJS_emulator?.started) {
                gm.simulateInput(slot, buttonId, value);
            } else if (slot === 0) {
                this.onMenuInput({ slot, buttonId, pressed: value > 0 });
            }
            this.onActivity({ slot, kind: "button", buttonId, value });
            return;
        }

        if (type === PACKET_AXES_LEGACY && bytes.length >= 6) {
            const toSigned = (b) => (b > 127 ? b - 256 : b);
            if (gm && typeof gm.simulateInput === "function" && window.EJS_emulator?.started) {
                this.applyAxisPair(gm, slot, 16, 17, toSigned(bytes[2]));
                this.applyAxisPair(gm, slot, 18, 19, toSigned(bytes[3]));
                this.applyAxisPair(gm, slot, 20, 21, toSigned(bytes[4]));
                this.applyAxisPair(gm, slot, 22, 23, toSigned(bytes[5]));
            }
            this.onActivity({ slot, kind: "axis" });
        }
    }

    checkStuckInputs() {
        const now = performance.now();
        for (const [slot, st] of this.slotState.entries()) {
            const hasHeld = st.buttonMask !== 0 || st.lx !== 0 || st.ly !== 0 || st.rx !== 0 || st.ry !== 0;
            if (hasHeld && now - st.lastPacketAt > WATCHDOG_TIMEOUT_MS) {
                this.releaseSlotInputs(slot);
                st.buttonMask = 0;
                st.lx = 0;
                st.ly = 0;
                st.rx = 0;
                st.ry = 0;
            }
        }
    }

    applyAxisPair(gm, slot, posIdx, negIdx, val) {
        const scaled = Math.round((Math.abs(val) / 127) * 0x7fff);
        if (val > 0) {
            gm.simulateInput(slot, posIdx, scaled);
            gm.simulateInput(slot, negIdx, 0);
        } else if (val < 0) {
            gm.simulateInput(slot, negIdx, scaled);
            gm.simulateInput(slot, posIdx, 0);
        } else {
            gm.simulateInput(slot, posIdx, 0);
            gm.simulateInput(slot, negIdx, 0);
        }
    }

    releaseSlotInputs(slot) {
        const gm = window.EJS_emulator?.gameManager;
        if (!gm || typeof gm.simulateInput !== "function") return;
        for (let btn = 0; btn <= 23; btn++) {
            gm.simulateInput(slot, btn, 0);
        }
    }

    emitState() {
        const list = Array.from(this.players.values()).sort((a, b) => a.slot - b.slot);
        this.onStateChange({
            roomId: this.roomId,
            system: this.system,
            players: list
        });
    }
}
