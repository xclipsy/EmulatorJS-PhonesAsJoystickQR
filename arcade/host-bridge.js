// Host-side WebSocket + WebRTC DataChannel bridge into EmulatorJS simulateInput

export class HostJoystickBridge {
    constructor({ onStateChange, onActivity } = {}) {
        this.onStateChange = onStateChange || (() => {});
        this.onActivity = onActivity || (() => {});
        this.ws = null;
        this.roomId = null;
        this.system = "nes";
        this.gameName = "";
        this.players = new Map();
        this.peers = new Map();
        this.reconnectTimer = null;
        this.lastAnalog = new Map();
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
            this.reconnectTimer = setTimeout(() => this.connect(this.system), 2000);
        };
    }

    handleJsonMessage(msg) {
        switch (msg.type) {
            case "HOST_REGISTERED":
                this.roomId = msg.roomId;
                this.syncPlayers(msg.players || []);
                break;

            case "PLAYER_JOINED":
                this.syncPlayers(msg.players || []);
                if (msg.player?.peerId) {
                    this.createPeerOffer(msg.player.peerId, msg.player.slot);
                }
                break;

            case "PLAYER_LEFT":
                this.releaseSlotInputs(msg.slot);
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
            nextMap.set(p.peerId, {
                ...p,
                transport: prev?.transport || "WS-BIN",
                pingMs: prev?.pingMs ?? null
            });
        }
        this.players = nextMap;
        this.emitState();
    }

    async createPeerOffer(peerId, slot) {
        this.closePeer(peerId);
        if (typeof RTCPeerConnection === "undefined") return;

        const pc = new RTCPeerConnection({
            iceServers: [{ urls: "stun:stun.l.google.com:19302" }]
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
        };

        dc.onclose = () => {
            const player = this.players.get(peerId);
            if (player) {
                player.transport = "WS-BIN";
                this.emitState();
            }
        };

        dc.onmessage = (event) => {
            if (event.data instanceof ArrayBuffer) {
                const bytes = new Uint8Array(event.data);
                if (bytes[0] === 0x10) {
                    const pong = new Uint8Array(bytes);
                    pong[0] = 0x11;
                    if (dc.readyState === "open") dc.send(pong.buffer);
                    return;
                }
                // Enforce assigned slot so peers cannot spoof another player
                if (bytes.length >= 2) bytes[1] = slot;
                this.handleBinaryPacket(bytes, "WebRTC");
            }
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
            }
        }

        const gm = window.EJS_emulator?.gameManager;
        if (type === 0x01 && bytes.length >= 5) {
            const buttonId = bytes[2];
            const value = (bytes[3] << 8) | bytes[4];
            if (gm && typeof gm.simulateInput === "function") {
                gm.simulateInput(slot, buttonId, value);
            }
            this.onActivity({ slot, kind: "button", buttonId, value });
            return;
        }

        if (type === 0x02 && bytes.length >= 6) {
            const toSigned = (b) => (b > 127 ? b - 256 : b);
            const lx = toSigned(bytes[2]);
            const ly = toSigned(bytes[3]);
            const rx = toSigned(bytes[4]);
            const ry = toSigned(bytes[5]);

            if (gm && typeof gm.simulateInput === "function") {
                this.applyAxisPair(gm, slot, 16, 17, lx);
                this.applyAxisPair(gm, slot, 18, 19, ly);
                this.applyAxisPair(gm, slot, 20, 21, rx);
                this.applyAxisPair(gm, slot, 22, 23, ry);
            }
            this.onActivity({ slot, kind: "axis", lx, ly, rx, ry });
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
