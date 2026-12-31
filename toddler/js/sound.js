import { ANIMALS, VEHICLES, INSTRUMENTS, CHIPS, ARCS } from "./art.js";
import { audio, cheer, play, preloadFiles, registerFiles } from "./audio.js";
import { setupFullScreen } from "./fullscreen.js";

// The board: three sets, six sounds each. `word` is what the tile says when it
// plays; `lane` is the palette lane the picture is cut from.
function pick(art, names) {
  return Object.fromEntries(names.map((n) => [n, art[n]]));
}

const SETS = {
  Animals: {
    art: ANIMALS,
    lane: { Cat: "l2", Dog: "l0", Cow: "l6", Duck: "l5", Sheep: "l3", Pig: "l1" },
    say: { Cat: "Meow!", Dog: "Woof!", Cow: "Moo!", Duck: "Quack!", Sheep: "Baa!", Pig: "Oink!" },
  },
  Vehicles: {
    art: pick(VEHICLES, ["Motorcycle", "Train", "Fire truck", "Boat", "Bike", "Bus"]),
    lane: { Motorcycle: "l0", Train: "l2", "Fire truck": "l1", Boat: "l4", Bike: "l1", Bus: "l5" },
    say: { Motorcycle: "Vroom!", Train: "Choo choo!", "Fire truck": "Wee-oo!", Boat: "Toot toot!", Bike: "Ring ring!", Bus: "Honk!" },
  },
  Instruments: {
    art: INSTRUMENTS,
    lane: { Drum: "l2", Xylophone: "l6", Flute: "l5", Bell: "l3", Shaker: "l1", Piano: "l4" },
    say: { Drum: "Boom!", Xylophone: "Ding!", Flute: "Toot!", Bell: "Ring!", Shaker: "Shh-shh!", Piano: "Plink!" },
  },
};


// Recorded clips, credited in /toddler/audio/LICENSES.md. A sound with no clip
// keeps its synth recipe, so the board always has a voice.
registerFiles({
  Bell: "/toddler/audio/bell.mp3",
  "Fire truck": "/toddler/audio/firetruck.mp3",
  Motorcycle: "/toddler/audio/motorcycle.mp3",
  Bike: "/toddler/audio/bike.mp3",
  Boat: "/toddler/audio/boat.mp3",
  Bus: "/toddler/audio/bus.mp3",
  Cat: "/toddler/audio/cat.mp3",
  Cow: "/toddler/audio/cow.mp3",
  Dog: "/toddler/audio/dog.mp3",
  Drum: "/toddler/audio/drum.mp3",
  Duck: "/toddler/audio/duck.mp3",
  Flute: "/toddler/audio/flute.mp3",
  Piano: "/toddler/audio/piano.mp3",
  Pig: "/toddler/audio/pig.mp3",
  Shaker: "/toddler/audio/shaker.mp3",
  Sheep: "/toddler/audio/sheep.mp3",
  Train: "/toddler/audio/train.mp3",
  Xylophone: "/toddler/audio/xylophone.mp3",
});
preloadFiles();

const TOTAL = Object.values(SETS).reduce((n, s) => n + Object.keys(s.art).length, 0);

const el = {
  board: document.getElementById("sb-board"),
  fsBoard: document.getElementById("sb-fs-board"),
  chips: document.getElementById("sb-chips"),
  modes: document.getElementById("sb-modes"),
  cats: document.getElementById("sb-fs-cats"),
  count: document.getElementById("sb-count"),
  catName: document.getElementById("sb-catname"),
  prompt: document.getElementById("sb-prompt"),
  promptText: document.getElementById("sb-prompt-text"),
  tap: document.getElementById("sb-tap"),
  play: document.getElementById("sb-play"),
  fsScore: document.getElementById("sb-fs-score"),
  fsTap: document.getElementById("sb-fs-tap"),
};

let cat = "Animals";
let mode = "find";
let target = null;
let found = false;
let timers = new Map();
let audioUnlocked = false;
let clueCount = 0;
let lastClue = null;

document.addEventListener("pointerdown", unlockAudio, { capture: true, once: true });
document.addEventListener("click", unlockAudio, { capture: true, once: true });
function unlockAudio(event) {
  if (audioUnlocked) return;
  audioUnlocked = true;
  audio();
  const target = event.target.closest?.(".sb-tile, .sb-tap, #sb-fs-tap, [data-cat]");
  if (!target) playClue();
}

