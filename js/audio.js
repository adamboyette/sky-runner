// Procedural WebAudio: wind, rain, thunder, jumps, pickups and a gentle generative score. No sound files needed.
(function (SR) {
  let ctx = null, master = null, sfx = null, musicBus = null, musicFilter = null;
  let wind = null, rain = null, nextBar = 0, bar = 0, storm = 0;
  let muted = localStorage.getItem('skyrunner-muted') === '1';

  function noiseBuffer(sec) {
    const b = ctx.createBuffer(1, ctx.sampleRate * sec, ctx.sampleRate);
    const d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return b;
  }
  function loopNoise() {
    const s = ctx.createBufferSource(); s.buffer = noiseBuffer(3); s.loop = true; s.start(); return s;
  }

  function init() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createGain(); master.gain.value = muted ? 0 : 0.7; master.connect(ctx.destination);
    sfx = ctx.createGain(); sfx.gain.value = 0.9; sfx.connect(master);
    musicFilter = ctx.createBiquadFilter(); musicFilter.type = 'lowpass'; musicFilter.frequency.value = 2400;
    musicBus = ctx.createGain(); musicBus.gain.value = 0.16; musicBus.connect(musicFilter); musicFilter.connect(master);

    const wf = ctx.createBiquadFilter(); wf.type = 'bandpass'; wf.frequency.value = 420; wf.Q.value = 0.6;
    const wg = ctx.createGain(); wg.gain.value = 0.04;
    loopNoise().connect(wf); wf.connect(wg); wg.connect(master);
    const lfo = ctx.createOscillator(); lfo.frequency.value = 0.13;
    const lfoG = ctx.createGain(); lfoG.gain.value = 180; lfo.connect(lfoG); lfoG.connect(wf.frequency); lfo.start();
    wind = { f: wf, g: wg };

    const rf = ctx.createBiquadFilter(); rf.type = 'highpass'; rf.frequency.value = 2200;
    const rg = ctx.createGain(); rg.gain.value = 0;
    loopNoise().connect(rf); rf.connect(rg); rg.connect(master);
    rain = { g: rg };
    nextBar = ctx.currentTime + 0.2;
  }

  function env(g, t0, a, peak, d) {
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(peak, t0 + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + a + d);
  }
  function tone(type, f0, f1, dur, vol, delay = 0, dest = sfx) {
    if (!ctx) return;
    const t0 = ctx.currentTime + delay;
    const o = ctx.createOscillator(); o.type = type;
    o.frequency.setValueAtTime(f0, t0);
    if (f1 && f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t0 + dur);
    const g = ctx.createGain(); env(g, t0, 0.008, vol, dur);
    o.connect(g); g.connect(dest); o.start(t0); o.stop(t0 + dur + 0.05);
  }
  function burst(dur, vol, freq, type = 'lowpass', delay = 0, attack = 0.005) {
    if (!ctx) return;
    const t0 = ctx.currentTime + delay;
    const s = ctx.createBufferSource(); s.buffer = noiseBuffer(Math.max(0.3, dur + 0.1));
    const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq;
    const g = ctx.createGain(); env(g, t0, attack, vol, dur);
    s.connect(f); f.connect(g); g.connect(sfx); s.start(t0); s.stop(t0 + dur + 0.1);
  }
  const arp = (notes, step, type, vol) => notes.forEach((f, i) => tone(type, f, f, 0.22, vol, i * step));

  // Gentle pad + plucks; drifts to minor chords as the storm builds.
  const SUNNY = [[261.6, 329.6, 392, 493.9], [220, 261.6, 329.6, 392], [174.6, 220, 261.6, 329.6], [196, 246.9, 293.7, 392]];
  const STORMY = [[220, 261.6, 329.6, 415.3], [174.6, 220, 261.6, 349.2], [146.8, 174.6, 220, 293.7], [164.8, 207.7, 246.9, 329.6]];
  const PENTA = [523.3, 587.3, 659.3, 784, 880, 1046.5];
  function scheduleMusic() {
    if (!ctx) return;
    const len = 2.6;
    while (nextBar < ctx.currentTime + 0.4) {
      const chord = (storm > 0.5 ? STORMY : SUNNY)[bar % 4];
      chord.forEach((f, i) => {
        const o = ctx.createOscillator(); o.type = i === 0 ? 'sine' : 'triangle';
        o.frequency.value = f * (storm > 0.5 ? 0.5 : 1) * (i === 0 ? 0.5 : 1);
        o.detune.value = (Math.random() - 0.5) * 8;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, nextBar);
        g.gain.linearRampToValueAtTime(i === 0 ? 0.5 : 0.22, nextBar + 0.8);
        g.gain.linearRampToValueAtTime(0.0001, nextBar + len + 0.6);
        o.connect(g); g.connect(musicBus); o.start(nextBar); o.stop(nextBar + len + 0.7);
      });
      if (storm < 0.6) {
        for (let b = 0; b < 4; b++) if (Math.random() < 0.45) {
          const f = PENTA[(Math.random() * PENTA.length) | 0];
          const t0 = nextBar + b * len / 4;
          const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = f;
          const g = ctx.createGain(); env(g, t0, 0.005, 0.35, 0.6);
          o.connect(g); g.connect(musicBus); o.start(t0); o.stop(t0 + 0.7);
        }
      }
      nextBar += len; bar++;
    }
  }

  SR.Audio = {
    init,
    tick(s) {
      storm = s;
      if (!ctx) return;
      const t = ctx.currentTime;
      wind.g.gain.setTargetAtTime(0.035 + s * 0.28, t, 0.5);
      wind.f.frequency.setTargetAtTime(380 + s * 700, t, 0.5);
      rain.g.gain.setTargetAtTime(Math.max(0, (s - 0.35) / 0.45) * 0.12, t, 0.5);
      musicFilter.frequency.setTargetAtTime(2600 - s * 1800, t, 1);
      scheduleMusic();
    },
    jump() { tone('sine', 280, 640, 0.16, 0.22); },
    djump() { tone('triangle', 520, 1200, 0.2, 0.16); tone('sine', 780, 1560, 0.18, 0.1, 0.04); burst(0.2, 0.12, 1800, 'bandpass'); },
    land() { burst(0.16, 0.25, 700); },
    collect() { arp([784, 988, 1175, 1568], 0.055, 'triangle', 0.16); },
    life() { arp([523, 659, 784, 1046, 1318], 0.07, 'square', 0.06); arp([523, 659, 784, 1046, 1318], 0.07, 'sine', 0.15); },
    calm() { arp([392, 494, 587, 784], 0.09, 'sine', 0.2); },
    hit() { tone('sine', 620, 150, 0.38, 0.32); tone('square', 300, 90, 0.2, 0.05); burst(0.12, 0.2, 900); },
    eep() { tone('triangle', 900, 1400, 0.1, 0.1); tone('triangle', 1100, 1700, 0.1, 0.08, 0.12); },
    fall() { tone('sine', 1000, 160, 1.4, 0.16); burst(1.4, 0.12, 600, 'bandpass', 0, 0.6); },
    thunder(dist) {
      const near = Math.max(0.15, 1 - dist / 140);
      const d = Math.min(1.4, dist / 90);
      if (near > 0.6) burst(0.3, 0.5 * near, 2500, 'highpass', d * 0.5);
      burst(2.8, 0.9 * near, 160 + near * 120, 'lowpass', d, 0.06);
      burst(1.8, 0.5 * near, 90, 'lowpass', d + 0.3, 0.2);
    },
    correct() { arp([660, 880, 1320], 0.08, 'triangle', 0.2); },
    wrong() { tone('square', 240, 180, 0.25, 0.08); tone('square', 180, 120, 0.35, 0.08, 0.2); },
    click() { tone('sine', 900, 900, 0.05, 0.1); },
    toggleMute() {
      muted = !muted; localStorage.setItem('skyrunner-muted', muted ? '1' : '0');
      if (master) master.gain.value = muted ? 0 : 0.7;
      return muted;
    },
  };
})(window.SR = window.SR || {});
