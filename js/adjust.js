'use strict';
// ---------- Plan anpassen: Einheiten verschieben, Abweichungen erkennen, eigene Übungswahl ----------
const dz = n => String(n).replace('.', ',');
const dBetween = (a, b) => Math.round((new Date(b + 'T12:00:00') - new Date(a + 'T12:00:00')) / 864e5);
// offene Einheiten in Planreihenfolge
const openSeq = () => { const a = []; S.plan.weeks.forEach(wk => wk.sessions.forEach((_, s) => { if (!isDone(wk.n, s)) a.push({ w: wk.n, s }); })); return a; };

// Verschieben: 'all' = alle folgenden Einheiten um dieselbe Anzahl Tage (Rhythmus bleibt),
// 'need' = folgende Einheiten nur, wenn sie sonst am selben oder einem früheren Tag lägen
function planShift(w, s, to, mode) {
  const seq = openSeq(), i0 = seq.findIndex(x => x.w === w && x.s === s); if (i0 < 0) return [];
  const delta = dBetween(sessDate(w, s).k, to), out = []; let prev = null;
  seq.slice(i0).forEach((x, i) => {
    const from = sessDate(x.w, x.s).k, nk = mode === 'all' ? addDays(from, delta) : i === 0 ? to : from > prev ? from : addDays(prev, 1);
    prev = nk; if (nk !== from) out.push({ ...x, from, to: nk });
  });
  return out;
}
function applyShift(ch) { S.plan.dt = S.plan.dt || {}; ch.forEach(c => { S.plan.dt[c.w + '-' + c.s] = c.to; }); save(); }
function moveModal(w, s, pre) {
  const k0 = sessDate(w, s).k, t = todayK(), start = k0 < t ? t : addDays(k0, 1), opts = Array.from({ length: 7 }, (_, i) => addDays(start, i));
  const busy = new Set(openSeq().filter(x => !(x.w === w && x.s === s)).map(x => sessDate(x.w, x.s).k)), ses = S.plan.weeks[w - 1].sessions[s];
  S.ui.mv = { w, s, to: opts.includes(pre) ? pre : opts[0], mode: (S.ui.mv && S.ui.mv.mode) || 'all' };
  const rd = (v, b, d) => `<label class="tg"><input type="radio" name="mvmode" value="${v}" ${S.ui.mv.mode === v ? 'checked' : ''}><span><b>${b}</b><small>${d}</small></span></label>`;
  modal(`<div class="rowc"><h3>Einheit verschieben</h3><button class="x" data-a="mclose">✕</button></div>
  <p class="mut">${ses.name}: ${ses.focus} · geplant ${dLbl(k0)}${k0 < t ? ' (verpasst)' : ''}</p>
  <h4>Neuer Tag</h4><div class="chips">${opts.map(k => `<label class="chip"><input type="radio" name="mvto" value="${k}" ${k === S.ui.mv.to ? 'checked' : ''}><span>${dLbl(k)}${k === t ? ' · heute' : ''}${busy.has(k) ? ' · Training' : ''}</span></label>`).join('')}</div>
  <h4>Folgende Einheiten</h4>
  ${rd('all', 'Alle mitverschieben', 'Der restliche Plan rückt um dieselbe Anzahl Tage nach hinten, deine Ruhetage zwischen den Einheiten bleiben erhalten.')}
  ${rd('need', 'Nur so weit wie nötig', 'Folgende Einheiten bleiben an ihrem Tag, außer sie lägen sonst am selben oder einem früheren Tag.')}
  <div id="mvprev"></div><button class="btn" data-a="mvok">Verschieben</button>`);
  mvPreview();
}
function mvPreview() {
  const m = S.ui.mv, ch = planShift(m.w, m.s, m.to, m.mode), el = $('#mvprev'); if (!el) return;
  const last = ch[ch.length - 1], late = S.profile.compDate && last && last.to > S.profile.compDate;
  el.innerHTML = `<h4>Vorschau</h4>${ch.slice(0, 6).map(c => `<div class="fe"><span>W${c.w} · ${S.plan.weeks[c.w - 1].sessions[c.s].name}</span><span>${dLbl(c.from)} → <b>${dLbl(c.to)}</b></span></div>`).join('')}${ch.length > 6 ? `<p class="mut">+ ${ch.length - 6} weitere Einheiten · Planende neu ${dLbl(last.to)}</p>` : ''}${late ? `<div class="sys warn">⚠ Die letzte Einheit läge nach deinem Wettkampf (${dLbl(S.profile.compDate)}). Wähle besser „Nur so weit wie nötig“.</div>` : ''}`;
}