let sequence;
document.querySelectorAll(".sb-chip-ico").forEach((s) => { s.innerHTML = CHIPS[s.dataset.chip] || ""; });

function tileHTML(name, set, live) {
  const say = set.say[name] || name;
  return `<button class="sb-tile${live ? " is-live" : ""}" type="button" data-name="${name}"
    style="--lane-tint:var(--${set.lane[name]})" aria-label="${name}, says ${say.replace(/"/g, "")}">
    <span class="tt-sticker sb-sticker">tap</span>
    <span class="sb-figure">${set.art[name]}<span class="sb-say">${say}</span>${ARCS}</span>
    <span class="sb-word">${name}</span></button>`;
}

function paint() {
  clearTimeout(sequence);
  clearTimeout(timers.get("next"));
  const set = SETS[cat];
  const names = Object.keys(set.art);
  el.board.innerHTML = names.map((n) => tileHTML(n, set, false)).join("");
  if (el.fsBoard) el.fsBoard.innerHTML = names.map((n) => tileHTML(n, set, false)).join("");
  el.catName.textContent = cat;
  el.count.textContent = `${names.length} sounds · ${TOTAL} in the board`;
  document.querySelectorAll("[data-cat]").forEach((b) =>
    b.setAttribute("aria-pressed", b.dataset.cat === cat ? "true" : "false"));

  if (mode === "free") clearTarget();
  else newTarget();
}

// Free play: no target, no reward. Every tile just makes its sound.
function clearTarget() {
  found = false;
  target = null;
  clearTimeout(timers.get("hint"));
  el.prompt.hidden = true;
  el.fsScore.textContent = "Free play";
  document.querySelectorAll(".sb-tile").forEach((t) => t.classList.remove("is-target", "is-hint", "is-found"));
}

function newTarget() {
  if (mode !== "find") return;
  found = false;
  el.prompt.hidden = false;
  const names = Object.keys(SETS[cat].art);
  const others = names.filter((n) => n !== target);
  target = others[Math.floor(Math.random() * others.length)] || names[0];
  el.fsTap.innerHTML = el.tap.innerHTML = SETS[cat].art[target];
  el.fsScore.textContent = `Find the ${target.toLowerCase()}!`;
  el.promptText.textContent = `Tap the ${target.toLowerCase()}!`;
  el.prompt.style.setProperty("--prompt-lane", `var(--${SETS[cat].lane[target]})`);
  document.querySelectorAll(".sb-tile").forEach((t) => {
    t.classList.toggle("is-target", t.dataset.name === target);
    t.classList.remove("is-hint", "is-found");
  });
  clearTimeout(timers.get("hint"));
  timers.set("hint", setTimeout(() => {
    document.querySelectorAll(`.sb-tile[data-name="${target}"]`).forEach((t) => t.classList.add("is-hint"));
  }, 5000));
  if (audioUnlocked) playClue();
}

function playClue() {
  if (!target) return;
  play(target);
  clueCount++;
  lastClue = target;
}

function clearLive(tile) {
  tile.classList.remove("is-live");
}

