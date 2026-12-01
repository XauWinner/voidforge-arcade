// Synthesised sound effects: plain WebAudio oscillators and filtered noise, no audio
// files. The context is created lazily on the first user gesture (browsers block audio
// before one), and every effect is a short envelope so nothing lingers. M toggles mute.

export function createAudio() {
  let context = null;
  let master = null;
  let muted = false;

  function ensure() {
    if (context !== null) return context !== null;
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return false;
      context = new AudioContext();
      master = context.createGain();
      master.gain.value = 0.22;
      master.connect(context.destination);
    } catch {
      context = null;
    }
    return context !== null;
  }

  /** Resume the context after a gesture; call from any key or pointer handler. */
  function unlock() {
    if (ensure() && context.state === 'suspended') context.resume().catch(() => {});
  }

  function tone(freqFrom, freqTo, duration, type, volume) {
    if (!ensure() || muted || context.state !== 'running') return;
    const now = context.currentTime;
    const osc = context.createOscillator();
    const gain = context.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqFrom, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(1, freqTo), now + duration);
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain).connect(master);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  function noise(duration, volume, cutoff) {
    if (!ensure() || muted || context.state !== 'running') return;
    const now = context.currentTime;
    const length = Math.max(1, Math.floor(context.sampleRate * duration));
    const buffer = context.createBuffer(1, length, context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let index = 0; index < length; index += 1) data[index] = (Math.random() * 2 - 1) * (1 - index / length);
    const source = context.createBufferSource();
    source.buffer = buffer;
    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = cutoff;
    const gain = context.createGain();
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    source.connect(filter).connect(gain).connect(master);
    source.start(now);
  }

  return {
    unlock,
    toggleMute() {
      muted = !muted;
      return muted;
    },
    shoot() { tone(880, 320, 0.08, 'square', 0.10); },
    enemyShoot() { tone(300, 140, 0.12, 'sawtooth', 0.07); },
    explode() { noise(0.28, 0.35, 900); tone(160, 40, 0.25, 'triangle', 0.25); },
    hit() { noise(0.2, 0.4, 500); tone(220, 60, 0.3, 'sawtooth', 0.3); },
    powerup() { tone(523, 523, 0.09, 'sine', 0.2); tone(659, 659, 0.09, 'sine', 0.2); tone(784, 784, 0.14, 'sine', 0.2); },
    waveClear() { tone(392, 392, 0.1, 'triangle', 0.2); tone(523, 523, 0.1, 'triangle', 0.2); tone(659, 659, 0.18, 'triangle', 0.22); },
    bossAlarm() { tone(110, 110, 0.35, 'sawtooth', 0.25); tone(110, 110, 0.35, 'sawtooth', 0.25); },
    gameOver() { tone(392, 392, 0.2, 'triangle', 0.2); tone(311, 311, 0.2, 'triangle', 0.2); tone(233, 110, 0.5, 'triangle', 0.22); },
  };
}
