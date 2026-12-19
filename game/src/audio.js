// All sound is synthesised with WebAudio: a puttering radial engine, wind
// over the airframe, ring chimes and warning tones. Nothing is loaded, so the
// game stays silent-file and offline. Audio starts on the first user gesture.

export function createAudio() {
  let ctx = null, master = null, engineOsc = null, engineGain = null;
  let windGain = null, muted = false;

  function ensure() {
    if (ctx) { if (ctx.state === "suspended") ctx.resume(); return true; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.9;
    master.connect(ctx.destination);

    // Engine: two detuned saws through a lowpass, pitch follows throttle.
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 420;
    engineGain = ctx.createGain();
    engineGain.gain.value = 0;
    engineOsc = ctx.createOscillator();
    engineOsc.type = "sawtooth";
    engineOsc.frequency.value = 55;
    const sub = ctx.createOscillator();
    sub.type = "square";
    sub.frequency.value = 28;
    const subGain = ctx.createGain();
    subGain.gain.value = 0.5;
    engineOsc.connect(filter);
    sub.connect(subGain).connect(filter);
    filter.connect(engineGain).connect(master);
    engineOsc.start();
    sub.start();
    engineOsc._sub = sub;
    engineOsc._filter = filter;

    // Wind: filtered noise, loudness follows airspeed.
    const len = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;
    const windFilter = ctx.createBiquadFilter();
    windFilter.type = "bandpass";
    windFilter.frequency.value = 700;
    windFilter.Q.value = 0.6;
    windGain = ctx.createGain();
    windGain.gain.value = 0;
    noise.connect(windFilter).connect(windGain).connect(master);
    noise.start();
    return true;
  }

  function tone(freq, dur, type = "sine", gain = 0.16, when = 0, slideTo = null) {
    if (!ctx) return;
    const t = ctx.currentTime + when;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(gain, t + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g).connect(master);
    osc.start(t);
    osc.stop(t + dur + 0.05);
  }

  return {
    unlock() { ensure(); },
    get muted() { return muted; },
    toggleMute() {
      muted = !muted;
      if (master) master.gain.value = muted ? 0 : 0.9;
      return muted;
    },
    // Called every frame while flying.
    update(plane, flying) {
      if (!ctx) return;
      const t = ctx.currentTime;
      const rpm = flying ? 42 + plane.throttle * 88 : 0;
      engineOsc.frequency.setTargetAtTime(rpm, t, 0.08);
      engineOsc._sub.frequency.setTargetAtTime(rpm / 2, t, 0.08);
      engineOsc._filter.frequency.setTargetAtTime(300 + plane.throttle * 700, t, 0.1);
      engineGain.gain.setTargetAtTime(flying ? 0.028 + plane.throttle * 0.05 : 0, t, 0.12);
      windGain.gain.setTargetAtTime(flying ? Math.min(0.11, plane.speed * 0.0011) : 0, t, 0.15);
    },
    ring(centre) {
      tone(centre ? 1046 : 880, 0.35, "sine", 0.18);
      tone(centre ? 1568 : 1174, 0.45, "sine", 0.14, 0.09);
      if (centre) tone(2093, 0.55, "triangle", 0.12, 0.18);
    },
    pickup() { tone(659, 0.2, "triangle", 0.16); tone(988, 0.3, "triangle", 0.16, 0.1); },
    drop() { tone(988, 0.25, "triangle", 0.15, 0, 523); },
    warning() { tone(1568, 0.14, "square", 0.045); },
    thud(hard) {
      tone(hard ? 70 : 95, hard ? 0.7 : 0.35, "sine", 0.32, 0, 38);
      if (hard) tone(220, 0.5, "sawtooth", 0.08, 0.02, 55);
    },
    fanfare() {
      [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.5, "triangle", 0.15, i * 0.13));
    },
    click() { tone(740, 0.07, "triangle", 0.08); },
  };
}
