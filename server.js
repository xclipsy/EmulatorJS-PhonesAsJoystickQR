import http from "http";
import fs from "fs";
import path from "path";
import os from "os";
import crypto from "crypto";
import { fileURLToPath } from "url";
import { WebSocketServer, WebSocket } from "ws";
import QRCode from "qrcode";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = __dirname;
const PORT = Number(process.env.PORT || 8000);
const GRACE_PERIOD_MS = 30000;
const WS_HEARTBEAT_MS = 25000;

const MIME_TYPES = {
    ".html": "text/html; charset=utf-8",
    ".js": "application/javascript; charset=utf-8",
    ".mjs": "application/javascript; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".json": "application/json; charset=utf-8",
    ".webmanifest": "application/manifest+json; charset=utf-8",
    ".svg": "image/svg+xml",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".ico": "image/x-icon",
    ".wasm": "application/wasm",
    ".data": "application/octet-stream",
    ".zip": "application/octet-stream",
    ".7z": "application/octet-stream",
    ".ttf": "font/ttf",
    ".woff2": "font/woff2"
};

function getLanInterfaces() {
    const nets = os.networkInterfaces();
    const list = [];
    for (const [name, addrs] of Object.entries(nets)) {
        if (!addrs) continue;
        for (const addr of addrs) {
            if (addr.family === "IPv4" && !addr.internal) {
                list.push({ name, address: addr.address });
            }
        }
    }
    list.sort((a, b) => {
        const score = (ip) => {
            if (ip.startsWith("192.168.")) return 0;
            if (ip.startsWith("10.")) return 1;
            if (ip.startsWith("172.")) return 2;
            return 3;
        };
        return score(a.address) - score(b.address);
    });
    return list;
}

function generateRoomCode() {
    const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    let code = "";
    for (let i = 0; i < 4; i++) {
        code += chars[Math.floor(Math.random() * chars.length)];
    }
    return code;
}

function listLocalRoms() {
    const romsDir = path.join(ROOT_DIR, "roms");
    if (!fs.existsSync(romsDir)) return [];
    const results = [];
    const entries = fs.readdirSync(romsDir, { withFileTypes: true });
    for (const entry of entries) {
        if (entry.isFile() && !entry.name.startsWith(".")) {
            const stat = fs.statSync(path.join(romsDir, entry.name));
            results.push({ name: entry.name, size: stat.size, path: `roms/${entry.name}` });
        }
    }
    return results.sort((a, b) => a.name.localeCompare(b.name));
}

function sendJson(res, status, payload) {
    res.writeHead(status, {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "no-store"
    });
    res.end(JSON.stringify(payload));
}

const rooms = new Map();

const server = http.createServer(async (req, res) => {
    const reqUrl = new URL(req.url, `http://${req.headers.host || "localhost"}`);
    const pathname = decodeURIComponent(reqUrl.pathname);

    res.setHeader("Cross-Origin-Opener-Policy", "same-origin");
    res.setHeader("Cross-Origin-Embedder-Policy", "credentialless");
    res.setHeader("Access-Control-Allow-Origin", "*");

    if (pathname === "/api/health") {
        sendJson(res, 200, { ok: true, rooms: rooms.size });
        return;
    }

    if (pathname === "/api/server-info") {
        const interfaces = getLanInterfaces();
        const lanIp = interfaces[0]?.address || "127.0.0.1";
        const forwardedProto = req.headers["x-forwarded-proto"];
        const publicUrl = process.env.RENDER_EXTERNAL_URL
            || (forwardedProto === "https" && req.headers.host ? `https://${req.headers.host}` : null);
        sendJson(res, 200, {
            port: PORT,
            lanIp,
            interfaces,
            publicUrl,
            baseUrl: publicUrl || `http://${lanIp}:${PORT}`,
            activeRooms: rooms.size
        });
        return;
    }

    if (pathname === "/api/roms") {
        sendJson(res, 200, { roms: listLocalRoms() });
        return;
    }

    if (pathname === "/api/qr") {
        const text = reqUrl.searchParams.get("text") || "";
        if (!text || text.length > 512) {
            sendJson(res, 400, { error: "Invalid QR text" });
            return;
        }
        try {
            const svg = await QRCode.toString(text, {
                type: "svg",
                errorCorrectionLevel: "M",
                margin: 1,
                color: {
                    dark: "#0b0314",
                    light: "#ffffff"
                }
            });
            res.writeHead(200, {
                "Content-Type": "image/svg+xml; charset=utf-8",
                "Cache-Control": "no-store"
            });
            res.end(svg);
        } catch (err) {
            sendJson(res, 500, { error: err.message });
        }
        return;
    }

    const relativePath = pathname === "/" ? "index.html" : pathname.replace(/^\/+/, "");
    const resolvedPath = path.resolve(ROOT_DIR, relativePath);
    if (!resolvedPath.startsWith(ROOT_DIR)) {
        res.writeHead(403);
        res.end("Forbidden");
        return;
    }

    fs.stat(resolvedPath, (err, stats) => {
        if (err || !stats.isFile()) {
            res.writeHead(404);
            res.end("Not Found");
            return;
        }

        const ext = path.extname(resolvedPath).toLowerCase();
        const contentType = MIME_TYPES[ext] || "application/octet-stream";
        res.writeHead(200, {
            "Content-Type": contentType,
            "Cache-Control": [".html", ".js", ".css", ".webmanifest", ".png"].includes(ext) ? "no-cache" : "max-age=3600"
        });
        fs.createReadStream(resolvedPath).pipe(res);
    });
});

