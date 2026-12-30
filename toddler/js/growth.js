// Growth curve: a child's weight and length plotted on the WHO Child Growth
// Standards for 0-24 months, with the percentile the measurement lands on.
//
// The curve data is WHO's own LMS tables (data/who-0-24m.json). A percentile for
// any age is computed from L, M and S with the WHO formula, so the chart does not
// depend on a rounded printed table.

const DATA_URL = "/data/who-0-24m.json";
const STORE = "toddler.growth.v1";
const MAX_MONTH = 24;

const SCENE = '<svg viewBox="0 0 330 146" preserveAspectRatio="xMaxYMax slice" aria-hidden="true">'
  + '<path d="M96 146C164 146 190 118 244 110S330 70 330 44V146Z" fill="currentColor" opacity=".10"/>'
  + '<path d="M150 146C206 146 232 128 278 120S330 96 330 74V146Z" fill="currentColor" opacity=".13"/>'
  + '<path d="M206 146C248 146 268 136 300 130S330 116 330 102V146Z" fill="currentColor" opacity=".16"/>'
  + '<circle cx="292" cy="42" r="3" fill="currentColor" opacity=".22"/>'
  + '<circle cx="268" cy="66" r="2" fill="currentColor" opacity=".18"/></svg>';

const Z = { p3: -1.8807936, p15: -1.0364334, p50: 0, p85: 1.0364334, p97: 1.8807936 };

const el = {
  sex: document.getElementById("gc-sex"),
  dob: document.getElementById("gc-dob"),
  age: document.getElementById("gc-age"),
  md: document.getElementById("gc-md"),
  mw: document.getElementById("gc-mw"),
  mh: document.getElementById("gc-mh"),
  add: document.getElementById("gc-add"),
  hint: document.getElementById("gc-addhint"),
  rows: document.getElementById("gc-rows"),
  clear: document.getElementById("gc-clear"),
  measure: document.getElementById("gc-measure"),
  result: document.getElementById("gc-result"),
  chart: document.getElementById("gc-chart"),
  figcap: document.getElementById("gc-figcap"),
  title: document.getElementById("gc-charttitle"),
};

let data = null;
let measure = "Weight";
let state = { sex: "Boy", dob: "", measurements: [] };

// ---------------------------------------------------------------- maths
function erf(x) {
  const s = x < 0 ? -1 : 1;
  x = Math.abs(x);
  const a1 = 0.254829592, a2 = -0.284496736, a3 = 1.421413741,
        a4 = -1.453152027, a5 = 1.061405429, p = 0.3275911;
  const t = 1 / (1 + p * x);
  const y = 1 - ((((a5 * t + a4) * t + a3) * t + a2) * t + a1) * t * Math.exp(-x * x);
  return s * y;
}
function cdf(z) { return 0.5 * (1 + erf(z / Math.SQRT2)); }

function lmsAt(series, months) {
  const m = Math.max(0, Math.min(MAX_MONTH, months));
  const i = Math.min(Math.floor(m), MAX_MONTH - 1);
  const f = m - i;
  const a = series[i], b = series[i + 1] || series[i];
  const L = a[1] + (b[1] - a[1]) * f;
  const M = a[2] + (b[2] - a[2]) * f;
  const S = a[3] + (b[3] - a[3]) * f;
  return { L, M, S };
}
function xAt(L, M, S, z) {
  return Math.abs(L) > 1e-9 ? M * Math.pow(1 + L * S * z, 1 / L) : M * Math.exp(S * z);
}
function zScore(L, M, S, x) {
  return Math.abs(L) > 1e-9 ? (Math.pow(x / M, L) - 1) / (L * S) : Math.log(x / M) / S;
}

function monthsBetween(dobISO, whenISO) {
  const a = new Date(dobISO + "T00:00:00");
  const b = new Date(whenISO + "T00:00:00");
  if (isNaN(a) || isNaN(b) || b < a) return null;
  return (b - a) / (1000 * 60 * 60 * 24 * (365.25 / 12));
}

function fmtMonths(m) {
  const months = Math.round(m);
  if (months < 1) {
    const w = Math.max(0, Math.round(m * 4.345));
    return w <= 1 ? `${w} week old` : `${w} weeks old`;
  }
  if (months < 24) return `${months} month${months === 1 ? "" : "s"} old`;
  const y = Math.floor(months / 12);
  const r = months % 12;
  return `${y} yr${r ? ` ${r} mo` : ""} old`;
}

