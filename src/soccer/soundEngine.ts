export class SoccerSoundEngine {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private ambienceSource: AudioBufferSourceNode | null = null;
  private ambienceGain: GainNode | null = null;
  private narratorAudioEl: HTMLAudioElement | null = null;
  private muted = false;

  private ensureContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    if (!this.noiseBuffer && this.ctx) {
      const sampleRate = this.ctx.sampleRate;
      const length = sampleRate * 2.5;
      const buffer = this.ctx.createBuffer(1, length, sampleRate);
      const data = buffer.getChannelData(0);
      let b0 = 0;
      let b1 = 0;
      let b2 = 0;
      for (let i = 0; i < length; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.99765 * b0 + white * 0.099046;
        b1 = 0.963 * b1 + white * 0.2965164;
        b2 = 0.57 * b2 + white * 1.0526913;
        data[i] = (b0 + b1 + b2 + white * 0.1848) * 0.14;
      }
      this.noiseBuffer = buffer;
    }
    return this.ctx;
  }

  public setMuted(muted: boolean) {
    this.muted = muted;
    if (this.ambienceGain && this.ctx) {
      this.ambienceGain.gain.setTargetAtTime(muted ? 0 : 0.048, this.ctx.currentTime, 0.1);
    }
    if (muted) {
      this.stopNarratorAudio();
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public resume() {
    this.ensureContext();
  }

  public startCrowdAmbience(intensity01 = 0.55) {
    const ctx = this.ensureContext();
    if (!ctx || !this.noiseBuffer) return;

    if (this.ambienceSource && this.ambienceGain) {
      this.ambienceGain.gain.setTargetAtTime(
        this.muted ? 0 : 0.032 + intensity01 * 0.036,
        ctx.currentTime,
        0.3
      );
      return;
    }

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 460;
    filter.Q.value = 0.52;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, ctx.currentTime);
    gain.gain.linearRampToValueAtTime(
      this.muted ? 0 : 0.032 + intensity01 * 0.036,
      ctx.currentTime + 0.8
    );

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(ctx.currentTime);

    this.ambienceSource = src;
    this.ambienceGain = gain;
  }

  public stopCrowdAmbience() {
    if (this.ambienceSource) {
      try {
        this.ambienceSource.stop();
        this.ambienceSource.disconnect();
      } catch {
        // Ignore already stopped
      }
      this.ambienceSource = null;
    }
    if (this.ambienceGain) {
      this.ambienceGain.disconnect();
      this.ambienceGain = null;
    }
  }

  public playPreMatchAnthemSwell() {
    const ctx = this.ensureContext();
    if (!ctx || !this.noiseBuffer) return;
    this.startCrowdAmbience(0.85);

    const now = ctx.currentTime;
    // Ceremonial stadium drum hits + crowd wave swell
    for (let i = 0; i < 4; i++) {
      const hitT = now + i * 0.48;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(98 - i * 4, hitT);
      osc.frequency.exponentialRampToValueAtTime(36, hitT + 0.24);
      g.gain.setValueAtTime(0.22, hitT);
      g.gain.exponentialRampToValueAtTime(0.001, hitT + 0.28);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(hitT);
      osc.stop(hitT + 0.30);
    }

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(520, now);
    filter.frequency.linearRampToValueAtTime(980, now + 1.8);
    filter.Q.value = 0.65;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.16, now + 0.6);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 2.4);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(now, 0, 2.4);
  }

  public playGeminiNarratorAudio(base64Wav: string | null | undefined, fallbackText?: string) {
    if (this.muted || typeof window === 'undefined') return;
    this.stopNarratorAudio();

    if (base64Wav) {
      try {
        const audio = new Audio(`data:audio/wav;base64,${base64Wav}`);
        audio.volume = 0.92;
        if (this.ambienceGain && this.ctx) {
          this.ambienceGain.gain.setTargetAtTime(0.025, this.ctx.currentTime, 0.2);
        }
        audio.onended = () => {
          if (this.ambienceGain && this.ctx && !this.muted) {
            this.ambienceGain.gain.setTargetAtTime(0.052, this.ctx.currentTime, 0.4);
          }
        };
        this.narratorAudioEl = audio;
        audio.play().catch(() => {});
        return;
      } catch {
        // Fallback below if browser blocks audio decode
      }
    }

    if (fallbackText && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(fallbackText);
        utter.rate = 1.04;
        utter.pitch = 0.96;
        utter.volume = 0.88;
        window.speechSynthesis.speak(utter);
      } catch {
        // Optional speech synthesis
      }
    }
  }

  public stopNarratorAudio() {
    if (this.narratorAudioEl) {
      this.narratorAudioEl.pause();
      this.narratorAudioEl.src = '';
      this.narratorAudioEl = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  }

  public playKick(power01: number, isShot: boolean, isHyper = false) {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const clamped = Math.max(0.15, Math.min(1, power01));

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = isHyper ? 'sawtooth' : 'triangle';
    const startFreq = isHyper ? 230 : isShot ? 165 + clamped * 65 : 135 + clamped * 35;
    osc.frequency.setValueAtTime(startFreq, now);
    osc.frequency.exponentialRampToValueAtTime(isHyper ? 34 : 42, now + (isShot ? 0.16 : 0.09));

    gain.gain.setValueAtTime((isHyper ? 0.42 : isShot ? 0.34 : 0.22) * clamped, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + (isHyper ? 0.22 : isShot ? 0.16 : 0.10));

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.23);

    if (this.noiseBuffer) {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(isHyper ? 2100 : isShot ? 1450 : 950, now);
      filter.Q.value = 1.5;

      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime((isHyper ? 0.32 : isShot ? 0.22 : 0.12) * clamped, now);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);

      src.connect(filter);
      filter.connect(nGain);
      nGain.connect(ctx.destination);
      src.start(now, Math.random() * 1.2, 0.09);
    }
  }

  public playSkillFeint() {
    const ctx = this.ensureContext();
    if (!ctx || !this.noiseBuffer) return;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(600, now);
    filter.frequency.exponentialRampToValueAtTime(2200, now + 0.14);
    filter.Q.value = 2.4;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(now, 0.1, 0.17);
  }

  public playTackle() {
    const ctx = this.ensureContext();
    if (!ctx || !this.noiseBuffer) return;

    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(750, now);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.16, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(now, 0.2, 0.16);
  }

  public playPostClang() {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const freqs = [415, 628, 995];
    freqs.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, now);
      gain.gain.setValueAtTime(0.14 / (idx + 1), now);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.45);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.46);
    });
  }

  public playWhistle(kind: 'SHORT' | 'DOUBLE' | 'FULLTIME') {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const burst = (startOffset: number, duration: number) => {
      const t0 = ctx.currentTime + startOffset;
      const osc = ctx.createOscillator();
      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      const gain = ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(2850, t0);

      lfo.type = 'sine';
      lfo.frequency.setValueAtTime(38, t0);
      lfoGain.gain.setValueAtTime(95, t0);

      lfo.connect(lfoGain);
      lfoGain.connect(osc.frequency);

      gain.gain.setValueAtTime(0.001, t0);
      gain.gain.linearRampToValueAtTime(0.11, t0 + 0.02);
      gain.gain.setValueAtTime(0.10, t0 + duration - 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + duration);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t0);
      lfo.start(t0);
      osc.stop(t0 + duration + 0.02);
      lfo.stop(t0 + duration + 0.02);
    };

    if (kind === 'SHORT') {
      burst(0, 0.24);
    } else if (kind === 'DOUBLE') {
      burst(0, 0.16);
      burst(0.24, 0.28);
    } else {
      burst(0, 0.20);
      burst(0.28, 0.20);
      burst(0.56, 0.52);
    }
  }

  public playCrowdReaction(kind: 'GOAL' | 'NEAR_MISS') {
    const ctx = this.ensureContext();
    if (!ctx || !this.noiseBuffer) return;

    const now = ctx.currentTime;
    const duration = kind === 'GOAL' ? 2.4 : 0.85;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(kind === 'GOAL' ? 680 : 540, now);
    filter.frequency.linearRampToValueAtTime(kind === 'GOAL' ? 1150 : 420, now + duration * 0.5);
    filter.Q.value = 0.75;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(kind === 'GOAL' ? 0.30 : 0.14, now + 0.18);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(now, 0, duration);
  }

  public dispose() {
    this.stopCrowdAmbience();
    this.stopNarratorAudio();
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
