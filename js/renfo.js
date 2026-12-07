// Renforcement : bibliothèque d'exercices animés (silhouettes SVG), programmes par phase, minuteur guidé.
const Renfo = (() => {
  const NB = ' ';
  // Silhouette vue de profil, tournée vers la droite. Points : tête H, cou N, bassin P,
  // coude/poignet du bras proche (E1/W1) et éloigné (E2/W2), genou/cheville/orteils proches (K1/F1/T1) et éloignés (K2/F2/T2).
  const ST = { H: [60, 14], N: [60, 23], P: [60, 50], E1: [62, 37], W1: [64, 50], E2: [58, 37], W2: [56, 50], K1: [62, 70], F1: [61, 89], K2: [58, 70], F2: [57, 89] };
  const m = (a, b) => ({ ...a, ...b });
  const sh = (p, dx, dy) => Object.fromEntries(Object.entries(p).map(([k, [x, y]]) => [k, [x + dx, y + dy]]));
  const HIPS = { E1: [52, 38], W1: [58, 50], E2: [68, 38], W2: [62, 50] };
  const FWD = { E1: [72, 32], W1: [86, 32], E2: [71, 33], W2: [85, 33] };
  const SQUAT = { H: [68, 37], N: [62, 44], P: [46, 66], K1: [66, 70], F1: [60, 89], K2: [64, 71], F2: [58, 89], E1: [76, 44], W1: [90, 42], E2: [75, 45], W2: [89, 43] };
  const BRIDGE = { H: [22, 84], N: [31, 86], P: [58, 88], E1: [44, 89], W1: [56, 89], E2: [44, 88], W2: [56, 88], K1: [74, 70], F1: [82, 89], K2: [73, 71], F2: [81, 89] };
  const DEADBUG = { H: [24, 84], N: [33, 86], P: [60, 87], E1: [34, 72], W1: [35, 58], E2: [33, 72], W2: [34, 58], K1: [62, 67], F1: [80, 67], T1: [82, 61], K2: [61, 68], F2: [79, 68], T2: [81, 62] };
  const WALL = x => `<line x1="${x}" y1="10" x2="${x}" y2="91" class="fx"/>`;
  const STEP = '<rect x="58" y="84" width="40" height="7.5" rx="2" class="fx"/>';

  // mode : 'time' (q en secondes) ou 'reps' (q répétitions, tempo en secondes par répétition) ; side : par côté
  const EX = {
    planche: { name: 'Gainage frontal', muscles: 'Abdominaux, dos, épaules', mode: 'time', hold: true,
      cues: ['Coudes sous les épaules', 'Corps aligné de la tête aux talons', 'Serre les fessiers, ne creuse pas le dos', 'Respire calmement'],
      A: { H: [101, 71], N: [92, 76], P: [64, 79], E1: [92, 90], W1: [106, 90], E2: [90, 90], W2: [104, 90], K1: [44, 83], F1: [24, 85], T1: [27, 91], K2: [44, 84], F2: [24, 86], T2: [27, 91] },
      B: { P: [64, 77], K1: [44, 82], K2: [44, 83] } },
    lateral: { name: 'Gainage latéral', muscles: 'Obliques, moyen fessier', mode: 'time', side: true, hold: true,
      cues: ['Main ou coude sous l\'épaule', 'Bassin haut, corps aligné', 'Bras du dessus tendu vers le ciel', 'Change de côté à mi-temps'],
      A: { H: [97, 55], N: [88, 62], P: [60, 74], E1: [88, 76], W1: [88, 90], E2: [89, 48], W2: [90, 34], K1: [40, 82], F1: [20, 88], T1: [24, 91], K2: [40, 80], F2: [20, 86], T2: [24, 89] },
      B: { P: [60, 71], K1: [40, 80], K2: [40, 78] } },
    fente: { name: 'Fentes', muscles: 'Quadriceps, fessiers', mode: 'reps', side: true, tempo: 3,
      cues: ['Grand pas en avant, buste droit', 'Le genou arrière descend près du sol', 'Genou avant au-dessus de la cheville', 'Pousse sur le talon avant pour remonter'],
      A: m(ST, HIPS), B: { H: [60, 30], N: [60, 39], P: [60, 66], E1: [52, 54], W1: [58, 66], E2: [68, 54], W2: [62, 66], K1: [80, 68], F1: [80, 89], K2: [48, 84], F2: [32, 86], T2: [38, 91] } },
    squat: { name: 'Squat', muscles: 'Quadriceps, fessiers', mode: 'reps', tempo: 3,
      cues: ['Pieds largeur de bassin', 'Descends comme pour t\'asseoir', 'Dos droit, talons au sol', 'Genoux dans l\'axe des pieds'],
      A: m(ST, FWD), B: SQUAT },
    squat1: { name: 'Squat sur une jambe', muscles: 'Quadriceps, fessiers, stabilité du genou', mode: 'reps', side: true, tempo: 3,
      cues: ['Descends lentement sur 3 secondes', 'Genou dans l\'axe du pied, il ne rentre pas', 'Bassin horizontal', 'Tiens-toi à un mur si besoin'],
      A: m(ST, { ...FWD, K2: [66, 66], F2: [76, 83] }),
      B: { H: [72, 37], N: [66, 44], P: [50, 66], K1: [68, 72], F1: [60, 89], K2: [70, 62], F2: [90, 64], E1: [80, 44], W1: [94, 42], E2: [79, 45], W2: [93, 43] } },
    mollets: { name: 'Montées sur pointes', muscles: 'Mollets, tendon d\'Achille', mode: 'reps', tempo: 2,
      cues: ['Monte haut sur la pointe des pieds', 'Redescends lentement', 'Garde les genoux tendus', 'Variante : sur une jambe'],
      A: m(ST, HIPS), B: { ...sh(m(ST, HIPS), 0, -6), T1: [68, 89], T2: [64, 89] } },
    excentrique: { name: 'Mollets excentriques', muscles: 'Tendon d\'Achille, mollets', mode: 'reps', side: true, tempo: 4, extra: STEP,
      cues: ['Avant du pied sur une marche', 'Monte sur deux pieds', 'Redescends sur une seule jambe en 3 secondes', 'Le talon passe sous le niveau de la marche'],
      vb: '0 -6 120 102', A: { ...sh(m(ST, HIPS), -7, -11), T1: [62, 84], T2: [60, 84] }, B: { ...sh(m(ST, HIPS), -6, -1), T1: [62, 84], T2: [60, 84] } },
    pont: { name: 'Pont fessier', muscles: 'Fessiers, ischio-jambiers', mode: 'reps', tempo: 3,
      cues: ['Allongé sur le dos, pieds à plat', 'Pousse dans les talons pour monter le bassin', 'Épaules, bassin et genoux alignés en haut', 'Tiens 1 seconde, redescends doucement'],
      A: BRIDGE, B: { P: [58, 72], K1: [76, 66], K2: [75, 67] } },
    pont1: { name: 'Pont fessier sur une jambe', muscles: 'Fessiers, ischio-jambiers, gainage', mode: 'reps', side: true, tempo: 3,
      cues: ['Une jambe tendue dans l\'axe de la cuisse', 'Monte le bassin sans le faire pencher', 'Serre le fessier en haut', 'Redescends lentement'],
      A: m(BRIDGE, { K2: [74, 76], F2: [92, 70] }), B: { P: [58, 72], K1: [76, 66], K2: [76, 64], F2: [96, 58] } },
    corde: { name: 'Sauts sur place (corde)', muscles: 'Mollets, pieds, cardio', mode: 'time', dur: 0.6,
      cues: ['Petits sauts sur l\'avant du pied', 'Reste léger et rythmé', 'Genoux souples', 'Avec ou sans corde'],
      A: m(ST, { E1: [64, 38], W1: [70, 46], E2: [56, 38], W2: [50, 46] }), B: { ...sh(m(ST, { E1: [64, 38], W1: [70, 46], E2: [56, 38], W2: [50, 46] }), 0, -7), T1: [66, 86], T2: [62, 86] } },
    genoux: { name: 'Montées de genoux', muscles: 'Fléchisseurs de hanche, foulée', mode: 'time', dur: 0.8,
      cues: ['Genou à hauteur de hanche', 'Pose sur l\'avant du pied', 'Bras actifs comme en course', 'Buste droit, regard devant'],
      A: m(ST, { K1: [78, 56], F1: [74, 74], T1: [80, 76], E1: [50, 36], W1: [48, 48], E2: [68, 34], W2: [74, 24] }),
      B: m(ST, { K2: [78, 56], F2: [74, 74], T2: [80, 76], E2: [50, 36], W2: [48, 48], E1: [68, 34], W1: [74, 24] }) },
    climbers: { name: 'Mountain climbers', muscles: 'Abdominaux, fléchisseurs de hanche, cardio', mode: 'time', dur: 0.8,
      cues: ['Mains sous les épaules', 'Ramène les genoux vers la poitrine en alternance', 'Bassin stable, pas trop haut', 'Rythme soutenu mais contrôlé'],
      A: { H: [100, 60], N: [92, 64], P: [64, 70], E1: [92, 77], W1: [92, 90], E2: [91, 77], W2: [91, 90], K1: [80, 80], F1: [64, 86], T1: [68, 91], K2: [46, 78], F2: [28, 86], T2: [30, 91] },
      B: { K1: [46, 78], F1: [28, 86], T1: [30, 91], K2: [80, 80], F2: [64, 86], T2: [68, 91] } },
    squatSaut: { name: 'Squats sautés', muscles: 'Quadriceps, fessiers, explosivité', mode: 'reps', tempo: 2.5, dur: 1.2, vb: '0 -14 120 110',
      cues: ['Descends en squat', 'Saute le plus haut possible en poussant les bras', 'Réception souple sur l\'avant du pied', 'Enchaîne sans pause'],
      A: SQUAT, B: { ...sh(ST, 0, -10), E1: [64, 6], W1: [66, -6], E2: [58, 6], W2: [56, -6], T1: [66, 84], T2: [62, 84] } },
    chaise: { name: 'Chaise contre un mur', muscles: 'Quadriceps', mode: 'time', hold: true, extra: WALL(38),
      cues: ['Dos plaqué contre le mur', 'Cuisses parallèles au sol', 'Genoux au-dessus des chevilles', 'Respire, ne bloque pas'],
      A: { H: [45, 29], N: [44, 38], P: [44, 66], E1: [52, 50], W1: [58, 42], E2: [50, 50], W2: [56, 42], K1: [64, 66], F1: [64, 89], K2: [63, 67], F2: [63, 89] },
      B: { H: [45, 30] } },
    deadbug: { name: 'Dead bug', muscles: 'Abdominaux profonds', mode: 'reps', side: true, tempo: 4, dur: 3,
      cues: ['Allongé, bras vers le ciel, genoux à 90°', 'Bas du dos collé au sol', 'Tends un bras et la jambe opposée', 'Reviens et alterne'],
      A: DEADBUG, B: { E1: [20, 82], W1: [8, 80], K2: [80, 80], F2: [100, 82], T2: [102, 77] } },
    // Mobilité
    balancier: { name: 'Balancier de jambe', muscles: 'Hanches', mode: 'time', side: true, dur: 1.6, mob: true,
      cues: ['Tiens-toi à un mur', 'Balance la jambe d\'avant en arrière', 'Amplitude progressive, sans forcer', 'Buste stable'],
      A: m(ST, { K1: [76, 64], F1: [90, 76], T1: [94, 71], E2: [70, 30], W2: [80, 26] }), B: m(ST, { K1: [48, 66], F1: [36, 82], T1: [38, 89], E2: [70, 30], W2: [80, 26] }) },
    psoas: { name: 'Fente basse (psoas)', muscles: 'Fléchisseurs de hanche', mode: 'time', side: true, hold: true, mob: true,
      cues: ['Genou arrière au sol', 'Avance doucement le bassin', 'Buste droit, fessier serré', 'Tu dois sentir l\'étirement en haut de la cuisse arrière'],
      A: { H: [59, 33], N: [58, 42], P: [56, 70], E1: [68, 56], W1: [76, 66], E2: [67, 57], W2: [75, 67], K1: [76, 70], F1: [76, 89], K2: [40, 89], F2: [22, 90], T2: [18, 91] },
      B: { H: [62, 35], N: [61, 44], P: [59, 72], E1: [70, 58], W1: [77, 67] } },
    mollet: { name: 'Étirement des mollets', muscles: 'Mollets', mode: 'time', side: true, hold: true, mob: true, extra: WALL(100),
      cues: ['Mains contre le mur', 'Jambe arrière tendue, talon au sol', 'Avance le bassin vers le mur', 'Pas d\'à-coups'],
      A: { H: [85, 28], N: [78, 34], P: [56, 58], E1: [88, 36], W1: [99, 38], E2: [87, 37], W2: [99, 40], K1: [74, 72], F1: [78, 89], K2: [44, 74], F2: [32, 89], T2: [39, 90] },
      B: { H: [87, 29], N: [80, 35], P: [59, 59], K1: [76, 73] } },
    ischios: { name: 'Étirement des ischios', muscles: 'Ischio-jambiers', mode: 'time', side: true, hold: true, mob: true,
      cues: ['Jambe avant tendue, talon au sol, pointe vers le haut', 'Penche le buste dos droit', 'Mains glissent vers le tibia', 'Respire et relâche'],
      A: { H: [84, 32], N: [76, 36], P: [56, 52], E1: [80, 48], W1: [80, 62], E2: [79, 49], W2: [79, 63], K1: [68, 70], F1: [76, 88], T1: [80, 81], K2: [54, 70], F2: [54, 89] },
      B: { H: [88, 40], N: [80, 42], E1: [82, 54], W1: [80, 70], E2: [81, 55], W2: [79, 71] } }
  };

  // ---- Silhouette animée (SVG + SMIL : fonctionne hors ligne, sans vidéo à télécharger) ----
  const toe = (p, n) => p['T' + n] || [p['F' + n][0] + 7, p['F' + n][1]];
  const SEG = [['N', 'E2', 2], ['E2', 'W2', 2], ['P', 'K2', 2], ['K2', 'F2', 2], ['F2', 'T2', 2], ['N', 'P', 1], ['P', 'K1', 1], ['K1', 'F1', 1], ['F1', 'T1', 1], ['N', 'E1', 1], ['E1', 'W1', 1]];
  function figure(id, cls = '') {
    const ex = EX[id]; if (!ex) return '';
    const A = ex.A, B = m(A, ex.B);
    const pt = (p, k) => k[0] === 'T' ? toe(p, k[1]) : p[k];
    const dur = (ex.dur || (ex.hold ? 3 : (ex.tempo || 3))) + 's';
    const an = (attr, a, b) => a === b ? '' : `<animate attributeName="${attr}" values="${a};${b};${a}" dur="${dur}" repeatCount="indefinite" calcMode="spline" keyTimes="0;.5;1" keySplines=".45 0 .55 1;.45 0 .55 1"/>`;
    let s = `<svg viewBox="${ex.vb || '0 0 120 96'}" class="fig ${cls}" role="img" aria-label="Démonstration : ${ex.name}"><line x1="2" y1="91.5" x2="118" y2="91.5" class="gr"/>${ex.extra || ''}`;
    for (const [a, b, layer] of SEG) {
      const [x1, y1] = pt(A, a), [x2, y2] = pt(A, b), [X1, Y1] = pt(B, a), [X2, Y2] = pt(B, b);
      s += `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" class="${layer === 2 ? 'far' : a === 'N' && b === 'P' ? 'body' : 'near'}">${an('x1', x1, X1)}${an('y1', y1, Y1)}${an('x2', x2, X2)}${an('y2', y2, Y2)}</line>`;
    }
    s += `<circle cx="${A.H[0]}" cy="${A.H[1]}" r="6" class="head">${an('cx', A.H[0], B.H[0])}${an('cy', A.H[1], B.H[1])}</circle>`;
    return s + '</svg>';
  }

  // ---- Programmes ----
  const PROG = {
    foncier: { focus: 'tendons et gainage', rounds: 3, list: [['planche', 45], ['lateral', 30], ['fente', 12], ['squat1', 8], ['mollets', 20], ['pont', 15], ['corde', 60]],
      why: 'En phase foncière, le renforcement prépare les tendons et les muscles à l\'augmentation du volume : c\'est la meilleure assurance contre les blessures.' },
    seuil: { focus: 'puissance et pliométrie légère', rounds: 3, list: [['squatSaut', 10], ['genoux', 30], ['climbers', 30], ['excentrique', 12], ['squat1', 8], ['planche', 45], ['pont1', 10]],
      why: 'Les séances de seuil et de VMA demandent de la puissance : les sauts et les mollets excentriques améliorent l\'économie de course et protègent le tendon d\'Achille.' },
    specifique: { focus: 'maintien et gainage', rounds: 2, list: [['planche', 45], ['lateral', 30], ['pont1', 10], ['squat1', 8], ['excentrique', 12], ['deadbug', 8]],
      why: 'En phase spécifique, l\'objectif est de conserver les acquis sans fatiguer les jambes avant les séances clés : 2 tours suffisent.' },
    affutage: { focus: 'activation légère', rounds: 2, list: [['planche', 30], ['pont', 12], ['mollets', 15], ['genoux', 20]],
      why: 'Pendant l\'affûtage, on garde un peu de tonus sans créer de courbatures : séance courte, intensité modérée.' }
  };
  const MOBILITE = { name: 'Routine mobilité', focus: 'récupération', rounds: 1, rest: 10, list: [['balancier', 30], ['psoas', 30], ['mollet', 30], ['ischios', 30], ['pont', 12], ['deadbug', 6]] };
  const LVL = { debutant: { n: 1, f: 0.75, dr: -1 }, intermediaire: { n: 2, f: 1, dr: 0 }, confirme: { n: 3, f: 1.2, dr: 0 } };

  function program(phase, level) {
    const P = PROG[phase] || PROG.foncier, L = LVL[level] || LVL.intermediaire;
    const swap = level === 'debutant' ? { squat1: 'squat', squatSaut: 'chaise', pont1: 'pont', excentrique: 'mollets' } : {};
    const items = P.list.map(([id, q]) => {
      const orig = EX[id]; id = swap[id] || id; const ex = EX[id];
      if (ex.mode !== orig.mode) q = ex.mode === 'time' ? 30 : 10;
      return { id, q: ex.mode === 'time' ? Math.round(q * L.f / 5) * 5 : Math.max(4, Math.round(q * L.f)) };
    });
    return { name: `Renfo coureur · Niveau ${L.n}`, phase, focus: P.focus, why: P.why, rounds: Math.max(2, P.rounds + L.dr), rest: 30, roundRest: 90, items };
  }
  function mobility() { return { ...MOBILITE, items: MOBILITE.list.map(([id, q]) => ({ id, q })), roundRest: 0 }; }

  const LEG = /^(fente|squat1|excentrique|pont1|balancier|psoas|mollet|ischios)$/;
  const sideWord = id => LEG.test(id) ? 'jambe' : 'côté';
  const qtyTxt = it => { const ex = EX[it.id]; return (ex.mode === 'time' ? `${it.q}${NB}s` : `${it.q} rép.`) + (ex.side ? ` / ${sideWord(it.id)}` : ''); };
  const workSec = it => { const ex = EX[it.id]; const one = ex.mode === 'time' ? it.q : Math.round(it.q * (ex.tempo || 3)); return ex.side ? one * 2 : one; };

  function steps(prog) {
    const out = [{ kind: 'prep', dur: 10, it: prog.items[0], round: 1 }];
    for (let r = 1; r <= prog.rounds; r++) {
      prog.items.forEach((it, i) => {
        out.push({ kind: 'work', dur: workSec(it), it, round: r, idx: i });
        const lastOfRound = i === prog.items.length - 1;
        if (lastOfRound && r === prog.rounds) return;
        const next = lastOfRound ? prog.items[0] : prog.items[i + 1];
        out.push({ kind: 'rest', dur: lastOfRound ? prog.roundRest : prog.rest, it: next, round: lastOfRound ? r + 1 : r, between: lastOfRound });
      });
    }
    return out;
  }
  const totalSec = prog => steps(prog).reduce((x, s) => x + s.dur, 0);

  // ---- Minuteur (horodatage : reste juste même si l'écran se met en veille) ----
  const Timer = (() => {
    let st = null, iv = null, ac = null, lock = null;
    function beep(f = 880, d = 0.12) {
      try {
        ac = ac || new (window.AudioContext || window.webkitAudioContext)();
        const o = ac.createOscillator(), g = ac.createGain(); o.frequency.value = f; o.connect(g); g.connect(ac.destination);
        g.gain.setValueAtTime(0.25, ac.currentTime); g.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + d); o.start(); o.stop(ac.currentTime + d);
      } catch (e) { /* son indisponible */ }
    }
    const buzz = p => { try { navigator.vibrate && navigator.vibrate(p); } catch (e) { /* */ } };
    async function wake() { try { lock = await navigator.wakeLock.request('screen'); } catch (e) { lock = null; } }
    function enter(i) {
      st.i = i; const s = st.list[i];
      st.end = Date.now() + s.dur * 1000; st.left = s.dur; st.half = false; st.last = null;
      if (i > 0) { beep(s.kind === 'work' ? 1175 : 660, 0.3); buzz(s.kind === 'work' ? [200] : [80, 60, 80]); }
      st.cb.onStep(s, i, st.list);
    }
    function tick() {
      if (!st || st.paused) return;
      const s = st.list[st.i], left = Math.max(0, Math.ceil((st.end - Date.now()) / 1000));
      if (left !== st.last) {
        st.last = left;
        if (left <= 3 && left > 0) beep(880, 0.1);
        if (s.kind === 'work' && EX[s.it.id].side && !st.half && left <= s.dur / 2) { st.half = true; beep(990, 0.25); buzz([120]); st.cb.onHalf && st.cb.onHalf(); }
        st.cb.onTick(left, s);
      }
      if (left <= 0) { if (st.i + 1 < st.list.length) enter(st.i + 1); else finish(); }
    }
    function start(list, cb) {
      stop(); st = { list, cb, i: 0, paused: false, t0: Date.now() };
      beep(660, 0.05); wake();
      enter(0); iv = setInterval(tick, 200);
      document.addEventListener('visibilitychange', onVis);
    }
    function onVis() { if (document.visibilityState === 'visible' && st && !lock) wake(); }
    function pause() {
      if (!st) return;
      if (st.paused) { st.end = Date.now() + st.left * 1000; st.paused = false; }
      else { st.left = Math.max(0, (st.end - Date.now()) / 1000); st.paused = true; }
      return st.paused;
    }
    function skip(d) { if (!st) return; const j = st.i + d; if (j < 0) return; if (j >= st.list.length) finish(); else { st.paused = false; enter(j); } }
    function finish() { const cb = st.cb, sec = Math.round((Date.now() - st.t0) / 1000); stop(); beep(1320, 0.5); buzz([200, 100, 200]); cb.onEnd(sec); }
    function stop() {
      clearInterval(iv); iv = null; st = null; document.removeEventListener('visibilitychange', onVis);
      if (lock) { lock.release().catch(() => {}); lock = null; }
    }
    const running = () => !!st, paused = () => !!(st && st.paused);
    return { start, pause, skip, stop, running, paused };
  })();

  return { EX, figure, program, mobility, steps, totalSec, qtyTxt, workSec, sideWord, Timer, PROG };
})();
