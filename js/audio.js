'use strict';
/* Effets sonores chiptune générés en direct (aucun fichier audio) */
const Sfx = (() => {
  let ctx = null, on = true;
  const ac = () => { if (!ctx) { try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { return null; } } if (ctx.state === 'suspended') ctx.resume(); return ctx; };
  function note(freq, start, dur, type = 'square', vol = 0.06) {
    const a = ac(); if (!a || !on) return;
    const o = a.createOscillator(), g = a.createGain();
    o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(vol, a.currentTime + start);
    g.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + start + dur);
    o.connect(g); g.connect(a.destination); o.start(a.currentTime + start); o.stop(a.currentTime + start + dur + 0.02);
  }
  const seq = (arr, step = 0.09, type, vol) => arr.forEach((f, i) => note(f, i * step, step * 1.6, type, vol));
  return {
    setOn(v) { on = v; },
    click()   { note(660, 0, 0.05); },
    done()    { seq([523, 784]); },
    undo()    { seq([392, 262], 0.07); },
    coin()    { seq([988, 1319], 0.06); },
    crit()    { seq([784, 988, 1175, 1568], 0.06); },
    level()   { seq([523, 659, 784, 1047, 784, 1047, 1319], 0.11); },
    perfect() { seq([659, 784, 988, 1319, 1568], 0.09, 'triangle', 0.09); },
    ko()      { seq([392, 330, 262, 196], 0.18, 'sawtooth', 0.05); },
    ach()     { seq([784, 988, 1175], 0.1, 'triangle', 0.09); },
    buy()     { seq([523, 659], 0.07); },
    err()     { note(150, 0, 0.18, 'sawtooth', 0.05); }
  };
})();