// Live-Autoregulation: weicht ein abgehakter Satz einer Hauptübung deutlich vom Plan ab, werden die restlichen Sätze
// aus der Tagesform neu berechnet und vorgeschlagen (der Nutzer entscheidet)
function liveDev(ii, k) {
  const { w, s } = S.ui.sess, it = S.plan.weeks[w - 1].sessions[s].items[ii], li = S.logs[w][s].items[ii], x = li.sets[k], ps = itemSets(it, w), p = ps[k];
  S.ui.adj = null; if (it.role !== 'main' || !p || !(x.w > 0) || !x.rpe || !(x.r > 0) || x.r > 10) return;
  const d = x.rpe - p.rpe, miss = x.r < p.reps; if (!(d >= 1 || miss || d <= -1.5)) return;
  const est = e1of(x.w, x.r, x.rpe);
  const ch = li.sets.map((y, j) => ({ y, j })).filter(o => o.j > k && !o.y.done && ps[o.j]).map(o => ({ j: o.j, from: o.y.w, to: Math.max(20, rnd(est * pct(ps[o.j].reps, ps[o.j].rpe))) })).filter(c => Math.abs(c.to - c.from) >= 2.5);
  if (ch.length) S.ui.adj = { w, s, ii, ch, txt: `Satz ${k + 1} war ${d > 0 || miss ? 'schwerer' : 'leichter'} als geplant (${x.r} Wdh @ RPE ${dz(x.rpe)} statt ${p.reps} @ ${dz(p.rpe)}).` };
}
function adjCard(w, s, ii) {
  const a = S.ui.adj; if (!a || a.w !== w || a.s !== s || a.ii !== ii) return '';
  return `<div class="sys"><div class="sys-t">TAGESFORM</div><p>${a.txt} Restliche Sätze an deine Tagesform anpassen?</p><p class="mut">${a.ch.map(c => `Satz ${c.j + 1}: ${dz(c.from)} → <b>${dz(c.to)} kg</b>`).join(' · ')}</p><div class="nav"><button class="btn sm ghost" data-a="adjno">Nein, wie geplant</button><button class="btn sm" data-a="adjok">Anpassen</button></div></div>`;
}