function ordinal(n) {
  const s = ["th", "st", "nd", "rd"];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}

// ---------------------------------------------------------------- state
function load() {
  try {
    const raw = localStorage.getItem(STORE);
    if (raw) {
      const s = JSON.parse(raw);
      if (s && Array.isArray(s.measurements)) {
        state = { ...s, sex: s.sex === "Girl" ? "Girl" : "Boy" };
      }
    }
  } catch { /* a blocked store just means nothing is remembered */ }
}
function save() {
  try { localStorage.setItem(STORE, JSON.stringify(state)); } catch { /* ignore */ }
}

function sorted() {
  return [...state.measurements].sort((a, b) => (a.date < b.date ? -1 : 1));
}

// ---------------------------------------------------------------- chart
function chart(series, opts) {
  const W = 560, H = 330;
  const ml = 34, mr = 44, mt = 24, mb = 48;
  const x0 = ml, x1 = W - mr, y0 = H - mb, y1 = mt;
  const maxY = opts.maxY;
  const sx = (m) => x0 + (m / MAX_MONTH) * (x1 - x0);
  const sy = (v) => y0 - (v / maxY) * (y0 - y1);

  const band = (lo, hi, op) => {
    const top = [], bot = [];
    for (let m = 0; m <= MAX_MONTH; m++) {
      const { L, M, S } = lmsAt(series, m);
      top.push([sx(m), sy(xAt(L, M, S, hi))]);
      bot.push([sx(m), sy(xAt(L, M, S, lo))]);
    }
    const d = "M" + top.map((p) => p.map((n) => n.toFixed(1)).join(",")).join("L") +
              "L" + bot.reverse().map((p) => p.map((n) => n.toFixed(1)).join(",")).join("L") + "Z";
    return `<path d="${d}" fill="var(--accent)" opacity="${op}"/>`;
  };
  const line = (z, w, op) => {
    const pts = [];
    for (let m = 0; m <= MAX_MONTH; m++) {
      const { L, M, S } = lmsAt(series, m);
      pts.push([sx(m), sy(xAt(L, M, S, z))]);
    }
    const d = "M" + pts.map((p) => p.map((n) => n.toFixed(1)).join(",")).join("L");
    return `<path d="${d}" fill="none" stroke="var(--accent)" stroke-width="${w}" opacity="${op}" stroke-linecap="round"/>`;
  };

  let g = "";
  // grid
  for (let m = 0; m <= MAX_MONTH; m += 3) {
    g += `<line x1="${sx(m).toFixed(1)}" y1="${y1}" x2="${sx(m).toFixed(1)}" y2="${y0}" stroke="currentColor" stroke-width="1" opacity=".08"/>`;
    if (m % 6 === 0) {
      g += `<text class="gc-ax" x="${sx(m).toFixed(1)}" y="${y0 + 15}" text-anchor="middle">${m}</text>`;
    }
  }
  const yStep = opts.yStep;
  for (let v = 0; v <= maxY; v += yStep) {
    g += `<line x1="${x0}" y1="${sy(v).toFixed(1)}" x2="${x1}" y2="${sy(v).toFixed(1)}" stroke="currentColor" stroke-width="1" opacity=".08"/>`;
    g += `<text class="gc-ax" x="${x0 - 8}" y="${(sy(v) + 3.5).toFixed(1)}" text-anchor="end">${v}</text>`;
  }
  g += `<text class="gc-ax gc-ax--lab" x="${(x0 + x1) / 2}" y="${H - 4}" text-anchor="middle">AGE IN MONTHS</text>`;
  g += `<text class="gc-ax gc-ax--unit" x="${x0 - 8}" y="${y1 - 8}" text-anchor="end">${opts.unit}</text>`;

  const bands = band(Z.p3, Z.p97, 0.07) + band(Z.p15, Z.p85, 0.1) + line(Z.p50, 1.6, 0.45);

  // the child
  let pts = "";
  const shown = opts.points;
  shown.forEach((p, i) => {
    const last = i === shown.length - 1;
    const cx = sx(p.month), cy = sy(p.value);
    pts += `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${last ? 5 : 3.6}"
      fill="var(--accent)" stroke="var(--panel)" stroke-width="${last ? 2 : 1.4}"/>`;
    if (last) {
      const label = opts.label(p.value);
      const w = label.length * 6.2 + 14;
      const lx = Math.min(cx + 12, x1 - w);
      const ly = Math.max(cy - 26, y1 + 2);
      pts += `<g class="gc-flag"><rect x="${lx.toFixed(1)}" y="${ly.toFixed(1)}" width="${w.toFixed(1)}" height="20" rx="6"/>` +
             `<path d="M${lx.toFixed(1)} ${(ly + 12).toFixed(1)}l-6 4 6 4z"/>` +
             `<text class="gc-lab" x="${(lx + w / 2).toFixed(1)}" y="${(ly + 14).toFixed(1)}" text-anchor="middle">${label}</text></g>`;
    }
  });

  return `<svg class="gc-chart" viewBox="0 0 ${W} ${H}" role="img"
    aria-label="${opts.aria}">${g}${bands}${pts}</svg>`;
}

