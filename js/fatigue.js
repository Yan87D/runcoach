// Évaluation de la forme du jour et adaptation de la séance prévue.
const Fatigue = (() => {
  const META = {
    frais:   { label: 'En forme',               color: 'var(--lime)',   tag: 't-lime',   msg: 'Feu vert : la séance prévue est maintenue.' },
    modere:  { label: 'Fatigue modérée',        color: 'var(--yellow)', tag: 't-yellow', msg: 'On garde le volume, on retire l\'intensité.' },
    fatigue: { label: 'Fatigue marquée',        color: 'var(--orange)', tag: 't-orange', msg: 'Séance raccourcie, en endurance facile uniquement.' },
    epuise:  { label: 'Récupération nécessaire', color: 'var(--red)',    tag: 't-red',    msg: 'Aujourd\'hui, c\'est le repos qui te fait progresser.' }
  };
  const SERIOUS = ['Genou', 'Tendon d\'Achille'];

  // c : { sleep 1-10 (10 = excellent), sore 1-10 (10 = très courbaturé), stress 1-10, pains[], hrv, bb, rhr }
  // w : charge d'entraînement (Metrics.acwr), facultatif
  function assess(c, p, w) {
    const sleep = +c.sleep, sore = +c.sore, stress = +c.stress;
    let score = 0.4 * sleep * 10 + 0.3 * (11 - sore) * 10 + 0.3 * (11 - stress) * 10;
    const reasons = [];
    if (sleep <= 4) reasons.push('Sommeil insuffisant');
    if (sore >= 7) reasons.push('Courbatures marquées');
    if (stress >= 7) reasons.push('Stress ou fatigue mentale élevés');
    if (+c.bb) { score = 0.75 * score + 0.25 * +c.bb; if (+c.bb < 30) reasons.push('Body Battery basse'); }
    if (+c.rhr && +p.fcRepos && +c.rhr >= +p.fcRepos + 5) { score -= 10; reasons.push(`FC de repos élevée (+${+c.rhr - +p.fcRepos} bpm)`); }
    if (+c.hrv && +p.hrvBase && +c.hrv < 0.9 * +p.hrvBase) { score -= 10; reasons.push('VFC sous ta moyenne habituelle'); }
    if (w && w.reliable && w.ratio != null) {
      const r = w.ratio.toLocaleString('fr-FR', { maximumFractionDigits: 2 });
      if (w.ratio > 1.5) { score -= 10; reasons.push(`Charge en forte hausse (ratio ${r})`); }
      else if (w.ratio > 1.3) { score -= 5; reasons.push(`Charge en hausse (ratio ${r})`); }
    }
    const pains = (c.pains || []).filter(x => x !== 'Aucune');
    const serious = pains.some(x => SERIOUS.includes(x));
    if (pains.length) { score = Math.min(score, 50); reasons.push('Douleur : ' + pains.join(', ').toLowerCase()); }
    score = Math.round(Math.max(0, Math.min(100, score)));
    const level = score >= 75 ? 'frais' : score >= 55 ? 'modere' : score >= 40 ? 'fatigue' : 'epuise';
    return { score, level, pains, serious, reasons, ...META[level] };
  }

  function adapt(s, a, ctx) {
    if (!s || s.type === 'rest' || s.type === 'race') return s;
    if (a.serious || a.level === 'epuise') {
      return { ...Plan.restSession(s.date, a.serious ? 'Pas de course à pied aujourd\'hui' : 'Repos',
        a.serious ? 'Repos, ou 30 min de vélo ou de natation sans aucune douleur' : 'Repos complet ou 20 min de marche et mobilité douce'), changed: true };
    }
    if (s.type === 'renfo') {
      if (a.level === 'frais' && !a.pains.length) return s;
      return { ...s, title: 'Mobilité douce', min: 20, changed: true, prog: Renfo.mobility(), goal: 'Assouplir et détendre le corps sans le fatiguer.',
        blocks: [{ t: 'Mobilité', d: 'Routine guidée de 6 min, à faire 2 à 3 fois : hanches, chevilles, mollets, dos', c: 'cool' }] };
    }
    if (a.level === 'frais' && !a.pains.length) return s;
    let f = a.level === 'frais' ? 0.8 : a.level === 'modere' ? (s.type === 'ef' ? 1 : 0.9) : 0.6;
    if (a.pains.length) f = Math.min(f, 0.7);
    if (s.type === 'ef' && f === 1) return s;
    const k = Math.max(3, s.km * f);
    return { ...Plan.ef(s.date, k, ctx, s.type === 'long' ? 'Sortie longue allégée' : 'Footing facile'), changed: true };
  }

  return { assess, adapt, META };
})();
