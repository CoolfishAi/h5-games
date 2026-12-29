export type SoundEffect = "tick" | "catch" | "bomb" | "win" | "lose";

export interface AudioParamLike {
  setValueAtTime(value: number, startTime: number): unknown;
  exponentialRampToValueAtTime(value: number, endTime: number): unknown;
}

export interface OscillatorNodeLike {
  type: OscillatorType;
  readonly frequency: AudioParamLike;
  connect(destination: unknown): unknown;
  start(when?: number): void;
  stop(when?: number): void;
}

export interface GainNodeLike {
  readonly gain: AudioParamLike;
  connect(destination: unknown): unknown;
}

export interface WebAudioContextLike {
  readonly state: string;
  readonly currentTime: number;
  readonly destination: unknown;
  resume(): Promise<void>;
  close(): Promise<void>;
  createOscillator(): OscillatorNodeLike;
  createGain(): GainNodeLike;
}

export interface AudioControllerOptions {
  readonly muted?: boolean;
  readonly createAudioContext?: () => WebAudioContextLike | null;
}

interface SfxToneStep {
  readonly waveform: OscillatorType;
  readonly startFreqHz: number;
  readonly endFreqHz: number;
  readonly delaySec: number;
  readonly durationSec: number;
  readonly peakGain: number;
}

const SFX_RECIPES: Readonly<Record<SoundEffect, readonly SfxToneStep[]>> = {
  tick: [
    {
      waveform: "triangle",
      startFreqHz: 920,
      endFreqHz: 660,
      delaySec: 0,
      durationSec: 0.045,
      peakGain: 0.14,
    },
  ],
  catch: [
    {
      waveform: "sine",
      startFreqHz: 587.33,
      endFreqHz: 880,
      delaySec: 0,
      durationSec: 0.12,
      peakGain: 0.18,
    },
  ],
  bomb: [
    {
      waveform: "sawtooth",
      startFreqHz: 190,
      endFreqHz: 62,
      delaySec: 0,
      durationSec: 0.24,
      peakGain: 0.22,
    },
  ],
  win: [
    {
      waveform: "triangle",
      startFreqHz: 523.25,
      endFreqHz: 523.25,
      delaySec: 0,
      durationSec: 0.1,
      peakGain: 0.16,
    },
    {
      waveform: "triangle",
      startFreqHz: 659.25,
      endFreqHz: 659.25,
      delaySec: 0.09,
      durationSec: 0.1,
      peakGain: 0.16,
    },
    {
      waveform: "triangle",
      startFreqHz: 783.99,
      endFreqHz: 783.99,
      delaySec: 0.18,
      durationSec: 0.12,
      peakGain: 0.18,
    },
    {
      waveform: "sine",
      startFreqHz: 1046.5,
      endFreqHz: 1046.5,
      delaySec: 0.28,
      durationSec: 0.24,
      peakGain: 0.2,
    },
  ],
  lose: [
    {
      waveform: "sine",
      startFreqHz: 392,
      endFreqHz: 349.23,
      delaySec: 0,
      durationSec: 0.14,
      peakGain: 0.16,
    },
    {
      waveform: "sine",
      startFreqHz: 329.63,
      endFreqHz: 261.63,
      delaySec: 0.14,
      durationSec: 0.22,
      peakGain: 0.14,
    },
  ],
};

function defaultCreateAudioContext(): WebAudioContextLike | null {
  if (typeof globalThis.AudioContext === "function") {
    return new globalThis.AudioContext();
  }
  const webkitCtor: unknown = Reflect.get(globalThis, "webkitAudioContext");
  if (typeof webkitCtor === "function") {
    const instance: unknown = Reflect.construct(webkitCtor, []);
    if (isWebAudioContextLike(instance)) {
      return instance;
    }
  }
  return null;
}

function isWebAudioContextLike(value: unknown): value is WebAudioContextLike {
  if (typeof value !== "object" || value === null) {
    return false;
  }
  return (
    "state" in value &&
    "currentTime" in value &&
    "destination" in value &&
    "resume" in value &&
    typeof value.resume === "function" &&
    "close" in value &&
    typeof value.close === "function" &&
    "createOscillator" in value &&
    typeof value.createOscillator === "function" &&
    "createGain" in value &&
    typeof value.createGain === "function"
  );
}

export class AudioController {
  private muted: boolean;
  private readonly createAudioContextFn: () => WebAudioContextLike | null;
  private context: WebAudioContextLike | null = null;
  private disposed = false;

  constructor(options: AudioControllerOptions = {}) {
    this.muted = options.muted ?? false;
    this.createAudioContextFn =
      options.createAudioContext ?? defaultCreateAudioContext;
  }

  isMuted(): boolean {
    return this.muted;
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
  }

  toggleMuted(): boolean {
    this.muted = !this.muted;
    return this.muted;
  }

  async unlock(): Promise<boolean> {
    if (this.disposed) {
      return false;
    }
    const ctx = this.ensureContext();
    if (!ctx) {
      return false;
    }
    try {
      if (ctx.state === "suspended") {
        await ctx.resume();
      }
      return true;
    } catch {
      return false;
    }
  }

  play(effect: SoundEffect): boolean {
    if (this.muted || this.disposed) {
      return false;
    }
    const ctx = this.ensureContext();
    if (!ctx) {
      return false;
    }
    if (ctx.state === "suspended") {
      void ctx.resume().catch(() => {
        // Ignore autoplay rejection until user gesture unlocks audio.
      });
    }

    const steps = SFX_RECIPES[effect];
    const baseTime = ctx.currentTime;

    for (const step of steps) {
      const startTime = baseTime + step.delaySec;
      const endTime = startTime + step.durationSec;

      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = step.waveform;
      osc.frequency.setValueAtTime(step.startFreqHz, startTime);
      if (step.endFreqHz !== step.startFreqHz) {
        osc.frequency.exponentialRampToValueAtTime(
          Math.max(1, step.endFreqHz),
          endTime,
        );
      }

      gain.gain.setValueAtTime(step.peakGain, startTime);
      gain.gain.exponentialRampToValueAtTime(0.001, endTime);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(startTime);
      osc.stop(endTime);
    }

    return true;
  }

  async dispose(): Promise<void> {
    if (this.disposed) {
      return;
    }
    this.disposed = true;
    const ctx = this.context;
    this.context = null;
    if (ctx) {
      try {
        await ctx.close();
      } catch {
        // Ignore already-closed audio contexts.
      }
    }
  }

  private ensureContext(): WebAudioContextLike | null {
    if (this.context) {
      return this.context;
    }
    try {
      this.context = this.createAudioContextFn();
    } catch {
      this.context = null;
    }
    return this.context;
  }
}
