'use strict';
// ---------- Tracker: Barcode-/QR-Scan, Online-Datenbank, Spracheingabe ----------
const OFF = 'https://world.openfoodfacts.org', OFF_FIELDS = 'code,product_name,product_name_de,brands,nutriments,serving_quantity';
const offFood = p => {
  const m = p.nutriments || {}, kc = +m['energy-kcal_100g'] || (+m.energy_100g || 0) / 4.184, br = (p.brands || '').split(',')[0].trim();
  return { n: ((p.product_name_de || p.product_name || 'Produkt') + (br ? ` (${br})` : '')).trim(), k: Math.round(kc), p: r1(+m.proteins_100g || 0), c: r1(+m.carbohydrates_100g || 0), f: r1(+m.fat_100g || 0), sv: Math.round(+p.serving_quantity || 0), bc: String(p.code || '') };
};
// Gescannte Produkte landen in der eigenen Datenbank (S.food.custom) und sind danach auch offline und auf anderen Geräten verfügbar
function rememberFood(f) { const c = S.food.custom, i = c.findIndex(x => (f.bc && x.bc === f.bc) || x.n === f.n); if (i >= 0) c[i] = f; else c.push(f); save(); }
async function bcLookup(code) {
  const out = $('#bcres'); if (!out) return;
  code = String(code).replace(/\D/g, ''); if (code.length < 8) { out.innerHTML = '<p class="chg">Bitte eine gültige Barcode-Nummer (8–14 Ziffern) eingeben.</p>'; return; }
  const hit = S.food.custom.find(f => f.bc === code); if (hit) return amountModal(hit);
  out.innerHTML = '<p class="mut">⏳ Suche Produkt ' + code + '…</p>';
  try {
    const j = await (await fetch(`${OFF}/api/v2/product/${code}.json?fields=${OFF_FIELDS}`)).json(); if (j.status !== 1 || !j.product) throw 0;
    const f = offFood({ ...j.product, code }); if (!f.k && !f.p && !f.c && !f.f) throw 1;
    rememberFood(f); amountModal(f);
  } catch (e) { out.innerHTML = `<p class="chg">${e === 1 ? 'Produkt gefunden, aber ohne Nährwerte.' : 'Produkt nicht gefunden (oder keine Internetverbindung).'} Nutze „Manuell“ oder den Foto-Scan.</p>`; }
}
async function offSearch(q) {
  const out = $('#fl'); out.innerHTML = '<p class="mut">⏳ Durchsuche Online-Datenbank…</p>';
  try {
    const j = await (await fetch(`https://de.openfoodfacts.org/cgi/search.pl?search_terms=${encodeURIComponent(q)}&search_simple=1&action=process&json=1&page_size=25&fields=${OFF_FIELDS}`)).json();
    FLIST = (j.products || []).map(offFood).filter(f => f.k > 0 && f.n !== 'Produkt');
    out.innerHTML = FLIST.length ? '<small class="mut">Online-Treffer (Open Food Facts)</small>' + FLIST.map(foodRow).join('') : '<p class="mut">Online nichts gefunden – nutze „Manuell“ oder den Foto-Scan.</p>';
  } catch (e) { out.innerHTML = '<p class="chg">Online-Suche gerade nicht erreichbar. Open Food Facts begrenzt Suchanfragen – versuch es in einer Minute erneut oder scanne den Barcode.</p>'; }
}

