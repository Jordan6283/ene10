// Fiches à remplir (Word ou Excel) : on repère chaque case vide, pointillé et case à cocher,
// puis on n'écrit que là. La mise en page du document n'est pas touchée et le document reste sur le téléphone.
const Formulaire = (() => {
  const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
  const kids = (el, n) => [...el.children].filter(c => c.localName === n);
  const tags = (el, n) => [...el.getElementsByTagNameNS('*', n)];
  const val = (el, n) => el?.getAttributeNS(W, n);
  const clean = s => s.replace(/[\s ]+/g, ' ').trim();
  const xmlOf = async e => new DOMParser().parseFromString(new TextDecoder().decode(await Visite.inflate(e)), 'application/xml');
  const save = (e, text) => { const data = new TextEncoder().encode(text); Object.assign(e, { data, usize: data.length, method: 0, crc: Visite.crc32(data) }); };
  const serial = doc => { const s = new XMLSerializer().serializeToString(doc); return s.startsWith('<?xml') ? s : '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' + s; };

  /* ================= Word ================= */
  const BOX = /[□☐❑❒]/, TOKEN = /[□☐❑❒]|_{2,}|…[….]*|\.{3,}/g;
  const inBox = el => { for (let p = el.parentNode; p; p = p.parentNode) if (p.localName === 'txbxContent') return true; return false; };
  const textNodes = p => tags(p, 't').filter(t => t.namespaceURI === W && !inBox(t));
  const textOf = p => textNodes(p).map(t => t.textContent).join('');
  const short = (s, n = 90) => s.length > n ? s.slice(0, n - 1) + '…' : s;

  /* pointillés, traits et cases dans un paragraphe, avec le mot qui les désigne */
  function inParagraph(p) {
    const text = textOf(p), found = [...text.matchAll(TOKEN)].filter(m => BOX.test(m[0]) || !/^\s*\)/.test(text.slice(m.index + m[0].length)));
    return found.map((m, i) => {
      const box = BOX.test(m[0]), before = text.slice(i ? found[i - 1].index + found[i - 1][0].length : 0, m.index), after = text.slice(m.index + m[0].length, found[i + 1]?.index ?? text.length);
      const name = clean(box ? after : before).replace(/^[;,)\]]+|[([:;,]+$/g, '').trim();
      return { kind: box ? 'box' : 'dots', p, start: m.index, end: m.index + m[0].length, type: box || /^_/.test(m[0]) ? 'check' : 'text', name: short(name, 30) };
    });
  }

  function analyseWord(doc) {
    const sections = [];
    let n = 0, heading = 'Fiche', section = null;
    const add = (title, label, blanks) => {
      if (!blanks.length) return;
      if (!section || section.title !== title) sections.push(section = { title, items: [] });
      section.items.push({ label: label || 'Case à remplir', blanks: blanks.map(b => Object.assign(b, { key: 'b' + n++ })) });
    };
    const body = tags(doc, 'body')[0];
    for (const el of body.children) {
      if (el.localName === 'p') {
        const blanks = inParagraph(el), text = clean(textOf(el).replace(TOKEN, ' … '));
        if (blanks.length) add(heading, short(text), blanks);
        else if (/^compl[ée]tude.*:$/i.test(text)) add(heading, text, [{ kind: 'after', p: el, type: 'text', name: '' }]);
        else if (text.length > 3 && text.length < 90) heading = text.replace(/\s*:$/, '');
        continue;
      }
      if (el.localName !== 'tbl' || /Compte.?rendu de maintenance/i.test(clean(tags(el, 't').map(t => t.textContent).join(' ')))) continue;
      const grid = [0];
      for (const c of tags(el, 'gridCol')) grid.push(grid[grid.length - 1] + (+val(c, 'w') || 0));
      let header = [], merged = [], title = heading;
      kids(el, 'tr').forEach((tr, ri) => {
        let at = +val(tags(tr, 'gridBefore')[0], 'val') || 0;
        const cells = kids(tr, 'tc').map(tc => {
          const span = +val(tags(tc, 'gridSpan')[0], 'val') || 1, fill = val(tags(tc, 'shd')[0], 'fill') || '', vm = tags(tc, 'vMerge')[0];
          const x0 = grid[at] ?? at, x1 = grid[at + span] ?? at + span;
          at += span;
          const ps = kids(tc, 'p'), text = clean(ps.map(textOf).join(' '));
          return { tc, ps, x0, x1, mid: (x0 + x1) / 2, text, cont: !!vm && val(vm, 'val') !== 'restart', grey: /^([0-9A-E])[0-9A-F]\1[0-9A-F]\1[0-9A-F]$/i.test(fill), tokens: ps.flatMap(inParagraph), drawing: tags(tc, 'drawing').length + tags(tc, 'pict').length };
        });
        const labelled = cells.filter(c => c.text && !c.tokens.length);
        const isHeader = !cells.some(c => c.tokens.length) && (labelled.length >= 2 && cells.every((c, i) => c.text || c.grey || i === 0) || ri === 0 && (labelled.length >= 3 || labelled.length >= 2 && !cells[0].text) || labelled.length === 1 && !cells[0].text && /^valeur (applicable|mesur)/i.test(cells[1]?.text));
        if (isHeader) { header = cells; if (ri === 0 && cells[0].text && !/^(fonctions?|essais?|[ée]l[ée]ments?.*)$/i.test(cells[0].text)) title = `${heading} : ${short(cells[0].text, 50)}`; return; }
        if (cells.length === 1 && cells[0].text && !cells[0].tokens.length && ri === 0) { title = short(cells[0].text, 70); return; }
        const blanks = [], label = [];
        const head = c => header.find(h => c.mid > h.x0 && c.mid < h.x1)?.text || '';
        for (const c of cells) {
          merged = merged.filter(m => !(m.x0 === c.x0 && !c.cont));
          if (c.cont) { const m = merged.find(m => m.x0 === c.x0); if (m) label.push(m.text); continue; }
          const column = short(head(c), 30);
          if (c.tokens.length) {
            const own = short(clean(c.ps.map(textOf).join(' ').replace(TOKEN, ' ')), 30);
            blanks.push(...c.tokens.map(t => ({ ...t, name: [column, t.name || own].filter(Boolean).join(' : ') })));
          } else if (!c.text) {
            /* colonne étroite ou « Fait / Anomalie » : on y met une croix, pas du texte */
            if (!c.grey && !c.drawing && c.x1 - c.x0 > 150) blanks.push({ kind: 'cell', tc: c.tc, type: c.x1 - c.x0 < 750 || /^(fait|anomalie)/i.test(column) ? 'check' : 'text', name: column });
          } else if (/^(°C|[µm]?Ω|ms|mn|bar|kW|mA)$/.test(c.text)) blanks.push({ kind: 'unit', p: c.ps.find(textOf), type: 'text', name: column ? `${column} (${c.text})` : c.text });
          else if (/:$/.test(c.text) && c.text.length < 25 && cells.length > 1 && /^(n°|date)/i.test(c.text) && !cells.some(o => o.x0 >= c.x1 && !o.text)) blanks.push({ kind: 'after', p: c.ps.find(textOf), type: 'text', name: [column, c.text.replace(/\s*:$/, '')].filter(Boolean).join(' : ') });
          else { label.push(c.text); if (tags(c.tc, 'vMerge')[0]) merged.push({ x0: c.x0, text: c.text }); }
        }
        const text = [...new Set(label)].join(' · ');
        if (text || blanks.some(b => b.name)) add(title, short(text || blanks[0].name, 110), blanks);
      });
    }
    return sections;
  }

  /* remplace les caractères [start, end[ d'un paragraphe sans toucher à la mise en forme */
  function splice(p, start, end, value) {
    let at = 0, done = false;
    for (const t of textNodes(p)) {
      const s = t.textContent, from = at, to = at += s.length;
      if (to <= start && !(start === end && to === start)) continue;
      if (from > end || (from === end && done)) break;
      const a = Math.max(0, start - from), b = Math.min(s.length, Math.max(0, end - from));
      t.textContent = s.slice(0, a) + (done ? '' : value) + s.slice(b);
      t.setAttribute('xml:space', 'preserve');
      done = true;
      if (to >= end) break;
    }
  }
  function fillWord(doc, values) {
    const blanks = analyseWord(doc).flatMap(s => s.items.flatMap(i => i.blanks)), cells = values.cells || {};
    /* de la fin vers le début : les positions des pointillés précédents restent justes */
    for (const b of blanks.reverse()) {
      const v = String(cells[b.key] ?? '').trim();
      if (!v) continue;
      if (b.kind === 'cell') Visite.write(doc, b.tc, v, { center: true, size: 16 });
      else if (b.kind === 'box') splice(b.p, b.start, b.end, '☒');
      else if (b.kind === 'dots') splice(b.p, b.start, b.end, ` ${v} `);
      else if (b.kind === 'unit') splice(b.p, 0, 0, v + ' ');
      else { const len = textOf(b.p).length; splice(b.p, len, len, ' ' + v); }
    }
    const extra = String(values.notes || '').split('\n').filter(x => x.trim());
    if (extra.length) {
      const body = tags(doc, 'body')[0], end = kids(body, 'sectPr')[0] || null;
      for (const [i, line] of ['Observations', ...extra].entries()) {
        const make = x => doc.createElementNS(W, 'w:' + x), p = make('p'), r = make('r'), t = make('t');
        if (!i) { const pr = make('rPr'); pr.appendChild(make('b')); r.appendChild(pr); }
        t.textContent = line; t.setAttribute('xml:space', 'preserve'); r.appendChild(t); p.appendChild(r); body.insertBefore(p, end);
      }
    }
    return doc;
  }

  /* ================= Excel ================= */
  const colNum = s => [...s].reduce((a, c) => a * 26 + c.charCodeAt(0) - 64, 0);
  const split = ref => { const [, c, r] = ref.match(/^([A-Z]+)(\d+)$/); return [+r, colNum(c)]; };
  const rels = doc => new Map(tags(doc, 'Relationship').map(r => [r.getAttribute('Id'), r.getAttribute('Target')]));
  const join = (base, target) => { const out = target.startsWith('/') ? [] : base.split('/').slice(0, -1); for (const x of target.replace(/^\//, '').split('/')) x === '..' ? out.pop() : out.push(x); return out.join('/'); };

  async function openExcel(entries) {
    const get = name => entries.find(e => e.name === name);
    const wb = await xmlOf(get('xl/workbook.xml')), wbr = rels(await xmlOf(get('xl/_rels/workbook.xml.rels')));
    const first = tags(wb, 'sheet').find(s => !s.getAttribute('state')), path = join('xl/workbook.xml', wbr.get(first.getAttribute('r:id')));
    const sheet = await xmlOf(get(path)), ss = get('xl/sharedStrings.xml'), strings = ss ? tags(await xmlOf(ss), 'si').map(si => tags(si, 't').map(t => t.textContent).join('')) : [];
    const styles = await xmlOf(get('xl/styles.xml'));
    const list = n => [...(tags(styles, n)[0]?.children || [])];
    const fills = list('fills').map(f => { const p = tags(f, 'patternFill')[0], c = tags(f, 'fgColor')[0]; return p?.getAttribute('patternType') === 'solid' ? c?.getAttribute('theme') ?? c?.getAttribute('rgb') ?? '' : ''; });
    const borders = list('borders').map(b => Object.fromEntries(['left', 'right', 'top', 'bottom'].map(side => [side, [...b.children].some(c => (c.localName === side || side === 'left' && c.localName === 'start' || side === 'right' && c.localName === 'end') && c.getAttribute('style'))])));
    const xfs = list('cellXfs').map(x => ({ fill: fills[+x.getAttribute('fillId')] || '', border: borders[+x.getAttribute('borderId')] || {} }));
    const relPath = path.replace(/([^/]+)$/, '_rels/$1.rels'), sheetRels = get(relPath) ? rels(await xmlOf(get(relPath))) : new Map();
    const controls = tags(sheet, 'control').filter(c => c.getAttribute('r:id')).map(c => ({ shape: c.getAttribute('shapeId'), prop: join(path, sheetRels.get(c.getAttribute('r:id'))) }));
    const vmlPath = [...sheetRels.values()].find(t => /\.vml$/.test(t)), vml = vmlPath ? get(join(path, vmlPath)) : null;
    return { get, path, sheet, strings, xfs, controls, vml, vmlText: vml ? new TextDecoder().decode(await Visite.inflate(vml)) : '' };
  }
  function analyseExcel(x) {
    const text = new Map(), style = new Map(), covered = new Set(), anchor = new Map();
    for (const c of tags(x.sheet, 'c')) {
      const [r, col] = split(c.getAttribute('r')), t = c.getAttribute('t'), v = tags(c, 'v')[0]?.textContent;
      const s = clean(t === 's' ? x.strings[v] || '' : t === 'inlineStr' ? tags(c, 't').map(e => e.textContent).join('') : v || '');
      if (s) text.set(r + ',' + col, s);
      style.set(r + ',' + col, x.xfs[+c.getAttribute('s') || 0] || {});
    }
    for (const m of tags(x.sheet, 'mergeCell')) {
      const [a, b] = m.getAttribute('ref').split(':').map(split);
      for (let r = a[0]; r <= b[0]; r++) for (let c = a[1]; c <= b[1]; c++) { anchor.set(r + ',' + c, a); if (r !== a[0] || c !== a[1]) covered.add(r + ',' + c); }
    }
    const at = (r, c) => { const [a, b] = anchor.get(r + ',' + c) || [r, c]; return text.get(a + ',' + b) || ''; };
    /* cases à cocher : leur position est celle du coin haut gauche du contrôle */
    const boxes = [], shapes = x.vmlText.split(/<v:shape[\s>]/).slice(1);
    for (const ctl of x.controls) {
      const s = shapes.find(s => s.includes(`_x0000_s${ctl.shape}"`));
      const a = s?.match(/<x:Anchor>([^<]*)</)?.[1].split(',').map(Number);
      if (!a || !/ObjectType="Checkbox"/.test(s)) continue;
      const name = clean((s.match(/<v:textbox[^>]*>([\s\S]*?)<\/v:textbox>/)?.[1] || '').replace(/<[^>]+>/g, ''));
      boxes.push({ row: Math.round(a[2] + 1 + (a[3] > 10 ? 0.5 : 0) - 0.25), col: a[0] + 1, x: a[0] * 100 + a[1], shape: ctl.shape, prop: ctl.prop, name });
    }
    const taken = new Set(boxes.map(b => b.row + ',' + b.col));
    const rows = new Map();
    const push = (r, col, blank) => { if (!rows.has(r)) rows.set(r, []); rows.get(r).push({ ...blank, col }); };
    for (const b of boxes.sort((p, q) => p.row - q.row || p.x - q.x)) push(b.row, b.col, { kind: 'xbox', type: 'check', name: b.name, shape: b.shape, prop: b.prop });
    for (const [key, s] of style) {
      const [r, c] = key.split(',').map(Number);
      if (covered.has(key) || text.has(key) || taken.has(key)) continue;
      /* une case de réponse est encadrée ; une bande de couleur sans bordure est un titre */
      const b = s.border || {}, previous = style.get(r + ',' + (c - 1));
      if (previous?.fill === '8' && previous.border.top && !previous.border.right && !text.has(r + ',' + (c - 1))) continue; /* suite de la même case */
      const answer = s.fill === '8' && b.top, labelled = b.left && b.top && /:$/.test(at(r, c - 1));
      if (answer || labelled) push(r, c, { kind: 'xcell', type: 'text', ref: letters(c) + r, name: /:$/.test(at(r, c - 1)) ? at(r, c - 1).replace(/\s*:$/, '') : '' });
    }
    const sections = [], maxRow = Math.max(0, ...rows.keys());
    let title = 'Fiche', sub = '', header = [], n = 0, section = null;
    for (let r = 1; r <= maxRow; r++) {
      const a = text.get(r + ',1') || '';
      if (/^\d+\s*[-–]/.test(a)) { title = a; sub = ''; header = []; }
      else if (a && !rows.has(r) && !covered.has(r + ',1') && !style.get(r + ',2')?.border?.top) sub = a;
      if (/^fonctions$/i.test(a)) header = [1, 2, 3, 4, 5, 6, 7, 8].map(c => at(r, c));
      const blanks = rows.get(r);
      if (!blanks) continue;
      blanks.sort((p, q) => p.col - q.col);
      const left = [1, 2, 3].filter(c => c < blanks[0].col).map(c => at(r, c)).filter(Boolean);
      const label = [...new Set(left)].join(' · ') || sub || 'Ligne ' + r;
      const name = title + (sub ? ' : ' + sub : '');
      if (!section || section.title !== name) sections.push(section = { title: name, items: [] });
      section.items.push({ label: short(label, 110), blanks: blanks.map(b => ({ ...b, key: 'x' + n++, name: [header[b.col - 1] !== label ? header[b.col - 1] : '', b.name].filter(Boolean).join(' : ') })) });
    }
    return sections;
  }
  const letters = n => { let s = ''; for (; n; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + (n - 1) % 26) + s; return s; };

  async function fillExcel(x, values) {
    const cells = values.cells || {}, blanks = analyseExcel(x).flatMap(s => s.items.flatMap(i => i.blanks));
    let vml = x.vmlText;
    for (const b of blanks) {
      const v = String(cells[b.key] ?? '').trim();
      if (!v) continue;
      if (b.kind === 'xcell') {
        const c = tags(x.sheet, 'c').find(c => c.getAttribute('r') === b.ref);
        c.replaceChildren();
        const make = n => x.sheet.createElementNS(c.namespaceURI, n);
        if (/^-?\d+([.,]\d+)?$/.test(v)) { c.removeAttribute('t'); const e = make('v'); e.textContent = v.replace(',', '.'); c.appendChild(e); }
        else { c.setAttribute('t', 'inlineStr'); const is = make('is'), t = make('t'); t.textContent = v; is.appendChild(t); c.appendChild(is); }
      } else {
        const entry = x.get(b.prop), xml = new TextDecoder().decode(await Visite.inflate(entry));
        save(entry, xml.replace('<formControlPr ', '<formControlPr checked="Checked" '));
        const i = vml.indexOf(`_x0000_s${b.shape}"`), j = vml.indexOf('</x:ClientData>', i);
        if (i >= 0 && j >= 0) vml = vml.slice(0, j) + '<x:Checked>1</x:Checked>' + vml.slice(j);
      }
    }
    if (x.vml) save(x.vml, vml);
    save(x.get(x.path), serial(x.sheet));
  }

  /* ================= commun ================= */
  const unzip = async blob => Visite.unzip(new Uint8Array(await blob.arrayBuffer()));
  const isExcel = entries => entries.some(e => e.name === 'xl/workbook.xml');
  const count = sections => sections.reduce((a, s) => a + s.items.length, 0);
  async function read(blob) {
    const entries = await unzip(blob);
    if (isExcel(entries)) { const sections = analyseExcel(await openExcel(entries)); return { kind: 'xlsx', fields: [], sections, count: count(sections) }; }
    const main = entries.find(e => e.name === 'word/document.xml');
    if (!main) throw new Error('Choisis un document Word (.docx) ou Excel (.xlsx).');
    try { const f = await Visite.read(blob); return { ...f, kind: 'visite', count: count(f.sections) }; } catch (e) { /* pas de colonnes SO / OK / AR / PB : lecture case par case */ }
    const sections = analyseWord(await xmlOf(main));
    if (!sections.length) throw new Error('Aucune case à remplir trouvée dans ce document.');
    return { kind: 'docx', fields: [], sections, count: count(sections) };
  }
  async function produce(blob, values, kind) {
    if (kind === 'visite') return Visite.produce(blob, values);
    const entries = await unzip(blob);
    if (kind === 'xlsx') await fillExcel(await openExcel(entries), values);
    else { const main = entries.find(e => e.name === 'word/document.xml'); save(main, serial(fillWord(await xmlOf(main), values))); }
    const out = Visite.zip(entries);
    return kind === 'xlsx' ? new Blob([out], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }) : out;
  }
  return { read, produce };
})();
