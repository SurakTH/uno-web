export type BgmStyle = 'lofi' | 'arcade' | 'lounge';

const MUTE_KEY = 'uno_sound_muted';
const SFX_VOL_KEY = 'uno_sfx_vol';
const BGM_VOL_KEY = 'uno_bgm_vol';
const BGM_ON_KEY = 'uno_bgm_on';
const BGM_STYLE_KEY = 'uno_bgm_style';

const LOFI_CHORDS: number[][] = [
  [261.63, 329.63, 392.0, 493.88], // Cmaj7
  [220.0, 261.63, 329.63, 392.0],  // Am7
  [174.61, 220.0, 261.63, 329.63], // Fmaj7
  [196.0, 246.94, 293.66, 349.23], // G7
];

const ARCADE_ARPS: number[][] = [
  [261.63, 329.63, 392.0, 523.25], // C major
  [293.66, 349.23, 440.0, 587.33], // Dm
  [246.94, 293.66, 392.0, 493.88], // G/B
  [261.63, 329.63, 392.0, 659.25], // C add E
];

const LOUNGE_CHORDS: number[][] = [
  [220.0, 261.63, 329.63, 440.0],  // Am9 feel
  [196.0, 246.94, 293.66, 392.0],  // G6
  [174.61, 207.65, 261.63, 349.23], // Fm7
  [164.81, 196.0, 246.94, 329.63], // Em7
];

const STYLE_CONFIG: Record<
  BgmStyle,
  { chords: number[][]; intervalMs: number; filterHz: number; oscMain: OscillatorType; oscSub: OscillatorType; noteStep: number; release: number; gain: number }
> = {
  lofi: {
    chords: LOFI_CHORDS,
    intervalMs: 1750,
    filterHz: 920,
    oscMain: 'triangle',
    oscSub: 'sine',
    noteStep: 0.08,
    release: 1.55,
    gain: 0.09,
  },
  arcade: {
    chords: ARCADE_ARPS,
    intervalMs: 1100,
    filterHz: 1850,
    oscMain: 'square',
    oscSub: 'triangle',
    noteStep: 0.14,
    release: 0.48,
    gain: 0.055,
  },
  lounge: {
    chords: LOUNGE_CHORDS,
    intervalMs: 2100,
    filterHz: 720,
    oscMain: 'sine',
    oscSub: 'sine',
    noteStep: 0.11,
    release: 1.9,
    gain: 0.085,
  },
};

function readStoredFloat(key: string, fallback: number): number {
  if (typeof window === 'undefined') return fallback;
  const parsed = Number.parseFloat(localStorage.getItem(key) ?? String(fallback));
  return Number.isFinite(parsed) ? Math.max(0, Math.min(1, parsed)) : fallback;
}

function readStoredStyle(): BgmStyle {
  if (typeof window === 'undefined') return 'lofi';
  const raw = localStorage.getItem(BGM_STYLE_KEY);
  if (raw === 'arcade' || raw === 'lounge' || raw === 'lofi') return raw;
  return 'lofi';
}

class SoundEngine {
  private ctx: AudioContext | null = null;
  private sfxGain: GainNode | null = null;
  private bgmGain: GainNode | null = null;
  private bgmFilter: BiquadFilterNode | null = null;
  private muted = typeof window !== 'undefined' && localStorage.getItem(MUTE_KEY) === 'true';
  private sfxVolume = readStoredFloat(SFX_VOL_KEY, 0.85);
  private bgmVolume = readStoredFloat(BGM_VOL_KEY, 0.25);
  private bgmEnabled = typeof window !== 'undefined' && localStorage.getItem(BGM_ON_KEY) === 'true';
  private bgmStyle: BgmStyle = readStoredStyle();
  private bgmTimer: number | null = null;
  private chordStep = 0;

  constructor() {
    if (typeof window !== 'undefined' && this.bgmEnabled && !this.muted) {
      const unlock = () => {
        if (this.bgmEnabled && !this.muted && this.bgmTimer === null) {
          this.ensureAudio();
          this.syncGains();
          this.startBgmLoop();
        }
        window.removeEventListener('pointerdown', unlock);
        window.removeEventListener('keydown', unlock);
      };
      window.addEventListener('pointerdown', unlock, { passive: true });
      window.addEventListener('keydown', unlock, { passive: true });
    }
  }