let scanStream = null, scanTimer = null, zx = null;
const loadScript = src => new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = () => rej(new Error('Scanner konnte nicht geladen werden')); document.head.appendChild(s); });
function stopScan() {
  clearInterval(scanTimer); scanTimer = null;
  if (zx) { try { zx.reset(); } catch (e) { } zx = null; }
  if (scanStream) { scanStream.getTracks().forEach(t => t.stop()); scanStream = null; }
  const v = $('#bcvid'); if (v) { v.srcObject = null; v.hidden = true; }
}
function onCode(raw) {
  // EAN/UPC direkt, bei QR-Codes die Produktnummer aus dem Inhalt (z. B. GS1-Link …/01/<GTIN>) lesen
  const s = String(raw), m = s.match(/\/01\/(\d{8,14})/) || s.match(/(?:^|\D)(\d{8,14})(?:\D|$)/);
  stopScan(); const b = $('#bcscan'); if (b) b.textContent = '📷 Kamera-Scan starten';
  if (!m) { const o = $('#bcres'); if (o) o.innerHTML = '<p class="chg">Code erkannt, aber er enthält keine Produktnummer. Scanne den Strichcode auf der Verpackung.</p>'; return; }
  const i = $('#bcn'); if (i) i.value = m[1];
  if (navigator.vibrate) navigator.vibrate(60);
  bcLookup(m[1]);
}
async function startScan() {
  const out = $('#bcres'), v = $('#bcvid'), b = $('#bcscan');
  if (scanStream || zx) { stopScan(); b.textContent = '📷 Kamera-Scan starten'; return; }
  out.innerHTML = ''; b.textContent = '⏹ Scan beenden';
  try {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw new Error('Dieser Browser gibt die Kamera nicht frei');
    if ('BarcodeDetector' in window) {
      scanStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false });
      v.srcObject = scanStream; v.hidden = false; await v.play();
      const want = ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128', 'qr_code'], sup = await BarcodeDetector.getSupportedFormats().catch(() => want);
      const det = new BarcodeDetector({ formats: want.filter(f => sup.includes(f)) });
      scanTimer = setInterval(async () => { try { const r = await det.detect(v); if (r.length) onCode(r[0].rawValue); } catch (e) { } }, 300);
    } else {
      // Fallback für Browser ohne eingebauten Barcode-Leser (z. B. iPhone, Windows)
      if (!window.ZXing) await loadScript('https://cdn.jsdelivr.net/npm/@zxing/library@0.21.3/umd/index.min.js');
      zx = new ZXing.BrowserMultiFormatReader(); v.hidden = false;
      await zx.decodeFromVideoDevice(null, v, res => { if (res) onCode(res.getText()); });
    }
  } catch (e) {
    stopScan(); b.textContent = '📷 Kamera-Scan starten';
    out.innerHTML = `<p class="chg">Kamera nicht verfügbar: ${esc(e.name === 'NotAllowedError' ? 'Zugriff wurde nicht erlaubt' : e.message)}. Du kannst die Nummer unter dem Strichcode auch eintippen.</p>`;
  }
}

let rec = null;
function stopVoice() { if (rec) { try { rec.stop(); } catch (e) { } rec = null; } }
function toggleVoice() {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition, ta = $('#vtxt'), b = $('#vbtn');
  if (rec) { stopVoice(); b.textContent = '🎤 Aufnahme starten'; return; }
  if (!SR) { $('#aires').innerHTML = '<p class="chg">Dieser Browser hat keine eingebaute Spracherkennung. Tippe den Text ein oder nutze das Mikrofon deiner Tastatur.</p>'; return; }
  const base = ta.value.trim() ? ta.value.trim() + ' ' : '';
  rec = new SR(); rec.lang = 'de-DE'; rec.interimResults = true; rec.continuous = true;
  rec.onresult = e => { const t = $('#vtxt'); if (t) t.value = base + [...e.results].map(r => r[0].transcript).join(' '); };
  rec.onend = () => { rec = null; const x = $('#vbtn'); if (x) x.textContent = '🎤 Aufnahme starten'; };
  rec.onerror = e => { const o = $('#aires'); if (o && e.error !== 'no-speech' && e.error !== 'aborted') o.innerHTML = `<p class="chg">Spracherkennung: ${esc(e.error === 'not-allowed' ? 'Mikrofon-Zugriff wurde nicht erlaubt' : e.error)}.</p>`; };
  rec.start(); b.textContent = '⏹ Aufnahme stoppen';
}

