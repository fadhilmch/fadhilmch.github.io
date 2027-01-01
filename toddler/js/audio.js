// Sound for the toddler tools.
//
// Everything here is synthesised with the Web Audio API, so the tools ship with
// no audio files and nothing to license. Each sound is a recipe: a short
// description of the oscillators, noise and envelopes that make it. A recipe can
// carry `src` instead, and then a recorded file plays in its place: that is the
// one change needed to swap the synth for real recordings.

let ctx = null;

export function audio() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === "suspended") ctx.resume();
  return ctx;
}

let bus = null;

function master() {
  const c = audio();
  if (!c) return null;
  if (bus) return bus;
  // One shared output: a gentle gain, then a limiter, so three quick taps stack
  // up without clipping and a child mashing bubbles never distorts.
  const g = c.createGain();
  g.gain.value = 0.85;
  const comp = c.createDynamicsCompressor();
  comp.threshold.value = -16;
  comp.knee.value = 4;
  comp.ratio.value = 20;
  comp.attack.value = 0.001;
  comp.release.value = 0.15;
  g.connect(comp).connect(c.destination);
  bus = g;
  return g;
}

// A tap can land before the audio context is awake, which is how the first sound
// on a phone goes missing: the node is scheduled on a context that is still
// suspended and never plays. Everything audible goes through here, so a
// suspended context resumes first and the sound is scheduled once it runs.
function withAudio(make) {
  const c = audio();
  if (!c) return;
  if (c.state === "running") {
    make(c);
    return;
  }
  const run = () => make(c);
  const resumed = c.resume();
  if (resumed && typeof resumed.then === "function") resumed.then(run).catch(() => {});
  else run();
}

function osc(c, type, freq, t0, dur, gain, out, glideTo) {
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t0);
  if (glideTo) o.frequency.exponentialRampToValueAtTime(Math.max(20, glideTo), t0 + dur);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t0 + Math.min(0.03, dur * 0.3));
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g).connect(out);
  o.start(t0);
  o.stop(t0 + dur + 0.02);
  return o;
}

function noise(c, t0, dur, gain, out, filterType, f0, f1, q) {
  const n = Math.floor(c.sampleRate * dur);
  const buf = c.createBuffer(1, n, c.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
  const src = c.createBufferSource();
  src.buffer = buf;
  const g = c.createGain();
  g.gain.value = gain;
  const f = c.createBiquadFilter();
  f.type = filterType || "bandpass";
  f.frequency.setValueAtTime(f0, t0);
  if (f1) f.frequency.exponentialRampToValueAtTime(f1, t0 + dur);
  f.Q.value = q == null ? 1 : q;
  src.connect(f).connect(g).connect(out);
  src.start(t0);
  return src;
}

// Each recipe: (ctx, t, out) => void
const RECIPES = {
  // ---- animals
  Cat: (c, t, out) => {
    const f = c.createBiquadFilter(); f.type = "bandpass"; f.frequency.value = 900; f.Q.value = 2.4;
    f.connect(out);
    const o = osc(c, "sawtooth", 640, t, 0.42, 0.16, f, 470);
    o.frequency.setValueAtTime(470, t + 0.3);
    o.frequency.exponentialRampToValueAtTime(560, t + 0.42);
  },
  Dog: (c, t, out) => {
    noise(c, t, 0.09, 0.35, out, "bandpass", 900, 400, 0.9);
    osc(c, "square", 200, t, 0.11, 0.14, out, 110);
    noise(c, t + 0.16, 0.08, 0.28, out, "bandpass", 820, 380, 0.9);
    osc(c, "square", 190, t + 0.16, 0.1, 0.12, out, 105);
  },
  Cow: (c, t, out) => {
    const f = c.createBiquadFilter(); f.type = "lowpass";
    f.frequency.setValueAtTime(900, t); f.frequency.exponentialRampToValueAtTime(420, t + 0.7);
    f.connect(out);
    osc(c, "sawtooth", 155, t, 0.72, 0.2, f, 118);
  },
  Duck: (c, t, out) => {
    osc(c, "square", 330, t, 0.13, 0.12, out, 240);
    const o2 = osc(c, "square", 320, t + 0.16, 0.12, 0.1, out, 235);
    o2.frequency.setValueAtTime(330, t + 0.16);
  },
  Sheep: (c, t, out) => {
    const o = c.createOscillator(); const g = c.createGain();
    const lfo = c.createOscillator(); const lg = c.createGain();
    o.type = "sawtooth"; o.frequency.setValueAtTime(400, t);
    lfo.frequency.value = 19; lg.gain.value = 26; lfo.connect(lg).connect(o.frequency);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.14, t + 0.05);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.5);
    o.connect(g).connect(out); o.start(t); o.stop(t + 0.52);
    lfo.start(t); lfo.stop(t + 0.52);
  },
  Pig: (c, t, out) => {
    noise(c, t, 0.1, 0.22, out, "bandpass", 700, 300, 1.2);
    osc(c, "sawtooth", 210, t, 0.16, 0.13, out, 130);
  },
  // ---- vehicles
  Car: (c, t, out) => {
    const f = c.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = 420;
    f.connect(out);
    osc(c, "sawtooth", 95, t, 0.6, 0.1, f, 78);
    noise(c, t, 0.6, 0.06, out, "bandpass", 500, 700, 0.7);
  },
  Train: (c, t, out) => {
    osc(c, "sine", 440, t, 0.65, 0.1, out);
    osc(c, "sine", 660, t, 0.65, 0.07, out);
    osc(c, "sine", 554, t + 0.34, 0.4, 0.06, out);
  },
  Boat: (c, t, out) => {
    osc(c, "sawtooth", 132, t, 0.75, 0.12, out);
    osc(c, "sawtooth", 198, t, 0.75, 0.09, out);
  },
  Bike: (c, t, out) => {
    [0, 0.16].forEach((d) => {
      osc(c, "sine", 1900, t + d, 0.34, 0.07, out);
      osc(c, "sine", 2600, t + d, 0.24, 0.045, out);
    });
  },
  Bus: (c, t, out) => {
    osc(c, "square", 262, t, 0.42, 0.1, out);
    osc(c, "square", 330, t, 0.42, 0.08, out);
  },
  // ---- instruments
  Drum: (c, t, out) => {
    noise(c, t, 0.12, 0.3, out, "lowpass", 1400, 300, 0.7);
    osc(c, "sine", 130, t, 0.22, 0.22, out, 62);
  },
  Xylophone: (c, t, out) => {
    osc(c, "sine", 880, t, 0.5, 0.16, out);
    osc(c, "sine", 2640, t, 0.18, 0.04, out);
  },
  Flute: (c, t, out) => {
    osc(c, "sine", 659, t, 0.6, 0.13, out);
    noise(c, t, 0.6, 0.02, out, "highpass", 2200, null, 0.6);
  },
  Bell: (c, t, out) => {
    osc(c, "sine", 1046, t, 1.1, 0.1, out);
    osc(c, "sine", 1568, t, 0.7, 0.05, out);
    osc(c, "sine", 2093, t, 0.45, 0.03, out);
  },
  Shaker: (c, t, out) => {
    noise(c, t, 0.13, 0.22, out, "highpass", 3200, null, 0.8);
    noise(c, t + 0.15, 0.11, 0.16, out, "highpass", 3000, null, 0.8);
  },
  Piano: (c, t, out) => {
    osc(c, "triangle", 523, t, 1.0, 0.14, out);
    osc(c, "sine", 1046, t, 0.6, 0.05, out);
    osc(c, "sine", 1570, t, 0.3, 0.025, out);
  },
};

