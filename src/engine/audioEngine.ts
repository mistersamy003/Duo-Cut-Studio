import type { BgMusicId, SfxType } from "../types/editor";

/**
 * Web Audio API synthesizer for SFX and ambient background music.
 * Generates royalty-free procedural audio directly in the browser with zero downloads,
 * and exposes a MediaStreamAudioDestinationNode for live video export via MediaRecorder.
 */
class StudioAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private exportDest: MediaStreamAudioDestinationNode | null = null;
  private activeMusicStop: (() => void) | null = null;
  private currentMusicId: BgMusicId = "none";
  private customAudioEl: HTMLAudioElement | null = null;
  private customAudioSource: MediaElementAudioSourceNode | null = null;
  private muted = false;

  public ensureContext(): AudioContext {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.musicGain = this.ctx.createGain();
      this.sfxGain = this.ctx.createGain();
      this.exportDest = this.ctx.createMediaStreamDestination();

      this.musicGain.connect(this.masterGain);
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

  public setMusicVolume(vol: number): void {
    if (this.musicGain && this.ctx) {
      this.musicGain.gain.setTargetAtTime(Math.max(0, Math.min(1, vol)), this.ctx.currentTime, 0.05);
    }
    if (this.customAudioEl) {
      this.customAudioEl.volume = Math.max(0, Math.min(1, vol));
    }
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
    if (this.muted) return;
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
        audio.volume = volume;
        this.customAudioEl = audio;
        this.customAudioSource = ctx.createMediaElementSource(audio);
        this.customAudioSource.connect(this.musicGain);
        audio.play().catch(() => {});
      } catch {
        // Fallback to procedural ambient if element fails
      }
      return;
    }

    if (trackId === "none") return;

    this.currentMusicId = trackId;
    const now = ctx.currentTime;
    const nodes: AudioNode[] = [];
    const oscs: OscillatorNode[] = [];
    const bus = ctx.createGain();
    bus.gain.setValueAtTime(0.001, now);
    bus.gain.linearRampToValueAtTime(0.32, now + 1.2);
    bus.connect(this.musicGain);
    nodes.push(bus);

    const chordMap: Record<Exclude<BgMusicId, "none">, number[]> = {
      mystery: [55, 110, 130.81, 164.81], // A minor drone
      epic: [65.41, 130.81, 196.0, 261.63], // C power pad
      documentary: [73.42, 146.83, 174.61, 220.0], // D minor warm pad
      lofi: [130.81, 164.81, 196.0, 246.94], // Cmaj7 soft pad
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

    // Subtle slow breathing LFO on filter cutoff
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
    if (this.customAudioEl) {
      this.customAudioEl.pause();
      this.customAudioEl = null;
    }
    if (this.customAudioSource) {
      try {
        this.customAudioSource.disconnect();
      } catch {
        // ignore
      }
      this.customAudioSource = null;
    }
    this.currentMusicId = "none";
  }

  public getCurrentMusicId(): BgMusicId {
    return this.currentMusicId;
  }
}

export const audioEngine = new StudioAudioEngine();
