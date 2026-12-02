// Procedural 8-bit chiptune audio engine using Web Audio API
export class SoundEngine {
    constructor() {
        this.ctx = null;
        this.muted = false;
    }

    init() {
        if (!this.ctx) {
            const AudioCtx = window.AudioContext || window.webkitAudioContext;
            if (AudioCtx) this.ctx = new AudioCtx();
        }
        if (this.ctx && this.ctx.state === "suspended") {
            this.ctx.resume().catch(() => {});
        }
    }

    toggleMute() {
        this.muted = !this.muted;
        return this.muted;
    }

    playTone(freq, type = "square", duration = 0.08, gainVal = 0.08, delay = 0) {
        if (this.muted) return;
        this.init();
        if (!this.ctx) return;
        try {
            const startAt = this.ctx.currentTime + delay;
            const osc = this.ctx.createOscillator();
            const gain = this.ctx.createGain();
            osc.type = type;
            osc.frequency.setValueAtTime(freq, startAt);
            gain.gain.setValueAtTime(gainVal, startAt);
            gain.gain.exponentialRampToValueAtTime(0.0001, startAt + duration);
            osc.connect(gain);
            gain.connect(this.ctx.destination);
            osc.start(startAt);
            osc.stop(startAt + duration + 0.01);
        } catch {
            // Ignore autoplay restriction before first user gesture
        }
    }

    playHover() {
        this.playTone(440, "square", 0.035, 0.04);
    }

    playSelect() {
        this.playTone(523.25, "square", 0.06, 0.07, 0);
        this.playTone(783.99, "square", 0.09, 0.07, 0.05);
    }

    playCoin() {
        this.playTone(987.77, "square", 0.07, 0.09, 0);
        this.playTone(1318.51, "square", 0.24, 0.09, 0.07);
    }

    playConnect() {
        const notes = [392, 523.25, 659.25, 1046.5];
        notes.forEach((n, idx) => this.playTone(n, "triangle", 0.1, 0.1, idx * 0.055));
    }

    playStart() {
        const fanfare = [
            { f: 523.25, t: 0, d: 0.08 },
            { f: 659.25, t: 0.08, d: 0.08 },
            { f: 783.99, t: 0.16, d: 0.08 },
            { f: 1046.5, t: 0.25, d: 0.28 }
        ];
        fanfare.forEach((n) => this.playTone(n.f, "square", n.d, 0.08, n.t));
    }

    playError() {
        this.playTone(180, "sawtooth", 0.18, 0.08, 0);
        this.playTone(120, "sawtooth", 0.22, 0.08, 0.1);
    }
}

export const soundEngine = new SoundEngine();
