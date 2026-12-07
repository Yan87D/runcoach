// Conseils : nutrition adaptée à la séance et à la phase, repos et récupération.
// Repères généraux pour sportifs d'endurance (glucides 3 à 10 g/kg selon la charge, protéines 1,4 à 1,8 g/kg).
const Conseils = (() => {
  const NB = ' ';
  const n0 = x => Math.round(x).toLocaleString('fr-FR');
  const n1 = x => (Math.round(x * 10) / 10).toLocaleString('fr-FR');
  const tip = (ic, t, d) => ({ ic, t, d });

  // Type de journée pour la nutrition, à partir de la séance du jour
  function dayKind(s, raceSoon) {
    if (raceSoon != null && raceSoon.days === 0) return 'race';
    if (!s || s.type === 'rest') return 'rest';
    if (s.type === 'renfo') return 'renfo';
    if (s.type === 'race') return 'race';
    if (s.type === 'long' || (s.min || 0) >= 90) return 'long';
    if (s.type === 'quality') return 'quality';
    return 'ef';
  }
  const KIND_LABEL = { rest: 'Jour de repos', renfo: 'Jour de renforcement', ef: 'Jour d\'endurance', quality: 'Jour de séance de qualité', long: 'Jour de sortie longue', race: 'Jour de course' };

  function needs(p, s, kind, loading, weightGoal) {
    const w = +String(p.weight || '').replace(',', '.');
    if (!(w > 30 && w < 200)) return null;
    const km = s && s.km ? s.km : 0, min = s && s.min ? s.min : 0;
    // Dépense estimée : environ 30 kcal/kg en entretien, 1 kcal/kg/km en course, ~0,07 kcal/kg/min en renfo
    let kcal = w * 30 + (kind === 'renfo' ? w * 0.07 * min : w * km);
    const gk = loading ? 8 : { rest: 3.5, renfo: 4, ef: min > 60 ? 5.5 : 5, quality: 6, long: 7, race: 7 }[kind];
    const pk = weightGoal ? 1.8 : (+p.age >= 50 ? 1.7 : 1.6);
    const C = w * gk, P = w * pk;
    let F = (kcal - 4 * C - 4 * P) / 9;
    F = Math.min(1.5 * w, Math.max(0.8 * w, F));
    let total = 4 * C + 4 * P + 9 * F;
    let deficit = 0;
    if (weightGoal && kind === 'rest') { deficit = 300; total -= deficit; F = Math.max(0.6 * w, F - deficit / 9); }
    const water = w * 0.03 + (kind === 'renfo' ? 0.3 : 0.5) * (min / 60);
    return { kcal: Math.round(total / 10) * 10, carbs: Math.round(C / 5) * 5, prot: Math.round(P / 5) * 5, fat: Math.round(F / 5) * 5, water: Math.round(water * 10) / 10, gk, pk, w, deficit };
  }

  // o : { p, s (séance du jour), next (séance de demain), wk (semaine du plan), race, daysToRace, today }
  function nutrition(o) {
    const { p, s, next, wk, race, daysToRace } = o;
    const longRace = race && +race.distance >= 21;
    const loading = race && daysToRace != null && daysToRace >= 1 && daysToRace <= (longRace ? 3 : 1) && +race.distance >= 10;
    const kind = dayKind(s, race && daysToRace != null ? { days: daysToRace } : null);
    const weightGoal = (p.goals || []).some(g => g.type === 'poids');
    const nd = needs(p, s, kind, loading, weightGoal);
    const tips = [];
    // Avant / pendant / après selon la séance du jour
    if (kind === 'race') {
      tips.push(tip('🍞', 'Petit-déjeuner 3' + NB + 'h avant le départ', 'Ton petit-déjeuner habituel, testé à l\'entraînement : pain, confiture, banane, boisson chaude. Rien de nouveau aujourd\'hui.'));
      tips.push(tip('💧', 'Hydratation', `500${NB}ml dans les 2${NB}h avant le départ, puis par petites gorgées. Arrête de boire 20${NB}min avant le départ.`));
      if (longRace) tips.push(tip('🥤', 'Pendant la course', `30 à 60${NB}g de glucides par heure dès la 45e minute (gels, boisson d'effort), avec de l'eau à chaque ravitaillement.`));
      tips.push(tip('🥛', 'Après la ligne', 'Boisson et collation sucrée-salée tout de suite, puis un vrai repas glucides + protéines dans les 2' + NB + 'h.'));
    } else if (kind === 'long') {
      tips.push(tip('⏰', 'Avant la sortie longue', `Repas complet 3${NB}h avant : riz ou pâtes, protéines maigres, peu de fibres. Ou une collation légère 1${NB}h avant si tu cours le matin.`));
      tips.push(tip('🥤', `Pendant (au-delà de 1${NB}h${NB}15)`, `30 à 60${NB}g de glucides par heure : gel, boisson d'effort ou fruits secs. C'est le moment de tester ta stratégie de course.`));
      tips.push(tip('🥛', `Dans les 30${NB}min après`, 'Glucides et protéines (ratio 3 pour 1) : lait chocolaté, yaourt avec banane, ou sandwich jambon.'));
    } else if (kind === 'quality') {
      tips.push(tip('⏰', 'Avant la séance', `Repas léger 2 à 3${NB}h avant, ou une banane 45${NB}min avant. Évite les plats gras et riches en fibres.`));
      tips.push(tip('🥛', 'Après la séance', `20 à 25${NB}g de protéines et des glucides dans l'heure : la récupération commence à table.`));
    } else if (kind === 'ef') {
      tips.push(tip('🏃', 'Footing en endurance', `Pas besoin de manger pendant une sortie de moins de 1${NB}h. Tu peux courir à jeun s'il est très facile et que tu te sens bien.`));
      tips.push(tip('🍽️', 'Après', 'Un repas équilibré classique suffit : féculents, légumes, protéines.'));
    } else if (kind === 'renfo') {
      tips.push(tip('💪', 'Renforcement', `Une collation protéinée après la séance (yaourt grec, fromage blanc, œufs) aide la reconstruction musculaire. Vise 20 à 25${NB}g de protéines.`));
    } else {
      tips.push(tip('😴', 'Jour de repos', 'Moins de glucides qu\'un jour d\'entraînement, mais garde tes protéines : c\'est aujourd\'hui que les muscles se reconstruisent.'));
    }
    // Demain
    if (next && kind !== 'race') {
      if (next.type === 'race') tips.push(tip('🍝', 'Ce soir : veille de course', 'Dîner riche en glucides et pauvre en fibres (pâtes, riz blanc), sans plat nouveau ni épicé. Couche-toi tôt.'));
      else if (next.type === 'long') tips.push(tip('🍝', 'Ce soir : sortie longue demain', 'Dîner riche en glucides (pâtes, riz, pommes de terre) pour remplir tes réserves.'));
      else if (next.type === 'quality' && kind === 'rest') tips.push(tip('⚡', 'Demain : séance de qualité', 'Garde un dîner normal en glucides ce soir pour arriver avec de l\'énergie.'));
    }
    if (loading) tips.unshift(tip('🔋', `Recharge en glucides · J-${daysToRace}`, longRace ? `Les 3 derniers jours, monte à 8 à 10${NB}g de glucides par kg (pâtes, riz, pain, jus de fruits) et réduis les fibres et les graisses. Le poids peut monter de 1${NB}kg : c'est de l'eau stockée avec le glycogène, c'est normal.` : 'La veille, un dîner riche en glucides suffit pour un 10' + NB + 'km.'));
    // Phase du plan
    if (wk && !loading && kind !== 'race') {
      const PH = {
        foncier: tip('🥗', 'Phase foncière', 'Volume en hausse : ne saute pas de repas, et apporte des protéines à chaque repas pour encaisser la charge.'),
        seuil: tip('⚡', 'Phase seuil et VMA', 'Les séances intenses puisent dans tes réserves de glucides : place tes féculents avant et après ces séances.'),
        specifique: tip('🧪', 'Phase spécifique', 'Teste à l\'entraînement exactement ce que tu prendras le jour J : gels, boisson, petit-déjeuner. Jamais de nouveauté en course.'),
        affutage: tip('🎯', 'Affûtage', 'Le volume baisse : réduis un peu les portions, sauf les 3 derniers jours où tu augmentes les glucides.')
      };
      if (PH[wk.phase]) tips.push(PH[wk.phase]);
    }
    if (weightGoal) tips.push(tip('⚖️', 'Objectif poids', `Déficit léger de 300${NB}kcal uniquement les jours de repos, jamais avant une séance clé ni en semaine de course. Garde tes protéines élevées pour préserver tes muscles.`));
    tips.push(tip('🫗', 'Hydratation', 'Bois régulièrement dans la journée : des urines claires sont un bon repère. Par forte chaleur, ajoute des électrolytes.'));
    return { kind, label: KIND_LABEL[kind] + (loading ? ' · recharge glucidique' : ''), needs: nd, tips, weightGoal };
  }

  // o : { p, plan, s (séance du jour), yesterday (séance d'hier), wk, a (évaluation forme du jour), w (charge), today, lastRace }
  function recovery(o) {
    const { p, s, yesterday, wk, a, w, t: today } = o;
    const alerts = [], tips = [];
    // Sommeil sur 7 jours (données santé importées)
    const sl = [];
    for (let d = 0; d < 7; d++) { const h = (p.health || {})[Plan.fmt(Plan.add(Plan.parse(today), -d))]; if (h && h.sleepHours) sl.push(+h.sleepHours); }
    const target = wk && (wk.phase === 'specifique' || wk.phase === 'seuil') ? 8 : 7.5;
    const tStr = target === 8 ? `8${NB}h` : `7${NB}h${NB}30`;
    if (sl.length >= 2) {
      const avg = sl.reduce((x, y) => x + y, 0) / sl.length;
      const hh = Math.floor(avg), mm = Math.round((avg - hh) * 60);
      tips.push(tip('😴', `Sommeil : ${tStr} minimum`, avg < target - 0.2 ? `Ta moyenne est de ${hh}${NB}h${NB}${String(mm).padStart(2, '0')} sur ${sl.length} nuits : vise un coucher 30${NB}min plus tôt.` : `Ta moyenne est de ${hh}${NB}h${NB}${String(mm).padStart(2, '0')} sur ${sl.length} nuits : continue comme ça.`));
    } else tips.push(tip('😴', `Sommeil : ${tStr} minimum`, 'Le sommeil est ton premier outil de récupération. Importe tes captures « sommeil » Garmin pour suivre ta moyenne.'));
    // Forme du jour
    if (a) {
      if (a.level === 'epuise' || a.serious) alerts.push(tip('🛑', 'Forme du jour : ' + a.label.toLowerCase(), 'Repos aujourd\'hui. Si la fatigue dure plus de 3 jours malgré le repos, parles-en à un médecin.'));
      else if (a.level === 'fatigue') alerts.push(tip('⚠️', 'Forme du jour : ' + a.label.toLowerCase(), 'Ta séance a été allégée. Privilégie une soirée calme et un coucher tôt.'));
    }
    // Charge
    if (w && w.reliable && w.ratio != null) {
      if (w.ratio > 1.5) alerts.push(tip('🚩', `Charge en forte hausse (ratio ${n1(w.ratio)})`, 'Ta charge des 7 derniers jours est très supérieure à ton habitude : allège les 2 ou 3 prochains jours.'));
      else if (w.ratio > 1.3) alerts.push(tip('⚠️', `Charge en hausse (ratio ${n1(w.ratio)})`, 'Reste sur des footings faciles jusqu\'à la prochaine séance clé, et soigne ton sommeil.'));
    }
    // FC de repos et VFC du dernier relevé
    const last = Object.entries(p.health || {}).sort((x, y) => y[0].localeCompare(x[0]))[0];
    if (last && Plan.diff(last[0], today) <= 1) {
      const h = last[1];
      if (h.rhr && +p.fcRepos && h.rhr >= +p.fcRepos + 5) alerts.push(tip('❤️', `FC de repos élevée (${h.rhr}${NB}bpm)`, `${h.rhr - p.fcRepos}${NB}bpm au-dessus de ta valeur habituelle : signe de fatigue, de stress ou d'infection débutante. Si ça dure 3 jours, prends une semaine allégée.`));
      if (h.hrv && +p.hrvBase && h.hrv < p.hrvBase * 0.9) alerts.push(tip('📉', `VFC basse (${h.hrv}${NB}ms)`, `Sous ta moyenne de ${p.hrvBase}${NB}ms : ton système nerveux récupère encore. Évite l'intensité aujourd'hui.`));
    }
    // Récupération après la séance d'hier
    if (yesterday) {
      if (yesterday.type === 'long') tips.push(tip('🧊', 'Après la sortie longue d\'hier', `Auto-massage des cuisses et mollets au rouleau, 5${NB}min par jambe, et marche ou vélo très doux si tu as des courbatures.`));
      else if (yesterday.type === 'quality') tips.push(tip('🧊', 'Après la séance de qualité d\'hier', `Rouleau sur les mollets et les quadriceps, 5${NB}min par jambe. Attends 48${NB}h avant la prochaine séance intense.`));
      else if (yesterday.type === 'race') tips.push(tip('🏅', 'Lendemain de course', 'Repos ou marche, beaucoup d\'eau, repas riches en glucides et protéines. Pas d\'étirements intenses sur des muscles abîmés.'));
    }
    // Après la dernière course
    if (o.lastRace) {
      const { race, days } = o.lastRace, need = Math.round(+race.distance / 3);
      if (days >= 1 && days < need) alerts.push(tip('🏅', `Récupération post-course : jour ${days} sur ${need}`, `Repère courant : 1 jour facile par tranche de 3${NB}km courus. Encore ${need - days} jour${need - days > 1 ? 's' : ''} sans intensité après ${race.name}.`));
    }
    // Jours consécutifs d'entraînement
    let streak = 0;
    for (let d = 1; d <= 14; d++) {
      const ds = Plan.fmt(Plan.add(Plan.parse(today), -d));
      if ((p.done || {})[ds] || (p.activities || []).some(x => x.date === ds)) streak++; else break;
    }
    if (streak >= 6) alerts.push(tip('📆', `${streak} jours d'entraînement d'affilée`, 'Prévois un vrai jour de repos dans les 2 prochains jours : la progression se fait pendant la récupération.'));
    if (wk && wk.recup) tips.push(tip('🔋', 'Semaine allégée', 'Le volume baisse volontairement pour assimiler le travail des semaines précédentes. Ne rajoute pas de kilomètres.'));
    if (!s || s.type === 'rest') tips.push(tip('🧘', 'Jour de repos actif', `20${NB}min de marche ou de vélo doux, puis la routine mobilité ci-dessous.`));
    tips.push(tip('🍽️', 'Récupérer à table', 'Glucides et protéines dans l\'heure qui suit chaque séance, et de l\'eau tout au long de la journée.'));
    return { alerts, tips, signals: [
      'FC de repos plus élevée de 5' + NB + 'bpm pendant 3 jours',
      'VFC en baisse plusieurs jours de suite',
      'Allure habituelle qui paraît plus dure',
      'Envie de courir en berne, irritabilité, sommeil agité',
      'Douleur qui modifie ta foulée ou persiste plus de 3 jours'
    ] };
  }

  return { nutrition, recovery, needs, n0, n1 };
})();