// ---------------------------------------------------------------- render
function render() {
  el.sex.querySelectorAll(".ui-option").forEach((o) =>
    o.setAttribute("aria-pressed", String(o.dataset.value === state.sex)));
  if (!data) return;
  const { sex } = state;
  const key = sex === "Boy" ? "boys" : "girls";
  const isWeight = measure === "Weight";
  const series = data[key][isWeight ? "weight" : "length"];
  const unit = isWeight ? "kg" : "cm";
  const yStep = isWeight ? 4 : 20;
  const label = (v) => `${v.toFixed(isWeight ? 1 : 1)} ${unit}`;

  el.title.textContent = isWeight ? "Weight for age" : "Length for age";

  const dob = el.dob.value || state.dob;
  const rows = sorted();
  const points = rows
    .map((r) => ({ ...r, month: monthsBetween(dob, r.date), value: isWeight ? r.weight : r.height }))
    .filter((r) => r.month != null && r.value != null && r.value !== "");

  const inRange = points.filter((p) => p.month <= MAX_MONTH && p.month >= 0);
  const maxY = Math.ceil(Math.max(isWeight ? 16 : 95, ...inRange.map((point) => point.value)) / yStep) * yStep;
  const latest = inRange[inRange.length - 1];

  // answer card
  if (!latest) {
    el.result.innerHTML = `<section class="ui-result">
      <p class="ui-eyebrow">${sex} · ${dob ? fmtMonths(Math.max(0, monthsBetween(dob, todayISO()) || 0)) : "no birth date"}</p>
      <h2 class="ui-result__value">Add a measurement</h2>
      <p class="ui-result__note">Type a ${isWeight ? "weight" : "height"} and the date, and the curve answers with the percentile.</p>
    </section>`;
  } else {
    const { L, M, S } = lmsAt(series, latest.month);
    const z = zScore(L, M, S, latest.value);
    const pct = Math.max(0.1, Math.min(99.9, cdf(z) * 100));
    const median = xAt(L, M, S, 0);
    const diff = latest.value - median;
    const band = Math.abs(z) <= 1 ? "close to the middle" : Math.abs(z) <= 2 ? "inside the usual band" : "outside the usual band";
    const note = `${band} for ${sex === "Boy" ? "boys" : "girls"} of the same age. ` +
      `The middle for ${fmtMonths(latest.month).replace(" old", "")} is ${median.toFixed(1)} ${unit}, ` +
      `so this is ${diff >= 0 ? "up" : "down"} ${Math.abs(diff).toFixed(1)} ${unit} from it.`;
    el.result.innerHTML = `<section class="ui-result">
      <div class="ui-result__scene">${SCENE}</div>
      <p class="ui-eyebrow">${sex} · ${fmtMonths(latest.month)}</p>
      <h2 class="ui-result__value">${ordinal(Math.round(pct))} percentile</h2>
      <p class="ui-result__note">${note}</p>
      <dl class="ui-result__figures">
        <div class="ui-result__figure"><dt><i class="ui-result__dot" style="--dot:var(--l6)"></i>${isWeight ? "Weight" : "Height"}</dt><dd>${latest.value.toFixed(1)} ${unit}</dd></div>
        <div class="ui-result__figure"><dt>Middle</dt><dd>${median.toFixed(1)} ${unit}</dd></div>
      </dl></section>`;
  }

  el.chart.innerHTML = chart(series, {
    maxY, yStep, unit, points: inRange, label,
    aria: `WHO ${sex.toLowerCase()} ${isWeight ? "weight" : "length"} for age with ${inRange.length} measurement${inRange.length === 1 ? "" : "s"} plotted`,
  });

  el.figcap.innerHTML = `WHO ${sex === "Boy" ? "boys" : "girls"}, ${isWeight ? "weight" : "length"} for age, 0–24 months.<br>` +
    `Bands: 3rd, 15th, 50th, 85th and 97th percentile.`;

  // measurement rows
  if (rows.length === 0) {
    el.rows.innerHTML = `<li><span class="gc-date">No measurements yet</span><span class="gc-nums">Add one above</span></li>`;
  } else {
    el.rows.innerHTML = sorted().reverse().map((r, i) => {
      const d = new Date(r.date + "T00:00:00");
      const when = d.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
      const bits = [];
      if (r.weight != null) bits.push(`${Number(r.weight).toFixed(1)} kg`);
      if (r.height != null) bits.push(`${Number(r.height).toFixed(1)} cm`);
      return `<li class="${i === 0 ? "is-last" : ""}"><span class="gc-date">${when}</span><span class="gc-nums">${bits.join(" · ")}</span></li>`;
    }).join("");
  }

  // the age line under the birth date
  el.age.textContent = "";
  if (dob) {
    const m = monthsBetween(dob, todayISO());
    el.age.textContent = m == null ? "" : fmtMonths(Math.max(0, m)) + " today.";
  }
}

