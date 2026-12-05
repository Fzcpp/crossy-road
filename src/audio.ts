import { SOUND_KEY } from './config';

/** Tiny procedural SFX: no external audio files, everything is synthesized. */
export class Sfx {
  private ctx: AudioContext | null = null;
  private ambientSource: AudioBufferSourceNode | null = null;
  private ambientGain: GainNode | null = null;
  private ambientWanted = false;
  private masterVolume = 1;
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

  setVolume(value: number): number {
    this.masterVolume = Math.max(0, Math.min(1, value));
    if (this.ambientGain && this.ctx) {
      this.ambientGain.gain.cancelScheduledValues(this.ctx.currentTime);
      this.ambientGain.gain.setTargetAtTime(
        Math.max(0.0001, 0.006 * this.masterVolume),
        this.ctx.currentTime,
        0.05,
      );
    }
    return this.masterVolume;
  }

  get volume(): number {
    return this.masterVolume;
  }

  get audioState(): string {
    return this.ctx?.state ?? 'not-started';
  }

  toggle(): boolean {
    this.enabled = !this.enabled;
    try {
      localStorage.setItem(SOUND_KEY, this.enabled ? 'on' : 'off');
    } catch {}
    if (!this.enabled) {
      const wanted = this.ambientWanted;
      this.stopAmbient();
      this.ambientWanted = wanted;
    } else if (this.ambientWanted) {
      this.startAmbient();
    }
    return this.enabled;
  }

  /** Soft looping wind bed. Only runs during an active run. */
  startAmbient(): void {
    this.ambientWanted = true;
    if (!this.enabled) return;
    this.ensure();
    const ctx = this.ctx;
    if (!ctx || this.ambientSource) return;
    const length = Math.floor(ctx.sampleRate * 2.2);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let previous = 0;
    for (let i = 0; i < length; i++) {
      previous = previous * 0.96 + (Math.random() * 2 - 1) * 0.08;
      data[i] = previous;
    }
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(360, ctx.currentTime);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, ctx.currentTime);
    gain.gain.linearRampToValueAtTime(Math.max(0.0001, 0.006 * this.masterVolume), ctx.currentTime + 1.2);
    source.connect(filter).connect(gain).connect(ctx.destination);
    source.start();
    this.ambientSource = source;
    this.ambientGain = gain;
  }

  stopAmbient(): void {
    this.ambientWanted = false;
    const ctx = this.ctx;
    if (!ctx || !this.ambientSource || !this.ambientGain) return;
    const source = this.ambientSource;
    const gain = this.ambientGain;
    this.ambientSource = null;
    this.ambientGain = null;
    gain.gain.cancelScheduledValues(ctx.currentTime);
    gain.gain.setValueAtTime(Math.max(0.0001, gain.gain.value), ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.22);
    window.setTimeout(() => {
      try {
        source.stop();
        source.disconnect();
        gain.disconnect();
      } catch {}
    }, 280);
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
    const level = Math.max(0.0001, volume * this.masterVolume);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(level, t + 0.012);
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
    gain.gain.setValueAtTime(Math.max(0.0001, volume * this.masterVolume), t);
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

  hop(charged = 0): void {
    const lift = 1 + Math.max(0, Math.min(1, charged)) * 0.22;
    this.tone(260 * lift, 0.09, 'sine', 0.045, 430 * lift);
    this.noise(0.04, 0.012, 1400);
  }

  characterHop(id: string, charged = 0): void {
    const lift = 1 + Math.max(0, Math.min(1, charged)) * 0.18;
    switch (id) {
      case 'frog':
        this.tone(180 * lift, 0.06, 'square', 0.032, 120 * lift);
        this.tone(150 * lift, 0.07, 'square', 0.025, 95 * lift, 0.055);
        break;
      case 'penguin':
        this.tone(360 * lift, 0.09, 'triangle', 0.04, 270 * lift);
        this.noise(0.05, 0.012, 900);
        break;
      case 'cat':
        this.tone(680 * lift, 0.12, 'sine', 0.035, 940 * lift);
        break;
      case 'dog':
        this.tone(430 * lift, 0.06, 'square', 0.03, 250 * lift);
        this.tone(360 * lift, 0.07, 'square', 0.025, 210 * lift, 0.06);
        break;
      case 'robot':
        this.tone(860 * lift, 0.07, 'square', 0.025, 1180 * lift);
        this.tone(1180 * lift, 0.05, 'square', 0.018, 1320 * lift, 0.06);
        break;
      case 'dino':
        this.tone(170 * lift, 0.11, 'sawtooth', 0.038, 90 * lift);
        break;
      case 'unicorn':
        this.tone(980 * lift, 0.07, 'triangle', 0.03, 1380 * lift);
        this.tone(1480 * lift, 0.09, 'sine', 0.02, 1800 * lift, 0.05);
        break;
      default:
        this.tone(560 * lift, 0.07, 'triangle', 0.038, 780 * lift);
        this.noise(0.035, 0.01, 1500);
    }
  }

  chargeStart(): void {
    this.tone(180, 0.18, 'sine', 0.018, 260);
  }

  chargeFull(): void {
    this.tone(880, 0.1, 'triangle', 0.025, 1140);
    this.tone(1320, 0.1, 'sine', 0.016, 1500, 0.06);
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

  trainRumble(): void {
    this.noise(0.7, 0.045, 420);
    this.tone(62, 0.65, 'sawtooth', 0.028, 38);
    this.tone(92, 0.4, 'square', 0.012, 60, 0.08);
  }

  milestone(): void {
    this.tone(740, 0.08, 'triangle', 0.025, 980);
    this.tone(1120, 0.1, 'triangle', 0.02, 1340, 0.07);
  }

  theme(): void {
    this.tone(392, 0.18, 'sine', 0.02, 494);
    this.tone(587, 0.22, 'sine', 0.018, 660, 0.16);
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
