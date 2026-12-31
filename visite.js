// Visites de poste : lit un document Word à cases SO / OK / AR / PB et le rend rempli, mise en page intacte.
// Le document vient du téléphone et y reste : rien de son contenu n'est écrit dans l'application.
const Visite = (() => {
  const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
  const BOXES = ['SO', 'OK', 'AR', 'PB'];
  const kids = (el, name) => [...el.children].filter(c => c.namespaceURI === W && c.localName === name);
  const all = (el, name) => [...el.getElementsByTagNameNS(W, name)];
  const textOf = el => all(el, 't').map(t => t.textContent).join('').replace(/\s+/g, ' ').trim();
  const val = (el, name) => el?.getAttributeNS(W, name);

  /* ---- zip ---- */
  const u16 = (b, i) => b[i] | b[i + 1] << 8, u32 = (b, i) => (u16(b, i) | u16(b, i + 2) << 16) >>> 0;
  function unzip(bytes) {
    let end = bytes.length - 22;
    while (end >= 0 && u32(bytes, end) !== 0x06054b50) end--;
    if (end < 0) throw new Error('Ce fichier n’est pas un document Word .docx.');
    const list = [];
    let at = u32(bytes, end + 16);
    for (let n = u16(bytes, end + 10); n > 0; n--) {
      const method = u16(bytes, at + 10), crc = u32(bytes, at + 16), size = u32(bytes, at + 20), usize = u32(bytes, at + 24);
      const len = u16(bytes, at + 28), extra = u16(bytes, at + 30), comment = u16(bytes, at + 32), local = u32(bytes, at + 42);
      const name = new TextDecoder().decode(bytes.subarray(at + 46, at + 46 + len));
      const start = local + 30 + u16(bytes, local + 26) + u16(bytes, local + 28);
      list.push({ name, method, crc, usize, data: bytes.subarray(start, start + size) });
      at += 46 + len + extra + comment;
    }
    return list;
  }
  const inflate = async e => e.method === 0 ? e.data : new Uint8Array(await new Response(new Blob([e.data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());
  const CRC = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
  const crc32 = b => { let c = ~0; for (const x of b) c = CRC[(c ^ x) & 255] ^ (c >>> 8); return (~c) >>> 0; };
  function zip(entries) {
    const parts = [], dir = [];
    let at = 0;
    const header = (sig, fields) => { const out = [sig & 255, sig >> 8 & 255, sig >> 16 & 255, sig >>> 24]; for (const [v, n] of fields) for (let i = 0; i < n; i++) out.push(v >>> 8 * i & 255); return new Uint8Array(out); };
    for (const e of entries) {
      const name = new TextEncoder().encode(e.name);
      const common = [[20, 2], [0x800, 2], [e.method, 2], [0, 2], [33, 2], [e.crc, 4], [e.data.length, 4], [e.usize, 4], [name.length, 2], [0, 2]];
      parts.push(header(0x04034b50, common), name, e.data);
      dir.push(header(0x02014b50, [[20, 2], ...common, [0, 2], [0, 2], [0, 2], [0, 4], [at, 4]]), name);
      at += 30 + name.length + e.data.length;
    }
    const size = dir.reduce((a, p) => a + p.length, 0);
    return new Blob([...parts, ...dir, header(0x06054b50, [[0, 2], [0, 2], [entries.length, 2], [entries.length, 2], [size, 4], [at, 4], [0, 2]])], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
  }

  /* ---- lecture du document ---- */
  /* positions en largeur réelle : les bordures d'une ligne à l'autre ne tombent pas toujours sur la même colonne de grille */
  function cellsOf(tr, grid) {
    let at = +val(all(tr, 'gridBefore')[0], 'val') || 0;
    return kids(tr, 'tc').map(tc => {
      const span = +val(all(tc, 'gridSpan')[0], 'val') || 1, fill = val(all(tc, 'shd')[0], 'fill') || '';
      const x0 = grid[at] ?? at, x1 = grid[at + span] ?? at + span;
      at += span;
      return { tc, x0, x1, mid: (x0 + x1) / 2, width: x1 - x0, text: textOf(tc), grey: /^([0-9A-E])[0-9A-F]\1[0-9A-F]\1[0-9A-F]$/i.test(fill) };
    });
  }
  function analyse(doc) {
    const fields = [], sections = [];
    let section = null;
    const open = title => { section = { title, items: [] }; sections.push(section); };
    const body = all(doc, 'body')[0];
    kids(body, 'tbl').forEach((tbl, ti) => {
      let cols = null;
      const grid = [0];
      for (const c of all(tbl, 'gridCol')) grid.push(grid[grid.length - 1] + (+val(c, 'w') || 0));
      kids(tbl, 'tr').forEach((tr, ri) => {
        const cells = cellsOf(tr, grid), key = `t${ti}r${ri}`;
        if (BOXES.every(b => cells.some(c => c.text === b))) {
          cols = Object.fromEntries(BOXES.map(b => [b, cells.find(c => c.text === b)]));
          cols.note = cells.find(c => /^commentaire/i.test(c.text));
          const title = cells.filter(c => c.mid < cols.SO.x0 && c.text).map(c => c.text).join(' ');
          if (title) open(title.replace(/\s*(N°\s*XXX|\(cocher.*)$/i, ''));
          return;
        }
        if (!cols) {
          cells.forEach((c, i) => { const next = cells[i + 1]; if (/(:|^Jour\/Mois)$/.test(c.text) && next && !next.text) fields.push({ key: `${key}c${i + 1}`, label: c.text.replace(/\s*:$/, ''), tc: next.tc }); });
          return;
        }
        const before = cells.filter(c => c.mid < cols.SO.x0), label = before.map(c => c.text).filter(Boolean).join(' – ');
        const under = col => cells.find(c => c.mid > col.x0 && c.mid < col.x1 && c.width < col.width * 1.8);
        const box = Object.fromEntries(BOXES.map(b => [b, under(cols[b])]));
        const note = cols.note && cells.find(c => c.mid > cols.note.x0);
        const value = cells.find(c => c.mid >= cols.SO.x0 && c.text === 'V');
        if (!label) return;
        if (!section) open('Contrôles');
        if (value) section.items.push({ key, label, value: value.tc, unit: 'V' });
        else if (BOXES.every(b => box[b])) {
          if (box.SO.grey) open(label);
          else section.items.push({ key, label, box: Object.fromEntries(BOXES.map(b => [b, box[b].tc])), note: note?.tc });
        } else if (/relevé/i.test(label)) section.items.push({ key, label, value: cells[cells.length - 1].tc, unit: cells[cells.length - 1].text });
        else open(label);
      });
    });
    return { fields, sections: sections.filter(s => s.items.length) };
  }

  /* ---- écriture ---- */
  const make = (doc, name, attrs = {}) => { const el = doc.createElementNS(W, 'w:' + name); for (const k in attrs) el.setAttributeNS(W, 'w:' + k, attrs[k]); return el; };
  function paragraph(doc, text, { bold, size = 16, center } = {}, p = make(doc, 'p')) {
    if (center) {
      let pr = kids(p, 'pPr')[0];
      if (!pr) p.insertBefore(pr = make(doc, 'pPr'), p.firstChild);
      kids(pr, 'jc').forEach(x => x.remove());
      pr.insertBefore(make(doc, 'jc', { val: 'center' }), kids(pr, 'rPr')[0] || kids(pr, 'sectPr')[0] || null);
    }
    /* même police et même taille que la case d'origine ; l'espace invisible déjà présent décalerait la croix */
    const runs = kids(p, 'r'), pr = kids(p, 'pPr')[0];
    const base = (runs.length && kids(runs[0], 'rPr')[0]) || (pr && kids(pr, 'rPr')[0]);
    const r = make(doc, 'r'), rpr = make(doc, 'rPr'), t = make(doc, 't');
    if (base) for (const c of [...base.children]) if (!['ins', 'del', 'moveFrom', 'moveTo', 'rPrChange'].includes(c.localName)) rpr.appendChild(c.cloneNode(true));
    if (bold && !kids(rpr, 'b').length) rpr.insertBefore(make(doc, 'b'), [...rpr.children].find(c => !['rStyle', 'rFonts'].includes(c.localName)) || null);
    if (!base) rpr.appendChild(make(doc, 'sz', { val: size }));
    for (const x of runs) if ([...x.children].every(c => c.localName === 'rPr' || (c.localName === 't' && !c.textContent.trim()))) x.remove();
    t.textContent = text; t.setAttribute('xml:space', 'preserve');
    r.append(rpr, t); p.appendChild(r);
    return p;
  }
  /* texte ajouté dans une case vide : une seule ligne, au milieu de la hauteur, sans retrait qui le décale */
  function write(doc, tc, text, style) {
    const ps = kids(tc, 'p');
    let p = ps[0];
    if (!p) tc.appendChild(p = make(doc, 'p'));
    for (const x of ps.slice(1)) if (!textOf(x) && !all(x, 'sectPr').length && !all(x, 'drawing').length) x.remove();
    const ppr = kids(p, 'pPr')[0];
    if (ppr && style.center) kids(ppr, 'ind').forEach(x => x.remove());
    paragraph(doc, text, style, p);
    middle(doc, tc);
  }
  function middle(doc, tc) {
    let pr = kids(tc, 'tcPr')[0];
    if (!pr) tc.insertBefore(pr = make(doc, 'tcPr'), tc.firstChild);
    kids(pr, 'vAlign').forEach(x => x.remove());
    pr.insertBefore(make(doc, 'vAlign', { val: 'center' }), kids(pr, 'hideMark')[0] || null);
  }
  /* case « V » trop étroite pour la valeur : on la réunit avec les cases vides voisines de même couleur (aspect inchangé) */
  function widen(tc) {
    const fill = c => val(all(c, 'shd')[0], 'fill'), span = c => +val(all(c, 'gridSpan')[0], 'val') || 1;
    if (!fill(tc) || fill(tc) === 'auto') return;
    let total = span(tc), width = +val(all(tc, 'tcW')[0], 'w') || 0, prev = tc.previousElementSibling;
    while (prev && prev.localName === 'tc' && !textOf(prev) && fill(prev) === fill(tc)) {
      total += span(prev); width += +val(all(prev, 'tcW')[0], 'w') || 0;
      const gone = prev; prev = prev.previousElementSibling; gone.remove();
    }
    const pr = kids(tc, 'tcPr')[0];
    let grid = kids(pr, 'gridSpan')[0];
    if (!grid) pr.insertBefore(grid = make(tc.ownerDocument, 'gridSpan'), kids(pr, 'tcW')[0]?.nextSibling || pr.firstChild);
    grid.setAttributeNS(W, 'w:val', total);
    if (width) kids(pr, 'tcW')[0]?.setAttributeNS(W, 'w:w', width);
  }
  function fill(doc, values) {
    const form = analyse(doc), remarks = [];
    for (const f of form.fields) if (values.fields?.[f.key]) write(doc, f.tc, values.fields[f.key], { center: true });
    for (const s of form.sections) for (const it of s.items) {
      const v = values.rows?.[it.key];
      if (!v) continue;
      if (it.value) {
        if (!v.value) continue;
        widen(it.value);
        const t = all(it.value, 't').find(x => x.textContent.trim() === 'V');
        if (t) { t.textContent = v.value + ' V'; t.setAttribute('xml:space', 'preserve'); middle(doc, it.value); } else write(doc, it.value, v.value + ' ', { center: true });
        continue;
      }
      let mark = 'X';
      if (v.comment) {
        if (it.note) write(doc, it.note, v.comment, { size: 16, center: true });
        else { remarks.push(`${s.title} – ${it.label} : ${v.comment}`); mark = String(remarks.length); } /* convention du document : n° d'ordre dans la colonne */
      }
      if (v.box) write(doc, it.box[v.box], mark, { bold: true, center: true });
    }
    const extra = [...remarks.map((r, i) => `${i + 1}. ${r}`), ...String(values.notes || '').split('\n').filter(x => x.trim())];
    if (extra.length) {
      const body = all(doc, 'body')[0], end = kids(body, 'sectPr')[0] || null;
      for (const p of [paragraph(doc, 'Observations', { bold: true, size: 22 }), ...extra.map(x => paragraph(doc, x, { size: 18 }))]) body.insertBefore(p, end);
    }
    return doc;
  }

  async function load(blob) {
    const entries = unzip(new Uint8Array(await blob.arrayBuffer()));
    const main = entries.find(e => e.name === 'word/document.xml');
    if (!main) throw new Error('Ce fichier n’est pas un document Word .docx.');
    const doc = new DOMParser().parseFromString(new TextDecoder().decode(await inflate(main)), 'application/xml');
    return { entries, main, doc };
  }
  async function read(blob) {
    const form = analyse((await load(blob)).doc);
    if (!form.sections.length) throw new Error('Aucune colonne SO / OK / AR / PB trouvée dans ce document.');
    return form;
  }
  async function produce(blob, values) {
    const { entries, main, doc } = await load(blob);
    const data = new TextEncoder().encode(new XMLSerializer().serializeToString(fill(doc, values)));
    Object.assign(main, { data, usize: data.length, method: 0, crc: crc32(data) });
    return zip(entries);
  }
  return { read, produce, BOXES, unzip, inflate, zip, crc32, write };
})();
