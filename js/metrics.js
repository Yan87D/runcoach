// Indicateurs calculés à partir des activités : charge (TRIMP), ratio aiguë/chronique, volumes, zones, tendance d'allure.
const Metrics = (() => {
  const isRun = a => a.sport === 'course';

  // TRIMP de Banister à partir de la FC moyenne ; sans FC, estimation selon la durée.
  function load(a, p) {
    const min = (a.sec || 0) / 60;
    if (!min) return 0;
    const h = Plan.hrInfo(p), max = h.max, rest = h.rest;
    if (a.avgHr && max > rest) {
      const r = Math.max(0, Math.min(1, (a.avgHr - rest) / (max - rest)));
      return Math.round(min * r * 0.64 * Math.exp(1.92 * r));
    }
    // Sans FC : charge estimée à partir du ressenti (RPE 1 à 10), si saisi
    if (+a.rpe) return Math.round(min * +a.rpe * 0.28);
    const k = { course: 1.4, velo: 1.0, natation: 1.1, marche: 0.5, renfo: 0.9 }[a.sport] ?? 0.8;
    return Math.round(min * k);
  }

  function acwr(p, today) {
    const acts = p.activities || [];
    if (!acts.length) return null;
    const t = Plan.parse(today);
    const sumSince = days => { const from = Plan.fmt(Plan.add(t, -days + 1)); return acts.filter(a => a.date >= from && a.date <= today).reduce((s, a) => s + load(a, p), 0); };
    const acute = sumSince(7), chronic = sumSince(28) / 4;
    const first = acts.reduce((m, a) => a.date < m ? a.date : m, today);
    const history = Plan.diff(first, today) + 1;
    const ratio = chronic > 0 ? acute / chronic : null;
    let zone = null;
    if (ratio != null) zone = ratio < 0.8 ? { k: 'bas', label: 'Sous-charge', tag: 't-blue' } : ratio <= 1.3 ? { k: 'ok', label: 'Zone optimale', tag: 't-lime' } : ratio <= 1.5 ? { k: 'haut', label: 'Vigilance', tag: 't-yellow' } : { k: 'risque', label: 'Risque de blessure', tag: 't-red' };
    return { acute: Math.round(acute), chronic: Math.round(chronic), ratio, zone, reliable: history >= 21 };
  }

  // Volume de course par semaine (lundi → dimanche), sur n semaines jusqu'à la semaine en cours
  function weeklyKm(p, today, n = 12) {
    const mon = Plan.monday(Plan.parse(today)), out = [];
    for (let i = n - 1; i >= 0; i--) {
      const s = Plan.add(mon, -7 * i), from = Plan.fmt(s), to = Plan.fmt(Plan.add(s, 6));
      const runs = (p.activities || []).filter(a => isRun(a) && a.date >= from && a.date <= to);
      out.push({ from, km: Math.round(runs.reduce((x, a) => x + (a.km || 0), 0) * 10) / 10, n: runs.length });
    }
    return out;
  }

  // Allure moyenne des sorties dont la FC moyenne est en zone 2, par semaine
  function z2Trend(p, today, n = 10) {
    const z = Plan.zones(p);
    if (!z) return null;
    const [lo, hi] = z.Z2, mon = Plan.monday(Plan.parse(today)), out = [];
    for (let i = n - 1; i >= 0; i--) {
      const s = Plan.add(mon, -7 * i), from = Plan.fmt(s), to = Plan.fmt(Plan.add(s, 6));
      const runs = (p.activities || []).filter(a => isRun(a) && a.date >= from && a.date <= to && a.avgHr >= lo && a.avgHr <= hi + 3 && a.km >= 3 && a.sec > 0);
      const km = runs.reduce((x, a) => x + a.km, 0), sec = runs.reduce((x, a) => x + a.sec, 0);
      out.push({ from, pace: km ? sec / km : null, n: runs.length });
    }
    return out;
  }

  // Répartition du temps par zone cardio (à partir des échantillons FC des fichiers .FIT / .GPX)
  function zoneSplit(a, p) {
    const z = Plan.zones(p);
    if (!z || !a.hrSamples || a.hrSamples.length < 10) return null;
    const keys = ['Z1', 'Z2', 'Z3', 'Z4', 'Z5'], sec = [0, 0, 0, 0, 0];
    const zi = hr => hr < z.Z2[0] ? 0 : hr < z.Z3[0] ? 1 : hr < z.Z4[0] ? 2 : hr < z.Z5[0] ? 3 : 4;
    for (let i = 1; i < a.hrSamples.length; i++) {
      const dt = Math.min(10, Math.max(0, a.hrSamples[i][0] - a.hrSamples[i - 1][0]));
      sec[zi(a.hrSamples[i][1])] += dt;
    }
    const tot = sec.reduce((x, y) => x + y, 0);
    if (!tot) return null;
    return keys.map((k, i) => ({ k, pct: Math.round(sec[i] / tot * 100) }));
  }

  // Conformité d'une activité par rapport à la séance prévue
  function conformity(a, s, p) {
    if (!s || !s.km || s.type === 'rest' || s.type === 'renfo') return null;
    const ratio = a.km / s.km;
    const split = zoneSplit(a, p);
    const lines = [];
    let ok = ratio >= 0.85 && ratio <= 1.2;
    lines.push(`Distance ${a.km.toLocaleString('fr-FR', { maximumFractionDigits: 1 })} / ${s.km.toLocaleString('fr-FR', { maximumFractionDigits: 1 })} km prévus (${Math.round(ratio * 100)} %)`);
    if ((s.type === 'ef' || s.type === 'long') && split) {
      const easy = split[0].pct + split[1].pct;
      lines.push(`${easy} % du temps en Z1–Z2`);
      if (s.type === 'ef' && easy < 75) { ok = false; lines.push('Footing trop rapide : ralentis pour rester en endurance'); }
    } else if ((s.type === 'ef' || s.type === 'long') && a.avgHr && Plan.zones(p)) {
      const z = Plan.zones(p);
      if (a.avgHr > z.Z2[1] + 3) { ok = false; lines.push(`FC moyenne ${a.avgHr} bpm, au-dessus de la Z2`); }
    }
    return { ok, lines };
  }

  return { load, acwr, weeklyKm, z2Trend, zoneSplit, conformity, isRun };
})();