function todayISO() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

// ---------------------------------------------------------------- events
el.sex.addEventListener("click", (e) => {
  const b = e.target.closest(".ui-option");
  if (!b) return;
  state.sex = b.dataset.value;
  save();
  render();
});

el.measure.addEventListener("click", (e) => {
  const b = e.target.closest(".ui-option");
  if (!b) return;
  measure = b.dataset.value;
  el.measure.querySelectorAll(".ui-option").forEach((o) =>
    o.setAttribute("aria-pressed", o === b ? "true" : "false"));
  render();
});

el.dob.addEventListener("change", () => {
  if (!el.dob.reportValidity()) return;
  state.dob = el.dob.value;
  save();
  render();
});

el.add.addEventListener("click", () => {
  if (![el.dob, el.md, el.mw, el.mh].every((field) => field.reportValidity())) return;
  const date = el.md.value;
  const weight = el.mw.value === "" ? null : Number(el.mw.value);
  const height = el.mh.value === "" ? null : Number(el.mh.value);
  if (weight == null && height == null) {
    el.hint.textContent = "Add a weight or a height first.";
    return;
  }
  const m = monthsBetween(el.dob.value, date);
  if (m == null) {
    el.hint.textContent = "That date is before the birth date.";
    return;
  }
  state.dob = el.dob.value;
  const existing = state.measurements.find((row) => row.date === date);
  if (existing) {
    existing.weight = weight ?? existing.weight;
    existing.height = height ?? existing.height;
  } else {
    state.measurements.push({ date, weight, height });
  }
  save();
  el.mw.value = "";
  el.mh.value = "";
  el.hint.textContent = m > MAX_MONTH
    ? `Saved. This chart stops at 24 months, so the point is listed but not plotted.`
    : `Saved: ${weight != null ? weight + " kg" : ""}${weight != null && height != null ? " · " : ""}${height != null ? height + " cm" : ""} at ${fmtMonths(m)}.`;
  render();
});

el.clear.addEventListener("click", () => {
  state.measurements = [];
  save();
  el.hint.textContent = "All measurements cleared.";
  render();
});

// ---------------------------------------------------------------- boot
async function boot() {
  load();
  el.dob.value = state.dob;
  el.md.value = todayISO();
  el.dob.max = el.md.max = el.md.value;
  render();
  try {
    const res = await fetch(DATA_URL);
    data = await res.json();
  } catch {
    el.result.innerHTML = `<section class="ui-result"><p class="ui-eyebrow">Offline</p>
      <h2 class="ui-result__value">No curve data</h2>
      <p class="ui-result__note">The WHO tables did not load, so the chart cannot be drawn.</p></section>`;
    return;
  }
  render();
}
boot();

window.__gc = { get state() { return state; }, render };
