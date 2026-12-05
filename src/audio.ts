import { SOUND_KEY } from './config';

/** Tiny procedural SFX: no external audio files, everything is synthesized. */
export class Sfx {
  private ctx: AudioContext | null = null;
  enabled = true;

  constructor() {
    try {
      this.enabled = localStorage.getItem(SOUND_KEY) !== 'off';
    } catch {
      this.enabled = true;
    }
  }

  ensure(): void {
    if (!this.ctx) {
      const Ctor = window.AudioContext || (window as any).webkitAudioContext;
      if (!Ctor) return;
      this.ctx = new Ctor();
    }
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
  }

  toggle(): boolean {
    this.enabled = !this.enabled;
    try {
      localStorage.setItem(SOUND_KEY, this.enabled ? 'on' : 'off');
    } catch {}
    return this.enabled;
  }

  private tone(freq: number, duration: number, type: OscillatorType, volume: number, endFreq?: number, delay = 0): void {
    if (!this.enabled) return;
    this.ensure();
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (endFreq !== undefined) osc.frequency.exponentialRampToValueAtTime(Math.max(1, endFreq), t + duration);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(volume, t + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + duration + 0.05);
  }

  private noise(duration: number, volume: number, cutoff: number, delay = 0): void {
    if (!this.enabled) return;
    this.ensure();
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime + delay;
    const length = Math.floor(ctx.sampleRate * duration);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(cutoff, t);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(volume, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    src.connect(filter).connect(gain).connect(ctx.destination);
    src.start(t);
  }

  ui(): void {
    this.tone(620, 0.05, 'triangle', 0.025, 760);
  }

  start(): void {
    this.tone(320, 0.09, 'triangle', 0.035, 440);
    this.tone(480, 0.11, 'triangle', 0.03, 640, 0.08);
  }

  hop(): void {
    this.tone(260, 0.09, 'sine', 0.045, 430);
    this.noise(0.04, 0.012, 1400);
  }

  bump(): void {
    this.tone(120, 0.07, 'square', 0.02, 85);
  }

  coin(): void {
    this.tone(980, 0.06, 'triangle', 0.03, 1220);
    this.tone(1480, 0.08, 'triangle', 0.022, 1720, 0.045);
  }

  splash(): void {
    this.noise(0.42, 0.055, 1000);
    this.tone(220, 0.25, 'sine', 0.025, 90);
  }

  crash(): void {
    this.noise(0.32, 0.08, 820);
    this.tone(95, 0.28, 'sawtooth', 0.055, 40);
  }

  eagle(): void {
    this.tone(1400, 0.22, 'sawtooth', 0.028, 480);
    this.tone(1100, 0.16, 'square', 0.016, 320, 0.12);
  }

  bell(): void {
    this.tone(1180, 0.32, 'sine', 0.035, 1120);
    this.tone(1570, 0.22, 'sine', 0.018, 1500, 0.02);
  }

  train(): void {
    this.noise(0.55, 0.035, 500);
    this.tone(70, 0.5, 'sawtooth', 0.02, 45);
  }

  buy(): void {
    this.tone(520, 0.08, 'triangle', 0.03, 660);
    this.tone(660, 0.08, 'triangle', 0.03, 830, 0.07);
    this.tone(880, 0.12, 'triangle', 0.03, 1100, 0.14);
  }

  deny(): void {
    this.tone(180, 0.09, 'square', 0.025, 130);
    this.tone(140, 0.12, 'square', 0.02, 95, 0.09);
  }

  record(): void {
    this.tone(660, 0.1, 'triangle', 0.035, 880);
    this.tone(880, 0.1, 'triangle', 0.035, 1100, 0.09);
    this.tone(1320, 0.18, 'triangle', 0.04, 1760, 0.18);
  }
}