  isMuted(): boolean {
    return this.muted;
  }

  setMuted(next: boolean): void {
    this.muted = next;
    localStorage.setItem(MUTE_KEY, String(next));
    if (!next) {
      this.ensureAudio();
    }
    this.syncGains();
    if (next) {
      this.stopBgmLoop();
    } else if (this.bgmEnabled) {
      this.startBgmLoop();
    }
  }

  getSfxVolume(): number {
    return this.sfxVolume;
  }

  setSfxVolume(vol: number): void {
    this.sfxVolume = Math.max(0, Math.min(1, vol));
    localStorage.setItem(SFX_VOL_KEY, String(this.sfxVolume));
    this.syncGains();
  }

  getBgmVolume(): number {
    return this.bgmVolume;
  }

  setBgmVolume(vol: number): void {
    this.bgmVolume = Math.max(0, Math.min(1, vol));
    localStorage.setItem(BGM_VOL_KEY, String(this.bgmVolume));
    this.syncGains();
  }

  isBgmEnabled(): boolean {
    return this.bgmEnabled;
  }

  setBgmEnabled(on: boolean): void {
    this.bgmEnabled = on;
    localStorage.setItem(BGM_ON_KEY, String(on));
    if (on) {
      this.ensureAudio();
    }
    this.syncGains();
    if (on && !this.muted) {
      this.startBgmLoop();
    } else {
      this.stopBgmLoop();
    }
  }

  getBgmStyle(): BgmStyle {
    return this.bgmStyle;
  }

  setBgmStyle(style: BgmStyle): void {
    this.bgmStyle = style;
    localStorage.setItem(BGM_STYLE_KEY, style);
    if (this.bgmFilter && this.ctx) {
      this.bgmFilter.frequency.setTargetAtTime(
        STYLE_CONFIG[style].filterHz,
        this.ctx.currentTime,
        0.05,
      );
    }
    if (this.bgmEnabled && !this.muted) {
      this.stopBgmLoop();
      this.startBgmLoop();
    }
  }

