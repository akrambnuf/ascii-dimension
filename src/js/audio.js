/* ASCII DIMENSION - synthesized soundtrack and sound effects (no audio files) */
'use strict';
AD.audio = (() => {
  let ctx = null, master, musicBus, sfxBus, delay, noiseBuf, timer = null;
  let step = 0, nextTime = 0, mode = 'menu', root = 45;
  const hz = m => 440 * Math.pow(2, (m - 69) / 12);
  const PROG = [[0, 3, 7, 10], [-4, 0, 3, 7], [-9, -5, -2, 2], [-2, 2, 5, 9]];
  const ARP = [0, 2, 1, 3, 2, 1, 3, 2];

  function init() {
    if (ctx) { if (ctx.state === 'suspended' && !document.hidden) ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createDynamicsCompressor(); master.connect(ctx.destination);
    musicBus = ctx.createGain(); musicBus.connect(master);
    sfxBus = ctx.createGain(); sfxBus.connect(master);
    delay = ctx.createDelay(1); delay.delayTime.value = 0.42;
    const fb = ctx.createGain(); fb.gain.value = 0.36;
    delay.connect(fb); fb.connect(delay); delay.connect(musicBus);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    apply();
    nextTime = ctx.currentTime + 0.1;
    timer = setInterval(schedule, 40);
  }

  function apply() {
    if (!ctx) return;
    const s = AD.save.data.settings;
    musicBus.gain.value = s.sound ? s.music * 0.5 : 0;
    sfxBus.gain.value = s.sound ? s.sfx * 0.7 : 0;
  }

  function tone(f, t, dur, type, vol, out, o = {}) {
    const osc = ctx.createOscillator(), g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(f, t);
    if (o.slide) osc.frequency.exponentialRampToValueAtTime(o.slide, t + dur);
    if (o.detune) osc.detune.value = o.detune;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + (o.attack || 0.005));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    let node = osc;
    if (o.lp) { const flt = ctx.createBiquadFilter(); flt.type = 'lowpass'; flt.frequency.value = o.lp; node.connect(flt); node = flt; }
    node.connect(g); g.connect(out);
    if (o.echo) g.connect(delay);
    osc.start(t); osc.stop(t + dur + 0.05);
  }

  function noise(t, dur, vol, freq, type, out, slide) {
    const s = ctx.createBufferSource(), g = ctx.createGain(), f = ctx.createBiquadFilter();
    s.buffer = noiseBuf; f.type = type; f.frequency.setValueAtTime(freq, t);
    if (slide) f.frequency.exponentialRampToValueAtTime(slide, t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(out);
    s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.02);
  }

  function schedule() {
    if (!ctx || ctx.state !== 'running') return;
    const sp = 60 / 104 / 4;
    if (nextTime < ctx.currentTime) nextTime = ctx.currentTime + 0.05;
    while (nextTime < ctx.currentTime + 0.25) {
      const bar = Math.floor(step / 16), s = step % 16, chord = PROG[bar % 4], t = nextTime;
      const game = mode === 'game';
      if (s === 0) for (const n of chord.slice(0, 3)) for (const det of [-8, 8])
        tone(hz(root + 12 + n), t, sp * 17, 'sawtooth', 0.045, musicBus, { attack: 0.7, detune: det, lp: 900 });
      if (s % 4 === 0 && game) tone(130, t, 0.16, 'sine', 0.5, musicBus, { slide: 42 });
      if (game && s % 4 === 2) noise(t, 0.05, 0.12, 7000, 'highpass', musicBus);
      if (game && (s === 4 || s === 12) && bar % 8 >= 2) noise(t, 0.13, 0.13, 1800, 'bandpass', musicBus);
      if (s % 8 === 0 || (game && s === 6) || (game && s === 11))
        tone(hz(root + chord[0] - (chord[0] > -5 ? 12 : 0)), t, sp * 3, 'triangle', 0.3, musicBus);
      if ((game ? s % 2 === 0 : s % 4 === 0) && (bar % 16) >= (game ? 2 : 0)) {
        const n = chord[ARP[(s / 2 + bar) % 8]] + (bar % 8 >= 4 ? 36 : 24);
        tone(hz(root + n), t, sp * 1.6, 'square', 0.035, musicBus, { lp: 2600, echo: true });
      }
      step++; nextTime += sp;
    }
  }

  const FX = {
    shard: (t, n = 0) => { const f = hz(76 + Math.min(n, 12)); tone(f, t, 0.12, 'square', 0.16, sfxBus); tone(f * 1.5, t + 0.06, 0.22, 'sine', 0.25, sfxBus); },
    core: t => [0, 4, 7, 12, 16].forEach((n, i) => tone(hz(72 + n), t + i * 0.07, 0.3, 'triangle', 0.25, sfxBus)),
    jump: t => tone(220, t, 0.16, 'square', 0.1, sfxBus, { slide: 520 }),
    djump: t => tone(380, t, 0.18, 'square', 0.1, sfxBus, { slide: 900 }),
    dash: t => noise(t, 0.25, 0.35, 600, 'bandpass', sfxBus, 4000),
    land: t => noise(t, 0.08, 0.16, 500, 'lowpass', sfxBus),
    hit: t => { tone(200, t, 0.35, 'sawtooth', 0.3, sfxBus, { slide: 45 }); noise(t, 0.25, 0.3, 1500, 'lowpass', sfxBus); },
    kill: t => { noise(t, 0.3, 0.3, 3000, 'bandpass', sfxBus, 200); tone(600, t, 0.2, 'square', 0.14, sfxBus, { slide: 90 }); },
    bounce: t => tone(150, t, 0.4, 'sine', 0.4, sfxBus, { slide: 900 }),
    terminal: t => [0, 7, 3, 10, 12].forEach((n, i) => tone(hz(64 + n), t + i * 0.09, 0.12, 'square', 0.14, sfxBus)),
    open: t => [0, 7, 12, 19, 24].forEach((n, i) => tone(hz(57 + n), t + i * 0.1, 0.7, 'triangle', 0.22, sfxBus)),
    crumble: t => noise(t, 0.4, 0.2, 900, 'lowpass', sfxBus, 100),
    win: t => [0, 4, 7, 12, 7, 12, 16, 19].forEach((n, i) => tone(hz(64 + n), t + i * 0.12, 0.4, 'square', 0.13, sfxBus, { lp: 3000 })),
    lose: t => [12, 8, 5, 0].forEach((n, i) => tone(hz(52 + n), t + i * 0.2, 0.45, 'sawtooth', 0.18, sfxBus, { lp: 1200 })),
    click: t => tone(880, t, 0.06, 'square', 0.12, sfxBus, { slide: 1320 }),
    back: t => tone(660, t, 0.08, 'square', 0.12, sfxBus, { slide: 330 })
  };

  document.addEventListener('visibilitychange', () => {
    if (!ctx) return;
    if (document.hidden) ctx.suspend(); else ctx.resume();
  });

  return {
    init, apply,
    play(name, arg) { if (ctx && ctx.state === 'running' && AD.save.data.settings.sound) FX[name](ctx.currentTime, arg); },
    mode(m, key) { mode = m; if (key !== undefined) root = key; }
  };
})();