// ---------- Status: krank / verletzt / Pause ----------
const ST_TYPES = { sick: ['🤒', 'Krank'], injured: ['🩹', 'Verletzt'], pause: ['⏸', 'Pause'] };
const dOff = st => Math.max(1, Math.round((new Date(todayK() + 'T12:00:00') - new Date(st.since + 'T12:00:00')) / 864e5));
const dmy = k => k.slice(8, 10) + '.' + k.slice(5, 7) + '.';
const stepTxt = s => `Lasten ${Math.round(s[0] * 100)} % · RPE höchstens ${String(s[1]).replace('.', ',')}${s[2] ? " · " + (s[2] > 0 ? "ein Satz mehr" : "ein Satz weniger") + " je Übung" : ""}`;
function statusCard() {
  const st = S.status, w = curWeek(), m = S.mods[w] || {};
  if (st) {
    const [ic, nm] = ST_TYPES[st.type], d = dOff(st);
    const tip = st.type === 'sick' ? (st.sev >= 2 ? 'Bei Fieber, Gliederschmerzen oder Symptomen unterhalb des Halses: kein Training, bis du mindestens einen Tag beschwerdefrei bist.' : 'Leichte Erkältung: Ruhe, Schlaf, viel trinken. Spaziergänge sind in Ordnung, schweres Training wartet.')
      : st.type === 'injured' ? (st.pause ? 'Schone die Stelle und lass starke oder anhaltende Schmerzen ärztlich oder physiotherapeutisch abklären.' : 'Dein Plan wurde angepasst: belastende Übungen sind ersetzt. Trainiere schmerzfrei weiter.')
        : 'Die Pause ist eingetragen. Dein Streak bleibt in dieser Zeit erhalten.';
    return `<div class="sys warn"><div class="sys-t">${ic} ${nm.toUpperCase()}${st.area ? ' · ' + AREAS[st.area] : ''} · seit ${dmy(st.since)} (${d} ${d === 1 ? 'Tag' : 'Tage'})</div><p>${tip}</p>${st.pause ? '<p class="mut">Training pausiert · Streak eingefroren. Beim Wiedereinstieg werden Lasten und Umfang automatisch angepasst.</p>' : ''}<div class="nav"><button class="btn sm ghost" data-a="stcancel">Meldung löschen</button><button class="btn sm" data-a="stend">${st.pause ? 'Wieder fit' : 'Ausgeheilt / ändern'}</button></div></div>`;
  }
  return (m.reentry ? `<div class="sys"><div class="sys-t">WIEDEREINSTIEG · WOCHE ${w}</div><p>${stepTxt([m.load || 1, m.rpeCap || 10, m.all || 0])}. Die Lasten steigen in den nächsten Wochen wieder auf dein normales Niveau.</p></div>` : '')
    + `<div class="card slim rowc"><span>Status: <b class="okc">Fit</b></span><button class="btn sm ghost" data-a="stopen">Krank / verletzt melden</button></div>`;
}
function statusModal(type = 'sick') {
  const o = (v, l, s) => `<option value="${v}" ${s ? 'selected' : ''}>${l}</option>`;
  modal(`<div class="rowc"><h3>Status melden</h3><button class="x" data-a="mclose">✕</button></div>
  <label class="f"><span>Was ist los?</span><select id="sttype">${o('sick', '🤒 Krank', type === 'sick')}${o('injured', '🩹 Verletzt / Schmerzen', type === 'injured')}${o('pause', '⏸ Andere Pause (Urlaub, Stress …)', type === 'pause')}</select></label>
  ${type === 'sick' ? `<label class="f"><span>Wie stark?</span><select id="stsev">${o(1, 'Leicht – Erkältung ohne Fieber')}${o(2, 'Mittel – Fieber, Grippe, Magen-Darm')}${o(3, 'Schwer – mehrere Tage Bettruhe')}</select></label>` : ''}
  ${type === 'injured' ? `<div class="grid2"><label class="f"><span>Bereich</span><select id="starea">${Object.entries(AREAS).map(([k, v]) => o(k, v)).join('')}</select></label><label class="f"><span>Beschwerden</span><select id="stisev">${o(1, '1 – leicht')}${o(2, '2 – mäßig', 1)}${o(3, '3 – stark')}</select></label></div><label class="f"><span>Training</span><select id="stpause">${o(0, 'Angepasst weiter trainieren (belastende Übungen ersetzen)')}${o(1, 'Komplett pausieren')}</select></label>` : ''}
  <label class="f"><span>Seit wann?</span><input id="stsince" type="date" value="${todayK()}" max="${todayK()}"></label>
  <p class="mut">Während einer Pause bleibt dein Streak erhalten. Wenn du wieder fit bist, plant die App einen abgestuften Wiedereinstieg. Das ersetzt keine ärztliche Beratung.</p>
  <button class="btn" data-a="stsave">Speichern</button>`);
}
function statusEndModal() {
  const st = S.status, d = dOff(st), steps = st.pause ? reentryPlan(d, st.type === 'sick' && st.sev >= 2) : [], w = curWeek();
  modal(`<div class="rowc"><h3>${st.pause ? 'Wiedereinstieg' : 'Verletzung aktualisieren'}</h3><button class="x" data-a="mclose">✕</button></div>
  ${st.pause ? `<p>Du warst <b>${d} ${d === 1 ? 'Tag' : 'Tage'}</b> raus. So steigst du wieder ein:</p>${steps.map((s, i) => `<div class="fe"><span>Woche ${w + i}</span><span>${stepTxt(s)}</span></div>`).join('')}<p class="mut">${S.profile.compDate ? 'Wegen deines Wettkampftermins bleibt der Kalender fest: verpasste Wochen werden übersprungen.' : 'Dein Plan wird um die verpasste Zeit nach hinten verschoben, es geht nichts verloren.'} Nach kurzen Pausen geht kaum Kraft verloren, der vorsichtige Einstieg schützt vor allem Sehnen und Gelenke.</p>` : ''}
  ${st.type === 'injured' ? `<label class="f"><span>Wie geht es: ${AREAS[st.area]}?</span><select id="stinj"><option value="0">Ausgeheilt – Übungen wieder freigeben</option><option value="1">Noch leicht spürbar</option><option value="2">Noch mäßige Beschwerden</option><option value="3">Weiter starke Beschwerden</option></select></label>` : ''}
  <button class="btn" data-a="stendok">${st.pause ? 'Wiedereinstieg starten' : 'Übernehmen'}</button>`);
}

