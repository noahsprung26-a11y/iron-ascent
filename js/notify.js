'use strict';
// ---------- Benachrichtigungen, Live-Quest-Anzeige, Erinnerungen, Schnellzugriffe ----------
// Einstellungen liegen in S.set.notif (nur auf diesem Gerät, wird nicht synchronisiert).
const NS = () => (S.set.notif = Object.assign({ live: true, rest: true, train: false, meals: false, wake: false, tTrain: '17:00', tb: '08:00', tm: '12:30', td: '19:00', fired: {} }, S.set.notif || {}));
const nOK = () => 'Notification' in window && Notification.permission === 'granted';
const swReg = () => ('serviceWorker' in navigator ? navigator.serviceWorker.getRegistration() : Promise.resolve(null));
async function notify(title, o) {
  if (!nOK()) return false;
  try { const r = await swReg(); if (r) await r.showNotification(title, { icon: 'icon.svg', badge: 'icon.svg', ...o }); else new Notification(title, { icon: 'icon.svg', body: o.body, tag: o.tag }); return true; } catch (e) { return false; }
}
async function closeNote(tag) { try { const r = await swReg(); if (r) (await r.getNotifications({ tag })).forEach(n => n.close()); } catch (e) { } }

// Nächster offener Satz der aktiven Quest
function nextOpen() {
  const u = S.ui.sess; if (!u || !S.plan) return null;
  const L = (S.logs[u.w] || {})[u.s], ses = S.plan.weeks[u.w - 1].sessions[u.s]; if (!L || L.done || L.skipped) return null;
  for (let ii = 0; ii < L.items.length; ii++) { const k = L.items[ii].sets.findIndex(x => !x.done); if (k >= 0) return { ii, k, x: L.items[ii].sets[k], n: L.items[ii].sets.length, it: ses.items[ii] }; }
  return null;
}
function ckSet(ii, k) {
  const { w, s } = S.ui.sess, x = S.logs[w][s].items[ii].sets[k]; x.done = !x.done; save();
  if (x.done) { const it = S.plan.weeks[w - 1].sessions[s].items[ii]; restEnd = Date.now() + (it.role === 'main' ? (it.type === 'L' ? 120 : 180) : 90) * 1000; restAlarm(); }
}
// Satz aus der Benachrichtigung heraus abhaken
function tickNext() { const n = nextOpen(); if (!n) return; ckSet(n.ii, n.k); render(); }

// Live-Anzeige der aktiven Quest als Dauer-Benachrichtigung (Ersatz für ein Homescreen-Widget)
let liveLast = '', restT = null;
const hm = t => new Date(t).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
function liveUpdate() {
  if (!S.profile || !nOK() || !NS().live) return;
  const n = nextOpen();
  if (!n) { if (liveLast) { liveLast = ''; closeNote('ia-live'); } return; }
  const all = S.logs[S.ui.sess.w][S.ui.sess.s].items.reduce((a, li) => a.concat(li.sets), []), dn = all.filter(x => x.done).length, t = S.nut ? targets() : null, f = dayTot(todayK());
  const title = `${EX[n.it.ex].n} · Satz ${n.k + 1}/${n.n}`;
  const body = [`${n.x.w ? n.x.w + ' kg × ' : ''}${n.x.r} Wdh @ RPE ${n.x.rpe}`, restEnd > Date.now() ? `Pause bis ${hm(restEnd)}` : '', `Quest: ${dn}/${all.length} Sätze`, t ? `Heute ${fmt(f.k)} / ${t.kcal} kcal · Protein ${fmt(f.p)} / ${t.p} g` : ''].filter(Boolean).join('\n');
  if (title + body === liveLast) return; liveLast = title + body;
  notify(title, { body, tag: 'ia-live', silent: true, renotify: false, requireInteraction: true, actions: [{ action: 'ck', title: '✔ Satz abhaken' }, { action: 'open', title: 'Öffnen' }] });
}
// Alarm zum Ende der Satzpause (solange die App im Hintergrund noch läuft)
function restAlarm() {
  clearTimeout(restT); closeNote('ia-rest'); if (!NS().rest) return;
  restT = setTimeout(() => {
    if (navigator.vibrate) navigator.vibrate([200, 100, 200]);
    const n = nextOpen(); if (document.hidden && n) notify('Pause vorbei', { body: `Weiter: ${EX[n.it.ex].n} · Satz ${n.k + 1}/${n.n}`, tag: 'ia-rest', vibrate: [200, 100, 200], actions: [{ action: 'ck', title: '✔ Satz abhaken' }, { action: 'open', title: 'Öffnen' }] });
    liveUpdate();
  }, Math.max(0, restEnd - Date.now()));
}

