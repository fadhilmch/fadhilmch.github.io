import { note, pop } from "./audio.js";
import { setupFullScreen } from "./fullscreen.js";

const lanes = ["l0", "l1", "l4", "l3", "l5", "l6", "l2", "l0"];

const SCALES = {
  Pentatonic: [0, 2, 4, 7, 9, 12, 14, 16],
  Major: [0, 2, 4, 5, 7, 9, 11, 12],
  Minor: [0, 2, 3, 5, 7, 8, 10, 12],
};
const NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
const ROOT = { C: 72, D: 74, F: 77, G: 79 };

const el = {
  root: document.getElementById("mb-root"),
  scale: document.getElementById("mb-scale"),
  n: document.getElementById("mb-n"),
  range: document.getElementById("mb-range"),
  field: document.getElementById("mb-field"),
  fsField: document.getElementById("mb-fs-field"),
  keys: document.getElementById("mb-keys"),
  score: document.getElementById("mb-score"),
  fsScore: document.getElementById("mb-fs-score"),
  now: document.getElementById("mb-now"),
  wave: document.getElementById("mb-wave"),
  all: document.getElementById("mb-all"),
};

let scale = "Pentatonic";
let count = 6;
const popped = new Set();
let restore;
let sequence;
let burstTimers = [];
let returnTimers = [];
let celebrationTimers = [];

function clearRoundTimers() {
  [...burstTimers, ...returnTimers, ...celebrationTimers].forEach(clearTimeout);
  burstTimers = [];
  returnTimers = [];
  celebrationTimers = [];
}

function notes() {
  const base = ROOT[el.root.value] || 72;
  const set = SCALES[scale] || SCALES.Pentatonic;
  return set.slice(0, count).map((semi, i) => {
    const midi = base + semi;
    const name = NAMES[midi % 12] + (Math.floor(midi / 12) - 1);
    const freq = 440 * Math.pow(2, (midi - 69) / 12);
    return { i, midi, name, freq };
  });
}

// Pick the largest circles that fit. Flex wrapping centres the last row.
function layout(field) {
  const w = field.clientWidth;
  const h = field.clientHeight;
  if (!w || !h) return;
  // A pop changes the score text, not the field. Re-laying out on every paint
  // moved the bubbles under a finger that was already on its way down.
  const key = w + "x" + h + ":" + count;
  if (field.dataset.layoutKey === key) return;
  field.dataset.layoutKey = key;
  let diameter = 0;
  let columns = 1;
  for (let n = 1; n <= count; n++) {
    const size = Math.min(w / n, h / Math.ceil(count / n));
    if (size > diameter) {
      diameter = size;
      columns = n;
    }
  }
  field.style.setProperty("--columns", columns);
  field.style.setProperty("--bubble", Math.floor(diameter * 0.88) + "px");
}

const fields = [el.field, el.fsField];
const observer = new ResizeObserver(entries => entries.forEach(entry => layout(entry.target)));
fields.forEach(field => observer.observe(field));

function face(i) {
  const eyes = i % 3 === 2
    ? '<path d="M5.5 9q1.5-1.5 3 0" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linecap="round"/><circle cx="16" cy="9" r="1.5" fill="currentColor"/><circle cx="16.5" cy="8.5" r=".45" fill="white"/>'
    : '<circle cx="7" cy="9" r="1.5" fill="currentColor"/><circle cx="7.5" cy="8.5" r=".45" fill="white"/><circle cx="16" cy="9" r="1.5" fill="currentColor"/><circle cx="16.5" cy="8.5" r=".45" fill="white"/>';
  const mouth = i % 3 === 1
    ? '<circle cx="11.5" cy="14" r="1.8" fill="currentColor"/>'
    : '<path d="M7.5 13q4 5 8 0" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linecap="round"/>';
  return `<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="4.5" cy="13" r="1.6" fill="color-mix(in srgb, var(--lane) 65%, #a3324f)"/><circle cx="19.5" cy="13" r="1.6" fill="color-mix(in srgb, var(--lane) 65%, #a3324f)"/>${eyes}${mouth}</svg>`;
}

function paint() {
  clearTimeout(sequence);
  clearRoundTimers();
  const ns = notes();
  const buttons = ns.map(n => `<button class="mb-bubble" type="button"
    data-i="${n.i}" data-freq="${n.freq}" data-name="${n.name}"
    style="--lane:var(--${lanes[n.i]});--float-delay:${n.i * -0.47}s;--float-duration:${3 + n.i % 3}s" aria-label="${n.name}" aria-pressed="false"><span class="mb-inner">${face(n.i)}<i class="mb-sparkle" aria-hidden="true">✦</i></span></button>`).join("");
  for (const field of fields) {
    field.innerHTML = buttons;
    layout(field);
  }
  el.keys.innerHTML = ns.map(n => `<li>${n.name.replace(/\d/g, "")}</li>`).join("");
  el.now.textContent = "Tap a bubble";
  reset();
}

