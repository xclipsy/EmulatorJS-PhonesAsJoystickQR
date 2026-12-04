import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import WebSocket from "ws";
import {
    encodeSnapshot,
    decodeSnapshot,
    diffSnapshot,
    isNewerSeq,
    missedPackets,
    encodeHaptic,
    decodeHaptic
} from "../arcade/input-protocol.js";

test("encodeSnapshot and decodeSnapshot round-trip buttons and signed axes", () => {
    const mask = ((1 << 0) | (1 << 8) | (1 << 23)) >>> 0;
    const buf = encodeSnapshot({
        slot: 2,
        seq: 42100,
        buttonMask: mask,
        lx: -1,
        ly: 0.5,
        rx: 1,
        ry: -0.25
    });
    const decoded = decodeSnapshot(buf);
    assert.equal(decoded.slot, 2);
    assert.equal(decoded.seq, 42100);
    assert.equal(decoded.buttonMask, mask);
    assert.equal(decoded.lx, -127);
    assert.equal(decoded.ly, 64);
    assert.equal(decoded.rx, 127);
    assert.equal(decoded.ry, -32);
});

test("isNewerSeq handles 16-bit wraparound and rejects older out-of-order packets", () => {
    assert.equal(isNewerSeq(1, null), true);
    assert.equal(isNewerSeq(10, 9), true);
    assert.equal(isNewerSeq(9, 10), false);
    assert.equal(isNewerSeq(10, 10), false);
    assert.equal(isNewerSeq(0, 65535), true);
    assert.equal(isNewerSeq(5, 65530), true);
    assert.equal(isNewerSeq(65530, 5), false);
    assert.equal(missedPackets(2, 65535), 2);
});

test("simulated 20% packet loss with duplicate snapshots leaves zero stuck buttons", () => {
    let hostState = null;
    const simulatedButtons = new Set();
    let seq = 0;

    // Deterministic PRNG so test is reproducible
    let seed = 1337;
    const rand = () => {
        seed = (seed * 16807) % 2147483647;
        return (seed - 1) / 2147483646;
    };

    const deliverToHost = (buf) => {
        const snap = decodeSnapshot(buf);
        if (hostState && !isNewerSeq(snap.seq, hostState.seq)) return;
        const diff = diffSnapshot(hostState, snap);
        hostState = snap;
        for (const ch of diff.buttonChanges) {
            if (ch.pressed) simulatedButtons.add(ch.id);
            else simulatedButtons.delete(ch.id);
        }
    };

    for (let step = 0; step < 200; step++) {
        const isReleaseEnd = step === 199;
        const mask = isReleaseEnd ? 0 : (((step % 3 === 0 ? 1 : 0) << 8) | ((step % 2 === 0 ? 1 : 0) << 0)) >>> 0;

        for (let dup = 0; dup < 2; dup++) {
            seq = (seq + 1) & 0xffff;
            const pkt = encodeSnapshot({ slot: 0, seq, buttonMask: mask });
            if (isReleaseEnd || rand() > 0.2) {
                deliverToHost(pkt);
            }
        }
    }

    assert.equal(simulatedButtons.size, 0, "Expected zero stuck buttons after final release");
});

test("encodeHaptic and decodeHaptic round-trip intensity and duration", () => {
    const hap = decodeHaptic(encodeHaptic(220, 35));
    assert.deepEqual(hap, { intensity: 220, durationMs: 35 });
});

test("server.js supports token slot reconnection, 0x04 snapshots, and 0x03 haptics", async () => {
    const port = 8779;
    const proc = spawn("node", ["server.js"], { env: { ...process.env, PORT: String(port) } });
    await new Promise((r) => setTimeout(r, 750));

    try {
        const health = await (await fetch(`http://127.0.0.1:${port}/api/health`)).json();
        assert.equal(health.ok, true);

        for (const route of ["/", "/controller.html", "/manifest.webmanifest", "/arcade/neostation.css"]) {
            const r = await fetch(`http://127.0.0.1:${port}${route}`);
            assert.equal(r.status, 200, `${route} should return 200`);
        }

        const hostWs = new WebSocket(`ws://127.0.0.1:${port}`);
        hostWs.binaryType = "arraybuffer";
        await new Promise((r) => hostWs.on("open", r));
        hostWs.send(JSON.stringify({ type: "HOST_REGISTER", system: "n64" }));
        const reg = await new Promise((r) => hostWs.once("message", (d) => r(JSON.parse(d.toString()))));
        assert.ok(reg.roomId);

        // First phone connects -> gets slot 0 + token
        const phone1 = new WebSocket(`ws://127.0.0.1:${port}`);
        phone1.binaryType = "arraybuffer";
        await new Promise((r) => phone1.on("open", r));
        phone1.send(JSON.stringify({ type: "JOIN", roomId: reg.roomId, nickname: "FOX" }));
        const joined1 = await new Promise((r) => phone1.once("message", (d) => r(JSON.parse(d.toString()))));
        assert.equal(joined1.slot, 0);
        assert.ok(joined1.token);

        await new Promise((r) => hostWs.once("message", r)); // PLAYER_JOINED

        // Disconnect phone1 abruptly and reconnect with token -> must reclaim slot 0
        phone1.close();
        await new Promise((r) => hostWs.once("message", r)); // ROOM_UPDATE (reconnecting)

        const phone1Re = new WebSocket(`ws://127.0.0.1:${port}`);
        phone1Re.binaryType = "arraybuffer";
        await new Promise((r) => phone1Re.on("open", r));
        phone1Re.send(JSON.stringify({
            type: "JOIN",
            roomId: reg.roomId,
            nickname: "FOX",
            token: joined1.token
        }));
        const joinedRe = await new Promise((r) => phone1Re.once("message", (d) => r(JSON.parse(d.toString()))));
        assert.equal(joinedRe.slot, 0, "Reconnecting phone with token must reclaim slot 0");
        await new Promise((r) => hostWs.once("message", r)); // PLAYER_JOINED

        // Send 0x04 snapshot from phone -> host
        const snapPromise = new Promise((r) => hostWs.once("message", (d) => r(decodeSnapshot(d))));
        phone1Re.send(encodeSnapshot({ slot: 3, seq: 7, buttonMask: 1 << 8, lx: 0.5 }));
        const hostRecv = await snapPromise;
        assert.equal(hostRecv.slot, 0, "Server must enforce assigned slot 0");
        assert.equal(hostRecv.seq, 7);
        assert.equal(hostRecv.buttonMask, 1 << 8);

        // Send 0x03 haptic from host -> phone
        const hapPromise = new Promise((r) => phone1Re.once("message", (d) => r(decodeHaptic(d))));
        hostWs.send(new Uint8Array([0x03, 0, 200, 25]).buffer);
        const phoneHap = await hapPromise;
        assert.deepEqual(phoneHap, { intensity: 200, durationMs: 25 });

        phone1Re.close();
        hostWs.close();
    } finally {
        proc.kill();
    }
});
