// Sleep by age: the sleep a child that age usually gets, turned into a day.
//
// The totals come from the AASM advisory and the NHS page on how much sleep a
// baby needs (data/sleep-0-36m.json). Awake time is not a separate guideline: it
// is 24 hours minus the sleep total, split across the stretches between sleeps,
// so the page can never contradict its own numbers.

import { SLEEP_SCENE } from "./art.js";

const DATA_URL = "/data/sleep-0-36m.json";

const MOON = '<svg class="sl-ico" viewBox="0 0 16 16" aria-hidden="true"><path d="M11 2.2a6 6 0 1 0 0 11.6 7 7 0 0 1 0-11.6z" fill="currentColor"/></svg>';
const SUN = '<svg class="sl-ico" viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="3.3" fill="currentColor"/><g stroke="currentColor" stroke-width="1.4" stroke-linecap="round"><path d="M8 1.2v1.9M8 12.9v1.9M1.2 8h1.9M12.9 8h1.9M3.4 3.4l1.3 1.3M11.3 11.3l1.3 1.3M12.6 3.4l-1.3 1.3M4.7 11.3l-1.3 1.3"/></g></svg>';

const el = {
  age: document.getElementById("sl-age"),
  range: document.getElementById("sl-range"),
  naps: document.getElementById("sl-naps"),
  bt: document.getElementById("sl-bt"),
  wk: document.getElementById("sl-wk"),
  result: document.getElementById("sl-result"),
  day: document.getElementById("sl-day"),
  total: document.getElementById("sl-total"),
  table: document.getElementById("sl-table"),
  title: document.getElementById("sl-title"),
};

let data = null;
let naps = 2;

const hhmm = (v) => {
  const [h, m] = (v || "0:0").split(":").map(Number);
  return h + (m || 0) / 60;
};
const hrs = (h) => {
  const t = Math.round(h * 60);
  return `${Math.floor(t / 60)} h ${String(t % 60).padStart(2, "0")}`;
};
const hrsShort = (h) => {
  const t = Math.round(h * 60);
  const H = Math.floor(t / 60), M = t % 60;
  if (H === 0) return `${M} min`;
  return M ? `${H} h ${String(M).padStart(2, "0")}` : `${H} h`;
};

function bandFor(age) {
  return data.bands.find((b) => age >= b.min && age <= b.max) || data.bands[data.bands.length - 1];
}

function clearSchedule(message) {
  el.result.textContent = message;
  el.day.replaceChildren();
  el.total.textContent = "";
}

