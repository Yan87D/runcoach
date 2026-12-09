// Interface : écrans, formulaires, navigation.
const App = (() => {
  const NB = ' ';
  const $ = s => document.querySelector(s);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const uid = () => Math.random().toString(36).slice(2, 10);
  const DAYS = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi', 'Dimanche'];
  const D3 = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'];
  const D1 = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];
  const MONTHS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
  const MONTHS_L = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
  const LEVELS = { debutant: 'Débutant', intermediaire: 'Intermédiaire', confirme: 'Confirmé' };
  const COLORS = ['#ff6b1a', '#3db8ff', '#c6ff3d', '#ffc53d', '#ff4d5e', '#b48cff'];
  const TYPE_COLOR = { ef: 'var(--lime)', long: 'var(--lime)', quality: 'var(--orange)', renfo: 'var(--blue)', race: 'var(--red)', rest: 'var(--line)' };
  const DISTS = [['5', '5 km'], ['10', '10 km'], ['21.1', 'Semi-marathon'], ['42.195', 'Marathon']];
  const GOAL_TYPES = { chrono: ['🏁', 'Chrono'], poids: ['⚖️', 'Poids'], regularite: ['📅', 'Régularité'], autre: ['🎯', 'Autre'] };
  // Libellés et exemples des champs selon le type d'objectif : [intitulé, actuel, cible, ex. actuel, ex. cible, unité]
  const GOAL_FIELDS = {
    chrono: ['ex. Semi en moins de 2 h', 'Record actuel', 'Temps visé', 'ex. 2:15:00', 'ex. 1:59:59', ''],
    poids: ['ex. Perdre 3 kg avant le semi', 'Poids actuel (kg)', 'Poids visé (kg)', 'ex. 76,5', 'ex. 74', 'kg'],
    regularite: ['ex. Courir 4 fois par semaine', 'Séances / semaine actuellement', 'Séances / semaine visées', 'ex. 2', 'ex. 4', 'séances/sem.'],
    autre: ['ex. Finir un trail de 30 km', 'Situation actuelle', 'Cible', 'facultatif', 'facultatif', '']
  };

  let S = { profiles: [], activeId: null };
  let screen = 'accueil', planTab = 'plan', openWeek = null, formId = null, redoCheck = false;
  let dataTab = 'import', pending = null, busy = null, openAct = null, histLimit = 30;
  let detail = { ds: null, from: 'accueil', y: 0 };
  let conseilTab = 'nut', openEx = null, tm = null;

  const today = () => Plan.fmt(new Date());
  const prof = () => S.profiles.find(p => p.id === S.activeId) || null;
  const save = () => Store.set('state', S);
  const num = (x, d = 1) => (+x).toLocaleString('fr-FR', { maximumFractionDigits: d });
  const kmTxt = x => num(x) + NB + 'km';
  const dLong = ds => { const d = Plan.parse(ds); return `${DAYS[(d.getDay() + 6) % 7]} ${d.getDate()} ${MONTHS_L[d.getMonth()]}`; };
  const dShort = ds => { const d = Plan.parse(ds); return `${d.getDate()} ${MONTHS[d.getMonth()]}`; };
  const distName = d => { const x = DISTS.find(v => +v[0] === +d); return x ? x[1] : kmTxt(d); };
  const initial = n => (String(n || '?').trim()[0] || '?').toUpperCase();
  const val = id => { const e = document.getElementById(id); return e ? e.value.trim() : ''; };

  function toast(msg) {
    document.querySelectorAll('.toast').forEach(x => x.remove());
    const t = document.createElement('div'); t.className = 'toast'; t.textContent = msg;
    document.body.appendChild(t); setTimeout(() => t.remove(), 2200);
  }

  const V = {};

  // ---- Plan, séance du jour ----
  function getPlan(p) {
    const race = Plan.targetRace(p, today());
    if (!race) return null;
    if (!race.planStart) { race.planStart = Plan.fmt(Plan.monday(new Date())); save(); }
    return Plan.generate(p, race, race.planStart);
  }
  const ctxOf = (p, plan) => plan ? plan.ctx : { pc: Plan.paces(p, null), zones: Plan.zones(p) };
  function baseSession(p, plan, ds) {
    if (plan) {
      const s = Plan.sessionOn(plan, ds);
      if (s) return s;
      if (ds >= plan.start && ds <= plan.race.date) return Plan.restSession(ds, 'Jour de repos', 'Pas de séance prévue : repos ou marche');
    }
    const ctx = ctxOf(p, plan);
    return { ...Plan.ef(ds, { debutant: 5, intermediaire: 8, confirme: 10 }[p.level] || 8, ctx, 'Footing libre'), free: true };
  }
  // Km réalisés dans la semaine : activités importées, sinon séance prévue cochée « faite »
  function weekDoneKm(p, plan, wk) {
    let km = 0;
    for (let d = 0; d < 7; d++) {
      const ds = Plan.fmt(Plan.add(Plan.parse(wk.start), d));
      const runs = (p.activities || []).filter(a => a.date === ds && Metrics.isRun(a));
      if (runs.length) km += runs.reduce((x, a) => x + (a.km || 0), 0);
      else if ((p.done || {})[ds]) km += chosenSession(p, plan, ds).km || 0;
    }
    return Math.round(km * 10) / 10;
  }
  function chosenSession(p, plan, ds) {
    const base = baseSession(p, plan, ds), c = (p.checks || {})[ds];
    if (c && c.choice === 'adapted') return Fatigue.adapt(base, Fatigue.assess(c, p, c.w), ctxOf(p, plan));
    return base;
  }

  // ---- Fragments ----
  function blocksHtml(s) {
    return s.blocks.map(b => `<div class="session-block ${b.c || ''}"><b>${esc(b.t)}</b><div class="mute">${esc(b.d)}</div></div>`).join('');
  }
  // ---- Déroulé d'une séance ----
  const TERMS = {
    ef: ['Endurance', 'Course facile, où tu peux parler en phrases complètes. Si tu es essoufflé, ralentis ou marche.'],
    zone: ['Zones Z1 à Z5', 'Cinq niveaux d\'effort selon ton cœur, de très facile (Z1) à maximal (Z5). Le détail est dans Plan → Zones cardio.'],
    acc: ['Accélérations', 'Courtes montées en vitesse progressives. Elles préparent les muscles, ce ne sont pas des sprints.'],
    recup: ['Récupération', 'Le temps entre deux efforts. Tu continues de trottiner ou de marcher pour repartir en forme.'],
    seuil: ['Seuil', 'L\'allure la plus rapide que tu pourrais tenir environ une heure.'],
    vma: ['VMA', 'Vitesse maximale aérobie : la vitesse à laquelle ton souffle est à son maximum. Tu la tiens environ 6 minutes.'],
    fartlek: ['Fartlek', 'Alternance de passages rapides et lents, à la sensation.'],
    cote: ['Côtes', 'Montées courtes répétées. La pente fait travailler les muscles sans devoir courir très vite.'],
    tempo: ['Tempo', 'Effort soutenu et régulier, sans pause.'],
    course: ['Allure de course', 'La vitesse à tenir le jour J pour atteindre ton temps visé.']
  };
  const BAR = { warm: 'var(--lime)', ef: 'var(--lime)', work: 'var(--orange)', rec: 'var(--mute)', cool: 'var(--blue)', race: 'var(--red)', renfo: 'var(--blue)' };
  const BAR_LBL = [['ef', 'facile'], ['work', 'effort'], ['rec', 'récupération'], ['cool', 'retour au calme'], ['race', 'course']];
  const secTxt = x => x < 60 ? x + NB + 's' : Plan.fmtMin(Math.round(x / 60));
  function stepsHtml(s) {
    if (!s.steps) return blocksHtml(s);
    const segs = s.steps.filter(x => x.sec && !x.extra).flatMap(x => x.segs || [[x.sec, x.c]]).map(([a, c]) => [a, c === 'warm' ? 'ef' : c === 'renfo' ? 'cool' : c]);
    const used = new Set(segs.map(x => x[1]));
    let n = 0;
    return `<div class="sbar" role="img" aria-label="Déroulé de la séance">${segs.map(([a, c]) => `<span style="flex:${a};background:${BAR[c]}"></span>`).join('')}</div>
      <div class="sleg">${BAR_LBL.filter(([k]) => used.has(k)).map(([k, l]) => `<span><i style="background:${BAR[k]}"></i>${l}</span>`).join('')}</div>
      ${s.steps.map(x => `<div class="st ${x.main ? 'main' : ''}"><div class="sn" style="border-color:${BAR[x.c] || 'var(--line)'}">${x.c === 'info' ? '💧' : ++n}</div>
        <div class="sb"><div class="sh"><b>${esc(x.t)}</b>${x.sec ? `<span>${secTxt(x.sec)}</span>` : ''}</div>
        ${x.lines.map(([k, v]) => `<div class="sl"><span>${esc(k)}</span><div>${esc(v)}</div></div>`).join('')}</div></div>`).join('')}`;
  }
  const termsHtml = s => s.terms && s.terms.length ? `<div class="card"><h3>Les mots à connaître</h3>${s.terms.map(k => `<div class="sl" style="margin-top:8px"><div><b>${esc(TERMS[k][0])}</b> <span class="mute">: ${esc(TERMS[k][1])}</span></div></div>`).join('')}</div>` : '';

  V.detail = p => {
    const plan = getPlan(p), ds = detail.ds, t = today(), s = chosenSession(p, plan, ds), done = (p.done || {})[ds];
    let html = `<section class="wrap"><button class="link" onclick="App.closeSession()">← Retour</button>
      <p class="mute" style="margin-top:8px">${dLong(ds)}</p>
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px"><h1>${esc(s.title)}</h1>${typeTag(s)}</div>
      ${s.main ? `<p class="num" style="font-size:26px;color:var(--orange);margin-top:2px">${esc(s.main)}</p>` : ''}
      ${s.type === 'rest' ? '' : `<div class="row" style="margin-top:12px"><div class="stat"><small>Durée</small><div class="num">${Plan.fmtMin(s.min)}</div></div>${s.km ? `<div class="stat"><small>Distance</small><div class="num">${kmTxt(s.km)}</div></div>` : ''}</div>`}
      ${s.goal ? `<div class="card" style="margin-top:12px"><h3>Le but</h3><p style="margin-top:4px">${esc(s.goal)}</p></div>` : ''}`;
    if (s.prog) {
      html += `<div class="card"><h3>${s.title === 'Mobilité douce' ? 'La routine, à faire 2 à 3 fois' : `Le circuit : ${s.prog.rounds} tours`}</h3>
        <p class="mute" style="margin:4px 0 8px">${s.prog.rest}${NB}s de pause entre exercices. Touche un exercice pour voir le geste.</p>
        ${s.prog.items.map(it => exRow(it, openEx === it.id)).join('')}</div>
        ${ds === t ? `<button class="btn" onclick="App.startRenfo('${s.title === 'Mobilité douce' ? 'mob' : 'prog'}')">▶ Lancer la séance guidée</button>` : ''}`;
    } else html += `<div class="card"><h3>Le déroulé</h3>${stepsHtml(s)}</div>`;
    html += termsHtml(s);
    if (s.type !== 'rest' && ds <= t) html += `<button class="btn ${done ? 'ghost' : ''}" onclick="App.toggleDone('${ds}')">${done ? 'Faite ✓ (annuler)' : 'Marquer comme faite'}</button>`;
    return html + '</section>';
  };

  function sessionMeta(s) {
    const parts = [];
    if (s.km) parts.push(kmTxt(s.km));
    if (s.min) parts.push('~' + Plan.fmtMin(s.min));
    if (s.zone) parts.push(s.zone);
    return parts.join(' · ');
  }
  const typeTag = s => ({ ef: '<span class="tag t-lime">Footing</span>', long: '<span class="tag t-lime">Sortie longue</span>', quality: '<span class="tag t-orange">Qualité</span>', renfo: '<span class="tag t-blue">Renfo</span>', race: '<span class="tag t-red">Course</span>', rest: '<span class="tag t-grey">Repos</span>' }[s.type] || '');
  function ring(score, color) {
    return `<div class="ring" style="background:conic-gradient(${color} 0 ${score}%,var(--card2) ${score}% 100%)"><div>${score}</div></div>`;
  }

  // ---- Écrans ----

  V.profils = () => {
    const list = S.profiles.map(p => {
      const r = Plan.targetRace(p, today());
      const sub = r ? `${esc(r.name)} · ${distName(r.distance)}${r.targetTime ? ' · objectif ' + esc(r.targetTime) : ''}` : LEVELS[p.level] || '';
      return `<div class="card prof">
        <div class="avatar" style="border-color:${p.color}">${esc(initial(p.name))}</div>
        <div class="main" onclick="App.select('${p.id}')"><h3>${esc(p.name)}</h3><div class="mute">${sub}</div></div>
        ${p.id === S.activeId ? '<span class="tag t-lime">Actif</span>' : ''}
        <button class="icon-btn" onclick="App.editProfile('${p.id}')" title="Modifier">✎</button>
      </div>`;
    }).join('');
    return `<section class="wrap">
      <h1>Qui court${NB}?</h1>
      <p class="mute" style="margin:4px 0 16px">${S.profiles.length ? 'Choisis ton profil' : 'Bienvenue ! Crée un premier profil pour générer ton plan.'}</p>
      ${list}
      <button class="btn ghost" onclick="App.editProfile(null)">+ Nouveau profil</button>
      <h2>Sauvegarde</h2>
      <div class="card">
        <p class="mute" style="margin-bottom:12px">Tes données restent sur cet appareil. Exporte régulièrement une sauvegarde pour ne rien perdre (changement de téléphone, nettoyage du navigateur).</p>
        <div class="row"><button class="btn sm ghost" onclick="App.exportData()">Exporter</button>
        <button class="btn sm ghost" onclick="document.getElementById('imp').click()">Importer</button></div>
        <input type="file" id="imp" accept=".json,application/json" hidden onchange="App.importData(this)">
      </div>
      <h2>Lecture des captures (IA)</h2>
      <div class="card">
        <p class="mute" style="margin-bottom:12px">Facultatif. Pour lire tes captures d'écran Garmin, l'application utilise l'API Claude d'Anthropic avec ta propre clé (environ quelques centimes par capture). La clé reste sur cet appareil et n'est pas incluse dans les sauvegardes. Crée-la sur console.anthropic.com → API Keys.</p>
        ${S.settings && S.settings.apiKey ? `<p style="margin-bottom:10px">🔑 Clé enregistrée : <span class="mute">sk-ant-…${esc(S.settings.apiKey.slice(-4))}</span></p><button class="btn sm danger" onclick="App.clearApiKey()">Supprimer la clé</button>`
        : `<label class="field"><span>Clé API Claude</span><input class="f" id="api-key" type="password" autocomplete="off" placeholder="sk-ant-..."></label><button class="btn sm" onclick="App.saveApiKey()">Enregistrer la clé</button>`}
      </div>
    </section>`;
  };

  V.profilForm = () => {
    const p = S.profiles.find(x => x.id === formId) || { level: 'intermediaire', days: [0, 2, 4, 6], longDay: 6, refDist: '10' };
    const days = p.days || [];
    return `<section class="wrap">
      <h1>${formId ? 'Modifier le profil' : 'Nouveau profil'}</h1>
      <h2>Identité</h2>
      <label class="field"><span>Prénom ou surnom *</span><input class="f" id="pf-name" value="${esc(p.name)}" maxlength="30"></label>
      <div class="row">
        <label class="field"><span>Âge</span><input class="f" id="pf-age" type="number" inputmode="numeric" value="${esc(p.age)}"></label>
        <label class="field"><span>Poids (kg)</span><input class="f" id="pf-weight" type="number" inputmode="decimal" step="0.1" value="${esc(p.weight)}"></label>
      </div>
      <h2>Niveau</h2>
      <label class="field"><span>Niveau de course</span><select class="f" id="pf-level">${Object.entries(LEVELS).map(([k, l]) => `<option value="${k}" ${p.level === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
      <div class="row">
        <label class="field"><span>Perf de référence</span><select class="f" id="pf-refDist">${DISTS.map(([v, l]) => `<option value="${v}" ${+p.refDist === +v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
        <label class="field"><span>Temps réalisé</span><input class="f" id="pf-refTime" placeholder="52:30 ou 1:48:00" value="${esc(p.refTime)}"></label>
      </div>
      <label class="field"><span>Kilomètres par semaine actuellement</span><input class="f" id="pf-weeklyKm" type="number" inputmode="numeric" value="${esc(p.weeklyKm)}"></label>
      <h2>Cardio</h2>
      <div class="row">
        <label class="field"><span>FC max</span><input class="f" id="pf-fcMax" type="number" inputmode="numeric" value="${esc(p.fcMax)}"></label>
        <label class="field"><span>FC repos</span><input class="f" id="pf-fcRepos" type="number" inputmode="numeric" value="${esc(p.fcRepos)}"></label>
        <label class="field"><span>VFC moy. (ms)</span><input class="f" id="pf-hrvBase" type="number" inputmode="numeric" value="${esc(p.hrvBase)}"></label>
      </div>
      <p class="mute" style="margin:-4px 0 6px">Tu ne connais pas tes valeurs ? Laisse vide : elles seront estimées, puis précise-les dans Plan → Zones cardio.</p>
      <h2>Disponibilités</h2>
      <p class="mute" style="margin-bottom:8px">Jours où tu peux t'entraîner</p>
      <div class="chips" id="pf-days" style="margin-bottom:14px">${D3.map((d, i) => `<span class="chip ${days.includes(i) ? 'on' : ''}" data-d="${i}" onclick="this.classList.toggle('on')">${d}</span>`).join('')}</div>
      <label class="field"><span>Jour préféré pour la sortie longue</span><select class="f" id="pf-longDay">${DAYS.map((d, i) => `<option value="${i}" ${+p.longDay === i ? 'selected' : ''}>${d}</option>`).join('')}</select></label>
      <div id="pf-err"></div>
      <button class="btn" onclick="App.saveProfile()">${formId ? 'Enregistrer' : 'Créer le profil'}</button>
      ${formId ? `<button class="btn danger" onclick="App.deleteProfile('${formId}')">Supprimer ce profil</button>` : ''}
      <button class="btn ghost" onclick="App.go('profils')">Annuler</button>
    </section>`;
  };

  V.accueil = p => {
    const plan = getPlan(p), t = today();
    const race = plan ? plan.race : null;
    const first = esc(String(p.name).split(' ')[0]);
    let html = `<section class="wrap"><p class="mute" style="margin-top:6px">${dLong(t)}</p><h1>Salut, ${first} 👋</h1>`;
    if (!race) {
      html += `<div class="card empty" style="margin-top:14px"><div class="ic">🏁</div><h3>Aucune course au programme</h3>
        <p class="mute" style="margin:6px 0 14px">Ajoute ta prochaine course : ton plan d'entraînement sera généré automatiquement.</p>
        <button class="btn" onclick="App.editRace(null)">Ajouter une course</button></div>`;
    } else {
      const dd = Plan.diff(t, race.date);
      html += `<div class="card hero" style="margin-top:14px">
        <div style="font-size:13px;opacity:.9;text-transform:uppercase;font-weight:600">Prochaine course · priorité ${esc(race.priority)}</div>
        <h3 style="font-size:22px;margin:4px 0 10px">${esc(race.name)}</h3>
        ${dd === 0 ? '<div class="big num">Jour J 🔥</div>' : `<div style="display:flex;align-items:flex-end;gap:10px"><div class="big num">${dd}</div><div style="padding-bottom:6px">jour${dd > 1 ? 's' : ''}<br><small style="opacity:.85">${dShort(race.date)} · ${distName(race.distance)}</small></div></div>`}
      </div>`;
    }
    // Statistiques
    const c = (p.checks || {})[t];
    const a = c ? Fatigue.assess(c, p, c.w) : null;
    const wk = plan ? Plan.weekOf(plan, t) : null;
    const doneKm = wk ? weekDoneKm(p, plan, wk) : 0;
    html += `<div class="row">
      <div class="stat" onclick="App.go('seance')" style="cursor:pointer"><small>Forme du jour</small>
        ${a ? `<div class="num" style="color:${a.color}">${a.score}</div><small>${a.label}</small>` : `<div class="num" style="color:var(--mute)">—</div><small>Faire le check →</small>`}</div>
      <div class="stat"><small>Semaine</small>${wk ? `<div class="num">${num(doneKm)}<span style="font-size:16px">/${num(wk.km)}${NB}km</span></div><div class="bar" style="margin-top:6px"><span style="width:${Math.min(100, wk.km ? doneKm / wk.km * 100 : 0)}%;background:var(--lime)"></span></div>` : `<div class="num" style="color:var(--mute)">—</div><small>Pas de plan</small>`}</div>
    </div>`;
    if (wk) {
      html += `<h2>Cette semaine · ${esc(wk.title)}</h2><div class="week">`;
      for (let d = 0; d < 7; d++) {
        const ds = Plan.fmt(Plan.add(Plan.parse(wk.start), d));
        const s = Plan.sessionOn(plan, ds);
        const done = (p.done || {})[ds] || (p.activities || []).some(x => x.date === ds);
        html += `<div class="day ${ds === t ? 'today' : ds < t ? 'past' : ''}" onclick="App.openSession('${ds}')" title="${s ? esc(s.title) : 'Repos'}">${D1[d]}<b>${Plan.parse(ds).getDate()}</b><div class="dot" style="background:${s ? TYPE_COLOR[s.type] : 'var(--card)'}"></div><div class="ck">${done ? '✓' : ''}</div></div>`;
      }
      html += `</div><p class="mute" style="margin-top:8px">● vert : endurance · ● orange : qualité · ● bleu : renfo · ● rouge : course</p>`;
    }
    // Séance du jour
    const s = chosenSession(p, plan, t);
    const done = (p.done || {})[t];
    html += `<div class="card" style="margin-top:14px">
      <div style="display:flex;justify-content:space-between;gap:8px;align-items:flex-start"><span class="tag t-orange">Aujourd'hui</span>${done ? '<span class="tag t-lime">Faite ✓</span>' : c && c.choice === 'adapted' ? '<span class="tag t-yellow">Adaptée</span>' : ''}</div>
      <h3 style="margin-top:6px">${esc(s.title)}</h3><div class="mute">${sessionMeta(s) || 'Récupération'}</div>
      <button class="btn ghost" style="margin-top:14px" onclick="App.openSession('${t}')">Voir le déroulé</button>
      ${s.type === 'rest' ? '' : `<button class="btn" style="margin-top:8px" onclick="App.go('seance')">${c ? 'Voir ma séance →' : 'Vérifier ma forme →'}</button>`}
    </div>`;
    const tip = tipFor(s, plan, wk);
    html += `<div class="card"><h3>Conseil du jour</h3><p class="mute" style="margin-top:4px">${tip}</p></div></section>`;
    return html;
  };

  function tipFor(s, plan, wk) {
    const T = {
      long: `🍝 Sortie longue : repas riche en glucides 3${NB}h avant, 500${NB}ml d'eau dans l'heure qui précède. Au-delà de 1${NB}h${NB}15, prévois 30 à 60${NB}g de glucides par heure.`,
      quality: `⚡ Séance de qualité : repas léger 2 à 3${NB}h avant, échauffement complet, et ne pars pas trop vite sur la première répétition.`,
      ef: `🗣️ Endurance : tu dois pouvoir parler en phrases complètes. Trop facile n'existe pas, c'est là que se construit le foncier.`,
      renfo: `💪 Renforcement : la qualité du geste prime sur le nombre de répétitions. Une collation protéinée après la séance aide la récupération.`,
      rest: `😴 Jour de repos : vise 7${NB}h${NB}30 de sommeil et hydrate-toi régulièrement. Le corps progresse pendant la récupération.`,
      race: `🏁 Jour de course : petit-déjeuner habituel 3${NB}h avant le départ, rien de nouveau aujourd'hui. Pars prudemment !`
    };
    let tip = T[s.type] || T.ef;
    if (wk && wk.phase === 'affutage' && s.type !== 'race') tip = `🎯 Affûtage : le volume baisse, pas l'intensité. Ne rajoute pas de kilomètres, et augmente un peu la part de glucides les 3 derniers jours avant la course.`;
    return tip;
  }

  V.seance = p => {
    const plan = getPlan(p), t = today(), ctx = ctxOf(p, plan);
    const base = baseSession(p, plan, t);
    const c = (p.checks || {})[t];
    let html = `<section class="wrap"><h1>Check forme</h1><p class="mute" style="margin:4px 0 14px">Prévu aujourd'hui : <b style="color:var(--txt)">${esc(base.title)}</b>${base.km ? ' · ' + kmTxt(base.km) : ''}</p>`;
    if (!c || redoCheck) {
      const h = (p.health || {})[t];
      const v = c || { sleep: 7, sore: 3, stress: 3, pains: ['Aucune'], hrv: h && h.hrv, bb: h && h.bb, rhr: h && h.rhr };
      const pains = v.pains && v.pains.length ? v.pains : ['Aucune'];
      const range = (id, label, value, lo, hi) => `<div class="q"><label>${label} <b id="v-${id}">${value}/10</b></label>
        <input type="range" id="f-${id}" min="1" max="10" value="${value}" oninput="document.getElementById('v-${id}').textContent=this.value+'/10'">
        <div class="hint"><span>${lo}</span><span>${hi}</span></div></div>`;
      html += `<div class="card">
        ${range('sleep', 'Qualité du sommeil', v.sleep, 'Très mauvais', 'Excellent')}
        ${range('sore', 'Courbatures', v.sore, 'Aucune', 'Très fortes')}
        ${range('stress', 'Stress / fatigue mentale', v.stress, 'Serein', 'Épuisé')}
        <div class="q"><label>Douleur localisée${NB}?</label>
          <div class="chips" id="f-pains">${['Aucune', 'Mollet', 'Genou', 'Tendon d\'Achille', 'Hanche', 'Pied', 'Autre'].map(x => `<span class="chip ${pains.includes(x) ? 'on' : ''}" data-v="${esc(x)}" onclick="App.togPain(this)">${esc(x)}</span>`).join('')}</div>
        </div>
        <div class="q" style="margin:0"><label>Données Garmin du matin ${h && !c ? '<span class="tag t-blue">importées</span>' : '<span class="mute">facultatif</span>'}</label>
          <div class="row">
            <label class="field"><span>VFC (ms)</span><input class="f" id="f-hrv" type="number" inputmode="numeric" value="${esc(v.hrv)}"></label>
            <label class="field"><span>Body Battery</span><input class="f" id="f-bb" type="number" inputmode="numeric" min="0" max="100" value="${esc(v.bb)}"></label>
            <label class="field"><span>FC repos</span><input class="f" id="f-rhr" type="number" inputmode="numeric" value="${esc(v.rhr)}"></label>
          </div>
        </div>
      </div>
      <button class="btn orange" onclick="App.analyse()">Analyser ma forme</button>
      ${c ? '<button class="btn ghost" onclick="App.cancelRedo()">Annuler</button>' : ''}`;
      return html + '</section>';
    }
    const a = Fatigue.assess(c, p, c.w);
    const ad = Fatigue.adapt(base, a, ctx);
    const changed = ad !== base && ad.changed;
    const shown = c.choice === 'original' ? base : ad;
    html += `<div class="card"><div class="gauge">${ring(a.score, a.color)}
      <div><span class="tag ${a.tag}">${a.label}</span><p class="mute" style="margin-top:6px">${a.msg}</p>
      ${a.reasons.length ? `<p class="mute" style="margin-top:4px">${a.reasons.map(esc).join(' · ')}</p>` : ''}</div></div>
      <div style="text-align:right;margin-top:6px"><button class="link" onclick="App.redo()">Refaire le check</button></div></div>`;
    html += `<div class="card"><div style="display:flex;justify-content:space-between;align-items:center"><h3>${changed && c.choice !== 'original' ? 'Séance adaptée' : 'Ta séance'}</h3>${typeTag(shown)}</div>`;
    if (changed) html += `<div class="compare" style="margin:10px 0"><div class="${c.choice === 'original' ? '' : 'old'}">${esc(base.title)}${base.km ? ' · ' + kmTxt(base.km) : ''}</div><div>→</div><div style="color:${c.choice === 'original' ? 'var(--mute)' : 'var(--lime)'};font-weight:600;${c.choice === 'original' ? 'text-decoration:line-through' : ''}">${esc(ad.title)}${ad.km ? ' · ' + kmTxt(ad.km) : ''}</div></div>`;
    html += `<h3 style="font-size:16px;margin-top:6px">${esc(shown.title)}</h3><div class="mute">${sessionMeta(shown)}</div>${stepsHtml(shown)}`;
    if (shown.type === 'renfo') html += `<button class="btn ghost" style="margin-top:12px" onclick="App.startRenfo('${shown.title === 'Mobilité douce' ? 'mob' : 'prog'}')">▶ Lancer la séance guidée (minuteur)</button>`;
    const done = (p.done || {})[t];
    if (!c.choice && changed) html += `<div class="row" style="margin-top:14px"><button class="btn" onclick="App.choose('adapted')">Valider</button><button class="btn ghost" onclick="App.choose('original')">Garder l'originale</button></div>`;
    else {
      if (changed) html += `<p class="mute" style="margin-top:10px">Choix : ${c.choice === 'original' ? 'séance d\'origine' : 'séance adaptée'} · <button class="link" onclick="App.choose(null)">changer</button></p>`;
      if (shown.type !== 'rest') html += `<button class="btn ${done ? 'ghost' : ''}" style="margin-top:12px" onclick="App.toggleDone('${t}')">${done ? 'Faite ✓ (annuler)' : 'Marquer comme faite'}</button>`;
    }
    html += `</div>`;
    if (a.pains.length) html += `<div class="alert">⚠️ Si la douleur persiste plus de 3 jours, augmente à l'effort ou te fait boiter, consulte un professionnel de santé avant de reprendre.</div>`;
    return html + '</section>';
  };

  V.plan = p => {
    const tabs = `<div class="tabs"><button class="${planTab === 'plan' ? 'on' : ''}" onclick="App.planTab('plan')">Plan</button><button class="${planTab === 'courses' ? 'on' : ''}" onclick="App.planTab('courses')">Courses & objectifs</button></div>`;
    let html = `<section class="wrap"><h1>Mon plan</h1>${tabs}`;
    if (planTab === 'courses') return html + coursesHtml(p) + '</section>';
    const plan = getPlan(p), t = today();
    if (!plan) return html + `<div class="card empty"><div class="ic">📅</div><h3>Pas encore de plan</h3><p class="mute" style="margin:6px 0 14px">Ajoute une course à venir pour générer ton plan.</p><button class="btn" onclick="App.editRace(null)">Ajouter une course</button></div></section>`;
    const r = plan.race, n = plan.weeks.length;
    html += `<div class="card"><div style="display:flex;justify-content:space-between;gap:8px"><h3>${esc(r.name)}</h3><span class="mute">${n} semaine${n > 1 ? 's' : ''}</span></div>
      <div class="phases" style="margin-top:12px">${plan.phases.map(ph => `<div style="flex:${ph.weeks};background:${ph.color}" title="${ph.name} · ${ph.weeks} sem.">${ph.weeks >= 2 ? ph.name : ''}</div>`).join('')}</div>
      <div class="legend"><span>${dShort(plan.start)}</span><span>${dShort(r.date)} 🏁</span></div>
      <p class="mute" style="margin-top:8px">${plan.phases.map(ph => `${ph.name} ${ph.weeks}${NB}sem.`).join(' · ')}</p></div>`;
    const cur = Plan.weekOf(plan, t);
    if (openWeek == null) openWeek = cur ? cur.i : 0;
    html += `<h2>Semaines</h2><div class="card" style="padding:4px 16px">`;
    for (const w of plan.weeks) {
      const isCur = cur && cur.i === w.i;
      const past = Plan.fmt(Plan.add(Plan.parse(w.start), 6)) < t;
      const nRun = w.sessions.filter(s => s.km > 0 && s.type !== 'race').length, nRenfo = w.sessions.filter(s => s.type === 'renfo').length;
      html += `<div class="wkbox"><div class="wk ${isCur ? 'cur' : ''} ${past ? 'past' : ''}" onclick="App.toggleWeek(${w.i})">
        <div class="n">S${w.i + 1}</div>
        <div class="info"><b>${esc(w.title)}</b> ${isCur ? '<span class="tag t-lime">en cours</span>' : w.recup ? '<span class="tag t-blue">récup</span>' : ''}<div class="mute">${dShort(w.start)} · ${nRun} sortie${nRun > 1 ? 's' : ''}${nRenfo ? ' · ' + nRenfo + ' renfo' : ''}</div></div>
        <div class="km">${kmTxt(w.km)}</div></div>`;
      if (openWeek === w.i) {
        html += `<div class="wkdetail">`;
        for (const s0 of w.sessions) {
          const s = chosenSession(p, plan, s0.date), done = (p.done || {})[s.date];
          const dow = (Plan.parse(s.date).getDay() + 6) % 7;
          html += `<div class="ex" style="cursor:pointer" onclick="App.openSession('${s.date}')"><span>${D3[dow]} ${Plan.parse(s.date).getDate()} · ${esc(s.title)}<br><span class="mute">${s.main ? esc(s.main) + ' · ' : ''}${sessionMeta(s)}</span></span><span style="display:flex;align-items:center;gap:8px">
            ${s.type === 'rest' ? '' : `<button class="icon-btn" style="${done ? 'background:var(--lime);color:#0d1117;border-color:var(--lime)' : ''}" onclick="event.stopPropagation();App.toggleDone('${s.date}')" title="Marquer comme faite">✓</button>`}<span class="mute">›</span></span></div>`;
        }
        html += `</div>`;
      }
      html += `</div>`;
    }
    html += `</div>`;
    // Allures et zones
    const pc = plan.ctx.pc;
    const gap = pc.target ? (pc.predicted - pc.target) / pc.predicted : 0;
    html += `<h2>Tes allures</h2><div class="card">
      <p class="mute" style="margin-bottom:8px">${pc.ref ? `Calculées à partir de ta perf : ${distName(pc.ref.d)} en ${Plan.fmtTime(pc.ref.t)} (équivalent 10${NB}km : ${Plan.fmtTime(pc.base * 10)})` : `⚠️ Pas de perf de référence valide : allures estimées selon ton niveau. <button class="link" onclick="App.editProfile('${p.id}')">Ajouter ma perf</button>`}</p>
      <table class="paces">
      <tr><td>Endurance fondamentale (EF)</td><td>${Plan.fmtPace(pc.ef[0])} – ${Plan.fmtPace(pc.ef[1])}</td></tr>
      <tr><td>Allure marathon</td><td>${Plan.fmtPace(pc.marathon)}</td></tr>
      <tr><td>Seuil</td><td>${Plan.fmtPace(pc.seuil)}</td></tr>
      <tr><td>VMA (fractionné court)</td><td>${Plan.fmtPace(pc.vma)}</td></tr>
      <tr><td>Allure course ${pc.target ? '(objectif)' : '(estimée)'}</td><td style="color:var(--orange)">${Plan.fmtPace(pc.race)}</td></tr>
      <tr><td>Temps ${pc.target ? 'visé' : 'estimé'}</td><td>${Plan.fmtTime(pc.target || pc.predicted)}</td></tr>
      ${pc.target && Math.abs(gap) > 0.03 ? `<tr><td>Temps possible selon ta perf</td><td class="mute">${Plan.fmtTime(pc.predicted)}</td></tr>` : ''}
    </table>
    ${gap > 0.08 ? `<div class="alert" style="margin:10px 0 0">🎯 Objectif ambitieux : ${num(gap * 100, 0)}${NB}% plus rapide que ce que prédit ta perf. Vise d'abord une course de préparation pour le confirmer.</div>` : ''}
    </div>
    ${zonesCard(p, pc)}
    <div style="text-align:center"><button class="link" onclick="App.restartPlan()">Recalculer le plan à partir de cette semaine</button></div>`;
    return html + '</section>';
  };

  // Zones cardio avec la source des données et l'allure correspondante
  const SRC = { profil: 'saisie', garmin: 'Garmin', 'âge': 'estimée selon ton âge', 'défaut': 'valeur par défaut' };
  function zonesCard(p, pc) {
    const h = Plan.hrInfo(p), z = Plan.zones(p);
    if (!z) return `<div class="card"><h3>Zones cardio</h3><p class="mute" style="margin:6px 0 12px">Il manque ta FC max. Réponds à 3 questions pour définir tes zones Z1 à Z5.</p><button class="btn sm" onclick="App.go('zonesForm')">Définir mes zones</button></div>`;
    const zp = Plan.zonePace(pc), col = ['#8b96a5', 'var(--lime)', 'var(--yellow)', 'var(--orange)', 'var(--red)'];
    const how = h.method === 'seuil' ? `FC au seuil ${h.lthr}${NB}bpm (méthode Friel)` : `FC max ${h.max}${NB}bpm (${SRC[h.maxSrc]}) · FC repos ${h.rest}${NB}bpm (${SRC[h.restSrc]})`;
    return `<div class="card"><div style="display:flex;justify-content:space-between;align-items:center;gap:8px"><h3>Zones cardio</h3>${h.estimated ? '<span class="tag t-yellow">estimées</span>' : ''}</div>
      <p class="mute" style="margin:4px 0 8px">${how}</p>
      ${Object.entries(z).map(([k, [a, b]], i) => { const I = Plan.ZONE_INFO[k], pz = zp[k];
        return `<div class="zrow ${['Z2', 'Z3', 'Z4'].includes(k) ? 'key' : ''}"><span class="zdot" style="background:${col[i]}"></span>
          <div class="zt"><b>${k} · ${I.name}</b><small class="mute">${I.feel} · ${I.use}</small></div>
          <div class="zv"><b>${a}–${b}${NB}bpm</b><small class="mute">${pz.length > 1 ? Plan.fmtPace(pz[0]).replace('/km', '') + '–' + Plan.fmtPace(pz[1]) : '~' + Plan.fmtPace(pz[0])}</small></div></div>`; }).join('')}
      <button class="btn sm ghost" style="margin-top:12px" onclick="App.go('zonesForm')">${h.estimated ? 'Préciser mes zones' : 'Modifier mes zones'}</button></div>`;
  }

  // Questionnaire des zones cardio, pré-rempli avec les données connues
  V.zonesForm = p => {
    const h = Plan.hrInfo(p);
    const hint = (t) => `<small class="mute" style="display:block;margin-top:4px">${t}</small>`;
    return `<section class="wrap"><h1>Mes zones cardio</h1>
      <p class="mute" style="margin:4px 0 14px">3 questions. Les champs sont pré-remplis avec ce que l'app connaît déjà : corrige si besoin.</p>
      <div class="card"><h3>1. Ta FC maximale</h3>
        <p class="mute" style="margin:4px 0 10px">La plus haute fréquence vue en fin de course ou de test à fond (montre Garmin : Statistiques de performances → Fréquence cardiaque max).</p>
        <label class="field"><span>FC max (bpm)</span><input class="f" id="zf-max" type="number" inputmode="numeric" value="${esc(p.fcMax || (h.max && h.maxSrc !== 'profil' ? h.max : ''))}"></label>
        ${hint([h.seenMax ? `Max vu dans tes activités importées : ${h.seenMax}${NB}bpm` : '', h.ageMax ? `Estimation selon ton âge : ${h.ageMax}${NB}bpm` : 'Indique ton âge dans le profil pour une estimation'].filter(Boolean).join(' · '))}</div>
      <div class="card"><h3>2. Ta FC au repos</h3>
        <p class="mute" style="margin:4px 0 10px">Mesurée le matin au réveil, allongé, avant de te lever (Garmin : FC au repos du jour).</p>
        <label class="field"><span>FC repos (bpm)</span><input class="f" id="zf-rest" type="number" inputmode="numeric" value="${esc(p.fcRepos || h.seenRest || '')}"></label>
        ${h.seenRest ? hint(`Médiane de tes relevés Garmin et check forme : ${h.seenRest}${NB}bpm`) : ''}</div>
      <div class="card"><h3>3. Ta FC au seuil (facultatif)</h3>
        <p class="mute" style="margin:4px 0 10px">La plus précise. Garmin l'affiche si ta montre la calcule (Seuil lactique). Sinon, test : 30${NB}min seul à fond régulier, FC moyenne des 20 dernières minutes.</p>
        <label class="field"><span>FC au seuil (bpm)</span><input class="f" id="zf-lthr" type="number" inputmode="numeric" value="${esc(p.lthr)}" placeholder="laisser vide si inconnue"></label></div>
      <div id="zf-err"></div>
      <button class="btn" onclick="App.saveZones()">Calculer mes zones</button>
      <button class="btn ghost" onclick="App.planTab('plan')">Annuler</button></section>`;
  };

  function goalVal(g) {
    const u = (GOAL_FIELDS[g.type] || GOAL_FIELDS.autre)[5], f = x => x ? esc(x) + (u ? NB + u : '') : '';
    const d = g.type === 'chrono' && g.dist ? distName(g.dist) + ' · ' : '';
    return d + (g.current ? f(g.current) + ' → ' : '') + f(g.target);
  }
  function coursesHtml(p) {
    const t = today();
    const races = [...(p.races || [])].sort((a, b) => a.date.localeCompare(b.date));
    const tgt = Plan.targetRace(p, t);
    const pr = { A: 't-red', B: 't-yellow', C: 't-blue' };
    let html = races.map(r => {
      const d = Plan.parse(r.date);
      return `<div class="card race ${r.date < t ? 'past' : ''}" onclick="App.editRace('${r.id}')" style="cursor:pointer">
        <div class="date"><b>${d.getDate()}</b><small>${MONTHS[d.getMonth()]}</small></div>
        <div style="flex:1;min-width:0"><h3>${esc(r.name)}</h3><div class="mute">${distName(r.distance)}${+r.elevation ? ` · D+ ${num(r.elevation, 0)}${NB}m` : ''}${r.targetTime ? ' · objectif ' + esc(r.targetTime) : ''}</div>
        ${tgt && tgt.id === r.id ? '<div style="margin-top:4px"><span class="tag t-lime">Course cible du plan</span></div>' : ''}</div>
        <span class="tag ${pr[r.priority] || 't-grey'}">${esc(r.priority)}</span></div>`;
    }).join('') || '<div class="card empty"><div class="ic">🏁</div><p class="mute">Aucune course enregistrée</p></div>';
    html += `<button class="btn ghost" onclick="App.editRace(null)">+ Ajouter une course</button>
      <p class="mute" style="margin-top:8px">Le plan vise la prochaine course de priorité A (sinon la plus proche). Les courses B et C sont intégrées comme courses de préparation.</p>
      <h2>Objectifs</h2>`;
    const goals = p.goals || [];
    html += goals.length ? `<div class="card" style="padding:4px 16px">${goals.map(g => `<div class="ex" onclick="App.editGoal('${g.id}')" style="cursor:pointer"><span>${(GOAL_TYPES[g.type] || GOAL_TYPES.autre)[0]} ${esc(g.label)}</span><span class="mute">${goalVal(g)}</span></div>`).join('')}</div>` : '';
    html += `<button class="btn ghost" onclick="App.editGoal(null)">+ Ajouter un objectif</button>`;
    return html;
  }

  V.raceForm = p => {
    const r = (p.races || []).find(x => x.id === formId) || { priority: 'A', distance: '10' };
    const known = DISTS.some(([v]) => +v === +r.distance);
    return `<section class="wrap"><h1>${formId ? 'Modifier la course' : 'Nouvelle course'}</h1>
      <h2>La course</h2>
      <label class="field"><span>Nom *</span><input class="f" id="rf-name" value="${esc(r.name)}" placeholder="Semi-marathon de ..." maxlength="60"></label>
      <label class="field"><span>Date *</span><input class="f" id="rf-date" type="date" value="${esc(r.date)}"></label>
      <div class="row">
        <label class="field"><span>Distance</span><select class="f" id="rf-dist">${DISTS.map(([v, l]) => `<option value="${v}" ${known && +r.distance === +v ? 'selected' : ''}>${l}</option>`).join('')}<option value="" ${known ? '' : 'selected'}>Autre…</option></select></label>
        <label class="field"><span>ou distance (km)</span><input class="f" id="rf-km" type="number" step="0.1" inputmode="decimal" value="${known ? '' : esc(r.distance)}" placeholder="ex. 28"></label>
      </div>
      <div class="row">
        <label class="field"><span>Dénivelé + (m)</span><input class="f" id="rf-elev" type="number" inputmode="numeric" value="${esc(r.elevation)}"></label>
        <label class="field"><span>Priorité</span><select class="f" id="rf-prio">${[['A', 'A · objectif principal'], ['B', 'B · préparation'], ['C', 'C · plaisir']].map(([v, l]) => `<option value="${v}" ${r.priority === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
      </div>
      <label class="field"><span>Temps visé (facultatif)</span><input class="f" id="rf-time" value="${esc(r.targetTime)}" placeholder="1:45:00 ou 50:00"></label>
      <div id="rf-err"></div>
      <button class="btn" onclick="App.saveRace()">Enregistrer</button>
      ${formId ? `<button class="btn danger" onclick="App.deleteRace('${formId}')">Supprimer la course</button>` : ''}
      <button class="btn ghost" onclick="App.planTab('courses')">Annuler</button></section>`;
  };

  V.goalForm = p => {
    const g = (p.goals || []).find(x => x.id === formId) || { type: 'chrono' };
    const F = GOAL_FIELDS[g.type] || GOAL_FIELDS.autre;
    const cur = g.current || (!formId && g.type === 'poids' && p.weight ? p.weight : '');
    return `<section class="wrap"><h1>${formId ? 'Modifier l\'objectif' : 'Nouvel objectif'}</h1>
      <label class="field" style="margin-top:16px"><span>Type</span><select class="f" id="gf-type" onchange="App.goalType()">${Object.entries(GOAL_TYPES).map(([k, [e, l]]) => `<option value="${k}" ${g.type === k ? 'selected' : ''}>${e} ${l}</option>`).join('')}</select></label>
      <label class="field"><span>Intitulé *</span><input class="f" id="gf-label" value="${esc(g.label)}" placeholder="${F[0]}" maxlength="60"></label>
      <label class="field" id="gf-dist-box" ${g.type === 'chrono' ? '' : 'hidden'}><span>Distance</span><select class="f" id="gf-dist">${DISTS.map(([v, l]) => `<option value="${v}" ${+(g.dist || 21.1) === +v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
      <div class="row">
        <label class="field"><span id="gf-cur-l">${F[1]}</span><input class="f" id="gf-current" value="${esc(cur)}" placeholder="${F[3]}" inputmode="${g.type === 'chrono' || g.type === 'autre' ? 'text' : 'decimal'}"></label>
        <label class="field"><span id="gf-tgt-l">${F[2]}</span><input class="f" id="gf-target" value="${esc(g.target)}" placeholder="${F[4]}" inputmode="${g.type === 'chrono' || g.type === 'autre' ? 'text' : 'decimal'}"></label>
      </div>
      <div id="gf-err"></div>
      <button class="btn" onclick="App.saveGoal()">Enregistrer</button>
      ${formId ? `<button class="btn danger" onclick="App.deleteGoal('${formId}')">Supprimer l'objectif</button>` : ''}
      <button class="btn ghost" onclick="App.planTab('courses')">Annuler</button></section>`;
  };

  // ---- Données Garmin ----
  const SPORTS = { course: ['🏃', 'Course'], velo: ['🚴', 'Vélo'], natation: ['🏊', 'Natation'], marche: ['🚶', 'Marche'], renfo: ['💪', 'Renfo'], autre: ['⚡', 'Autre'] };
  const durTxt = s => { s = Math.round(s || 0); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = s % 60; return h ? `${h}:${String(m).padStart(2, '0')}:${String(x).padStart(2, '0')}` : `${m}:${String(x).padStart(2, '0')}`; };
  const KINDS = { ef: 'Footing', quality: 'Fractionné / piste', tempo: 'Tempo / seuil', long: 'Sortie longue', race: 'Compétition', autre: 'Autre' };
  const RPE = ['', 'Très facile', 'Facile', 'Facile', 'Modéré', 'Modéré', 'Soutenu', 'Difficile', 'Très difficile', 'Épuisant', 'Maximal'];
  // Type de séance deviné pour une activité importée
  function guessKind(a) {
    const t = (a.title || '').toLowerCase();
    if (/piste|fraction|interval|vma|x\s*\d+\s*m|\d+\s*x\s*\d+|club|athl/.test(t)) return 'quality';
    if (/seuil|tempo|threshold/.test(t)) return 'tempo';
    if (/course|marathon|semi|10 ?km|trail|race/.test(t) && !/course à pied/.test(t)) return 'race';
    if ((a.sec || 0) >= 75 * 60) return 'long';
    if (+a.te >= 3.8) return 'quality';
    return 'ef';
  }
  const kindTag = a => a.kind && KINDS[a.kind] ? `<span class="tag ${a.kind === 'quality' || a.kind === 'tempo' ? 't-orange' : a.kind === 'race' ? 't-red' : 't-lime'}">${KINDS[a.kind]}</span>` : '';
  const actTitle = a => a.title || `${SPORTS[a.sport] ? SPORTS[a.sport][1] : 'Activité'}`;

  function actRows(a, p) {
    const rows = [];
    if (a.km) rows.push(['Distance', kmTxt(a.km)]);
    if (a.sec) rows.push(['Durée', durTxt(a.sec)]);
    if (a.km && a.sec && a.sport === 'course') rows.push(['Allure moyenne', Plan.fmtPace(a.sec / a.km)]);
    if (a.km && a.sec && a.sport === 'velo') rows.push(['Vitesse moyenne', num(a.km / (a.sec / 3600)) + NB + 'km/h']);
    if (a.avgHr) rows.push(['FC moyenne / max', `${Math.round(a.avgHr)}${a.maxHr ? ' / ' + Math.round(a.maxHr) : ''}${NB}bpm`]);
    if (a.ascent) rows.push(['Dénivelé +', num(a.ascent, 0) + NB + 'm']);
    if (a.te) rows.push(['Effet d\'entraînement', num(a.te) + ' aérobie']);
    if (a.cal) rows.push(['Calories', num(a.cal, 0) + NB + 'kcal']);
    if (a.rpe) rows.push(['Ressenti', `${a.rpe}/10 · ${RPE[a.rpe]}`]);
    rows.push(['Charge (TRIMP)', String(Metrics.load(a, p))]);
    return `${a.kind ? `<div style="margin-bottom:6px">${kindTag(a)}</div>` : ''}<table class="paces">${rows.map(([k, v]) => `<tr><td>${k}</td><td>${v}</td></tr>`).join('')}</table>
      ${a.notes ? `<p style="margin-top:8px;white-space:pre-line"><b>Contenu :</b> ${esc(a.notes)}</p>` : ''}`;
  }
  function zoneBar(split) {
    const col = ['#8b96a5', 'var(--lime)', 'var(--yellow)', 'var(--orange)', 'var(--red)'];
    return `<div class="zbar">${split.map((z, i) => z.pct ? `<span style="flex:${z.pct};background:${col[i]}" data-tip="${z.k} : ${z.pct}${NB}% du temps"></span>` : '').join('')}</div>
      <div class="legend">${split.filter(z => z.pct).map(z => `<span>${z.k} ${z.pct}${NB}%</span>`).join('')}</div>`;
  }
  function actDetail(a, p) {
    const plan = getPlan(p), s = plan ? Plan.sessionOn(plan, a.date) : null;
    let html = actRows(a, p);
    const split = Metrics.zoneSplit(a, p);
    if (split) html += `<h3 style="font-size:15px;margin-top:12px">Temps par zone cardio</h3>${zoneBar(split)}`;
    const planned = s ? chosenSession(p, plan, a.date) : null;
    const swapped = planned && a.kind && ({ quality: 'quality', tempo: 'quality', race: 'race', long: 'long', ef: 'ef' }[a.kind] || 'x') !== planned.type && !(a.kind === 'ef' && planned.type === 'long');
    if (planned && Metrics.isRun(a) && swapped && planned.type !== 'rest') html += `<div class="alert" style="margin:12px 0 0">🔁 Séance remplacée : ${esc(KINDS[a.kind])} au lieu de « ${esc(planned.title)} » prévu. Elle compte dans ta charge ; garde 48${NB}h entre deux séances intenses.</div>`;
    else if (s && Metrics.isRun(a)) {
      const cf = Metrics.conformity(a, chosenSession(p, plan, a.date), p);
      if (cf) html += `<div class="alert" style="margin:12px 0 0;${cf.ok ? 'background:rgba(198,255,61,.08);border-color:rgba(198,255,61,.35)' : ''}">${cf.ok ? '✅ Séance conforme au plan' : '⚠️ Écart avec la séance prévue'} · <b>${esc(chosenSession(p, plan, a.date).title)}</b><br>${cf.lines.map(esc).join('<br>')}</div>`;
    }
    return html;
  }

  // Saisie manuelle d'une séance réalisée (séance de club, bloc piste, sortie sans montre)
  V.actForm = p => {
    const plan = getPlan(p), t = today();
    return `<section class="wrap"><h1>Séance réalisée</h1>
      <p class="mute" style="margin:4px 0 14px">Tu as un fichier ou une capture Garmin de la séance ? Importe-le plutôt depuis l'écran précédent : tu pourras ensuite préciser le type de séance.</p>
      <div class="row">
        <label class="field"><span>Date *</span><input class="f" id="af-date" type="date" value="${t}" max="${t}"></label>
        <label class="field"><span>Sport</span><select class="f" id="af-sport" onchange="document.getElementById('af-kind-box').hidden=this.value!=='course'">${Object.entries(SPORTS).map(([k, [e, l]]) => `<option value="${k}">${e} ${l}</option>`).join('')}</select></label>
      </div>
      <label class="field" id="af-kind-box"><span>Type de séance</span><select class="f" id="af-kind">${Object.entries(KINDS).map(([k, l]) => `<option value="${k}" ${k === 'quality' ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
      <label class="field"><span>Titre</span><input class="f" id="af-title" maxlength="60" placeholder="ex. Séance club piste"></label>
      <label class="field"><span>Contenu de la séance</span><textarea class="f" id="af-notes" rows="3" placeholder="ex. Échauffement 20 min, 10 × 400 m en 1:45 récup 1 min, retour au calme 10 min"></textarea></label>
      <div class="row">
        <label class="field"><span>Durée totale *</span><input class="f" id="af-dur" placeholder="1:15:00 ou 55:00"></label>
        <label class="field"><span>Distance (km)</span><input class="f" id="af-km" type="number" step="0.01" inputmode="decimal"></label>
      </div>
      <div class="row">
        <label class="field"><span>FC moyenne</span><input class="f" id="af-hr" type="number" inputmode="numeric"></label>
        <label class="field"><span>FC max</span><input class="f" id="af-hrmax" type="number" inputmode="numeric"></label>
      </div>
      <p class="mute" style="margin-bottom:6px">Ressenti de l'effort (1 = très facile, 10 = maximal)</p>
      <div class="chips" id="af-rpe" style="margin-bottom:6px">${[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(n => `<span class="chip ${n === 7 ? 'on' : ''}" data-v="${n}" onclick="this.parentNode.querySelectorAll('.chip').forEach(c=>c.classList.toggle('on',c===this))">${n}</span>`).join('')}</div>
      <p class="mute" style="margin-bottom:14px">Sans FC, la charge d'entraînement est estimée à partir de la durée et du ressenti.</p>
      ${plan ? `<label class="check"><input type="checkbox" id="af-done" checked> Valider la séance prévue ce jour-là dans le plan</label>` : ''}
      <div id="af-err"></div>
      <button class="btn" onclick="App.saveAct()">Enregistrer</button>
      <button class="btn ghost" onclick="App.dataTab('import')">Annuler</button></section>`;
  };

  V.donnees = p => {
    const tabs = [['import', 'Importer'], ['suivi', 'Suivi'], ['histo', 'Historique']];
    let html = `<section class="wrap"><h1>Mes données</h1><div class="tabs">${tabs.map(([k, l]) => `<button class="${dataTab === k ? 'on' : ''}" onclick="App.dataTab('${k}')">${l}</button>`).join('')}</div>`;
    if (dataTab === 'suivi') return html + suiviHtml(p) + '</section>';
    if (dataTab === 'histo') return html + histoHtml(p) + '</section>';
    // Importer
    if (pending) {
      html += `<div class="card"><h3>${pending.health ? 'Données santé lues' : `${pending.items.length} activité${pending.items.length > 1 ? 's' : ''} trouvée${pending.items.length > 1 ? 's' : ''}`}</h3>
        <p class="mute" style="margin:4px 0 8px">Source : ${esc(pending.source)}${pending.dup ? ` · ${pending.dup} déjà présente${pending.dup > 1 ? 's' : ''}, ignorée${pending.dup > 1 ? 's' : ''}` : ''}</p>
        ${pending.notes ? `<p class="mute" style="margin-bottom:8px">🤖 ${esc(pending.notes)}</p>` : ''}`;
      if (pending.health) {
        const h = pending.health, rows = [['Date', dShort(h.date)], ['VFC', h.hrv ? h.hrv + NB + 'ms' : '—'], ['Body Battery', h.bb ?? '—'], ['FC au repos', h.rhr ? h.rhr + NB + 'bpm' : '—'], ['Score de sommeil', h.sleepScore ?? '—'], ['Sommeil', h.sleepHours ? num(h.sleepHours) + NB + 'h' : '—']];
        html += `<table class="paces">${rows.map(([k, v]) => `<tr><td>${k}</td><td>${esc(v)}</td></tr>`).join('')}</table><p class="mute" style="margin-top:8px">Ces valeurs pré-rempliront ton check forme du ${dShort(h.date)}.</p>`;
      } else {
        html += pending.items.slice(0, 6).map(a => `<div class="ex"><span>${(SPORTS[a.sport] || SPORTS.autre)[0]} ${dShort(a.date)} · ${esc(actTitle(a))}</span><span class="mute">${a.km ? kmTxt(a.km) + ' · ' : ''}${durTxt(a.sec)}</span></div>`).join('');
        if (pending.items.length > 6) html += `<p class="mute" style="margin-top:6px">… et ${pending.items.length - 6} autres</p>`;
        if (pending.items.length === 1) {
          const a = pending.items[0];
          html += `<div style="margin-top:10px">${actRows(a, p)}</div>`;
          if (Metrics.isRun(a)) html += `<label class="field" style="margin-top:12px"><span>Type de séance</span><select class="f" id="pi-kind">${Object.entries(KINDS).map(([k, l]) => `<option value="${k}" ${guessKind(a) === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
            <label class="field"><span>Contenu de la séance (facultatif)</span><textarea class="f" id="pi-notes" rows="2" placeholder="ex. Séance club : 10 × 400 m en 1:45, récup 1 min">${esc(a.notes)}</textarea></label>`;
        }
      }
      const can = pending.health || pending.items.length;
      html += `<div class="row" style="margin-top:14px">${can ? `<button class="btn" onclick="App.confirmImport()">Enregistrer</button>` : ''}<button class="btn ghost" onclick="App.cancelImport()">Annuler</button></div></div>`;
      return html + '</section>';
    }
    if (busy) return html + `<div class="card empty"><div class="ic spin">⏳</div><h3>${esc(busy)}</h3></div></section>`;
    html += `<div class="drop" id="drop-file" ondragover="event.preventDefault();this.classList.add('over')" ondragleave="this.classList.remove('over')" ondrop="App.dropFile(event)">
        <div class="ic">📂</div><h3>Fichier Garmin</h3>
        <p class="mute" style="margin:4px 0 12px">.FIT, .GPX ou .CSV exporté de Garmin Connect<br>Lu sur ton appareil, rien n'est envoyé</p>
        <button class="btn sm" onclick="document.getElementById('in-file').click()">Choisir un fichier</button>
        <input type="file" id="in-file" accept=".fit,.gpx,.csv" multiple hidden onchange="App.importFiles(this.files);this.value=''">
      </div>
      <div class="drop">
        <div class="ic">📸</div><h3>Capture d'écran</h3>
        ${S.settings && S.settings.apiKey ? `<p class="mute" style="margin:4px 0 12px">Activité ou données du matin (VFC, Body Battery, sommeil)<br>Lue par l'IA Claude · confirmation avant chaque envoi</p>
        <button class="btn sm ghost" onclick="document.getElementById('in-cap').click()">Ajouter une capture</button>
        <input type="file" id="in-cap" accept="image/*" hidden onchange="App.importCapture(this.files[0]);this.value=''">`
        : `<p class="mute" style="margin:4px 0 12px">Nécessite une clé API Claude (facultatif).<br>À renseigner dans l'écran des profils.</p><button class="btn sm ghost" onclick="App.go('profils')">Configurer</button>`}
      </div>
      <div class="drop">
        <div class="ic">✍️</div><h3>Séance faite sans fichier</h3>
        <p class="mute" style="margin:4px 0 12px">Séance de club, bloc piste, sortie sans montre…<br>Saisis-la à la main : elle compte dans ta charge et ton plan</p>
        <button class="btn sm ghost" onclick="App.editAct()">Saisir une séance</button>
      </div>
      <div class="card"><h3>Comment exporter depuis Garmin${NB}?</h3>
        <div class="mute" style="margin-top:6px;line-height:1.6">
        <b>Une activité (.FIT ou .GPX)</b> : sur connect.garmin.com, ouvre l'activité → icône ⚙️ → « Exporter l'original » (.FIT dans un .zip, à décompresser) ou « Exporter au format GPX ».<br>
        <b>Toutes tes activités (.CSV)</b> : connect.garmin.com → Activités → Toutes les activités → « Exporter au format CSV » (en haut à droite).</div></div>`;
    return html + '</section>';
  };

  function barChart(data, opts) {
    const W = 340, H = 150, pl = 30, pb = 22, pt = 10, n = data.length;
    const vals = data.map(d => d.v ?? 0), max = Math.max(1, ...vals) * 1.1;
    const bw = (W - pl) / n;
    const y = v => pt + (H - pt - pb) * (1 - v / max);
    const ticks = [0, max / 2, max].map(v => Math.round(v));
    let s = `<svg viewBox="0 0 ${W} ${H}" class="chart" role="img" aria-label="${esc(opts.label)}">`;
    for (const t of ticks) s += `<line x1="${pl}" x2="${W}" y1="${y(t)}" y2="${y(t)}" class="grid"/><text x="${pl - 4}" y="${y(t) + 3}" class="ax" text-anchor="end">${t}</text>`;
    data.forEach((d, i) => {
      const x = pl + i * bw + 1, w = bw - 2, v = d.v ?? 0, top = y(v), h = H - pb - top;
      if (v > 0) s += `<path d="M${x},${H - pb} V${top + Math.min(4, h)} Q${x},${top} ${x + Math.min(4, w / 2)},${top} H${x + w - Math.min(4, w / 2)} Q${x + w},${top} ${x + w},${top + Math.min(4, h)} V${H - pb} Z" fill="${d.cur ? 'var(--lime)' : opts.color}"/>`;
      s += `<rect x="${pl + i * bw}" y="${pt}" width="${bw}" height="${H - pt - pb}" fill="transparent" data-tip="${esc(d.tip)}"/>`;
      if (d.lab) s += `<text x="${x + w / 2}" y="${H - 6}" class="ax" text-anchor="middle">${esc(d.lab)}</text>`;
    });
    return s + '</svg>';
  }
  function lineChart(data, opts) {
    const W = 340, H = 150, pl = 40, pb = 22, pt = 12, n = data.length;
    const pts = data.map((d, i) => ({ ...d, i })).filter(d => d.v != null);
    if (pts.length < 2) return '';
    let lo = Math.min(...pts.map(d => d.v)), hi = Math.max(...pts.map(d => d.v));
    const padv = Math.max(5, (hi - lo) * 0.15); lo -= padv; hi += padv;
    const x = i => pl + (W - pl - 8) * (i / (n - 1));
    const y = v => opts.invert ? pt + (H - pt - pb) * ((v - lo) / (hi - lo)) : pt + (H - pt - pb) * (1 - (v - lo) / (hi - lo));
    let s = `<svg viewBox="0 0 ${W} ${H}" class="chart" role="img" aria-label="${esc(opts.label)}">`;
    for (const t of [lo + padv, (lo + hi) / 2, hi - padv]) s += `<line x1="${pl}" x2="${W}" y1="${y(t)}" y2="${y(t)}" class="grid"/><text x="${pl - 4}" y="${y(t) + 3}" class="ax" text-anchor="end">${esc(opts.fmt(t))}</text>`;
    s += `<polyline points="${pts.map(d => `${x(d.i)},${y(d.v)}`).join(' ')}" fill="none" stroke="${opts.color}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>`;
    for (const d of pts) s += `<circle cx="${x(d.i)}" cy="${y(d.v)}" r="4" fill="${opts.color}" stroke="var(--card)" stroke-width="2"/><circle cx="${x(d.i)}" cy="${y(d.v)}" r="14" fill="transparent" data-tip="${esc(d.tip)}"/>`;
    data.forEach((d, i) => { if (d.lab) s += `<text x="${x(i)}" y="${H - 6}" class="ax" text-anchor="${i === n - 1 ? 'end' : i === 0 ? 'start' : 'middle'}">${esc(d.lab)}</text>`; });
    return s + '</svg>';
  }

  function suiviHtml(p) {
    const t = today(), acts = p.activities || [];
    if (!acts.length) return `<div class="card empty"><div class="ic">📈</div><h3>Pas encore de données</h3><p class="mute" style="margin:6px 0 14px">Importe tes activités Garmin pour voir ton volume, ta charge et ta progression.</p><button class="btn" onclick="App.dataTab('import')">Importer</button></div>`;
    let html = '';
    const wk = Metrics.weeklyKm(p, t, 12);
    const plan = getPlan(p);
    html += `<div class="card"><div style="display:flex;justify-content:space-between;align-items:baseline"><h3>Volume de course</h3><span class="mute">12 semaines · km</span></div>
      ${barChart(wk.map((w, i) => { const pw = plan ? Plan.weekOf(plan, w.from) : null; return { v: w.km, cur: i === wk.length - 1, lab: i % 2 === 1 ? '' : dShort(w.from).split(' ')[0] + ' ' + dShort(w.from).split(' ')[1].slice(0, 4), tip: `Semaine du ${dShort(w.from)} : ${num(w.km)}${NB}km, ${w.n} sortie${w.n > 1 ? 's' : ''}${pw ? ` (plan : ${num(pw.km)}${NB}km)` : ''}` }; }), { color: 'var(--orange)', label: 'Volume hebdomadaire de course en km' })}
      <p class="mute">Semaine en cours en vert · touche une barre pour le détail</p></div>`;
    const w = Metrics.acwr(p, t);
    if (w) {
      const pos = w.ratio == null ? 0 : Math.min(100, Math.max(0, (w.ratio - 0.5) / 1.5 * 100));
      html += `<div class="card"><div style="display:flex;justify-content:space-between;align-items:center"><h3>Charge d'entraînement</h3>${w.zone ? `<span class="tag ${w.zone.tag}">${w.zone.label}</span>` : ''}</div>
        <div class="row" style="margin-top:10px">
          <div><small class="mute">Aiguë (7${NB}j)</small><div class="num" style="font-size:26px">${num(w.acute, 0)}</div></div>
          <div><small class="mute">Chronique (28${NB}j)</small><div class="num" style="font-size:26px">${num(w.chronic, 0)}</div></div>
          <div><small class="mute">Ratio</small><div class="num" style="font-size:26px">${w.ratio == null ? '—' : num(w.ratio, 2)}</div></div>
        </div>
        <div class="acwr"><span style="left:${pos}%"></span></div>
        <div class="legend"><span>0,5</span><span>0,8</span><span>1,3</span><span>1,5</span><span>2</span></div>
        <p class="mute" style="margin-top:6px">${w.reliable ? 'Zone optimale entre 0,8 et 1,3 : progression sans surcharge. Au-delà de 1,5, le risque de blessure augmente.' : '⏳ Il faut au moins 3 semaines d\'historique pour un ratio fiable : importe ton export CSV complet.'}</p></div>`;
    }
    const tr = Metrics.z2Trend(p, t, 10);
    if (tr) {
      const pts = tr.filter(x => x.pace);
      html += `<div class="card"><h3>Allure en endurance (Z2)</h3>`;
      if (pts.length >= 2) {
        const first = pts[0].pace, last = pts[pts.length - 1].pace, gain = Math.round(first - last);
        html += `<p style="margin-top:6px"><span class="num" style="font-size:26px;color:${gain >= 0 ? 'var(--lime)' : 'var(--orange)'}">${Plan.fmtPace(first)} → ${Plan.fmtPace(last)}</span></p>
          ${lineChart(tr.map((x, i) => ({ v: x.pace, lab: i % 3 === 0 ? dShort(x.from) : '', tip: x.pace ? `Semaine du ${dShort(x.from)} : ${Plan.fmtPace(x.pace)} (${x.n} sortie${x.n > 1 ? 's' : ''} en Z2)` : '' })), { color: 'var(--lime)', invert: true, fmt: v => Plan.fmtPace(v).replace('/km', ''), label: 'Allure moyenne en zone 2 par semaine' })}
          <p class="mute">${gain > 0 ? `Tu cours ${gain}${NB}s/km plus vite à la même intensité : ton endurance progresse 💪` : gain < 0 ? 'Allure en baisse à même intensité : fatigue, chaleur ou dénivelé ? Surveille ta récupération.' : 'Allure stable à même intensité.'} Plus haut = plus rapide.</p>`;
      } else html += `<p class="mute" style="margin-top:6px">Pas assez de sorties en Z2 avec FC (il en faut sur au moins 2 semaines).</p>`;
      html += `</div>`;
    } else html += `<div class="card"><h3>Allure en endurance (Z2)</h3><p class="mute" style="margin-top:6px">Renseigne ta FC max et ta FC de repos dans ton profil pour suivre ta progression en Z2.</p></div>`;
    const hd = Object.entries(p.health || {}).sort((a, b) => b[0].localeCompare(a[0]))[0];
    if (hd) {
      const [d, h] = hd;
      html += `<div class="card"><h3>Dernières données santé · ${dShort(d)}</h3><table class="paces" style="margin-top:6px">
        ${h.hrv ? `<tr><td>VFC</td><td>${h.hrv}${NB}ms${p.hrvBase ? ` <span class="mute">(moy. ${esc(p.hrvBase)})</span>` : ''}</td></tr>` : ''}
        ${h.bb != null ? `<tr><td>Body Battery</td><td>${h.bb}</td></tr>` : ''}
        ${h.rhr ? `<tr><td>FC au repos</td><td>${h.rhr}${NB}bpm</td></tr>` : ''}
        ${h.sleepScore ? `<tr><td>Score de sommeil</td><td>${h.sleepScore}</td></tr>` : ''}
        ${h.sleepHours ? `<tr><td>Sommeil</td><td>${num(h.sleepHours)}${NB}h</td></tr>` : ''}</table></div>`;
    }
    return html;
  }

  function histoHtml(p) {
    const acts = [...(p.activities || [])].sort((a, b) => b.start.localeCompare(a.start));
    if (!acts.length) return `<div class="card empty"><div class="ic">🗂️</div><p class="mute">Aucune activité importée</p></div>`;
    const shown = acts.slice(0, histLimit);
    let html = `<p class="mute" style="margin-bottom:10px">${acts.length} activité${acts.length > 1 ? 's' : ''} · touche une ligne pour le détail</p><div class="card" style="padding:4px 16px">`;
    for (const a of shown) {
      const open = openAct === a.id;
      html += `<div class="ex" onclick="App.toggleAct('${a.id}')" style="cursor:pointer"><span>${(SPORTS[a.sport] || SPORTS.autre)[0]} ${esc(actTitle(a))}<br><span class="mute">${dShort(a.date)} · ${a.kind ? KINDS[a.kind] + ' · ' : ''}${esc(a.source)}</span></span>
        <span style="text-align:right">${a.km ? kmTxt(a.km) : ''}<br><span class="mute">${durTxt(a.sec)}${a.km && a.sec && a.sport === 'course' ? ' · ' + Plan.fmtPace(a.sec / a.km) : ''}</span></span></div>`;
      if (open) html += `<div style="padding:4px 0 12px">${actDetail(a, p)}<button class="btn danger sm" style="margin-top:10px" onclick="App.deleteAct('${a.id}')">Supprimer</button></div>`;
    }
    html += `</div>`;
    if (acts.length > histLimit) html += `<button class="btn ghost" onclick="App.moreHist()">Afficher plus</button>`;
    return html;
  }
  // ---- Conseils : nutrition, récupération, renforcement ----
  function conseilCtx(p) {
    const plan = getPlan(p), t = today();
    const tmr = Plan.fmt(Plan.add(Plan.parse(t), 1)), yst = Plan.fmt(Plan.add(Plan.parse(t), -1));
    const wk = plan ? Plan.weekOf(plan, t) : null;
    const race = plan ? plan.race : Plan.targetRace(p, t);
    const next = plan ? Plan.sessionOn(plan, tmr) : null;
    let yesterday = plan ? Plan.sessionOn(plan, yst) : null;
    const yRuns = (p.activities || []).filter(a => a.date === yst && Metrics.isRun(a));
    if (yesterday && !(p.done || {})[yst] && !yRuns.length) yesterday = null;
    if (!yesterday && yRuns.length) { const sec = yRuns.reduce((x, a) => x + (a.sec || 0), 0); const q = yRuns.find(a => ['quality', 'tempo', 'race'].includes(a.kind)); yesterday = { type: q ? (q.kind === 'race' ? 'race' : 'quality') : sec >= 75 * 60 ? 'long' : 'ef' }; }
    const past = (p.races || []).filter(r => r.date < t).sort((a, b) => b.date.localeCompare(a.date))[0];
    const lastRace = past && Plan.diff(past.date, t) <= 30 ? { race: past, days: Plan.diff(past.date, t) } : null;
    const c = (p.checks || {})[t];
    return { p, plan, t, wk, race, daysToRace: race ? Plan.diff(t, race.date) : null, s: chosenSession(p, plan, t), next, yesterday, lastRace,
      a: c ? Fatigue.assess(c, p, c.w) : null, w: Metrics.acwr(p, t) };
  }
  const tipsHtml = list => list.map(x => `<div class="tip"><div class="ic">${x.ic}</div><div><b>${esc(x.t)}</b><p>${esc(x.d)}</p></div></div>`).join('');
  function renfoProgram(p, o) {
    const prog = Renfo.program(o.wk ? o.wk.phase : 'foncier', p.level);
    const nextDay = o.plan ? o.plan.weeks.flatMap(w => w.sessions).find(s => s.type === 'renfo' && s.date >= o.t) : null;
    return { prog, nextDay };
  }
  const exRow = (it, open) => {
    const ex = Renfo.EX[it.id];
    return `<div class="exr ${open ? 'open' : ''}" onclick="App.toggleEx('${it.id}')">${Renfo.figure(it.id, 'mini')}
      <div class="nm"><b>${esc(ex.name)}</b><small class="mute">${esc(ex.muscles)}</small></div><span class="mute q">${Renfo.qtyTxt(it)}</span></div>
      ${open ? `<div class="exd">${Renfo.figure(it.id, 'big')}<ul>${ex.cues.map(c => `<li>${esc(c)}</li>`).join('')}</ul></div>` : ''}`;
  };
  const minTxt = sec => Math.round(sec / 60) + NB + 'min';

  V.conseils = p => {
    const o = conseilCtx(p);
    const tabs = [['nut', 'Nutrition'], ['rec', 'Récup'], ['renfo', 'Renfo']];
    const phase = o.wk ? `${Plan.PHASES[o.wk.phase].name} · semaine ${o.wk.i + 1}` : 'hors plan';
    let html = `<section class="wrap"><h1>Conseils</h1><p class="mute">Adaptés à ta phase : <b style="color:var(--lime)">${esc(phase)}</b></p>
      <div class="tabs">${tabs.map(([k, l]) => `<button class="${conseilTab === k ? 'on' : ''}" onclick="App.conseilTab('${k}')">${l}</button>`).join('')}</div>`;
    if (conseilTab === 'nut') {
      const n = Conseils.nutrition(o);
      html += `<div class="card"><div style="display:flex;justify-content:space-between;gap:8px;align-items:baseline"><h3>Besoins du jour</h3><span class="mute" style="text-align:right">${esc(n.label)}</span></div>`;
      if (n.needs) {
        const d = n.needs;
        html += `<div class="row needs" style="margin-top:10px;text-align:center">
          <div data-tip="Estimation : entretien + dépense de la séance${d.deficit ? ', moins 300 kcal (objectif poids)' : ''}"><div class="num" style="color:var(--orange)">${Conseils.n0(d.kcal)}</div><small class="mute">kcal</small></div>
          <div data-tip="${num(d.gk)} g par kg de poids corporel"><div class="num">${d.carbs}${NB}g</div><small class="mute">glucides</small></div>
          <div data-tip="${num(d.pk)} g par kg de poids corporel"><div class="num">${d.prot}${NB}g</div><small class="mute">protéines</small></div>
          <div data-tip="Boissons sur la journée, séance comprise"><div class="num" style="color:var(--blue)">${num(d.water)}${NB}L</div><small class="mute">eau</small></div></div>
          <p class="mute" style="margin-top:8px">Estimation pour ${num(d.w)}${NB}kg, à ajuster selon ta faim et ton poids. Lipides : environ ${d.fat}${NB}g.</p>`;
      } else html += `<p class="mute" style="margin-top:6px">Renseigne ton poids dans ton profil pour estimer tes besoins en calories, glucides et protéines.</p><button class="btn sm ghost" style="margin-top:10px" onclick="App.editProfile('${p.id}')">Compléter mon profil</button>`;
      html += `</div><div class="card">${tipsHtml(n.tips)}</div>`;
    } else if (conseilTab === 'rec') {
      const r = Conseils.recovery(o);
      if (!o.a) html += `<div class="card" style="display:flex;justify-content:space-between;align-items:center;gap:10px"><span class="mute">Fais ton check forme pour des conseils adaptés à ton état du jour.</span><button class="btn sm" style="width:auto;margin:0" onclick="App.go('seance')">Check</button></div>`;
      if (r.alerts.length) html += `<div class="card warn">${tipsHtml(r.alerts)}</div>`;
      html += `<div class="card">${tipsHtml(r.tips)}</div>`;
      const mob = Renfo.mobility();
      html += `<div class="card"><div style="display:flex;justify-content:space-between;align-items:center"><h3>Routine mobilité</h3><span class="tag t-blue">${minTxt(Renfo.totalSec(mob))}</span></div>
        <p class="mute" style="margin:4px 0 8px">Après une séance ou un jour de repos · enchaînement guidé</p>
        ${mob.items.map(it => exRow(it, openEx === it.id)).join('')}
        <button class="btn" style="margin-top:12px" onclick="App.startRenfo('mob')">Lancer la routine (minuteur)</button></div>`;
      html += `<div class="card"><h3>🚩 Signaux d'alerte</h3><div class="mute" style="margin-top:6px">${r.signals.map(x => `<div style="padding:3px 0">• ${esc(x)}</div>`).join('')}</div>
        <p class="mute" style="margin-top:8px">Si plusieurs signaux s'additionnent : semaine allégée. En cas de douleur persistante, consulte un professionnel de santé.</p></div>`;
    } else {
      const { prog, nextDay } = renfoProgram(p, o);
      const soft = o.a && (o.a.level !== 'frais' || o.a.pains.length);
      if (soft) html += `<div class="alert">💡 Ton check forme du jour conseille de lever le pied : préfère la routine mobilité (onglet Récup) au circuit complet.</div>`;
      const when = nextDay ? `${nextDay.date === o.t ? 'Aujourd\'hui' : DAYS[(Plan.parse(nextDay.date).getDay() + 6) % 7] + ' ' + Plan.parse(nextDay.date).getDate()}` : 'Séance libre';
      html += `<div class="card"><div style="display:flex;justify-content:space-between;align-items:center"><h3>${esc(prog.name)}</h3><span class="tag t-blue">${minTxt(Renfo.totalSec(prog))}</span></div>
        <p class="mute" style="margin:4px 0 8px">${esc(when)} · ${prog.rounds} tour${prog.rounds > 1 ? 's' : ''}, ${prog.rest}${NB}s de récupération · ${esc(prog.focus)}</p>
        ${prog.items.map(it => exRow(it, openEx === it.id)).join('')}
        <p class="mute" style="margin-top:8px">Touche un exercice pour voir la démonstration et les consignes.</p>
        <button class="btn" style="margin-top:12px" onclick="App.startRenfo('prog')">Lancer la séance (minuteur)</button></div>
        <div class="card"><h3>Pourquoi${NB}?</h3><p class="mute" style="margin-top:4px">${esc(prog.why)}</p></div>`;
      const used = new Set(prog.items.map(i => i.id));
      const others = Object.keys(Renfo.EX).filter(id => !used.has(id) && !Renfo.EX[id].mob);
      html += `<h2>Autres exercices</h2><div class="card">${others.map(id => exRow({ id, q: Renfo.EX[id].mode === 'time' ? 30 : 10 }, openEx === id)).join('')}</div>`;
    }
    return html + '</section>';
  };

  // Minuteur guidé (plein écran)
  V.timer = () => {
    if (!tm) return V.conseils(prof());
    if (tm.end != null) {
      return `<section class="wrap timer"><div class="tm-done"><div style="font-size:56px">🏆</div><h1>Séance terminée</h1>
        <p class="mute" style="margin:6px 0 4px">${esc(tm.title)} · ${minTxt(tm.end)}</p>
        ${tm.marked ? '<p><span class="tag t-lime">Séance du jour validée ✓</span></p>' : ''}
        <button class="btn" style="margin-top:20px" onclick="App.timerQuit()">Retour aux conseils</button></div></section>`;
    }
    const s = tm.list[tm.i], ex = Renfo.EX[s.it.id], prog = tm.prog;
    const workIdx = tm.list.slice(0, tm.i + 1).filter(x => x.kind === 'work').length, works = tm.list.filter(x => x.kind === 'work').length;
    const head = s.kind === 'prep' ? 'Prépare-toi' : s.kind === 'rest' ? (s.between ? `Fin du tour ${s.round - 1} · récupération` : 'Récupération') : `Tour ${s.round}/${prog.rounds} · exercice ${s.idx + 1}/${prog.items.length}`;
    const nextWork = tm.list.slice(tm.i + 1).find(x => x.kind === 'work');
    const label = s.kind === 'work' ? `${esc(ex.name)}` : `Ensuite : ${esc(ex.name)}`;
    const sub = s.kind === 'work' ? (ex.mode === 'reps' ? `${s.it.q} répétitions${ex.side ? ' par ' + Renfo.sideWord(s.it.id) : ''}` : ex.side ? `${s.it.q}${NB}s par ${Renfo.sideWord(s.it.id)}` : `${s.it.q}${NB}s`) : Renfo.qtyTxt(s.it);
    return `<section class="wrap timer ${s.kind}">
      <div class="tm-top"><button class="link" onclick="App.timerQuit()">✕ Quitter</button><span class="mute">${workIdx}/${works}</span></div>
      <div class="tm-bar"><span style="width:${(tm.i / tm.list.length) * 100}%"></span></div>
      <p class="tm-head">${head}</p>
      ${Renfo.figure(s.it.id, 'big')}
      <h2 class="tm-name">${label}</h2>
      <p class="mute" style="text-align:center">${sub}</p>
      <div class="tm-left num" id="tm-left">${tmFmt(s.dur)}</div>
      <p class="tm-half" id="tm-half">${s.kind === 'work' && ex.side ? (ex.mode === 'time' ? `Côté 1` : `${Renfo.sideWord(s.it.id) === 'jambe' ? 'Jambe' : 'Côté'} 1`) : ''}</p>
      ${s.kind === 'work' ? `<ul class="tm-cues">${ex.cues.slice(0, 3).map(c => `<li>${esc(c)}</li>`).join('')}</ul>` : nextWork && s.kind === 'rest' ? `<p class="mute" style="text-align:center">Respire, bois une gorgée.</p>` : ''}
      <div class="tm-ctl">
        <button class="icon-btn" onclick="App.timerSkip(-1)" title="Précédent">⏮</button>
        <button class="btn orange" id="tm-pause" onclick="App.timerPause()">${Renfo.Timer.paused() ? '▶ Reprendre' : '⏸ Pause'}</button>
        <button class="icon-btn" onclick="App.timerSkip(1)" title="Suivant">⏭</button>
      </div>
      ${ex.mode === 'reps' && s.kind === 'work' ? '<p class="mute" style="text-align:center;margin-top:8px">Fini avant la fin du temps ? Touche ⏭</p>' : ''}
    </section>`;
  };

  // ---- Rendu ----
  function render() {
    const p = prof();
    const av = $('#avatar');
    av.textContent = p ? initial(p.name) : '?';
    av.style.borderColor = p ? p.color : 'var(--orange)';
    if (!p && !['profils', 'profilForm'].includes(screen)) screen = 'profils';
    const navKey = { raceForm: 'plan', goalForm: 'plan', zonesForm: 'plan', detail: detail.from, actForm: 'donnees', timer: 'conseils' }[screen] || screen;
    document.body.classList.toggle('focus', screen === 'timer');
    document.querySelectorAll('#nav button').forEach(b => b.classList.toggle('on', b.dataset.s === navKey));
    $('#view').innerHTML = (V[screen] || V.accueil)(p);
  }
  function go(s) {
    if (screen === 'timer' && s !== 'timer') { Renfo.Timer.stop(); tm = null; }
    screen = s; redoCheck = false; render(); window.scrollTo(0, 0);
  }

  // ---- Actions : profils ----
  function select(id) { S.activeId = id; openWeek = null; save(); go('accueil'); }
  function editProfile(id) { formId = id; go('profilForm'); }
  function saveProfile() {
    const name = val('pf-name');
    const days = [...document.querySelectorAll('#pf-days .chip.on')].map(c => +c.dataset.d);
    const err = !name ? 'Indique un prénom ou un surnom.' : !days.length ? 'Choisis au moins un jour d\'entraînement.' :
      (val('pf-refTime') && !Plan.plausible(Plan.parseRaceTime(val('pf-refTime'), +val('pf-refDist')), +val('pf-refDist'))) ? 'Temps de référence illisible ou impossible pour cette distance : écris 52:30 (min:s) ou 2:15:00 (h:min:s).' : '';
    if (err) { $('#pf-err').innerHTML = `<p class="err">${err}</p>`; return; }
    let p = S.profiles.find(x => x.id === formId);
    if (!p) { p = { id: uid(), races: [], goals: [], checks: {}, done: {}, color: COLORS[S.profiles.length % COLORS.length] }; S.profiles.push(p); }
    Object.assign(p, { name, age: val('pf-age'), weight: val('pf-weight'), level: val('pf-level'), refDist: val('pf-refDist'), refTime: val('pf-refTime') ? Plan.normTime(val('pf-refTime'), +val('pf-refDist')) : '',
      weeklyKm: val('pf-weeklyKm'), fcMax: val('pf-fcMax'), fcRepos: val('pf-fcRepos'), hrvBase: val('pf-hrvBase'), days, longDay: +val('pf-longDay') });
    S.activeId = p.id; openWeek = null;
    save(); toast(formId ? 'Profil enregistré' : 'Profil créé'); go('accueil');
  }
  function deleteProfile(id) {
    const p = S.profiles.find(x => x.id === id);
    if (!p || !confirm(`Supprimer définitivement le profil « ${p.name} » et toutes ses données ?`)) return;
    S.profiles = S.profiles.filter(x => x.id !== id);
    if (S.activeId === id) S.activeId = S.profiles[0] ? S.profiles[0].id : null;
    save(); go('profils');
  }

  // ---- Actions : courses et objectifs ----
  function editRace(id) { formId = id; go('raceForm'); }
  function saveRace() {
    const p = prof();
    const name = val('rf-name'), date = val('rf-date');
    const distance = +String(val('rf-km')).replace(',', '.') || +val('rf-dist');
    const tt = val('rf-time');
    const err = !name ? 'Indique le nom de la course.' : !/^\d{4}-\d{2}-\d{2}$/.test(date) ? 'Indique la date de la course.' :
      !(distance > 0) ? 'Indique une distance.' : (tt && !Plan.plausible(Plan.parseRaceTime(tt, distance), distance)) ? 'Temps visé illisible ou impossible pour cette distance : écris 50:00 (min:s) ou 1:45:00 (h:min:s).' : '';
    if (err) { $('#rf-err').innerHTML = `<p class="err">${err}</p>`; return; }
    p.races = p.races || [];
    let r = p.races.find(x => x.id === formId);
    if (!r) { r = { id: uid() }; p.races.push(r); }
    if (r.date !== date || r.priority !== val('rf-prio')) delete r.planStart;
    Object.assign(r, { name, date, distance, elevation: val('rf-elev'), priority: val('rf-prio'), targetTime: tt ? Plan.normTime(tt, distance) : '' });
    openWeek = null; save(); toast('Course enregistrée'); planTab = 'courses'; go('plan');
  }
  function deleteRace(id) {
    const p = prof(), r = p.races.find(x => x.id === id);
    if (!r || !confirm(`Supprimer la course « ${r.name} » ?`)) return;
    p.races = p.races.filter(x => x.id !== id); openWeek = null; save(); planTab = 'courses'; go('plan');
  }
  function editGoal(id) { formId = id; go('goalForm'); }
  function goalType() {
    const t = val('gf-type'), F = GOAL_FIELDS[t] || GOAL_FIELDS.autre, p = prof();
    $('#gf-label').placeholder = F[0]; $('#gf-cur-l').textContent = F[1]; $('#gf-tgt-l').textContent = F[2];
    $('#gf-current').placeholder = F[3]; $('#gf-target').placeholder = F[4];
    $('#gf-dist-box').hidden = t !== 'chrono';
    const im = t === 'chrono' || t === 'autre' ? 'text' : 'decimal';
    $('#gf-current').inputMode = im; $('#gf-target').inputMode = im;
    // Les valeurs saisies pour un autre type n'ont plus de sens : on les vide
    $('#gf-current').value = t === 'poids' && p.weight ? p.weight : ''; $('#gf-target').value = '';
  }
  function saveGoal() {
    const p = prof(), label = val('gf-label'), type = val('gf-type');
    let current = val('gf-current'), target = val('gf-target');
    const dist = +val('gf-dist'), numOk = x => !x || isFinite(+String(x).replace(',', '.'));
    let err = !label ? 'Indique un intitulé.' : '';
    if (!err && type === 'chrono') {
      for (const x of [current, target]) if (x && !Plan.plausible(Plan.parseRaceTime(x, dist), dist)) err = 'Temps illisible ou impossible pour cette distance : écris 52:30 (min:s) ou 1:59:59 (h:min:s).';
      if (!err) { current = current && Plan.normTime(current, dist); target = target && Plan.normTime(target, dist); }
    } else if (!err && (type === 'poids' || type === 'regularite') && !(numOk(current) && numOk(target))) err = 'Indique des nombres (ex. 74 ou 76,5).';
    if (err) { $('#gf-err').innerHTML = `<p class="err">${err}</p>`; return; }
    if (type === 'poids') { current = current.replace('.', ','); target = target.replace('.', ','); }
    p.goals = p.goals || [];
    let g = p.goals.find(x => x.id === formId);
    if (!g) { g = { id: uid() }; p.goals.push(g); }
    Object.assign(g, { type, label, current, target, dist: type === 'chrono' ? dist : undefined });
    save(); toast('Objectif enregistré'); planTab = 'courses'; go('plan');
  }
  function deleteGoal(id) {
    const p = prof(); if (!confirm('Supprimer cet objectif ?')) return;
    p.goals = p.goals.filter(x => x.id !== id); save(); planTab = 'courses'; go('plan');
  }
  function saveZones() {
    const p = prof(), mx = +val('zf-max'), rs = +val('zf-rest'), lt = +val('zf-lthr');
    const err = mx && (mx < 120 || mx > 230) ? 'FC max entre 120 et 230 bpm.' : rs && (rs < 30 || rs > 100) ? 'FC repos entre 30 et 100 bpm.' :
      lt && (lt < 100 || lt > 220 || (mx && lt >= mx)) ? 'FC au seuil entre 100 et 220 bpm, et inférieure à la FC max.' : mx && rs && rs >= mx - 40 ? 'FC repos trop proche de la FC max : vérifie tes valeurs.' :
      !mx && !lt ? 'Indique au moins ta FC max (ou ta FC au seuil).' : '';
    if (err) { $('#zf-err').innerHTML = `<p class="err">${err}</p>`; return; }
    Object.assign(p, { fcMax: mx ? String(mx) : '', fcRepos: rs ? String(rs) : '', lthr: lt ? String(lt) : '' });
    save(); toast('Zones cardio enregistrées'); planTab = 'plan'; go('plan');
    setTimeout(() => { const z = [...document.querySelectorAll('h3')].find(h => h.textContent === 'Zones cardio'); if (z) z.scrollIntoView({ block: 'start' }); }, 50);
  }
  function restartPlan() {
    const p = prof(), r = Plan.targetRace(p, today());
    if (!r || !confirm('Recalculer le plan en le faisant démarrer cette semaine ?')) return;
    r.planStart = Plan.fmt(Plan.monday(new Date())); openWeek = null; save(); render(); toast('Plan recalculé');
  }

  // ---- Actions : séance ----
  function togPain(el) {
    const box = el.parentNode;
    if (el.dataset.v === 'Aucune') { box.querySelectorAll('.chip').forEach(c => c.classList.toggle('on', c === el)); return; }
    el.classList.toggle('on');
    const any = box.querySelectorAll('.chip.on:not([data-v="Aucune"])').length;
    box.querySelector('[data-v="Aucune"]').classList.toggle('on', !any);
  }
  function analyse() {
    const p = prof(), t = today();
    p.checks = p.checks || {};
    p.checks[t] = { sleep: +val('f-sleep'), sore: +val('f-sore'), stress: +val('f-stress'),
      pains: [...document.querySelectorAll('#f-pains .chip.on')].map(c => c.dataset.v),
      hrv: val('f-hrv'), bb: val('f-bb'), rhr: val('f-rhr'), choice: null };
    const w = Metrics.acwr(p, t);
    if (w) p.checks[t].w = { ratio: w.ratio, reliable: w.reliable };
    redoCheck = false; save(); render(); window.scrollTo(0, 0);
  }
  function choose(c) { const p = prof(); p.checks[today()].choice = c; save(); render(); if (c) toast(c === 'adapted' ? 'Séance adaptée validée' : 'Séance d\'origine conservée'); }
  function redo() { redoCheck = true; render(); }
  function cancelRedo() { redoCheck = false; render(); }
  function toggleDone(ds) {
    const p = prof(); p.done = p.done || {};
    if (p.done[ds]) delete p.done[ds]; else { p.done[ds] = true; toast('Bravo 💪'); }
    save(); render();
  }

  // ---- Actions : plan ----
  function setPlanTab(t) { planTab = t; go('plan'); }
  function toggleWeek(i) { openWeek = openWeek === i ? -1 : i; render(); }
  function openSession(ds) { detail = { ds, from: screen, y: window.scrollY }; openEx = null; go('detail'); }
  function closeSession() { const y = detail.y; go(detail.from); window.scrollTo(0, y); }
  function openWeekOf(ds) {
    const plan = getPlan(prof()); const w = Plan.weekOf(plan, ds);
    planTab = 'plan'; openWeek = w ? w.i : null; go('plan');
  }

  // ---- Actions : données Garmin ----
  function setDataTab(t) { dataTab = t; go('donnees'); }
  function prepare(items, source, notes) {
    const p = prof(), have = p.activities || [];
    const fresh = items.filter(a => !have.some(b => Math.abs(Date.parse(b.start) - Date.parse(a.start)) < 90000 && b.sport === a.sport));
    pending = { items: fresh, source, notes, dup: items.length - fresh.length };
  }
  async function importFiles(files) {
    files = [...(files || [])]; if (!files.length) return;
    busy = 'Lecture du fichier…'; render();
    const all = [], errs = [];
    for (const f of files) {
      try { all.push(...await Garmin.parseFile(f)); } catch (e) { errs.push(`${f.name} : ${e.message}`); }
    }
    busy = null;
    if (errs.length) alert(errs.join('\n'));
    if (all.length) prepare(all, files.map(f => f.name).join(', '));
    render();
  }
  function dropFile(ev) { ev.preventDefault(); ev.currentTarget.classList.remove('over'); importFiles(ev.dataTransfer.files); }
  async function importCapture(file) {
    if (!file) return;
    if (!confirm('Cette image va être envoyée à l\'API Claude (Anthropic) pour être lue. Elle peut contenir des données de santé. Continuer ?')) return;
    busy = 'Lecture de la capture par l\'IA…'; render();
    try {
      const r = Garmin.fromCapture(await Garmin.readCapture(file, S.settings.apiKey, today()), today());
      busy = null;
      if (r.kind === 'activite') prepare(r.items, 'Capture d\'écran', r.notes);
      else if (r.kind === 'sante') pending = { items: [], health: r.health, source: 'Capture d\'écran', notes: r.notes };
      else pending = { items: [], source: 'Capture d\'écran', notes: r.notes };
    } catch (e) { busy = null; alert(e.message); }
    render();
  }
  function confirmImport() {
    const p = prof(), plan = getPlan(p);
    if (pending.health) {
      p.health = p.health || {};
      const { date, ...h } = pending.health;
      p.health[date] = { ...(p.health[date] || {}), ...Object.fromEntries(Object.entries(h).filter(([, v]) => v != null)) };
      toast('Données santé enregistrées');
    } else {
      p.activities = p.activities || []; p.done = p.done || {};
      if (pending.items.length === 1 && document.getElementById('pi-kind')) { pending.items[0].kind = val('pi-kind'); pending.items[0].notes = val('pi-notes') || undefined; }
      else for (const a of pending.items) if (Metrics.isRun(a) && !a.kind) a.kind = guessKind(a);
      let linked = 0;
      for (const a of pending.items) {
        let hs = a.hrSamples;
        if (hs && hs.length) { const k = []; let last = -99; for (const s of hs) if (s[0] - last >= 5) { k.push(s); last = s[0]; } hs = k; }
        p.activities.push({ ...a, hrSamples: hs, id: uid() });
        if (plan && Metrics.isRun(a)) { const s = Plan.sessionOn(plan, a.date); if (s && s.type !== 'rest' && !p.done[a.date]) { p.done[a.date] = true; linked++; } }
      }
      toast(`${pending.items.length} activité${pending.items.length > 1 ? 's' : ''} ajoutée${pending.items.length > 1 ? 's' : ''}${linked ? ` · ${linked} séance${linked > 1 ? 's' : ''} du plan validée${linked > 1 ? 's' : ''}` : ''}`);
      if (pending.items.length === 1) openAct = p.activities[p.activities.length - 1].id;
      dataTab = pending.items.length === 1 ? 'histo' : 'suivi';
    }
    pending = null; save(); render(); window.scrollTo(0, 0);
  }
  function cancelImport() { pending = null; render(); }
  function editAct() { go('actForm'); }
  function saveAct() {
    const p = prof(), date = val('af-date'), sport = val('af-sport');
    const km = +String(val('af-km')).replace(',', '.') || 0, sec = sport === 'course' && km ? Plan.parseRaceTime(val('af-dur'), km) : Plan.parseTime(val('af-dur'));
    const rpeEl = document.querySelector('#af-rpe .chip.on'), rpe = rpeEl ? +rpeEl.dataset.v : null;
    const hr = +val('af-hr') || null, hrMax = +val('af-hrmax') || null;
    const err = !/^\d{4}-\d{2}-\d{2}$/.test(date) ? 'Indique la date.' : date > today() ? 'La date ne peut pas être dans le futur.' :
      !sec ? 'Indique la durée (ex. 1:15:00 ou 55:00).' : (km && sport === 'course' && (sec / km < 150 || sec / km > 900)) ? 'Durée et distance incohérentes : vérifie le format (1:15:00 = 1 h 15).' :
      (hr && (hr < 60 || hr > 230)) || (hrMax && (hrMax < 80 || hrMax > 230)) ? 'FC hors limites (60 à 230 bpm).' : '';
    if (err) { $('#af-err').innerHTML = `<p class="err">${err}</p>`; return; }
    const a = { id: uid(), date, start: date + 'T12:00:00', sport, sec, km: km || 0, avgHr: hr, maxHr: hrMax, rpe,
      title: val('af-title') || (sport === 'course' ? KINDS[val('af-kind')] : SPORTS[sport][1]), notes: val('af-notes') || undefined,
      kind: sport === 'course' ? val('af-kind') : undefined, source: 'Saisie manuelle' };
    p.activities = p.activities || []; p.activities.push(a);
    const chk = document.getElementById('af-done');
    if (chk && chk.checked) { p.done = p.done || {}; p.done[date] = true; }
    openAct = a.id; dataTab = 'histo'; save(); toast('Séance enregistrée 💪'); go('donnees');
  }
  function toggleAct(id) { openAct = openAct === id ? null : id; render(); }
  function deleteAct(id) {
    const p = prof(); if (!confirm('Supprimer cette activité ?')) return;
    p.activities = p.activities.filter(a => a.id !== id); save(); render();
  }
  function moreHist() { histLimit += 30; render(); }
  function saveApiKey() {
    const k = val('api-key');
    if (!/^sk-ant-/.test(k)) { alert('Clé invalide : elle commence par « sk-ant- ».'); return; }
    S.settings = { ...(S.settings || {}), apiKey: k }; save(); toast('Clé enregistrée sur cet appareil'); render();
  }
  function clearApiKey() { if (!confirm('Supprimer la clé API de cet appareil ?')) return; delete S.settings.apiKey; save(); render(); }

  // ---- Actions : conseils et minuteur ----
  function setConseilTab(t) { conseilTab = t; openEx = null; go('conseils'); }
  function toggleEx(id) { openEx = openEx === id ? null : id; render(); }
  const tmFmt = x => x >= 60 ? durTxt(x) : String(x);
  function startRenfo(kind) {
    const p = prof(), o = conseilCtx(p);
    const prog = kind === 'mob' ? Renfo.mobility() : renfoProgram(p, o).prog;
    const list = Renfo.steps(prog);
    tm = { prog, list, i: 0, title: prog.name, mob: kind === 'mob', end: null };
    screen = 'timer'; render(); window.scrollTo(0, 0);
    Renfo.Timer.start(list, {
      onStep: (s, i) => { tm.i = i; render(); },
      onTick: left => { const el = document.getElementById('tm-left'); if (el) el.textContent = tmFmt(left); },
      onHalf: () => { const el = document.getElementById('tm-half'); if (el) el.textContent = el.textContent.replace('1', '2') + ' · change !'; },
      onEnd: sec => {
        tm.end = sec;
        const t = today(), s = chosenSession(p, getPlan(p), t);
        if (s.type === 'renfo' && !(p.done || {})[t]) { p.done = p.done || {}; p.done[t] = true; tm.marked = true; save(); }
        render();
      }
    });
  }
  function timerPause() { const ps = Renfo.Timer.pause(); const b = document.getElementById('tm-pause'); if (b) b.textContent = ps ? '▶ Reprendre' : '⏸ Pause'; }
  function timerSkip(d) { Renfo.Timer.skip(d); }
  function timerQuit() {
    if (Renfo.Timer.running() && !confirm('Arrêter la séance en cours ?')) return;
    conseilTab = tm && tm.mob ? 'rec' : 'renfo'; go('conseils');
  }

  // Infobulles des graphiques (survol à la souris, toucher sur mobile)
  function setupTips() {
    const tip = document.createElement('div'); tip.className = 'tooltip'; tip.hidden = true; document.body.appendChild(tip);
    const show = (el, x, y) => { const t = el.getAttribute('data-tip'); if (!t) return; tip.textContent = t; tip.hidden = false;
      const w = tip.offsetWidth; tip.style.left = Math.max(8, Math.min(window.innerWidth - w - 8, x - w / 2)) + 'px'; tip.style.top = (y - tip.offsetHeight - 12 + window.scrollY) + 'px'; };
    document.addEventListener('mouseover', e => { const el = e.target.closest && e.target.closest('[data-tip]'); if (el) show(el, e.clientX, e.clientY); else tip.hidden = true; });
    document.addEventListener('mousemove', e => { const el = e.target.closest && e.target.closest('[data-tip]'); if (el) show(el, e.clientX, e.clientY); });
    document.addEventListener('click', e => { const el = e.target.closest && e.target.closest('[data-tip]'); if (el) show(el, e.clientX, e.clientY); else tip.hidden = true; });
    window.addEventListener('scroll', () => { tip.hidden = true; }, { passive: true });
  }

  // ---- Sauvegarde ----
  function exportData() {
    const blob = new Blob([JSON.stringify({ app: 'runcoach', version: 1, exported: new Date().toISOString(), profiles: S.profiles, activeId: S.activeId }, null, 2)], { type: 'application/json' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `runcoach-sauvegarde-${today()}.json`;
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  function importData(input) {
    const f = input.files[0]; if (!f) return;
    const rd = new FileReader();
    rd.onload = () => {
      try {
        const d = JSON.parse(rd.result);
        if (d.app !== 'runcoach' || !Array.isArray(d.profiles)) throw new Error('format');
        if (!confirm(`Remplacer les données actuelles par cette sauvegarde (${d.profiles.length} profil${d.profiles.length > 1 ? 's' : ''}) ?`)) return;
        S = { profiles: d.profiles, activeId: d.activeId || (d.profiles[0] && d.profiles[0].id) || null, settings: S.settings };
        save(); toast('Sauvegarde restaurée'); go('accueil');
      } catch (e) { alert('Ce fichier n\'est pas une sauvegarde Run Coach valide.'); }
    };
    rd.readAsText(f); input.value = '';
  }

  async function init() {
    const d = await Store.get('state');
    if (d && Array.isArray(d.profiles)) S = d;
    screen = prof() ? 'accueil' : 'profils';
    setupTips();
    render();
    if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {});
  }
  document.addEventListener('DOMContentLoaded', init);

  return { go, select, editProfile, saveProfile, deleteProfile, editRace, saveRace, deleteRace, editGoal, saveGoal, deleteGoal, goalType, restartPlan,
    togPain, analyse, choose, redo, cancelRedo, toggleDone, planTab: setPlanTab, toggleWeek, openWeekOf, openSession, closeSession, exportData, importData,
    dataTab: setDataTab, importFiles, dropFile, importCapture, confirmImport, cancelImport, editAct, saveAct, saveZones, toggleAct, deleteAct, moreHist, saveApiKey, clearApiKey,
    conseilTab: setConseilTab, toggleEx, startRenfo, timerPause, timerSkip, timerQuit };
})();
