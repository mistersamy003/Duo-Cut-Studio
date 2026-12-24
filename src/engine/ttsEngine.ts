import type { VoiceSettings } from "../types/editor";

class TtsEngine {
  private supported: boolean;
  private activeOnEnd: (() => void) | null = null;

  constructor() {
    this.supported = typeof window !== "undefined" && "speechSynthesis" in window;
  }

  public isSupported(): boolean {
    return this.supported;
  }

  public getVoices(): SpeechSynthesisVoice[] {
    if (!this.supported) return [];
    const all = window.speechSynthesis.getVoices();
    // Sort French voices first for a French-first YouTube Automation workflow
    return [...all].sort((a, b) => {
      const aFr = a.lang.toLowerCase().startsWith("fr") ? 0 : 1;
      const bFr = b.lang.toLowerCase().startsWith("fr") ? 0 : 1;
      if (aFr !== bFr) return aFr - bFr;
      return a.name.localeCompare(b.name);
    });
  }

  public speak(
    text: string,
    settings: VoiceSettings,
    onEnd?: () => void,
    options?: { forcePreview?: boolean }
  ): void {
    if (!this.supported || !text.trim()) {
      onEnd?.();
      return;
    }
    if (!options?.forcePreview && !settings.enabled) {
      onEnd?.();
      return;
    }

    this.stop();

    const utterance = new SpeechSynthesisUtterance(text);
    const voices = this.getVoices();
    const selected =
      voices.find((v) => v.voiceURI === settings.voiceURI) ??
      voices.find((v) => v.lang.toLowerCase().startsWith("fr")) ??
      voices[0];

    if (selected) {
      utterance.voice = selected;
      utterance.lang = selected.lang;
    } else {
      utterance.lang = "fr-FR";
    }

    utterance.rate = Math.max(0.5, Math.min(2, settings.rate));
    utterance.pitch = Math.max(0.5, Math.min(2, settings.pitch));
    utterance.volume = Math.max(0, Math.min(1, settings.volume));

    const finish = () => {
      if (this.activeOnEnd === finish) {
        this.activeOnEnd = null;
      }
      onEnd?.();
    };
    this.activeOnEnd = finish;
    utterance.onend = finish;
    utterance.onerror = finish;

    window.speechSynthesis.speak(utterance);
  }

  public stop(): void {
    if (!this.supported) return;
    window.speechSynthesis.cancel();
    if (this.activeOnEnd) {
      const cb = this.activeOnEnd;
      this.activeOnEnd = null;
      cb();
    }
  }
}

export const ttsEngine = new TtsEngine();
