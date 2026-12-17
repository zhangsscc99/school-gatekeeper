import { STORAGE_PREFIX } from '../core/constants.js';

const SFX_MUTE_KEY = `${STORAGE_PREFIX}audio.muted`;
const BGM_MUTE_KEY = `${STORAGE_PREFIX}audio.bgmMuted`;

// Classroom tension bass (D minor driving ostinato, Hz)
const CLASS_BASS_PATTERN = [
  146.83, 0, 146.83, 174.61,
  146.83, 0, 196.0, 174.61,
  146.83, 0, 220.0, 196.0,
  174.61, 164.81, 146.83, 130.81,
];

// Classroom tension upper staccato layer (activated on chaos / urgency / lookback)
const CLASS_TENSION_ARP = [
  440.0, 466.16, 440.0, 349.23,
  392.0, 440.0, 523.25, 440.0,
  587.33, 523.25, 466.16, 440.0,
  523.25, 466.16, 440.0, 392.0,
];

// Gate upbeat morning patrol rhythm (C major light bounce)
const GATE_BASS_PATTERN = [
  130.81, 0, 196.0, 0,
  164.81, 0, 196.0, 146.83,
  174.61, 0, 220.0, 0,
  196.0, 0, 146.83, 196.0,
];

const GATE_MELODY_PATTERN = [
  523.25, 0, 659.25, 0,
  587.33, 0, 523.25, 0,
  659.25, 0, 783.99, 659.25,
  587.33, 0, 0, 0,
];

