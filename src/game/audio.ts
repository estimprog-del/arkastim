import { STORAGE_KEYS } from './constants';
import { readStorage, writeStorage } from '../platform/storage';

export type SfxName =
  | 'ui'
  | 'launch'
  | 'bounce'
  | 'brick'
  | 'break'
  | 'explosion'
  | 'powerup'
  | 'laser'
  | 'lose'
  | 'levelClear'
  | 'gameover'
  | 'life'
  | 'pause';

const BPM = 112;
const STEP = 60 / BPM / 4;
const MUSIC_STEPS = 64;

const CHORDS: number[][] = [
  [220.0, 261.63, 329.63], // Am
  [174.61, 220.0, 261.63], // F
  [130.81, 164.81, 196.0], // C
  [196.0, 246.94, 293.66], // G
];

export class AudioEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private sfxBus: GainNode | null = null;
  private musicBus: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private muted: boolean;
  private musicOn = false;
  private musicTimer: number | null = null;
  private nextNoteTime = 0;
  private musicStep = 0;

  constructor() {
    this.muted = readStorage(STORAGE_KEYS.muted) === '1';
  }

  isMuted(): boolean {
    return this.muted;
  }

  toggleMuted(): boolean {
    this.muted = !this.muted;
    writeStorage(STORAGE_KEYS.muted, this.muted ? '1' : '0');
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(this.muted ? 0 : 0.6, this.ctx.currentTime, 0.02);
    }
    if (this.muted) this.stopMusic();
    else if (this.ctx) void this.ctx.resume().then(() => this.startMusic());
    return this.muted;
  }

  /** Debe llamarse desde un gesto del usuario (click, touch, tecla). */
  unlock(): void {
    if (!this.ctx) this.init();
    const ctx = this.ctx;
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      void ctx.resume().then(() => this.startMusic());
    } else {
      this.startMusic();
    }
  }

  private init(): void {
    const Ctor = window.AudioContext;
    if (!Ctor) return;
    const ctx = new Ctor();
    this.ctx = ctx;

    const master = ctx.createGain();
    master.gain.value = this.muted ? 0 : 0.6;
    master.connect(ctx.destination);
    this.master = master;

    const sfx = ctx.createGain();
    sfx.gain.value = 0.55;
    sfx.connect(master);
    this.sfxBus = sfx;

    const music = ctx.createGain();
    music.gain.value = 0.22;
    music.connect(master);
    this.musicBus = music;

    const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 1), ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    this.noiseBuffer = buffer;
  }

  private tone(
    freq: number,
    options: {
      endFreq?: number;
      type?: OscillatorType;
      duration?: number;
      gain?: number;
      delay?: number;
      attack?: number;
    } = {},
  ): void {
    const ctx = this.ctx;
    const bus = this.sfxBus;
    if (!ctx || !bus) return;
    const duration = options.duration ?? 0.12;
    const gain = options.gain ?? 0.12;
    const delay = options.delay ?? 0;
    const attack = options.attack ?? 0.006;
    const t0 = ctx.currentTime + delay;

    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = options.type ?? 'square';
    osc.frequency.setValueAtTime(Math.max(20, freq), t0);
    if (options.endFreq !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, options.endFreq), t0 + duration);
    }
    env.gain.setValueAtTime(0.0001, t0);
    env.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t0 + attack);
    env.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
    osc.connect(env);
    env.connect(bus);
    osc.start(t0);
    osc.stop(t0 + duration + 0.02);
  }

  private noise(
    options: {
      duration?: number;
      gain?: number;
      filter?: BiquadFilterType;
      freq?: number;
      endFreq?: number;
      delay?: number;
      q?: number;
    } = {},
  ): void {
    const ctx = this.ctx;
    const bus = this.sfxBus;
    const buffer = this.noiseBuffer;
    if (!ctx || !bus || !buffer) return;
    const duration = options.duration ?? 0.2;
    const gain = options.gain ?? 0.12;
    const delay = options.delay ?? 0;
    const t0 = ctx.currentTime + delay;

    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = options.filter ?? 'lowpass';
    filter.frequency.setValueAtTime(options.freq ?? 1200, t0);
    if (options.endFreq !== undefined) {
      filter.frequency.exponentialRampToValueAtTime(Math.max(40, options.endFreq), t0 + duration);
    }
    filter.Q.value = options.q ?? 0.8;
    const env = ctx.createGain();
    env.gain.setValueAtTime(Math.max(0.0002, gain), t0);
    env.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);

    src.connect(filter);
    filter.connect(env);
    env.connect(bus);
    src.start(t0);
    src.stop(t0 + duration + 0.02);
  }

  play(name: SfxName): void {
    if (!this.ctx || this.muted) return;
    switch (name) {
      case 'ui':
        this.tone(640, { type: 'square', duration: 0.05, gain: 0.05, endFreq: 820 });
        break;
      case 'launch':
        this.tone(220, { type: 'triangle', duration: 0.16, gain: 0.1, endFreq: 540 });
        break;
      case 'bounce':
        this.tone(300, { type: 'square', duration: 0.055, gain: 0.08, endFreq: 220 });
        break;
      case 'brick':
        this.tone(560, { type: 'triangle', duration: 0.06, gain: 0.08, endFreq: 720 });
        this.noise({ duration: 0.04, gain: 0.03, filter: 'highpass', freq: 2200 });
        break;
      case 'break':
        this.tone(420, { type: 'square', duration: 0.08, gain: 0.06, endFreq: 260 });
        this.noise({ duration: 0.12, gain: 0.07, filter: 'bandpass', freq: 1600, endFreq: 500, q: 1.2 });
        break;
      case 'explosion':
        this.noise({ duration: 0.42, gain: 0.2, filter: 'lowpass', freq: 1800, endFreq: 120 });
        this.tone(110, { type: 'sawtooth', duration: 0.35, gain: 0.14, endFreq: 38 });
        break;
      case 'powerup':
        [523.25, 659.25, 783.99].forEach((f, i) =>
          this.tone(f, { type: 'sine', duration: 0.13, gain: 0.1, delay: i * 0.065 }),
        );
        break;
      case 'laser':
        this.tone(1400, { type: 'sawtooth', duration: 0.11, gain: 0.07, endFreq: 280 });
        break;
      case 'lose':
        this.tone(320, { type: 'sawtooth', duration: 0.55, gain: 0.13, endFreq: 70 });
        this.noise({ duration: 0.3, gain: 0.05, filter: 'lowpass', freq: 900, endFreq: 120 });
        break;
      case 'levelClear':
        [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) =>
          this.tone(f, { type: 'triangle', duration: 0.28, gain: 0.11, delay: i * 0.1 }),
        );
        break;
      case 'gameover':
        [440, 349.23, 293.66, 220].forEach((f, i) =>
          this.tone(f, { type: 'sawtooth', duration: 0.32, gain: 0.09, delay: i * 0.16 }),
        );
        break;
      case 'life':
        [659.25, 987.77].forEach((f, i) =>
          this.tone(f, { type: 'sine', duration: 0.2, gain: 0.1, delay: i * 0.1 }),
        );
        break;
      case 'pause':
        this.tone(440, { type: 'sine', duration: 0.08, gain: 0.06, endFreq: 330 });
        break;
    }
  }

  startMusic(): void {
    if (this.musicOn || this.muted || !this.ctx || !this.musicBus) return;
    const ctx = this.ctx;
    if (ctx.state !== 'running') return;
    this.musicOn = true;
    this.musicStep = 0;
    this.nextNoteTime = ctx.currentTime + 0.06;
    this.musicTimer = window.setInterval(() => this.scheduleMusic(), 100);
    this.scheduleMusic();
  }

  stopMusic(): void {
    this.musicOn = false;
    if (this.musicTimer !== null) {
      window.clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }

  private scheduleMusic(): void {
    const ctx = this.ctx;
    if (!ctx || !this.musicOn) return;
    while (this.nextNoteTime < ctx.currentTime + 0.3) {
      this.playMusicStep(this.musicStep, this.nextNoteTime);
      this.nextNoteTime += STEP;
      this.musicStep = (this.musicStep + 1) % MUSIC_STEPS;
    }
  }

  private playMusicStep(step: number, time: number): void {
    const ctx = this.ctx;
    const bus = this.musicBus;
    if (!ctx || !bus) return;
    const chordIndex = Math.floor(step / 16) % CHORDS.length;
    const chord = CHORDS[chordIndex] ?? CHORDS[0];
    if (!chord) return;
    const root = chord[0] ?? 220;

    if (step % 4 === 0) {
      this.musicTone(root / 2, time, 0.32, 'triangle', 0.16, 80);
      this.musicTone(90, time, 0.18, 'sine', 0.2, 44);
    }

    const arpIndex = Math.floor(step / 2) % 6;
    const arpNotes = [chord[0] ?? 0, chord[1] ?? 0, chord[2] ?? 0, chord[1] ?? 0, chord[2] ?? 0, (chord[0] ?? 0) * 2];
    const arp = arpNotes[arpIndex];
    if (arp !== undefined && step % 2 === 0) {
      this.musicTone(arp * 2, time, 0.16, 'sine', 0.035, arp * 2);
    }

    if (step % 16 === 0) {
      for (const note of chord) {
        this.musicTone(note, time, 1.9, 'triangle', 0.026, note);
      }
    }

    if (step % 2 === 1) {
      const src = ctx.createBufferSource();
      if (!this.noiseBuffer) return;
      src.buffer = this.noiseBuffer;
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 6500;
      const env = ctx.createGain();
      env.gain.setValueAtTime(0.018, time);
      env.gain.exponentialRampToValueAtTime(0.0001, time + 0.04);
      src.connect(hp);
      hp.connect(env);
      env.connect(bus);
      src.start(time);
      src.stop(time + 0.05);
    }
  }

  private musicTone(
    freq: number,
    time: number,
    duration: number,
    type: OscillatorType,
    gain: number,
    endFreq: number,
  ): void {
    const ctx = this.ctx;
    const bus = this.musicBus;
    if (!ctx || !bus) return;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, freq), time);
    if (endFreq !== freq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), time + duration);
    }
    env.gain.setValueAtTime(0.0001, time);
    env.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), time + 0.02);
    env.gain.exponentialRampToValueAtTime(0.0001, time + duration);
    osc.connect(env);
    env.connect(bus);
    osc.start(time);
    osc.stop(time + duration + 0.03);
  }
}
