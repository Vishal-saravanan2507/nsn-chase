// Web Audio API synthesizer — silent by default until user clicks Sound toggle.
const PENTATONIC = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5];
const MUSIC_PATTERN = [0, 2, 3, 4, 3, 2, 1, 2];

export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.enabled = false;
    this.playingMusic = false;
    this.step = 0;
    this.musicTimer = null;
  }

  ensureContext() {
    if (this.ctx) return true;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return false;
    this.ctx = new AudioCtx();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.14; // volume capped low & gentle
    this.master.connect(this.ctx.destination);
    return true;
  }

  setEnabled(on) {
    this.enabled = Boolean(on);
    if (this.enabled) {
      if (!this.ensureContext()) return false;
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      if (this.playingMusic) {
        this.startMusicLoop();
      }
    } else {
      this.stopMusicLoop();
      if (this.ctx && this.ctx.state === 'running') {
        this.ctx.suspend().catch(() => {});
      }
    }
    return this.enabled;
  }

  setMusicActive(active) {
    this.playingMusic = Boolean(active);
    if (this.playingMusic && this.enabled) {
      this.startMusicLoop();
    } else {
      this.stopMusicLoop();
    }
  }

  suspendForHidden(hidden) {
    if (!this.ctx) return;
    if (hidden) {
      this.stopMusicLoop();
      if (this.ctx.state === 'running') {
        this.ctx.suspend().catch(() => {});
      }
    } else if (this.enabled) {
      this.ctx.resume().catch(() => {});
      if (this.playingMusic) {
        this.startMusicLoop();
      }
    }
  }

  startMusicLoop() {
    if (this.musicTimer || !this.enabled || !this.ctx) return;
    this.musicTimer = window.setInterval(() => {
      if (!this.enabled || !this.playingMusic || !this.ctx || this.ctx.state !== 'running') {
        return;
      }
      const note = PENTATONIC[MUSIC_PATTERN[this.step % MUSIC_PATTERN.length]] * 0.5;
      this.step++;
      this.tone(note, 0.16, 'sine', 0.14);
    }, 260);
  }

  stopMusicLoop() {
    if (this.musicTimer) {
      window.clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }

  tone(freq, dur, type = 'sine', gainPeak = 0.25, endFreq = null) {
    if (!this.enabled || !this.ctx || !this.master || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== null) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + dur);
    }
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(gainPeak, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    osc.connect(gain);
    gain.connect(this.master);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  playCoin(combo = 1) {
    const base = 780 + Math.min(4, combo - 1) * 90;
    this.tone(base, 0.11, 'triangle', 0.28, base * 1.35);
  }

  playJump() {
    this.tone(290, 0.16, 'sine', 0.25, 520);
  }

  playSlide() {
    this.tone(360, 0.14, 'triangle', 0.2, 190);
  }

  playPowerup() {
    this.tone(523.25, 0.12, 'triangle', 0.24);
    window.setTimeout(() => this.tone(659.25, 0.12, 'triangle', 0.24), 60);
    window.setTimeout(() => this.tone(783.99, 0.18, 'triangle', 0.24), 120);
  }

  playStumble() {
    this.tone(240, 0.18, 'sawtooth', 0.16, 130);
  }

  playBonk() {
    // Soft cartoon "bonk!" + warm hug chime
    this.tone(320, 0.14, 'sine', 0.3, 150);
    window.setTimeout(() => this.tone(523.25, 0.25, 'sine', 0.2), 140);
    window.setTimeout(() => this.tone(659.25, 0.3, 'sine', 0.2), 230);
  }

  playSticker() {
    this.tone(659.25, 0.11, 'triangle', 0.22);
    window.setTimeout(() => this.tone(880, 0.16, 'triangle', 0.22), 90);
  }
}
