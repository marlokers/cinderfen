export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.noiseBuffer = null;
  }

  unlock() {
    if (this.muted) return;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.noiseBuffer = this.createNoiseBuffer(this.ctx);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  toggleMute() {
    this.muted = !this.muted;
    return this.muted;
  }

  createNoiseBuffer(ctx) {
    const length = Math.floor(ctx.sampleRate * 0.45);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  playTone(freq, endFreq, duration, type = 'triangle', volume = 0.12) {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.01);
  }

  playNoise(duration, cutoff = 900, volume = 0.1) {
    if (this.muted || !this.ctx || !this.noiseBuffer || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(cutoff, now);
    filter.Q.setValueAtTime(1.4, now);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    src.start(now);
    src.stop(now + duration + 0.01);
  }

  playChop() {
    this.playTone(155, 62, 0.09, 'triangle', 0.15);
    this.playNoise(0.07, 620, 0.1);
  }

  playMine() {
    this.playTone(540, 310, 0.08, 'square', 0.07);
    this.playNoise(0.06, 2200, 0.09);
  }

  playForage() {
    this.playTone(390, 560, 0.08, 'sine', 0.09);
  }

  playPickup() {
    this.playTone(520, 780, 0.09, 'sine', 0.08);
  }

  playSwing(hasSpear) {
    this.playNoise(0.08, hasSpear ? 1500 : 950, 0.09);
    this.playTone(hasSpear ? 290 : 210, 110, 0.08, 'sine', 0.06);
  }

  playHit() {
    this.playTone(170, 58, 0.11, 'sawtooth', 0.12);
    this.playNoise(0.08, 700, 0.11);
  }

  playHurt() {
    this.playTone(135, 52, 0.18, 'sawtooth', 0.16);
  }

  playBuild() {
    this.playTone(220, 330, 0.1, 'triangle', 0.12);
    this.playNoise(0.09, 850, 0.08);
  }

  playIgnite() {
    this.playNoise(0.24, 520, 0.13);
    this.playTone(240, 480, 0.18, 'sine', 0.08);
  }

  playEat() {
    this.playTone(310, 440, 0.09, 'triangle', 0.09);
    this.playNoise(0.06, 1300, 0.07);
  }

  playDuskHorn() {
    this.playTone(146.8, 138.6, 0.72, 'sawtooth', 0.07);
    this.playTone(220, 207.6, 0.68, 'triangle', 0.05);
  }

  playDawnChime() {
    this.playTone(440, 659.2, 0.35, 'sine', 0.08);
  }
}
