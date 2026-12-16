import { STORAGE_PREFIX } from '../core/constants.js';

const MUTE_KEY = `${STORAGE_PREFIX}audio.muted`;

export function createSfxEngine() {
  let ctx = null;
  let muted = false;

  try {
    muted = globalThis.localStorage?.getItem(MUTE_KEY) === '1';
  } catch {
    muted = false;
  }

  function ensureContext() {
    if (muted) return null;
    if (typeof globalThis === 'undefined') return null;
    const AudioCtx = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!AudioCtx) return null;
    try {
      if (!ctx) {
        ctx = new AudioCtx();
      }
      if (ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }
      return ctx;
    } catch {
      return null;
    }
  }

  function tone({
    freq = 440,
    endFreq = null,
    type = 'sine',
    duration = 0.14,
    gain = 0.12,
    delay = 0,
  }) {
    const audio = ensureContext();
    if (!audio) return;
    try {
      const now = audio.currentTime + delay;
      const osc = audio.createOscillator();
      const amp = audio.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      if (endFreq !== null) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + duration);
      }
      amp.gain.setValueAtTime(0.0001, now);
      amp.gain.linearRampToValueAtTime(gain, now + 0.015);
      amp.gain.exponentialRampToValueAtTime(0.0001, now + duration);
      osc.connect(amp);
      amp.connect(audio.destination);
      osc.start(now);
      osc.stop(now + duration + 0.02);
    } catch {
      // Ignore audio errors in restricted headless environments
    }
  }

  function noiseBurst({ duration = 0.12, gain = 0.06, highpass = 1200, delay = 0 }) {
    const audio = ensureContext();
    if (!audio) return;
    try {
      const now = audio.currentTime + delay;
      const length = Math.max(1, Math.floor(audio.sampleRate * duration));
      const buffer = audio.createBuffer(1, length, audio.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      const src = audio.createBufferSource();
      src.buffer = buffer;

      const filter = audio.createBiquadFilter();
      filter.type = 'highpass';
      filter.frequency.setValueAtTime(highpass, now);

      const amp = audio.createGain();
      amp.gain.setValueAtTime(gain, now);
      amp.gain.exponentialRampToValueAtTime(0.0001, now + duration);

      src.connect(filter);
      filter.connect(amp);
      amp.connect(audio.destination);
      src.start(now);
    } catch {
      // Ignore audio errors
    }
  }

  const sounds = {
    correct() {
      tone({ freq: 587, type: 'triangle', duration: 0.11, gain: 0.12 });
      tone({ freq: 880, type: 'triangle', duration: 0.16, gain: 0.12, delay: 0.07 });
    },
    wrong() {
      tone({ freq: 210, endFreq: 130, type: 'sawtooth', duration: 0.22, gain: 0.1 });
    },
    searchHit() {
      tone({ freq: 523, type: 'triangle', duration: 0.1, gain: 0.13 });
      tone({ freq: 659, type: 'triangle', duration: 0.1, gain: 0.13, delay: 0.07 });
      tone({ freq: 1046, type: 'triangle', duration: 0.2, gain: 0.14, delay: 0.14 });
    },
    searchMiss() {
      tone({ freq: 260, endFreq: 170, type: 'sine', duration: 0.18, gain: 0.11 });
    },
    cluePhone() {
      tone({ freq: 145, type: 'sine', duration: 0.09, gain: 0.06 });
      tone({ freq: 145, type: 'sine', duration: 0.09, gain: 0.05, delay: 0.12 });
    },
    clueSmoke() {
      noiseBurst({ duration: 0.16, gain: 0.05, highpass: 900 });
    },
    clueConsole() {
      tone({ freq: 740, type: 'square', duration: 0.05, gain: 0.04 });
      tone({ freq: 980, type: 'square', duration: 0.05, gain: 0.04, delay: 0.06 });
    },
    clueCosmetics() {
      noiseBurst({ duration: 0.14, gain: 0.05, highpass: 2600 });
    },
    lookback() {
      tone({ freq: 340, endFreq: 620, type: 'triangle', duration: 0.12, gain: 0.11 });
    },
    phoneAlert() {
      tone({ freq: 1180, type: 'square', duration: 0.07, gain: 0.08 });
      tone({ freq: 1480, type: 'square', duration: 0.09, gain: 0.08, delay: 0.08 });
    },
    catch() {
      tone({ freq: 660, type: 'triangle', duration: 0.09, gain: 0.12 });
      tone({ freq: 990, type: 'triangle', duration: 0.14, gain: 0.12, delay: 0.06 });
    },
    beat() {
      // Pleasant 3-note school chime for tutorial completion beat
      tone({ freq: 523.25, type: 'sine', duration: 0.22, gain: 0.11, delay: 0 });
      tone({ freq: 659.25, type: 'sine', duration: 0.22, gain: 0.11, delay: 0.13 });
      tone({ freq: 783.99, type: 'sine', duration: 0.36, gain: 0.12, delay: 0.26 });
    },
    bell() {
      tone({ freq: 880, type: 'sine', duration: 0.4, gain: 0.12 });
      tone({ freq: 659.25, type: 'sine', duration: 0.5, gain: 0.11, delay: 0.22 });
    },
  };

  return {
    play(name) {
      if (muted) return;
      const fn = sounds[name];
      if (fn) fn();
    },
    isMuted() {
      return muted;
    },
    setMuted(next) {
      muted = Boolean(next);
      try {
        globalThis.localStorage?.setItem(MUTE_KEY, muted ? '1' : '0');
      } catch {
        // Ignore storage error
      }
      return muted;
    },
    toggleMute() {
      return this.setMuted(!muted);
    },
  };
}