// Erinnerungen an Training und Mahlzeiten. Ohne eigenen Server kann eine Web-App nur erinnern, solange sie (im Hintergrund) läuft;
// zuverlässig bei geschlossener App geht es über den Kalender-Export unten.
const MEALN = { b: 'Frühstück', m: 'Mittagessen', d: 'Abendessen' };
function checkReminders() {
  if (!S.profile || !nOK()) return; const n = NS(), k = todayK(), now = new Date(), cur = now.getHours() * 60 + now.getMinutes();
  const due = (key, t) => { const [h, m] = t.split(':').map(Number), at = h * 60 + m; return n.fired[key] !== k && cur >= at && cur <= at + 180; };
  const fire = (key, title, body, go) => { n.fired[key] = k; save(true); notify(title, { body, tag: 'ia-' + key, data: { go } }); };
  if (n.train && due('train', n.tTrain) && !isRestDay(k) && !sessionDoneOn(k) && !(S.status && S.status.pause)) {
    const w = curWeek(), si = nextSession(w);
    if (si != null) { const s = S.plan.weeks[w - 1].sessions[si]; fire('train', 'Zeit für deine Quest', `${s.name}: ${s.focus} · ca. ${s.est} Min.`, 'quest'); }
  }
  if (n.meals && S.nut) for (const sl of 'bmd') if (due(sl, n['t' + sl]) && !dayFood(k).e[sl].length) { const t = targets(), f = dayTot(k); fire(sl, `${MEALN[sl]} eintragen?`, `Heute bisher ${fmt(f.k)} / ${t.kcal} kcal · Protein ${fmt(f.p)} / ${t.p} g`, 'food'); }
}

// Kalender-Export (.ics): Trainingstermine des Plans + tägliche Mahlzeiten mit Alarm – der Handy-Kalender erinnert auch bei geschlossener App
function icsExport() {
  const n = NS(), L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Iron Ascent//DE', 'CALSCALE:GREGORIAN'], p2 = x => String(x).padStart(2, '0');
  const fmtD = d => `${d.getFullYear()}${p2(d.getMonth() + 1)}${p2(d.getDate())}T${p2(d.getHours())}${p2(d.getMinutes())}00`, tx = s => String(s).replace(/([,;\\])/g, '\\$1');
  const stamp = new Date().toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z';
  const ev = (uid, k, t, min, sum, desc, rrule, alarm) => {
    const st = new Date(`${k}T${t}:00`), en = new Date(st.getTime() + min * 6e4);
    L.push('BEGIN:VEVENT', `UID:${uid}@ironascent`, `DTSTAMP:${stamp}`, `DTSTART:${fmtD(st)}`, `DTEND:${fmtD(en)}`, `SUMMARY:${tx(sum)}`);
    if (desc) L.push(`DESCRIPTION:${tx(desc)}`); if (rrule) L.push(`RRULE:${rrule}`);
    L.push('BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${tx(sum)}`, `TRIGGER:-PT${alarm}M`, 'END:VALARM', 'END:VEVENT');
  };
  let cnt = 0;
  S.plan.weeks.forEach(wk => wk.sessions.forEach((s, si) => {
    const d = sessDate(wk.n, si).k; if (isDone(wk.n, si) || d < todayK()) return;
    ev(`w${wk.n}s${si}`, d, n.tTrain, s.est, `Training: ${s.focus}`, `Iron Ascent · Woche ${wk.n} · ${s.name} · ${s.items.length} Übungen`, '', 30); cnt++;
  }));
  if (S.nut) for (const sl of 'bmd') ev('meal-' + sl, todayK(), n['t' + sl], 15, `${MEALN[sl]} tracken`, 'Iron Ascent', 'FREQ=DAILY', 0);
  L.push('END:VCALENDAR');
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([L.join('\r\n')], { type: 'text/calendar' })); a.download = 'iron-ascent-erinnerungen.ics'; a.click();
  return cnt;
}

// Display während einer Quest anlassen
let wakeL = null;
async function wakeSync() {
  const want = !!(S.profile && NS().wake && S.ui.sess && S.ui.tab === 'train' && !document.hidden);
  try { if (want && !wakeL && navigator.wakeLock) { wakeL = await navigator.wakeLock.request('screen'); wakeL.addEventListener('release', () => { wakeL = null; }); } else if (!want && wakeL) { await wakeL.release(); wakeL = null; } } catch (e) { wakeL = null; }
}