function render() {
  if (!data) return;
  const age = el.age.valueAsNumber;
  if (!Number.isInteger(age) || !el.age.validity.valid) {
    el.title.textContent = "A sample day";
    el.table.querySelector(".is-now")?.classList.remove("is-now");
    return clearSchedule("Enter a whole number of months from 0 to 36.");
  }
  const band = bandFor(age);
  el.title.textContent = `A day at ${age} month${age === 1 ? "" : "s"}`;
  // by age table
  el.table.innerHTML = data.bands.map((b) => {
    const now = b === band;
    return `<tr class="${now ? "is-now" : ""}"><td>${b.label}</td><td>${b.total[0]}–${b.total[1]} h</td>` +
      `<td>${b.naps[0] === b.naps[1] ? b.naps[0] : b.naps[0] + "–" + b.naps[1]}</td></tr>`;
  }).join("");

  const [totalMin, totalMax] = band.total;
  const bt = hhmm(el.bt.value), wk = hhmm(el.wk.value);
  if (!el.bt.value || !el.wk.value || bt === wk) {
    return clearSchedule("Choose a bedtime and a different wake time.");
  }
  if (bt < wk && bt >= 5) {
    return clearSchedule("Choose a bedtime after wake time, or an early-morning bedtime before 05:00.");
  }
  const night = bt > wk ? 24 - bt + wk : wk - bt;
  if (night < 5 || night > 15) {
    return clearSchedule("Choose a night between 5 and 15 hours long.");
  }
  // Aim for the midpoint while reserving at least 30 minutes for daytime sleep.
  const target = (totalMin + totalMax) / 2;
  const napMinutes = Math.round(Math.max(30, (target - night) * 60) / naps);
  const napLen = napMinutes / 60;
  const total = night + napLen * naps;
  if (Math.round(total * 60) > totalMax * 60) {
    return clearSchedule(`Choose a shorter night to fit naps within ${totalMax} hours of sleep.`);
  }
  const awake = (24 - total) / (naps + 1);

  const awakeMin = (24 - totalMax) / (naps + 1);
  const awakeMax = (24 - totalMin) / (naps + 1);
  el.result.innerHTML = `<section class="ui-result">
    <div class="ui-result__scene">${SLEEP_SCENE}</div>
    <p class="ui-eyebrow">${age} months · ${naps} nap${naps === 1 ? "" : "s"}</p>
    <h2 class="ui-result__value">${hrsShort(awakeMin)}–${hrsShort(awakeMax)}</h2>
    <p class="ui-result__note">Estimated time awake between sleeps. ${band.total[0]}–${band.total[1]} hours of
      sleep in a day at this age (${band.src}), across ${naps + 1} stretches.</p>
    <dl class="ui-result__figures">
      <div class="ui-result__figure"><dt><i class="ui-result__dot" style="--dot:var(--l6)"></i>Night</dt><dd>${hrsShort(night)}</dd></div>
      <div class="ui-result__figure"><dt>Naps</dt><dd>${naps} × ${hrsShort(napLen)}</dd></div>
    </dl></section>`;

  // the day: 00:00 to 24:00
  const p = (h) => (h / 24) * 100;
  const block = (a, b, cls) => {
    const blocks = [];
    while (a < b) {
      const start = a % 24;
      const end = Math.min(b, a + (24 - start));
      blocks.push(`<span class="sl-block ${cls || ""}" style="left:${p(start).toFixed(2)}%;width:${Math.max(0.6, p(end - a)).toFixed(2)}%"></span>`);
      a = end;
    }
    return blocks.join("");
  };
  const ticks = [0, 6, 12, 18, 24]
    .map((h) => `<span style="left:${p(h)}%;${h === 24 ? "transform:translateX(-100%)" : ""}">${String(h).padStart(2, "0")}</span>`)
    .join("");

  let rows = `<div class="sl-row"><span class="sl-name">${MOON}Night</span><span class="sl-track">`
    + (bt < wk
      ? block(bt, wk, "sl-block--night")
      : block(0, wk, "sl-block--night") + block(bt, 24, "sl-block--night"))
    + `</span></div>`;

  let cursor = wk + awake;
  for (let i = 1; i <= naps; i++) {
    const start = cursor;
    const end = start + napLen;
    rows += `<div class="sl-row"><span class="sl-name">${SUN}Nap ${i}</span><span class="sl-track">`
      + block(start, end) + `</span></div>`;
    cursor = end + awake;
  }

  el.day.innerHTML = `<div class="sl-axis"><span></span><div class="sl-ticks">${ticks}</div></div>` + rows;
  el.total.innerHTML = `Sleep in 24 hours <b>${hrs(total)}</b> across ${naps + 1} stretches`;
}

el.age.addEventListener("input", () => {
  el.range.value = Math.max(0, Math.min(36, Number(el.age.value) || 0));
  render();
});
el.range.addEventListener("input", () => {
  el.age.value = el.range.value;
  render();
});
el.naps.addEventListener("click", (e) => {
  const b = e.target.closest(".ui-option");
  if (!b) return;
  naps = Number(b.dataset.value);
  el.naps.querySelectorAll(".ui-option").forEach((o) =>
    o.setAttribute("aria-pressed", o === b ? "true" : "false"));
  render();
});
el.bt.addEventListener("change", render);
el.wk.addEventListener("change", render);

(async function boot() {
  try {
    const res = await fetch(DATA_URL);
    data = await res.json();
  } catch {
    el.result.innerHTML = `<section class="ui-result"><p class="ui-eyebrow">Offline</p>
      <h2 class="ui-result__value">No sleep data</h2>
      <p class="ui-result__note">The age table did not load, so the day cannot be drawn.</p></section>`;
    return;
  }
  render();
})();

window.__sl = { render };