const XACT = {
  bcscan: () => startScan(),
  bclookup: () => bcLookup($('#bcn').value),
  offsearch: () => { const q = $('#fq').value.trim(); if (q.length >= 2) offSearch(q); },
  vrec: () => toggleVoice(),
  vsend: () => { const t = $('#vtxt').value.trim(); if (!t) return; stopVoice(); aiFood([{ type: 'text', text: VOICE_PROMPT + '\n\nBeschreibung: ' + t }]); },
  stopen: () => statusModal(),
  stsave: () => {
    const type = $('#sttype').value, since = $('#stsince').value || todayK();
    startStatus({ type, since: since > todayK() ? todayK() : since, sev: type === 'sick' ? +$('#stsev').value : 0, area: type === 'injured' ? $('#starea').value : '', isev: type === 'injured' ? +$('#stisev').value : 0, pause: type === 'injured' ? $('#stpause').value === '1' : true });
    modal(''); render();
  },
  stcancel: () => { if (confirm('Meldung löschen? Der Plan bleibt, wie er ist.')) { S.status = null; save(); render(); } },
  stend: () => statusEndModal(),
  stendok: () => {
    const st = S.status, r = endStatus({ injSev: $('#stinj') ? +$('#stinj').value : null });
    modal(`<div class="center"><div class="sys-t">[SYSTEM]</div><h2>${st.pause ? 'Willkommen zurück!' : 'Aktualisiert'}</h2>${st.pause ? `<p>${r.days} ${r.days === 1 ? 'Tag' : 'Tage'} Pause.</p>` : ''}${r.shifted ? `<p class="chg">➜ Plan um ${r.shifted} ${r.shifted === 1 ? 'Woche' : 'Wochen'} verschoben.</p>` : ''}${r.skipped ? `<p class="chg">➜ ${r.skipped} verpasste Einheiten übersprungen (Wettkampftermin bleibt).</p>` : ''}${r.steps.map(s => `<p class="chg">➜ Woche ${s.wn}: ${stepTxt([s.load, s.cap, s.sets])}</p>`).join('')}${r.inj ? `<p class="chg">➜ ${r.inj}</p>` : ''}<button class="btn" data-a="mclose">Weiter</button></div>`);
    render();
  },
};
