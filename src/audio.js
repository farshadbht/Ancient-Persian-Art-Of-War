/* audio.js -- zero-asset Web Audio synth. Safe no-op if AudioContext is missing. */
PB.Audio = (() => {
  let ctx = null, master = null, muted = false, noiseBuf = null;

  function unlock() {
    if (!ctx) {
      try {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        ctx = new AC();
        master = ctx.createGain();
        master.gain.value = muted ? 0 : 0.32;
        master.connect(ctx.destination);
        const len = ctx.sampleRate;               // 1 second of white noise
        noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
        const d = noiseBuf.getChannelData(0);
        for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      } catch (e) { ctx = null; }
    }
    if (ctx && ctx.state === 'suspended') ctx.resume();
    return ctx;
  }

  function tone({ type = 'square', f0 = 440, f1 = null, dur = 0.1, vol = 0.3, delay = 0 }) {
    if (!ctx || muted) return;
    const t = ctx.currentTime + delay;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    if (f1) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(master);
    o.start(t); o.stop(t + dur + 0.02);
  }

  function noise({ dur = 0.1, vol = 0.3, freq = 2000, q = 0.8, kind = 'bandpass', delay = 0, sweep = null }) {
    if (!ctx || muted) return;
    const t = ctx.currentTime + delay;
    const s = ctx.createBufferSource(); s.buffer = noiseBuf;
    const f = ctx.createBiquadFilter(); f.type = kind; f.Q.value = q;
    f.frequency.setValueAtTime(freq, t);
    if (sweep) f.frequency.exponentialRampToValueAtTime(Math.max(40, sweep), t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(master);
    s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.02);
  }

  const SFX = {
    swingLight(w = 0.4) { noise({ dur: 0.07 + w * 0.08, vol: 0.16 + w * 0.08, freq: 4200 - w * 2600, sweep: 1500 - w * 900, q: 1.2 }); if (w > 0.6) tone({ type: 'sawtooth', f0: 150 - w * 40, f1: 70, dur: 0.12, vol: 0.1 }); },
    swingHeavy(w = 0.5) { noise({ dur: 0.14 + w * 0.12, vol: 0.24 + w * 0.08, freq: 2000 - w * 900, sweep: 500 - w * 180, q: 0.9 }); tone({ type: 'sawtooth', f0: 150 - w * 50, f1: 55 - w * 15, dur: 0.14 + w * 0.08, vol: 0.12 }); },
    switchWeapon() { tone({ type: 'square', f0: 520, f1: 780, dur: 0.05, vol: 0.12 }); noise({ dur: 0.05, vol: 0.12, freq: 5000, kind: 'highpass', delay: 0.03 }); },
    switchStrike() { tone({ type: 'sawtooth', f0: 900, f1: 200, dur: 0.18, vol: 0.2 }); noise({ dur: 0.18, vol: 0.28, freq: 3500, sweep: 500 }); },
    unlock() { [523, 659, 784, 1047, 1319].forEach((f, i) => tone({ type: 'triangle', f0: f, dur: 0.14, vol: 0.18, delay: i * 0.07 })); },
    heal()   { [660, 880, 1175].forEach((f, i) => tone({ type: 'triangle', f0: f, dur: 0.1, vol: 0.16, delay: i * 0.05 })); },
    drop()   { tone({ type: 'sine', f0: 700, f1: 1000, dur: 0.08, vol: 0.1 }); },
    arrow()  { tone({ type: 'triangle', f0: 900, f1: 260, dur: 0.12, vol: 0.16 }); noise({ dur: 0.1, vol: 0.12, freq: 3500, sweep: 800 }); },
    slam()   { tone({ type: 'sine', f0: 110, f1: 38, dur: 0.35, vol: 0.5 }); noise({ dur: 0.25, vol: 0.35, freq: 500, sweep: 90, kind: 'lowpass' }); },
    wave()   { tone({ type: 'sawtooth', f0: 220, f1: 700, dur: 0.3, vol: 0.14 }); noise({ dur: 0.3, vol: 0.14, freq: 800, sweep: 3000, q: 0.6 }); },
    blast()  { tone({ type: 'sawtooth', f0: 180, f1: 40, dur: 0.4, vol: 0.3 }); noise({ dur: 0.4, vol: 0.42, freq: 1800, sweep: 120, q: 0.5 }); },
    roar()   { tone({ type: 'sawtooth', f0: 90, f1: 55, dur: 0.7, vol: 0.28 }); tone({ type: 'square', f0: 140, f1: 70, dur: 0.7, vol: 0.1 }); noise({ dur: 0.6, vol: 0.22, freq: 400, sweep: 1500, q: 0.5 }); },
    bossWarn() { tone({ type: 'square', f0: 330, f1: 247, dur: 0.18, vol: 0.12 }); tone({ type: 'square', f0: 330, f1: 247, dur: 0.18, vol: 0.1, delay: 0.14 }); },
    bladeUp() { noise({ dur: 0.18, vol: 0.2, freq: 6000, sweep: 2500, kind: 'highpass' }); tone({ type: 'sawtooth', f0: 1200, f1: 700, dur: 0.15, vol: 0.06 }); },
    flame()  { noise({ dur: 0.3, vol: 0.26, freq: 900, sweep: 300, q: 0.5 }); tone({ type: 'triangle', f0: 120, f1: 70, dur: 0.25, vol: 0.12 }); },
    locked() { tone({ type: 'square', f0: 140, f1: 110, dur: 0.1, vol: 0.12 }); },
    hit()         { noise({ dur: 0.07, vol: 0.3, freq: 900, q: 0.7 }); tone({ f0: 220, f1: 90, dur: 0.07, vol: 0.2 }); },
    hitHeavy()    { noise({ dur: 0.16, vol: 0.4, freq: 600, q: 0.6 }); tone({ type: 'triangle', f0: 150, f1: 40, dur: 0.18, vol: 0.4 }); },
    clang()       { tone({ type: 'square', f0: 1700, f1: 1500, dur: 0.12, vol: 0.14 }); tone({ type: 'triangle', f0: 2650, f1: 2400, dur: 0.2, vol: 0.14 }); noise({ dur: 0.05, vol: 0.2, freq: 5000, kind: 'highpass' }); },
    guardBreak()  { SFX.clang(); noise({ dur: 0.3, vol: 0.4, freq: 2400, sweep: 300, delay: 0.03 }); tone({ type: 'sawtooth', f0: 300, f1: 60, dur: 0.3, vol: 0.22, delay: 0.03 }); },
    parry()       { tone({ type: 'triangle', f0: 1200, f1: 2400, dur: 0.1, vol: 0.28 }); tone({ type: 'square', f0: 2000, f1: 3200, dur: 0.18, vol: 0.12, delay: 0.04 }); noise({ dur: 0.08, vol: 0.2, freq: 6000, kind: 'highpass' }); },
    block()       { tone({ type: 'square', f0: 500, f1: 380, dur: 0.07, vol: 0.14 }); noise({ dur: 0.05, vol: 0.2, freq: 3000 }); },
    roll()        { noise({ dur: 0.2, vol: 0.14, freq: 500, sweep: 1400, q: 0.5 }); },
    hurt()        { tone({ type: 'sawtooth', f0: 330, f1: 110, dur: 0.2, vol: 0.25 }); noise({ dur: 0.1, vol: 0.25, freq: 700 }); },
    telegraph()   { tone({ type: 'square', f0: 880, dur: 0.05, vol: 0.07 }); },
    spikeWarn()   { tone({ type: 'square', f0: 260, dur: 0.03, vol: 0.05 }); },
    spikeUp()     { noise({ dur: 0.08, vol: 0.22, freq: 4200, kind: 'highpass' }); tone({ f0: 800, f1: 400, dur: 0.06, vol: 0.1 }); },
    kill()        { tone({ type: 'triangle', f0: 400, f1: 60, dur: 0.3, vol: 0.3 }); noise({ dur: 0.2, vol: 0.2, freq: 800, sweep: 200 }); },
    heroic()      { [262, 330, 392, 523, 659].forEach((f, i) => tone({ type: 'square', f0: f, f1: f * 1.01, dur: 0.18, vol: 0.12, delay: i * 0.05 })); noise({ dur: 0.5, vol: 0.25, freq: 300, sweep: 4000, q: 0.5 }); },
    heroicEnd()   { tone({ type: 'triangle', f0: 600, f1: 150, dur: 0.35, vol: 0.2 }); },
    clear()       { [392, 392, 392, 523, 659, 784].forEach((f, i) => tone({ type: 'square', f0: f, dur: 0.16, vol: 0.14, delay: i * 0.14 })); },
    death()       { tone({ type: 'sawtooth', f0: 300, f1: 40, dur: 0.8, vol: 0.3 }); },
    select()      { tone({ type: 'square', f0: 660, f1: 990, dur: 0.08, vol: 0.14 }); },
  };

  return {
    unlock,
    play(name, arg) { if (!ctx) return; const f = SFX[name]; if (f) f(arg); },
    toggleMute() { muted = !muted; if (master) master.gain.value = muted ? 0 : 0.32; return muted; },
    isMuted: () => muted,
  };
})();
