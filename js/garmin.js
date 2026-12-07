// Import des données Garmin : fichiers .FIT, .GPX, .CSV (lus localement) et captures d'écran (API Claude, en option).
const Garmin = (() => {
  const FIT_EPOCH = 631065600; // 31/12/1989 00:00 UTC, en secondes Unix
  const pad = n => String(n).padStart(2, '0');
  const localDate = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[’`]/g, "'").replace(/\s+/g, ' ').trim();

  function sportOf(s) {
    s = norm(s);
    if (/trail|run|course|footing|tapis|treadmill|piste|track|jog/.test(s)) return 'course';
    if (/velo|cycl|bike|vtt|spinning/.test(s)) return 'velo';
    if (/nat|swim|piscine/.test(s)) return 'natation';
    if (/march|walk|hik|rando/.test(s)) return 'marche';
    if (/renfo|strength|muscu|force|training|cardio|hiit|yoga|pilates/.test(s)) return 'renfo';
    return 'autre';
  }
  const FIT_SPORT = { 1: 'course', 2: 'velo', 5: 'natation', 11: 'marche', 17: 'marche', 4: 'renfo', 10: 'renfo', 20: 'renfo' };

  // ---------- FIT ----------
  const SIZES = { 0: 1, 1: 1, 2: 1, 3: 2, 4: 2, 5: 4, 6: 4, 8: 4, 9: 8, 10: 1, 11: 2, 12: 4, 13: 1 };
  function readField(dv, p, f, le) {
    const bt = f.type & 0x1f, sz = SIZES[bt];
    if (!sz || sz !== f.size) return null; // tableaux, chaînes : ignorés
    let v;
    switch (bt) {
      case 0: case 2: v = dv.getUint8(p); return v === 0xff ? null : v;
      case 10: case 13: v = dv.getUint8(p); return v === 0 ? null : v;
      case 1: v = dv.getInt8(p); return v === 0x7f ? null : v;
      case 3: v = dv.getInt16(p, le); return v === 0x7fff ? null : v;
      case 4: v = dv.getUint16(p, le); return v === 0xffff ? null : v;
      case 11: v = dv.getUint16(p, le); return v === 0 ? null : v;
      case 5: v = dv.getInt32(p, le); return v === 0x7fffffff ? null : v;
      case 6: v = dv.getUint32(p, le); return v === 0xffffffff ? null : v;
      case 12: v = dv.getUint32(p, le); return v === 0 ? null : v;
      case 8: v = dv.getFloat32(p, le); return isFinite(v) ? v : null;
      case 9: v = dv.getFloat64(p, le); return isFinite(v) ? v : null;
    }
    return null;
  }
  function parseFIT(buf) {
    const dv = new DataView(buf);
    if (buf.byteLength < 14) throw new Error('Fichier .FIT trop court');
    const hs = dv.getUint8(0), dataSize = dv.getUint32(4, true);
    const sig = String.fromCharCode(dv.getUint8(8), dv.getUint8(9), dv.getUint8(10), dv.getUint8(11));
    if (sig !== '.FIT') throw new Error('Ce fichier n\'est pas un fichier .FIT valide');
    const end = Math.min(hs + dataSize, buf.byteLength);
    let pos = hs, lastTs = 0;
    const defs = {}, sessions = [], records = [];
    function data(local, cts) {
      const d = defs[local];
      if (!d) throw new Error('Fichier .FIT corrompu (définition manquante)');
      const o = {};
      let p = pos;
      for (const f of d.fields) { o[f.num] = readField(dv, p, f, d.le); p += f.size; }
      p += d.devSize;
      if (o[253] != null) lastTs = o[253];
      if (cts != null) o[253] = cts;
      if (d.gnum === 18) sessions.push(o); else if (d.gnum === 20) records.push(o);
      pos = p;
    }
    while (pos < end) {
      const h = dv.getUint8(pos++);
      if (h & 0x80) { // en-tête à horodatage compressé
        const local = (h >> 5) & 0x3, off = h & 0x1f;
        let ts = (lastTs & ~0x1f) + off;
        if (off < (lastTs & 0x1f)) ts += 0x20;
        lastTs = ts; data(local, ts); continue;
      }
      const local = h & 0x0f;
      if (h & 0x40) { // message de définition
        const hasDev = h & 0x20;
        pos++; // réservé
        const le = dv.getUint8(pos++) === 0;
        const gnum = dv.getUint16(pos, le); pos += 2;
        const nf = dv.getUint8(pos++);
        const fields = [];
        for (let i = 0; i < nf; i++) { fields.push({ num: dv.getUint8(pos), size: dv.getUint8(pos + 1), type: dv.getUint8(pos + 2) }); pos += 3; }
        let devSize = 0;
        if (hasDev) { const nd = dv.getUint8(pos++); for (let i = 0; i < nd; i++) { devSize += dv.getUint8(pos + 1); pos += 3; } }
        defs[local] = { gnum, le, fields, devSize };
      } else data(local, null);
    }
    const recs = records.filter(r => r[253] != null);
    const hrSeries = recs.filter(r => r[3] != null).map(r => ({ t: r[253], hr: r[3] }));
    const out = [];
    const list = sessions.length ? sessions : [{}];
    for (const s of list) {
      const t0 = s[2] ?? (recs[0] && recs[0][253]);
      if (t0 == null) continue;
      const timer = s[8] != null ? s[8] / 1000 : s[7] != null ? s[7] / 1000 : (recs.length ? recs[recs.length - 1][253] - t0 : 0);
      const tEnd = t0 + (s[7] != null ? s[7] / 1000 : timer);
      const dist = s[9] != null ? s[9] / 100 : (() => { const r = [...recs].reverse().find(x => x[5] != null); return r ? r[5] / 100 : 0; })();
      const hrs = hrSeries.filter(x => x.t >= t0 && x.t <= tEnd + 1);
      const avgHr = s[16] ?? (hrs.length ? Math.round(hrs.reduce((a, x) => a + x.hr, 0) / hrs.length) : null);
      const maxHr = s[17] ?? (hrs.length ? Math.max(...hrs.map(x => x.hr)) : null);
      const start = new Date((t0 + FIT_EPOCH) * 1000);
      out.push({
        start: start.toISOString(), date: localDate(start), sport: FIT_SPORT[s[5]] || (s[5] == null ? 'course' : 'autre'),
        title: '', km: Math.round(dist / 10) / 100, sec: Math.round(timer), avgHr, maxHr,
        ascent: s[22] ?? null, cal: s[11] ?? null, te: s[24] != null ? s[24] / 10 : null,
        hrSamples: hrs.map(x => [x.t - t0, x.hr]), source: 'FIT'
      });
    }
    if (!out.length) throw new Error('Aucune activité trouvée dans ce fichier .FIT');
    return out;
  }

  // ---------- GPX ----------
  function hav(a, b) {
    const R = 6371000, r = Math.PI / 180;
    const dLat = (b.lat - a.lat) * r, dLon = (b.lon - a.lon) * r;
    const x = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLon / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(x));
  }
  function parseGPX(text) {
    const doc = new DOMParser().parseFromString(text, 'application/xml');
    if (doc.getElementsByTagName('parsererror').length) throw new Error('Fichier .GPX illisible');
    const pts = [...doc.getElementsByTagNameNS('*', 'trkpt')].map(el => {
      const tm = el.getElementsByTagNameNS('*', 'time')[0], ele = el.getElementsByTagNameNS('*', 'ele')[0], hr = el.getElementsByTagNameNS('*', 'hr')[0];
      return { lat: +el.getAttribute('lat'), lon: +el.getAttribute('lon'), t: tm ? Date.parse(tm.textContent) / 1000 : null, ele: ele ? +ele.textContent : null, hr: hr ? +hr.textContent : null };
    }).filter(p => isFinite(p.lat) && isFinite(p.lon));
    if (pts.length < 2) throw new Error('Aucun tracé trouvé dans ce fichier .GPX');
    let dist = 0, asc = 0, lastEle = pts[0].ele;
    for (let i = 1; i < pts.length; i++) {
      dist += hav(pts[i - 1], pts[i]);
      if (pts[i].ele != null && lastEle != null) {
        const d = pts[i].ele - lastEle;
        if (Math.abs(d) >= 2) { if (d > 0) asc += d; lastEle = pts[i].ele; }
      } else if (pts[i].ele != null) lastEle = pts[i].ele;
    }
    const t0 = pts.find(p => p.t)?.t, t1 = [...pts].reverse().find(p => p.t)?.t;
    if (!t0) throw new Error('Ce fichier .GPX ne contient pas d\'horaires');
    const hrs = pts.filter(p => p.hr && p.t);
    const nameEl = doc.getElementsByTagNameNS('*', 'name')[0], typeEl = doc.getElementsByTagNameNS('*', 'type')[0];
    const start = new Date(t0 * 1000);
    return [{
      start: start.toISOString(), date: localDate(start), sport: typeEl ? sportOf(typeEl.textContent) : 'course',
      title: nameEl ? nameEl.textContent.trim().slice(0, 60) : '', km: Math.round(dist / 10) / 100, sec: Math.round(t1 - t0),
      avgHr: hrs.length ? Math.round(hrs.reduce((a, p) => a + p.hr, 0) / hrs.length) : null,
      maxHr: hrs.length ? Math.max(...hrs.map(p => p.hr)) : null, ascent: Math.round(asc), cal: null, te: null,
      hrSamples: hrs.map(p => [p.t - t0, p.hr]), source: 'GPX'
    }];
  }

  // ---------- CSV (export « Activités » de Garmin Connect, en français ou en anglais) ----------
  function splitCSV(text) {
    const first = text.split(/\r?\n/)[0];
    const sep = (first.match(/;/g) || []).length > (first.match(/,/g) || []).length ? ';' : ',';
    const rows = []; let row = [], cur = '', q = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (q) { if (c === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; }
      else if (c === '"') q = true;
      else if (c === sep) { row.push(cur); cur = ''; }
      else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(cur); rows.push(row); row = []; cur = ''; }
      else cur += c;
    }
    if (cur || row.length) { row.push(cur); rows.push(row); }
    return rows.filter(r => r.some(x => x.trim()));
  }
  const numFR = s => {
    s = String(s ?? '').replace(/\s| /g, '').replace(/[^\d.,-]/g, '');
    if (!s || s === '--') return null;
    if (s.includes(',') && s.includes('.')) s = s.replace(/,/g, '');
    else s = s.replace(',', '.');
    const n = parseFloat(s); return isFinite(n) ? n : null;
  };
  const dur = s => {
    const p = String(s || '').trim().split(':').map(x => parseFloat(x.replace(',', '.')));
    if (p.some(isNaN) || !p.length) return null;
    return p.length === 3 ? p[0] * 3600 + p[1] * 60 + p[2] : p.length === 2 ? p[0] * 60 + p[1] : p[0];
  };
  function parseDateTime(s) {
    s = String(s || '').trim();
    let m = s.match(/^(\d{4})-(\d{2})-(\d{2})[ T]?(\d{2})?:?(\d{2})?:?(\d{2})?/);
    if (m) return new Date(+m[1], +m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0), +(m[6] || 0));
    m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})\s*(\d{1,2})?:?(\d{2})?/);
    if (m) return new Date(+m[3], +m[2] - 1, +m[1], +(m[4] || 0), +(m[5] || 0));
    return null;
  }
  function parseCSV(text) {
    const rows = splitCSV(text.replace(/^﻿/, ''));
    if (rows.length < 2) throw new Error('Fichier .CSV vide');
    const H = rows[0].map(norm);
    const col = (...keys) => H.findIndex(h => keys.some(k => h === k || h.startsWith(k)));
    const c = {
      type: col('activity type', 'type d\'activite', 'type d activite', 'type'),
      date: col('date'),
      title: col('title', 'titre'),
      dist: col('distance'),
      cal: col('calories'),
      time: col('time', 'duree', 'temps'),
      avg: col('avg hr', 'frequence cardiaque moyenne', 'fc moyenne', 'fc moy'),
      max: col('max hr', 'frequence cardiaque maximale', 'fc maximale', 'fc max'),
      te: col('aerobic te', 'te aerobie', 'effet d\'entrainement aerobie'),
      asc: col('total ascent', 'ascension totale', 'denivele positif', 'gain d\'altitude')
    };
    if (c.date < 0 || (c.dist < 0 && c.time < 0)) throw new Error('Colonnes non reconnues : utilise l\'export « Activités » de Garmin Connect');
    const out = [];
    for (const r of rows.slice(1)) {
      const d = parseDateTime(r[c.date]);
      if (!d || isNaN(d)) continue;
      const sport = c.type >= 0 ? sportOf(r[c.type]) : 'course';
      let km = c.dist >= 0 ? numFR(r[c.dist]) : null;
      if (km != null && sport === 'natation' && km > 50) km = km / 1000; // natation exportée en mètres
      out.push({
        start: d.toISOString(), date: localDate(d), sport, title: c.title >= 0 ? String(r[c.title] || '').slice(0, 60) : '',
        km: km != null ? Math.round(km * 100) / 100 : 0, sec: c.time >= 0 ? Math.round(dur(r[c.time]) || 0) : 0,
        avgHr: c.avg >= 0 ? numFR(r[c.avg]) : null, maxHr: c.max >= 0 ? numFR(r[c.max]) : null,
        ascent: c.asc >= 0 ? numFR(r[c.asc]) : null, cal: c.cal >= 0 ? numFR(r[c.cal]) : null,
        te: c.te >= 0 ? numFR(r[c.te]) : null, hrSamples: null, source: 'CSV'
      });
    }
    if (!out.length) throw new Error('Aucune activité lisible dans ce .CSV');
    return out;
  }

  async function parseFile(file) {
    const ext = (file.name.split('.').pop() || '').toLowerCase();
    if (ext === 'fit') return parseFIT(await file.arrayBuffer());
    if (ext === 'gpx') return parseGPX(await file.text());
    if (ext === 'csv') return parseCSV(await file.text());
    throw new Error(`Format .${ext} non pris en charge (formats acceptés : .FIT, .GPX, .CSV)`);
  }

  // ---------- Captures d'écran : lecture par l'API Claude ----------
  const SDK_URL = 'https://cdn.jsdelivr.net/npm/@anthropic-ai/sdk@0.136.0/+esm';
  const num0 = { anyOf: [{ type: 'number' }, { type: 'null' }] };
  const str0 = { anyOf: [{ type: 'string' }, { type: 'null' }] };
  const SCHEMA = {
    type: 'object', additionalProperties: false, required: ['kind', 'activity', 'health', 'notes'],
    properties: {
      kind: { type: 'string', enum: ['activite', 'sante', 'inconnu'] },
      activity: { anyOf: [{ type: 'null' }, { type: 'object', additionalProperties: false,
        required: ['date', 'start_time', 'sport', 'title', 'distance_km', 'duration_sec', 'avg_hr', 'max_hr', 'ascent_m', 'calories', 'aerobic_te'],
        properties: { date: str0, start_time: str0, sport: { type: 'string', enum: ['course', 'velo', 'natation', 'marche', 'renfo', 'autre'] }, title: str0,
          distance_km: num0, duration_sec: num0, avg_hr: num0, max_hr: num0, ascent_m: num0, calories: num0, aerobic_te: num0 } }] },
      health: { anyOf: [{ type: 'null' }, { type: 'object', additionalProperties: false,
        required: ['date', 'hrv_ms', 'body_battery', 'resting_hr', 'sleep_score', 'sleep_hours'],
        properties: { date: str0, hrv_ms: num0, body_battery: num0, resting_hr: num0, sleep_score: num0, sleep_hours: num0 } }] },
      notes: { type: 'string' }
    }
  };
  const SYSTEM = `Tu lis des captures d'écran de l'application Garmin Connect ou d'une montre Garmin (interface en français ou en anglais).
Classe la capture :
- "activite" : résumé d'une séance (distance, durée, allure, fréquence cardiaque…). Remplis "activity", mets "health" à null.
- "sante" : données du matin ou du jour (VFC/HRV, Body Battery, FC au repos, score ou durée de sommeil). Remplis "health", mets "activity" à null.
- "inconnu" : autre chose ; mets les deux à null.
Règles : recopie uniquement les valeurs visibles, n'invente rien, mets null pour une valeur absente.
Dates au format AAAA-MM-JJ (déduis l'année à partir de la date du jour fournie si elle n'est pas affichée), heure au format HH:MM.
Durée en secondes, distance en kilomètres (convertis les miles), dénivelé en mètres.
Dans "notes", une phrase courte en français décrivant ce que tu as lu ou ce qui manque.`;

  async function downscale(file, max = 1568) {
    const url = URL.createObjectURL(file);
    try {
      const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('Image illisible')); i.src = url; });
      const k = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      return c.toDataURL('image/jpeg', 0.85);
    } finally { URL.revokeObjectURL(url); }
  }

  async function readCapture(file, apiKey, today) {
    const dataUrl = await downscale(file);
    let mod;
    try { mod = await import(SDK_URL); } catch (e) { throw new Error('Impossible de charger le module IA : vérifie ta connexion internet.'); }
    const Anthropic = mod.default;
    const client = new Anthropic({ apiKey, dangerouslyAllowBrowser: true });
    let response;
    try {
      response = await client.beta.messages.create({
        model: 'claude-opus-5-5',
        max_tokens: 16000,
        betas: ['server-side-fallback-2026-07-01'],
        fallbacks: 'default',
        output_config: { effort: 'low', format: { type: 'json_schema', schema: SCHEMA } },
        system: SYSTEM,
        messages: [{ role: 'user', content: [
          { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: dataUrl.split(',')[1] } },
          { type: 'text', text: `Date du jour : ${today}. Extrais les données de cette capture.` }
        ] }]
      });
    } catch (e) {
      if (e instanceof Anthropic.AuthenticationError) throw new Error('Clé API refusée : vérifie-la dans l\'écran des profils.');
      if (e instanceof Anthropic.PermissionDeniedError) throw new Error('Cette clé API n\'a pas accès au modèle demandé.');
      if (e instanceof Anthropic.RateLimitError) throw new Error('Trop de demandes ou crédit épuisé : réessaie plus tard.');
      if (e instanceof Anthropic.APIConnectionError) throw new Error('Connexion à l\'API impossible : vérifie ta connexion internet.');
      if (e instanceof Anthropic.APIError) throw new Error(`Erreur de l'API (${e.status ?? '?'}) : ${e.message}`);
      throw e;
    }
    if (response.stop_reason === 'refusal') throw new Error('L\'IA a refusé de traiter cette image.');
    if (response.stop_reason === 'max_tokens') throw new Error('Réponse de l\'IA incomplète : réessaie.');
    const text = response.content.filter(b => b.type === 'text').map(b => b.text).join('');
    let r;
    try { r = JSON.parse(text); } catch (e) { throw new Error('Réponse de l\'IA illisible : réessaie.'); }
    return r;
  }

  // Conversion du résultat IA en activité / données santé de l'application
  function fromCapture(r, today) {
    if (r.kind === 'activite' && r.activity) {
      const a = r.activity, date = /^\d{4}-\d{2}-\d{2}$/.test(a.date || '') ? a.date : today;
      const [hh, mm] = /^\d{1,2}:\d{2}/.test(a.start_time || '') ? a.start_time.split(':').map(Number) : [12, 0];
      const [y, mo, d] = date.split('-').map(Number);
      const start = new Date(y, mo - 1, d, hh, mm);
      return { kind: 'activite', notes: r.notes, items: [{ start: start.toISOString(), date, sport: a.sport || 'course', title: a.title || '',
        km: a.distance_km ? Math.round(a.distance_km * 100) / 100 : 0, sec: Math.round(a.duration_sec || 0), avgHr: a.avg_hr, maxHr: a.max_hr,
        ascent: a.ascent_m, cal: a.calories, te: a.aerobic_te, hrSamples: null, source: 'Capture' }] };
    }
    if (r.kind === 'sante' && r.health) {
      const h = r.health;
      return { kind: 'sante', notes: r.notes, health: { date: /^\d{4}-\d{2}-\d{2}$/.test(h.date || '') ? h.date : today,
        hrv: h.hrv_ms, bb: h.body_battery, rhr: h.resting_hr, sleepScore: h.sleep_score, sleepHours: h.sleep_hours } };
    }
    return { kind: 'inconnu', notes: r.notes || 'Aucune donnée Garmin reconnue sur cette image.' };
  }

  return { parseFile, parseFIT, parseGPX, parseCSV, readCapture, fromCapture, sportOf };
})();