export function createSfxEngine() {
  let ctx = null;
  let masterBus = null;
  let sfxBus = null;
  let bgmBus = null;

  let sfxMuted = false;
  let bgmMuted = false;
  let unlocked = false;

  let oscillatorsCreated = 0;
  let noiseNodesCreated = 0;
  let sfxCount = 0;
  let lastSfx = null;
  let bgmNotesScheduled = 0;

  let bgmMode = 'none'; // 'none' | 'classroom' | 'gate'
  let bgmIntensity = { chaos: 0, urgent: false, lookingBack: false };
  let bgmTimer = null;
  let bgmStep = 0;
  let bgmNextNoteTime = 0;
  let lastTapMs = 0;

  try {
    sfxMuted = globalThis.localStorage?.getItem(SFX_MUTE_KEY) === '1';
    bgmMuted = globalThis.localStorage?.getItem(BGM_MUTE_KEY) === '1';
  } catch {
    sfxMuted = false;
    bgmMuted = false;
  }

  function createAudioContextIfNeeded() {
    if (typeof globalThis === 'undefined') return null;
    const AudioCtx = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!AudioCtx) return null;
    try {
      if (!ctx) {
        ctx = new AudioCtx();
        // DynamicsCompressor keeps SFX + BGM loud, clear, and clip-free on mobile speakers
        if (typeof ctx.createDynamicsCompressor === 'function') {
          const comp = ctx.createDynamicsCompressor();
          comp.threshold.setValueAtTime(-14, ctx.currentTime);
          comp.knee.setValueAtTime(18, ctx.currentTime);
          comp.ratio.setValueAtTime(6, ctx.currentTime);
          comp.attack.setValueAtTime(0.005, ctx.currentTime);
          comp.release.setValueAtTime(0.12, ctx.currentTime);
          comp.connect(ctx.destination);
          masterBus = comp;
        } else {
          masterBus = ctx.destination;
        }

        sfxBus = ctx.createGain();
        sfxBus.gain.setValueAtTime(sfxMuted ? 0 : 1.0, ctx.currentTime);
        sfxBus.connect(masterBus);

        bgmBus = ctx.createGain();
        bgmBus.gain.setValueAtTime(bgmMuted ? 0 : 0.72, ctx.currentTime);
        bgmBus.connect(masterBus);
      }
      return ctx;
    } catch {
      return null;
    }
  }

  function syncBusGains() {
    if (!ctx) return;
    try {
      const now = ctx.currentTime;
      if (sfxBus) sfxBus.gain.setValueAtTime(sfxMuted ? 0 : 1.0, now);
      if (bgmBus) bgmBus.gain.setValueAtTime(bgmMuted ? 0 : 0.72, now);
    } catch {
      // ignore
    }
  }

  /**
   * Synchronous gesture-frame unlock for iOS Safari / WeChat / Douyin WebView.
   * Must be invoked directly inside pointerdown / touchstart / click capture handlers.
   */
  function unlockFromGesture() {
    const audio = createAudioContextIfNeeded();
    if (!audio) return false;
    try {
      if (audio.state === 'suspended') {
        audio.resume().catch(() => {});
      }
      if (!unlocked) {
        unlocked = true;
        // Play 1-frame silent buffer + microscopic oscillator tick to unlock iOS/WebView audio hardware
        const silentBuf = audio.createBuffer(1, 1, audio.sampleRate);
        const bufSrc = audio.createBufferSource();
        bufSrc.buffer = silentBuf;
        bufSrc.connect(audio.destination);
        bufSrc.start(0);

        const osc = audio.createOscillator();
        const amp = audio.createGain();
        oscillatorsCreated += 1;
        osc.type = 'sine';
        osc.frequency.setValueAtTime(220, audio.currentTime);
        amp.gain.setValueAtTime(0.0001, audio.currentTime);
        osc.connect(amp);
        amp.connect(audio.destination);
        osc.start(audio.currentTime);
        osc.stop(audio.currentTime + 0.015);
      }
      syncBusGains();
      if (bgmMode !== 'none' && !bgmMuted && !bgmTimer) {
        startBgmScheduler();
      }
      return true;
    } catch {
      return false;
    }
  }

  function ensureRunningContext() {
    const audio = createAudioContextIfNeeded();
    if (!audio) return null;
    try {
      if (audio.state === 'suspended') {
        audio.resume().catch(() => {});
      }
      return audio;
    } catch {
      return null;
    }
  }

  function tone({
    freq = 440,
    endFreq = null,
    type = 'sine',
    duration = 0.14,
    gain = 0.24,
    delay = 0,
    bus = 'sfx',
    startTime = null,
    filterFreq = null,
  }) {
    if (bus === 'sfx' && sfxMuted) return;
    if (bus === 'bgm' && bgmMuted) return;
    const audio = ensureRunningContext();
    if (!audio) return;
    try {
      const now = startTime !== null ? startTime : audio.currentTime + delay;
      const osc = audio.createOscillator();
      const amp = audio.createGain();
      oscillatorsCreated += 1;

      osc.type = type;
      osc.frequency.setValueAtTime(Math.max(40, freq), now);
      if (endFreq !== null) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + duration);
      }

      amp.gain.setValueAtTime(0.0001, now);
      amp.gain.linearRampToValueAtTime(gain, now + Math.min(0.012, duration * 0.25));
      amp.gain.exponentialRampToValueAtTime(0.0001, now + duration);

      const dest = bus === 'bgm' ? bgmBus || audio.destination : sfxBus || audio.destination;
      if (filterFreq && typeof audio.createBiquadFilter === 'function') {
        const filter = audio.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(filterFreq, now);
        osc.connect(filter);
        filter.connect(amp);
      } else {
        osc.connect(amp);
      }
      amp.connect(dest);
      osc.start(now);
      osc.stop(now + duration + 0.025);
    } catch {
      // Ignore audio errors in restricted headless environments
    }
  }

  function noiseBurst({
    duration = 0.1,
    gain = 0.14,
    filterType = 'highpass',
    freq = 1200,
    delay = 0,
    bus = 'sfx',
    startTime = null,
  }) {
    if (bus === 'sfx' && sfxMuted) return;
    if (bus === 'bgm' && bgmMuted) return;
    const audio = ensureRunningContext();
    if (!audio) return;
    try {
      const now = startTime !== null ? startTime : audio.currentTime + delay;
      const length = Math.max(1, Math.floor(audio.sampleRate * duration));
      const buffer = audio.createBuffer(1, length, audio.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      const src = audio.createBufferSource();
      src.buffer = buffer;
      noiseNodesCreated += 1;

      const filter = audio.createBiquadFilter();
      filter.type = filterType;
      filter.frequency.setValueAtTime(freq, now);

      const amp = audio.createGain();
      amp.gain.setValueAtTime(gain, now);
      amp.gain.exponentialRampToValueAtTime(0.0001, now + duration);

      const dest = bus === 'bgm' ? bgmBus || audio.destination : sfxBus || audio.destination;
      src.connect(filter);
      filter.connect(amp);
      amp.connect(dest);
      src.start(now);
    } catch {
      // Ignore audio errors
    }
  }

  function playScoreThrill(combo = 1) {
    if (sfxMuted) return;
    const level = Math.max(1, Math.min(6, Number(combo) || 1));
    // Transpose higher with combo for escalating excitement!
    const semitoneLift = (level - 1) * 2;
    const mult = Math.pow(2, semitoneLift / 12);
    const notes =
      level >= 4
        ? [523.25, 659.25, 783.99, 1046.5, 1318.5]
        : level >= 2
        ? [523.25, 659.25, 783.99, 1046.5]
        : [523.25, 659.25, 783.99];

    notes.forEach((baseFreq, idx) => {
      const f = baseFreq * mult;
      tone({
        freq: f,
        type: 'triangle',
        duration: idx === notes.length - 1 ? 0.24 : 0.1,
        gain: idx === notes.length - 1 ? 0.28 : 0.22,
        delay: idx * 0.055,
      });
      // Sparkle octave harmonic on combo >= 2
      if (level >= 2 && idx === notes.length - 1) {
        tone({
          freq: f * 2,
          type: 'sine',
          duration: 0.22,
          gain: 0.14,
          delay: idx * 0.055 + 0.02,
        });
      }
    });
  }

  const sounds = {
    tap() {
      // Crisp mechanical wood/chalk click 「咔」
      tone({ freq: 1120, endFreq: 480, type: 'triangle', duration: 0.04, gain: 0.2 });
      noiseBurst({ duration: 0.025, gain: 0.12, filterType: 'bandpass', freq: 2400 });
    },
    start() {
      // Bright level kickoff whistle/chime
      tone({ freq: 523.25, type: 'triangle', duration: 0.12, gain: 0.24, delay: 0 });
      tone({ freq: 659.25, type: 'triangle', duration: 0.12, gain: 0.24, delay: 0.08 });
      tone({ freq: 1046.5, type: 'sine', duration: 0.24, gain: 0.26, delay: 0.16 });
    },
    correct(combo = 1) {
      playScoreThrill(combo);
    },
    wrong() {
      tone({ freq: 225, endFreq: 130, type: 'sawtooth', duration: 0.24, gain: 0.24 });
      tone({ freq: 170, endFreq: 98, type: 'square', duration: 0.22, gain: 0.14, delay: 0.04 });
    },
    searchHit() {
      tone({ freq: 523.25, type: 'triangle', duration: 0.1, gain: 0.24, delay: 0 });
      tone({ freq: 659.25, type: 'triangle', duration: 0.1, gain: 0.24, delay: 0.06 });
      tone({ freq: 783.99, type: 'triangle', duration: 0.1, gain: 0.25, delay: 0.12 });
      tone({ freq: 1046.5, type: 'sine', duration: 0.24, gain: 0.28, delay: 0.18 });
    },
    searchMiss() {
      tone({ freq: 260, endFreq: 145, type: 'sine', duration: 0.2, gain: 0.24 });
      noiseBurst({ duration: 0.08, gain: 0.12, filterType: 'lowpass', freq: 700, delay: 0.02 });
    },
    cluePhone() {
      tone({ freq: 160, type: 'sine', duration: 0.09, gain: 0.2 });
      tone({ freq: 160, type: 'sine', duration: 0.09, gain: 0.18, delay: 0.12 });
      tone({ freq: 1480, type: 'sine', duration: 0.05, gain: 0.09, delay: 0.03 });
    },
    clueSmoke() {
      noiseBurst({ duration: 0.18, gain: 0.16, filterType: 'bandpass', freq: 1100 });
    },
    clueConsole() {
      tone({ freq: 784, type: 'square', duration: 0.06, gain: 0.14 });
      tone({ freq: 1046, type: 'square', duration: 0.06, gain: 0.14, delay: 0.07 });
      tone({ freq: 1318, type: 'square', duration: 0.07, gain: 0.12, delay: 0.14 });
    },
    clueCosmetics() {
      noiseBurst({ duration: 0.14, gain: 0.14, filterType: 'highpass', freq: 2600 });
      tone({ freq: 1318, type: 'sine', duration: 0.12, gain: 0.12, delay: 0.04 });
    },
    classClue(severity = 1) {
      // Audible desk rustle / subtle chime so beginners can HEAR when to look back
      const level = Math.max(1, Math.min(4, Number(severity) || 1));
      noiseBurst({
        duration: 0.075,
        gain: 0.1 + level * 0.02,
        filterType: 'bandpass',
        freq: 1500 + level * 350,
      });
      if (level >= 3) {
        tone({
          freq: level === 4 ? 1320 : 880,
          endFreq: level === 4 ? 1680 : 1046,
          type: 'sine',
          duration: 0.09,
          gain: 0.15,
          delay: 0.03,
        });
      }
    },
    lookback() {
      // Dramatic swift whip-turn + sharp stinger
      tone({ freq: 310, endFreq: 760, type: 'sawtooth', duration: 0.14, gain: 0.24, filterFreq: 2200 });
      tone({ freq: 620, endFreq: 880, type: 'triangle', duration: 0.12, gain: 0.22, delay: 0.05 });
      noiseBurst({ duration: 0.07, gain: 0.15, filterType: 'bandpass', freq: 1800 });
    },
    turnBack() {
      tone({ freq: 520, endFreq: 310, type: 'triangle', duration: 0.1, gain: 0.18 });
    },
    chalk() {
      noiseBurst({ duration: 0.05, gain: 0.16, filterType: 'highpass', freq: 2200 });
      tone({ freq: 1380, endFreq: 920, type: 'triangle', duration: 0.055, gain: 0.16 });
    },
    phoneAlert() {
      tone({ freq: 1240, type: 'square', duration: 0.07, gain: 0.2, delay: 0 });
      tone({ freq: 1620, type: 'square', duration: 0.08, gain: 0.22, delay: 0.08 });
      tone({ freq: 1240, type: 'square', duration: 0.07, gain: 0.18, delay: 0.17 });
    },
    catch(combo = 1) {
      // Snappy catch impact + escalating scoring thrill phrase!
      tone({ freq: 360, endFreq: 720, type: 'triangle', duration: 0.07, gain: 0.24 });
      playScoreThrill(combo);
    },
    scoreThrill(combo = 1) {
      playScoreThrill(combo);
    },
    escape() {
      // Quick sneaky hide-in-desk zip sound
      tone({ freq: 560, endFreq: 170, type: 'sine', duration: 0.18, gain: 0.22 });
      noiseBurst({ duration: 0.09, gain: 0.12, filterType: 'bandpass', freq: 1400, delay: 0.04 });
    },
    pass() {
      // Joyful level-pass victory short fanfare
      const phrase = [
        { f: 523.25, d: 0.12, t: 0 },
        { f: 659.25, d: 0.12, t: 0.1 },
        { f: 783.99, d: 0.14, t: 0.2 },
        { f: 1046.5, d: 0.36, t: 0.32 },
      ];
      phrase.forEach((n) => {
        tone({ freq: n.f, type: 'triangle', duration: n.d, gain: 0.26, delay: n.t });
      });
      // Warm harmony chord under final note
      tone({ freq: 659.25, type: 'sine', duration: 0.34, gain: 0.16, delay: 0.32 });
      tone({ freq: 783.99, type: 'sine', duration: 0.34, gain: 0.16, delay: 0.32 });
    },
    fail() {
      // Sympathetic descending fail phrase
      tone({ freq: 392.0, type: 'triangle', duration: 0.16, gain: 0.24, delay: 0 });
      tone({ freq: 349.23, type: 'triangle', duration: 0.16, gain: 0.24, delay: 0.15 });
      tone({ freq: 311.13, type: 'triangle', duration: 0.18, gain: 0.24, delay: 0.3 });
      tone({ freq: 261.63, endFreq: 235, type: 'sawtooth', duration: 0.35, gain: 0.2, delay: 0.46, filterFreq: 900 });
    },
    beat() {
      // Pleasant 3-note school chime for tutorial completion beat
      tone({ freq: 523.25, type: 'sine', duration: 0.22, gain: 0.22, delay: 0 });
      tone({ freq: 659.25, type: 'sine', duration: 0.22, gain: 0.22, delay: 0.12 });
      tone({ freq: 783.99, type: 'sine', duration: 0.36, gain: 0.24, delay: 0.24 });
    },
    bell() {
      tone({ freq: 880, type: 'sine', duration: 0.36, gain: 0.24 });
      tone({ freq: 659.25, type: 'sine', duration: 0.48, gain: 0.22, delay: 0.2 });
    },
  };

  function getBgmStepDurationSec() {
    if (bgmMode === 'classroom') {
      let bpm = 132;
      if (bgmIntensity.lookingBack) {
        bpm = 166;
      } else if (bgmIntensity.urgent) {
        bpm = 154;
      } else if (bgmIntensity.chaos > 0) {
        bpm = 132 + Math.round(bgmIntensity.chaos * 22);
      }
      return 60 / bpm / 4; // 16th note
    }
    if (bgmMode === 'gate') {
      const bpm = bgmIntensity.urgent ? 128 : 116;
      return 60 / bpm / 4;
    }
    return 0.15;
  }

  function scheduleBgmStep(stepIdx, time) {
    if (bgmMuted || bgmMode === 'none') return;
    const i = stepIdx % 16;

    if (bgmMode === 'classroom') {
      const bass = CLASS_BASS_PATTERN[i];
      if (bass > 0) {
        const pitchMult = bgmIntensity.lookingBack ? 1.12246 : 1.0; // +2 semitones during lookback!
        tone({
          freq: bass * pitchMult,
          type: 'sawtooth',
          duration: 0.095,
          gain: bgmIntensity.lookingBack ? 0.13 : 0.1,
          bus: 'bgm',
          startTime: time,
          filterFreq: bgmIntensity.lookingBack ? 1400 : 880,
        });
        bgmNotesScheduled += 1;
      }

      // Crisp ticking hi-hat / clockwork tension percussion
      if (i % 2 === 0 || bgmIntensity.lookingBack || bgmIntensity.urgent) {
        noiseBurst({
          duration: 0.025,
          gain: i % 4 === 0 ? 0.065 : 0.038,
          filterType: 'highpass',
          freq: i % 4 === 0 ? 5500 : 7500,
          bus: 'bgm',
          startTime: time,
        });
      }

      // Heartbeat kick pulse on beat 0 and 8
      if (i === 0 || i === 8 || (bgmIntensity.lookingBack && i % 4 === 0)) {
        tone({
          freq: 105,
          endFreq: 46,
          type: 'sine',
          duration: 0.09,
          gain: 0.16,
          bus: 'bgm',
          startTime: time,
        });
        bgmNotesScheduled += 1;
      }

      // Escalating tension synth layer when chaos rises, time is urgent, or teacher turns around
      if (bgmIntensity.lookingBack || bgmIntensity.urgent || bgmIntensity.chaos >= 0.35) {
        const arp = CLASS_TENSION_ARP[i];
        if (arp > 0 && (bgmIntensity.lookingBack || i % 2 === 0)) {
          const lift = bgmIntensity.lookingBack ? 1.12246 : 1.0;
          tone({
            freq: arp * lift,
            type: 'triangle',
            duration: 0.07,
            gain: bgmIntensity.lookingBack ? 0.11 : 0.075,
            bus: 'bgm',
            startTime: time,
          });
          bgmNotesScheduled += 1;
        }
      }
    } else if (bgmMode === 'gate') {
      const bass = GATE_BASS_PATTERN[i];
      if (bass > 0) {
        tone({
          freq: bass,
          type: 'triangle',
          duration: 0.11,
          gain: 0.095,
          bus: 'bgm',
          startTime: time,
        });
        bgmNotesScheduled += 1;
      }
      const mel = GATE_MELODY_PATTERN[i];
      if (mel > 0) {
        tone({
          freq: mel,
          type: 'sine',
          duration: 0.09,
          gain: 0.065,
          bus: 'bgm',
          startTime: time,
        });
        bgmNotesScheduled += 1;
      }
      if (i % 4 === 2) {
        noiseBurst({
          duration: 0.022,
          gain: 0.035,
          filterType: 'highpass',
          freq: 6200,
          bus: 'bgm',
          startTime: time,
        });
      }
    }
  }

  function pumpBgmScheduler() {
    if (!ctx || ctx.state !== 'running' || bgmMuted || bgmMode === 'none') return;
    const lookaheadSec = 0.16;
    if (bgmNextNoteTime < ctx.currentTime - 0.15) {
      bgmNextNoteTime = ctx.currentTime + 0.02;
    }
    while (bgmNextNoteTime < ctx.currentTime + lookaheadSec) {
      scheduleBgmStep(bgmStep, bgmNextNoteTime);
      bgmStep = (bgmStep + 1) % 16;
      bgmNextNoteTime += getBgmStepDurationSec();
    }
  }

  function startBgmScheduler() {
    if (bgmTimer || bgmMuted || bgmMode === 'none') return;
    const audio = ensureRunningContext();
    if (!audio) return;
    bgmNextNoteTime = audio.currentTime + 0.02;
    pumpBgmScheduler();
    bgmTimer = setInterval(pumpBgmScheduler, 60);
  }

  function stopBgmScheduler() {
    if (bgmTimer) {
      clearInterval(bgmTimer);
      bgmTimer = null;
    }
  }

  // Install global capture-phase gesture unlock + universal button tap sound
  if (typeof globalThis.window !== 'undefined' && typeof globalThis.document !== 'undefined') {
    const onFirstOrAnyGesture = (ev) => {
      unlockFromGesture();
      const target = ev.target;
      const btn =
        target && typeof target.closest === 'function'
          ? target.closest('button, [role="button"]')
          : null;
      if (btn && !btn.disabled && !sfxMuted) {
        const nowMs = Date.now();
        if (nowMs - lastTapMs > 70) {
          lastTapMs = nowMs;
          sfxCount += 1;
          lastSfx = 'tap';
          sounds.tap();
        }
      }
    };

    const win = globalThis.window;
    win.addEventListener('pointerdown', onFirstOrAnyGesture, { capture: true, passive: true });
    win.addEventListener('touchstart', onFirstOrAnyGesture, { capture: true, passive: true });
    win.addEventListener('click', onFirstOrAnyGesture, { capture: true, passive: true });

    // Expose live audio debug state for Playwright verification (no manual listening required)
    win.__sgkAudioDebug = {
      get state() {
        return ctx ? ctx.state : 'uninitialized';
      },
      get unlocked() {
        return unlocked;
      },
      get oscillatorsCreated() {
        return oscillatorsCreated;
      },
      get noiseNodesCreated() {
        return noiseNodesCreated;
      },
      get sfxCount() {
        return sfxCount;
      },
      get lastSfx() {
        return lastSfx;
      },
      get bgmNotesScheduled() {
        return bgmNotesScheduled;
      },
      get bgmMode() {
        return bgmMode;
      },
      get bgmActive() {
        return Boolean(bgmTimer);
      },
      get sfxMuted() {
        return sfxMuted;
      },
      get bgmMuted() {
        return bgmMuted;
      },
    };
  }

  return {
    unlock: unlockFromGesture,
    play(name, arg) {
      if (sfxMuted) return;
      const fn = sounds[name];
      if (fn) {
        sfxCount += 1;
        lastSfx = name;
        fn(arg);
      }
    },
    playScoreThrill(combo = 1) {
      if (sfxMuted) return;
      sfxCount += 1;
      lastSfx = 'scoreThrill';
      playScoreThrill(combo);
    },
    setBgmMode(mode = 'none') {
      const next = mode === 'classroom' || mode === 'gate' ? mode : 'none';
      if (bgmMode === next) {
        if (next !== 'none' && !bgmMuted && !bgmTimer && ctx) {
          startBgmScheduler();
        }
        return;
      }
      bgmMode = next;
      bgmStep = 0;
      if (bgmMode === 'none') {
        stopBgmScheduler();
      } else if (!bgmMuted) {
        startBgmScheduler();
      }
    },
    setBgmIntensity(next = {}) {
      bgmIntensity = {
        chaos: Math.max(0, Math.min(1, Number(next.chaos) || 0)),
        urgent: Boolean(next.urgent),
        lookingBack: Boolean(next.lookingBack),
      };
    },
    isMuted() {
      return sfxMuted;
    },
    setMuted(next) {
      sfxMuted = Boolean(next);
      try {
        globalThis.localStorage?.setItem(SFX_MUTE_KEY, sfxMuted ? '1' : '0');
      } catch {
        // Ignore storage error
      }
      syncBusGains();
      return sfxMuted;
    },
    toggleMute() {
      return this.setMuted(!sfxMuted);
    },
    isBgmMuted() {
      return bgmMuted;
    },
    setBgmMuted(next) {
      bgmMuted = Boolean(next);
      try {
        globalThis.localStorage?.setItem(BGM_MUTE_KEY, bgmMuted ? '1' : '0');
      } catch {
        // Ignore storage error
      }
      syncBusGains();
      if (bgmMuted) {
        stopBgmScheduler();
      } else if (bgmMode !== 'none') {
        startBgmScheduler();
      }
      return bgmMuted;
    },
    toggleBgmMute() {
      return this.setBgmMuted(!bgmMuted);
    },
  };
}