// Disable Nagle buffering for sub-millisecond input packets
server.on("connection", (socket) => {
    socket.setNoDelay(true);
});

const wss = new WebSocketServer({
    server,
    perMessageDeflate: false
});

function getRoomSnapshot(room) {
    const players = [];
    for (const [slot, player] of room.players.entries()) {
        players.push({
            slot,
            peerId: player.peerId,
            nickname: player.nickname,
            reconnecting: Boolean(player.reconnecting),
            connectedAt: player.connectedAt
        });
    }
    players.sort((a, b) => a.slot - b.slot);
    return {
        roomId: room.id,
        system: room.system,
        gameName: room.gameName,
        players
    };
}

function sendSafe(ws, payload) {
    if (ws && ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify(payload));
    }
}

function broadcastToRoomPhones(room, payload) {
    const msg = JSON.stringify(payload);
    for (const player of room.players.values()) {
        if (player.ws && player.ws.readyState === WebSocket.OPEN) {
            player.ws.send(msg);
        }
    }
}

function findSlotForJoin(room, preferredSlot, token) {
    if (token) {
        for (const [slot, player] of room.players.entries()) {
            if (player.token === token) {
                return { slot, existing: player };
            }
        }
    }
    if (Number.isInteger(preferredSlot) && preferredSlot >= 0 && preferredSlot <= 3 && !room.players.has(preferredSlot)) {
        return { slot: preferredSlot, existing: null };
    }
    for (let i = 0; i < 4; i++) {
        if (!room.players.has(i)) return { slot: i, existing: null };
    }
    // Reclaim a disconnected slot if all 4 are occupied
    for (const [slot, player] of room.players.entries()) {
        if (player.reconnecting) return { slot, existing: player };
    }
    return { slot: -1, existing: null };
}

