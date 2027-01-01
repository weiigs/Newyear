const FIREWORK_CHIME_HZ = [
  523.25, // C5
  587.33, // D5
  659.25, // E5
  698.46, // F5
  783.99, // G5
  880.0,  // A5
  1046.5, // C6
];

// Exact frequencies in F Major (crystalline celesta register C5–C6)
const N = {
  // Warm bass accompaniment
  G2: 98.0,
  A2: 110.0,
  Bb2: 116.54,
  C3: 130.81,
  D3: 146.83,
  F3: 174.61,
  // Melody celesta bells
  C5: 523.25,
  D5: 587.33,
  E5: 659.25,
  F5: 698.46,
  G5: 783.99,
  A5: 880.0,
  Bb5: 932.33,
  C6: 1046.5,
} as const;

interface MusicNote {
  melody: number | null;
  bass?: number;
  eighthUnits: number; // 1 = eighth, 2 = quarter, 4 = half
}

// "We Wish You a Merry Christmas" (Traditional, Public Domain) in F Major, 3/4 waltz
const MERRY_CHRISTMAS_SCORE: MusicNote[] = [
  // Pickup: "We"
  { melody: N.C5, eighthUnits: 2 },
  // Bar 1: "wish you a Mer-ry"
  { melody: N.F5, bass: N.F3, eighthUnits: 2 },
  { melody: N.F5, eighthUnits: 1 },
  { melody: N.G5, eighthUnits: 1 },
  { melody: N.F5, eighthUnits: 1 },
  { melody: N.E5, eighthUnits: 1 },
  // Bar 2: "Christ-mas, We"
  { melody: N.D5, bass: N.Bb2, eighthUnits: 2 },
  { melody: N.D5, eighthUnits: 2 },
  { melody: N.D5, eighthUnits: 2 },
  // Bar 3: "wish you a Mer-ry"
  { melody: N.G5, bass: N.G2, eighthUnits: 2 },
  { melody: N.G5, eighthUnits: 1 },
  { melody: N.A5, eighthUnits: 1 },
  { melody: N.G5, eighthUnits: 1 },
  { melody: N.F5, eighthUnits: 1 },
  // Bar 4: "Christ-mas, We"
  { melody: N.E5, bass: N.C3, eighthUnits: 2 },
  { melody: N.C5, eighthUnits: 2 },
  { melody: N.C5, eighthUnits: 2 },
  // Bar 5: "wish you a Mer-ry"
  { melody: N.A5, bass: N.A2, eighthUnits: 2 },
  { melody: N.A5, eighthUnits: 1 },
  { melody: N.Bb5, eighthUnits: 1 },
  { melody: N.A5, eighthUnits: 1 },
  { melody: N.G5, eighthUnits: 1 },
  // Bar 6: "Christ-mas, and a"
  { melody: N.F5, bass: N.D3, eighthUnits: 2 },
  { melody: N.D5, eighthUnits: 2 },
  { melody: N.C5, eighthUnits: 1 },
  { melody: N.C5, eighthUnits: 1 },
  // Bar 7: "Hap-py New"
  { melody: N.D5, bass: N.Bb2, eighthUnits: 2 },
  { melody: N.G5, bass: N.G2, eighthUnits: 2 },
  { melody: N.E5, bass: N.C3, eighthUnits: 2 },
  // Bar 8: "Year!" + pickup "Good"
  { melody: N.F5, bass: N.F3, eighthUnits: 4 },
  { melody: N.C5, eighthUnits: 2 },
  // Bar 9: "ti-dings we"
  { melody: N.F5, bass: N.F3, eighthUnits: 2 },
  { melody: N.F5, eighthUnits: 2 },
  { melody: N.F5, eighthUnits: 2 },
  // Bar 10: "bring, to"
  { melody: N.E5, bass: N.C3, eighthUnits: 4 },
  { melody: N.E5, eighthUnits: 2 },
  // Bar 11: "you and your"
  { melody: N.F5, bass: N.D3, eighthUnits: 2 },
  { melody: N.E5, eighthUnits: 2 },
  { melody: N.D5, eighthUnits: 2 },
  // Bar 12: "kin; Good"
  { melody: N.C5, bass: N.C3, eighthUnits: 4 },
  { melody: N.G5, eighthUnits: 2 },
  // Bar 13: "ti-dings for"
  { melody: N.A5, bass: N.F3, eighthUnits: 2 },
  { melody: N.G5, eighthUnits: 2 },
  { melody: N.F5, eighthUnits: 2 },
  // Bar 14: "Christ-mas, and a"
  { melody: N.C6, bass: N.C3, eighthUnits: 2 },
  { melody: N.C5, eighthUnits: 2 },
  { melody: N.C5, eighthUnits: 1 },
  { melody: N.C5, eighthUnits: 1 },
  // Bar 15: "Hap-py New"
  { melody: N.D5, bass: N.Bb2, eighthUnits: 2 },
  { melody: N.G5, bass: N.G2, eighthUnits: 2 },
  { melody: N.E5, bass: N.C3, eighthUnits: 2 },
  // Bar 16: "Year!" + gentle pause before looping
  { melody: N.F5, bass: N.F3, eighthUnits: 4 },
  { melody: null, eighthUnits: 4 },
];

const EIGHTH_MS = 235;

