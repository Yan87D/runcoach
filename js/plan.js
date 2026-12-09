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
  // Chaque séance contient ses étapes (steps) : { t, c: warm|work|cool|race|renfo, sec, lines: [[libellé, valeur]], segs: [[sec, couleur]], extra }
  // extra = étape hors total (ex. échauffement avant une course).
  const step = (t, c, sec, lines, o = {}) => ({ t, c, sec, lines, ...o });
  const stepsSec = steps => steps.reduce((x, s) => x + (s.extra ? 0 : s.sec), 0);
  const efLines = ctx => [['Allure', efTxt(ctx)], ['Intensité', zTxt(ctx, 'Z2')], ['Sensation', ZONE_INFO.Z2.feel]];
  const repLbl = x => x.km ? (x.km < 1 ? `${Math.round(x.km * 1000)}${NB}m` : km(x.km)) : secLbl(x.sec);
  const secLbl = s => s < 60 ? `${s}${NB}s` : s % 60 ? `${Math.floor(s / 60)}${NB}min${NB}${s % 60}` : `${s / 60}${NB}min`;
  function strides(n, s, rec) {
    const segs = []; for (let i = 0; i < n; i++) segs.push([s, 'work'], [rec, 'rec']);
    return step(`${n} accélérations de ${s}${NB}s`, 'warm', n * (s + rec), [
      ['Comment', 'Accélère progressivement jusqu\'à une allure vive, sans sprinter'],
      ['Entre deux', `${rec}${NB}s de trot ou de marche`]], { segs });
  }
  function ef(date, k, ctx, title = 'Footing', variant = '') {
    k = r5(k); let min = efMin(k, ctx);
    let steps;
    const total = min * 60;
    if (variant === 'deblocage') {
      steps = [step('Footing très facile', 'warm', 900, efLines(ctx)), strides(3, 15, 45),
        step('Retour au calme', 'cool', 300, [['Comment', 'Trottine ou marche, puis arrête-toi : le but est de rester frais']])];
      min = stepsSec(steps) / 60;
    } else {
      const w = Math.min(600, Math.round(total * .25 / 60) * 60), st = variant === 'droites' ? strides(4, 20, 40) : null;
      const c = 300, main = Math.max(300, Math.round((total - w - c - (st ? st.sec : 0)) / 60) * 60);
      steps = [step('Mise en route', 'warm', w, [['Allure', `${fmtPace(ctx.pc.recup)} ou plus lent`], ['Comment', 'Pars très doucement, laisse le corps chauffer']]),
        step('Footing en endurance', 'ef', main, efLines(ctx)), ...(st ? [st] : []),
        step('Retour au calme', 'cool', c, [['Comment', 'Ralentis progressivement, termine en marchant']])];
      min = stepsSec(steps) / 60;
    }
    return { date, type: 'ef', title, km: k, min, zone: 'Z2', steps, terms: ['ef', 'zone', ...(variant ? ['acc'] : [])],
      goal: variant === 'deblocage' ? 'Réveiller les jambes la veille de la course, sans te fatiguer.' : 'Construire ton endurance de base en restant facile. C\'est la séance qui te permet d\'encaisser toutes les autres.',
      blocks: [] };
  }
  function long(date, k, ctx, phase, dist) {
    k = r5(k);
    const pEf = (ctx.pc.ef[0] + ctx.pc.ef[1]) / 2, total = efMin(k, ctx) * 60, round = x => Math.round(x / 60) * 60;
    const start = step('Mise en route', 'warm', 600, [['Allure', `${fmtPace(ctx.pc.recup)} ou plus lent`], ['Comment', 'Pars vraiment lentement, la sortie est longue']]);
    const cool = step('Retour au calme', 'cool', 300, [['Comment', 'Marche, bois, puis mange une collation dans l\'heure']]);
    const mk = (main, o) => { const steps = [start, ...main, cool], min = stepsSec(steps) / 60;
      if (min > 60) steps.splice(steps.length - 1, 0, step('Boire et manger pendant la sortie', 'info', 0, [['Eau', 'Quelques gorgées toutes les 15 à 20 minutes'], ...(min > 75 ? [['Énergie', 'Un gel ou des fruits secs après 45 min, puis toutes les 30 à 40 min']] : [])]));
      return { date, type: 'long', km: k, min, steps, blocks: [], ...o }; };
    if (phase === 'specifique' && dist >= 15) {
      const rp = r5(Math.min(k * 0.3, dist >= 40 ? 12 : 6));
      const efSec = Math.max(300, round((k - rp) * pEf - 900));
      return mk([step('Course en endurance', 'ef', efSec, efLines(ctx)),
        step(`${km(rp)} à ton allure de course`, 'work', round(rp * ctx.pc.race), [['Allure', fmtPace(ctx.pc.race)], ['Comment', 'Cale-toi sur l\'allure de ton objectif, sans la dépasser']])],
        { title: 'Sortie longue avec allure course', zone: 'Z2 → Z3', terms: ['ef', 'course', 'zone'], goal: 'Apprendre à tenir ton allure de course avec des jambes déjà fatiguées.' });
    }
    if (phase === 'seuil') {
      const last = Math.min(900, round(total * .25));
      return mk([step('Course en endurance', 'ef', Math.max(300, round(total - 900 - last)), efLines(ctx)),
        step('Fin un peu plus vite', 'work', last, [['Allure', `environ ${fmtPace(ctx.pc.marathon)}`], ['Intensité', zTxt(ctx, 'Z3')], ['Sensation', ZONE_INFO.Z3.feel]])],
        { title: 'Sortie longue progressive', zone: 'Z2 → Z3', terms: ['ef', 'zone'], goal: 'Développer ton endurance et t\'habituer à accélérer en fin de sortie.' });
    }
    return mk([step('Course en endurance', 'ef', Math.max(300, round(total - 900)), efLines(ctx))],
      { title: 'Sortie longue', zone: 'Z2', terms: ['ef', 'zone'], goal: 'Courir longtemps et lentement pour habituer tes muscles, tes tendons et ton cœur à la durée.' });
  }
  // Corps de séance de qualité : parts = répétitions, rec = récupération (s), p = allure (s/km)
  function qualityDef(phase, i, dist, ctx, lvl) {
    const pc = ctx.pc, deb = lvl === 'debutant';
    const rep = (n, x) => Array.from({ length: n }, () => ({ ...x }));
    const cote = n => ({ parts: rep(n, { sec: 45 }), p: pc.seuil, hidePace: true, z: 'Z4', rec: 75, recTxt: 'redescends en trottinant', how: 'Trouve une côte régulière. Monte à effort soutenu, petits pas, buste droit', goal: 'Renforcer tes jambes et ta foulée, sans le choc de la vitesse sur le plat.', terms: ['cote', 'recup'] });
    const seuil = { p: pc.seuil, z: 'Z4', recTxt: 'en trottinant', how: 'Allure soutenue mais régulière : tu dois finir en pouvant encore en faire un peu', goal: 'Repousser le moment où l\'effort devient difficile, pour courir vite plus longtemps.', terms: ['seuil', 'recup', 'zone'] };
    const vma = { p: pc.vma, z: 'Z5', recTxt: 'en trottinant ou en marchant', how: 'Cours vite mais régulier : la dernière répétition au même temps que la première', goal: 'Augmenter ta vitesse maximale et ton souffle.', terms: ['vma', 'recup', 'zone'] };
    const rz = dist <= 15 ? 'Z4' : dist <= 30 ? 'Z3' : 'Z3';
    const course = { p: pc.race, z: dist <= 30 ? null : rz, recTxt: 'en trottinant', how: 'Cale-toi exactement sur l\'allure, ni plus vite ni plus lent', goal: 'Mémoriser l\'allure de ta course pour la tenir le jour J.', terms: ['course', 'recup'] };
    let L;
    if (phase === 'foncier') L = [
      { title: 'Côtes', ...cote(deb ? 6 : 8) },
      { title: 'Fartlek', parts: rep(deb ? 8 : 10, { sec: 60 }), p: pc.seuil, hidePace: true, z: 'Z4', rec: 60, recTxt: 'en trottinant lentement', how: 'Accélère à la sensation, sans regarder la montre : vite mais contrôlé', goal: 'Découvrir les changements de rythme en jouant avec la vitesse.', terms: ['fartlek', 'recup'] },
      { title: 'Côtes courtes', ...cote(deb ? 8 : 10), parts: rep(deb ? 8 : 10, { sec: 20 }), rec: 60, recTxt: 'redescends en marchant', how: 'Côte raide. Monte de façon puissante, bras actifs, genoux hauts', goal: 'Gagner en force et en puissance dans la foulée.' },
      { title: 'Fartlek pyramide', parts: [60, 120, 180, 120, 60].map(sec => ({ sec })), fixed: true, p: pc.seuil, hidePace: true, z: 'Z4', rec: 'same', recTxt: 'en trottinant', how: 'Plus c\'est long, moins tu vas vite', goal: 'Apprendre à doser ton effort selon la durée.', terms: ['fartlek', 'recup'] }];
    else if (phase === 'seuil') L = [
      { title: 'Seuil', ...seuil, parts: rep(deb ? 2 : 3, { sec: 480 }), rec: 120 },
      { title: 'VMA courte', ...vma, parts: rep(deb ? 8 : 10, { km: .4 }), rec: 60 },
      { title: 'Seuil long', ...seuil, parts: rep(2, { sec: deb ? 600 : 720 }), rec: 180 },
      { title: 'VMA longue', ...vma, parts: rep(deb ? 4 : 6, { km: .8 }), rec: 120 }];
    else if (phase === 'specifique') {
      const s = (title, n, k, rec) => ({ title, ...course, parts: rep(n, { km: k }), rec });
      if (dist <= 7) L = [s('Allure 5 km', 6, .8, 90), s('Allure 5 km', 3, 1.5, 120)];
      else if (dist <= 15) L = [s('Allure 10 km', 5, 1, 90), s('Allure 10 km', 3, 2, 120), { ...s('Tempo', 1, 1, 0), parts: [{ sec: 1200 }], terms: ['tempo', 'course'] }];
      else if (dist <= 30) L = [s('Allure semi', 3, 3, 120), s('Allure semi', 2, 5, 180), { ...s('Tempo', 1, 8, 0), terms: ['tempo', 'course'] }];
      else L = [s('Allure marathon', 3, 5, 180), s('Allure marathon', 2, 8, 180), { ...s('Tempo', 1, 12, 0), terms: ['tempo', 'course'] }];
    } else L = [{ title: 'Rappel allure course', ...course, parts: rep(3, { km: 1 }), rec: 120 }];
    return L[i % L.length];
  }
  function quality(date, kmMax, ctx, phase, i, dist, lvl) {
    const q = qualityDef(phase, i, dist, ctx, lvl), pc = ctx.pc, pEf = (pc.ef[0] + pc.ef[1]) / 2;
    const recOf = x => q.rec === 'same' ? x.sec : q.rec;
    const secOf = x => x.sec || x.km * q.p, kmOf = x => x.km || x.sec / q.p;
    const recs = () => q.parts.slice(0, -1).reduce((s, x) => s + recOf(x), 0);
    // Échauffement 15 min + accélérations 4 min + retour au calme 10 min
    const est = () => 900 / pEf + 240 / pc.recup + 600 / pc.recup + q.parts.reduce((s, x) => s + kmOf(x), 0) + recs() / 540;
    // Adapte le nombre de répétitions (ou la distance continue) au volume de la semaine
    const n0 = q.parts.length, full = q.parts[0].km;
    while (!q.fixed && est() > kmMax && q.parts.length > Math.max(2, Math.ceil(n0 / 2))) q.parts.pop();
    if (full && full > 2 && est() > kmMax) { const n = q.parts.length, cut = r5(Math.max(2, full - (est() - kmMax) / n)); q.parts.forEach(x => { x.km = cut; }); }
    const n = q.parts.length, x0 = q.parts[0], same = !q.fixed;
    const name = !same ? q.parts.map(x => x.sec / 60).join('-') + `${NB}min vite` : n > 1 ? `${n} × ${repLbl(x0)}` : `${repLbl(x0)} sans pause`;
    const segs = []; q.parts.forEach((x, j) => { segs.push([secOf(x), 'work']); if (j < n - 1) segs.push([recOf(x), 'rec']); });
    const short = secOf(x0) <= 90;
    const lines = [];
    if (!q.hidePace) lines.push(['Allure', fmtPace(q.p) + (x0.km ? `, soit ${fmtTime(secOf(x0))} par ${n > 1 ? 'répétition' : 'bloc'}` : '')]);
    if (q.z) lines.push(['Intensité', short ? `${q.z} à la sensation : le cardio n'a pas le temps de monter` : zTxt(ctx, q.z)]);
    if (q.z) lines.push(['Sensation', ZONE_INFO[q.z].feel]);
    lines.push(['Comment', q.how]);
    if (n > 1) lines.push(['Récupération', `${q.rec === 'same' ? 'même durée que l\'effort qui précède' : secLbl(q.rec)} entre chaque, ${q.recTxt}`]);
    const steps = [step('Échauffement', 'warm', 900, efLines(ctx).slice(0, 1).concat([['Comment', 'Footing facile pour chauffer les muscles']])), strides(4, 20, 40),
      step(name, 'work', segs.reduce((s, x) => s + x[0], 0), lines, { segs, main: true }),
      step('Retour au calme', 'cool', 600, [['Allure', `${fmtPace(pc.recup)} ou plus lent`], ['Comment', 'Footing très lent, puis étirements légers']])];
    return { date, type: 'quality', title: q.title, km: r5(est()), min: stepsSec(steps) / 60, zone: phase === 'foncier' ? 'Z3 – Z4' : q.z || 'Allure course', steps, terms: ['acc', ...q.terms], goal: q.goal, main: name, blocks: [] };
  }
  function renfo(date, phase, lvl) {
    const pr = Renfo.program(phase, lvl);
    return { date, type: 'renfo', title: 'Renforcement coureur', km: 0, min: Math.round(Renfo.totalSec(pr) / 60), zone: '', prog: pr,
      goal: 'Muscler tes jambes et ton tronc pour courir plus solide et éviter les blessures.',
      blocks: [{ t: `Circuit ${pr.rounds} tours · ${pr.focus}`, d: pr.items.map(it => Renfo.EX[it.id].name).join(', '), c: 'renfo' },
               { t: 'Récupération', d: `${pr.rest}${NB}s entre exercices, 1${NB}min 30 entre tours`, c: 'cool' }] };
  }
  function raceSession(date, race, ctx) {
    const d = +race.distance, sec = ctx.pc.race * d, P = ctx.pc.race;
    const part = (t, a, lines) => step(t, 'race', sec * a, lines);
    return { date, type: 'race', title: race.name || 'Course', km: d, min: sec / 60, zone: '', race: true, terms: ['course'], blocks: [],
      goal: ctx.pc.target ? `Objectif : ${fmtTime(ctx.pc.target)}, soit ${fmtPace(P)}.` : `Temps estimé : ${fmtTime(ctx.pc.predicted)}, soit ${fmtPace(P)}.`,
      steps: [step('Échauffement', 'warm', 900, [['Quand', `Termine environ 10${NB}min avant le départ`], ['Comment', d >= 40 ? 'Quelques minutes de trot suffisent, garde ton énergie' : 'Footing facile puis 3 accélérations']], { extra: true }),
        part('Départ prudent', .15, [['Allure', `${fmtPace(P + 5)} environ`], ['Comment', 'Ne te laisse pas emporter par la foule']]),
        part('Cœur de course', .65, [['Allure', fmtPace(P)], ['Comment', d >= 20 ? 'Reste régulier, bois et mange comme à l\'entraînement' : 'Reste régulier, relâche les épaules']]),
        part('Fin de course', .2, [['Allure', `${fmtPace(P)} ou plus vite`], ['Comment', 'Si tu te sens bien, accélère petit à petit']])] };
  }
  function restSession(date, title = 'Repos', d = 'Repos complet ou marche, mobilité douce') {
    return { date, type: 'rest', title, km: 0, min: 0, zone: '', goal: 'Laisser ton corps récupérer : c\'est pendant le repos que tu progresses.', blocks: [{ t: 'Récupération', d, c: 'rest' }] };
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
    let buildIdx = 0, reached = 0; // reached = plus gros volume hebdo réellement atteint
    for (let i = 0; i < n; i++) {
      const phase = phaseOf(i), ws = add(start, i * 7);
      let wk, recup = false;
      const fromEnd = n - 1 - i;
      if (phase === 'affutage') wk = fromEnd === 0 ? dist + peak * 0.25 : (reached || startKm) * (fromEnd === 1 ? 0.6 : 0.75);
      else {
        wk = Math.min(peak, startKm * Math.pow(1.08, buildIdx));
        if (i % 4 === 3 && i < rest - 1) { wk *= 0.75; recup = true; } else buildIdx++;
        reached = Math.max(reached, wk);
      }
      const sessions = [];
      const isRaceWeek = fromEnd === 0;
      if (isRaceWeek) {
        for (let d = 0; d < 7; d++) {
          const ds = fmt(add(ws, d)), toRace = diff(ds, race.date);
          if (toRace === 0) sessions.push(raceSession(ds, race, ctx));
          else if (toRace < 0) continue;
          else if (!runDays.includes(d)) continue;
          else if (toRace === 1) sessions.push(ef(ds, 3, ctx, 'Déblocage', 'deblocage'));
          else if (toRace === 2) sessions.push(restSession(ds, 'Repos', 'Repos complet, hydratation et repas riches en glucides'));
          else if (d === q1 && toRace >= 3) sessions.push(quality(ds, 8, ctx, 'affutage', 0, dist, lvl));
          else sessions.push(ef(ds, 5, ctx, 'Footing + lignes droites', 'droites'));
        }
      } else {
        const nQ = q1 == null ? 0 : (phase === 'affutage' || recup) ? 1 : (lvl === 'confirme' && q2 != null && phase !== 'foncier') ? 2 : 1;
        const qDays = nQ === 2 ? [q1, q2] : nQ === 1 ? [q1] : [];
        const longKm = Math.min(LONGCAP, wk * (lvl === 'debutant' ? 0.38 : 0.32));
        const qSess = qDays.map((d, j) => quality(fmt(add(ws, d)), Math.max(8, wk * (nQ === 2 ? 0.24 : 0.35)), ctx, phase, i + j, dist, lvl));
        const qTot = qSess.reduce((x, q) => x + q.km, 0);
        const efDays = runDays.filter(d => d !== longDay && !qDays.includes(d));
        const efKm = efDays.length ? Math.max(4, (wk - longKm - qTot) / efDays.length) : 0;
        for (let d = 0; d < 7; d++) {
          const ds = fmt(add(ws, d));
          if (d === longDay) sessions.push(long(ds, longKm, ctx, phase, dist));
          else if (qDays.includes(d)) sessions.push(qSess[qDays.indexOf(d)]);
          else if (efDays.includes(d)) {
            const s0 = ef(ds, efKm, ctx);
            if (renfoDay == null && d === efDays[0]) { s0.steps.push(step('Renfo express', 'renfo', 900, [['Comment', 'Gainage après le footing : planche, pont fessier, planche latérale']])); s0.min += 15; }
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