  private syncGains(): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    if (this.sfxGain) {
      this.sfxGain.gain.setTargetAtTime(this.muted ? 0 : this.sfxVolume, now, 0.02);
    }
    if (this.bgmGain) {
      this.bgmGain.gain.setTargetAtTime(
        this.muted || !this.bgmEnabled ? 0 : this.bgmVolume * 0.45,
        now,
        0.04,
      );
    }
  }

  private ensureAudio(): { ctx: AudioContext; sfxOut: GainNode; bgmOut: GainNode } | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const Ctor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return null;
      this.ctx = new Ctor();

      const compressor = this.ctx.createDynamicsCompressor();
      compressor.threshold.setValueAtTime(-14, this.ctx.currentTime);
      compressor.ratio.setValueAtTime(6, this.ctx.currentTime);
      compressor.connect(this.ctx.destination);

      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.setValueAtTime(this.muted ? 0 : this.sfxVolume, this.ctx.currentTime);
      this.sfxGain.connect(compressor);

      this.bgmGain = this.ctx.createGain();
      this.bgmGain.gain.setValueAtTime(
        this.muted || !this.bgmEnabled ? 0 : this.bgmVolume * 0.45,
        this.ctx.currentTime,
      );
      this.bgmGain.connect(compressor);

      this.bgmFilter = this.ctx.createBiquadFilter();
      this.bgmFilter.type = 'lowpass';
      this.bgmFilter.frequency.setValueAtTime(
        STYLE_CONFIG[this.bgmStyle].filterHz,
        this.ctx.currentTime,
      );
      this.bgmFilter.connect(this.bgmGain);
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => undefined);
    }
    return this.sfxGain && this.bgmGain
      ? { ctx: this.ctx, sfxOut: this.sfxGain, bgmOut: this.bgmGain }
      : null;
  }

  private startBgmLoop(): void {
    if (this.bgmTimer !== null || typeof window === 'undefined') return;
    const audio = this.ensureAudio();
    if (!audio) return;

    const cfg = STYLE_CONFIG[this.bgmStyle];
    const tick = () => {
      if (this.muted || !this.bgmEnabled) return;
      if (typeof document !== 'undefined' && document.hidden) return;
      if (!this.ctx || !this.bgmFilter) return;
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume().catch(() => undefined);
        return;
      }
      if (this.ctx.state !== 'running') return;

      const chord = cfg.chords[this.chordStep % cfg.chords.length];
      this.chordStep++;
      const now = this.ctx.currentTime;

      chord.forEach((freq, idx) => {
        if (!this.ctx || !this.bgmFilter) return;
        const startAt = now + idx * cfg.noteStep;
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = idx === 0 ? cfg.oscMain : cfg.oscSub;
        osc.frequency.setValueAtTime(freq, startAt);
        g.gain.setValueAtTime(0.001, startAt);
        g.gain.linearRampToValueAtTime(cfg.gain, startAt + 0.08);
        g.gain.exponentialRampToValueAtTime(0.001, startAt + cfg.release);
        osc.connect(g);
        g.connect(this.bgmFilter);
        osc.start(startAt);
        osc.stop(startAt + cfg.release + 0.05);
      });
    };

    // Assign timer BEFORE calling tick() so there is never re-entrant recursion
    this.bgmTimer = window.setInterval(tick, cfg.intervalMs);
    tick();
  }

  private stopBgmLoop(): void {
    if (this.bgmTimer !== null) {
      clearInterval(this.bgmTimer);
      this.bgmTimer = null;
    }
  }

  private tone(
    freq: number,
    duration: number,
    type: OscillatorType = 'triangle',
    gainVal = 0.24,
    delay = 0,
    endFreq?: number,
  ) {
    if (this.muted) return;
    const audio = this.ensureAudio();
    if (!audio) return;
    const { ctx, sfxOut } = audio;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq) {
      osc.frequency.exponentialRampToValueAtTime(endFreq, now + duration);
    }
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(gainVal, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(sfxOut);
    osc.start(now);
    osc.stop(now + duration + 0.03);
  }

  private cardSnap(delay = 0, pitch = 1400, gainVal = 0.18) {
    if (this.muted) return;
    const audio = this.ensureAudio();
    if (!audio) return;
    const { ctx, sfxOut } = audio;
    const len = Math.floor(ctx.sampleRate * 0.045);
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.35));
    }
    const src = ctx.createBufferSource();
    src.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(pitch, ctx.currentTime + delay);
    filter.Q.setValueAtTime(1.4, ctx.currentTime + delay);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(gainVal, ctx.currentTime + delay);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(sfxOut);
    src.start(ctx.currentTime + delay);
  }

  play(sound: string): void {
    if (this.muted) return;
    switch (sound) {
      case 'play':
        this.cardSnap(0, 1600, 0.22);
        this.tone(440, 0.11, 'triangle', 0.22, 0, 580);
        break;
      case 'combo':
        this.cardSnap(0, 1700, 0.2);
        this.cardSnap(0.07, 1900, 0.2);
        this.tone(523.25, 0.1, 'triangle', 0.24, 0);
        this.tone(659.25, 0.1, 'triangle', 0.24, 0.06);
        this.tone(783.99, 0.16, 'triangle', 0.28, 0.12);
        break;
      case 'jumpIn':
        this.cardSnap(0, 2100, 0.24);
        this.tone(330, 0.12, 'sawtooth', 0.22, 0, 880);
        this.tone(880, 0.18, 'triangle', 0.28, 0.08);
        break;
      case 'chaos':
        this.tone(280, 0.14, 'sawtooth', 0.24, 0, 620);
        this.tone(620, 0.14, 'square', 0.2, 0.1, 460);
        this.tone(920, 0.24, 'triangle', 0.28, 0.2);
        break;
      case 'shuffle':
        [0, 0.05, 0.1, 0.15, 0.2, 0.25].forEach((d, i) => {
          this.cardSnap(d, 1100 + i * 160, 0.18);
        });
        this.tone(340, 0.2, 'triangle', 0.16, 0.05, 520);
        break;
      case 'pause':
        this.tone(523.25, 0.09, 'sine', 0.18, 0);
        this.tone(392.0, 0.14, 'sine', 0.18, 0.08);
        break;
      case 'eliminated':
        this.tone(320, 0.18, 'sawtooth', 0.25, 0, 140);
        this.tone(180, 0.32, 'sawtooth', 0.28, 0.14, 75);
        break;
      case 'sb_airhorn':
        [0, 0.14, 0.28].forEach((d, idx) => {
          const dur = idx === 2 ? 0.36 : 0.1;
          this.tone(392.0, dur, 'sawtooth', 0.22, d);
          this.tone(493.88, dur, 'sawtooth', 0.18, d);
          this.tone(587.33, dur, 'sawtooth', 0.18, d);
        });
        break;
      case 'sb_rimshot':
        this.tone(130, 0.08, 'sine', 0.28, 0, 60);
        this.cardSnap(0.11, 1800, 0.24);
        this.cardSnap(0.24, 3400, 0.28);
        this.tone(180, 0.09, 'triangle', 0.2, 0.24, 90);
        break;
      case 'sb_applause':
        [0, 0.06, 0.13, 0.19, 0.26, 0.33, 0.41, 0.5].forEach((d, i) => {
          this.cardSnap(d, 1300 + (i % 3) * 350, 0.16);
        });
        break;
      case 'sb_dramatic':
        this.tone(196.0, 0.14, 'sawtooth', 0.24, 0);
        this.tone(196.0, 0.14, 'sawtooth', 0.24, 0.16);
        this.tone(155.56, 0.45, 'sawtooth', 0.3, 0.34);
        this.tone(233.08, 0.45, 'triangle', 0.22, 0.34);
        break;
      case 'draw':
        this.cardSnap(0, 950, 0.18);
        this.tone(290, 0.09, 'sine', 0.18, 0.02, 340);
        break;
      case 'deal':
        [0, 0.06, 0.12, 0.18, 0.24].forEach((d, i) => {
          this.cardSnap(d, 1300 + i * 120, 0.15);
          this.tone(380 + i * 75, 0.08, 'triangle', 0.16, d);
        });
        break;
      case 'action':
        this.cardSnap(0, 1600, 0.18);
        this.tone(523.25, 0.13, 'triangle', 0.24, 0);
        this.tone(783.99, 0.18, 'triangle', 0.26, 0.07);
        break;
      case 'penalty':
        this.tone(220, 0.18, 'sawtooth', 0.26, 0, 150);
        this.tone(160, 0.24, 'sawtooth', 0.28, 0.1, 110);
        break;
      case 'uno':
        this.tone(587.33, 0.12, 'square', 0.2, 0);
        this.tone(739.99, 0.12, 'square', 0.2, 0.08);
        this.tone(880, 0.26, 'triangle', 0.32, 0.16);
        break;
      case 'challenge':
        this.tone(440, 0.11, 'triangle', 0.24, 0);
        this.tone(554.37, 0.11, 'triangle', 0.24, 0.08);
        this.tone(659.25, 0.2, 'triangle', 0.28, 0.16);
        break;
      case 'yourTurn':
        this.tone(659.25, 0.14, 'sine', 0.26, 0);
        this.tone(987.77, 0.26, 'triangle', 0.3, 0.09);
        break;
      case 'timerTick':
        this.tone(920, 0.045, 'square', 0.14, 0);
        break;
      case 'emote':
        this.tone(740, 0.08, 'sine', 0.18, 0, 920);
        break;
      case 'nudge':
        this.tone(659.25, 0.12, 'sine', 0.24, 0);
        this.tone(830.61, 0.22, 'triangle', 0.28, 0.1);
        break;
      case 'flip':
        this.cardSnap(0, 1400, 0.2);
        this.tone(330, 0.16, 'triangle', 0.24, 0, 660);
        this.tone(660, 0.22, 'sine', 0.26, 0.1, 440);
        break;
      case 'levelUp':
        [523.25, 659.25, 783.99, 1046.5].forEach((f, i) =>
          this.tone(f, 0.2, 'triangle', 0.24, i * 0.08),
        );
        break;
      case 'victory':
        [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) =>
          this.tone(f, 0.28, 'triangle', 0.28, i * 0.1),
        );
        break;
      default:
        break;
    }
  }
}

export const soundEngine = new SoundEngine();
