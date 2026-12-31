(function (root) {
  const pad = n => String(n).padStart(2, '0');
  const iso = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  const at = s => new Date(s + 'T12:00');
  const addDays = (s, n) => { const d = at(s); d.setDate(d.getDate() + n); return iso(d); };
  const ABSENCES = ['rtt', 'conge', 'maladie'];

  function holidays(y) {
    const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4,
      g = Math.floor((8 * b + 13) / 25), h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4,
      l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451),
      easter = y + '-' + pad(Math.floor((h + l - 7 * m + 114) / 31)) + '-' + pad((h + l - 7 * m + 114) % 31 + 1);
    const out = { [y + '-01-01']: "Jour de l'an", [y + '-05-01']: 'Fête du Travail', [y + '-05-08']: 'Victoire 1945', [y + '-07-14']: 'Fête nationale', [y + '-08-15']: 'Assomption', [y + '-11-01']: 'Toussaint', [y + '-11-11']: 'Armistice', [y + '-12-25']: 'Noël' };
    out[addDays(easter, 1)] = 'Lundi de Pâques';
    out[addDays(easter, 39)] = 'Ascension';
    out[addDays(easter, 50)] = 'Lundi de Pentecôte';
    return out;
  }

  /* dates d'un élément entre from et to (inclus), récurrences comprises */
  function occurrences(ev, from, to) {
    const out = [], span = ev.end && ev.end > ev.date ? Math.round((at(ev.end) - at(ev.date)) / 864e5) : 0;
    const limit = ev.until && ev.until < to ? ev.until : to;
    for (let n = 0; n < 4000; n++) {
      let start = ev.date;
      if (n) {
        if (ev.repeat === 'd') start = addDays(ev.date, n);
        else if (ev.repeat === 'wd') { start = addDays(ev.date, n); const w = at(start).getDay(); if (start > limit) break; if (w === 0 || w === 6) continue; }
        else if (ev.repeat === 'w' || ev.repeat === '2w') start = addDays(ev.date, n * (ev.repeat === 'w' ? 7 : 14));
        else if (ev.repeat === 'm' || ev.repeat === 'y') {
          const d = at(ev.date), day = d.getDate();
          d.setDate(1); d.setMonth(d.getMonth() + n * (ev.repeat === 'm' ? 1 : 12)); d.setDate(day);
          if (d.getDate() !== day) continue;
          start = iso(d);
        } else break;
      }
      if (start > limit) break;
      for (let i = 0; i <= span; i++) { const s = addDays(start, i); if (s >= from && s <= to) out.push(s); }
    }
    return out;
  }

  function expand(events, from, to) {
    const out = [];
    for (const ev of events) for (const date of occurrences(ev, from, to)) out.push({ ...ev, date });
    return out.sort((a, b) => (a.date + (a.start || '')).localeCompare(b.date + (b.start || '')));
  }

  const isWorkday = (s, events) => {
    const w = at(s).getDay();
    return w > 0 && w < 6 && !holidays(+s.slice(0, 4))[s] && !expand(events, s, s).some(e => ABSENCES.includes(e.type));
  };

  function conflicts(list) {
    const out = [];
    for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
      const a = list[i], b = list[j];
      if (a.date !== b.date) continue;
      const absA = ABSENCES.includes(a.type), absB = ABSENCES.includes(b.type);
      const work = e => e.type === 'pro' || e.type === 'formation';
      const overlap = !absA && !absB && a.start && b.start && a.start < (b.stop || b.start + '~') && b.start < (a.stop || a.start + '~');
      if (overlap || (absA && work(b)) || (absB && work(a))) out.push([a, b]);
    }
    return out;
  }

  function fridayClashes(events, year) {
    const h = holidays(year);
    return expand(events.filter(e => e.type === 'rtt'), year + '-01-01', year + '-12-31')
      .filter(e => h[e.date] && at(e.date).getDay() === 5).map(e => ({ date: e.date, name: h[e.date] }));
  }

  const overtimeTotals = list => list.reduce((t, o) => {
    t.done += +o.h || 0; t.declared += +o.decl || 0; t.paid += +o.paid || 0; t.recovered += +o.recup || 0;
    t.toDeclare += Math.max(0, (+o.h || 0) - (+o.decl || 0));
    t.open += Math.max(0, (+o.h || 0) - (+o.paid || 0) - (+o.recup || 0));
    return t;
  }, { done: 0, declared: 0, paid: 0, recovered: 0, toDeclare: 0, open: 0 });

  /* montants en centimes entiers pour éviter les erreurs d'arrondi */
  const inMonth = (x, m) => x.rec ? x.date.slice(0, 7) <= m && (!x.end || m <= x.end) : x.date.startsWith(m);
  const share = x => Math.round((+x.amount || 0) * 100 * (x.share === undefined || x.share === '' ? 100 : +x.share) / 100);
  function budget(list, month) {
    const t = { planned: { in: 0, out: 0, save: 0 }, actual: { in: 0, out: 0, save: 0 } };
    for (const x of list) if (inMonth(x, month)) t[x.status === 'actual' ? 'actual' : 'planned'][x.kind] += share(x);
    for (const k of Object.values(t)) { k.left = (k.in - k.out - k.save) / 100; k.in /= 100; k.out /= 100; k.save /= 100; }
    return t;
  }

  /* astreinte du lundi 7 h 30 au lundi suivant, hors heures de travail (Pers. 530, action immédiate) :
     15 % du taux horaire en semaine ; week-end et férié : 18 % de 20 h à 6 h, 25 % de 6 h à 20 h */
  function astreinteHeures(monday) {
    const off = d => { const w = at(d).getDay(); return w === 0 || w === 6 || !!holidays(+d.slice(0, 4))[d]; };
    let total = 0;
    for (let q = 30; q < 30 + 7 * 96; q++) {
      const d = addDays(monday, Math.floor(q / 96)), h = (q % 96) / 4, free = off(d);
      if (!free && h >= 7.5 && h < 16.75) continue;
      const we = free || (h >= 16.75 && off(addDays(d, 1))) || (h < 7.5 && off(addDays(d, -1)));
      total += 0.25 * (!we ? 0.15 : h >= 20 || h < 6 ? 0.18 : 0.25);
    }
    return total;
  }
  const mondayOf = s => addDays(s, -((at(s).getDay() + 6) % 7));

  const round2 = x => Math.round((x + 1e-7) * 100) / 100;

  /* « dentiste mardi à 14h, rappel la veille » → un élément du planning */
  const DAYS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
  const MONTHS = ['janvier', 'fevrier', 'mars', 'avril', 'mai', 'juin', 'juillet', 'aout', 'septembre', 'octobre', 'novembre', 'decembre'];
  const WORDS = { un: 1, une: 1, deux: 2, trois: 3, quatre: 4, cinq: 5, six: 6, sept: 7, huit: 8, neuf: 9, dix: 10, quinze: 15, trente: 30 };
  const NUM = '(\\d+|un|une|deux|trois|quatre|cinq|six|sept|huit|neuf|dix|quinze|trente)';
  const num = x => WORDS[x] || +x;
  const plain = c => c.normalize('NFD')[0].toLowerCase().replace('’', "'");

  function parseQuick(text, today) {
    let raw = String(text).normalize('NFC').trim(), low = [...raw].map(plain).join('');
    raw = [...raw].join('');
    const out = { type: 'perso', title: '', date: '', start: '', repeat: '', alerts: [] };
    /* retire la partie comprise pour qu'il ne reste que le titre */
    const take = (re, fn) => {
      const m = low.match(new RegExp('(^|[^a-z0-9])(?:' + re + ')(?![a-z0-9])'));
      if (!m) return false;
      if (fn && fn(m.slice(1)) === false) return false;
      const a = m.index + m[1].length, b = m.index + m[0].length;
      raw = raw.slice(0, a) + ' '.repeat(b - a) + raw.slice(b); low = low.slice(0, a) + ' '.repeat(b - a) + low.slice(b);
      return true;
    };
    const unit = u => u[0] === 'm' ? 1 : u[0] === 'h' ? 60 : u[0] === 'j' ? 1440 : 10080;
    /* rappels, avant tout le reste : « 1 heure avant » n'est pas une heure de rendez-vous */
    const alert = m => { if (!out.alerts.includes(String(m))) out.alerts.push(String(m)); };
    const lead = "(?:(?:et )?(?:avec )?(?:un )?(?:rappel(?:le[ -]moi)?|previens[ -]moi|alerte|notification)[ ,:]*|et )?";
    for (let k = 0; k < 3; k++) {
      if (take(lead + NUM + ' ?(minutes?|min|mn|heures?|h|jours?|j|semaines?) (?:avant|a l\'avance)', g => alert(num(g[1]) * unit(g[2])))) continue;
      if (take(lead + "(?:la veille|le jour (?:d'avant|avant))", () => alert(1440))) continue;
      break;
    }
    let base = null;
    const nextDay = (w, min) => { let d = addDays(today, min); while (at(d).getDay() !== w) d = addDays(d, 1); return d; };
    take('(?:tous les jours (?:ouvres|ouvrables|travailles)|chaque jour (?:ouvre|ouvrable|travaille)|du lundi au vendredi)', () => { out.repeat = 'wd'; })
      || take('(?:tous les jours|chaque jour|quotidiennement)', () => { out.repeat = 'd'; })
      || take('(?:toutes les (?:2|deux) semaines|une semaine sur (?:2|deux))', () => { out.repeat = '2w'; })
      || take('(?:tous les|chaque) (' + DAYS.join('|') + ')s?', g => { out.repeat = 'w'; base = nextDay(DAYS.indexOf(g[1]), 0); })
      || take('(?:toutes les semaines|chaque semaine)', () => { out.repeat = 'w'; })
      || take('(?:tous les mois|chaque mois)', () => { out.repeat = 'm'; })
      || take('(?:tous les ans|chaque annee)', () => { out.repeat = 'y'; });
    const dated = (d, m, y) => {
      let yy = y ? (y < 100 ? 2000 + y : y) : +today.slice(0, 4);
      const make = () => yy + '-' + pad(m) + '-' + pad(d);
      if (m < 1 || m > 12 || d < 1 || iso(at(make())) !== make()) return false;
      if (!y && make() < today) yy++;
      base = make();
    };
    take('(?:le )?(?:' + DAYS.join('|') + ')? ?(\\d{1,2})(?:er)? (' + MONTHS.join('|') + ')(?: (\\d{4}))?', g => dated(+g[1], MONTHS.indexOf(g[2]) + 1, +g[3] || 0))
      || take('(?:le )?(\\d{1,2})/(\\d{1,2})(?:/(\\d{2,4}))?', g => dated(+g[1], +g[2], +g[3] || 0))
      || take('apres[ -]demain', () => { base = addDays(today, 2); })
      || take('demain', () => { base = addDays(today, 1); })
      || take("(?:aujourd'hui|ce soir|ce matin|cet apres[ -]midi)", () => { base = today; })
      || take('dans ' + NUM + ' (jours?|semaines?)', g => { base = addDays(today, num(g[1]) * (g[2][0] === 's' ? 7 : 1)); })
      || take('(?:ce )?(' + DAYS.join('|') + ')(?: prochain)?', g => { base = nextDay(DAYS.indexOf(g[1]), 1); })
      || take('le (\\d{1,2})(?:er)?(?! ?h)', g => {
        const d = +g[1], t = at(today);
        for (let k = 0; k < 12; k++) { const x = new Date(t.getFullYear(), t.getMonth() + k, d, 12); if (x.getDate() === d && iso(x) >= today) { base = iso(x); return; } }
        return false;
      });
    const clock = (h, m) => { if (h > 23 || m > 59) return false; out.start = pad(h) + ':' + pad(m); };
    take('(?:a |vers )?(\\d{1,2}) ?(?:heures?|h|:) ?(\\d{2}|et demie|et quart)?', g => clock(+g[1], g[2] === 'et demie' ? 30 : g[2] === 'et quart' ? 15 : +g[2] || 0))
      || take('(?:a )?midi', () => clock(12, 0));
    if (take("(?:il (?:me )?faut|a faire|penser a|pense a|n'oublie pas(?: de)?|ne pas oublier(?: de)?|rappelle[ -]moi(?: de)?|je dois)")) out.type = 'todo';
    else if (/(^| )formation/.test(low)) out.type = 'formation';
    else if (/(^| )(reunion|boulot|travail|pro|chantier|poste source)( |$)/.test(low)) out.type = 'pro';
    else if (take('rtt')) out.type = 'rtt';
    else if (take('(?:en )?conges?')) out.type = 'conge';
    out.date = base || today;
    out.title = raw.replace(/\s+/g, ' ').replace(/^[\s,.:;-]+|[\s,.:;-]+$/g, '')
      .replace(/^(?:(?:ajoute|ajouter|mets|mettre|note|noter|cree|crée|rappelle[ -]moi)(?: moi)?(?: un| une| le| la)? |(?:un|une) )/i, '')
      .replace(/(?:[\s,]+(?:à|a|le|pour|et|de))+$/i, '').replace(/^[\s,.:;-]+|[\s,.:;-]+$/g, '');
    out.title = out.title.replace(/^d['’]/i, '');
    out.title = out.title.charAt(0).toUpperCase() + out.title.slice(1);
    return out;
  }

  /* les notifications des 45 prochains jours : [{ at (ms), title, body, url }] */
  /* jour du bilan d'épargne : le 30, ou le dernier jour de février */
  const ecoDay = m => { const [y, n] = m.split('-').map(Number); return m + '-' + Math.min(30, new Date(y, n, 0).getDate()); };

  /* congés (1er mai au 30 avril) et RTT (cycle de 8 semaines) : ce qu'il reste à la date t, et jusqu'à quand */
  function leave(events, s, t, now = t) {
    const count = (type, from, to) => new Set(expand(events.filter(e => e.type === type), from, to).map(e => e.date).filter(d => { const w = at(d).getDay(); return w > 0 && w < 6 && !holidays(+d.slice(0, 4))[d]; })).size;
    const cpStart = d => +d.slice(0, 4) - (d.slice(5) >= '05-01' ? 0 : 1);
    const cs = s.cycleStart || '2027-01-04', cycle = d => addDays(cs, 56 * Math.floor(Math.round((at(d) - at(cs)) / 864e5) / 56));
    const y = cpStart(t), from = cycle(t), out = [];
    const add = (key, label, quota, used, tone, end) => { if (quota !== '' && quota !== undefined) out.push({ key, label, quota: +quota, left: +quota - used, tone, end }); };
    add('cp', 'Congés', s.cpQuota, count('conge', y + '-05-01', (y + 1) + '-04-30') + (y === cpStart(now) ? +s.cpUsed || 0 : 0), 'green', (y + 1) + '-04-30');
    add('rtt', 'RTT du cycle', s.rttQuota, count('rtt', from, addDays(from, 55)) + (from === cycle(now) ? +s.rttUsed || 0 : 0), 'violet', addDays(from, 55));
    return out;
  }
  /* paiements dont le jour est connu, entre deux dates */
  function payments(money, from, to) {
    const out = [];
    for (let d = from; d <= to; d = addDays(d, 1)) {
      const m = d.slice(0, 7), [y, n] = m.split('-').map(Number), len = new Date(y, n, 0).getDate();
      for (const x of money) if (x.kind === 'out' && x.rec && !x.nodate && inMonth(x, m) && Math.min(+x.date.slice(8), len) === +d.slice(8)) out.push({ date: d, label: x.label || 'Paiement' });
    }
    return out;
  }
  const LEAVE_ALERTS = { cp: [90, 45, 14], rtt: [14, 7] };
  const fr2 = d => d.slice(8) + '/' + d.slice(5, 7);

  function notifications({ events, settings: s, start, now, fiches, types, days = 45, eco = [], money = [] }) {
    const out = [], today = iso(new Date(now)), end = addDays(today, days);
    const ms = (d, time) => new Date(d + 'T' + time + ':00').getTime();
    const push = (d, time, title, body, url) => { const t = typeof d === 'number' ? d : ms(d, time); if (t > now) out.push({ at: t, title, body, url }); };
    const name = e => s.pushHide ? types[e.type] : e.title || types[e.type];
    const all = expand(events, today, addDays(end, 8));
    const open = e => !(e.type === 'todo' && (e.doneDates || []).includes(e.date));
    let n = 0;
    for (let d = start; d < today && n < 5000; d = addDays(d, 1)) if (isWorkday(d, events)) n++;
    for (let d = today; d <= end; d = addDays(d, 1)) {
      const work = isWorkday(d, events), list = all.filter(e => e.date === d && open(e));
      if (d === ecoDay(d.slice(0, 7)) && !eco.includes(d.slice(0, 7))) push(d, '19:00', 'Mes économies', 'Combien as-tu économisé ce mois-ci ? Note la somme.', './#budget');
      if (d.slice(8) === '01') push(d, '18:00', 'Sauvegarde du mois', 'Mets tes données à l’abri : ouvre ENE10 et touche Sauvegarder.', './#home');
      for (const x of leave(events, s, d, today)) if (x.left > 0 && LEAVE_ALERTS[x.key].some(n => addDays(x.end, -n) === d)) push(d, '18:00', x.key === 'cp' ? 'Congés à poser' : 'RTT à poser', 'Il te reste ' + x.left + (x.key === 'cp' ? ' jour(s) de congés' : ' RTT') + ' avant le ' + fr2(x.end) + '.', './#plan');
      if (at(d).getDay() === 0) {
        const from = addDays(d, 1), to = addDays(d, 7), week = expand(events, from, to).filter(open), body = [];
        if (week.some(e => e.type === 'astreinte')) body.push('Astreinte cette semaine');
        const off = week.filter(e => ABSENCES.includes(e.type));
        if (off.length) body.push('Absences : ' + off.map(e => types[e.type] + ' le ' + fr2(e.date)).join(', '));
        const rdv = week.filter(e => !ABSENCES.includes(e.type) && e.type !== 'astreinte');
        rdv.slice(0, 5).forEach(e => body.push(fr2(e.date) + (e.start ? ' ' + e.start.replace(':', ' h ') : '') + ' ' + name(e)));
        if (rdv.length > 5) body.push('et ' + (rdv.length - 5) + ' autre(s)');
        const pay = payments(money, from, to);
        if (pay.length) body.push(s.pushHide ? pay.length + ' paiement(s)' : 'Paiements : ' + pay.map(p => p.label + ' le ' + fr2(p.date)).join(', '));
        push(d, s.weekTime || '18:00', 'Ta semaine', (body.join('\n') || 'Rien de prévu.').slice(0, 600), './#plan');
      }
      const lines = list.map(e => (e.start ? e.start.replace(':', ' h ') + ' ' : '') + name(e) + (e.type === 'heures' ? ' (' + String(e.h).replace('.', ',') + ' h)' : ''));
      if (s.summaryTime && (work || lines.length)) push(d, s.summaryTime, 'Ta journée', lines.length ? lines.join('\n') : 'Rien de prévu au calendrier.', './#today');
      if (!work) continue;
      if (s.ficheTime) push(d, s.ficheTime, 'Ta fiche à lire', fiches[n % fiches.length], './#notes');
      if (s.panierTime) push(d, s.panierTime, 'Repas', 'Note ton repas : PO, Aude ou aucun.', './#today');
      if (s.hoursTime) push(d, s.hoursTime, 'Heures sup', 'Des heures à noter aujourd’hui ?', './#today');
      n++;
    }
    for (const e of all.filter(open)) for (const a of e.alerts || (ABSENCES.includes(e.type) ? [] : ['1440'])) {
      const t = ms(e.date, e.start || '08:00') - a * 60000;
      if (t <= ms(end, '23:59')) push(t, '', name(e), 'Le ' + e.date.slice(8) + '/' + e.date.slice(5, 7) + (e.start ? ' à ' + e.start.replace(':', ' h ') : ''), './#plan');
    }
    return out.sort((a, b) => a.at - b.at).slice(0, 600);
  }

  const api = { leave, payments, ecoDay, notifications, parseQuick, astreinteHeures, mondayOf, round2, iso, addDays, holidays, occurrences, expand, isWorkday, conflicts, fridayClashes, overtimeTotals, inMonth, share, budget, ABSENCES };
  if (typeof module !== 'undefined') module.exports = api; else root.Logic = api;
})(this);
