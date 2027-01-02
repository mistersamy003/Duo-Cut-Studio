import type { BgMusicId, SfxType } from "../types/editor";

/**
 * Web Audio API synthesizer for SFX, ambient background music, AND synced imported voiceover playback.
 * Exposes a MediaStreamAudioDestinationNode so MediaRecorder captures voiceover + music + SFX cleanly.
 */
class StudioAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private voiceGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private exportDest: MediaStreamAudioDestinationNode | null = null;
  private activeMusicStop: (() => void) | null = null;
  private currentMusicId: BgMusicId = "none";

  private customMusicEl: HTMLAudioElement | null = null;
  private customMusicSource: MediaElementAudioSourceNode | null = null;

  private voiceEl: HTMLAudioElement | null = null;
  private voiceSource: MediaElementAudioSourceNode | null = null;
  private currentVoiceUrl: string | null = null;

  private muted = false;
  private sfxMuted = false;
  private musicMuted = false;
  private voiceMuted = false;

  public ensureContext(): AudioContext {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.musicGain = this.ctx.createGain();
      this.voiceGain = this.ctx.createGain();
      this.sfxGain = this.ctx.createGain();
      this.exportDest = this.ctx.createMediaStreamDestination();

      // Ducking : la musique baisse quand la voix importée parle (aperçu et export)
      const duck = this.ctx.createGain();
      const meter = this.ctx.createAnalyser();
      const samples = new Float32Array(meter.fftSize);
      this.voiceGain.connect(meter);
      this.musicGain.connect(duck);
      duck.connect(this.masterGain);
      let lastVoice = -1;
      window.setInterval(() => {
        if (!this.ctx) return;
        meter.getFloatTimeDomainData(samples);
        const rms = Math.sqrt(samples.reduce((a, x) => a + x * x, 0) / samples.length);
        const now = this.ctx.currentTime;
        if (rms > 0.02) lastVoice = now;
        const talking = lastVoice >= 0 && now - lastVoice < 0.35;
        duck.gain.setTargetAtTime(talking ? 0.3 : 1, now, talking ? 0.08 : 0.3);
      }, 50);
      this.voiceGain.connect(this.masterGain);
      this.sfxGain.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);
      this.masterGain.connect(this.exportDest);
    }

    if (this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public getExportAudioStream(): MediaStream | null {
    this.ensureContext();
    return this.exportDest ? this.exportDest.stream : null;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 1, this.ctx.currentTime, 0.04);
    }
  }

  public setTrackMutes(opts: { voice?: boolean; music?: boolean; sfx?: boolean }): void {
    const ctx = this.ensureContext();
    if (opts.voice !== undefined) {
      this.voiceMuted = opts.voice;
      if (this.voiceGain) this.voiceGain.gain.setTargetAtTime(opts.voice ? 0 : 1, ctx.currentTime, 0.03);
    }
    if (opts.music !== undefined) {
      this.musicMuted = opts.music;
      if (this.musicGain) this.musicGain.gain.setTargetAtTime(opts.music ? 0 : 1, ctx.currentTime, 0.03);
    }
    if (opts.sfx !== undefined) {
      this.sfxMuted = opts.sfx;
      if (this.sfxGain) this.sfxGain.gain.setTargetAtTime(opts.sfx ? 0 : 1, ctx.currentTime, 0.03);
    }
  }

  public setMusicVolume(vol: number): void {
    if (this.musicGain && this.ctx && !this.musicMuted) {
      this.musicGain.gain.setTargetAtTime(Math.max(0, Math.min(1, vol)), this.ctx.currentTime, 0.05);
    }
  }

  public setVoiceVolume(vol: number): void {
    if (this.voiceGain && this.ctx && !this.voiceMuted) {
      this.voiceGain.gain.setTargetAtTime(Math.max(0, Math.min(1, vol)), this.ctx.currentTime, 0.04);
    }
  }

  public startVoiceoverTrack(url: string, startTimeSec: number, volume = 1, playbackRate = 1): void {
    const ctx = this.ensureContext();
    if (!this.voiceGain) return;

    if (!this.voiceEl || this.currentVoiceUrl !== url) {
      this.stopVoiceoverTrack();
      const audio = new Audio(url);
      audio.crossOrigin = "anonymous";
      audio.preload = "auto";
      audio.volume = 1;
      this.voiceEl = audio;
      this.currentVoiceUrl = url;
      try {
        this.voiceSource = ctx.createMediaElementSource(audio);
        this.voiceSource.connect(this.voiceGain);
      } catch {
        // Fallback if already attached
      }
    }

    this.voiceEl.playbackRate = Math.max(0.5, Math.min(2.0, playbackRate));
    this.setVoiceVolume(volume);
    try {
      this.voiceEl.currentTime = Math.max(0, startTimeSec);
    } catch {
      // Metadata not ready yet
    }
    this.voiceEl.play().catch(() => {});
  }

  public syncVoiceoverTime(timeSec: number, playbackRate = 1): void {
    if (!this.voiceEl) return;
    if (Math.abs(this.voiceEl.playbackRate - playbackRate) > 0.02) {
      this.voiceEl.playbackRate = Math.max(0.5, Math.min(2.0, playbackRate));
    }
    if (Math.abs(this.voiceEl.currentTime - timeSec) > 0.35 && !this.voiceEl.seeking) {
      try {
        this.voiceEl.currentTime = Math.max(0, timeSec);
      } catch {
        // ignore
      }
    }
  }

  public pauseVoiceoverTrack(): void {
    if (this.voiceEl) {
      this.voiceEl.pause();
    }
  }

  public stopVoiceoverTrack(): void {
    if (this.voiceEl) {
      this.voiceEl.pause();
      this.voiceEl = null;
    }
    if (this.voiceSource) {
      try {
        this.voiceSource.disconnect();
      } catch {
        // ignore
      }
      this.voiceSource = null;
    }
    this.currentVoiceUrl = null;
  }

  private createNoiseBuffer(ctx: AudioContext, durationSec: number): AudioBuffer {
    const sampleRate = ctx.sampleRate;
    const length = Math.max(1, Math.floor(sampleRate * durationSec));
    const buffer = ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  public playSfx(type: SfxType, volume = 0.7): void {
    if (this.muted || this.sfxMuted) return;
    const ctx = this.ensureContext();
    if (!this.sfxGain) return;

    const now = ctx.currentTime;
    const out = ctx.createGain();
    out.gain.setValueAtTime(Math.max(0, Math.min(1, volume)), now);
    out.connect(this.sfxGain);

    switch (type) {
      case "whoosh": {
        const noise = ctx.createBufferSource();
        noise.buffer = this.createNoiseBuffer(ctx, 0.9);
        const filter = ctx.createBiquadFilter();
        filter.type = "bandpass";
        filter.Q.value = 1.8;
        filter.frequency.setValueAtTime(180, now);
        filter.frequency.exponentialRampToValueAtTime(2200, now + 0.35);
        filter.frequency.exponentialRampToValueAtTime(140, now + 0.85);
        const env = ctx.createGain();
        env.gain.setValueAtTime(0.001, now);
        env.gain.exponentialRampToValueAtTime(0.75, now + 0.28);
        env.gain.exponentialRampToValueAtTime(0.001, now + 0.88);
        noise.connect(filter);
        filter.connect(env);
        env.connect(out);
        noise.start(now);
        noise.stop(now + 0.9);
        break;
      }

      case "bass-drop": {
        const osc = ctx.createOscillator();
        osc.type = "sine";
        osc.frequency.setValueAtTime(155, now);
        osc.frequency.exponentialRampToValueAtTime(34, now + 1.4);
        const sub = ctx.createOscillator();
        sub.type = "triangle";
        sub.frequency.setValueAtTime(77, now);
        sub.frequency.exponentialRampToValueAtTime(28, now + 1.4);
        const env = ctx.createGain();
        env.gain.setValueAtTime(0.001, now);
        env.gain.linearRampToValueAtTime(0.9, now + 0.04);
        env.gain.exponentialRampToValueAtTime(0.001, now + 1.7);
        const subGain = ctx.createGain();
        subGain.gain.value = 0.35;
        osc.connect(env);
        sub.connect(subGain);
        subGain.connect(env);
        env.connect(out);
        osc.start(now);
        sub.start(now);
        osc.stop(now + 1.75);
        sub.stop(now + 1.75);
        break;
      }

      case "riser": {
        const osc = ctx.createOscillator();
        osc.type = "sawtooth";
        osc.frequency.setValueAtTime(120, now);
        osc.frequency.exponentialRampToValueAtTime(880, now + 2.0);
        const filter = ctx.createBiquadFilter();
        filter.type = "lowpass";
        filter.frequency.setValueAtTime(240, now);
        filter.frequency.exponentialRampToValueAtTime(4200, now + 2.0);
        const noise = ctx.createBufferSource();
        noise.buffer = this.createNoiseBuffer(ctx, 2.1);
        const nFilter = ctx.createBiquadFilter();
        nFilter.type = "highpass";
        nFilter.frequency.setValueAtTime(900, now);
        nFilter.frequency.exponentialRampToValueAtTime(5200, now + 2.0);
        const nGain = ctx.createGain();
        nGain.gain.value = 0.16;

        const env = ctx.createGain();
        env.gain.setValueAtTime(0.001, now);
        env.gain.exponentialRampToValueAtTime(0.55, now + 1.9);
        env.gain.exponentialRampToValueAtTime(0.001, now + 2.15);

        osc.connect(filter);
        filter.connect(env);
        noise.connect(nFilter);
        nFilter.connect(nGain);
        nGain.connect(env);
        env.connect(out);

        osc.start(now);
        noise.start(now);
        osc.stop(now + 2.2);
        noise.stop(now + 2.2);
        break;
      }

      case "pop": {
        const osc = ctx.createOscillator();
        osc.type = "sine";
        osc.frequency.setValueAtTime(360, now);
        osc.frequency.exponentialRampToValueAtTime(940, now + 0.045);
        osc.frequency.exponentialRampToValueAtTime(210, now + 0.18);
        const env = ctx.createGain();
        env.gain.setValueAtTime(0.001, now);
        env.gain.linearRampToValueAtTime(0.85, now + 0.012);
        env.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
        osc.connect(env);
        env.connect(out);
        osc.start(now);
        osc.stop(now + 0.24);
        break;
      }

      case "cinematic-hit": {
        const osc = ctx.createOscillator();
        osc.type = "triangle";
        osc.frequency.setValueAtTime(110, now);
        osc.frequency.exponentialRampToValueAtTime(38, now + 0.9);
        const noise = ctx.createBufferSource();
        noise.buffer = this.createNoiseBuffer(ctx, 1.2);
        const filter = ctx.createBiquadFilter();
        filter.type = "lowpass";
        filter.frequency.setValueAtTime(1100, now);
        filter.frequency.exponentialRampToValueAtTime(160, now + 1.1);
        const env = ctx.createGain();
        env.gain.setValueAtTime(0.001, now);
        env.gain.linearRampToValueAtTime(0.95, now + 0.015);
        env.gain.exponentialRampToValueAtTime(0.001, now + 1.4);
        const nGain = ctx.createGain();
        nGain.gain.value = 0.45;
        osc.connect(env);
        noise.connect(filter);
        filter.connect(nGain);
        nGain.connect(env);
        env.connect(out);
        osc.start(now);
        noise.start(now);
        osc.stop(now + 1.45);
        noise.stop(now + 1.45);
        break;
      }

      case "glitch": {
        for (let i = 0; i < 4; i++) {
          const t = now + i * 0.085;
          const osc = ctx.createOscillator();
          osc.type = i % 2 === 0 ? "square" : "sawtooth";
          osc.frequency.setValueAtTime(180 + Math.random() * 1400, t);
          const env = ctx.createGain();
          env.gain.setValueAtTime(0.32, t);
          env.gain.exponentialRampToValueAtTime(0.001, t + 0.07);
          osc.connect(env);
          env.connect(out);
          osc.start(t);
          osc.stop(t + 0.075);
        }
        break;
      }

      case "click": {
        const osc = ctx.createOscillator();
        osc.type = "triangle";
        osc.frequency.setValueAtTime(1600, now);
        osc.frequency.exponentialRampToValueAtTime(300, now + 0.04);
        const env = ctx.createGain();
        env.gain.setValueAtTime(0.55, now);
        env.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
        osc.connect(env);
        env.connect(out);
        osc.start(now);
        osc.stop(now + 0.08);
        break;
      }

      case "shutter": {
        const noise = ctx.createBufferSource();
        noise.buffer = this.createNoiseBuffer(ctx, 0.2);
        const filter = ctx.createBiquadFilter();
        filter.type = "highpass";
        filter.frequency.value = 1800;
        const env1 = ctx.createGain();
        env1.gain.setValueAtTime(0.65, now);
        env1.gain.exponentialRampToValueAtTime(0.001, now + 0.04);
        const env2 = ctx.createGain();
        env2.gain.setValueAtTime(0.001, now);
        env2.gain.setValueAtTime(0.45, now + 0.09);
        env2.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
        noise.connect(filter);
        filter.connect(env1);
        filter.connect(env2);
        env1.connect(out);
        env2.connect(out);
        noise.start(now);
        noise.stop(now + 0.2);
        break;
      }
    }
  }

  /** Realistic crisp mouse-button click for the animated Subscribe cursor */
  public playCursorClick(volume = 0.72): void {
    if (this.muted || this.sfxMuted) return;
    const ctx = this.ensureContext();
    if (!this.sfxGain) return;

    const now = ctx.currentTime;
    const out = ctx.createGain();
    out.gain.setValueAtTime(Math.max(0, Math.min(1, volume)), now);
    out.connect(this.sfxGain);

    // Phase 1: crisp mouse-down micro transient
    const noise1 = ctx.createBufferSource();
    noise1.buffer = this.createNoiseBuffer(ctx, 0.03);
    const bp1 = ctx.createBiquadFilter();
    bp1.type = "bandpass";
    bp1.frequency.setValueAtTime(2800, now);
    bp1.Q.value = 1.6;
    const g1 = ctx.createGain();
    g1.gain.setValueAtTime(0.001, now);
    g1.gain.linearRampToValueAtTime(0.95, now + 0.002);
    g1.gain.exponentialRampToValueAtTime(0.001, now + 0.025);
    noise1.connect(bp1);
    bp1.connect(g1);
    g1.connect(out);
    noise1.start(now);
    noise1.stop(now + 0.03);

    // Tactile low body pop
    const osc = ctx.createOscillator();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(620, now);
    osc.frequency.exponentialRampToValueAtTime(140, now + 0.028);
    const og = ctx.createGain();
    og.gain.setValueAtTime(0.55, now);
    og.gain.exponentialRampToValueAtTime(0.001, now + 0.035);
    osc.connect(og);
    og.connect(out);
    osc.start(now);
    osc.stop(now + 0.04);

    // Phase 2: subtle mouse-up release ~58ms later
    const t2 = now + 0.058;
    const noise2 = ctx.createBufferSource();
    noise2.buffer = this.createNoiseBuffer(ctx, 0.022);
    const bp2 = ctx.createBiquadFilter();
    bp2.type = "highpass";
    bp2.frequency.setValueAtTime(2100, t2);
    const g2 = ctx.createGain();
    g2.gain.setValueAtTime(0.45, t2);
    g2.gain.exponentialRampToValueAtTime(0.001, t2 + 0.02);
    noise2.connect(bp2);
    bp2.connect(g2);
    g2.connect(out);
    noise2.start(t2);
    noise2.stop(t2 + 0.024);
  }

  /** Bright harmonic notification bell chime played when Subscribe bell activates */
  public playBellChime(volume = 0.65): void {
    if (this.muted || this.sfxMuted) return;
    const ctx = this.ensureContext();
    if (!this.sfxGain) return;

    const now = ctx.currentTime;
    const out = ctx.createGain();
    out.gain.setValueAtTime(Math.max(0, Math.min(1, volume)), now);
    out.connect(this.sfxGain);

    // Metallic bell strike helper (E6 base with realistic inharmonic partials)
    const strike = (startAt: number, baseFreq: number, peak: number, decaySec: number) => {
      const partials: Array<{ ratio: number; amp: number; dur: number }> = [
        { ratio: 1.0, amp: 0.62, dur: decaySec },
        { ratio: 2.0, amp: 0.28, dur: decaySec * 0.72 },
        { ratio: 2.76, amp: 0.2, dur: decaySec * 0.55 },
        { ratio: 4.07, amp: 0.12, dur: decaySec * 0.36 },
        { ratio: 5.4, amp: 0.06, dur: decaySec * 0.22 },
      ];
      partials.forEach(({ ratio, amp, dur }) => {
        const osc = ctx.createOscillator();
        osc.type = "sine";
        osc.frequency.setValueAtTime(baseFreq * ratio, startAt);
        const env = ctx.createGain();
        env.gain.setValueAtTime(0.0001, startAt);
        env.gain.linearRampToValueAtTime(peak * amp, startAt + 0.004);
        env.gain.exponentialRampToValueAtTime(0.0001, startAt + dur);
        osc.connect(env);
        env.connect(out);
        osc.start(startAt);
        osc.stop(startAt + dur + 0.04);
      });
    };

    // Classic bright double-ding notification chime
    strike(now, 1318.5, 0.72, 1.05); // E6
    strike(now + 0.11, 1760.0, 0.85, 1.25); // A6
  }

  public startMusic(trackId: BgMusicId, volume: number, customAudioUrl?: string): void {
    this.stopMusic();
    if (trackId === "none" && !customAudioUrl) return;

    const ctx = this.ensureContext();
    if (!this.musicGain) return;
    this.setMusicVolume(volume);

    if (customAudioUrl) {
      try {
        const audio = new Audio(customAudioUrl);
        audio.loop = true;
        audio.volume = 1;
        this.customMusicEl = audio;
        this.customMusicSource = ctx.createMediaElementSource(audio);
        this.customMusicSource.connect(this.musicGain);
        audio.play().catch(() => {});
      } catch {
        // Fallback to procedural ambient if element fails
      }
      return;
    }

    if (trackId === "none") return;

    this.currentMusicId = trackId;
    const now = ctx.currentTime;
    const oscs: OscillatorNode[] = [];
    const bus = ctx.createGain();
    bus.gain.setValueAtTime(0.001, now);
    bus.gain.linearRampToValueAtTime(0.32, now + 1.2);
    bus.connect(this.musicGain);

    const chordMap: Record<Exclude<BgMusicId, "none">, number[]> = {
      mystery: [55, 110, 130.81, 164.81],
      epic: [65.41, 130.81, 196.0, 261.63],
      documentary: [73.42, 146.83, 174.61, 220.0],
      lofi: [130.81, 164.81, 196.0, 246.94],
    };

    const freqs = chordMap[trackId];
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(trackId === "epic" ? 680 : 420, now);
    filter.Q.value = 1.4;
    filter.connect(bus);

    freqs.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      osc.type = idx === 0 ? "sine" : trackId === "epic" ? "sawtooth" : "triangle";
      osc.frequency.setValueAtTime(f, now);
      osc.detune.setValueAtTime((idx - 1.5) * 4.5, now);

      const g = ctx.createGain();
      g.gain.value = idx === 0 ? 0.55 : 0.16;

      osc.connect(g);
      g.connect(filter);
      osc.start(now);
      oscs.push(osc);
    });

    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.frequency.value = trackId === "epic" ? 0.25 : 0.12;
    lfoGain.gain.value = trackId === "epic" ? 260 : 140;
    lfo.connect(lfoGain);
    lfoGain.connect(filter.frequency);
    lfo.start(now);
    oscs.push(lfo);

    this.activeMusicStop = () => {
      const t = ctx.currentTime;
      bus.gain.cancelScheduledValues(t);
      bus.gain.setTargetAtTime(0.0001, t, 0.18);
      window.setTimeout(() => {
        oscs.forEach((o) => {
          try {
            o.stop();
            o.disconnect();
          } catch {
            // already stopped
          }
        });
        bus.disconnect();
        filter.disconnect();
      }, 450);
    };
  }

  public stopMusic(): void {
    if (this.activeMusicStop) {
      this.activeMusicStop();
      this.activeMusicStop = null;
    }
    if (this.customMusicEl) {
      this.customMusicEl.pause();
      this.customMusicEl = null;
    }
    if (this.customMusicSource) {
      try {
        this.customMusicSource.disconnect();
      } catch {
        // ignore
      }
      this.customMusicSource = null;
    }
    this.currentMusicId = "none";
  }

  public getCurrentMusicId(): BgMusicId {
    return this.currentMusicId;
  }
}

export const audioEngine = new StudioAudioEngine();