const files = new Map();
const players = new Map();

// A recipe with `src` plays the recorded file instead of the synth. Registering a
// file is the whole swap: registerFile("Cow", "/toddler/audio/cow.mp3").
export function registerFile(id, src) {
  files.set(id, src);
  const player = new Audio();
  player.preload = "auto";
  player.src = src;
  players.set(id, player);
}

export function registerFiles(map) {
  for (const [id, src] of Object.entries(map)) registerFile(id, src);
}

// Warm the samples while the child is still looking at the page, so the first tap
// is not the one that waits for a download. A file that will not load leaves its
// synth recipe in place.
export function preloadFiles() {
  for (const [id, player] of players) {
    player.addEventListener("error", () => {
      players.delete(id);
      files.delete(id);
    }, { once: true });
    player.load();
  }
}

export function hasSound(id) {
  return RECIPES[id] !== undefined || files.has(id);
}

export function play(id, when) {
  const c = audio();
  if (!c) return;
  const out = master();
  if (!out) return;
  const t = (when || c.currentTime) + 0.01;
  const player = players.get(id);
  if (player) {
    try { player.currentTime = 0; } catch { /* not seekable yet, just play */ }
    player.volume = 0.8;
    player.play().catch(() => {});
    return;
  }
  const r = RECIPES[id];
  if (r) r(c, t, out);
}

export function cheer() {
  withAudio((c) => {
    const out = master();
    const t = c.currentTime + 0.02;
    [523, 659, 784, 1046].forEach((freq, i) => osc(c, "sine", freq, t + i * 0.105, 0.24, 0.075, out));
  });
}

// A struck tone rather than a bare sine: the fundamental carries the pitch and
// the octave, twelfth and seventeenth give it the wooden ring of a marimba. Fast
// attack, long decay, so the note is still sounding after the pop has gone.
function struck(c, freq, t0, dur, peak, out) {
  const voice = c.createGain();
  voice.gain.setValueAtTime(0.0001, t0);
  voice.gain.exponentialRampToValueAtTime(peak, t0 + 0.006);
  voice.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  voice.connect(out);
  [[1, "triangle", 1], [2, "sine", 0.4], [3, "sine", 0.18], [5, "sine", 0.06]].forEach(([mult, type, amp]) => {
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq * mult, t0);
    g.gain.value = amp;
    o.connect(g).connect(voice);
    o.start(t0);
    o.stop(t0 + dur + 0.02);
  });
}

export function note(freq, dur) {
  withAudio((c) => struck(c, freq, c.currentTime + 0.02, dur || 0.9, 0.5, master()));
}

// Pop: the sound a bubble makes as it goes. A short filtered noise burst for the
// skin breaking, then a sine that falls from above the note into it, so the pop
// lands on the same pitch the bubble is about to ring at.
export function pop(freq) {
  withAudio((c) => {
    const out = master();
    const t = c.currentTime + 0.005;
    noise(c, t, 0.07, 0.5, out, "bandpass", 2200, 700, 0.9);
    osc(c, "sine", freq * 2.4, t, 0.12, 0.32, out, freq * 0.9);
  });
}