// Nach dem Abschluss: Ist-Leistung der Hauptübungen gegen den Plan, Vorschläge zur Bestätigung
function sessionDev(w, s) {
  const ses = S.plan.weeks[w - 1].sessions[s], L = S.logs[w][s], by = {}, props = [];
  ses.items.forEach((it, ii) => {
    if (it.role !== 'main') return; const ps = itemSets(it, w);
    L.items[ii].sets.forEach((x, k) => {
      const p = ps[k]; if (!x.done || !p || !(x.w > 0) || !(x.r > 0)) return;
      const t = by[it.lift] = by[it.lift] || { est: [], rd: [], miss: 0 };
      if (x.r <= 10 && x.rpe) t.est.push(e1of(x.w, x.r, x.rpe) / EX[it.ex].f); if (x.rpe) t.rd.push(x.rpe - p.rpe); if (x.r < p.reps) t.miss++;
    });
  });
  Object.entries(by).forEach(([l, t]) => {
    const old = S.e1[l], est = t.est.length ? med(t.est) : 0, dev = est ? est / old - 1 : 0, rd = avg(t.rd);
    const why = `${t.rd.length ? `Ø RPE ${rd >= 0 ? '+' : ''}${dz(r1(rd))} gegenüber Plan` : 'Ohne RPE-Angaben'}${t.miss ? `, ${t.miss} ${t.miss === 1 ? 'Satz' : 'Sätze'} mit weniger Wiederholungen` : ''}`;
    if (Math.abs(dev) >= .03) {
      const nw = r1(Math.min(old * 1.07, Math.max(old * .93, est)));
      props.push({ type: 'e1', lift: l, value: nw, t: `${LIFTS[l]} lief ${dev > 0 ? 'besser' : 'schwerer'} als geplant`, d: `${why}. Geschätztes Max ${dz(r1(old))} → ${dz(nw)} kg, die Lasten der kommenden Einheiten ${dev > 0 ? 'steigen' : 'sinken'} um ca. ${Math.max(1, Math.abs(Math.round((nw / old - 1) * 100)))} %.` });
    } else if (t.miss >= 2) props.push({ type: 'sets', lift: l, week: Math.min(S.plan.weeks.length, w + 1), t: `${LIFTS[l]}: Wiederholungen verfehlt`, d: `${why}. Nächste Woche ein Satz weniger, damit du die Vorgaben schaffst.` });
  });
  return { props, checked: Object.keys(by).length };
}
function devHtml(dv) {
  if (!dv.checked) return '';
  if (!dv.props.length) return '<p class="okc">✔ Hauptübungen im Plan – keine Anpassung nötig.</p>';
  return `<div class="card left"><h4>Abweichung vom Plan erkannt</h4><p class="mut">Soll der Plan angepasst werden? Wähle aus, was übernommen wird.</p>${dv.props.map((p, i) => `<label class="tg"><input type="checkbox" data-dev="${i}" checked><span><b>${p.t}</b><small>${p.d}</small></span></label>`).join('')}<button class="btn sm" data-a="devok">Ausgewählte übernehmen</button></div>`;
}
function applyDev(p) {
  if (p.type === 'e1') S.e1[p.lift] = p.value;
  if (p.type === 'sets') { const m = S.mods[p.week] = S.mods[p.week] || {}; m[p.lift] = Math.min(m[p.lift] || 0, -1); }
}

// Eigene Übungswahl: Varianten der Hauptübung bzw. Zubehör derselben Kategorie, gefiltert nach Beschwerden
function swapOpts(it) {
  const inj = S.profile.injuries || [], e0 = EX[it.ex]; let ids;
  if (it.role === 'main') { if (it.ex === COMP[it.lift]) return []; ids = Object.keys(EX).filter(id => !EX[id].acc && EX[id].f && EX[id].l === it.lift && id !== COMP[it.lift]); }
  else { if (!e0.cat) return []; ids = Object.keys(EX).filter(id => EX[id].acc && EX[id].cat === e0.cat && EX[id].l.includes(it.lift)); }
  ids = ids.filter(id => id === it.ex || !blocked(EX[id], inj));
  return ids.length > 1 ? ids : [];
}
function setEx(it, to) { it.ex = to; if (it.role !== 'main' && EX[to].rep) { it.rep = EX[to].rep; it.reps = EX[to].rep[0]; } }
function swapApply(always) {
  const { w, s } = S.ui.sess, { ii, to } = S.ui.sw, it = S.plan.weeks[w - 1].sessions[s].items[ii], from = it.ex;
  if (always) {
    const sw = (S.prefs = S.prefs || { swap: {} }).swap = S.prefs.swap || {}, orig = Object.keys(sw).find(k => sw[k] === from) || from;
    if (to === orig) delete sw[orig]; else sw[orig] = to;
  }
  setEx(it, to);
  const li = S.logs[w][s].items[ii], dn = li.sets.filter(x => x.done); li.ex = to;
  li.sets = dn.concat(itemSets(it, w).slice(dn.length).map(x => ({ w: plannedLoad(it, x, w) || 0, r: x.reps, rpe: x.rpe, done: false })));
  if (always) rebuildFuture(w + 1);
  S.ui.sw = null; S.ui.adj = null; save();
}
function prefsCard() {
  const sw = (S.prefs || {}).swap || {}, e = Object.entries(sw).filter(([a, b]) => EX[a] && EX[b]);
  return `<div class="card"><h4>Eigene Übungswahl</h4>${e.length ? e.map(([a, b]) => `<div class="fe"><span>${EX[a].n} → <b>${EX[b].n}</b></span><button class="x" data-a="swdel" data-k="${a}">✕</button></div>`).join('') : '<p class="mut">Noch keine. Tippe in einer Quest auf den Namen einer Variante oder Zubehörübung, um sie gegen eine passende Alternative zu tauschen.</p>'}</div>`;
}

