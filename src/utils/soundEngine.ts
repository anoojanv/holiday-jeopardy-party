import type { SoundId } from '../types/game';

export type { SoundId };

type UnlockListener = (unlocked: boolean) => void;
type StateListener = () => void;

interface DuckProfile {
  level: number;
  holdMs: number;
}

const MUSIC_SOUNDS = new Set<SoundId>(['final-think', 'holiday-lounge']);

const DUCK_PROFILES: Partial<Record<SoundId, DuckProfile>> = {
  'board-fill': { level: 0.28, holdMs: 1550 },
  'clue-open': { level: 0.45, holdMs: 550 },
  'daily-double': { level: 0.2, holdMs: 1700 },
  correct: { level: 0.3, holdMs: 1100 },
  wrong: { level: 0.28, holdMs: 850 },
  'times-up': { level: 0.22, holdMs: 1000 },
  applause: { level: 0.34, holdMs: 2600 },
  fanfare: { level: 0.2, holdMs: 2800 },
  drumroll: { level: 0.26, holdMs: 2000 },
  'round-transition': { level: 0.22, holdMs: 2100 },
};

const DEFAULT_MUSIC_FADE_OUT_MS = 450;

function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(1, value));
}

function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

function getAudioContextConstructor(): typeof AudioContext | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    AudioContext?: typeof AudioContext;
    webkitAudioContext?: typeof AudioContext;
  };
  return win.AudioContext ?? win.webkitAudioContext ?? null;
}

interface ActiveMusicSession {
  id: SoundId;
  busGain: GainNode;
  schedulerId: number | null;
  stopped: boolean;
}

/**
 * 100% Pure Web Audio API Studio Sound Engine for Holiday Jeopardy!
 * Zero external MP3 dependencies — every chime, laser, buzzer, fanfare,
 * drumroll, applause swell, and loopable music bed is procedurally synthesized
 * through a broadcast-grade signal chain:
 *
 *   Music Loop Bus -> musicDuckGain -> musicGain \
 *                                                 -> DynamicsCompressorNode -> masterGain -> destination
 *   SFX Synth (+ studio room reverb send) -> sfxGain /
 */
class HolidayStudioSoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private musicDuckGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private reverbInput: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private activeMusic: ActiveMusicSession | null = null;
  private pendingMusicId: SoundId | null = null;
  private activeNodes = new Set<AudioScheduledSourceNode>();

  private duckLevel = 1.0;
  private duckReleaseAt = 0;
  private duckRestoreTimer: number | null = null;

  private muted = false;
  private musicVolume = 0.7;
  private sfxVolume = 1.0;
  private unlocked = false;

  private unlockListeners = new Set<UnlockListener>();
  private stateListeners = new Set<StateListener>();

  constructor() {
    if (typeof window !== 'undefined') {
      this.attachGestureUnlockers();
    }
  }

  // ---------------------------------------------------------------------------
  // Context & Broadcast Bus Graph
  // ---------------------------------------------------------------------------

  private ensureContext(): AudioContext | null {
    if (this.ctx) return this.ctx;

    const AudioCtx = getAudioContextConstructor();
    if (!AudioCtx) return null;

    try {
      const ctx = new AudioCtx();
      this.ctx = ctx;

      // Broadcast loudness compressor keeps TV speakers punchy and clip-free
      const compressor = ctx.createDynamicsCompressor();
      compressor.threshold.value = -14;
      compressor.knee.value = 18;
      compressor.ratio.value = 4.5;
      compressor.attack.value = 0.004;
      compressor.release.value = 0.18;

      const masterGain = ctx.createGain();
      masterGain.gain.value = this.muted ? 0 : 1;

      const musicGain = ctx.createGain();
      musicGain.gain.value = this.musicVolume;

      const musicDuckGain = ctx.createGain();
      musicDuckGain.gain.value = this.duckLevel;

      const sfxGain = ctx.createGain();
      sfxGain.gain.value = this.sfxVolume;

      musicDuckGain.connect(musicGain);
      musicGain.connect(compressor);
      sfxGain.connect(compressor);
      compressor.connect(masterGain);
      masterGain.connect(ctx.destination);

      // Warm TV-soundstage studio room reverb via procedural stereo impulse response
      const reverbInput = ctx.createGain();
      reverbInput.gain.value = 1.0;
      try {
        const convolver = ctx.createConvolver();
        convolver.buffer = this.createStudioImpulseResponse(ctx, 0.62, 2.7);

        const reverbHp = ctx.createBiquadFilter();
        reverbHp.type = 'highpass';
        reverbHp.frequency.value = 260;

        const reverbLp = ctx.createBiquadFilter();
        reverbLp.type = 'lowpass';
        reverbLp.frequency.value = 5200;

        const reverbReturn = ctx.createGain();
        reverbReturn.gain.value = 0.22;

        reverbInput.connect(convolver);
        convolver.connect(reverbHp);
        reverbHp.connect(reverbLp);
        reverbLp.connect(reverbReturn);
        reverbReturn.connect(sfxGain);
      } catch {
        // Fallback: dry studio mix still sounds clean
      }

      this.masterGain = masterGain;
      this.musicGain = musicGain;
      this.musicDuckGain = musicDuckGain;
      this.sfxGain = sfxGain;
      this.reverbInput = reverbInput;

      ctx.onstatechange = () => {
        const running = ctx.state === 'running';
        this.updateUnlockedState(running);
        if (running) {
          this.flushPendingMusic();
        }
      };

      if (ctx.state === 'running') {
        this.updateUnlockedState(true);
      }

      return ctx;
    } catch {
      return null;
    }
  }

  private createStudioImpulseResponse(
    ctx: AudioContext,
    durationSec: number,
    decayCurve: number
  ): AudioBuffer {
    const sampleRate = ctx.sampleRate;
    const length = Math.max(1, Math.floor(sampleRate * durationSec));
    const buffer = ctx.createBuffer(2, length, sampleRate);

    for (let ch = 0; ch < 2; ch += 1) {
      const data = buffer.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < length; i += 1) {
        const t = i / length;
        const onset = i < sampleRate * 0.012 ? i / (sampleRate * 0.012) : 1;
        const env = onset * Math.pow(1 - t, decayCurve);
        const white = Math.random() * 2 - 1;
        lp = lp * 0.62 + white * 0.38;
        data[i] = lp * env;
      }
    }
    return buffer;
  }

  private getNoiseBuffer(ctx: AudioContext): AudioBuffer {
    if (this.noiseBuffer && this.noiseBuffer.sampleRate === ctx.sampleRate) {
      return this.noiseBuffer;
    }
    const length = Math.floor(ctx.sampleRate * 1.5);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buffer;
    return buffer;
  }

  private createPanner(ctx: AudioContext, pan: number, dest: AudioNode): AudioNode {
    if (typeof ctx.createStereoPanner === 'function') {
      const panner = ctx.createStereoPanner();
      panner.pan.value = Math.max(-1, Math.min(1, pan));
      panner.connect(dest);
      return panner;
    }
    const pass = ctx.createGain();
    pass.connect(dest);
    return pass;
  }

  private trackSource(source: AudioScheduledSourceNode): void {
    this.activeNodes.add(source);
    source.onended = () => {
      this.activeNodes.delete(source);
      try {
        source.disconnect();
      } catch {
        // Ignore already disconnected node
      }
    };
  }

  private attachGestureUnlockers(): void {
    const handleUserGesture = () => {
      if (!this.unlocked) {
        void this.unlock();
      }
    };
    window.addEventListener('pointerdown', handleUserGesture, { passive: true });
    window.addEventListener('keydown', handleUserGesture, { passive: true });
    window.addEventListener('touchstart', handleUserGesture, { passive: true });
  }

  private updateUnlockedState(next: boolean): void {
    if (this.unlocked === next) return;
    this.unlocked = next;
    this.unlockListeners.forEach((cb) => {
      try {
        cb(next);
      } catch {
        // Resilient to listener errors
      }
    });
    this.notify();
  }

  private notify(): void {
    this.stateListeners.forEach((cb) => {
      try {
        cb();
      } catch {
        // Resilient to listener errors
      }
    });
  }

  // ---------------------------------------------------------------------------
  // Unlock, Subscriptions, Volume & Mute
  // ---------------------------------------------------------------------------

  public async unlock(autoPlayId?: SoundId): Promise<boolean> {
    const ctx = this.ensureContext();
    let isRunning = false;

    if (ctx) {
      if (ctx.state === 'suspended') {
        try {
          await ctx.resume();
        } catch {
          // Autoplay policy may reject without direct gesture
        }
      }
      isRunning = ctx.state === 'running';
      this.updateUnlockedState(isRunning);
    }

    if (isRunning && !this.muted) {
      if (autoPlayId) {
        this.pendingMusicId = null;
        this.play(autoPlayId);
      } else if (this.pendingMusicId) {
        const queued = this.pendingMusicId;
        this.pendingMusicId = null;
        this.play(queued);
      }
    }

    return isRunning;
  }

  public isUnlocked(): boolean {
    if (this.ctx) {
      const running = this.ctx.state === 'running';
      if (running !== this.unlocked) {
        this.unlocked = running;
      }
    }
    return this.unlocked;
  }

  public onUnlockChange(cb: UnlockListener): () => void {
    this.unlockListeners.add(cb);
    return () => {
      this.unlockListeners.delete(cb);
    };
  }

  public subscribe(cb: StateListener): () => void {
    this.stateListeners.add(cb);
    return () => {
      this.stateListeners.delete(cb);
    };
  }

  public isMusicPlaying(): boolean {
    return Boolean(this.activeMusic && !this.activeMusic.stopped);
  }

  public getCurrentMusicId(): SoundId | null {
    return this.isMusicPlaying() && this.activeMusic ? this.activeMusic.id : null;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(muted: boolean): void {
    if (this.muted === muted) return;
    this.muted = muted;

    if (this.ctx && this.masterGain) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setValueAtTime(this.masterGain.gain.value, now);
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 1, now, 0.015);
    }

    if (muted) {
      this.pendingMusicId = null;
      this.stopMusic(120);
    }
    this.notify();
  }

  public toggleMute(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  public setMusicVolume(vol: number): void {
    const clamped = clamp01(vol);
    if (Math.abs(this.musicVolume - clamped) < 0.0005) return;
    this.musicVolume = clamped;
    if (this.ctx && this.musicGain) {
      const now = this.ctx.currentTime;
      this.musicGain.gain.cancelScheduledValues(now);
      this.musicGain.gain.setValueAtTime(this.musicGain.gain.value, now);
      this.musicGain.gain.setTargetAtTime(clamped, now, 0.025);
    }
    this.notify();
  }

  public setSfxVolume(vol: number): void {
    const clamped = clamp01(vol);
    if (Math.abs(this.sfxVolume - clamped) < 0.0005) return;
    this.sfxVolume = clamped;
    if (this.ctx && this.sfxGain) {
      const now = this.ctx.currentTime;
      this.sfxGain.gain.cancelScheduledValues(now);
      this.sfxGain.gain.setValueAtTime(this.sfxGain.gain.value, now);
      this.sfxGain.gain.setTargetAtTime(clamped, now, 0.02);
    }
    this.notify();
  }

  public getMusicVolume(): number {
    return this.musicVolume;
  }

  public getSfxVolume(): number {
    return this.sfxVolume;
  }

  // ---------------------------------------------------------------------------
  // Auto-Ducking
  // ---------------------------------------------------------------------------

  private triggerAutoDuck(id: SoundId): void {
    const profile = DUCK_PROFILES[id];
    if (!profile || !this.isMusicPlaying()) return;

    const nowMs = Date.now();
    this.duckReleaseAt = Math.max(this.duckReleaseAt, nowMs + profile.holdMs);
    this.duckLevel = Math.min(this.duckLevel, profile.level);

    if (this.ctx && this.musicDuckGain) {
      const now = this.ctx.currentTime;
      this.musicDuckGain.gain.cancelScheduledValues(now);
      this.musicDuckGain.gain.setValueAtTime(this.musicDuckGain.gain.value, now);
      this.musicDuckGain.gain.setTargetAtTime(this.duckLevel, now, 0.025);
    }

    if (this.duckRestoreTimer !== null) {
      window.clearTimeout(this.duckRestoreTimer);
    }
    const remaining = Math.max(50, this.duckReleaseAt - nowMs);
    this.duckRestoreTimer = window.setTimeout(() => {
      this.duckRestoreTimer = null;
      this.restoreMusicDuck();
    }, remaining);
  }

  private restoreMusicDuck(): void {
    this.duckLevel = 1.0;
    this.duckReleaseAt = 0;

    if (this.ctx && this.musicDuckGain) {
      const now = this.ctx.currentTime;
      this.musicDuckGain.gain.cancelScheduledValues(now);
      this.musicDuckGain.gain.setValueAtTime(this.musicDuckGain.gain.value, now);
      this.musicDuckGain.gain.setTargetAtTime(1.0, now, 0.14);
    }
  }

  private flushPendingMusic(): void {
    if (this.pendingMusicId && !this.muted) {
      const queued = this.pendingMusicId;
      this.pendingMusicId = null;
      this.play(queued);
    }
  }

  // ---------------------------------------------------------------------------
  // Public Playback Controls
  // ---------------------------------------------------------------------------

  public play(id: SoundId): void {
    if (this.muted) return;

    const ctx = this.ensureContext();
    if (!ctx) return;

    if (MUSIC_SOUNDS.has(id)) {
      this.startMusicLoop(id);
      return;
    }

    if (ctx.state === 'suspended') {
      void ctx
        .resume()
        .then(() => {
          if (ctx.state === 'running') {
            this.updateUnlockedState(true);
            this.dispatchSfx(ctx, id);
          }
        })
        .catch(() => {});
      return;
    }

    this.dispatchSfx(ctx, id);
  }

  public stopMusic(fadeMs = DEFAULT_MUSIC_FADE_OUT_MS): void {
    this.pendingMusicId = null;
    if (!this.activeMusic) return;

    const session = this.activeMusic;
    this.activeMusic = null;
    this.tearDownMusicSession(session, fadeMs);
    this.notify();
  }

  public stopAll(): void {
    this.stopMusic(60);
    this.activeNodes.forEach((node) => {
      try {
        node.stop();
        node.disconnect();
      } catch {
        // Ignore already stopped nodes
      }
    });
    this.activeNodes.clear();
  }

  // ---------------------------------------------------------------------------
  // Loopable Procedural Music Beds ('final-think' & 'holiday-lounge')
  // ---------------------------------------------------------------------------

  private tearDownMusicSession(session: ActiveMusicSession, fadeMs: number): void {
    session.stopped = true;
    if (session.schedulerId !== null) {
      window.clearInterval(session.schedulerId);
      session.schedulerId = null;
    }
    const ctx = this.ctx;
    if (!ctx) return;

    const now = ctx.currentTime;
    const fadeSec = Math.max(0.03, fadeMs / 1000);
    try {
      session.busGain.gain.cancelScheduledValues(now);
      session.busGain.gain.setValueAtTime(Math.max(0.0001, session.busGain.gain.value), now);
      session.busGain.gain.linearRampToValueAtTime(0.0001, now + fadeSec);
      window.setTimeout(() => {
        try {
          session.busGain.disconnect();
        } catch {
          // Ignore
        }
      }, fadeMs + 80);
    } catch {
      // Ignore
    }
  }

  private startMusicLoop(id: SoundId): void {
    // No-op if this exact music loop is already running
    if (this.activeMusic && this.activeMusic.id === id && !this.activeMusic.stopped) {
      return;
    }

    const ctx = this.ensureContext();
    if (!ctx || !this.musicDuckGain) return;

    if (ctx.state === 'suspended') {
      this.pendingMusicId = id;
      void ctx
        .resume()
        .then(() => {
          if (ctx.state === 'running') {
            this.updateUnlockedState(true);
            this.flushPendingMusic();
          }
        })
        .catch(() => {});
      return;
    }

    if (this.activeMusic) {
      this.tearDownMusicSession(this.activeMusic, 240);
      this.activeMusic = null;
    }

    const busGain = ctx.createGain();
    const now = ctx.currentTime;
    busGain.gain.setValueAtTime(0.0001, now);
    busGain.gain.linearRampToValueAtTime(1.0, now + 0.22);
    busGain.connect(this.musicDuckGain);

    const session: ActiveMusicSession = {
      id,
      busGain,
      schedulerId: null,
      stopped: false,
    };

    if (id === 'final-think') {
      this.runFinalThinkScheduler(ctx, session);
    } else {
      this.runHolidayLoungeScheduler(ctx, session);
    }

    this.activeMusic = session;
    this.notify();
  }

  /**
   * Original festive 30s-loopable "Think!" countdown theme:
   * Bouncy marimba melody + crisp pizzicato bass + clock woodblock tick-tock
   * + muted holiday brass swells + sleighbell shimmer on offbeats.
   * 120 BPM (8th note = 0.25s, 32 eighth-notes = 8s per cycle).
   */
  private runFinalThinkScheduler(ctx: AudioContext, session: ActiveMusicSession): void {
    const eighthSec = 0.25;
    // 32-step original playful festive "Think!" motif in C Major -> G7 -> Am -> G7
    const melodyMidi: (number | null)[] = [
      72, null, 76, null, 79, null, 76, 74,
      72, null, 74, 76, 79, null, null, null,
      81, null, 79, null, 76, null, 74, 72,
      74, null, 76, null, 79, null, 74, null,
    ];
    const bassMidi: (number | null)[] = [
      48, null, 55, null, 48, null, 55, null,
      50, null, 55, null, 43, null, 55, null,
      45, null, 52, null, 48, null, 55, null,
      50, null, 53, null, 43, null, 47, null,
    ];

    let step = 0;
    let nextTime = ctx.currentTime + 0.04;

    const scheduleStep = (stepIndex: number, when: number) => {
      if (session.stopped) return;
      const idx = stepIndex % 32;
      const bar = Math.floor(stepIndex / 8);

      // Clock tick-tock woodblock every quarter-note beat
      if (idx % 2 === 0) {
        const isTick = idx % 4 === 0;
        this.scheduleWoodblock(ctx, when, isTick ? 1120 : 880, 0.14, session.busGain);
      } else {
        // Subtle crisp sleighbell hi-hat shimmer on off-beats
        this.scheduleSleighShimmer(ctx, when, 0.045, session.busGain);
      }

      // Marimba lead note (jumps up an octave slightly on cycle 3 for excitement)
      const note = melodyMidi[idx];
      if (note !== null) {
        const lift = bar % 8 >= 4 ? 0 : 0;
        const pan = idx % 4 < 2 ? -0.18 : 0.18;
        this.scheduleMarimbaNote(ctx, when, midiToFreq(note + lift), 0.24, 0.22, pan, session.busGain);
      }

      // Pizzicato upright bass
      const bass = bassMidi[idx];
      if (bass !== null) {
        this.schedulePizzicato(ctx, when, midiToFreq(bass), 0.24, session.busGain);
      }

      // Warm muted brass accent on beat 1 of each 2-bar phrase
      if (idx === 0 || idx === 16) {
        const chord = idx === 0 ? [60, 64, 67] : [57, 60, 64];
        chord.forEach((m) => {
          this.scheduleSoftBrass(ctx, when, midiToFreq(m), 0.85, 0.06, session.busGain);
        });
      }
    };

    const tick = () => {
      if (session.stopped) return;
      while (nextTime < ctx.currentTime + 0.22) {
        scheduleStep(step, nextTime);
        nextTime += eighthSec;
        step += 1;
      }
    };

    tick();
    session.schedulerId = window.setInterval(tick, 80);
  }

  /**
   * Warm lo-fi holiday celesta & Rhodes electric piano jazz-lounge bed
   * for Title Screen and Intermission.
   */
  private runHolidayLoungeScheduler(ctx: AudioContext, session: ActiveMusicSession): void {
    const beatSec = 0.62; // ~96 BPM cozy holiday swing
    // 8-bar cozy jazz-holiday chord progression (4 beats each = 32 beats)
    const chords: number[][] = [
      [60, 64, 67, 71, 74], // Cmaj9
      [57, 60, 64, 67, 71], // Am9
      [62, 65, 69, 72, 76], // Dm9
      [55, 59, 62, 65, 69], // G9
      [64, 67, 71, 74],     // Em7
      [57, 61, 64, 67],     // A7
      [62, 65, 69, 72],     // Dm7
      [55, 60, 62, 65],     // G7sus4
    ];
    const celestaArp: number[] = [72, 76, 79, 83, 84, 79, 76, 74];

    let beat = 0;
    let nextTime = ctx.currentTime + 0.05;

    const scheduleBeat = (beatIdx: number, when: number) => {
      if (session.stopped) return;
      const barIdx = Math.floor(beatIdx / 4) % chords.length;
      const beatInBar = beatIdx % 4;

      if (beatInBar === 0) {
        const chord = chords[barIdx];
        chord.forEach((m, i) => {
          const pan = -0.35 + (i / Math.max(1, chord.length - 1)) * 0.7;
          this.scheduleRhodesTone(ctx, when + i * 0.025, midiToFreq(m), beatSec * 3.7, 0.055, pan, session.busGain);
        });
      }

      // Gentle sparkling celesta melody on beats 1 & 3 (and soft pickup on 4)
      if (beatInBar === 1 || beatInBar === 2 || beatInBar === 3) {
        const note = celestaArp[(barIdx * 3 + beatInBar) % celestaArp.length];
        const pan = beatInBar === 1 ? -0.25 : 0.25;
        this.scheduleCelestaNote(ctx, when, midiToFreq(note), 1.1, 0.075, pan, session.busGain);
      }

      // Soft snowy shaker whisper on beats 1 and 3
      if (beatInBar === 1 || beatInBar === 3) {
        this.scheduleSleighShimmer(ctx, when, 0.028, session.busGain);
      }
    };

    const tick = () => {
      if (session.stopped) return;
      while (nextTime < ctx.currentTime + 0.35) {
        scheduleBeat(beat, nextTime);
        nextTime += beatSec;
        beat += 1;
      }
    };

    tick();
    session.schedulerId = window.setInterval(tick, 120);
  }

  // ---------------------------------------------------------------------------
  // Music Voice Primitives
  // ---------------------------------------------------------------------------

  private scheduleMarimbaNote(
    ctx: AudioContext,
    when: number,
    freq: number,
    duration: number,
    vol: number,
    pan: number,
    dest: AudioNode
  ): void {
    const panner = this.createPanner(ctx, pan, dest);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, when);
    gain.gain.linearRampToValueAtTime(vol, when + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, when + duration);
    gain.connect(panner);

    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, when);
    osc.connect(gain);
    this.trackSource(osc);
    osc.start(when);
    osc.stop(when + duration + 0.02);

    // 4th harmonic wooden mallet click
    const overtone = ctx.createOscillator();
    overtone.type = 'triangle';
    overtone.frequency.setValueAtTime(freq * 4, when);
    const overGain = ctx.createGain();
    overGain.gain.setValueAtTime(vol * 0.22, when);
    overGain.gain.exponentialRampToValueAtTime(0.0001, when + 0.045);
    overtone.connect(overGain);
    overGain.connect(panner);
    this.trackSource(overtone);
    overtone.start(when);
    overtone.stop(when + 0.055);
  }

  private schedulePizzicato(
    ctx: AudioContext,
    when: number,
    freq: number,
    vol: number,
    dest: AudioNode
  ): void {
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, when);

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(900, when);
    lp.frequency.exponentialRampToValueAtTime(220, when + 0.18);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, when);
    gain.gain.linearRampToValueAtTime(vol, when + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, when + 0.24);

    osc.connect(lp);
    lp.connect(gain);
    gain.connect(dest);
    this.trackSource(osc);
    osc.start(when);
    osc.stop(when + 0.26);
  }

  private scheduleWoodblock(
    ctx: AudioContext,
    when: number,
    freq: number,
    vol: number,
    dest: AudioNode
  ): void {
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, when);
    osc.frequency.exponentialRampToValueAtTime(freq * 0.72, when + 0.035);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, when);
    gain.gain.linearRampToValueAtTime(vol, when + 0.003);
    gain.gain.exponentialRampToValueAtTime(0.0001, when + 0.045);

    osc.connect(gain);
    gain.connect(dest);
    this.trackSource(osc);
    osc.start(when);
    osc.stop(when + 0.055);
  }

  private scheduleSleighShimmer(
    ctx: AudioContext,
    when: number,
    vol: number,
    dest: AudioNode
  ): void {
    const src = ctx.createBufferSource();
    src.buffer = this.getNoiseBuffer(ctx);

    const hp = ctx.createBiquadFilter();
    hp.type = 'bandpass';
    hp.frequency.setValueAtTime(7800, when);
    hp.Q.value = 3.2;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, when);
    gain.gain.linearRampToValueAtTime(vol, when + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, when + 0.09);

    src.connect(hp);
    hp.connect(gain);
    gain.connect(dest);
    this.trackSource(src);
    src.start(when);
    src.stop(when + 0.1);
  }

  private scheduleSoftBrass(
    ctx: AudioContext,
    when: number,
    freq: number,
    duration: number,
    vol: number,
    dest: AudioNode
  ): void {
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(freq, when);

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(520, when);
    lp.frequency.linearRampToValueAtTime(1400, when + 0.14);
    lp.frequency.exponentialRampToValueAtTime(600, when + duration);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, when);
    gain.gain.linearRampToValueAtTime(vol, when + 0.08);
    gain.gain.exponentialRampToValueAtTime(0.0001, when + duration);

    osc.connect(lp);
    lp.connect(gain);
    gain.connect(dest);
    this.trackSource(osc);
    osc.start(when);
    osc.stop(when + duration + 0.03);
  }

  private scheduleRhodesTone(
    ctx: AudioContext,
    when: number,
    freq: number,
    duration: number,
    vol: number,
    pan: number,
    dest: AudioNode
  ): void {
    const panner = this.createPanner(ctx, pan, dest);
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, when);

    const tine = ctx.createOscillator();
    tine.type = 'triangle';
    tine.frequency.setValueAtTime(freq * 2, when);

    const tineGain = ctx.createGain();
    tineGain.gain.setValueAtTime(vol * 0.25, when);
    tineGain.gain.exponentialRampToValueAtTime(0.0001, when + 0.35);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, when);
    gain.gain.linearRampToValueAtTime(vol, when + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.0001, when + duration);

    osc.connect(gain);
    tine.connect(tineGain);
    tineGain.connect(panner);
    gain.connect(panner);

    this.trackSource(osc);
    this.trackSource(tine);
    osc.start(when);
    tine.start(when);
    osc.stop(when + duration + 0.04);
    tine.stop(when + 0.38);
  }

  private scheduleCelestaNote(
    ctx: AudioContext,
    when: number,
    freq: number,
    duration: number,
    vol: number,
    pan: number,
    dest: AudioNode
  ): void {
    const panner = this.createPanner(ctx, pan, dest);
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, when);

    const bell = ctx.createOscillator();
    bell.type = 'sine';
    bell.frequency.setValueAtTime(freq * 3, when);

    const bellGain = ctx.createGain();
    bellGain.gain.setValueAtTime(vol * 0.3, when);
    bellGain.gain.exponentialRampToValueAtTime(0.0001, when + 0.16);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, when);
    gain.gain.linearRampToValueAtTime(vol, when + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, when + duration);

    osc.connect(gain);
    bell.connect(bellGain);
    bellGain.connect(panner);
    gain.connect(panner);

    this.trackSource(osc);
    this.trackSource(bell);
    osc.start(when);
    bell.start(when);
    osc.stop(when + duration + 0.03);
    bell.stop(when + 0.18);
  }

  // ---------------------------------------------------------------------------
  // Broadcast SFX Synthesizers
  // ---------------------------------------------------------------------------

  private dispatchSfx(ctx: AudioContext, id: SoundId): void {
    if (!this.sfxGain) return;
    this.triggerAutoDuck(id);

    switch (id) {
      case 'board-fill':
        this.synthBoardFill(ctx);
        break;
      case 'clue-open':
        this.synthClueOpen(ctx);
        break;
      case 'daily-double':
        this.synthDailyDouble(ctx);
        break;
      case 'correct':
        this.synthCorrect(ctx);
        break;
      case 'wrong':
        this.synthWrong(ctx);
        break;
      case 'times-up':
        this.synthTimesUp(ctx);
        break;
      case 'applause':
        this.synthApplause(ctx);
        break;
      case 'fanfare':
        this.synthFanfare(ctx);
        break;
      case 'drumroll':
        this.synthDrumroll(ctx);
        break;
      case 'round-transition':
        this.synthRoundTransition(ctx);
        break;
      case 'wager-lock':
        this.synthWagerLock(ctx);
        break;
      case 'click':
        this.synthClick(ctx);
        break;
      default:
        break;
    }
  }

  private connectSfx(node: AudioNode, sendReverb = true): void {
    if (this.sfxGain) node.connect(this.sfxGain);
    if (sendReverb && this.reverbInput) node.connect(this.reverbInput);
  }

  /** Iconic cascading Jeopardy electronic board-fill chimes */
  private synthBoardFill(ctx: AudioContext): void {
    const now = ctx.currentTime + 0.01;
    // Sparkling studio pentatonic/lydian cascade across 22 rapid chimes
    const notes = [
      72, 76, 79, 84, 74, 78, 81, 86, 76, 79, 83,
      88, 79, 83, 86, 91, 81, 84, 88, 93, 86, 96,
    ];
    notes.forEach((midi, i) => {
      const t = now + i * 0.056;
      const freq = midiToFreq(midi);
      const pan = ((i % 6) / 5) * 1.4 - 0.7;

      const out = this.createPanner(ctx, pan, this.sfxGain!);
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);

      const sparkle = ctx.createOscillator();
      sparkle.type = 'triangle';
      sparkle.frequency.setValueAtTime(freq * 2, t);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(0.18, t + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.28);

      const sGain = ctx.createGain();
      sGain.gain.setValueAtTime(0.06, t);
      sGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.11);

      osc.connect(gain);
      sparkle.connect(sGain);
      sGain.connect(out);
      gain.connect(out);
      if (this.reverbInput) gain.connect(this.reverbInput);

      this.trackSource(osc);
      this.trackSource(sparkle);
      osc.start(t);
      sparkle.start(t);
      osc.stop(t + 0.3);
      sparkle.stop(t + 0.13);
    });
  }

  /** Crisp broadcast whoosh + bright studio glass chime */
  private synthClueOpen(ctx: AudioContext): void {
    const now = ctx.currentTime;

    // Airy broadcast whoosh
    const noise = ctx.createBufferSource();
    noise.buffer = this.getNoiseBuffer(ctx);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = 1.6;
    bp.frequency.setValueAtTime(340, now);
    bp.frequency.exponentialRampToValueAtTime(2400, now + 0.18);

    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.0001, now);
    nGain.gain.linearRampToValueAtTime(0.16, now + 0.05);
    nGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);

    noise.connect(bp);
    bp.connect(nGain);
    this.connectSfx(nGain, false);
    this.trackSource(noise);
    noise.start(now);
    noise.stop(now + 0.24);

    // Two-note ascending chime
    [79, 86].forEach((midi, idx) => {
      const t = now + 0.03 + idx * 0.055;
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(midiToFreq(midi), t);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(0.18, t + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.32);

      osc.connect(gain);
      this.connectSfx(gain, true);
      this.trackSource(osc);
      osc.start(t);
      osc.stop(t + 0.34);
    });
  }

  /** Unmistakable iconic sci-fi Daily Double laser pew-pew-pew! */
  private synthDailyDouble(ctx: AudioContext): void {
    const now = ctx.currentTime + 0.01;
    const bursts = 7;
    for (let i = 0; i < bursts; i += 1) {
      const t = now + i * 0.145;
      const pan = (i % 2 === 0 ? -0.45 : 0.45) * (1 - i / (bursts + 2));
      const panner = this.createPanner(ctx, pan, this.sfxGain!);

      // Primary laser sweep oscillator
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      const startFreq = 2500 + (i % 2) * 350;
      const endFreq = 280 + i * 28;
      osc.frequency.setValueAtTime(startFreq, t);
      osc.frequency.exponentialRampToValueAtTime(endFreq, t + 0.125);

      // FM modulator for unmistakable sci-fi sparkle
      const mod = ctx.createOscillator();
      mod.type = 'sine';
      mod.frequency.setValueAtTime(95, t);
      const modGain = ctx.createGain();
      modGain.gain.setValueAtTime(420, t);
      modGain.gain.exponentialRampToValueAtTime(40, t + 0.12);
      mod.connect(modGain);
      modGain.connect(osc.frequency);

      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(4200, t);
      lp.frequency.exponentialRampToValueAtTime(900, t + 0.125);
      lp.Q.value = 4.5;

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(0.28, t + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.138);

      osc.connect(lp);
      lp.connect(gain);
      gain.connect(panner);
      if (this.reverbInput) gain.connect(this.reverbInput);

      this.trackSource(osc);
      this.trackSource(mod);
      osc.start(t);
      mod.start(t);
      osc.stop(t + 0.15);
      mod.stop(t + 0.15);
    }

    // Triumphant shimmering chord landing right after the lasers
    const hitTime = now + bursts * 0.145;
    [60, 64, 67, 72, 79].forEach((midi) => {
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(midiToFreq(midi), hitTime);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, hitTime);
      gain.gain.linearRampToValueAtTime(0.11, hitTime + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, hitTime + 0.72);
      osc.connect(gain);
      this.connectSfx(gain, true);
      this.trackSource(osc);
      osc.start(hitTime);
      osc.stop(hitTime + 0.75);
    });
  }

  /** Bright studio bell + warm holiday major-9th harmonic chord */
  private synthCorrect(ctx: AudioContext): void {
    const now = ctx.currentTime;
    const bellNotes = [72, 76, 79, 84];
    bellNotes.forEach((midi, idx) => {
      const t = now + idx * 0.042;
      const freq = midiToFreq(midi);
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);

      const overtone = ctx.createOscillator();
      overtone.type = 'triangle';
      overtone.frequency.setValueAtTime(freq * 2, t);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(0.22, t + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.72);

      const oGain = ctx.createGain();
      oGain.gain.setValueAtTime(0.075, t);
      oGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.25);

      osc.connect(gain);
      overtone.connect(oGain);
      this.connectSfx(gain, true);
      this.connectSfx(oGain, true);

      this.trackSource(osc);
      this.trackSource(overtone);
      osc.start(t);
      overtone.start(t);
      osc.stop(t + 0.75);
      overtone.stop(t + 0.28);
    });
  }

  /** Distinctive low dual-tone broadcast buzzer */
  private synthWrong(ctx: AudioContext): void {
    const now = ctx.currentTime;
    const freqs = [138, 146.5, 92];
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(760, now);
    lp.frequency.exponentialRampToValueAtTime(420, now + 0.44);
    lp.Q.value = 1.8;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.26, now + 0.014);
    gain.gain.setValueAtTime(0.24, now + 0.34);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.48);

    lp.connect(gain);
    this.connectSfx(gain, false);

    freqs.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      osc.type = idx === 2 ? 'square' : 'sawtooth';
      osc.frequency.setValueAtTime(f, now);
      osc.connect(lp);
      this.trackSource(osc);
      osc.start(now);
      osc.stop(now + 0.5);
    });
  }

  /** Classic triple descending beep-beep-beep ("Time's Up!") */
  private synthTimesUp(ctx: AudioContext): void {
    const now = ctx.currentTime;
    const beeps = [
      { t: 0, freq: 880, dur: 0.13 },
      { t: 0.18, freq: 880, dur: 0.13 },
      { t: 0.36, freq: 622.25, dur: 0.32 },
    ];
    beeps.forEach(({ t, freq, dur }) => {
      const start = now + t;
      const osc = ctx.createOscillator();
      osc.type = 'square';
      osc.frequency.setValueAtTime(freq, start);

      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(2200, start);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(0.2, start + 0.008);
      gain.gain.setValueAtTime(0.18, start + dur * 0.72);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);

      osc.connect(lp);
      lp.connect(gain);
      this.connectSfx(gain, true);

      this.trackSource(osc);
      osc.start(start);
      osc.stop(start + dur + 0.02);
    });
  }

  /** Multi-layered stereo studio audience applause & warm cheer swell */
  private synthApplause(ctx: AudioContext): void {
    const now = ctx.currentTime;
    const totalDur = 2.5;

    // 1. Warm cheering bed
    const cheer = ctx.createBufferSource();
    cheer.buffer = this.getNoiseBuffer(ctx);
    cheer.loop = true;

    const cheerBp = ctx.createBiquadFilter();
    cheerBp.type = 'bandpass';
    cheerBp.frequency.setValueAtTime(1150, now);
    cheerBp.Q.value = 0.9;

    const cheerGain = ctx.createGain();
    cheerGain.gain.setValueAtTime(0.0001, now);
    cheerGain.gain.linearRampToValueAtTime(0.16, now + 0.28);
    cheerGain.gain.setValueAtTime(0.14, now + 1.45);
    cheerGain.gain.exponentialRampToValueAtTime(0.0001, now + totalDur);

    cheer.connect(cheerBp);
    cheerBp.connect(cheerGain);
    this.connectSfx(cheerGain, true);
    this.trackSource(cheer);
    cheer.start(now);
    cheer.stop(now + totalDur + 0.05);

    // 2. Staggered stereo handclap impulses across the studio audience
    const clapCount = 44;
    for (let i = 0; i < clapCount; i += 1) {
      const progress = i / clapCount;
      const t = now + progress * 2.15 + Math.random() * 0.05;
      const env = Math.sin(progress * Math.PI);
      const pan = (Math.random() * 2 - 1) * 0.85;
      const panner = this.createPanner(ctx, pan, this.sfxGain!);

      const src = ctx.createBufferSource();
      src.buffer = this.getNoiseBuffer(ctx);

      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1400 + Math.random() * 1700, t);
      bp.Q.value = 1.8;

      const g = ctx.createGain();
      const peak = 0.05 + env * 0.095;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(peak, t + 0.005);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.055 + Math.random() * 0.03);

      src.connect(bp);
      bp.connect(g);
      g.connect(panner);

      this.trackSource(src);
      src.start(t, Math.random() * 0.4, 0.1);
    }
  }

  /** Triumphant holiday brass fanfare + sleighbell sparkle */
  private synthFanfare(ctx: AudioContext): void {
    const now = ctx.currentTime + 0.01;
    const phrases = [
      { t: 0.0, dur: 0.24, notes: [60, 64, 67, 72] },
      { t: 0.26, dur: 0.24, notes: [65, 69, 72, 77] },
      { t: 0.52, dur: 0.28, notes: [67, 71, 74, 79] },
      { t: 0.84, dur: 1.5, notes: [60, 64, 67, 72, 76, 84] },
    ];

    phrases.forEach(({ t, dur, notes }, pIdx) => {
      const start = now + t;
      notes.forEach((midi, nIdx) => {
        const osc = ctx.createOscillator();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(midiToFreq(midi), start);

        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(900, start);
        lp.frequency.linearRampToValueAtTime(3400, start + 0.08);
        lp.frequency.exponentialRampToValueAtTime(1400, start + dur);

        const pan = -0.45 + (nIdx / Math.max(1, notes.length - 1)) * 0.9;
        const panner = this.createPanner(ctx, pan, this.sfxGain!);

        const gain = ctx.createGain();
        const peak = pIdx === 3 ? 0.095 : 0.085;
        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.linearRampToValueAtTime(peak, start + 0.025);
        gain.gain.setValueAtTime(peak * 0.85, start + dur * 0.7);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);

        osc.connect(lp);
        lp.connect(gain);
        gain.connect(panner);
        if (this.reverbInput) gain.connect(this.reverbInput);

        this.trackSource(osc);
        osc.start(start);
        osc.stop(start + dur + 0.05);
      });
    });

    // Final sleighbell sparkle shimmer on the big landing chord
    for (let i = 0; i < 6; i += 1) {
      this.scheduleSleighShimmer(ctx, now + 0.85 + i * 0.14, 0.085, this.sfxGain!);
    }
  }

  /** Snare drumroll build-up with bright crescendo crash */
  private synthDrumroll(ctx: AudioContext): void {
    const now = ctx.currentTime + 0.01;
    const hits = 34;
    const totalDur = 1.85;

    for (let i = 0; i < hits; i += 1) {
      const progress = i / (hits - 1);
      const t = now + progress * totalDur;
      const vol = 0.03 + Math.pow(progress, 1.8) * 0.22;

      // Snare wire noise
      const src = ctx.createBufferSource();
      src.buffer = this.getNoiseBuffer(ctx);

      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(2200 + progress * 900, t);
      bp.Q.value = 1.2;

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(vol, t + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.065);

      src.connect(bp);
      bp.connect(g);
      this.connectSfx(g, true);
      this.trackSource(src);
      src.start(t, Math.random() * 0.3, 0.08);

      // Snare body tone
      const body = ctx.createOscillator();
      body.type = 'triangle';
      body.frequency.setValueAtTime(205 + (i % 2) * 14, t);
      body.frequency.exponentialRampToValueAtTime(140, t + 0.04);

      const bGain = ctx.createGain();
      bGain.gain.setValueAtTime(vol * 0.45, t);
      bGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.045);

      body.connect(bGain);
      this.connectSfx(bGain, false);
      this.trackSource(body);
      body.start(t);
      body.stop(t + 0.055);
    }

    // Crisp rim + cymbal accent at the climax
    const endT = now + totalDur + 0.05;
    const crash = ctx.createBufferSource();
    crash.buffer = this.getNoiseBuffer(ctx);
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(4800, endT);
    const cGain = ctx.createGain();
    cGain.gain.setValueAtTime(0.24, endT);
    cGain.gain.exponentialRampToValueAtTime(0.0001, endT + 0.65);
    crash.connect(hp);
    hp.connect(cGain);
    this.connectSfx(cGain, true);
    this.trackSource(crash);
    crash.start(endT);
    crash.stop(endT + 0.7);
  }

  /** Dramatic Double Jeopardy / Final Jeopardy orchestral swell + glockenspiel sweep */
  private synthRoundTransition(ctx: AudioContext): void {
    const now = ctx.currentTime + 0.01;
    // Rising orchestral chord swell
    [48, 55, 60, 64, 67, 72].forEach((midi, idx) => {
      const osc = ctx.createOscillator();
      osc.type = idx < 2 ? 'sawtooth' : 'triangle';
      osc.frequency.setValueAtTime(midiToFreq(midi), now);

      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(320, now);
      lp.frequency.exponentialRampToValueAtTime(3200, now + 0.85);
      lp.frequency.exponentialRampToValueAtTime(900, now + 1.85);

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.09, now + 0.75);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 1.9);

      osc.connect(lp);
      lp.connect(g);
      this.connectSfx(g, true);
      this.trackSource(osc);
      osc.start(now);
      osc.stop(now + 1.95);
    });

    // Shimmering ascending holiday glockenspiel sweep
    const gliss = [72, 74, 76, 78, 79, 81, 83, 84, 86, 88, 91, 96];
    gliss.forEach((midi, i) => {
      const t = now + 0.25 + i * 0.055;
      const pan = -0.6 + (i / (gliss.length - 1)) * 1.2;
      const panner = this.createPanner(ctx, pan, this.sfxGain!);
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(midiToFreq(midi), t);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.14, t + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.45);
      osc.connect(g);
      g.connect(panner);
      if (this.reverbInput) g.connect(this.reverbInput);
      this.trackSource(osc);
      osc.start(t);
      osc.stop(t + 0.48);
    });
  }

  /** Crisp wager lock-in click + confirming harmonic chime */
  private synthWagerLock(ctx: AudioContext): void {
    const now = ctx.currentTime;
    [81, 88].forEach((midi, idx) => {
      const t = now + idx * 0.06;
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(midiToFreq(midi), t);

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.19, t + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.24);

      osc.connect(g);
      this.connectSfx(g, true);
      this.trackSource(osc);
      osc.start(t);
      osc.stop(t + 0.26);
    });
  }

  /** Subtle tactile UI tick */
  private synthClick(ctx: AudioContext): void {
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1450, now);
    osc.frequency.exponentialRampToValueAtTime(620, now + 0.022);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.11, now + 0.002);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.028);

    osc.connect(g);
    this.connectSfx(g, false);
    this.trackSource(osc);
    osc.start(now);
    osc.stop(now + 0.032);
  }
}

export const soundEngine = new HolidayStudioSoundEngine();
