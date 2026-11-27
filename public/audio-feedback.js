// Lightweight Web Audio API feedback for spatial hover, click, and blocked states.
export function createAudioFeedback() {
  let ctx = null;
  let enabled = true;

  function ensureContext() {
    if (!enabled || typeof window === 'undefined') return null;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    if (!ctx) {
      try {
        ctx = new AudioCtx();
      } catch {
        return null;
      }
    }
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return ctx.state === 'running' ? ctx : null;
  }

  function tone(freqStart, freqEnd, duration, volume, type = 'sine') {
    const audio = ensureContext();
    if (!audio) return;
    const now = audio.currentTime;
    const osc = audio.createOscillator();
    const gain = audio.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), now + duration);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(audio.destination);
    osc.start(now);
    osc.stop(now + duration + 0.01);
  }

  return {
    hover() { tone(880, 1140, 0.028, 0.025, 'triangle'); },
    click() { tone(540, 1020, 0.055, 0.05, 'sine'); },
    blocked() { tone(210, 130, 0.07, 0.035, 'sawtooth'); },
    get enabled() { return enabled; },
    set enabled(value) { enabled = Boolean(value); },
  };
}
