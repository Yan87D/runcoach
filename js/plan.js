// Moteur de plan d'entraînement : allures, zones cardio, phases, volumes et séances.
const Plan = (() => {
  const DAY = 864e5;
  const NB = ' ';
  const pad = n => String(n).padStart(2, '0');
  const fmt = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  const parse = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
  const add = (d, n) => { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); x.setDate(x.getDate() + n); return x; };
  const monday = d => add(d, -((d.getDay() + 6) % 7));
  const diff = (a, b) => Math.round((parse(b) - parse(a)) / DAY); // b - a, en jours
  const r5 = x => Math.max(0, Math.round(x * 2) / 2);
  const cdist = (a, b) => { const x = Math.abs(a - b); return Math.min(x, 7 - x); };
  const km = x => (+x).toLocaleString('fr-FR', { maximumFractionDigits: 1 }) + NB + 'km';

  // ---- Temps et allures ----
  function parseTime(s) {
    if (!s) return null;
    s = String(s).trim().toLowerCase().replace(/\s/g, '').replace('min', '');
    let h = 0, m = 0, sec = 0;
    if (s.includes('h')) {
      const [a, b = ''] = s.split('h'); h = +a;
      const [mm = '0', ss = '0'] = b.split(':'); m = +mm || 0; sec = +ss || 0;
    } else {
      const p = s.split(':').map(Number);
      if (p.length === 3) [h, m, sec] = p; else if (p.length === 2) [m, sec] = p; else m = p[0];
    }
    const t = h * 3600 + m * 60 + sec;
    return isFinite(t) && t > 0 ? t : null;
  }
  function fmtTime(t) {
    t = Math.round(t); const h = Math.floor(t / 3600), m = Math.floor(t % 3600 / 60), s = t % 60;
    return h ? `${h}${NB}h${NB}${pad(m)}` + (s ? `:${pad(s)}` : '') : `${m}:${pad(s)}`;
  }
  const fmtPace = sec => { sec = Math.round(sec); return Math.floor(sec / 60) + ':' + pad(sec % 60) + '/km'; };
  const fmtMin = m => m >= 60 ? `${Math.floor(m / 60)}${NB}h${NB}${pad(Math.round(m % 60))}` : `${Math.round(m)}${NB}min`;

  // Temps de course tenant compte de la distance : « 2:15 » sur un semi = 2 h 15, pas 2 min 15 s.
  // Une allure plus rapide que 2:30/km est impossible : on relit alors « a:b » comme heures:minutes.
  function parseRaceTime(s, km) {
    const t = parseTime(s);
    if (!t || !+km) return t;
    const parts = String(s).trim().split(':');
    if (t / km < 150 && parts.length === 2 && !/h/i.test(s)) return (+parts[0]) * 3600 + (+parts[1]) * 60;
    return t;
  }
  const plausible = (t, km) => t && km && t / km >= 150 && t / km <= 900;
  const normTime = (s, km) => { const t = parseRaceTime(s, km); if (!t) return s; const h = Math.floor(t / 3600), m = Math.floor(t % 3600 / 60), x = t % 60; return h ? `${h}:${pad(m)}:${pad(x)}` : `${m}:${pad(x)}`; };

  // Allure équivalente 10 km (s/km), via la formule de Riegel à partir de la perf de référence.
  function base10k(p) {
    const d = +p.refDist, t = parseRaceTime(p.refTime, d);
    if (plausible(t, d)) return t * Math.pow(10 / d, 1.06) / 10;
    return { debutant: 400, intermediaire: 330, confirme: 280 }[p.level] || 330;
  }
  // Allures d'entraînement dérivées de l'allure 10 km (b), cohérentes avec les tables VDOT de Daniels :
  // EF ≈ +20 à +30 %, allure marathon ≈ +10 %, seuil ≈ allure semi (+4 %), VMA ≈ allure 3 000 m (-8 %).
  function paces(p, race) {
    const b = base10k(p);
    const dist = race ? +race.distance : 10;
    const pred = b * 10 * Math.pow(dist / 10, 1.06);
    let tgt = race ? parseRaceTime(race.targetTime, dist) : null;
    if (!plausible(tgt, dist)) tgt = null;
    const d = +p.refDist, rt = parseRaceTime(p.refTime, d);
    return { base: b, ef: [b * 1.2, b * 1.3], recup: b * 1.38, marathon: b * 1.1, seuil: b * 1.04, vma: b * 0.92,
      race: (tgt || pred) / dist, predicted: pred, target: tgt, dist, ref: plausible(rt, d) ? { t: rt, d } : null };
  }

  // Données cardio effectives : saisies dans le profil, sinon estimées à partir de Garmin ou de l'âge.
  function median(a) { a = a.filter(x => x > 0).sort((x, y) => x - y); return a.length ? a[Math.floor(a.length / 2)] : null; }
  function hrInfo(p) {
    const acts = p.activities || [];
    const seenMax = Math.max(0, ...acts.map(a => +a.maxHr || 0));
    const ageMax = +p.age ? Math.round(208 - 0.7 * +p.age) : null; // formule de Tanaka
    const rhrs = [...Object.values(p.health || {}).map(h => +h.rhr), ...Object.values(p.checks || {}).map(c => +c.rhr)];
    const seenRest = median(rhrs);
    let max = +p.fcMax, maxSrc = 'profil';
    if (!max && seenMax >= 150) { max = Math.max(seenMax, ageMax || 0); maxSrc = seenMax >= (ageMax || 0) ? 'garmin' : 'âge'; }
    else if (!max && ageMax) { max = ageMax; maxSrc = 'âge'; }
    let rest = +p.fcRepos, restSrc = 'profil';
    if (!rest && seenRest) { rest = seenRest; restSrc = 'garmin'; }
    else if (!rest) { rest = 60; restSrc = 'défaut'; }
    const lthr = +p.lthr || null;
    return { max: max || null, rest, lthr, maxSrc, restSrc, seenMax: seenMax || null, seenRest, ageMax,
      method: lthr ? 'seuil' : max ? 'karvonen' : null, estimated: !!max && (maxSrc !== 'profil' || restSrc !== 'profil') && !lthr };
  }
  // Zones cardio : à partir de la FC au seuil si connue (méthode Friel), sinon Karvonen (FC de réserve).
  function zones(p) {
    const h = hrInfo(p);
    if (h.lthr) { const L = h.lthr, z = a => Math.round(L * a), top = h.max || Math.round(L * 1.08);
      return { Z1: [z(.7), z(.85) - 1], Z2: [z(.85), z(.9) - 1], Z3: [z(.9), z(.95) - 1], Z4: [z(.95), L], Z5: [L + 1, top] }; }
    if (!h.max) return null;
    const r = h.rest, res = h.max - r, z = a => Math.round(r + res * a);
    return { Z1: [z(.5), z(.6) - 1], Z2: [z(.6), z(.7) - 1], Z3: [z(.7), z(.8) - 1], Z4: [z(.8), z(.9) - 1], Z5: [z(.9), h.max] };
  }
  const ZONE_INFO = {
    Z1: { name: 'Récupération', feel: 'Très facile, respiration calme', use: 'Retour au calme, footing de récup' },
    Z2: { name: 'Endurance fondamentale', feel: 'Tu peux parler en phrases complètes', use: 'Footings, sortie longue : 75 à 80 % de ton volume' },
    Z3: { name: 'Tempo / allure marathon', feel: 'Tu parles par phrases courtes', use: 'Fin de sortie longue, allure marathon' },
    Z4: { name: 'Seuil', feel: 'Quelques mots seulement, effort soutenu', use: 'Fractionné long, allure semi ou 10 km' },
    Z5: { name: 'VMA', feel: 'Impossible de parler, effort maximal', use: 'Fractionné court : 200 à 1 000 m' }
  };
  const zonePace = pc => ({ Z1: [pc.recup], Z2: pc.ef, Z3: [pc.marathon], Z4: [pc.seuil], Z5: [pc.vma] });
  const zTxt = (ctx, z) => ctx.zones ? `${z} (${ctx.zones[z][0]}–${ctx.zones[z][1]}${NB}bpm)` : z;
  const efTxt = ctx => `${fmtPace(ctx.pc.ef[0])} à ${fmtPace(ctx.pc.ef[1])}`;
  const efMin = (k, ctx) => k * (ctx.pc.ef[0] + ctx.pc.ef[1]) / 2 / 60;

  // ---- Constructeurs de séances ----
  function ef(date, k, ctx, title = 'Footing') {
    k = r5(k); const min = efMin(k, ctx);
    return { date, type: 'ef', title, km: k, min, zone: 'Z2',
      blocks: [{ t: 'Footing en endurance', d: `${fmtMin(min)} · ${efTxt(ctx)} · ${zTxt(ctx, 'Z2')}`, c: 'ef' },
               { t: 'Repère', d: 'Allure où tu peux parler en phrases complètes', c: 'cool' }] };
  }
  function long(date, k, ctx, phase, dist) {
    k = r5(k); const min = efMin(k, ctx);
    const blocks = [];
    if ((phase === 'specifique') && dist >= 15) {
      const rp = r5(Math.min(k * 0.3, dist >= 40 ? 12 : 6));
      blocks.push({ t: 'Début en endurance', d: `${km(k - rp)} · ${efTxt(ctx)} · ${zTxt(ctx, 'Z2')}`, c: 'ef' });
      blocks.push({ t: 'Fin à allure course', d: `${km(rp)} à ${fmtPace(ctx.pc.race)}`, c: 'q' });
      return { date, type: 'long', title: 'Sortie longue avec allure course', km: k, min, zone: 'Z2 → Z3', blocks };
    }
    if (phase === 'seuil') {
      blocks.push({ t: 'Endurance', d: `${km(k)} · ${efTxt(ctx)} · ${zTxt(ctx, 'Z2')}`, c: 'ef' });
      blocks.push({ t: 'Finir un peu plus vite', d: 'Les 15 dernières minutes en ' + zTxt(ctx, 'Z3'), c: 'q' });
      return { date, type: 'long', title: 'Sortie longue progressive', km: k, min, zone: 'Z2 → Z3', blocks };
    }
    blocks.push({ t: 'Endurance', d: `${fmtMin(min)} · ${efTxt(ctx)} · ${zTxt(ctx, 'Z2')}`, c: 'ef' });
    blocks.push({ t: 'Ravitaillement', d: min > 75 ? 'Emporte de l\'eau et un gel ou des fruits secs' : 'Hydrate-toi avant de partir', c: 'cool' });
    return { date, type: 'long', title: 'Sortie longue', km: k, min, zone: 'Z2', blocks };
  }
  function qualityMain(phase, i, dist, ctx, lvl) {
    const P = fmtPace, pc = ctx.pc, deb = lvl === 'debutant';
    let L;
    if (phase === 'foncier') L = [
      ['Côtes', `${deb ? 6 : 8} × 45${NB}s en côte, retour en trottinant`],
      ['Fartlek', `${deb ? 8 : 10} × 1${NB}min vite / 1${NB}min lent`],
      ['Côtes courtes', `${deb ? 8 : 10} × 20${NB}s en côte raide, récupération en marchant`],
      ['Fartlek pyramide', `1-2-3-2-1${NB}min vite, récupération de même durée`]];
    else if (phase === 'seuil') L = [
      ['Seuil', `${deb ? 2 : 3} × 8${NB}min à ${P(pc.seuil)} · ${zTxt(ctx, 'Z4')}, récup 2${NB}min`],
      ['VMA courte', `${deb ? 8 : 10} × 400${NB}m à ${P(pc.vma)}, récup 1${NB}min`],
      ['Seuil long', `2 × ${deb ? 10 : 12}${NB}min à ${P(pc.seuil)}, récup 3${NB}min`],
      ['VMA longue', `${deb ? 4 : 6} × 800${NB}m à ${P(pc.vma)}, récup 2${NB}min`]];
    else if (phase === 'specifique') {
      const a = P(pc.race);
      if (dist <= 7) L = [['Allure 5 km', `6 × 800${NB}m à ${a}, récup 1${NB}min 30`], ['Allure 5 km', `3 × 1,5${NB}km à ${a}, récup 2${NB}min`]];
      else if (dist <= 15) L = [['Allure 10 km', `5 × 1${NB}km à ${a}, récup 1${NB}min 30`], ['Allure 10 km', `3 × 2${NB}km à ${a}, récup 2${NB}min`], ['Tempo', `20${NB}min continus à ${a}`]];
      else if (dist <= 30) L = [['Allure semi', `3 × 3${NB}km à ${a}, récup 2${NB}min`], ['Allure semi', `2 × 5${NB}km à ${a}, récup 3${NB}min`], ['Tempo', `8${NB}km continus à ${a}`]];
      else L = [['Allure marathon', `3 × 5${NB}km à ${a}, récup 3${NB}min`], ['Allure marathon', `2 × 8${NB}km à ${a}, récup 3${NB}min`], ['Tempo', `12${NB}km continus à ${a}`]];
    } else L = [['Rappel allure course', `3 × 1${NB}km à ${P(pc.race)}, récup 2${NB}min`]];
    return L[i % L.length];
  }
  function quality(date, k, ctx, phase, i, dist, lvl) {
    k = r5(k); const [title, main] = qualityMain(phase, i, dist, ctx, lvl);
    return { date, type: 'quality', title, km: k, min: efMin(k, ctx) * 0.92, zone: phase === 'foncier' ? 'Z3 – Z4' : 'Z4 – Z5',
      blocks: [{ t: 'Échauffement', d: `15–20${NB}min en endurance + 4 accélérations progressives`, c: 'ef' },
               { t: 'Corps de séance', d: main, c: 'q' },
               { t: 'Retour au calme', d: `10${NB}min de footing très lent + étirements légers`, c: 'cool' }] };
  }
  function renfo(date, phase, lvl) {
    // Programme détaillé fourni par le module Renfo (minuteur guidé) quand il est chargé
    if (typeof Renfo !== 'undefined') {
      const pr = Renfo.program(phase, lvl);
      return { date, type: 'renfo', title: 'Renforcement coureur', km: 0, min: Math.round(Renfo.totalSec(pr) / 60), zone: '',
        blocks: [{ t: `Circuit ${pr.rounds} tours · ${pr.focus}`, d: pr.items.map(it => Renfo.EX[it.id].name).join(', '), c: 'renfo' },
                 { t: 'Récupération', d: `${pr.rest}${NB}s entre exercices, 1${NB}min 30 entre tours`, c: 'cool' }] };
    }
    const focus = { foncier: 'tendons et gainage', seuil: 'puissance et pliométrie légère', specifique: 'maintien et gainage', affutage: 'activation légère' }[phase] || 'gainage';
    return { date, type: 'renfo', title: 'Renforcement coureur', km: 0, min: phase === 'affutage' ? 20 : 35, zone: '',
      blocks: [{ t: `Circuit ${phase === 'affutage' ? '2' : '3'} tours · ${focus}`, d: 'Gainage, fentes, squat sur une jambe, mollets, pont fessier', c: 'renfo' },
               { t: 'Récupération', d: `30${NB}s entre exercices, 1${NB}min 30 entre tours`, c: 'cool' }] };
  }
  function raceSession(date, race, ctx) {
    const d = +race.distance;
    const goal = ctx.pc.target ? `Objectif ${fmtTime(ctx.pc.target)}` : `Temps estimé ${fmtTime(ctx.pc.predicted)}`;
    return { date, type: 'race', title: race.name || 'Course', km: d, min: ctx.pc.race * d / 60, zone: '', race: true,
      blocks: [{ t: goal, d: `Allure cible ${fmtPace(ctx.pc.race)}`, c: 'race' },
               { t: 'Stratégie', d: 'Pars légèrement plus lentement que l\'allure cible les 2 premiers km, puis cale-toi', c: 'q' },
               { t: 'Échauffement', d: `10–15${NB}min de footing + 3 accélérations, 20${NB}min avant le départ`, c: 'ef' }] };
  }
  function restSession(date, title = 'Repos', d = 'Repos complet ou marche, mobilité douce') {
    return { date, type: 'rest', title, km: 0, min: 0, zone: '', blocks: [{ t: 'Récupération', d, c: 'rest' }] };
  }

  // ---- Choix des jours ----
  function chooseDays(avail, runs, longDay) {
    avail = [...new Set(avail.map(Number))].sort((a, b) => a - b);
    if (!avail.length) avail = [1, 3, 6];
    if (!avail.includes(longDay)) longDay = avail.includes(6) ? 6 : avail.includes(5) ? 5 : avail[avail.length - 1];
    const chosen = [longDay];
    while (chosen.length < runs && chosen.length < avail.length) {
      let best = null, bs = -1;
      for (const d of avail) {
        if (chosen.includes(d)) continue;
        const s = Math.min(...chosen.map(c => cdist(c, d)));
        if (s > bs) { bs = s; best = d; }
      }
      chosen.push(best);
    }
    const runDays = chosen.sort((a, b) => a - b);
    return { runDays, longDay, free: avail.filter(d => !runDays.includes(d)) };
  }

  // ---- Choix de la course cible ----
  function targetRace(p, today) {
    const fut = (p.races || []).filter(r => r.date >= today).sort((a, b) => a.date.localeCompare(b.date));
    return fut.find(r => r.priority === 'A') || fut[0] || null;
  }

  const PHASES = {
    foncier: { name: 'Foncier', color: 'var(--lime)' },
    seuil: { name: 'Seuil / VMA', color: 'var(--blue)' },
    specifique: { name: 'Spécifique', color: 'var(--orange)' },
    affutage: { name: 'Affûtage', color: 'var(--yellow)' }
  };

  // ---- Génération du plan ----
  function generate(p, race, startStr) {
    const dist = +race.distance, lvl = p.level || 'intermediaire';
    const raceD = parse(race.date), raceMon = monday(raceD);
    let start = monday(parse(startStr));
    let n = Math.round((raceMon - start) / (7 * DAY)) + 1;
    if (n > 24) { start = add(raceMon, -23 * 7); n = 24; }
    if (n < 1) return null;
    const ctx = { pc: paces(p, race), zones: zones(p) };

    // Phases
    let T = dist >= 40 ? 3 : dist >= 20 ? 2 : 1;
    if (n <= 4) T = 1;
    T = Math.min(T, n);
    const rest = n - T;
    let f = Math.round(rest * 0.4), s = Math.round(rest * 0.3), sp = rest - f - s;
    if (rest > 0 && sp < 1) { if (s > 0) s--; else if (f > 0) f--; sp++; }
    const phaseOf = i => i < f ? 'foncier' : i < f + s ? 'seuil' : i < rest ? 'specifique' : 'affutage';

    // Volumes
    const li = { debutant: 0, intermediaire: 1, confirme: 2 }[lvl] ?? 1;
    const key = dist <= 7 ? 0 : dist <= 15 ? 1 : dist <= 30 ? 2 : 3;
    const startKm = +p.weeklyKm || [15, 25, 40][li];
    const PEAK = [[20, 30, 45], [25, 40, 55], [32, 48, 65], [45, 65, 85]];
    const peak = Math.max(PEAK[key][li] * ((+race.elevation || 0) > 500 ? 1.1 : 1), startKm);
    const LONGCAP = [12, 16, 22, 32][key];

    // Jours
    const cap = [4, 5, 6][li];
    const avail = p.days && p.days.length ? p.days : [1, 3, 6];
    const runs = Math.min(avail.length, cap);
    const { runDays, longDay, free } = chooseDays(avail, runs, p.longDay ?? 6);
    const others = runDays.filter(d => d !== longDay).sort((a, b) => cdist(b, longDay) - cdist(a, longDay) || a - b);
    const q1 = others.length ? others[0] : null;
    const q2 = others.find(d => d !== q1 && cdist(d, q1) >= 2 && cdist(d, longDay) >= 2) ?? null;
    const renfoDay = free.length ? [...free].sort((a, b) => cdist(b, longDay) - cdist(a, longDay))[0] : null;

    // Autres courses (B/C) placées dans le plan
    const extra = (p.races || []).filter(r => r.id !== race.id && r.date < race.date);

    const weeks = [];
    let buildIdx = 0;
    for (let i = 0; i < n; i++) {
      const phase = phaseOf(i), ws = add(start, i * 7);
      let wk, recup = false;
      const fromEnd = n - 1 - i;
      if (phase === 'affutage') wk = fromEnd === 0 ? dist + peak * 0.25 : peak * (fromEnd === 1 ? 0.6 : 0.75);
      else {
        wk = Math.min(peak, startKm * Math.pow(1.08, buildIdx));
        if (i % 4 === 3 && i < rest - 1) { wk *= 0.75; recup = true; } else buildIdx++;
      }
      const sessions = [];
      const isRaceWeek = fromEnd === 0;
      if (isRaceWeek) {
        for (let d = 0; d < 7; d++) {
          const ds = fmt(add(ws, d)), toRace = diff(ds, race.date);
          if (toRace === 0) sessions.push(raceSession(ds, race, ctx));
          else if (toRace < 0) continue;
          else if (!runDays.includes(d)) continue;
          else if (toRace === 1) sessions.push({ ...ef(ds, 3, ctx, 'Déblocage'), blocks: [{ t: 'Déblocage', d: `15${NB}min très facile + 3 accélérations de 15${NB}s`, c: 'ef' }] });
          else if (toRace === 2) sessions.push(restSession(ds, 'Repos', 'Repos complet, hydratation et repas riches en glucides'));
          else if (d === q1 && toRace >= 3) sessions.push(quality(ds, 6, ctx, 'affutage', 0, dist, lvl));
          else sessions.push(ef(ds, 5, ctx, 'Footing + lignes droites'));
        }
      } else {
        const nQ = q1 == null ? 0 : (phase === 'affutage' || recup) ? 1 : (lvl === 'confirme' && q2 != null && phase !== 'foncier') ? 2 : 1;
        const qDays = nQ === 2 ? [q1, q2] : nQ === 1 ? [q1] : [];
        const longKm = Math.min(LONGCAP, wk * (lvl === 'debutant' ? 0.38 : 0.32));
        const qKm = Math.max(5, wk * 0.2);
        const efDays = runDays.filter(d => d !== longDay && !qDays.includes(d));
        const efKm = efDays.length ? Math.max(4, (wk - longKm - qKm * nQ) / efDays.length) : 0;
        for (let d = 0; d < 7; d++) {
          const ds = fmt(add(ws, d));
          if (d === longDay) sessions.push(long(ds, longKm, ctx, phase, dist));
          else if (qDays.includes(d)) sessions.push(quality(ds, qKm, ctx, phase, i + qDays.indexOf(d), dist, lvl));
          else if (efDays.includes(d)) {
            const s0 = ef(ds, efKm, ctx);
            if (renfoDay == null && d === efDays[0]) s0.blocks.push({ t: 'Renfo express', d: `15${NB}min de gainage après le footing`, c: 'renfo' });
            sessions.push(s0);
          } else if (d === renfoDay) sessions.push(renfo(ds, phase, lvl));
        }
        // Courses de préparation (B/C) cette semaine
        for (const r of extra) {
          if (r.date < fmt(ws) || r.date > fmt(add(ws, 6))) continue;
          const pr = { ...race, ...r };
          const rc = raceSession(r.date, pr, { ...ctx, pc: paces(p, pr) });
          rc.title += ' (préparation)';
          const idx = sessions.findIndex(x => x.date === r.date);
          if (idx >= 0) sessions[idx] = rc; else sessions.push(rc);
          const prev = fmt(add(parse(r.date), -1));
          const pi = sessions.findIndex(x => x.date === prev && (x.type === 'quality' || x.type === 'long'));
          if (pi >= 0) sessions[pi] = ef(prev, 5, ctx, 'Footing léger (veille de course)');
          sessions.sort((a, b) => a.date.localeCompare(b.date));
        }
      }
      const total = sessions.reduce((a, x) => a + (x.km || 0), 0);
      weeks.push({ i, start: fmt(ws), phase, recup, km: r5(total), sessions,
        title: isRaceWeek ? 'Semaine de course' : recup ? 'Semaine allégée' : PHASES[phase].name });
    }
    const phases = ['foncier', 'seuil', 'specifique', 'affutage'].map(k => ({ k, ...PHASES[k], weeks: weeks.filter(w => w.phase === k).length })).filter(x => x.weeks);
    return { race, start: fmt(start), weeks, phases, ctx };
  }

  function sessionOn(plan, ds) {
    if (!plan) return null;
    for (const w of plan.weeks) for (const s of w.sessions) if (s.date === ds) return s;
    return null;
  }
  function weekOf(plan, ds) {
    if (!plan) return null;
    return plan.weeks.find(w => ds >= w.start && ds <= fmt(add(parse(w.start), 6))) || null;
  }

  return { fmt, parse, add, monday, diff, parseTime, parseRaceTime, normTime, plausible, hrInfo, ZONE_INFO, zonePace, fmtTime, fmtPace, fmtMin, km, paces, zones, generate, targetRace, sessionOn, weekOf, ef, restSession, PHASES };
})();
