const MUTE_KEY = 'uno_sound_muted';

class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private muted = localStorage.getItem(MUTE_KEY) === 'true';

  isMuted(): boolean {
    return this.muted;
  }

  setMuted(next: boolean): void {
    this.muted = next;
    localStorage.setItem(MUTE_KEY, String(next));
  }

  private ensureAudio(): { ctx: AudioContext; out: GainNode } | null {
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const Ctor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return null;
      this.ctx = new Ctor();
      const compressor = this.ctx.createDynamicsCompressor();
      compressor.threshold.setValueAtTime(-14, this.ctx.currentTime);
      compressor.ratio.setValueAtTime(6, this.ctx.currentTime);
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.setValueAtTime(0.85, this.ctx.currentTime);
      this.masterGain.connect(compressor);
      compressor.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.masterGain ? { ctx: this.ctx, out: this.masterGain } : null;
  }

  private tone(
    freq: number,
    duration: number,
    type: OscillatorType = 'triangle',
    gainVal = 0.24,
    delay = 0,
    endFreq?: number,
  ) {
    const audio = this.ensureAudio();
    if (!audio) return;
    const { ctx, out } = audio;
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
    gain.connect(out);
    osc.start(now);
    osc.stop(now + duration + 0.03);
  }

  private cardSnap(delay = 0, pitch = 1400, gainVal = 0.16) {
    const audio = this.ensureAudio();
    if (!audio) return;
    const { ctx, out } = audio;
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
    gain.connect(out);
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
