const MUTE_KEY = 'uno_sound_muted';
const SFX_VOL_KEY = 'uno_sfx_vol';
const BGM_VOL_KEY = 'uno_bgm_vol';
const BGM_ON_KEY = 'uno_bgm_on';

const LOFI_CHORDS: number[][] = [
  [261.63, 329.63, 392.0, 493.88], // Cmaj7
  [220.0, 261.63, 329.63, 392.0],  // Am7
  [174.61, 220.0, 261.63, 329.63], // Fmaj7
  [196.0, 246.94, 293.66, 349.23], // G7
];

class SoundEngine {
  private ctx: AudioContext | null = null;
  private sfxGain: GainNode | null = null;
  private bgmGain: GainNode | null = null;
  private muted = localStorage.getItem(MUTE_KEY) === 'true';
  private sfxVolume = Number.parseFloat(localStorage.getItem(SFX_VOL_KEY) ?? '0.85');
  private bgmVolume = Number.parseFloat(localStorage.getItem(BGM_VOL_KEY) ?? '0.25');
  private bgmEnabled = localStorage.getItem(BGM_ON_KEY) === 'true';
  private bgmTimer: number | null = null;
  private chordStep = 0;

  isMuted(): boolean {
    return this.muted;
  }

  setMuted(next: boolean): void {
    this.muted = next;
    localStorage.setItem(MUTE_KEY, String(next));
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
    if (on && !this.muted) {
      this.ensureAudio();
      this.startBgmLoop();
    } else {
      this.stopBgmLoop();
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
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    if (this.bgmEnabled && !this.muted && this.bgmTimer === null) {
      this.startBgmLoop();
    }
    return this.sfxGain && this.bgmGain
      ? { ctx: this.ctx, sfxOut: this.sfxGain, bgmOut: this.bgmGain }
      : null;
  }

  private startBgmLoop(): void {
    if (this.bgmTimer !== null || typeof window === 'undefined') return;
    const tick = () => {
      if (this.muted || !this.bgmEnabled) return;
      const audio = this.ensureAudio();
      if (!audio) return;
      const { ctx, bgmOut } = audio;
      const chord = LOFI_CHORDS[this.chordStep % LOFI_CHORDS.length];
      this.chordStep++;
      const now = ctx.currentTime;

      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(900, now);
      lp.connect(bgmOut);

      chord.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = idx === 0 ? 'triangle' : 'sine';
        osc.frequency.setValueAtTime(freq, now + idx * 0.08);
        g.gain.setValueAtTime(0.001, now + idx * 0.08);
        g.gain.linearRampToValueAtTime(0.09, now + idx * 0.08 + 0.12);
        g.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.08 + 1.55);
        osc.connect(g);
        g.connect(lp);
        osc.start(now + idx * 0.08);
        osc.stop(now + idx * 0.08 + 1.6);
      });
    };

    tick();
    this.bgmTimer = window.setInterval(tick, 1750);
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
