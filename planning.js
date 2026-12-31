// Planning d'équipe (.xlsx) : on ne lit que la ligne de la personne, le fichier n'est ni gardé ni envoyé.
const Planning = (() => {
  const plain = s => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  const MONTHS = ['janv', 'fevr', 'mars', 'avr', 'mai', 'juin', 'juil', 'aout', 'sept', 'oct', 'nov', 'dec'];
  const DAY = /^(lun|mar|mer|jeu|ven|sam|dim)\.?\s+(\d{1,2})[-\s]([a-z]+)/;
  const column = ref => [...ref.match(/^[A-Z]+/)[0]].reduce((a, c) => a * 26 + c.charCodeAt(0) - 64, 0);
  const rowOf = ref => +ref.match(/\d+$/)[0];
  const isoDay = d => d.toISOString().slice(0, 10);

  /* le planning ne donne pas l'année : on prend celle où le jour de la semaine tombe juste, au plus près de sa génération */
  function firstDate(label, generated) {
    const [, wd, d, mo] = plain(label).match(DAY), m = MONTHS.findIndex(x => mo.startsWith(x)), y = generated.getUTCFullYear();
    const w = ['dim', 'lun', 'mar', 'mer', 'jeu', 'ven', 'sam'].indexOf(wd);
    return [y - 1, y, y + 1, y + 2].map(a => new Date(Date.UTC(a, m, +d, 12))).filter(x => x.getUTCDay() === w)
      .sort((a, b) => Math.abs(a - generated - 120 * 864e5) - Math.abs(b - generated - 120 * 864e5))[0];
  }

  /* cells : Map « ligne,colonne » -> texte. Renvoie null si le nom n'est pas dans la feuille. */
  function days(cells, name, now = new Date()) {
    const words = plain(name).split(/[\s.]+/).filter(Boolean), list = [...cells].map(([k, v]) => [...k.split(',').map(Number), v]);
    const mine = list.filter(([, c, v]) => c === 1 && words.length && words.every(w => plain(v).split(/[\s.]+/).some(p => w.length === 1 ? p.startsWith(w) : p === w)));
    if (!mine.length) return null;
    const row = mine[0][0], rows = [row];
    for (let r = row + 1; r < row + 6 && !cells.has(r + ',1') && list.some(x => x[0] === r); r++) rows.push(r);
    const perRow = {};
    for (const [r, , v] of list) if (DAY.test(plain(v))) perRow[r] = (perRow[r] || 0) + 1;
    const head = +Object.keys(perRow).sort((a, b) => perRow[b] - perRow[a])[0];
    const cols = list.filter(([r, , v]) => r === head && DAY.test(plain(v))).sort((a, b) => a[1] - b[1])
      .filter((x, i, a) => !i || x[2] !== a[i - 1][2]); /* date fusionnée sur deux colonnes : une seule fois */
    if (!cols.length) throw new Error('Je ne trouve pas la ligne des dates dans ce planning.');
    const gen = list.map(x => String(x[2]).match(/g[ée]n[ée]ration\s*:?\s*(\d\d)\/(\d\d)\/(\d{4})/i)).find(Boolean);
    const first = firstDate(cols[0][2], gen ? new Date(Date.UTC(+gen[3], gen[2] - 1, +gen[1], 12)) : now);
    const step = cols.length > 1 ? cols[1][1] - cols[0][1] : 2;
    return cols.map(([, col], i) => {
      const slots = Array.from({ length: step }, (_, k) => [...new Set(rows.map(r => cells.get(r + ',' + (col + k))).filter(Boolean))].join(' + '));
      return { date: isoDay(new Date(+first + i * 864e5)), slots };
    });
  }

  /* une journée devient un ou plusieurs éléments du planning de l'application */
  function events(day) {
    const kind = t => /temps choisi|\brtt\b/.test(t) && !/prevision/.test(t) ? 'rtt' : /^(pgi - )?conge/.test(t) ? 'conge' : /maladie/.test(t) ? 'maladie' : /^astr/.test(t) ? 'astreinte' : '';
    const clean = v => v.replace(/^PGI - /, '').trim(), filled = day.slots.filter(Boolean);
    if (!filled.length) return [];
    const make = (id, type, title) => ({ id: 'pl-' + day.date + '-' + id, src: 'planning', date: day.date, type, title, alerts: [] });
    const kinds = day.slots.map(v => kind(plain(v))), out = [];
    if (kinds.includes('astreinte')) out.push(make('a', 'astreinte', ''));
    const whole = ['rtt', 'conge', 'maladie'].find(k => kinds.every((x, i) => x === k || x === 'astreinte' || !day.slots[i]) && kinds.includes(k));
    if (whole) return [...out, make('abs', whole, '')];
    const work = day.slots.map((v, i) => kinds[i] === 'astreinte' ? '' : clean(v));
    if (!work.some(Boolean)) return out;
    const same = work.every(v => v === work[0]);
    const title = same ? work[0] : work.map((v, i) => v && `${['Matin', 'Après-midi'][i] || 'Puis'} : ${v}`).filter(Boolean).join(', ');
    return [...out, make('t', /stage|formation|devenir|secourisme/.test(plain(title)) ? 'formation' : 'pro', title)];
  }

  async function sheets(blob) {
    const zip = Visite.unzip(new Uint8Array(await blob.arrayBuffer()));
    const xml = async e => new DOMParser().parseFromString(new TextDecoder().decode(await Visite.inflate(e)), 'application/xml');
    const tags = (el, n) => [...el.getElementsByTagNameNS('*', n)];
    const text = el => tags(el, 't').map(t => t.textContent).join('');
    const ss = zip.find(e => e.name === 'xl/sharedStrings.xml'), strings = ss ? tags(await xml(ss), 'si').map(text) : [];
    const out = [];
    for (const e of zip.filter(e => /^xl\/worksheets\/sheet\d+\.xml$/.test(e.name))) {
      const doc = await xml(e), cells = new Map();
      for (const c of tags(doc, 'c')) {
        const t = c.getAttribute('t'), v = tags(c, 'v')[0]?.textContent;
        const value = (t === 's' ? strings[v] : t === 'inlineStr' ? text(c) : v || '').trim();
        if (value) cells.set(rowOf(c.getAttribute('r')) + ',' + column(c.getAttribute('r')), value);
      }
      /* une tâche sur cellules fusionnées vaut pour toutes les demi-journées couvertes */
      for (const m of tags(doc, 'mergeCell')) {
        const [a, b] = m.getAttribute('ref').split(':'), v = cells.get(rowOf(a) + ',' + column(a));
        if (v && column(a) > 1) for (let r = rowOf(a); r <= rowOf(b); r++) for (let c = column(a); c <= column(b); c++) cells.set(r + ',' + c, v);
      }
      out.push(cells);
    }
    return out;
  }

  async function read(blob, name) {
    for (const cells of await sheets(blob)) { const d = days(cells, name); if (d) return d; }
    return null;
  }
  return { read, days, events };
})();
if (typeof module !== 'undefined') module.exports = Planning;