function tap(tile, demo = false) {
  const name = tile.dataset.name;
  if (!demo) clearTimeout(sequence);
  const correct = mode === "find" && !demo && !found && name === target;
  if (!correct) play(name);
  document.querySelectorAll(".sb-tile.is-live").forEach(clearLive);
  tile.classList.add("is-live");
  if (!matchMedia("(prefers-reduced-motion: reduce)").matches) {
    tile.querySelector(".sb-figure").animate([
      { transform: "scale(1)" },
      { transform: "translateY(-8%) rotate(-7deg) scale(1.07)" },
      { transform: "rotate(5deg)" },
      { transform: "scale(1)" },
    ], { duration: 420, easing: "ease-out" });
  }
  const t = timers.get("live");
  if (t) clearTimeout(t);
  timers.set("live", setTimeout(() => tile.classList.remove("is-live"), 1400));
  if (correct) {
    found = true;
    clearTimeout(timers.get("hint"));
    tile.classList.add("is-found");
    cheer();
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setTimeout(() => tile.classList.remove("is-found"), 1000);
    } else {
      const colors = ["var(--l0)", "var(--l1)", "var(--l2)", "var(--l3)", "var(--l4)", "var(--l5)", "var(--l6)"];
      const bounds = tile.getBoundingClientRect();
      const layer = tile.closest("dialog") || document.body;
      const centerX = bounds.left + bounds.width / 2;
      const centerY = bounds.top + bounds.height / 2;
      for (let i = 0; i < 12; i++) {
        const star = document.createElement("span");
        star.className = "sb-burst-star";
        star.style.left = `${centerX}px`;
        star.style.top = `${centerY}px`;
        star.style.setProperty("--star-color", `color-mix(in srgb, ${getComputedStyle(tile).getPropertyValue("--lane-tint")} 55%, ${colors[i % colors.length]})`);
        layer.append(star);
        const angle = (Math.PI * 2 * i) / 12 - Math.PI / 2;
        const distance = Math.max(160 + (i % 3) * 18, Math.max(bounds.width, bounds.height) * 1.25);
        const x = Math.cos(angle) * distance;
        const y = Math.sin(angle) * distance;
        star.animate([
          { transform: "translate(-50%, -50%) scale(.5)", opacity: 1 },
          { transform: `translate(calc(-50% + ${x}px), calc(-50% + ${y}px)) rotate(${i % 2 ? 24 : -24}deg) scale(1)`, opacity: 0 },
        ], { duration: 800, easing: "ease-out" });
        setTimeout(() => star.remove(), 820);
      }
      tile.querySelector(".sb-figure").animate([
        { transform: "scale(1)" }, { transform: "translateY(-12%) rotate(-10deg) scale(1.16)" },
        { transform: "rotate(7deg) scale(1.05)" }, { transform: "scale(1)" },
      ], { duration: 520, easing: "ease-out" });
      setTimeout(() => tile.classList.remove("is-found"), 1000);
    }
    el.promptText.textContent = el.fsScore.textContent = `You found the ${name.toLowerCase()}!`;
    const n = timers.get("next");
    if (n) clearTimeout(n);
    timers.set("next", setTimeout(newTarget, 1500));
  }
}

function bindBoard(root) {
  if (!root) return;
  root.addEventListener("click", (e) => {
    const tile = e.target.closest(".sb-tile");
    if (tile) tap(tile);
  });
}

bindBoard(el.board);
bindBoard(el.fsBoard);

function setMode(next) {
  mode = next;
  document.body.dataset.sbMode = mode;
  document.querySelectorAll("[data-mode]").forEach((b) =>
    b.setAttribute("aria-pressed", b.dataset.mode === mode ? "true" : "false"));
  const lede = document.querySelector(".tools-page__lede");
  if (lede) {
    lede.textContent = mode === "free"
      ? "Tap any picture to hear its sound."
      : "Can you find the matching picture?";
  }
  paint();
}

if (el.modes) {
  el.modes.addEventListener("click", (e) => {
    const b = e.target.closest("[data-mode]");
    if (!b || b.dataset.mode === mode) return;
    setMode(b.dataset.mode);
  });
}

el.chips.addEventListener("click", (e) => {
  const b = e.target.closest("[data-cat]");
  if (!b) return;
  cat = b.dataset.cat;
  paint();
});

if (el.cats) {
  el.cats.innerHTML = ["Animals", "Vehicles", "Instruments"]
    .map((c) => `<button class="fs-cat" type="button" data-cat="${c}">
      <span class="fs-cat-ico">${CHIPS[c] || ""}</span><span>${c}</span></button>`).join("");
  el.cats.addEventListener("click", (e) => {
    const b = e.target.closest("[data-cat]");
    if (!b) return;
    cat = b.dataset.cat;
    paint();
  });
}

[el.tap, el.fsTap].forEach((button) => button.addEventListener("click", playClue));

el.play.addEventListener("click", () => {
  clearTimeout(sequence);
  clearTimeout(timers.get("next"));
  clearTimeout(timers.get("hint"));
  let i = 0;
  function next() {
    tap(el.board.children[i++], true);
    if (i < el.board.children.length) sequence = setTimeout(next, 700);
    else newTarget();
  }
  next();
});

const fs = setupFullScreen({
  overlay: document.getElementById("sb-fs"),
  openBtn: document.getElementById("sb-fs-open"),
  exitBtn: document.getElementById("sb-fs-exit"),
  onOpen: () => {
    clearTimeout(sequence);
    if (audioUnlocked && mode === "find") playClue();
  },
});

// A test hook: lets the harness drive the board without guessing at internals.
window.__sb = { get cat() { return cat; }, get mode() { return mode; }, get target() { return target; }, get clues() { return clueCount; }, get lastClue() { return lastClue; }, fs };
paint();
