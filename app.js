(() => {
"use strict";
const S = window.STREETS || [], SUM = window.SUMMARY || {}, MAP = window.MAP || null;
const G = SUM.group_label || {};
const GROUPS = ["sov", "dup", "ret", "mem", "oth"];
const $ = s => document.querySelector(s);
const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
const norm = s => String(s || "").toLowerCase().replace(/ё/g, "е").replace(/[^а-яa-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();
const STOP = /(?<![а-я])(улица|улицы|переулок|проезд|площадь|бульвар|набережная|проспект|тупик|шоссе|аллея|ул|пер)(?![а-я])/g;
const key = s => norm(s).replace(STOP, "").replace(/\s+/g, " ").trim();

/* ---------- имя улицы в году Y ---------- */
function nameAt(s, y) {
  for (const e of s.e) if (e[0] > y) return {name: e[1], group: e[3], until: e[0], exact: e[5]};
  return null; // называлась как сейчас (или дата прежних имён неизвестна)
}

/* ---------- поиск ---------- */
const IDX = S.map(s => ({s, k: [key(s.n), ...s.f.map(f => key(f[0]))]}));
const q = $("#q"), sugg = $("#sugg");
let cur = -1, items = [];
function search(text) {
  const t = key(text);
  if (t.length < 2) return [];
  const res = [];
  for (const it of IDX) {
    let best = 9, hit = null;
    it.k.forEach((k, j) => {
      const p = k.indexOf(t);
      if (p < 0) return;
      const orig = j === 0 ? it.s.n : it.s.f[j - 1][0];
      const sc = (j === 0 ? 0 : 2) + (p === 0 ? 0 : 1) + (k === t ? -1 : 0) - (/улица/i.test(orig) ? 0.3 : 0);
      if (sc < best) { best = sc; hit = j; }
    });
    if (hit !== null) res.push({s: it.s, via: hit,
      sc: best + (it.s.f.length ? 0 : 0.5) - (/ЦАО|Центральный/.test(it.s.o) ? 0.4 : 0) - 0.1 * Math.min(it.s.e.length, 3)});
  }
  res.sort((a, b) => a.sc - b.sc || a.s.n.localeCompare(b.s.n, "ru"));
  return res.slice(0, 9);
}
function hl(name, text) {
  const t = norm(text).split(" ").filter(w => w.length > 1 && !w.match(STOP));
  let out = esc(name);
  for (const w of t) {
    const re = new RegExp("(" + w.replace(/е/g, "[её]").replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + ")", "i");
    out = out.replace(re, "<mark>$1</mark>");
  }
  return out;
}
function renderSugg() {
  items = search(q.value);
  cur = -1;
  if (!items.length) { sugg.hidden = true; q.setAttribute("aria-expanded", "false"); return; }
  sugg.innerHTML = items.map((r, i) => {
    const was = r.via > 0 ? `<span class="was">раньше: ${hl(r.s.f[r.via - 1][0], q.value)}</span>` : "";
    return `<li role="option" id="o${i}" aria-selected="false" data-i="${r.s.i}">${r.via === 0 ? hl(r.s.n, q.value) : esc(r.s.n)}${was}</li>`;
  }).join("");
  sugg.hidden = false; q.setAttribute("aria-expanded", "true");
}
function pick(i) { sugg.hidden = true; q.setAttribute("aria-expanded", "false"); show(S[i], true); }
q.addEventListener("input", renderSugg);
q.addEventListener("keydown", ev => {
  if (sugg.hidden && ev.key === "ArrowDown") renderSugg();
  const lis = [...sugg.querySelectorAll("li")];
  if (ev.key === "ArrowDown" || ev.key === "ArrowUp") {
    ev.preventDefault();
    cur = (cur + (ev.key === "ArrowDown" ? 1 : -1) + lis.length) % lis.length;
    lis.forEach((l, j) => l.setAttribute("aria-selected", j === cur));
    q.setAttribute("aria-activedescendant", "o" + cur);
  } else if (ev.key === "Enter") {
    ev.preventDefault();
    if (items.length) pick(items[Math.max(cur, 0)].s.i);
  } else if (ev.key === "Escape") { sugg.hidden = true; }
});
sugg.addEventListener("click", ev => { const li = ev.target.closest("li"); if (li) pick(+li.dataset.i); });
document.addEventListener("click", ev => { if (!ev.target.closest(".search")) sugg.hidden = true; });
const DATED = S.filter(s => s.e.length);
$("#rnd").addEventListener("click", () => show(DATED[Math.floor(Math.random() * DATED.length)], true));

/* ---------- карточка ---------- */
const card = $("#card");
function show(s, focus) {
  if (!s) return;
  const evByOld = new Map(s.e.map(e => [e[1], e]));
  const lines = s.f.map(f => {
    const e = evByOld.get(f[0]);
    const y = f[1] ? (e && !e[5] ? `до ${centuryOf(f[1])}` : `до ${f[1]}`) : "дата не указана";
    return `<li class="gone"><span class="y">${esc(y)}</span><span class="nm">${esc(f[0])}</span></li>`;
  });
  const lastY = s.e.length ? s.e[s.e.length - 1][0] : null;
  lines.push(`<li class="now"><span class="y">${lastY ? "с " + lastY : "сейчас"}</span><span class="nm">${esc(s.n)}</span></li>`);
  const stamps = [...new Set(s.e.map(e => e[3] + "|" + e[4]))].map(x => {
    const [g, t] = x.split("|"); return `<span class="stamp g-${g}">${esc(t)}</span>`;
  }).join("");
  const who = s.pe ? `<p class="who">Названа в честь: <b>${esc(s.pe)}</b>${s.pd ? ", " + esc(s.pd) : ""}</p>` : "";
  const none = !s.f.length ? `<p>По данным статьи, эта улица имя не меняла.</p>` : "";
  card.innerHTML = `<h3>${esc(s.n)}</h3><p class="where">${esc([s.d, s.o].filter(Boolean).join(", "))}</p>
    ${none}${stamps ? `<div>${stamps}</div>` : ""}<ol class="tl">${lines.join("")}</ol>${who}
    <p class="src">Источник: <a href="${esc(s.u)}" target="_blank" rel="noopener">статья Википедии</a>${s.r ? ", версия от " + s.r.split("-").reverse().join(".") : ""}.
    ${s.p ? ` <a href="#map" data-locate="${s.i}">Показать на карте</a>` : ""}</p>`;
  if (focus) card.focus({preventScroll: false});
  selectOnMap(s.i);
  history.replaceState(null, "", "#street=" + encodeURIComponent(s.n));
}
function centuryOf(y) { const c = Math.floor(y / 100) + 1; return ["", "", "", "", "", "", "", "", "", "", "", "", "XII", "XIII", "XIV", "XV", "XVI", "XVII", "XVIII", "XIX", "XX"][c] + " века" || y; }
card.addEventListener("click", ev => {
  const a = ev.target.closest("[data-locate]");
  if (a) { ev.preventDefault(); $("#map").scrollIntoView(); zoomTo(S[+a.dataset.locate]); }
});

/* ---------- карта ---------- */
const svg = $("#svg"), NS = "http://www.w3.org/2000/svg", tip = $("#tip");
const els = [];
let VB = MAP ? [0, 0, MAP.w, MAP.h] : [0, 0, 1000, 1143];
const FULL = VB.slice();
function el(tag, attrs, parent) {
  const e = document.createElementNS(NS, tag);
  for (const k in attrs) e.setAttribute(k, attrs[k]);
  (parent || svg).appendChild(e); return e;
}
function drawMap() {
  svg.setAttribute("viewBox", VB.join(" "));
  const g0 = el("g", {"aria-hidden": "true"});
  if (MAP && MAP.osm) {
    if (MAP.park) el("path", {d: MAP.park, class: "park"}, g0);
    el("path", {d: MAP.c, class: "base-c"}, g0);
    el("path", {d: MAP.b, class: "base-b"}, g0);
    el("path", {d: MAP.a, class: "base-a"}, g0);
    if (MAP.rail) el("path", {d: MAP.rail, class: "rail"}, g0);
    if (MAP.river) el("path", {d: MAP.river, class: "river"}, g0);
  }
  if (MAP && MAP.kremlin) {
    const [kx, ky] = MAP.kremlin;
    el("circle", {cx: kx, cy: ky, r: 5, class: "kremlin"}, g0);
    const t = el("text", {x: kx + 9, y: ky + 4, class: "maplbl"}, g0); t.textContent = "Кремль";
  }
  const gl = el("g", {}), gd = el("g", {});
  for (const s of S) {
    if (!s.e.length) continue;
    if (s.l && s.l.length) {
      const p = el("path", {d: s.l.join(" "), class: "st", tabindex: "-1"}, gl);
      p.dataset.i = s.i; els.push([s, p]);
    } else if (s.p) {
      const c = el("circle", {cx: s.p[0], cy: s.p[1], r: 3.2, class: "dot"}, gd);
      c.dataset.i = s.i; els.push([s, c]);
    }
  }
}
function paint(y) {
  let diff = 0;
  for (const [s, e] of els) {
    const a = nameAt(s, y);
    const cls = a ? "diff " + a.group : "same";
    e.setAttribute("class", (e.tagName === "path" ? "st " : "dot ") + cls + (e.dataset.sel ? " sel" : ""));
    if (a) diff++;
  }
  $("#yr-out").textContent = y;
  const tot = els.length;
  $("#yr-help").textContent = y >= 2025
    ? `Сегодня. На карте ${tot} улиц с датированной историей имени.`
    : `В ${y} году ${diff} из ${tot} отмеченных улиц назывались не так, как сейчас.`;
  document.querySelectorAll(".jumps button").forEach(b => b.setAttribute("aria-pressed", +b.dataset.y === y));
}
const yr = $("#yr");
yr.addEventListener("input", () => paint(+yr.value));
document.querySelectorAll(".jumps button").forEach(b => b.addEventListener("click", () => { yr.value = b.dataset.y; paint(+b.dataset.y); }));
function tipFor(s, ev) {
  const y = +yr.value, a = nameAt(s, y);
  tip.innerHTML = a ? `<b>${esc(a.name)}</b>в ${y} году · сейчас ${esc(s.n)}` : `<b>${esc(s.n)}</b>${y >= 2025 ? "нынешнее имя" : "в " + y + " году называлась так же"}`;
  const r = svg.parentNode.getBoundingClientRect();
  tip.style.left = Math.min(ev.clientX - r.left + 14, r.width - 290) + "px";
  tip.style.top = (ev.clientY - r.top + 14) + "px";
  tip.hidden = false;
}
svg.addEventListener("pointermove", ev => {
  if (drag) return;
  const t = ev.target.closest(".st,.dot");
  if (t) tipFor(S[+t.dataset.i], ev); else tip.hidden = true;
});
svg.addEventListener("pointerleave", () => tip.hidden = true);
let selEl = null;
function selectOnMap(i) {
  if (selEl) { delete selEl.dataset.sel; selEl.classList.remove("sel"); }
  const hit = els.find(([s]) => s.i === i);
  selEl = hit ? hit[1] : null;
  if (selEl) { selEl.dataset.sel = 1; selEl.classList.add("sel"); selEl.parentNode.appendChild(selEl); }
}
function zoomTo(s) {
  let x, y;
  if (s.p) [x, y] = s.p;
  if (x == null) return;
  const w = FULL[2] / 5, h = FULL[3] / 5;
  VB = [x - w / 2, y - h / 2, w, h]; svg.setAttribute("viewBox", VB.join(" "));
}
/* масштаб и перетаскивание */
let drag = null, moved = false;
function zoom(f, cx, cy) {
  const [x, y, w, h] = VB;
  cx = cx ?? x + w / 2; cy = cy ?? y + h / 2;
  const nw = Math.min(FULL[2] * 1.2, Math.max(FULL[2] / 25, w * f)), nh = nw * h / w;
  VB = [cx - (cx - x) * nw / w, cy - (cy - y) * nh / h, nw, nh];
  svg.setAttribute("viewBox", VB.join(" "));
}
function toSvg(ev) {
  const r = svg.getBoundingClientRect();
  const sc = Math.max(VB[2] / r.width, VB[3] / r.height);
  const ox = (r.width * sc - VB[2]) / 2, oy = (r.height * sc - VB[3]) / 2;
  return [VB[0] + (ev.clientX - r.left) * sc - ox, VB[1] + (ev.clientY - r.top) * sc - oy, sc];
}
svg.addEventListener("wheel", ev => { ev.preventDefault(); const [x, y] = toSvg(ev); zoom(ev.deltaY > 0 ? 1.2 : 1 / 1.2, x, y); }, {passive: false});
svg.addEventListener("pointerdown", ev => { drag = {x: ev.clientX, y: ev.clientY, vb: VB.slice()}; moved = false; });
window.addEventListener("pointermove", ev => {
  if (!drag) return;
  const r = svg.getBoundingClientRect(), sc = Math.max(VB[2] / r.width, VB[3] / r.height);
  const dx = ev.clientX - drag.x, dy = ev.clientY - drag.y;
  if (Math.abs(dx) + Math.abs(dy) > 4) { moved = true; svg.classList.add("drag"); tip.hidden = true; }
  if (moved) { VB = [drag.vb[0] - dx * sc, drag.vb[1] - dy * sc, VB[2], VB[3]]; svg.setAttribute("viewBox", VB.join(" ")); }
});
window.addEventListener("pointerup", ev => {
  if (drag && !moved) {
    const t = ev.target.closest && ev.target.closest(".st,.dot");
    if (t) { show(S[+t.dataset.i]); tipFor(S[+t.dataset.i], ev); }
  }
  drag = null; svg.classList.remove("drag");
});
$("#zin").onclick = () => zoom(1 / 1.5);
$("#zout").onclick = () => zoom(1.5);
$("#zreset").onclick = () => { VB = FULL.slice(); svg.setAttribute("viewBox", VB.join(" ")); };

function legend(id) {
  const box = $(id); if (!box) return;
  box.innerHTML = GROUPS.map(g => `<li><i style="background:var(--${g})"></i>${esc(G[g] || g)}</li>`).join("")
    + (id === "#legend" ? `<li><i style="background:var(--same)"></i>то же имя, что сейчас</li>` : "");
}

/* ---------- график волн ---------- */
function chart() {
  const c = $("#chart"); if (!c || !SUM.years) return;
  const Y = SUM.years, ser = SUM.series, W = 1000, H = 330, L = 34, B = 26, T = 34;
  const tot = Y.map((_, i) => GROUPS.reduce((a, g) => a + (ser[g] ? ser[g][i] : 0), 0));
  const mx = Math.max(...tot), bw = (W - L) / Y.length, sy = v => (H - B - T) * v / mx;
  c.setAttribute("viewBox", `0 0 ${W} ${H}`);
  let h = "";
  for (let v = 0; v <= mx; v += mx > 60 ? 25 : 10) h += `<line x1="${L}" x2="${W}" y1="${H - B - sy(v)}" y2="${H - B - sy(v)}" stroke="#d6cdbc" stroke-width=".6"/><text class="ax" x="${L - 6}" y="${H - B - sy(v) + 4}" text-anchor="end">${v}</text>`;
  Y.forEach((y, i) => {
    let acc = 0;
    for (const g of GROUPS) {
      const v = ser[g] ? ser[g][i] : 0; if (!v) continue;
      h += `<rect x="${L + i * bw + .5}" y="${H - B - sy(acc + v)}" width="${bw - 1}" height="${sy(v)}" fill="var(--${g})"><title>${y}: ${G[g]} · ${v}</title></rect>`;
      acc += v;
    }
    if (y % 10 === 0) h += `<text class="ax" x="${L + i * bw + bw / 2}" y="${H - 8}" text-anchor="middle">${y}</text>`;
  });
  const ann = (y, txt, dy) => { const i = Y.indexOf(y); if (i < 0) return; const x = L + i * bw + bw / 2; h += `<line x1="${x}" x2="${x}" y1="${T - 8 + dy}" y2="${H - B - sy(tot[i]) - 3}" stroke="#1f1c18" stroke-width=".6"/><text class="ann" x="${x + 4}" y="${T - 12 + dy}">${txt}</text>`; };
  ann(1922, "1922", 0); ann(1960, "1960: Москва до МКАД", 22); ann(1993, "1993", 0);
  c.innerHTML = h;
}

/* ---------- игра ---------- */
function quiz() {
  const pool = S.flatMap(s => s.e.filter(e => (e[3] === "ret" || e[3] === "sov") && e[5] && e[0] >= 1918)
    .map(e => ({s, e}))).filter(x => x.e[2] === x.s.n || x.e[0] >= 1986);
  const olds = [...new Set(pool.map(x => x.e[1]))];
  let qs = [], k = 0, score = 0;
  const box = $("#quiz");
  const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  function start() {
    qs = shuffle(pool.slice()).filter((x, i, a) => a.findIndex(z => z.s.i === x.s.i) === i).slice(0, 8);
    k = 0; score = 0; ask();
  }
  function ask() {
    if (k >= qs.length) {
      box.innerHTML = `<p class="qq">${score} из ${qs.length}</p><p>${score >= 6 ? "Вы читаете Москву как старую карту." : score >= 3 ? "Неплохо: старые имена ещё узнаются." : "Город переписывали основательно, не только вы их не помните."}</p><button class="btn" id="qagain">Ещё раз</button>`;
      $("#qagain").onclick = start; return;
    }
    const {s, e} = qs[k];
    const opts = shuffle([e[1], ...shuffle(olds.filter(o => o !== e[1] && key(o) !== key(e[1]))).slice(0, 3)]);
    box.innerHTML = `<p class="qn">Вопрос ${k + 1} из ${qs.length}</p><p class="qq">Как называлась <b>${esc(e[2])}</b> до ${e[0]} года?</p>
      <div class="opts">${opts.map(o => `<button type="button">${esc(o)}</button>`).join("")}</div><p class="fb"></p>`;
    box.querySelectorAll(".opts button").forEach(b => b.onclick = () => {
      const ok = b.textContent === e[1];
      if (ok) score++;
      box.querySelectorAll(".opts button").forEach(x => { x.disabled = true; if (x.textContent === e[1]) x.classList.add("ok"); });
      if (!ok) b.classList.add("no");
      box.querySelector(".fb").innerHTML = `${ok ? "Верно." : "Нет."} ${esc(e[1])} → ${esc(e[2])}, ${e[0]}. <a href="${esc(s.u)}" target="_blank" rel="noopener">Статья</a> · <button type="button" class="btn" id="qnext">Дальше</button>`;
      $("#qnext").onclick = () => { k++; ask(); };
      $("#qnext").focus();
    });
    box.querySelector(".opts button").focus();
  }
  $("#qstart").onclick = start;
}

/* ---------- запуск ---------- */
document.querySelectorAll("[data-street]").forEach(b => b.addEventListener("click", () => {
  const s = S[+b.dataset.street]; show(s, true); $("#find").scrollIntoView();
}));
try { drawMap(); paint(+yr.value); } catch (err) { $("#mapnote").textContent = "Карта не загрузилась. Поиск, графики и списки работают без неё."; }
legend("#legend"); legend("#legend2");
try { chart(); } catch (err) { /* таблица по десятилетиям остаётся */ }
quiz();
const h = decodeURIComponent(location.hash || "");
const m = h.match(/^#street=(.+)$/);
if (m) { const s = S.find(x => x.n === m[1]); if (s) show(s); }
else { const t = S.find(x => x.n === "Мясницкая улица"); if (t) show(t); }
})();
