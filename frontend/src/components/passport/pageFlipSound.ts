/**
 * Procedural Web Audio Foley for the Sadhya Study Passport Diary.
 * Zero external MP3s, zero network latency, crisp synthesized realism:
 *   - `playPageFlip(direction)` : layered filtered paper rustle + lift crackle + soft settle tick
 *   - `playCoverThud(opening)`  : heavier leather hinge whoosh + low table thud
 *   - `playInkStamp()`          : crisp rubber immigration stamp THUD
 */

class PassportAudioEngine {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private muted = false;

  constructor() {
    if (typeof window !== 'undefined') {
      try {
        this.muted = window.localStorage.getItem('sadhya_passport_muted') === '1';
      } catch {
        this.muted = false;
      }
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(val: boolean): void {
    this.muted = val;
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem('sadhya_passport_muted', val ? '1' : '0');
      } catch {
        // ignore storage errors
      }
    }
  }

  public toggleMute(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  private ensureContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    try {
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return null;
        this.ctx = new AudioCtx();
      }
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      if (!this.noiseBuffer) {
        // Build 1.2s of soft pink-ish paper noise once and reuse it.
        const length = Math.floor(this.ctx.sampleRate * 1.2);
        const buffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
        const data = buffer.getChannelData(0);
        let b0 = 0;
        let b1 = 0;
        let b2 = 0;
        for (let i = 0; i < length; i += 1) {
          const white = Math.random() * 2 - 1;
          b0 = 0.997 * b0 + white * 0.029;
          b1 = 0.985 * b1 + white * 0.032;
          b2 = 0.950 * b2 + white * 0.048;
          data[i] = (b0 + b1 + b2 + white * 0.18) * 1.5;
        }
        this.noiseBuffer = buffer;
      }
      return this.ctx;
    } catch {
      return null;
    }
  }

  /** Realistic crisp cotton-paper page turn */
  public playPageFlip(direction: 1 | -1 = 1): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.noiseBuffer) return;

    const now = ctx.currentTime;
    const dur = 0.34;

    // 1. Primary sweeping paper whoosh
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.playbackRate.setValueAtTime(direction > 0 ? 1.02 : 0.94, now);

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.setValueAtTime(1.4, now);
    if (direction > 0) {
      bp.frequency.setValueAtTime(750, now);
      bp.frequency.exponentialRampToValueAtTime(2550, now + 0.13);
      bp.frequency.exponentialRampToValueAtTime(920, now + dur);
    } else {
      bp.frequency.setValueAtTime(1050, now);
      bp.frequency.exponentialRampToValueAtTime(2200, now + 0.11);
      bp.frequency.exponentialRampToValueAtTime(680, now + dur);
    }

    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(340, now);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.24, now + 0.045);
    gain.gain.exponentialRampToValueAtTime(0.11, now + 0.16);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    src.connect(hp);
    hp.connect(bp);
    bp.connect(gain);
    gain.connect(ctx.destination);
    src.start(now, Math.random() * 0.4, dur + 0.05);

    // 2. Crisp finger-lift crackle transient at start
    const lift = ctx.createBufferSource();
    lift.buffer = this.noiseBuffer;
    const liftBp = ctx.createBiquadFilter();
    liftBp.type = 'bandpass';
    liftBp.frequency.setValueAtTime(3400, now);
    liftBp.Q.setValueAtTime(2.6, now);
    const liftGain = ctx.createGain();
    liftGain.gain.setValueAtTime(0.0001, now);
    liftGain.gain.linearRampToValueAtTime(0.14, now + 0.014);
    liftGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.055);
    lift.connect(liftBp);
    liftBp.connect(liftGain);
    liftGain.connect(ctx.destination);
    lift.start(now, Math.random() * 0.5, 0.07);

    // 3. Soft paper settle thud as page lands flat
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(165, now + 0.25);
    osc.frequency.exponentialRampToValueAtTime(68, now + 0.33);
    const thudGain = ctx.createGain();
    thudGain.gain.setValueAtTime(0.0001, now + 0.24);
    thudGain.gain.linearRampToValueAtTime(0.045, now + 0.26);
    thudGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.35);
    osc.connect(thudGain);
    thudGain.connect(ctx.destination);
    osc.start(now + 0.24);
    osc.stop(now + 0.36);
  }

  /** Heavier leather cover open / close foley */
  public playCoverThud(opening = true): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.noiseBuffer) return;

    const now = ctx.currentTime;

    // Leather friction sweep
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(opening ? 1300 : 950, now);
    lp.frequency.exponentialRampToValueAtTime(380, now + 0.38);

    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.0001, now);
    nGain.gain.linearRampToValueAtTime(0.22, now + 0.06);
    nGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.42);
    src.connect(lp);
    lp.connect(nGain);
    nGain.connect(ctx.destination);
    src.start(now, 0.1, 0.45);

    // Warm desk thump
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(opening ? 128 : 108, now + (opening ? 0.18 : 0.08));
    osc.frequency.exponentialRampToValueAtTime(48, now + (opening ? 0.34 : 0.26));
    const gain = ctx.createGain();
    const t0 = now + (opening ? 0.18 : 0.08);
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.linearRampToValueAtTime(0.14, t0 + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.18);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t0);
    osc.stop(t0 + 0.2);
  }

  /** Realistic wooden-handle rubber ink-stamp THUD */
  public playInkStamp(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.noiseBuffer) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(175, now);
    osc.frequency.exponentialRampToValueAtTime(44, now + 0.11);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.32, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.16);

    const snap = ctx.createBufferSource();
    snap.buffer = this.noiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1450, now);
    bp.Q.setValueAtTime(1.1, now);
    const sGain = ctx.createGain();
    sGain.gain.setValueAtTime(0.0001, now);
    sGain.gain.linearRampToValueAtTime(0.22, now + 0.005);
    sGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.045);
    snap.connect(bp);
    bp.connect(sGain);
    sGain.connect(ctx.destination);
    snap.start(now, 0.2, 0.06);
  }
}

export const passportAudio = new PassportAudioEngine();