function reset() {
  clearTimeout(restore);
  clearRoundTimers();
  restore = null;
  fields.forEach(field => field.querySelectorAll(".mb-bubble").forEach(btn => btn.classList.remove("is-celebrating", "is-bursting", "is-returned", "is-returning")));
  popped.clear();
  updateScore();
}

function updateScore() {
  for (const field of fields) {
    [...field.children].forEach((btn, i) => {
      btn.classList.toggle("is-popped", popped.has(i));
      btn.setAttribute("aria-pressed", String(popped.has(i)));
    });
  }
  const countText = `${popped.size} of ${count} popped`;
  el.score.textContent = popped.size === count ? "All popped!" : countText;
  el.fsScore.removeAttribute("aria-label");
  el.fsScore.innerHTML = Array.from({ length: count }, (_, i) => `<i class="mb-dot${popped.has(i) ? " is-filled" : ""}" style="--lane:var(--${lanes[i]})"></i>`).join("") + `<span class="visually-hidden">${countText}</span>`;
}

function setNow(n) {
  el.now.innerHTML = `Last popped <b>${n.name}</b> · ${Math.round(n.freq)} Hz`;
}

function flashWave() {
  if (!el.wave) return;
  const bars = el.wave.querySelectorAll("i");
  bars.forEach((b) => {
    b.style.height = 5 + Math.random() * 17 + "px";
    b.style.opacity = 0.35 + Math.random() * 0.55;
  });
}

function popBubble(btn) {
  if (!btn) return;
  const i = Number(btn.dataset.i);
  const freq = Number(btn.dataset.freq);
  const name = btn.dataset.name;
  note(freq);
  if (!popped.has(i)) {
    pop(freq);
    popped.add(i);
    setNow({ name, freq });
    // A popped bubble stays gone for the rest of the round: the field empties
    // as the child works through it, which is the progress they can see.
    for (const field of fields) {
      field.querySelector(`[data-i="${i}"]`).classList.add("is-bursting");
    }
  }
  flashWave();
  updateScore();
  if (popped.size === count && !restore) {
    restore = setTimeout(endRound, 700);
  }
}

// The end of a round: every bubble gone, so the whole set comes back together
// with the rising arpeggio. That is the reward for clearing the field, and it
// starts the next round without the child having to do anything.
function endRound() {
  restore = null;
  const ns = notes();
  popped.clear();
  for (const field of fields) {
    field.querySelectorAll(".mb-bubble").forEach(btn => {
      btn.classList.remove("is-bursting", "is-returned", "is-celebrating");
      btn.classList.add("is-returning");
    });
  }
  updateScore();
  el.now.textContent = "New round";
  ns.forEach((n, index) => celebrationTimers.push(setTimeout(() => note(n.freq), index * 140)));
  celebrationTimers.push(setTimeout(() => {
    for (const field of fields) field.querySelectorAll(".mb-bubble").forEach(btn => btn.classList.remove("is-returning"));
  }, 700));
}

function popAll() {
  clearTimeout(sequence);
  clearRoundTimers();
  reset();
  let i = 0;
  function next() {
    popBubble(el.field.children[i++]);
    if (i < count) sequence = setTimeout(next, 230);
  }
  next();
}

fields.forEach(root => {
  root.addEventListener("click", e => {
    const b = e.target.closest(".mb-bubble");
    if (!b) return;
    clearTimeout(sequence);
    popBubble(b);
  });
});

el.scale.addEventListener("click", (e) => {
  const b = e.target.closest(".ui-option");
  if (!b) return;
  scale = b.dataset.value;
  el.scale.querySelectorAll(".ui-option").forEach((o) =>
    o.setAttribute("aria-pressed", o === b ? "true" : "false"));
  paint();
});

el.root.addEventListener("change", paint);

function setCount(v) {
  count = Math.max(3, Math.min(8, Math.round(Number(v)) || 6));
  el.n.value = count;
  el.range.value = count;
  el.range.style.setProperty("--p", ((count - 3) / 5) * 100 + "%");
  paint();
}
el.n.addEventListener("change", () => setCount(el.n.value));
el.range.addEventListener("input", () => setCount(el.range.value));

el.all.addEventListener("click", popAll);
if (el.fsAll) el.fsAll.addEventListener("click", popAll);

if (el.wave) {
  el.wave.innerHTML = [8, 15, 22, 12, 19, 9, 16, 11, 20, 7]
    .map((h, i) => `<i style="height:${h}px;opacity:${[0.35, 0.6, 0.9, 0.5, 0.8, 0.4, 0.65, 0.45, 0.85, 0.3][i]}"></i>`)
    .join("");
}

const fs = setupFullScreen({
  overlay: document.getElementById("mb-fs"),
  openBtn: document.getElementById("mb-fs-open"),
  exitBtn: document.getElementById("mb-fs-exit"),
});

window.__mb = { get count() { return count; }, get popped() { return popped.size; }, fs };
setCount(6);
