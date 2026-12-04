// Shared binary protocol for PhoneStick snapshots, haptics, and RTT pings

export const PACKET_BUTTON_LEGACY = 0x01;
export const PACKET_AXES_LEGACY = 0x02;
export const PACKET_HAPTIC = 0x03;
export const PACKET_SNAPSHOT = 0x04;
export const PACKET_PING = 0x10;
export const PACKET_PONG = 0x11;

export const ANALOG_BUTTON_IDS = new Set([20, 21, 22, 23]);

export function clampAxisToInt8(val) {
    return Math.max(-127, Math.min(127, Math.round(val * 127)));
}

export function int8ToSigned(byte) {
    return byte > 127 ? byte - 256 : byte;
}

export function isNewerSeq(nextSeq, lastSeq) {
    if (lastSeq === null || lastSeq === undefined) return true;
    if (nextSeq === lastSeq) return false;
    const diff = (nextSeq - lastSeq) & 0xffff;
    return diff > 0 && diff < 0x8000;
}

export function missedPackets(nextSeq, lastSeq) {
    if (lastSeq === null || lastSeq === undefined) return 0;
    const diff = (nextSeq - lastSeq) & 0xffff;
    return diff > 1 && diff < 0x8000 ? diff - 1 : 0;
}

export function encodeSnapshot({ slot = 0, seq = 0, buttonMask = 0, lx = 0, ly = 0, rx = 0, ry = 0 }) {
    const buf = new ArrayBuffer(12);
    const view = new DataView(buf);
    view.setUint8(0, PACKET_SNAPSHOT);
    view.setUint8(1, slot & 0x03);
    view.setUint16(2, seq & 0xffff, false);
    view.setUint32(4, buttonMask >>> 0, false);
    view.setInt8(8, clampAxisToInt8(lx));
    view.setInt8(9, clampAxisToInt8(ly));
    view.setInt8(10, clampAxisToInt8(rx));
    view.setInt8(11, clampAxisToInt8(ry));
    return buf;
}

export function decodeSnapshot(bytes) {
    const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
    if (u8.byteLength < 12 || u8[0] !== PACKET_SNAPSHOT) return null;
    const view = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
    return {
        slot: view.getUint8(1) & 0x03,
        seq: view.getUint16(2, false),
        buttonMask: view.getUint32(4, false),
        lx: view.getInt8(8),
        ly: view.getInt8(9),
        rx: view.getInt8(10),
        ry: view.getInt8(11)
    };
}

export function diffSnapshot(prev, next) {
    const prevMask = prev ? prev.buttonMask : 0;
    const nextMask = next.buttonMask;
    const changedBits = (prevMask ^ nextMask) >>> 0;
    const buttonChanges = [];

    if (changedBits !== 0) {
        for (let id = 0; id < 30; id++) {
            const bit = (1 << id) >>> 0;
            if ((changedBits & bit) !== 0) {
                buttonChanges.push({
                    id,
                    pressed: (nextMask & bit) !== 0
                });
            }
        }
    }

    const axesChanged = !prev
        || prev.lx !== next.lx
        || prev.ly !== next.ly
        || prev.rx !== next.rx
        || prev.ry !== next.ry;

    return {
        buttonChanges,
        axesChanged,
        axes: { lx: next.lx, ly: next.ly, rx: next.rx, ry: next.ry }
    };
}

export function encodeHaptic(intensity = 180, durationMs = 20) {
    const u8 = new Uint8Array(3);
    u8[0] = PACKET_HAPTIC;
    u8[1] = Math.max(0, Math.min(255, intensity));
    u8[2] = Math.max(1, Math.min(255, durationMs));
    return u8.buffer;
}

export function decodeHaptic(bytes) {
    const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
    if (u8.byteLength < 3 || u8[0] !== PACKET_HAPTIC) return null;
    return { intensity: u8[1], durationMs: u8[2] };
}