// Schnellzugriffe (langes Drücken auf das App-Icon) und Sprünge aus Benachrichtigungen: index.html?go=…
function go(v) {
  if (!S.profile || !v) return;
  if (v === 'quest' || v === 'ck') {
    if (!nextOpen()) { const w = curWeek(), si = nextSession(w); if (si == null) return; S.ui.sess = { w, s: si }; initLog(w, si); }
    S.ui.tab = 'train'; if (v === 'ck') return tickNext(); render();
  } else if (v === 'food' || v === 'scan') {
    S.ui.tab = 'nutri'; S.ui.nsub = 'track'; S.ui.nday = null; S.ui.sess = null; render();
    if (S.nut) { const h = new Date().getHours(); foodModal(h < 11 ? 'b' : h < 15 ? 'm' : h < 21 ? 'd' : 's'); if (v === 'scan') mtab('bc'); }
  } else if (v === 'prog') { S.ui.tab = 'prog'; S.ui.sess = null; render(); }
}
function handleGo() {
  const v = new URLSearchParams(location.search).get('go'); if (!v) return;
  history.replaceState(null, '', location.pathname); go(v);
}
if ('serviceWorker' in navigator) navigator.serviceWorker.addEventListener('message', e => { const d = e.data || {}; if (d.t === 'ck') tickNext(); else if (d.t === 'go') go(d.go); });
setInterval(checkReminders, 60000);
document.addEventListener('visibilitychange', () => { wakeSync(); if (!document.hidden) { checkReminders(); closeNote('ia-rest'); } });

function notifCard() {
  const n = NS(), sup = 'Notification' in window, perm = sup ? Notification.permission : 'unsupported';
  const tg = (k, l, d) => `<label class="tg"><input type="checkbox" data-ns="${k}" ${n[k] ? 'checked' : ''}><span><b>${l}</b><small>${d}</small></span></label>`, ti = (k, l) => `<label class="f"><span>${l}</span><input type="time" data-ns="${k}" value="${n[k]}"></label>`;
  return `<div class="card"><h4>Benachrichtigungen &amp; Schnellzugriff</h4>
  ${perm === 'granted' ? '<p class="okc">✔ Benachrichtigungen sind erlaubt.</p>' : perm === 'denied' ? '<p class="chg">Benachrichtigungen sind für diese App blockiert. Erlaube sie in den Browser- bzw. App-Einstellungen deines Geräts.</p>' : sup ? '<button class="btn sm" data-a="nperm">Benachrichtigungen erlauben</button>' : '<p class="chg">Dieser Browser unterstützt keine Benachrichtigungen. Auf dem iPhone muss die App dafür zum Home-Bildschirm hinzugefügt sein.</p>'}
  ${tg('live', 'Live-Anzeige der aktiven Quest', 'Dauer-Benachrichtigung mit nächstem Satz, Pause, kcal-Stand und Knopf „Satz abhaken“')}
  ${tg('rest', 'Alarm am Ende der Satzpause', 'Vibration und Hinweis, wenn die Pause vorbei ist')}
  ${tg('wake', 'Display während der Quest anlassen', 'Das Handy sperrt sich im Training nicht')}
  ${tg('train', 'An das Training erinnern', 'An Trainingstagen, wenn die Quest noch offen ist')}
  ${n.train ? ti('tTrain', 'Uhrzeit Training') : ''}
  ${tg('meals', 'An Mahlzeiten erinnern', 'Nur wenn die Mahlzeit noch nicht eingetragen ist')}
  ${n.meals ? `<div class="grid3">${ti('tb', 'Frühstück')}${ti('tm', 'Mittag')}${ti('td', 'Abend')}</div>` : ''}
  <div class="nav"><button class="btn sm ghost" data-a="ntest">Test senden</button><button class="btn sm ghost" data-a="nics">📅 In Kalender exportieren</button></div>
  <small class="mut">Erinnerungen der App kommen nur, solange sie im Hintergrund noch läuft. Für verlässliche Erinnerungen bei geschlossener App exportiere die Termine in deinen Kalender (Trainingszeit und Mahlzeiten wie oben eingestellt). Schnellzugriff: App-Icon lange drücken → Quest starten, Mahlzeit, Barcode-Scan, Progress.</small></div>`;
}
document.addEventListener('change', e => {
  const t = e.target, k = t.dataset && t.dataset.ns; if (!k) return;
  const n = NS(); n[k] = t.type === 'checkbox' ? t.checked : t.value; if (t.type === 'time') n.fired = {};
  save(true); if (k === 'live' && !n.live) { liveLast = ''; closeNote('ia-live'); }
  if ((k === 'train' || k === 'meals') && t.checked && !nOK() && 'Notification' in window) Notification.requestPermission().then(() => render()); else if (t.type === 'checkbox') render();
});
Object.assign(XACT, {
  nperm: () => Notification.requestPermission().then(() => { render(); checkReminders(); }),
  ntest: async () => { if (!nOK()) return alert('Bitte zuerst Benachrichtigungen erlauben.'); const ok = await notify('Iron Ascent', { body: 'Benachrichtigungen funktionieren. ✔', tag: 'ia-test' }); if (!ok) alert('Die Benachrichtigung konnte nicht angezeigt werden.'); },
  nics: () => { const c = icsExport(); pushToast(`Kalenderdatei erstellt (${c} Trainingstermine). Öffne sie, um sie in deinen Kalender zu übernehmen.`); flushToasts(); },
});