wss.on("connection", (ws, req) => {
    if (req.socket) {
        req.socket.setNoDelay(true);
    }
    ws.isAlive = true;
    ws.on("pong", () => {
        ws.isAlive = true;
    });

    const session = {
        role: null,
        roomId: null,
        peerId: `p_${crypto.randomBytes(4).toString("hex")}`,
        slot: -1
    };

    ws.on("message", (raw, isBinary) => {
        if (isBinary) {
            const buf = Buffer.isBuffer(raw) ? raw : Buffer.from(raw);
            if (buf.length >= 1 && buf[0] === 0x10) {
                const pong = Buffer.from(buf);
                pong[0] = 0x11;
                if (ws.readyState === WebSocket.OPEN) {
                    ws.send(pong, { binary: true });
                }
                return;
            }

            if (session.role === "host" && session.roomId && buf[0] === 0x03 && buf.length >= 4) {
                const room = rooms.get(session.roomId);
                const targetSlot = buf[1];
                const player = room?.players.get(targetSlot);
                if (player?.ws && player.ws.readyState === WebSocket.OPEN) {
                    const hapticPkt = Buffer.from([0x03, buf[2], buf[3]]);
                    player.ws.send(hapticPkt, { binary: true });
                }
                return;
            }

            if (session.role !== "phone" || !session.roomId || session.slot < 0) return;
            const room = rooms.get(session.roomId);
            if (!room || !room.hostWs || room.hostWs.readyState !== WebSocket.OPEN) return;

            const isSnapshot = buf[0] === 0x04 && buf.length >= 12;
            const isLegacyBtn = buf[0] === 0x01 && buf.length >= 5;
            const isLegacyAxes = buf[0] === 0x02 && buf.length >= 6;
            if (isSnapshot || isLegacyBtn || isLegacyAxes) {
                buf[1] = session.slot;
                room.hostWs.send(buf, { binary: true });
            }
            return;
        }

        let msg;
        try {
            msg = JSON.parse(raw.toString());
        } catch {
            return;
        }

        switch (msg.type) {
            case "HOST_REGISTER": {
                let roomId = typeof msg.roomId === "string" && msg.roomId.trim() ? msg.roomId.trim().toUpperCase() : "";
                if (!roomId) {
                    do {
                        roomId = generateRoomCode();
                    } while (rooms.has(roomId));
                }

                let room = rooms.get(roomId);
                if (!room) {
                    room = {
                        id: roomId,
                        hostWs: ws,
                        hostCleanupTimer: null,
                        system: msg.system || "nes",
                        gameName: msg.gameName || "",
                        players: new Map()
                    };
                    rooms.set(roomId, room);
                } else {
                    clearTimeout(room.hostCleanupTimer);
                    room.hostCleanupTimer = null;
                    room.hostWs = ws;
                    if (msg.system) room.system = msg.system;
                    if (msg.gameName !== undefined) room.gameName = msg.gameName;
                }

                session.role = "host";
                session.roomId = roomId;

                sendSafe(ws, {
                    type: "HOST_REGISTERED",
                    ...getRoomSnapshot(room)
                });
                break;
            }

            case "HOST_SET_SYSTEM": {
                if (session.role !== "host" || !session.roomId) return;
                const room = rooms.get(session.roomId);
                if (!room) return;
                if (msg.system) room.system = msg.system;
                if (msg.gameName !== undefined) room.gameName = msg.gameName;
                broadcastToRoomPhones(room, {
                    type: "SYSTEM_UPDATE",
                    system: room.system,
                    gameName: room.gameName
                });
                break;
            }

            case "HOST_KICK_PLAYER": {
                if (session.role !== "host" || !session.roomId) return;
                const room = rooms.get(session.roomId);
                if (!room) return;
                const target = room.players.get(msg.slot);
                if (target) {
                    clearTimeout(target.graceTimer);
                    sendSafe(target.ws, { type: "KICKED", reason: "Removed by host" });
                    try { target.ws?.close(); } catch {}
                    room.players.delete(msg.slot);
                    sendSafe(room.hostWs, { type: "ROOM_UPDATE", ...getRoomSnapshot(room) });
                }
                break;
            }

            case "JOIN": {
                const roomId = typeof msg.roomId === "string" ? msg.roomId.trim().toUpperCase() : "";
                const room = rooms.get(roomId);
                if (!room) {
                    sendSafe(ws, { type: "JOIN_ERROR", error: "Sala no encontrada. Verifica el código o QR." });
                    return;
                }

                const preferred = Number.isInteger(msg.preferredSlot) ? msg.preferredSlot : null;
                const reqToken = typeof msg.token === "string" ? msg.token : "";
                const { slot, existing } = findSlotForJoin(room, preferred, reqToken);
                if (slot < 0) {
                    sendSafe(ws, { type: "JOIN_ERROR", error: "La sala está llena (4/4 jugadores)." });
                    return;
                }

                if (existing) {
                    clearTimeout(existing.graceTimer);
                    if (existing.ws && existing.ws !== ws) {
                        try { existing.ws.close(); } catch {}
                    }
                }

                const token = existing?.token || `tok_${crypto.randomBytes(8).toString("hex")}`;
                const nickname = (typeof msg.nickname === "string" ? msg.nickname.trim() : "").slice(0, 16)
                    || existing?.nickname
                    || `PLAYER ${slot + 1}`;

                session.role = "phone";
                session.roomId = roomId;
                session.slot = slot;

                room.players.set(slot, {
                    peerId: session.peerId,
                    token,
                    ws,
                    nickname,
                    slot,
                    reconnecting: false,
                    graceTimer: null,
                    connectedAt: existing?.connectedAt || Date.now()
                });

                sendSafe(ws, {
                    type: "JOINED",
                    roomId,
                    peerId: session.peerId,
                    token,
                    slot,
                    nickname,
                    system: room.system,
                    gameName: room.gameName
                });

                sendSafe(room.hostWs, {
                    type: "PLAYER_JOINED",
                    player: { slot, peerId: session.peerId, nickname },
                    ...getRoomSnapshot(room)
                });
                break;
            }

            case "LEAVE": {
                if (session.role === "phone" && session.roomId && session.slot >= 0) {
                    const room = rooms.get(session.roomId);
                    const current = room?.players.get(session.slot);
                    if (current && current.peerId === session.peerId) {
                        clearTimeout(current.graceTimer);
                        room.players.delete(session.slot);
                        sendSafe(room.hostWs, {
                            type: "PLAYER_LEFT",
                            slot: session.slot,
                            peerId: session.peerId,
                            ...getRoomSnapshot(room)
                        });
                    }
                }
                break;
            }

            case "SIGNAL_OFFER":
            case "SIGNAL_ANSWER":
            case "SIGNAL_ICE": {
                const room = rooms.get(session.roomId);
                if (!room) return;
                if (session.role === "host") {
                    for (const player of room.players.values()) {
                        if (player.peerId === msg.targetPeerId) {
                            sendSafe(player.ws, {
                                type: msg.type,
                                fromPeerId: "host",
                                sdp: msg.sdp,
                                candidate: msg.candidate
                            });
                            break;
                        }
                    }
                } else if (session.role === "phone") {
                    sendSafe(room.hostWs, {
                        type: msg.type,
                        fromPeerId: session.peerId,
                        slot: session.slot,
                        sdp: msg.sdp,
                        candidate: msg.candidate
                    });
                }
                break;
            }
        }
    });

    ws.on("close", () => {
        if (!session.roomId) return;
        const room = rooms.get(session.roomId);
        if (!room) return;

        if (session.role === "phone" && session.slot >= 0) {
            const current = room.players.get(session.slot);
            if (current && current.peerId === session.peerId) {
                current.reconnecting = true;
                current.ws = null;
                sendSafe(room.hostWs, {
                    type: "ROOM_UPDATE",
                    ...getRoomSnapshot(room)
                });
                current.graceTimer = setTimeout(() => {
                    const latest = room.players.get(session.slot);
                    if (latest && latest.peerId === session.peerId && latest.reconnecting) {
                        room.players.delete(session.slot);
                        sendSafe(room.hostWs, {
                            type: "PLAYER_LEFT",
                            slot: session.slot,
                            peerId: session.peerId,
                            ...getRoomSnapshot(room)
                        });
                    }
                }, GRACE_PERIOD_MS);
            }
        } else if (session.role === "host" && room.hostWs === ws) {
            room.hostWs = null;
            room.hostCleanupTimer = setTimeout(() => {
                if (!room.hostWs) {
                    broadcastToRoomPhones(room, { type: "HOST_OFFLINE" });
                    for (const p of room.players.values()) {
                        clearTimeout(p.graceTimer);
                    }
                    rooms.delete(session.roomId);
                }
            }, GRACE_PERIOD_MS);
        }
    });
});

// Keep WebSockets alive through Render/reverse-proxy idle timeouts
const heartbeatInterval = setInterval(() => {
    for (const ws of wss.clients) {
        if (ws.isAlive === false) {
            ws.terminate();
            continue;
        }
        ws.isAlive = false;
        ws.ping();
    }
}, WS_HEARTBEAT_MS);

wss.on("close", () => {
    clearInterval(heartbeatInterval);
});

server.listen(PORT, "0.0.0.0", () => {
    const interfaces = getLanInterfaces();
    const lanIp = interfaces[0]?.address || "127.0.0.1";
    console.log(`\n  [PHONESTICK // NEO-ARCADE SERVER]`);
    console.log(`  Local:   http://localhost:${PORT}`);
    console.log(`  LAN QR:  http://${lanIp}:${PORT}`);
    console.log(`  Ready for low-latency Phone-as-Joystick pairing!\n`);
});
