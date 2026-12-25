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
        // Build 1.4s of velvety pink/brown cotton-paper noise once and reuse it.
        const length = Math.floor(this.ctx.sampleRate * 1.4);
        const buffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
        const data = buffer.getChannelData(0);
        let b0 = 0;
        let b1 = 0;
        let b2 = 0;
        for (let i = 0; i < length; i += 1) {
          const white = Math.random() * 2 - 1;
          b0 = 0.998 * b0 + white * 0.025;
          b1 = 0.988 * b1 + white * 0.028;
          b2 = 0.960 * b2 + white * 0.042;
          data[i] = (b0 + b1 + b2 + white * 0.065) * 1.35;
        }
        this.noiseBuffer = buffer;
      }
      return this.ctx;
    } catch {
      return null;
    }
  }

  /** Soft, silky pocket-passport page turn (light, smooth, and quiet) */
  public playPageFlip(direction: 1 | -1 = 1): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.noiseBuffer) return;

    const now = ctx.currentTime;
    const dur = 0.28;

    // 1. Light, silky air-brush sweep tuned to a small pocket-sized sheet (no heavy boom)
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.playbackRate.setValueAtTime(direction > 0 ? 1.18 : 1.08, now);

    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(720, now);

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.setValueAtTime(1.15, now);
    if (direction > 0) {
      bp.frequency.setValueAtTime(1150, now);
      bp.frequency.exponentialRampToValueAtTime(2350, now + 0.11);
      bp.frequency.exponentialRampToValueAtTime(1300, now + dur);
    } else {
      bp.frequency.setValueAtTime(1320, now);
      bp.frequency.exponentialRampToValueAtTime(2050, now + 0.10);
      bp.frequency.exponentialRampToValueAtTime(1120, now + dur);
    }

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(3100, now);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.030, now + 0.055);
    gain.gain.exponentialRampToValueAtTime(0.042, now + 0.11);
    gain.gain.exponentialRampToValueAtTime(0.012, now + 0.20);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    src.connect(hp);
    hp.connect(bp);
    bp.connect(lp);
    lp.connect(gain);
    gain.connect(ctx.destination);
    src.start(now, Math.random() * 0.45, dur + 0.05);

    // 2. Feather-light fingertip edge brush
    const lift = ctx.createBufferSource();
    lift.buffer = this.noiseBuffer;
    const liftBp = ctx.createBiquadFilter();
    liftBp.type = 'bandpass';
    liftBp.frequency.setValueAtTime(2600, now);
    liftBp.Q.setValueAtTime(1.2, now);
    const liftGain = ctx.createGain();
    liftGain.gain.setValueAtTime(0.0001, now);
    liftGain.gain.linearRampToValueAtTime(0.015, now + 0.02);
    liftGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.075);
    lift.connect(liftBp);
    liftBp.connect(liftGain);
    liftGain.connect(ctx.destination);
    lift.start(now, Math.random() * 0.5, 0.09);

    // 3. Barely-audible gentle settle whisper (no heavy bass thud)
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(220, now + 0.21);
    osc.frequency.exponentialRampToValueAtTime(130, now + 0.28);
    const thudGain = ctx.createGain();
    thudGain.gain.setValueAtTime(0.0001, now + 0.20);
    thudGain.gain.linearRampToValueAtTime(0.008, now + 0.225);
    thudGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.295);
    osc.connect(thudGain);
    thudGain.connect(ctx.destination);
    osc.start(now + 0.20);
    osc.stop(now + 0.31);
  }

  /** Soft pocket-sized leather cover open / close foley */
  public playCoverThud(opening = true): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.noiseBuffer) return;

    const now = ctx.currentTime;

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(opening ? 1150 : 920, now);
    lp.frequency.exponentialRampToValueAtTime(480, now + 0.32);

    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.0001, now);
    nGain.gain.linearRampToValueAtTime(0.048, now + 0.07);
    nGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.34);
    src.connect(lp);
    lp.connect(nGain);
    nGain.connect(ctx.destination);
    src.start(now, 0.1, 0.38);

    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(opening ? 148 : 132, now + (opening ? 0.14 : 0.08));
    osc.frequency.exponentialRampToValueAtTime(78, now + (opening ? 0.28 : 0.22));
    const gain = ctx.createGain();
    const t0 = now + (opening ? 0.14 : 0.08);
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.linearRampToValueAtTime(0.032, t0 + 0.018);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.15);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t0);
    osc.stop(t0 + 0.17);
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