export class WinterAudioEngine {
  private ctx: AudioContext | null = null;
  private enabled = false;
  private noteIndex = 0;
  private scoreIndex = 0;
  private stepTimer: number | null = null;

  public isEnabled(): boolean {
    return this.enabled;
  }

  public setEnabled(next: boolean): boolean {
    this.enabled = next;
    if (next) {
      this.ensureContext();
      this.startMusic();
    } else {
      this.stopMusic();
    }
    return this.enabled;
  }

  public startMusic(): void {
    if (!this.enabled || typeof window === 'undefined') return;
    if (this.stepTimer !== null) return;

    this.ensureContext();
    this.scoreIndex = 0;
    this.scheduleNextNote();
  }

  public stopMusic(): void {
    if (this.stepTimer !== null && typeof window !== 'undefined') {
      window.clearTimeout(this.stepTimer);
      this.stepTimer = null;
    }
  }

  public dispose(): void {
    this.stopMusic();
    this.enabled = false;
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }

  private scheduleNextNote(): void {
    if (!this.enabled || typeof window === 'undefined') {
      this.stepTimer = null;
      return;
    }

    const item = MERRY_CHRISTMAS_SCORE[this.scoreIndex % MERRY_CHRISTMAS_SCORE.length];
    this.scoreIndex += 1;

    const noteDurationSec = (item.eighthUnits * EIGHTH_MS) / 1000;

    if (item.bass) {
      this.playWarmPadNote(item.bass, 0.036, Math.max(1.25, noteDurationSec * 2.1));
    }
    if (item.melody) {
      const volume = item.bass ? 0.062 : 0.044;
      this.playBellTone(item.melody, volume, Math.max(0.58, noteDurationSec * 1.45));
    }

    this.stepTimer = window.setTimeout(() => {
      this.scheduleNextNote();
    }, item.eighthUnits * EIGHTH_MS);
  }

  private ensureContext(): AudioContext | null {
    try {
      if (!this.ctx && typeof window !== 'undefined') {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext })
            .webkitAudioContext;
        if (AudioCtx) {
          this.ctx = new AudioCtx();
        }
      }
      if (this.ctx && this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return this.ctx;
    } catch {
      return null;
    }
  }

  private playBellTone(freq: number, volume: number, durationSec: number): void {
    try {
      const ctx = this.ensureContext();
      if (!ctx) return;

      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const harmonic = ctx.createOscillator();
      const shimmer = ctx.createOscillator();
      const gain = ctx.createGain();
      const harmGain = ctx.createGain();
      const shimmerGain = ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now);

      harmonic.type = 'triangle';
      harmonic.frequency.setValueAtTime(freq * 2, now);

      shimmer.type = 'sine';
      shimmer.frequency.setValueAtTime(freq * 3, now);

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(volume, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

      harmGain.gain.setValueAtTime(0.22, now);
      shimmerGain.gain.setValueAtTime(0.055, now);

      osc.connect(gain);
      harmonic.connect(harmGain);
      harmGain.connect(gain);
      shimmer.connect(shimmerGain);
      shimmerGain.connect(gain);
      gain.connect(ctx.destination);

      osc.start(now);
      harmonic.start(now);
      shimmer.start(now);
      osc.stop(now + durationSec + 0.04);
      harmonic.stop(now + durationSec + 0.04);
      shimmer.stop(now + durationSec + 0.04);
    } catch {
      // Gracefully ignore blocked Web Audio
    }
  }

  private playWarmPadNote(freq: number, volume: number, durationSec: number): void {
    try {
      const ctx = this.ensureContext();
      if (!ctx) return;

      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const fifth = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now);

      fifth.type = 'triangle';
      fifth.frequency.setValueAtTime(freq * 1.5, now);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(420, now);

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(volume, now + 0.16);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

      osc.connect(filter);
      fifth.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);

      osc.start(now);
      fifth.start(now);
      osc.stop(now + durationSec + 0.05);
      fifth.stop(now + durationSec + 0.05);
    } catch {
      // Gracefully ignore blocked Web Audio
    }
  }

  public playChime(volume = 0.075): void {
    if (!this.enabled) return;
    const freq = FIREWORK_CHIME_HZ[this.noteIndex % FIREWORK_CHIME_HZ.length];
    this.noteIndex += 1;
    this.playBellTone(freq, volume, 0.72);
  }

  public playFireworkBurst(): void {
    if (!this.enabled) return;
    try {
      const ctx = this.ensureContext();
      if (!ctx) return;

      const now = ctx.currentTime;
      const bufferSize = Math.floor(ctx.sampleRate * 0.28);
      const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i += 1) {
        data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.28));
      }

      const noise = ctx.createBufferSource();
      noise.buffer = buffer;

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1400, now);
      filter.Q.setValueAtTime(1.1, now);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.075, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.26);

      noise.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      noise.start(now);

      this.playChime(0.055);
    } catch {
      // Ignore Web Audio failures
    }
  }

  public playClick(): void {
    if (!this.enabled) return;
    try {
      const ctx = this.ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(860, now);
      osc.frequency.exponentialRampToValueAtTime(320, now + 0.03);
      gain.gain.setValueAtTime(0.02, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.035);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.04);
    } catch {
      // Ignore Web Audio failures
    }
  }
}
