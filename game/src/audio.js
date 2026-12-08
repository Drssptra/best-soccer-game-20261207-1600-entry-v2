// Synthesized WebAudio: crowd bed that swells with danger, kicks, tackles,
// post clang, whistles, card sting and a goal roar. No files, no network.
export function createAudio() {
  let ctx = null, master = null, crowdGain = null, muted = false;
  function unlock() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      master = ctx.createGain(); master.gain.value = muted ? 0 : 0.55;
      master.connect(ctx.destination);
      // Looping filtered noise = crowd bed.
      const len = ctx.sampleRate * 2;
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const d = buf.getChannelData(0);
      let last = 0;
      for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; last = (last + 0.03 * w) / 1.03; d[i] = last * 3.2; }
      const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
      const filt = ctx.createBiquadFilter(); filt.type = 'bandpass'; filt.frequency.value = 620; filt.Q.value = 0.55;
      crowdGain = ctx.createGain(); crowdGain.gain.value = 0.05;
      src.connect(filt).connect(crowdGain).connect(master); src.start();
    } catch { ctx = null; }
  }
  function tone(freq, dur, type = 'sine', vol = 0.2, slideTo = null) {
    if (!ctx || muted) return;
    const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime;
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(master); o.start(t); o.stop(t + dur + 0.02);
  }
  function noise(dur, freq, vol, q = 1) {
    if (!ctx || muted) return;
    const len = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource(); src.buffer = buf;
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q;
    const g = ctx.createGain(); g.gain.value = vol;
    src.connect(f).connect(g).connect(master); src.start();
  }
  return {
    unlock,
    get muted() { return muted; },
    toggleMute() { muted = !muted; if (master) master.gain.value = muted ? 0 : 0.55; return muted; },
    setCrowd(level) { if (crowdGain && ctx) crowdGain.gain.setTargetAtTime(0.035 + level * 0.11, ctx.currentTime, 0.4); },
    kick(p = 1) { tone(120, 0.12, 'sine', 0.25 * p, 48); noise(0.05, 900, 0.08 * p); },
    pass() { tone(150, 0.08, 'sine', 0.13, 70); },
    tackle() { noise(0.14, 320, 0.22, 0.7); tone(80, 0.14, 'triangle', 0.16, 45); },
    post() { tone(1180, 0.55, 'triangle', 0.16, 1150); tone(1770, 0.35, 'sine', 0.07); },
    save() { noise(0.12, 700, 0.16); tone(210, 0.16, 'triangle', 0.12, 120); },
    whistle(n = 1) { for (let i = 0; i < n; i++) setTimeout(() => tone(2350, 0.22, 'square', 0.045, 2280), i * 300); },
    card() { tone(880, 0.12, 'square', 0.05); setTimeout(() => tone(659, 0.2, 'square', 0.05), 130); },
    cheer(big) {
      if (!crowdGain || !ctx) return;
      const t = ctx.currentTime;
      crowdGain.gain.cancelScheduledValues(t);
      crowdGain.gain.setValueAtTime(big ? 0.34 : 0.17, t);
      crowdGain.gain.exponentialRampToValueAtTime(0.06, t + (big ? 3.2 : 1.4));
      if (big) { noise(1.6, 1000, 0.12, 0.4); tone(523, 0.5, 'triangle', 0.06); setTimeout(() => tone(784, 0.7, 'triangle', 0.06), 180); }
    },
    ui() { tone(660, 0.07, 'triangle', 0.08, 880); },
  };
}
