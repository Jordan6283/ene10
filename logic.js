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
    for (let n = 0; n < 1000; n++) {
      let start = ev.date;
      if (n) {
        if (ev.repeat === 'w' || ev.repeat === '2w') start = addDays(ev.date, n * (ev.repeat === 'w' ? 7 : 14));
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

  const api = { astreinteHeures, mondayOf, round2, iso, addDays, holidays, occurrences, expand, isWorkday, conflicts, fridayClashes, overtimeTotals, inMonth, share, budget, ABSENCES };
  if (typeof module !== 'undefined') module.exports = api; else root.Logic = api;
})(this);
