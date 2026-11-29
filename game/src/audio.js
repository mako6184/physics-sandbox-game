// Flop Lab's sounds are synthesised with WebAudio — short oscillator pops
// for spawning, a filtered noise burst for a bomb, a soft tick for the UI.
// No audio files, nothing to load. Browsers only allow sound after a first
// gesture, so the context wakes up lazily on the first pointer press, and a
// mute toggle in the toolbar silences the lot.

export function createAudio() {
  let ctx = null;
  let muted = false;
  let lastBoing = 0;

  function wake() {
    if (ctx === null) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      ctx = new AC();
    }
    if (ctx.state === 'suspended') ctx.resume();
  }

  function tone(freqFrom, freqTo, seconds, type, gainPeak) {
    if (ctx === null || muted) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqFrom, t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(30, freqTo), t + seconds);
    gain.gain.setValueAtTime(gainPeak, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + seconds);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + seconds + 0.02);
  }

  return {
    wake,
    get muted() { return muted; },
    toggleMute() {
      muted = !muted;
      return muted;
    },
    /** A round little pop when a toy appears. */
    pop() {
      tone(420 + Math.random() * 160, 140, 0.11, 'sine', 0.16);
    },
    /** A dull thud-boing for a hard landing, throttled so stacks stay quiet. */
    boing(strength) {
      const now = performance.now();
      if (now - lastBoing < 90) return;
      lastBoing = now;
      tone(150, 60, 0.14, 'triangle', Math.min(0.2, 0.05 + strength / 900));
    },
    /** The bomb: a noise burst through a falling low-pass filter. */
    boom() {
      if (ctx === null || muted) return;
      const t = ctx.currentTime;
      const seconds = 0.55;
      const buffer = ctx.createBuffer(1, ctx.sampleRate * seconds, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < data.length; i++) {
        data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
      }
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(900, t);
      filter.frequency.exponentialRampToValueAtTime(70, t + seconds);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.5, t);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + seconds);
      src.connect(filter).connect(gain).connect(ctx.destination);
      src.start(t);
      tone(90, 32, seconds, 'sine', 0.4);
    },
    click() {
      tone(700, 500, 0.05, 'square', 0.05);
    },
  };
}