document.addEventListener('change', e => {
  const t = e.target;
  if (t.name === 'mvto' || t.name === 'mvmode') { S.ui.mv[t.name === 'mvto' ? 'to' : 'mode'] = t.value; mvPreview(); }
  else if (t.dataset && t.dataset.swap != null && t.tagName === 'SELECT') {
    const ii = +t.dataset.swap, it = S.plan.weeks[S.ui.sess.w - 1].sessions[S.ui.sess.s].items[ii]; S.ui.sw = { ii, to: t.value };
    modal(`<div class="rowc"><h3>Übung tauschen</h3><button class="x" data-a="mclose">✕</button></div><p>${EX[it.ex].n} → <b>${EX[t.value].n}</b></p><p class="mut">Sätze, Wiederholungen und RPE bleiben, die Last wird für die neue Übung berechnet.</p><div class="nav"><button class="btn ghost" data-a="swone">Nur in dieser Einheit</button><button class="btn" data-a="swall">Ab jetzt immer</button></div>`);
  }
});
Object.assign(XACT, {
  mvopen: el => moveModal(+el.dataset.w, +el.dataset.s, el.dataset.to),
  mvok: () => { const m = S.ui.mv, ch = planShift(m.w, m.s, m.to, m.mode); applyShift(ch); modal(''); pushToast(ch.length ? `Verschoben: ${ch.length} ${ch.length === 1 ? 'Einheit' : 'Einheiten'}, nächste am ${dLbl(sessDate(m.w, m.s).k)}` : 'Nichts zu verschieben.'); S.ui.sess = null; render(); },
  adjok: () => { const a = S.ui.adj; if (!a) return; a.ch.forEach(c => { S.logs[a.w][a.s].items[a.ii].sets[c.j].w = c.to; }); S.ui.adj = null; save(); const y = scrollY; render(); scrollTo(0, y); },
  adjno: () => { S.ui.adj = null; const y = scrollY; render(); scrollTo(0, y); },
  devok: () => {
    const sel = [...document.querySelectorAll('[data-dev]')].filter(c => c.checked).map(c => S.ui.dev[+c.dataset.dev]);
    sel.forEach(applyDev); replanOpen(curWeek()); S.ui.dev = null; save();
    modal(`<div class="center"><div class="sys-t">[SYSTEM]</div><h3>${sel.length ? 'Plan angepasst' : 'Plan unverändert'}</h3>${sel.map(p => `<p class="chg">➜ ${p.t}</p>`).join('')}<button class="btn" data-a="mclose">Weiter</button></div>`);
  },
  swone: () => { swapApply(false); modal(''); const y = scrollY; render(); scrollTo(0, y); },
  swall: () => { swapApply(true); modal(''); pushToast('Gespeichert: wird ab jetzt in deinem Plan verwendet.'); const y = scrollY; render(); scrollTo(0, y); },
  swdel: el => { delete S.prefs.swap[el.dataset.k]; rebuildFuture(curWeek()); save(); render(); },
});
