const L = Logic, $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const today = () => L.iso(new Date());
const fr = (s, o) => new Date(s + 'T12:00').toLocaleDateString('fr-FR', o || { weekday: 'short', day: 'numeric', month: 'short' });
const eur = n => n.toLocaleString('fr-FR', { style: 'currency', currency: 'EUR' });
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const TABS = { home: 'Accueil', today: 'Aujourd’hui', plan: 'Planning', budget: 'Budget', notes: 'Fiches' };
const TYPES = { rtt: 'RTT', conge: 'Congé', maladie: 'Maladie', perso: 'Rendez-vous perso', pro: 'Rendez-vous pro', formation: 'Formation', heures: 'Heures posées', astreinte: 'Astreinte', todo: 'À faire' };
/* budget maximum conseillé par poste, en % de la paie, pour une épargne de 20 % */
const CATS = { loyer: ['Loyer', 28], courses: ['Courses', 14], resto: ['Restaurant à deux', 5], voiture: ['Voiture', 9], assvoiture: ['Assurance voiture', 4], elec: ['Électricité', 4], eau: ['Eau', 1.5], internet: ['Internet', 1.5], tel: ['Téléphone', 1], croquettes: ['Nourriture du chien', 4], asschien: ['Assurance chien', 2], mutuelle: ['Mutuelle', 2], abos: ['Abonnements', 5], sortie: ['Sorties', 6], loisir: ['Loisirs', 5], cadeau: ['Cadeaux', 3], autre: ['Imprévus et carburant', 6] };
/* partage conseillé de ce qui reste après les prélèvements et l'épargne (total 100 %) */
const PLAN = { courses: 40, resto: 12, sortie: 12, loisir: 10, cadeau: 6, autre: 20 };
const fixedOf = m => L.round2(S.money.filter(x => x.kind === 'out' && x.rec && L.inMonth(x, m)).reduce((a, x) => a + L.share(x), 0) / 100);
function planOf(income, m) {
  const fixed = fixedOf(m), save = Math.max(0, Math.min(L.round2(income * saveRate() / 100), L.round2(income - fixed))), free = Math.max(0, L.round2(income - fixed - save));
  return { income, fixed, save, free, parts: Object.fromEntries(Object.entries(PLAN).map(([k, p]) => [k, Math.floor(free * p / 100)])) };
}
const blank = () => ({ v: 1, start: today(), paniers: {}, overtime: [], events: [], money: [], goals: [], notes: [], career: [], pay: [], modeles: [], visites: [], carnet: [], listes: {}, settings: { panierTime: '15:30', hoursTime: '16:50', theme: '', p66: 28.96, p11: 27.99, cpQuota: '', rttQuota: '', cpUsed: '', rttUsed: '', saveRate: 20, hideSal: false, hideExp: false, hideAll: false, astreinte: '', ficheTime: '07:40', summaryTime: '07:00', relayUrl: '', relayCode: '', pushOn: false, pushHide: false, cycleStart: '2027-01-04', meal613: 4.60, myShare: 100, limits: {}, pas: '', icfs: '', energy: '', benefit: '' } });
let S = blank(), db, tab = 'home', day = today(), month = today().slice(0, 7), query = '', favOnly = false, urls = [], sub = 'budget', sel = today(), noteTab = 'fiche', shelf = '', fiche = null, fcat = '', fq = '';
const upgrade = s => { const b = blank(); return { ...b, ...s, settings: { ...b.settings, ...s.settings } }; };

/* stockage local : IndexedDB */
const req = r => new Promise((ok, ko) => { r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error); });
function open() {
  const r = indexedDB.open('ene10', 1);
  r.onupgradeneeded = () => { r.result.createObjectStore('kv'); r.result.createObjectStore('files'); };
  return req(r);
}
const store = (name, mode) => db.transaction(name, mode).objectStore(name);
const done = s => new Promise((ok, ko) => { s.transaction.oncomplete = ok; s.transaction.onabort = () => ko(s.transaction.error); });
async function save() {
  try { const s = store('kv', 'readwrite'); s.put(S, 'state'); await done(s); }
  catch (e) { toast('Enregistrement impossible : vérifiez l’espace libre.'); throw e; }
}
function toast(t) {
  const el = toast.el || (toast.el = $('#msg'));
  ($('#dlg').open ? $('#dlg') : document.body).append(el); /* sinon le message reste caché derrière la fenêtre */
  el.textContent = t; el.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => el.hidden = true, 3500);
}
async function commit(t) { await save(); render(); if (t) toast(t); syncSoon(); }

/* vraies notifications : le relais les envoie au téléphone même quand ENE10 est fermée */
async function relay(path, body) {
  const s = S.settings;
  let res;
  try { res = await fetch(s.relayUrl + path, { method: body ? 'POST' : 'GET', headers: { Authorization: 'Bearer ' + s.relayCode, 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) }); }
  catch (e) { throw new Error('Relais injoignable : vérifie l’adresse et le réseau.'); }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Le relais a répondu : erreur ' + res.status);
  return data;
}
const subscription = async () => (await (await navigator.serviceWorker.ready).pushManager.getSubscription())?.toJSON();
async function sync() {
  if (!S.settings.pushOn) return;
  const sub = await subscription();
  if (!sub) throw new Error('Ce téléphone n’est plus abonné : touche de nouveau Activer.');
  const items = L.notifications({ events: S.events, settings: S.settings, start: S.start, now: Date.now(), fiches: FICHES.map(f => f.titre), types: TYPES, money: S.money, eco: S.money.filter(x => String(x.id).startsWith('eco-')).map(x => x.id.slice(4)) });
  await relay('/sync', { sub, items });
  S.settings.pushSync = Date.now(); await save();
}
function syncSoon() {
  clearTimeout(syncSoon.t);
  syncSoon.t = setTimeout(() => sync().catch(e => toast('Notifications non mises à jour. ' + e.message)), 1500);
}
async function enablePush() {
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) throw new Error('Ouvre ENE10 depuis son icône sur l’écran d’accueil (iPhone à partir d’iOS 16.4).');
  if (await Notification.requestPermission() !== 'granted') throw new Error('Notifications refusées : autorise ENE10 dans les Réglages de l’iPhone, rubrique Notifications.');
  const { key } = await relay('/key');
  const reg = await navigator.serviceWorker.ready;
  await (await reg.pushManager.getSubscription())?.unsubscribe();
  await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: Uint8Array.from(atob(key.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0)) });
  S.settings.pushOn = true;
  await sync();
}

const ICON = {
  eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7z"/><circle cx="12" cy="12" r="3"/>',
  eyeoff: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7zM4 4l16 16"/>',
  home: '<path d="M4 11l8-7 8 7v8a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z"/>',
  today: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M19.1 4.9l-1.4 1.4M6.3 17.7l-1.4 1.4"/>',
  plan: '<rect x="3" y="5" width="18" height="16" rx="4"/><path d="M8 3v4M16 3v4M3 10h18"/>',
  budget: '<rect x="3" y="6" width="18" height="14" rx="4"/><path d="M3 10h18M16 15h2"/>',
  notes: '<path d="M6 3h9l4 4v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zM8 12h8M8 16h5"/>',
  moon: '<path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/>',
  gear: '<path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/>'
};
const icon = k => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICON[k]}</svg>`;
const item = (act, id, title, sub, right = '', tone = '') => `<button class="item ${tone}" data-act="${act}" data-id="${esc(id)}"><i></i><span><b>${title}</b><small>${sub}</small></span><em>${right}</em></button>`;
const line = (label, sub, value) => `<div class="line"><span>${label}<small>${sub}</small></span><b>${value}</b></div>`;
const btn = (act, id, label, cls = '') => `<button class="${cls}" data-act="${act}" data-id="${esc(id)}">${label}</button>`;
const opt = (o, v) => Object.entries(o).map(([k, l]) => `<option value="${k}"${k === String(v ?? '') ? ' selected' : ''}>${l}</option>`).join('');
const field = (label, name, type, v, extra = '') => `<label>${label}<input name="${name}" type="${type}" value="${esc(v)}" ${extra}></label>`;
const select = (label, name, o, v) => `<label>${label}<select name="${name}">${opt(o, v)}</select></label>`;
const head = () => `<div class="month">${btn('month', -1, '‹')}<span>${fr(month + '-01', { month: 'long', year: 'numeric' })}</span>${btn('month', 1, '›')}</div>`;
const block = (title, body, action = '') => `<section><div class="title"><h2>${title}</h2>${action}</div>${body}</section>`;
const empty = t => `<p class="empty">${t}</p>`;
const TONE = { todo: 'sun',  rtt: 'violet', conge: 'green', maladie: 'coral', perso: 'sun', pro: 'blue', formation: 'blue', heures: 'cyan', astreinte: 'coral' };
const hrs = h => String(h).replace('.', ',') + ' h';
const eventItem = e => item('edit-events', e.id, esc(e.title || TYPES[e.type]) + (e.type === 'heures' ? ' : ' + esc(hrs(e.h)) : ''), esc([fr(e.date), e.start && e.start.replace(':', ' h '), TYPES[e.type]].filter(Boolean).join(', ')), '', TONE[e.type]);

function missingDays() {
  const out = [];
  for (let s = S.start; s <= today() && out.length < 400; s = L.addDays(s, 1)) if (S.paniers[s] === undefined && L.isWorkday(s, S.events)) out.push(s);
  return out;
}

const MEAL_EXEMPT = 21.40; /* part non soumise par repas, ligne 623 des bulletins 2026 */
const mealCount = m => Object.entries(S.paniers).filter(([d, v]) => d.startsWith(m) && (v === '66' || v === '11')).length;

const leftDays = () => L.leave(S.events, S.settings, today());
function leave() {
  const out = leftDays().map(x => `<div class="stat ${x.tone}"><b>${x.left}</b><span>${x.label} restants</span><progress max="${x.quota}" value="${Math.max(0, x.left)}"></progress></div>`).join('');
  return out ? `<div class="stats">${out}</div>` : '';
}

/* lundis des semaines d'astreinte commencées dans le mois, et leur montant estimé */
const astWeeks = m => [...new Set(L.expand(S.events.filter(e => e.type === 'astreinte'), L.addDays(m + '-01', -7), m + '-31').map(e => L.mondayOf(e.date)))].filter(d => d.startsWith(m));
function astValue(monday) {
  if (+S.settings.astreinte > 0) return +S.settings.astreinte;
  const c = careerAt(monday.slice(0, 7)) || careerAt(today().slice(0, 7));
  return c ? L.round2(L.astreinteHeures(monday) * (+c.th || c.base / 151.67)) : 0;
}
const astTotal = m => L.round2(astWeeks(m).reduce((a, d) => a + astValue(d), 0));
const careerAt = m => [...S.career].filter(c => c.base && c.date.slice(0, 7) <= m).sort((a, b) => b.date.localeCompare(a.date))[0];
function payBase(m) {
  const saved = S.pay.find(p => p.id === m);
  if (saved) return saved;
  const c = careerAt(m); if (!c) return null;
  const [y, mo] = m.split('-').map(Number), prev = L.iso(new Date(y, mo - 2, 1, 12)).slice(0, 7);
  const flagged = S.overtime.filter(o => o.paidMonth === m);
  const hsHours = flagged.length ? L.overtimeTotals(flagged).paid : L.overtimeTotals(S.overtime.filter(o => o.date.startsWith(prev))).done;
  const s = S.settings;
  return { id: m, base: c.base, hsRate: L.round2((+c.th || c.base / 151.67) * 1.5), hsHours, icfs: s.icfs, other: mealCount(prev) ? L.round2(mealCount(prev) * (+s.meal613 || 0)) : '', energy: s.energy, benefit: s.benefit, meals: mealCount(prev), refunds: mealCount(prev) ? L.round2(mealCount(prev) * MEAL_EXEMPT) : '', pas: s.pas, real: '' };
}
function payInputs(m) {
  const i = payBase(m); if (!i) return i;
  const [y, mo] = m.split('-').map(Number), prev = L.iso(new Date(y, mo - 2, 1, 12)).slice(0, 7);
  return { ...i, astreinte: i.astreinte ?? (astTotal(prev) || '') };
}
const isReal = i => !!i && +(i.realLines || {}).net > 0;
const computePay = i => Paie.compute(isReal(i) ? { ...i, astreinte: '' } : { ...i, grat: 0 });
const PAY_ROWS = [['Brut', 'gross'], ['Net social', 'netSocial'], ['Net imposable', 'taxable'], ['Impôt à la source', 'tax'], ['Net versé', 'net']];
const CODES = { 'CAMIEG': '8U1', 'CAMIEG solidarité': '8U2', 'Prévoyance': '86O', 'Couverture santé (CSM) famille': '8DZ', 'Vieillesse plafonnée': '8E0', 'Vieillesse déplafonnée': '8E1', 'Retraite complémentaire T1': '8G3', 'CEG T1': '8GA', 'Retraite supplémentaire': '8CG', 'CSG déductible (salaire)': '541', 'CSG déductible (100 %)': '540', 'CSG déductible (prévoyance)': '564', 'CSG non déductible (100 %)': '500', 'CSG non déductible (prévoyance)': '568', 'CSG non déductible (salaire)': '501', 'CRDS': '513', 'CRDS (prévoyance)': 'C17' };
const num = v => (+v || 0).toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const prev = m => { const [y, mo] = m.split('-').map(Number); return L.iso(new Date(y, mo - 2, 1, 12)).slice(0, 7); };
function slip(i, x) {
  const tr = (code, label, detail, minus, plus, cls = '') => `<tr class="${cls}"><td><small>${code}</small> ${label}${detail ? `<small class="d">${detail}</small>` : ''}</td><td>${minus === '' ? '' : num(minus)}</td><td>${plus === '' ? '' : num(plus)}</td></tr>`;
  const gain = (code, label, v, detail = '') => +v ? tr(code, label, detail, '', v) : '';
  const c = careerAt(month) || {};
  return `<section class="slip"><h2>${isReal(i) ? 'Mon bulletin recalculé' : 'Bulletin simulé'}</h2><p class="empty">${fr(month + '-01', { month: 'long', year: 'numeric' })}. Statut des IEG, GF ${esc(c.gf || '?')}, NR ${esc(c.nr || '?')}, échelon ${esc(c.echelon || '?')}, majoration résidentielle ${esc(c.mr || '?')} %, temps plein.</p>
    <table><thead><tr><th>Rubrique</th><th>Retenu</th><th>Payé</th></tr></thead><tbody>
    ${gain('001', 'Rémunération brute', i.base)}${gain('030', 'Gratification', i.grat)}${gain('612', 'ICFS province', i.icfs)}${gain('303', 'Heures sup 50 %', x.hs, `${+i.hsHours} h × ${num(i.hsRate)}`)}${gain('', 'Astreinte (estimation)', i.astreinte, `${astWeeks(prev(month)).length} semaine(s)`)}${gain('613', 'Frais de séjour soumis et autres', i.other)}${gain('058', 'Avantage énergie', i.energy)}${gain('060', 'Avantage en nature', i.benefit)}
    ${tr('MBR', 'Montant brut', '', '', x.gross, 'total')}
    ${x.lines.map(l => tr(CODES[l.label] || '', l.label, `${num(l.base)} × ${l.t} %`, l.amount, '')).join('')}
    ${gain('02S', 'Exonération heures sup', x.exo)}
    ${tr('MNS', 'Montant net social', '', '', x.netSocial, 'total')}
    ${gain('623', 'Frais de séjour non soumis', i.refunds, i.meals ? `${i.meals} repas × 21,40` : '')}
    ${+i.energy ? tr('768', 'Reprise avantage énergie', '', i.energy, '') : ''}
    ${tr('', 'Net à payer avant impôt', '', '', x.beforeTax, 'total')}
    ${tr('P60', 'Impôt à la source', `${num(x.taxable)} × ${+i.pas || 0} %`, x.tax, '')}
    ${tr('', 'Net à payer', '', '', x.net, 'total')}</tbody></table></section>`;
}
function payView() {
  const i = payInputs(month);
  if (!i) return `<section class="hero"><p>Votre paie</p><h3>Importez votre profil pour voir l’estimation.</h3>${btn('settings', '', 'Ouvrir les réglages', 'light')}</section>`;
  const x = computePay(i), real = i.realLines || {}, actual = isReal(i);
  const before = prev(month);
  const rtt = L.expand(S.events.filter(e => e.type === 'rtt'), before + '-01', before + '-31').filter(e => e.date.startsWith(before)).length;
  const compare = PAY_ROWS.filter(([, k]) => real[k] !== undefined && real[k] !== '').map(([label, k]) => line(label, `Simulé ${eur(x[k])}, écart ${eur(Paie.round(+real[k] - x[k]))}`, eur(+real[k]))).join('');
  return `<section class="hero"><p>${actual ? 'Net à payer' : 'Net estimé'}</p><div class="huge">${eur(x.net)}</div><p>Brut ${eur(x.gross)}</p><p class="fine">${actual ? 'Reprise de votre bulletin, gratification comprise.' : `Estimation, hors gratification. Taux de fin 2026${month.startsWith('2027') ? ', non vérifiés pour 2027' : ''}.`}</p>${btn('pay-edit', '', 'Ajuster le mois', 'light')}</section>
    ${x.overCeiling ? '<section class="notice">Au-dessus du plafond de la Sécurité sociale : calcul non fiable.</section>' : ''}
    ${actual ? '' : `<section><h2>Préparé avec ${fr(before + '-01', { month: 'long' })}</h2>${line('Repas PO et Aude', '', mealCount(before))}${line('Heures sup', '', String(+i.hsHours || 0).replace('.', ',') + ' h')}${line('Semaines d’astreinte', '', astWeeks(before).length)}${line('RTT', 'Payés normalement, sans effet sur le net', rtt)}</section>`}
    ${block('Mes bulletins', S.pay.filter(isReal).sort((a, b) => b.id.localeCompare(a.id)).map(p => item('gomonth', p.id, fr(p.id + '-01', { month: 'long', year: 'numeric' }), p.id === month ? 'Affiché' : 'Toucher pour afficher', eur(+p.realLines.net), 'green')).join('') || empty('Aucun bulletin : importez votre profil dans Réglages, Mon profil.'))}
    ${slip(actual ? { ...i, astreinte: '' } : { ...i, grat: '' }, x)}
    ${compare ? block('Mon vrai bulletin', compare) : ''}`;
}

function incomeOf(m) {
  const b = L.budget(S.money, m), entered = L.round2(b.actual.in + b.planned.in);
  if (entered) return { value: entered, pay: false };
  const i = payInputs(m);
  const value = i ? computePay(i).net : 0;
  /* un mois à venir n'a pas encore ses paniers : on part du salaire habituel */
  const usual = i && !isReal(i) && m > today().slice(0, 7) && !mealCount(prev(m)) ? usualNet() : 0;
  return { value: Math.max(value, usual), pay: !!i, usual: usual > value };
}
/* net du milieu de tes vrais bulletins, sans intéressement */
function usualNet() {
  const list = S.pay.filter(isReal).map(i => Paie.compute({ ...i, grat: 0, astreinte: '' }).net).sort((a, b) => a - b);
  return list.length ? list[Math.floor(list.length / 2)] : 0;
}
const saveRate = () => Math.min(80, Math.max(0, +S.settings.saveRate || 0));
function limitOf(cat, income, m = month) {
  const own = S.settings.limits[cat];
  if (own !== undefined && own !== '') return +own;
  const debit = L.round2(S.money.filter(x => x.kind === 'out' && x.rec && catOf(x) === cat && L.inMonth(x, m)).reduce((a, x) => a + L.share(x), 0) / 100);
  if (cat in PLAN) return planOf(income, m).parts[cat] + debit;
  return debit || Math.round(income * CATS[cat][1] / 100 * (100 - saveRate()) / 80);
}
/* paiements du mois dont le jour est connu (un 31 tombe le dernier jour des mois plus courts) */
function payDays(m) {
  const [y, n] = m.split('-').map(Number), len = new Date(y, n, 0).getDate();
  return S.money.filter(x => x.kind === 'out' && x.rec && !x.nodate && L.inMonth(x, m)).map(x => ({ x, date: m + '-' + String(Math.min(+x.date.slice(8), len)).padStart(2, '0') }));
}
/* ---- mes économies : une somme notée le 30 de chaque mois, puis le cumul ---- */
const monthName = m => fr(m + '-15', { month: 'long' });
const ofMonth = m => (/^[aeiouéà]/i.test(monthName(m)) ? 'd’' : 'de ') + monthName(m);
const savedIn = m => L.round2(S.money.filter(x => x.kind === 'save' && (x.rec || x.status !== 'planned') && L.inMonth(x, m)).reduce((a, x) => a + L.share(x), 0) / 100);
const noted = m => S.money.find(x => x.id === 'eco-' + m);
function ecoMonths() {
  const first = S.money.filter(x => x.kind === 'save').map(x => x.date.slice(0, 7)).sort()[0], now = today().slice(0, 7), out = [];
  if (!first) return out;
  let [y, m] = first.split('-').map(Number);
  for (let k = first; k <= now && out.length < 600; k = L.iso(new Date(y, m++, 1, 12)).slice(0, 7)) if (savedIn(k) || noted(k)) out.push({ k, v: savedIn(k) });
  return out.reverse();
}
function advisedSave(m) {
  const income = incomeOf(m).value, b = L.budget(S.money, m), out = b.actual.out + b.planned.out;
  return Math.max(0, Math.round(Math.min(income * saveRate() / 100, income - out)));
}
/* le 30 (et jusqu'au 5 du mois suivant tant que rien n'est noté), l'application pose la question */
function ecoAsk() {
  const t = today(), now = t.slice(0, 7), [y, m] = now.split('-').map(Number), prev = L.iso(new Date(y, m - 2, 1, 12)).slice(0, 7);
  const k = t >= L.ecoDay(now) ? now : +t.slice(8) <= 5 && prev >= S.start.slice(0, 7) ? prev : '';
  return k && !noted(k) ? `<section class="notice">Combien as-tu économisé en ${monthName(k)} ? ${btn('eco', k, 'Noter')}</section>` : '';
}
function savings() {
  const list = ecoMonths(), sum = xs => L.round2(xs.reduce((a, x) => a + x.v, 0)), e = noted(month), year = month.slice(0, 4);
  const amount = v => `<span data-k="sal">${eur(v)}</span>`;
  const years = [...new Set(list.map(x => x.k.slice(0, 4)))];
  const report = years.map(a => `<div class="yhead"><span>Année ${a}</span><b>${amount(sum(list.filter(x => x.k.startsWith(a))))}</b></div>${list.filter(x => x.k.startsWith(a)).map(x => `<button class="charge" data-act="eco" data-id="${x.k}"><span class="cap">${monthName(x.k)}</span><b>${amount(x.v)}</b></button>`).join('')}`).join('');
  return `<section class="savings"><div class="title"><h2>Mes économies</h2></div>
    <div class="totals"><div><span>En ${year}</span><b>${amount(sum(list.filter(x => x.k.startsWith(year))))}</b></div><div><span>Depuis le début</span><b>${amount(sum(list))}</b></div></div>
    ${line('Conseillé ' + 'pour ' + monthName(month), 'Ce que tu peux essayer de mettre de côté', amount(advisedSave(month)))}
    ${e ? line('Noté ' + 'en ' + monthName(month), '', amount(+e.amount)) : ''}
    ${month <= today().slice(0, 7) ? btn('eco', month, e ? 'Modifier la somme' : 'Noter ce que j’ai économisé', e ? 'wide' : 'wide main') : ''}
    </section>${list.length ? fold('Bilan par mois', '', report) : ''}`;
}
function ecoForm(m) {
  const e = noted(m);
  dialog(`<h2>Économies ${ofMonth(m)}</h2><form novalidate data-kind="eco" data-id="${m}">${field('Somme mise de côté (€)', 'amount', 'text', e ? e.amount : '', 'inputmode="decimal" autocomplete="off"')}<p class="empty">Conseillé ce mois-là : <span data-k="sal">${eur(advisedSave(m))}</span>.</p><div class="actions"><button type="button" data-act="close">Annuler</button><button class="main">Enregistrer</button></div></form>`);
}

/* ---- ce qu'il ne faut pas laisser passer ---- */
const dayMonth = d => fr(d, { day: 'numeric', month: 'long' });
function leaveAlerts() {
  const t = today(), limit = { cp: 90, rtt: 14 };
  return leftDays().filter(x => x.left > 0 && L.addDays(x.end, -limit[x.key]) <= t).map(x => `<section class="notice">${x.key === 'cp' ? `${x.left} jour(s) de congés` : `${x.left} RTT`} à poser avant le ${dayMonth(x.end)} ${btn('tab', 'plan', 'Planning')}</section>`).join('');
}
function backupAlert() {
  const since = S.backupAt || S.start, late = L.addDays(since, 30) <= today();
  return late ? `<section class="notice">${S.backupAt ? 'Dernière sauvegarde le ' + dayMonth(S.backupAt) : 'Aucune sauvegarde'} ${btn('backup', '', 'Sauvegarder')}</section>` : '';
}

/* ---- carnet d'expérience ---- */
let xq = '', prepType = 'technique';
const xpList = () => {
  const q = xq.toLocaleLowerCase('fr');
  return [...(S.carnet || [])].filter(x => `${x.title} ${x.fait} ${x.probleme} ${x.solution}`.toLocaleLowerCase('fr').includes(q)).sort((a, b) => b.date.localeCompare(a.date))
    .map(x => `<section class="note">${item('xp', x.id, esc(x.title), esc([fr(x.date, { day: 'numeric', month: 'long', year: 'numeric' }), x.probleme || x.fait].filter(Boolean).join(', ').slice(0, 110)), '', 'sun')}</section>`).join('') || empty(q ? 'Aucune intervention ne contient ce mot.' : 'Tes interventions arrivent ici.');
};
const carnetView = () => `${btn('xp', '', '+ Noter une intervention', 'wide main')}
  <input class="search" type="search" placeholder="Chercher : disjoncteur, alarme…" aria-label="Chercher dans le carnet" value="${esc(xq)}" data-input="xq">
  <div id="xlist">${xpList()}</div>${(S.carnet || []).length ? btn('xbilan', '', 'Bilan de l’année pour l’entretien', 'wide') : ''}
  <p class="empty">Pour dicter, touche le micro du clavier. N’écris ni codes, ni accès, ni schémas.</p>`;
function xpForm(id) {
  const x = (S.carnet || []).find(e => e.id === id) || { date: today() };
  const zone = (label, name) => `<label>${label}<textarea name="${name}" rows="3">${esc(x[name] || '')}</textarea></label>`;
  dialog(`<h2>${x.id ? 'Intervention' : 'Nouvelle intervention'}</h2><form novalidate data-kind="xp" data-id="${esc(x.id || '')}">${field('Titre', 'title', 'text', x.title || '', 'placeholder="Défaut sur un départ HTA"')}${field('Date', 'date', 'date', x.date)}${zone('Ce que j’ai fait', 'fait')}${zone('Le problème', 'probleme')}${zone('La solution', 'solution')}<div class="actions"><button type="button" data-act="close">Annuler</button><button class="main">Enregistrer</button></div>${x.id ? btn('xdel', x.id, 'Supprimer', 'danger') : ''}</form>`);
}
function xpReport() {
  const y = today().slice(0, 4), list = (S.carnet || []).filter(x => x.date.startsWith(y)).sort((a, b) => a.date.localeCompare(b.date));
  if (!list.length) return toast('Aucune intervention notée cette année.');
  const text = `Mon bilan ${y} : ${list.length} intervention(s)\n\n` + list.map(x => [`${dayMonth(x.date)} : ${x.title}`, x.fait && 'Fait : ' + x.fait, x.probleme && 'Problème : ' + x.probleme, x.solution && 'Solution : ' + x.solution].filter(Boolean).join('\n')).join('\n\n');
  share(`bilan-${y}.txt`, 'text/plain', '\ufeff' + text);
}

/* ---- préparer une intervention : listes de départ, à adapter ---- */
const PREP = { technique: 'Visite technique', exploit: 'Visite d’exploitation', depannage: 'Dépannage' };
const BASE_PREP = ['Casque avec écran facial', 'Gants isolants vérifiés', 'Chaussures de sécurité', 'Vêtements de travail adaptés', 'Titre d’habilitation', 'Téléphone chargé', 'Consignes et ordre de travail'];
const PREP_MORE = {
  technique: ['Fiche de visite technique', 'Multimètre', 'Lampe', 'Outillage isolé', 'Appareil photo'],
  exploit: ['Fiche de visite d’exploitation', 'Lampe', 'Clés d’accès', 'De quoi relever les compteurs de manœuvres'],
  depannage: ['Vérificateur d’absence de tension (VAT)', 'Multimètre', 'Outillage isolé', 'Lampe frontale', 'Schémas à jour sur place']
};
const prepItems = k => S.listes?.[k] || [...BASE_PREP, ...PREP_MORE[k]].map(text => ({ text, done: false }));
function prepEdit(change) { const list = prepItems(prepType).map(x => ({ ...x })); change(list); S.listes = { ...S.listes, [prepType]: list }; return commit(); }
function prepView() {
  const list = prepItems(prepType), n = list.filter(x => x.done).length;
  return `<div class="filters">${Object.entries(PREP).map(([k, l]) => btn('ptype', k, l, prepType === k ? 'on' : '')).join('')}</div>
  <section><div class="title"><h2>${PREP[prepType]}</h2><b>${n} sur ${list.length}</b></div>${list.map((x, i) => `<div class="prow"><button class="pchk" data-act="ptick" data-id="${i}" aria-pressed="${!!x.done}"><i></i><span>${esc(x.text)}</span></button><button class="prm" data-act="prm" data-id="${i}" aria-label="Retirer ${esc(x.text)}">✕</button></div>`).join('')}
  <form class="quickadd" data-kind="prep" novalidate><input name="text" aria-label="Ajouter à la liste" placeholder="Ajouter quelque chose" autocomplete="off"><button class="main" aria-label="Ajouter">+</button></form></section>
  ${btn('preset', '', 'Tout décocher', 'wide')}<p class="empty">Liste de départ à adapter : suis toujours les consignes de ton employeur.</p>`;
}

/* ---- planning d'équipe Excel : seule ma ligne devient des tâches ---- */
async function importPlanning(files) {
  const name = (S.settings.planName || '').trim();
  if (!name) return toast('Écris d’abord ton nom comme dans le planning.');
  const read = [], problems = [];
  for (const file of files) {
    try { const d = await Planning.read(file, name); d ? read.push(d) : problems.push(`${file.name} : « ${name} » introuvable`); }
    catch (e) { problems.push(`${file.name} : ${e.message}`); }
  }
  let tasks = 0, from = '', to = '';
  for (const d of read.sort((a, b) => a[0].date.localeCompare(b[0].date))) {
    const first = d[0].date, last = d[d.length - 1].date;
    /* le nouveau fichier remplace ce qui venait du planning sur ses dates ; ce que j'ai saisi moi-même reste */
    S.events = S.events.filter(e => !(e.src === 'planning' && e.date >= first && e.date <= last));
    for (const day of d) for (const ev of Planning.events(day)) {
      if (L.ABSENCES.includes(ev.type) && S.events.some(x => L.ABSENCES.includes(x.type) && L.occurrences(x, ev.date, ev.date).length)) continue;
      S.events.push(ev); tasks++;
    }
    from = !from || first < from ? first : from; to = last > to ? last : to;
  }
  if (read.length) { S.planAt = today(); await commit(); }
  const day = x => fr(x, { day: 'numeric', month: 'long', year: 'numeric' });
  dialog(`<h2>${read.length ? 'Planning importé' : 'Rien n’a été importé'}</h2>${read.length ? `<p>${tasks} élément(s) du ${day(from)} au ${day(to)}.</p>` : ''}${problems.map(p => `<p class="empty">${esc(p)}</p>`).join('')}<button class="wide main" data-act="close">Fermer</button>`);
}

/* section repliée : le total reste visible, le détail s'ouvre au toucher */
const fold = (title, amount, body) => `<details class="fold"><summary><h2>${title}</h2><b>${amount}</b></summary>${body}</details>`;
function comingMonths() {
  const next = [0, 1, 2, 3, 4, 5].map(n => { const [y, m] = month.split('-').map(Number), k = L.iso(new Date(y, m - 1 + n, 1, 12)).slice(0, 7), q = planOf(incomeOf(k).value, k); return { k, q }; }).filter(x => x.q.income);
  return next.length ? fold('Les mois à venir', '', `${next.map(x => line(fr(x.k + '-15', { month: 'long', year: 'numeric' }), `Économie conseillée <span data-k="sal">${eur(x.q.save)}</span>`, `<span data-k="sal">${eur(L.round2(x.q.income - x.q.fixed))}</span>`)).join('')}<p class="empty">À droite : ce qui reste après les prélèvements.</p>`) : '';
}
const catOf = x => CATS[x.cat] ? x.cat : 'autre';
const spentOn = (cat, m, except) => L.round2(S.money.filter(x => x.kind === 'out' && x.id !== except && catOf(x) === cat && L.inMonth(x, m)).reduce((a, x) => a + L.share(x), 0) / 100);
/* message orange si la dépense saisie dépasse le budget du poste ou met le mois dans le rouge */
function warning(data, id) {
  if (data.kind !== 'out' || !(+data.amount > 0) || !data.date) return '';
  const m = data.date.slice(0, 7), income = incomeOf(m).value; if (!income) return '';
  const mine = L.share(data) / 100, cat = catOf(data), max = limitOf(cat, income, m), total = L.round2(spentOn(cat, m, id) + mine);
  const b = L.budget(S.money.filter(x => x.id !== id), m), left = L.round2(income - b.actual.out - b.planned.out - b.actual.save - b.planned.save - mine);
  if (left < 0) return `Attention, dépense pas recommandée : vous seriez dans le rouge de ${eur(-left)}.`;
  if (total > max) return `Attention, dépense pas recommandée : ${CATS[cat][0]} dépasserait le budget de ${eur(L.round2(total - max))}.`;
  return '';
}
function advice(income, out, saved) {
  const minSave = L.round2(income * saveRate() / 100), maxOut = L.round2(income - minSave), room = L.round2(maxOut - out);
  const current = month === today().slice(0, 7), now = new Date(), days = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate() - now.getDate() + 1;
  const gauge = (label, value, goal, text, bad) => `<div class="gauge ${bad ? 'bad' : ''}"><div><span>${label}</span><b>${eur(value)} <small>/ <span data-k="sal">${eur(goal)}</span></small></b></div><progress max="${goal || 1}" value="${Math.max(0, Math.min(value, goal))}"></progress><small data-k="sal">${text}</small></div>`;
  /* les budgets à surveiller en grand ; les charges qui tombent toutes seules à part */
  const debit = k => S.money.some(x => x.kind === 'out' && x.rec && catOf(x) === k && L.inMonth(x, month));
  const own = k => S.settings.limits[k] !== undefined && S.settings.limits[k] !== '';
  const euro = n => eur(Math.round(n)).replace(/,00(?=\s*€)/, '');
  const tiles = [], fixed = [];
  for (const [k, [name]] of Object.entries(CATS)) {
    const spent = spentOn(k, month), max = limitOf(k, income, month), over = spent > max;
    if (debit(k) && !(k in PLAN)) { fixed.push([k, name, spent, over]); continue; }
    if (!(k in PLAN) && !spent && !own(k)) continue;
    tiles.push(`<button class="env ${over ? 'over' : ''}" data-act="new-exp" data-id="${k}"><b>${name}</b><strong data-k="sal">${euro(Math.abs(max - spent))}</strong><small>${over ? 'au-dessus' : 'disponible'}</small><progress max="${max || 1}" value="${Math.min(spent, max)}"></progress><em>${euro(spent)} sur <span data-k="sal">${euro(max)}</span></em></button>`);
  }
  const fixedTotal = L.round2(fixed.reduce((a, x) => a + x[2], 0));
  return `<section><div class="title"><h2>Mes budgets</h2></div><div class="envs">${tiles.join('')}</div><p class="empty">Touchez une case pour noter une dépense.</p></section>
    <section><div class="title"><h2>Ce mois-ci</h2></div>
    ${gauge('Dépenses maximum', out, maxOut, room < 0 ? `Attention : ${eur(-room)} au-dessus` : current ? `Il reste ${eur(room)}, soit ${eur(L.round2(room / days))} par jour` : `Marge : ${eur(room)}`, room < 0)}
    </section>
    ${fixed.length ? fold('Charges fixes', eur(fixedTotal), fixed.map(([k, name, spent, over]) => `<button class="charge" data-act="new-exp" data-id="${k}"><span>${name}${over ? ' (au-dessus)' : ''}</span><b>${eur(spent)}</b></button>`).join('')) : ''}`;
}

/* tous les prélèvements (dépenses mensuelles) du mois, dans l'ordre des dates */
function debits(income) {
  const rows = S.money.filter(x => x.kind === 'out' && x.rec && L.inMonth(x, month)).sort((a, b) => a.date.slice(8).localeCompare(b.date.slice(8)));
  const total = xs => L.round2(xs.reduce((a, x) => a + L.share(x), 0) / 100);
  const all = total(rows), now = today(), current = month === now.slice(0, 7);
  const next = current ? rows.filter(x => x.date.slice(8) >= now.slice(8)) : [];
  const body = rows.map(x => item('edit-money', x.id, esc(x.label || CATS[catOf(x)][0]), `${x.nodate ? 'Jour à préciser' : `Le ${+x.date.slice(8)} du mois`}${+x.share !== 100 && x.share !== '' && x.share !== undefined ? `, ma part ${esc(x.share)} %` : ''}`, eur(L.share(x) / 100), 'coral')).join('');
  return block('Prélèvements du mois', rows.length ? `${body}<div class="sum">${line('Total des prélèvements', `${rows.length} par mois, soit ${eur(L.round2(all * 12))} par an`, eur(all))}${current ? line('Encore à passer ce mois', `${next.length} à venir`, eur(total(next))) : ''}${income ? line('Reste après prélèvements', 'Pour les courses, les sorties et l’épargne', `<span data-k="sal">${eur(L.round2(income - all))}</span>`) : ''}</div>` : empty('Ajoutez votre loyer, vos abonnements et assurances : ils reviennent chaque mois tout seuls.'), btn('new-debit', '', '+ Ajouter', 'add'));
}

/* une fiche par jour ouvré depuis le début du suivi */
function ficheDuJour() {
  if (!L.isWorkday(today(), S.events)) return null;
  let n = 0;
  for (let d = S.start; d < today() && n < 5000; d = L.addDays(d, 1)) if (L.isWorkday(d, S.events)) n++;
  return n % FICHES.length;
}
const ficheItem = i => item('fiche', i, FICHES[i].titre, (S.lues || []).includes(i) ? 'Lue' : 'À lire', '', (S.lues || []).includes(i) ? 'green' : 'blue');
const CATF = [['transfo', 'Transfo', [1, 2, 3, 4, 5, 6, 7]], ['disj', 'Disjoncteurs', [8, 9, 10, 20, 21]], ['prot', 'Protections', [11, 15, 16, 17, 18]], ['neutre', 'Neutre', [12, 13, 14]], ['poste', 'Poste', [0, 19, 22, 23, 24, 25]]];
const plain = t => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
function ficheList() {
  const q = plain(fq.trim());
  const out = CATF.filter(([k]) => !fcat || k === fcat).map(([, name, ids]) => {
    const found = ids.filter(i => FICHES[i] && (!q || plain(FICHES[i].titre + ' ' + FICHES[i].parties.flat().join(' ')).includes(q)));
    return found.length ? block(name, found.map(ficheItem).join(''), `<span class="count">${found.length}</span>`) : '';
  }).join('');
  return out || empty('Aucune fiche avec ces mots.');
}
function openFiche(i) {
  const f = FICHES[i];
  dialog(`<article><p class="empty">Fiche ${i + 1} sur ${FICHES.length}</p><h2>${f.titre}</h2>${f.parties.map(([t, x], n) => `<details class="part"${n ? '' : ' open'}><summary>${t}</summary><p>${x}</p></details>`).join('')}<p class="retenir">${f.retenir}</p><details class="part"><summary>${f.question}</summary><p>${f.reponse}</p></details><p class="empty">${f.source}</p></article><button class="main wide" data-act="lue" data-id="${i}">J’ai lu</button><button class="wide" data-act="close">Fermer</button>`);
  $('#dlg').scrollTop = 0;
}

/* scène de l'accueil : un poste source */
const SCENE = `<svg class="scene" viewBox="0 0 360 150" preserveAspectRatio="xMaxYMax meet" aria-hidden="true" fill="none" stroke-linecap="round" stroke-linejoin="round">
  <circle cx="304" cy="40" r="17" fill="#97c11f"/><circle cx="304" cy="40" r="28" fill="#97c11f" opacity=".18"/>
  <path d="M0 136c60-26 118-6 178-14s112-30 182-12v40H0z" fill="#fff" opacity=".08"/>
  <path d="M-4 66C40 92 92 92 134 62M186 62c38 30 86 32 122 14M134 80c-44 30-92 30-138 8" stroke="#fff" stroke-width="1.2" opacity=".45"/>
  <g stroke="#fff" stroke-width="2.2" opacity=".9"><path d="M140 140l16-92h8l16 92M145 112l30 0M149 90h22M153 68h14M145 112l26-22M175 112l-26-22M149 90l18-22M171 90l-18-22M132 62h56M140 80h40M160 34v14"/></g>
  <g fill="#fff" opacity=".95"><rect x="226" y="106" width="56" height="34" rx="4"/><path d="M235 106V92M254 106V88M273 106V92" stroke="#fff" stroke-width="4"/><circle cx="235" cy="90" r="3.5"/><circle cx="254" cy="86" r="3.5"/><circle cx="273" cy="90" r="3.5"/></g>
  <path d="M236 114v18M245 114v18M254 114v18M263 114v18M272 114v18" stroke="#1423dc" stroke-width="3"/>
  <path d="M296 140v-30h34v30M304 120h6M316 120h6" stroke="#fff" stroke-width="2.2" opacity=".75"/><path d="M0 140h360" stroke="#fff" stroke-width="2" opacity=".55"/></svg>`;
/* chaque somme en euros est entourée d'un repère, pour pouvoir la flouter */
const SUM = /[-−+]?\s?\d[\d\s.,]*\s?€/g;
function markSums(root) {
  const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT), found = [];
  for (let n; (n = walk.nextNode());) if (n.nodeValue.includes('€') && !n.parentElement.closest('.money, option, script, style, textarea')) found.push(n);
  for (const node of found) {
    const text = node.nodeValue, parts = document.createDocumentFragment(), kind = node.parentElement.closest('[data-k]')?.dataset.k || 'exp';
    let at = 0;
    for (const m of text.matchAll(SUM)) {
      const span = document.createElement('span'); span.className = 'money ' + kind; span.textContent = m[0];
      parts.append(text.slice(at, m.index), span); at = m.index + m[0].length;
    }
    if (!at) continue;
    parts.append(text.slice(at)); node.replaceWith(parts);
  }
}
new MutationObserver(() => { for (const el of [$('#view'), $('#dlg'), $('#msg')]) if (el) markSums(el); }).observe(document.body, { childList: true, subtree: true, characterData: true });
const quickAdd = () => `<form class="quickadd" data-kind="rapide" novalidate><input name="phrase" enterkeyhint="done" autocomplete="off" aria-label="Ajouter en une phrase" placeholder="Dentiste mardi 14h, rappel la veille"><button class="main" aria-label="Ajouter">+</button></form>`;
/* choses à faire : en retard, aujourd'hui et les 7 prochains jours */
const todos = () => L.expand(S.events.filter(e => e.type === 'todo'), L.addDays(today(), -30), L.addDays(today(), 7)).filter(e => !(e.doneDates || []).includes(e.date));
const todoItem = e => `<div class="prow"><button class="pchk" data-act="done" data-id="${esc(e.id)}|${e.date}" aria-label="Marquer comme fait"></button>${item('edit-events', e.id, esc(e.title || 'À faire'), esc([e.date === today() ? 'Aujourd’hui' : fr(e.date), e.start && e.start.replace(':', ' h '), e.date < today() ? 'en retard' : ''].filter(Boolean).join(', ')), '', e.date < today() ? 'coral' : 'sun')}</div>`;
const views = {
  home() {
    const t = today(), m = t.slice(0, 7), hour = new Date().getHours();
    const b = L.budget(S.money, m), sum = k => L.round2(b.actual[k] + b.planned[k]), left = L.round2(incomeOf(m).value - sum('out') - sum('save'));
    const next = L.expand(S.events.filter(e => !L.ABSENCES.includes(e.type) && e.type !== 'astreinte'), t, L.addDays(t, 60))[0];
    const [y, mo] = m.split('-').map(Number);
    const months = [-2, -1, 0].map(n => L.iso(new Date(y, mo - 1 + n, 1, 12)).slice(0, 7)).map(x => { const i = payInputs(x); return { x, net: i ? computePay(i).net : 0 }; });
    const now = months[2].net, top = Math.max(1, ...months.map(x => x.net));
    const bars = now ? `<svg class="bars" viewBox="0 0 96 64" aria-hidden="true">${months.map((x, k) => { const h = Math.max(6, Math.round(46 * x.net / top)); return `<rect x="${6 + k * 31}" y="${48 - h}" width="22" height="${h}" rx="7" class="${k === 2 ? 'on' : ''}"/><text x="${17 + k * 31}" y="62">${fr(x.x + '-15', { month: 'narrow' })}</text>`; }).join('')}</svg>` : '';
    const monday = L.mondayOf(t);
    const week = [0, 1, 2, 3, 4].map(n => L.addDays(monday, n)).map(d => `<i class="p${S.paniers[d] ?? 'x'} ${d === t ? 'now' : ''}"><em>${fr(d, { weekday: 'narrow' })}</em></i>`).join('');
    const p = S.paniers[t], f = ficheDuJour(), read = (S.lues || []).length;
    const chips = leftDays().map(x => `<span class="chip ${x.tone}">${x.left} ${x.tone === 'green' ? 'congés' : 'RTT'}</span>`).join('');
    const go = (id, cls, label, body) => `<button class="tile3 ${cls}" data-act="tab" data-id="${id}" aria-label="${label}">${body}</button>`;
    const head = (ic, label) => `<span class="cap3"><span class="pico">${icon(ic)}</span>${label}</span>`;
    return `<div class="home3">
      <section class="sky">${SCENE}<p class="cap">${fr(t, { weekday: 'long', day: 'numeric', month: 'long' })}</p><h2>${hour >= 18 || hour < 5 ? 'Bonsoir' : 'Bonjour'}</h2></section>
      ${ecoAsk()}${leaveAlerts()}${backupAlert()}
      ${quickAdd()}
      ${go('budget', 'pay wide', 'Budget', `${head('budget', 'Budget de ' + fr(m + '-15', { month: 'long' }))}<span class="figure" data-k="sal">${now ? eur(now) : 'Profil à importer'}</span><span class="sub3">Il reste <span data-k="sal">${eur(left)}</span></span>${bars ? `<span data-k="sal">${bars}</span>` : ''}`)}
      ${go('today', 'day', 'Jour', `${head('today', 'Jour')}<span class="big3">${p === undefined ? 'Repas à noter' : p === '0' ? 'Pas de repas' : p === '66' ? 'PO' : 'Aude'}</span><span class="week3">${week}</span><span class="sub3">${hrs(L.overtimeTotals(S.overtime.filter(x => x.date.startsWith(m))).done)} sup ce mois</span>`)}
      ${go('plan', 'cal', 'Planning', `${head('plan', 'Planning')}${next ? `<span class="leaf"><b>${+next.date.slice(8)}</b><em>${fr(next.date, { month: 'short' })}</em></span><span class="sub3 clip">${esc(next.title || TYPES[next.type])}</span>` : '<span class="big3">Rien de prévu</span>'}<span class="chips">${chips}</span>`)}
      ${go('notes', 'read wide', 'Fiches', `${head('notes', f === null ? 'Fiches' : 'La fiche du jour')}<span class="big3 clip">${f === null ? 'Repos aujourd’hui' : FICHES[f].titre}</span><span class="meter"><progress max="${FICHES.length}" value="${read}"></progress><small>${read} sur ${FICHES.length} lues</small></span>`)}
    </div>`;
  },
  today() {
    const t = today(), now = new Date().toTimeString().slice(0, 5), p = S.paniers[day];
    const miss = missingDays().filter(d => d !== day), workday = L.isWorkday(t, S.events);
    const monday = L.addDays(day, -((new Date(day + 'T12:00').getDay() + 6) % 7));
    const week = [0, 1, 2, 3, 4, 5, 6].map(n => L.addDays(monday, n)).map(d => `<button data-act="pick" data-id="${d}" class="${d === day ? 'sel' : ''} ${d === t ? 'now' : ''} p${S.paniers[d] ?? 'x'}" aria-label="${fr(d)}"><span>${fr(d, { weekday: 'narrow' })}</span><b>${+d.slice(8)}</b><i></i></button>`).join('');
    const choice = (v, big, small) => `<button data-act="panier" data-id="${v}" class="c${v} ${p === v ? 'on' : ''}" aria-pressed="${p === v}"><b>${big}</b><small>${small}</small></button>`;
    let alerts = '';
    if (workday && now >= S.settings.hoursTime && !S.overtime.some(x => x.date === t) && S.settings.hoursAck !== t) alerts = `<section class="notice">Des heures sup aujourd’hui ? <span>${btn('edit-overtime', '', 'Oui')} ${btn('ack', t, 'Non')}</span></section>`;
    const m = day.slice(0, 7), n66 = Object.entries(S.paniers).filter(([d, v]) => d.startsWith(m) && v === '66').length, n11 = mealCount(m) - n66;
    const soon = L.expand(S.events, t, L.addDays(t, 7)).slice(0, 5);
    return `<section class="hero"><div class="weeknav">${btn('pick', L.addDays(day, -7), '‹')}<span>${fr(day, { weekday: 'long', day: 'numeric', month: 'long' })}</span>${btn('pick', L.addDays(day, 7), '›')}</div>
      <div class="week">${week}</div>
      <h3>${p === undefined ? 'Quel repas pour ce jour ?' : p === '0' ? 'Pas de repas ce jour' : 'Repas noté : ' + (p === '66' ? 'PO' : 'Aude')}</h3>
      <div class="choices">${choice('66', 'PO', `<span data-k="sal">${eur(+S.settings.p66 || 0)}</span>`)}${choice('11', 'Aude', `<span data-k="sal">${eur(+S.settings.p11 || 0)}</span>`)}${choice('0', 'Aucun', 'pas de repas')}</div></section>
      ${alerts}
      ${(list => list.length ? block(day === t ? 'Mon travail aujourd’hui' : 'Ce jour-là', list.map(eventItem).join('')) : '')(L.expand(S.events, day, day).filter(e => e.type !== 'todo'))}
      ${ficheDuJour() === null ? '' : block('Ma fiche du jour', ficheItem(ficheDuJour()))}
      ${miss.length ? `<section class="notice">${miss.length} jour(s) à compléter ${btn('pick', miss[miss.length - 1], 'Compléter')}</section>` : ''}
      <div class="stats"><div class="stat sun"><b>${n66 + n11}</b><span>repas ce mois</span><small>${n66} PO, ${n11} Aude</small></div>
      <div class="stat blue"><b>${L.overtimeTotals(S.overtime.filter(x => x.date.startsWith(m))).done.toLocaleString('fr-FR')} h</b><span>sup ce mois</span></div></div>
      ${block('Heures sup', [...S.overtime].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 3).map(x => item('edit-overtime', x.id, `${String(x.h).replace('.', ',')} h`, fr(x.date), '', 'blue')).join('') || empty('Notez vos heures dès que vous les faites.'), btn('edit-overtime', '', '+ Ajouter', 'add'))}
      ${block('À faire', todos().map(todoItem).join('') || empty('Rien à faire. Dis-le en une phrase ci-dessous.'))}${quickAdd()}
      ${block('Cette semaine', soon.filter(e => e.type !== 'todo').map(eventItem).join('') || empty('Rien de prévu.'), btn('edit-events', '', '+ Ajouter', 'add'))}`;
  },
  plan() {
    const [y, m] = month.split('-').map(Number), len = new Date(y, m, 0).getDate(), first = (new Date(y, m - 1, 1).getDay() + 6) % 7;
    const list = L.expand(S.events, month + '-01', month + '-' + String(len).padStart(2, '0')), h = L.holidays(y), pays = payDays(month);
    let cells = [...'LMMJVSD'].map(x => `<span>${x}</span>`).join('') + '<span></span>'.repeat(first);
    for (let i = 1; i <= len; i++) {
      const s = month + '-' + String(i).padStart(2, '0'), ev = list.filter(e => e.date === s), abs = ev.find(e => L.ABSENCES.includes(e.type));
      const off = ev.filter(e => e.type === 'heures').reduce((a, e) => a + (+e.h || 0), 0);
      const mark = abs ? `<em>${{ rtt: 'RTT', conge: 'CP', maladie: 'Mal' }[abs.type]}</em>` : off ? `<em>−${esc(hrs(off))}</em>` : h[s] ? '<em>Férié</em>' : ev.slice(0, 3).map(e => `<i class="${TONE[e.type]}"></i>`).join('');
      const we = (first + i - 1) % 7 > 4;
      cells += `<button data-act="sel" data-id="${s}" aria-label="${fr(s)}" class="${we ? 'we' : ''} ${h[s] ? 'hol' : ''} ${abs ? 'abs ' + TONE[abs.type] : ''} ${s === today() ? 'now' : ''} ${s === sel ? 'sel' : ''}">${i}<small>${mark}</small>${pays.some(p => p.date === s) ? '<span class="euro" aria-label="paiement">€</span>' : ''}</button>`;
    }
    const dayList = list.filter(e => e.date === sel), clashes = [y, y + 1].flatMap(a => L.fridayClashes(S.events, a)).filter(c => c.date >= today()), conf = L.conflicts(list);
    const quick = (type, label) => { const on = dayList.some(e => e.type === type); return `<button data-act="abs" data-id="${type}" class="${TONE[type]} ${on ? 'on' : ''}" aria-pressed="${on}">${label}</button>`; };
    const next = L.expand(S.events, today(), L.addDays(today(), 60)).filter(e => !L.ABSENCES.includes(e.type)).slice(0, 5);
    return `${leaveAlerts()}${quickAdd()}<section class="calcard">${head()}<div class="cal">${cells}</div>${pays.length ? '<p class="legend"><span class="euro">€</span> jour de paiement</p>' : ''}</section>
      <section id="daycard"><div class="title"><h2 class="cap">${fr(sel, { weekday: 'long', day: 'numeric', month: 'long' })}</h2></div>${h[sel] ? `<p class="empty">${h[sel]}</p>` : ''}
      ${dayList.map(eventItem).join('')}
      ${pays.filter(p => p.date === sel).map(({ x }) => item('edit-money', x.id, esc(x.label || CATS[catOf(x)][0]), 'Paiement du jour', eur(L.share(x) / 100), 'coral')).join('')}
      ${dayList.length || pays.some(p => p.date === sel) ? '' : empty('Rien de prévu ce jour.')}
      <div class="quick">${quick('conge', 'Congé')}${quick('rtt', 'RTT')}${quick('maladie', 'Maladie')}</div>
      <button class="wide ${astWeeks(L.mondayOf(sel).slice(0, 7)).includes(L.mondayOf(sel)) ? 'main' : ''}" data-act="astreinte" data-k="sal">${astWeeks(L.mondayOf(sel).slice(0, 7)).includes(L.mondayOf(sel)) ? `Semaine d’astreinte, environ ${eur(astValue(L.mondayOf(sel)))}` : 'Je suis d’astreinte cette semaine'}</button>
      ${btn('new-off', sel, 'Poser des heures', 'wide')}
      ${btn('new-ev', sel, '+ Rendez-vous ou formation', 'wide add')}</section>
      ${clashes.map(c => `<section class="notice">Vendredi férié sur un RTT : ${fr(c.date, { day: 'numeric', month: 'long', year: 'numeric' })}, ${c.name}</section>`).join('')}
      ${conf.map(([a, b]) => `<section class="notice">Conflit le ${fr(a.date)} : ${esc(a.title || TYPES[a.type])} et ${esc(b.title || TYPES[b.type])}</section>`).join('')}
      ${leave()}${next.length ? block('À venir', next.map(eventItem).join('')) : ''}
      ${btn('ics', '', 'Tout mettre dans le Calendrier de l’iPhone', 'wide')}
      <section><div class="title"><h2>Mon planning Excel</h2></div>
      <label>Ton nom comme dans le planning<input type="text" data-change="planname" value="${esc(S.settings.planName || '')}" placeholder="Prénom Nom" autocomplete="off" autocapitalize="words"></label>
      <label class="wide filebtn">Importer un ou plusieurs plannings (.xlsx)<input type="file" data-change="planning" accept=".xlsx" multiple></label>
      ${S.planAt ? empty(`Dernier import : ${fr(S.planAt)}.`) : empty('Seule ta ligne est lue. Le fichier reste sur ton téléphone.')}</section>`;
  },
  budget() {
    const toggle = `<div class="toggle three">${[['budget', 'Résumé'], ['fixes', 'Prélèvements'], ['paie', 'Paie']].map(([k, l]) => btn('sub', k, l, sub === k ? 'on' : '')).join('')}</div>`;
    if (sub === 'paie') return toggle + head() + `<div data-k="sal">${payView()}</div>`;
    const b = L.budget(S.money, month), list = S.money.filter(x => L.inMonth(x, month));
    const sum = k => L.round2(b.actual[k] + b.planned[k]), out = sum('out'), saved = sum('save'), entered = sum('in');
    const income = incomeOf(month).value;
    if (sub === 'fixes') return toggle + head() + debits(income);
    const left = L.round2(income - out - saved);
    return toggle + head() + ecoAsk() + `<section class="hero"><p>Il vous reste</p><div class="huge" data-k="sal">${eur(left)}</div>${entered ? '' : income ? `<p class="fine">Calculé avec votre ${incomeOf(month).usual ? 'salaire habituel' : 'paie estimée'}.</p>` : '<p class="fine">Ajoutez votre revenu pour commencer.</p>'}
      <div class="trio">${[['Revenus', income], ['Dépenses', out], ['Épargne', saved]].map(([n, v]) => `<div${n === 'Revenus' ? ' data-k="sal"' : ''}><span>${n}</span><b>${eur(v)}</b></div>`).join('')}</div></section>
      ${savings()}
      ${income ? advice(income, out, saved) + comingMonths() : ''}
      ${block('Autres opérations', list.filter(x => !(x.kind === 'out' && x.rec)).map(x => item('edit-money', x.id, esc(x.label || CATS[catOf(x)][0]), [x.rec ? 'Chaque mois' : fr(x.date), x.status === 'planned' && !x.rec ? 'prévu' : '', x.share !== '' && +x.share !== 100 ? `ma part ${esc(x.share)} %` : ''].filter(Boolean).join(', '), `<span${x.kind === 'in' ? ' data-k="sal"' : ''}>${(x.kind === 'in' ? '+ ' : '− ') + eur(L.share(x) / 100)}</span>`, { in: 'green', out: 'coral', save: 'violet' }[x.kind])).join('') || empty('Ajoutez un revenu ou une dépense.'), btn('edit-money', '', '+ Ajouter', 'add'))}
      ${block('Objectifs', S.goals.map(g => item('edit-goals', g.id, esc(g.label), `<progress max="${+g.target}" value="${+g.saved || 0}"></progress>`, `${eur(+g.saved || 0)} / ${eur(+g.target)}`, 'violet')).join('') || empty('Fixez un objectif d’épargne.'), btn('edit-goals', '', '+ Ajouter', 'add'))}`;
  },
  notes() {
    const toggle = `<div class="toggle">${[['fiche', 'Fiches'], ['notes', 'Mes notes']].map(([k, l]) => btn('ntab', k, l, noteTab === k ? 'on' : '')).join('')}</div>`;
    if (noteTab === 'fiche' && !shelf) {
      const i = ficheDuJour(), door = (id, title, hint, tone) => `<button class="shelf ${tone}" data-act="shelf" data-id="${id}"><span class="pico">${icon('notes')}</span><span><b>${title}</b><small>${hint}</small></span></button>`;
      return toggle + door('appr', 'Apprentissage', `${FICHES.length} fiches, ${(S.lues || []).length} lues`, 'blue') + Object.entries(DOSSIERS).map(([k, n]) => { const c = S.modeles.filter(m => dossierOf(m) === k).length; return door(k, n, c ? c + ' document(s)' : 'Fiches à remplir', 'green'); }).join('')
        + `<label class="upload">+ Importer mes fiches (zip, Word ou Excel)<input type="file" data-change="modele" accept=".zip,.docx,.xlsx" multiple hidden></label>`
        + door('carnet', 'Carnet d’expérience', (S.carnet || []).length ? S.carnet.length + ' intervention(s)' : 'Ce que j’ai appris sur le terrain', 'sun') + door('prep', 'Préparer une intervention', 'EPI, outillage, documents', 'violet')
        + block('Fiche du jour', i === null ? empty('Pas de fiche aujourd’hui : jour non travaillé.') : ficheItem(i));
    }
    const back = `<button class="back" data-act="shelf" data-id="">‹ Mes dossiers</button>`;
    if (noteTab === 'fiche' && shelf === 'carnet') return toggle + back + carnetView();
    if (noteTab === 'fiche' && shelf === 'prep') return toggle + back + prepView();
    if (noteTab === 'fiche' && DOSSIERS[shelf]) return toggle + back + visitList();
    if (noteTab === 'fiche' && shelf.startsWith('v:')) return visitForm(shelf.slice(2));
    if (noteTab === 'fiche') {
      const i = ficheDuJour(), h = (S.settings.ficheTime || '07:40').replace(':', ' h ');
      return toggle + back + `<input class="search" type="search" placeholder="Chercher : Buchholz, PWH, RPN…" aria-label="Chercher dans les fiches" value="${esc(fq)}" data-input="fq">
        <div class="filters">${[['', 'Toutes'], ...CATF].map(([k, n]) => btn('fcat', k, n, fcat === k ? 'on' : '')).join('')}</div>
        ${block('Fiche du jour', i === null ? empty('Pas de fiche aujourd’hui : jour non travaillé.') : ficheItem(i))}
        <div id="flist">${ficheList()}</div>
        ${block(`Rappel à ${h}`, empty(`${(S.lues || []).length} fiches lues sur ${FICHES.length}.`) + `<button class="wide" data-act="spage" data-id="rappels">Régler les notifications</button>`)}`;
    }
    return toggle + `<input class="search" type="search" placeholder="Rechercher" aria-label="Rechercher" value="${esc(query)}" data-input="q">
      <div class="chips"><label><input type="checkbox" data-change="fav"${favOnly ? ' checked' : ''}> Favoris</label>${btn('edit-notes', '', '+ Nouvelle note', 'add')}</div><div id="list">${noteList()}</div>`;
  }
};
function noteList() {
  const q = query.toLocaleLowerCase('fr');
  return S.notes.filter(n => (!favOnly || n.fav) && `${n.title} ${n.text} ${n.folder}`.toLocaleLowerCase('fr').includes(q)).sort((a, b) => b.at - a.at)
    .map(n => `<section class="note">${item('edit-notes', n.id, (n.fav ? '★ ' : '') + esc(n.title), esc([n.folder, n.text].filter(Boolean).join(', ').slice(0, 120)), '', 'sun')}${n.file ? btn('open', n.file, 'Ouvrir ' + esc(n.fileName), 'add') : ''}</section>`).join('') || empty('Vos notes, photos et PDF arrivent ici.');
}

/* visites de poste */
const forms = new Map();
const DOSSIERS = { visite: 'Visite de poste', transfo: 'Transformateurs', htb: 'Disjoncteurs HTB', hta: 'Disjoncteurs HTA', cc: 'Contrôle-commande', gradins: 'Gradins' };
const dossierOf = m => m?.dossier || 'visite';
/* fiche quelconque : un bloc par ligne, une saisie par case, un bouton par case à cocher */
function blankItem(it, cells) {
  let group = 0; /* OK / NOK / NC d'une même réponse : un seul à la fois */
  return `<div class="check"><p>${esc(it.label)}</p><div class="blanks">${it.blanks.map(b => {
    const short = b.name.split(' : ').pop(), answer = /^(ok|nok|ko|nc|oui|non)$/i.test(short);
    if (/^(ok|oui)$/i.test(short)) group++;
    const g = answer ? ` data-group="${group}"` : '';
    const v = cells[b.key] || '', mark = `<button class="mark" data-act="vmark" data-id="${b.key}"${g} aria-pressed="${!!v && (b.type === 'check' || v === 'X')}">${b.type === 'check' ? esc(b.name.replace(/^conforme : /i, '') || '✕') : '✕'}</button>`;
    return b.type === 'check' ? mark : `<span class="blank">${b.name ? `<small>${esc(b.name)}</small>` : ''}<input data-v="cell" data-key="${b.key}" value="${esc(v)}" autocomplete="off" aria-label="${esc(it.label + ' ' + b.name)}">${mark}</span>`;
  }).join('')}</div></div>`;
}
const visitName = v => { const m = S.modeles.find(x => x.id === v.model); return v.title || m?.name || 'Visite'; };
function visitList() {
  const here = S.modeles.filter(m => dossierOf(m) === shelf), ids = new Set(here.map(m => m.id));
  const models = here.map(m => `<div class="model"><span><b>${esc(m.name)}</b></span><button class="main" data-act="vnew" data-id="${m.id}">Remplir</button><button data-act="mdel" data-id="${m.id}" aria-label="Retirer ce document">×</button></div>`).join('');
  const visits = S.visites.filter(v => ids.has(v.model)).sort((a, b) => b.at - a.at).map(v => `<div class="model"><button class="open" data-act="shelf" data-id="v:${v.id}"><b>${esc(visitName(v))}</b><small>${fr(v.date)}, ${Object.keys(v.values.rows).length + Object.values(v.values.cells || {}).filter(Boolean).length} saisie(s)</small></button><button data-act="vdel" data-id="${v.id}" aria-label="Supprimer la visite">×</button></div>`).join('');
  return (visits ? block('En cours et remplies', visits) : '')
    + block('Documents vierges', (models || empty('Importe tes documents Word (.docx) ou Excel (.xlsx) depuis l’app Fichiers.')) + `<label class="upload">+ Importer des documents<input type="file" data-change="modele" accept=".zip,.docx,.xlsx" multiple hidden></label>`);
}
function visitForm(id) {
  const v = S.visites.find(x => x.id === id), home = dossierOf(S.modeles.find(m => m.id === v?.model)), back = `<button class="back" data-act="shelf" data-id="${home}">‹ ${DOSSIERS[home]}</button>`;
  if (!v) return back;
  const form = forms.get(v.model);
  if (!form) {
    req(store('files').get(S.modeles.find(m => m.id === v.model)?.file)).then(Formulaire.read).then(f => { forms.set(v.model, f); if (shelf === 'v:' + id) render(); }).catch(() => toast('Document introuvable : importe-le de nouveau.'));
    return back + empty('Ouverture du document…');
  }
  const rows = v.values.rows, area = (key, text) => `<textarea rows="2" data-v="comment" data-key="${key}" aria-label="Commentaire" placeholder="Commentaire"${text ? '' : ' hidden'}>${esc(text || '')}</textarea>`;
  const item = it => {
    const r = rows[it.key] || {};
    if (it.value) return `<div class="check"><p>${esc(it.label)}</p><input data-v="value" data-key="${it.key}" inputmode="decimal" value="${esc(r.value || '')}" aria-label="${esc(it.label)}" placeholder="Valeur ${esc(it.unit)}"></div>`;
    return `<div class="check"><p>${esc(it.label)}</p><div class="boxes">${Visite.BOXES.map(b => `<button class="b${b}" data-act="vbox" data-id="${it.key}|${b}" aria-pressed="${r.box === b}">${b}</button>`).join('')}<button class="note" data-act="vnote" data-id="${it.key}" aria-label="Commenter">✎</button></div>${area(it.key, r.comment)}</div>`;
  };
  const cells = v.values.cells || {}, done1 = i => i.blanks ? i.blanks.some(b => cells[b.key]) : rows[i.key]?.box || rows[i.key]?.value;
  const sections = form.sections.map((s, n) => { const done = s.items.filter(done1).length;
    return `<details class="sect" data-n="${n}"${v.openSection === n ? ' open' : ''}><summary><b>${esc(s.title)}</b><em>${done}/${s.items.length}</em></summary>${s.items.map(it => it.blanks ? blankItem(it, v.values.cells || {}) : item(it)).join('')}</details>`; }).join('');
  return back + `<h2 class="vtitle">${esc(visitName(v))}</h2>`
    + (form.kind !== 'visite' ? '' : block('En-tête', form.fields.map(f => `<label>${esc(f.label)}<input data-v="field" data-key="${f.key}" value="${esc(v.values.fields[f.key] || '')}"></label>`).join('') || empty('Aucun champ d’en-tête.')))
    + sections
    + (form.kind === 'xlsx' ? '' : block('Observations', `<textarea rows="4" data-v="notes" aria-label="Observations" placeholder="Remarques générales">${esc(v.values.notes || '')}</textarea>`))
    + `<button class="main wide" data-act="vexport" data-id="${v.id}">Enregistrer en ${form.kind === 'xlsx' ? 'Excel' : 'Word'}</button>`;
}
let visitTimer, visitFile;
const saveSoon = () => { clearTimeout(visitTimer); visitTimer = setTimeout(save, 400); };
const openVisit = () => S.visites.find(x => 'v:' + x.id === shelf);
document.addEventListener('input', e => {
  const t = e.target, kind = t.dataset.v, v = kind && openVisit();
  if (!v) return;
  if (kind === 'cell') (v.values.cells ||= {})[t.dataset.key] = t.value;
  else if (kind === 'notes') v.values.notes = t.value;
  else if (kind === 'field') {
    v.values.fields[t.dataset.key] = t.value;
    const poste = forms.get(v.model).fields.find(f => /poste/i.test(f.label));
    if (poste?.key === t.dataset.key) { v.title = t.value; $('.vtitle').textContent = visitName(v); }
  } else (v.values.rows[t.dataset.key] ||= {})[kind] = t.value;
  saveSoon();
});
document.addEventListener('toggle', e => { const v = e.target.classList?.contains('sect') && openVisit(); if (v && e.target.open) { v.openSection = +e.target.dataset.n; saveSoon(); } }, true);
async function visitAction(act, id, b) {
  if (act === 'vnew') { const v = { id: uid(), model: id, title: '', date: today(), at: Date.now(), values: { fields: {}, rows: {}, cells: {}, notes: '' } }; S.visites.push(v); await save(); shelf = 'v:' + v.id; render(); scrollTo(0, 0); }
  if (act === 'vbox') {
    const v = openVisit(), [key, box] = id.split('|'), r = v.values.rows[key] ||= {};
    r.box = r.box === box ? '' : box;
    b.parentElement.querySelectorAll('[class^=b]').forEach(x => x.setAttribute('aria-pressed', x === b && !!r.box));
    if (box === 'PB' && r.box) b.parentElement.nextElementSibling.hidden = false;
    const s = b.closest('details'); s.querySelector('em').textContent = [...s.querySelectorAll('.check')].filter(c => c.querySelector('[aria-pressed=true]') || c.querySelector('input')?.value).length + '/' + s.querySelectorAll('.check').length;
    saveSoon();
  }
  if (act === 'vmark') {
    const v = openVisit(), cells = v.values.cells ||= {}, input = b.parentElement.querySelector(`input[data-key="${id}"]`), on = b.getAttribute('aria-pressed') !== 'true';
    if (on && b.dataset.group) for (const x of b.parentElement.querySelectorAll(`[data-group="${b.dataset.group}"]`)) { cells[x.dataset.id] = ''; x.setAttribute('aria-pressed', 'false'); }
    cells[id] = on ? 'X' : ''; b.setAttribute('aria-pressed', on); if (input) input.value = cells[id];
    saveSoon();
  }
  if (act === 'vnote') { const a = b.parentElement.nextElementSibling; a.hidden = false; a.focus(); }
  if (act === 'vexport') {
    const v = S.visites.find(x => x.id === id), m = S.modeles.find(x => x.id === v.model);
    try {
      const source = await req(store('files').get(m.file)), form = forms.get(v.model) || await Formulaire.read(source), blob = await Formulaire.produce(source, v.values, form.kind);
      visitFile = { blob, name: `${m.name} - ${v.title || 'poste'} - ${v.date}`.replace(/[^\p{L}\p{N} ._-]+/gu, ' ').trim() + (form.kind === 'xlsx' ? '.xlsx' : '.docx') };
      dialog(`<h2>Document prêt</h2><p>${esc(visitFile.name)}</p><button class="main wide" data-act="vshare">Enregistrer le fichier</button><p class="empty">Choisis « Enregistrer dans Fichiers », ou envoie-le par mail.</p><button class="wide" data-act="close">Fermer</button>`);
    } catch (e) { toast('Impossible de créer le document : ' + e.message); }
  }
  if (act === 'vshare') share(visitFile.name, visitFile.blob.type, visitFile.blob);
  if ((act === 'vdel' || act === 'mdel') && b.dataset.sure !== '1') { b.dataset.sure = '1'; b.textContent = 'Sûr ?'; return; }
  if (act === 'vdel') { S.visites = S.visites.filter(x => x.id !== id); await commit('Visite supprimée.'); }
  if (act === 'mdel') {
    if (S.visites.some(v => v.model === id)) return toast('Supprime d’abord les visites de ce document.');
    const m = S.modeles.find(x => x.id === id); await done2(m.file); S.modeles = S.modeles.filter(x => x.id !== id); forms.delete(id); await commit('Document retiré.');
  }
}
const done2 = async key => { const s = store('files', 'readwrite'); s.delete(key); await done(s); };
/* rangement automatique : d'abord le nom du dossier dans le zip, sinon le nom du fichier */
function guessDossier(folder, name, fallback) {
  const known = { transfo: 'transfo', htb: 'htb', hta: 'hta', cc: 'cc', gradins: 'gradins', visite: 'visite' }[folder.toLowerCase()];
  if (known) return known;
  const rules = [[/gradin/i, 'gradins'], [/visite/i, 'visite'], [/sous.?tranche|contr[oô]le.?commande/i, 'cc'], [/htb1?\b.*(fvh|sf6)|disj.*htb/i, 'htb'], [/disj.*hta|disjoncteur/i, 'hta'], [/transfo|r[ée]gleur|a[ée]ro/i, 'transfo']];
  return rules.find(([r]) => r.test(name))?.[1] || fallback;
}
/* un zip est ouvert sur le téléphone : on en sort les documents avec leur dossier */
async function unpack(files) {
  const out = [];
  for (const file of files) {
    if (!/\.zip$/i.test(file.name)) { out.push({ file, folder: '' }); continue; }
    for (const e of Visite.unzip(new Uint8Array(await file.arrayBuffer()))) {
      const path = e.name.split('/'), name = path.pop();
      if (!/\.(docx|xlsx)$/i.test(name) || /^[._~]/.test(name) || path.includes('__MACOSX')) continue;
      out.push({ file: new File([await Visite.inflate(e)], name), folder: path.pop() || '' });
    }
  }
  return out;
}
async function importModel(files) {
  const fallback = DOSSIERS[shelf] ? shelf : 'visite', problems = [];
  let added = 0, known = 0, list = [];
  try { list = await unpack(files); } catch (e) { problems.push('Zip illisible.'); }
  if (list.length > 3) toast(`Import de ${list.length} documents…`);
  for (const { file, folder } of list) {
    try {
      const name = file.name.replace(/\.(docx|xlsx)$/i, '').replace(/^[0-9a-f]{8}-/, '').replace(/^\d+[ _]*-[ _]*/, '').replace(/^PS-F[. _]MAINT-/i, '').replace(/[_]+/g, ' ').replace(/version finale/i, '').replace(/[ -]+$/, '').trim();
      const dossier = guessDossier(folder, file.name, fallback);
      if (S.modeles.some(m => m.name === name && dossierOf(m) === dossier)) { known++; continue; }
      const form = await Formulaire.read(file), key = uid(), s = store('files', 'readwrite');
      s.put(file, key); await done(s);
      const model = { id: uid(), name, file: key, dossier };
      S.modeles.push(model); forms.set(model.id, form); added++;
    } catch (e) { problems.push(`${file.name} : ${e.message || 'illisible'}`); }
  }
  const summary = `${added} document(s) importé(s)${known ? `, ${known} déjà là` : ''}.`;
  await commit(problems.length ? '' : summary);
  if (problems.length) dialog(`<h2>${summary}</h2>${problems.map(p => `<p class="empty">${esc(p)}</p>`).join('')}<button class="wide main" data-act="close">Fermer</button>`);
}
const APP_VERSION = 29;
/* va rechercher les fichiers en ligne sans toucher aux données ni à l'abonnement aux notifications */
async function updateApp(b) {
  b.disabled = true; b.textContent = 'Recherche…';
  try {
    const sw = await (await fetch('sw.js?' + Date.now(), { cache: 'no-store' })).text();
    const version = sw.match(/VERSION = '([^']+)'/)[1], files = JSON.parse(sw.match(/FILES = (\[[^\]]*\])/)[1].replace(/'/g, '"'));
    await (await caches.open(version)).addAll(files.map(f => new Request(f, { cache: 'reload' })));
    await (await navigator.serviceWorker.getRegistration())?.update();
    for (const n of await caches.keys()) if (n !== version && n !== 'ene10-agenda') await caches.delete(n);
    location.reload();
  } catch (e) { b.disabled = false; b.textContent = 'Mettre à jour l’application'; toast('Mise à jour impossible : vérifie le réseau.'); }
}
let shown;
function render() {
  if (S.settings.theme) document.documentElement.dataset.theme = S.settings.theme; else delete document.documentElement.dataset.theme;
  $('#title').textContent = tab === 'today' && day === today() ? 'Aujourd’hui' : tab === 'today' ? 'Ma journée' : TABS[tab];
  $('#gear').innerHTML = icon('gear');
  const s = S.settings, root = document.documentElement.classList;
  root.toggle('hide-sal', !!s.hideSal); root.toggle('hide-exp', !!s.hideExp); root.toggle('hide-all', !!s.hideAll);
  $('#eye').innerHTML = icon(s.hideAll ? 'eyeoff' : 'eye');
  $('#eye').setAttribute('aria-label', s.hideAll ? 'Afficher les sommes' : 'Flouter toutes les sommes');
  $('#eye').setAttribute('aria-pressed', !!s.hideAll);
  const black = S.settings.theme === 'dark';
  $('#theme').innerHTML = icon(black ? 'today' : 'moon');
  $('#theme').setAttribute('aria-label', black ? 'Passer en thème blanc' : 'Passer en thème nuit');
  $('#view').innerHTML = views[tab]();
  document.body.dataset.tab = tab;
  if (tab === 'home' && shown !== 'home') $('.home3').classList.add('enter');
  shown = tab;
  $('#nav').innerHTML = Object.entries(TABS).map(([k, v]) => `<button data-act="tab" data-id="${k}" class="${k === tab ? 'on' : ''}">${icon(k)}<span>${k === 'today' ? 'Jour' : v}</span></button>`).join('');
}

/* formulaires */
const FORMS = {
  pay: ['Ajuster le mois', x => {
    const rows = list => list.map(([l, n, v]) => `<label class="row"><span>${l}</span><input name="${n}" type="number" step="any" inputmode="decimal" value="${esc(v)}"></label>`).join('');
    const group = (title, list) => `<fieldset><legend>${title}</legend>${rows(list.map(([l, n]) => [l, n, n.startsWith('real_') ? x.realLines?.[n.slice(5)] : x[n]]))}</fieldset>`;
    return group('Salaire (€)', [['Salaire de base', 'base'], ['Gratification', 'grat'], ['ICFS', 'icfs']]) + group('Heures sup', [['Heures payées', 'hsHours'], ['Taux majoré (€)', 'hsRate']])
      + group('Autres (€)', [['Autres bruts', 'other'], ['Énergie', 'energy'], ['Avantage en nature', 'benefit'], ['Frais non soumis', 'refunds']]) + group('Impôt', [['Taux (%)', 'pas']])
      + group('Mon vrai bulletin (€)', PAY_ROWS.map(([l, k]) => [l, 'real_' + k]));
  }],
  overtime: ['Heures sup', x => `<div class="stepper"><button type="button" data-act="step" data-id="-0.5" aria-label="Moins">−</button><label><input name="h" type="number" inputmode="decimal" min="0.25" step="0.25" value="${esc(x.h || 1)}" required aria-label="Nombre d’heures"> h</label><button type="button" data-act="step" data-id="0.5" aria-label="Plus">+</button></div>` + field('Jour', 'date', 'date', x.date || today(), 'required')],
  off: ['Poser des heures', x => `<div class="stepper"><button type="button" data-act="step" data-id="-0.5" aria-label="Moins">−</button><label><input name="h" type="number" inputmode="decimal" min="0.25" step="0.25" value="${esc(x.h || 1)}" required aria-label="Nombre d’heures"> h</label><button type="button" data-act="step" data-id="0.5" aria-label="Plus">+</button></div>` + field('Jour', 'date', 'date', x.date || today(), 'required') + field('À partir de (facultatif)', 'start', 'time', x.start) + field('Motif (facultatif)', 'title', 'text', x.title)],
  events: ['Planning', x => eventForm(x)],
  money: ['Opération', x => select('Type', 'kind', { out: 'Dépense', in: 'Revenu', save: 'Épargne' }, x.kind) + `<div id="catRow"${x.kind && x.kind !== 'out' ? ' hidden' : ''}>` + select('Poste', 'cat', Object.fromEntries(Object.entries(CATS).map(([k, v]) => [k, v[0]])), x.cat || (x.id ? 'autre' : 'courses')) + '</div>' + field('Montant (€)', 'amount', 'number', x.amount, 'min="0" step="0.01" inputmode="decimal" required') + '<p id="warn" class="warnbox" role="alert" hidden></p>' + field('Note (facultatif)', 'label', 'text', x.label) + '<label><input type="checkbox" name="rec"' + (x.rec ? ' checked' : '') + '> Tous les mois</label><details><summary>Plus d’options</summary><div class="two">' + field('Date', 'date', 'date', x.date || (month === today().slice(0, 7) ? today() : month + '-01'), 'required') + field('Ma part (%)', 'share', 'number', x.share ?? S.settings.myShare, 'min="0" max="100" step="0.01"') + select('État', 'status', { actual: 'Réalisé', planned: 'Prévu' }, x.status) + field('Dernier mois', 'end', 'month', x.end) + '</div></details>'],
  goals: ['Objectif', x => field('Nom', 'label', 'text', x.label, 'required') + field('Montant visé (€)', 'target', 'number', x.target, 'min="1" step="0.01" required') + field('Déjà épargné (€)', 'saved', 'number', x.saved, 'min="0" step="0.01"')],
  notes: ['Note', x => field('Titre', 'title', 'text', x.title, 'required') + field('Poste source ou sujet', 'folder', 'text', x.folder) + `<label>Texte (pour dicter, touchez le micro du clavier)<textarea name="text" rows="6">${esc(x.text)}</textarea></label><label>Photo ou PDF<input type="file" name="upload" accept="image/*,application/pdf"></label><label><input type="checkbox" name="fav"${x.fav ? ' checked' : ''}>Favori</label>`],
  career: ['Situation salariale', x => field('Date d’effet', 'date', 'date', x.date, 'required') + '<div class="two">' + field('NR', 'nr', 'text', x.nr) + field('GF', 'gf', 'text', x.gf) + field('Échelon', 'echelon', 'text', x.echelon) + field('Salaire de base mensuel (€)', 'base', 'number', x.base, 'step="0.01"') + field('Taux horaire (€)', 'th', 'number', x.th, 'step="0.01"') + field('Majoration résidentielle (%)', 'mr', 'number', x.mr, 'step="0.1"') + field('Temps de travail (%)', 'rate', 'number', x.rate, 'min="0" max="100"') + '</div>' + field('Commentaire', 'note', 'text', x.note)]
};
/* choix en pastilles */
const pills = (legend, name, type, list, on) => `<fieldset class="pills"><legend>${legend}</legend>${list.map(([v, t]) => `<label><input type="${type}" name="${name}" value="${v}"${on.includes(v) ? ' checked' : ''}><span>${t}</span></label>`).join('')}</fieldset>`;
const ALERTS = [['0', 'À l’heure'], ['15', '15 min'], ['60', '1 heure'], ['120', '2 heures'], ['1440', '1 jour'], ['10080', '1 semaine']];
const alertName = m => (ALERTS.find(a => a[0] === m) || [0, m % 1440 === 0 ? m / 1440 + ' jours' : m % 60 === 0 ? m / 60 + ' heures' : m + ' min'])[1];
const alertsOf = e => e.alerts || (L.ABSENCES.includes(e.type) ? [] : ['1440']);
function eventForm(x) {
  const type = x.type || 'perso', alerts = x.id || x.alerts ? alertsOf(x) : [type === 'todo' ? '0' : '1440'];
  const types = ['perso', 'pro', 'formation', 'todo', 'conge', 'rtt', 'maladie'].map(k => [k, TYPES[k].replace('Rendez-vous', 'RDV')]);
  const extra = alerts.filter(a => !ALERTS.some(b => b[0] === a)).map(a => [a, alertName(+a)]);
  return (x.understood ? `<p class="understood">${esc(x.understood)}</p>` : '') + pills('Quoi', 'type', 'radio', types, [type])
    + field('Titre', 'title', 'text', x.title, 'placeholder="Dentiste, rappeler le garage…"')
    + `<div class="two">${field('Jour', 'date', 'date', x.date || today(), 'required')}${field('Heure (facultatif)', 'start', 'time', x.start)}</div>`
    + `<div class="days">${[['0', 'Aujourd’hui'], ['1', 'Demain'], ['7', 'Dans 1 semaine']].map(([n, t]) => `<button type="button" data-act="inday" data-id="${n}">${t}</button>`).join('')}</div>`
    + pills('Me prévenir avant', 'alert', 'checkbox', [...ALERTS, ...extra], alerts)
    + pills('Répéter', 'repeat', 'radio', [['', 'Non'], ['d', 'Chaque jour'], ['wd', 'Lundi au vendredi'], ['w', 'Semaine'], ['2w', '2 semaines'], ['m', 'Mois'], ['y', 'An']], [x.repeat || ''])
    + `<details${x.end || x.stop || x.until ? ' open' : ''}><summary>Fin et durée</summary><div class="two">` + field('Dure jusqu’au', 'end', 'date', x.end) + field('Heure de fin', 'stop', 'time', x.stop) + field('Répéter jusqu’au', 'until', 'date', x.until) + '</div></details>';
}
/* ce qui empêche d'enregistrer est écrit sous le champ et au-dessus des boutons */
function fail(f, list) {
  f.querySelectorAll('.err, .errbox').forEach(e => e.remove());
  f.querySelectorAll('.bad-field').forEach(e => e.classList.remove('bad-field'));
  if (!list.length) return false;
  const lines = list.map(([name, why]) => {
    const el = f.elements[name], box = el?.closest?.('label') || el?.closest?.('fieldset');
    let title = name;
    if (box) {
      title = (box.querySelector('legend')?.textContent || [...box.childNodes].filter(n => n.nodeType === 3 || n.tagName === 'SPAN').map(n => n.textContent).join('') || el.getAttribute('aria-label') || name).trim();
      box.classList.add('bad-field'); box.insertAdjacentHTML('beforeend', `<small class="err">${esc(why)}</small>`);
      let d = box.closest('details'); if (d) d.open = true;
    }
    return `${title} : ${why}`;
  });
  const summary = `<div class="errbox" role="alert"><b>Impossible d’enregistrer</b>${lines.map(l => `<span>${esc(l)}</span>`).join('')}</div>`;
  const actions = f.querySelector('.actions') || f.querySelector('button.main');
  actions.insertAdjacentHTML('beforebegin', summary);
  f.querySelector('.bad-field')?.scrollIntoView({ block: 'center' });
  return true;
}
function problems(f) {
  return [...f.elements].filter(el => el.name && !el.validity.valid).map(el => {
    const v = el.validity;
    return [el.name, v.badInput ? 'saisie non reconnue' : v.valueMissing ? 'à remplir' : v.rangeUnderflow ? `le minimum est ${el.min}` : v.rangeOverflow ? `le maximum est ${el.max}` : v.stepMismatch ? 'trop de décimales ou pas non accepté' : 'valeur non acceptée'];
  });
}
document.addEventListener('input', e => { const box = e.target.closest?.('.bad-field'); if (box) { box.classList.remove('bad-field'); box.querySelector('.err')?.remove(); box.closest('form').querySelector('.errbox')?.remove(); } });
function dialog(html) { const d = $('#dlg'); d.innerHTML = html; if (!d.open) d.showModal(); if (/INPUT|SELECT|TEXTAREA/.test(document.activeElement?.tagName)) document.activeElement.blur(); }
function form(kind, item) {
  if (kind === 'events' && item.type === 'heures') kind = 'off';
  const [title, body] = FORMS[kind], list = kind === 'off' ? 'events' : kind;
  dialog(`<h2>${title}</h2><form novalidate data-kind="${kind}" data-id="${esc(item.id || '')}">${body(item)}<div class="actions"><button type="button" data-act="close">Annuler</button><button class="main">Enregistrer</button></div>${item.id && kind !== 'pay' ? `<button type="button" class="danger" data-act="del-${list}" data-id="${esc(item.id)}">Supprimer</button>` : ''}</form>`);
}
/* réglages : un menu, puis une page par sujet */
function settings(page) {
  const s = S.settings;
  const row = (k, ic, title, text) => `<button class="srow" data-act="spage" data-id="${k}"><span class="sic">${icon(ic)}</span><span><b>${title}</b><small>${text}</small></span><i>›</i></button>`;
  const group = (title, body) => `<fieldset><legend>${title}</legend>${body}</fieldset>`;
  const two = body => `<div class="two">${body}</div>`;
  const sheet = (title, body) => dialog(`<div class="shead">${btn('spage', '', '‹ Retour', 'back')}<h2>${title}</h2></div>${body}`);
  const formPage = (title, body) => sheet(title, `<form novalidate data-kind="settings">${body}<button class="main wide">Enregistrer</button></form>`);
  if (page === 'profil') return sheet('Mon profil', group('Fichier de profil', '<label>Importer mon profil<input type="file" data-change="profile" accept=".json,application/json"></label>')
    + group('Ma situation salariale', [...S.career].sort((a, b) => b.date.localeCompare(a.date)).map(c => item('edit-career', c.id, 'Depuis le ' + fr(c.date, { day: 'numeric', month: 'long', year: 'numeric' }), esc(`NR ${c.nr || '?'}, GF ${c.gf || '?'}, échelon ${c.echelon || '?'}`), '', 'blue')).join('') + btn('edit-career', '', '+ Ajouter', 'add')));
  if (page === 'rappels') return sheet('Notifications',
    `<form novalidate data-kind="push">` + group('Mon relais', field('Adresse', 'relayUrl', 'url', s.relayUrl, 'placeholder="https://ene10.ton-nom.workers.dev" autocapitalize="off" autocorrect="off" required') + field('Code secret', 'relayCode', 'password', s.relayCode, 'autocomplete="off" required'))
    + `<p class="state">${s.pushOn ? 'Notifications activées sur ce téléphone' + (s.pushSync ? ', à jour le ' + new Date(s.pushSync).toLocaleString('fr-FR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }) : '') : 'Notifications pas encore activées'}</p>`
    + `<button class="main wide">${s.pushOn ? 'Réactiver' : 'Activer les notifications'}</button></form>`
    + (s.pushOn ? btn('pushtest', '', 'Envoyer un essai', 'wide') + btn('pushoff', '', 'Désactiver', 'wide') : '')
    + `<form novalidate data-kind="settings">` + group('À quelle heure', two(field('Résumé de la journée', 'summaryTime', 'time', s.summaryTime) + field('Fiche à lire', 'ficheTime', 'time', s.ficheTime) + field('Repas', 'panierTime', 'time', s.panierTime, 'required') + field('Heures sup', 'hoursTime', 'time', s.hoursTime, 'required')) + `<label><input type="checkbox" name="pushHide" value="1"${s.pushHide ? ' checked' : ''}> Ne pas envoyer les titres au relais (seulement « RDV perso », « Formation »…)</label>`)
    + group('Suivi', field('Suivre les jours depuis le', 'start', 'date', S.start, 'required')) + `<button class="main wide">Enregistrer</button></form>`
    + group('Sans relais', `<p class="empty">Ajoute les rappels des 3 prochains mois dans le Calendrier de l’iPhone.</p>${btn('rappel', '', 'Passer par le Calendrier', 'wide')}`));
  if (page === 'travail') return formPage('Repas, congés et RTT', group('Repas', two(field('Repas PO (€)', 'p66', 'number', s.p66, 'step="0.01"') + field('Repas Aude (€)', 'p11', 'number', s.p11, 'step="0.01"') + field('Part soumise par repas (€)', 'meal613', 'number', s.meal613, 'step="0.01"')))
    + group('Astreinte', field('Montant réel par semaine (€)', 'astreinte', 'number', s.astreinte, 'step="0.01" placeholder="Calcul automatique"') + '<p class="empty">Vide : calcul selon la circulaire Pers. 530. Les heures d’intervention se notent en heures sup.</p>')
    + group('Congés', two(field('Jours par période', 'cpQuota', 'number', s.cpQuota) + field('Déjà pris', 'cpUsed', 'number', s.cpUsed, 'step="0.5"')))
    + group('RTT', two(field('Par cycle de 8 semaines', 'rttQuota', 'number', s.rttQuota) + field('Déjà pris sur ce cycle', 'rttUsed', 'number', s.rttUsed, 'step="0.5"')) + field('Premier jour d’un cycle', 'cycleStart', 'date', s.cycleStart)));
  if (page === 'budget') return formPage('Budget', group('Objectif', two(field('Épargne minimum (%)', 'saveRate', 'number', s.saveRate, 'min="0" max="80"') + field('Ma part des frais communs (%)', 'myShare', 'number', s.myShare, 'min="0" max="100"')))
    + group('Maximum par poste (€)', '<p class="empty">Laissez vide pour le calcul automatique.</p>' + two(Object.entries(CATS).map(([k, v]) => field(v[0], 'lim_' + k, 'number', s.limits[k], 'min="0" step="1" placeholder="Auto"')).join(''))));
  if (page === 'donnees') return sheet('Sauvegarde', group('Mettre à l’abri', `<p class="empty">Vos données restent sur cet appareil. Le fichier n’est pas chiffré.</p>${btn('backup', '', 'Sauvegarder', 'main wide')}${btn('csv', '', 'Exporter en CSV', 'wide')}`) + group('Récupérer', '<label>Restaurer une sauvegarde (remplace tout)<input type="file" data-change="restore" accept=".json,application/json"></label>'));
  const career = careerAt(today().slice(0, 7));
  const look = [['', 'today', 'Blanc'], ['dark', 'moon', 'Nuit']].map(([v, ic, l]) => `<button data-act="look" data-id="${v}" class="${(s.theme === 'dark') === (v === 'dark') ? 'on' : ''}">${icon(ic)}<span>${l}</span></button>`).join('');
  dialog(`<div class="shead"><h2>Réglages</h2>${btn('close', '', 'Fermer', 'back')}</div>
    <div class="look">${look}</div>
    <p class="version">Version ${APP_VERSION}</p><button class="wide" data-act="update">Mettre à jour l’application</button>
    <div class="slist masks">${[['hideSal', 'Flouter le salaire', 'Paie, revenus et reste'], ['hideExp', 'Flouter les dépenses', 'Dépenses, épargne et objectifs'], ['hideAll', 'Flouter toutes les sommes', 'Tout ce qui est en euros']].map(([k, t, d]) => `<button class="srow" data-act="mask" data-id="${k}" aria-pressed="${!!s[k]}"><span><b>${t}</b><small>${d}</small></span><i class="switch"></i></button>`).join('')}</div>
    <div class="slist">${row('profil', 'notes', 'Mon profil', career ? esc(`GF ${career.gf || '?'}, NR ${career.nr || '?'}`) : 'À importer')}
    ${row('rappels', 'today', 'Notifications', esc(s.pushOn ? `Activées, résumé ${s.summaryTime}, fiche ${s.ficheTime}` : 'À activer'))}
    ${row('travail', 'plan', 'Repas, congés et RTT', esc([s.cpQuota && s.cpQuota + ' congés', s.rttQuota && s.rttQuota + ' RTT par cycle'].filter(Boolean).join(', ') || 'Montants et compteurs'))}
    ${row('budget', 'budget', 'Budget', esc(`Épargne ${s.saveRate} %, ma part ${s.myShare} %`))}
    ${row('donnees', 'gear', 'Sauvegarde', 'Sauvegarder ou restaurer')}</div>`);
  $('#dlg').scrollTop = 0;
}

/* exports */
async function share(name, type, content) {
  const file = new File([content], name, { type });
  if (navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file] }); return true; } catch (e) { if (e.name !== 'AbortError') toast('Partage impossible.'); return false; } }
  const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  return true;
}
/* agenda : un événement par élément, avec répétition et rappels */
function vevent(e, stamp) {
  const txt = s => String(s).replace(/([\\;,])/g, '\\$1').replace(/\r?\n/g, '\\n'), d = s => s.replace(/-/g, ''), t = s => s.replace(':', '') + '00';
  const name = txt(e.title || TYPES[e.type]), last = e.end && e.end > e.date ? e.end : e.date;
  const rule = { d: 'FREQ=DAILY', wd: 'FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR', w: 'FREQ=WEEKLY', '2w': 'FREQ=WEEKLY;INTERVAL=2', m: 'FREQ=MONTHLY', y: 'FREQ=YEARLY' }[e.repeat];
  return ['BEGIN:VEVENT', `UID:${e.id}@ene10`, 'DTSTAMP:' + stamp,
    ...(e.start ? [`DTSTART:${d(e.date)}T${t(e.start)}`, `DTEND:${d(last)}T${t(e.stop && (e.stop > e.start || last > e.date) ? e.stop : e.start)}`] : [`DTSTART;VALUE=DATE:${d(e.date)}`, `DTEND;VALUE=DATE:${d(L.addDays(last, 1))}`]),
    ...(rule ? [`RRULE:${rule}${e.until ? `;UNTIL=${d(e.until)}${e.start ? 'T235959' : ''}` : ''}`] : []),
    'SUMMARY:' + name,
    ...alertsOf(e).flatMap(a => { const m = e.start ? -a : 480 - a; /* sans heure : calé sur 8 h */
      return ['BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + name, `TRIGGER:${m < 0 ? '-' : ''}PT${Math.abs(m)}M`, 'END:VALARM']; }),
    'END:VEVENT'];
}
const stampNow = () => new Date().toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z';
const vcal = lines => ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//ENE10//FR', ...lines, 'END:VCALENDAR'].join('\r\n');
/* l'iPhone n'ouvre pas Calendrier depuis le menu Partager : on lui sert une vraie adresse .ics, gardée sur l'appareil */
let agenda = '';
async function toCalendar(text, title) {
  agenda = text;
  let link = '';
  if (navigator.serviceWorker?.controller && window.caches) {
    await (await caches.open('ene10-agenda')).put('agenda.ics', new Response(text, { headers: { 'Content-Type': 'text/calendar; charset=utf-8' } }));
    link = `<a class="bigbtn" href="agenda.ics?${Date.now()}" data-act="opened">Ouvrir dans Calendrier</a><p class="empty">Sur l’iPhone, touche « Tout ajouter ». Les notifications viennent ensuite du Calendrier, même quand ENE10 est fermée.</p>`;
  }
  dialog(`<h2>${esc(title)}</h2>${link}<button class="wide ${link ? '' : 'main'}" data-act="sharecal">${link ? 'Ça ne s’ouvre pas : partager le fichier' : 'Partager le fichier agenda'}</button><button class="wide" data-act="close">Fermer</button>`);
}
const offerCalendar = (events, title) => toCalendar(vcal(events.flatMap(e => vevent(e, stampNow()))), title);
function ics() {
  const list = S.events.filter(e => L.occurrences(e, today(), L.addDays(today(), 365)).length);
  if (!list.length) return toast('Rien à exporter : ajoute d’abord un rendez-vous.');
  offerCalendar(list, `${list.length} élément(s) à ajouter`);
}
/* repas, heures sup et fiche : une notification par jour travaillé des 3 prochains mois */
function rappelFiches() {
  const stamp = stampNow(), ev = [], s = S.settings;
  const list = [['repas', s.panierTime || '15:30', 'ENE10 : note ton repas'], ['heures', s.hoursTime || '16:50', 'ENE10 : des heures sup aujourd’hui ?'], ['fiche', s.ficheTime || '07:40', 'ENE10 : ta fiche du jour']];
  for (let d = today(); d <= L.addDays(today(), 92); d = L.addDays(d, 1)) {
    if (L.isWorkday(d, S.events)) for (const [k, time, title] of list) ev.push(...vevent({ id: k + '-' + d, type: 'perso', title, date: d, start: time, alerts: ['0'] }, stamp));
  }
  toCalendar(vcal(ev), 'Rappels des 3 prochains mois');
}
const dataURL = blob => new Promise(ok => { const r = new FileReader(); r.onload = () => ok(r.result); r.readAsDataURL(blob); });
async function backup() {
  const files = {};
  for (const n of [...S.notes, ...S.modeles]) if (n.file) { const b = await req(store('files').get(n.file)); if (b) files[n.file] = await dataURL(b); }
  const sent = await share(`ene10-sauvegarde-${today()}.json`, 'application/json', JSON.stringify({ app: 'ene10', state: S, files }));
  if (sent) { S.backupAt = today(); await save(); render(); }
}
async function importProfile(file) {
  try {
    const d = JSON.parse(await file.text());
    if (!['ene10-profil', 'tramontane-profil'].includes(d.app)) throw 0;
    Object.assign(S.settings, d.settings);
    for (const key of ['career', 'pay', 'money']) { const add = d[key] || []; S[key] = [...S[key].filter(x => !add.some(y => y.id === x.id)), ...add]; }
    $('#dlg').close(); await commit('Profil importé.');
  } catch (e) { toast('Profil invalide.'); }
}
async function restore(file) {
  try {
    const d = JSON.parse(await file.text()), n = d.state;
    if (!['ene10', 'tramontane', 'repere'].includes(d.app) || n.v !== 1 || !['overtime', 'events', 'money', 'goals', 'notes', 'career'].every(k => Array.isArray(n[k])) || !n.paniers || !n.settings) throw 0;
    const blobs = [];
    for (const [id, url] of Object.entries(d.files || {})) {
      const [meta, b64] = url.split(',');
      blobs.push([id, new Blob([Uint8Array.from(atob(b64), c => c.charCodeAt(0))], { type: meta.slice(5).split(';')[0] })]);
    }
    const tx = db.transaction(['kv', 'files'], 'readwrite');
    tx.objectStore('files').clear(); blobs.forEach(([id, b]) => tx.objectStore('files').put(b, id)); tx.objectStore('kv').put(n, 'state');
    await done(tx.objectStore('kv')); S = upgrade(n); $('#dlg').close(); render(); toast('Sauvegarde restaurée.');
  } catch (e) { toast('Fichier invalide : rien n’a été modifié.'); }
}

document.addEventListener('click', async e => {
  const b = e.target.closest('button[data-act]'); if (!b) return;
  const { act, id } = b.dataset, [verb, list] = act.split('-');
  if (['vnew', 'vbox', 'vmark', 'vnote', 'vexport', 'vshare', 'vdel', 'mdel'].includes(act)) return visitAction(act, id, b);
  if (act === 'shelf') { shelf = id; render(); scrollTo(0, 0); }
  else if (act === 'tab') { shelf = ''; tab = id; if (id === 'home') day = today(); render(); scrollTo(0, 0); }
  else if (act === 'settings') settings();
  else if (act === 'spage') { settings(id); $('#dlg').scrollTop = 0; }
  else if (act === 'look') { S.settings.theme = id; commit().then(() => settings()); }
  else if (act === 'close') $('#dlg').close();
  else if (act === 'sub') { sub = id; render(); }
  else if (act === 'pay-edit') form('pay', payInputs(month));
  else if (act === 'panier') { if (S.paniers[day] === id) delete S.paniers[day]; else S.paniers[day] = id; navigator.vibrate?.(10); commit(); }
  else if (act === 'pick') { day = id; render(); scrollTo(0, 0); }
  else if (act === 'ack') { S.settings.hoursAck = id; commit(); }
  else if (act === 'month') { const [y, m] = month.split('-').map(Number); month = L.iso(new Date(y, m - 1 + +id, 1, 12)).slice(0, 7); sel = month === today().slice(0, 7) ? today() : month + '-01'; render(); }
  else if (act === 'sel') { sel = id; render(); $('#daycard')?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
  else if (act === 'astreinte') {
    const mon = L.mondayOf(sel), week = e => e.type === 'astreinte' && L.mondayOf(e.date) === mon;
    if (S.events.some(week)) S.events = S.events.filter(e => !week(e));
    else S.events.push({ id: uid(), type: 'astreinte', title: '', date: mon, end: L.addDays(mon, 6) });
    commit();
  }
  else if (act === 'gomonth') { month = id; render(); scrollTo(0, 0); }
  else if (act === 'go') { const [to, part] = id.split(':'); tab = to; if (part) sub = part; day = today(); month = today().slice(0, 7); render(); scrollTo(0, 0); }
  else if (act === 'mask') { S.settings[id] = !S.settings[id]; const top = $('#dlg').scrollTop; commit().then(() => { if ($('#dlg').open) { settings(); $('#dlg').scrollTop = top; } }); }
  else if (act === 'theme') { S.settings.theme = S.settings.theme === 'dark' ? '' : 'dark'; commit(); }
  else if (act === 'fcat') { fcat = id; render(); }
  else if (act === 'rappel') rappelFiches();
  else if (act === 'update') updateApp(b);
  else if (act === 'pushtest') subscription().then(sub => relay('/test', { sub })).then(() => toast('Essai envoyé : regarde tes notifications.'), e => toast(e.message));
  else if (act === 'pushoff') { S.settings.pushOn = false; subscription().then(sub => sub && relay('/sync', { sub, items: [] })).catch(() => {}).then(async () => { await save(); render(); settings('rappels'); }); }
  else if (act === 'ntab') { noteTab = id; render(); }
  else if (act === 'fiche') openFiche(+id);
  else if (act === 'lue') { S.lues = [...new Set([...(S.lues || []), +id])]; $('#dlg').close(); commit('Bien joué.'); }
  else if (act === 'new-ev') form('events', { date: id });
  else if (act === 'new-off') form('off', { date: id });
  else if (act === 'new-debit') form('money', { kind: 'out', cat: 'loyer', rec: true });
  else if (act === 'eco') ecoForm(id);
  else if (act === 'xp') xpForm(id);
  else if (act === 'xbilan') xpReport();
  else if (act === 'xdel') { if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = 'Confirmer ?'; return; } S.carnet = S.carnet.filter(x => x.id !== id); $('#dlg').close(); await commit('Supprimé.'); }
  else if (act === 'ptype') { prepType = id; render(); }
  else if (act === 'ptick') prepEdit(l => l[+id].done = !l[+id].done);
  else if (act === 'prm') { if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = 'Retirer ?'; return; } prepEdit(l => l.splice(+id, 1)); }
  else if (act === 'preset') prepEdit(l => l.forEach(x => x.done = false));
  else if (act === 'new-exp') form('money', { kind: 'out', cat: id });
  else if (act === 'step') { const i = $('#dlg [name=h]'); i.value = Math.max(0.5, (+i.value || 0) + +id); }
  else if (act === 'abs') {
    const hit = S.events.filter(x => L.ABSENCES.includes(x.type) && L.occurrences(x, sel, sel).length);
    const long = hit.find(x => x.repeat || (x.end && x.end !== x.date));
    if (long) return form('events', long);
    S.events = S.events.filter(x => !hit.includes(x));
    if (!hit.some(x => x.type === id)) S.events.push({ id: uid(), type: id, title: '', date: sel });
    navigator.vibrate?.(10); commit();
  }
  else if (act === 'ics') ics();
  else if (act === 'sharecal') share('ene10.ics', 'text/calendar', agenda);
  else if (act === 'opened') setTimeout(() => $('#dlg').close(), 800);
  else if (act === 'inday') $('#dlg [name=date]').value = L.addDays(today(), +id);
  else if (act === 'done') { const [eid, date] = id.split('|'), e = S.events.find(x => x.id === eid); if (e) { e.doneDates = [...(e.doneDates || []), date]; commit('Fait.'); } }
  else if (act === 'backup') backup();
  else if (act === 'csv') share('ene10.csv', 'text/csv', '\ufeffDate;Panier;Effectuées;Déclarées;Payées;Récupérées\n' + [...new Set([...Object.keys(S.paniers), ...S.overtime.map(o => o.date)])].sort().map(d => { const o = L.overtimeTotals(S.overtime.filter(x => x.date === d)); return [d, S.paniers[d] === undefined ? '' : S.paniers[d] === '0' ? 'aucun' : S.paniers[d] === '66' ? 'PO' : 'Aude', o.done, o.declared, o.paid, o.recovered].join(';'); }).join('\n'));
  else if (act === 'open') { const f = await req(store('files').get(id)); if (!f) return toast('Fichier introuvable.'); urls.forEach(URL.revokeObjectURL); const u = URL.createObjectURL(f); urls = [u]; dialog((f.type.startsWith('image/') ? `<img src="${u}" alt="Pièce jointe">` : '<p>Document PDF</p>') + `<p><button data-act="share" data-id="${esc(id)}">Partager ou ouvrir</button> <button data-act="close">Fermer</button></p>`); }
  else if (act === 'share') { const f = await req(store('files').get(id)), n = S.notes.find(x => x.file === id); share(n?.fileName || 'document', f.type, f); }
  else if (verb === 'edit') form(list, S[list].find(x => x.id === id) || {});
  else if (verb === 'del') {
    if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = 'Confirmer ?'; return; }
    const item = S[list].find(x => x.id === id);
    S[list] = S[list].filter(x => x !== item);
    $('#dlg').close();
    await commit('Supprimé.');
    if (item.file) store('files', 'readwrite').delete(item.file);
    if (list === 'career') settings();
  }
});
document.addEventListener('submit', async e => {
  e.preventDefault();
  const f = e.target, { id } = f.dataset, data = Object.fromEntries(new FormData(f));
  let { kind } = f.dataset;
  if (kind === 'prep') { const text = String(data.text || '').trim(); return text ? prepEdit(l => l.push({ text, done: false })) : toast('Écris d’abord ce qu’il faut ajouter.'); }
  if (kind === 'xp') {
    const title = String(data.title || '').trim();
    if (!title) return fail(f, [['title', 'à remplir']]);
    if (!data.date) return fail(f, [['date', 'à remplir']]);
    S.carnet = [...(S.carnet || []).filter(x => x.id !== id), { id: id || uid(), title, date: data.date, fait: data.fait.trim(), probleme: data.probleme.trim(), solution: data.solution.trim() }];
    $('#dlg').close(); return commit('Noté dans ton carnet.');
  }
  if (kind === 'eco') {
    const amount = String(data.amount || '').replace(/\s|€/g, '').replace(',', '.');
    if (!/^\d+(\.\d{1,2})?$/.test(amount)) return fail(f, [['amount', 'écris une somme, par exemple 250 (ou 0)']]);
    const key = 'eco-' + id;
    S.money = [...S.money.filter(x => x.id !== key), { id: key, kind: 'save', cat: 'autre', label: 'Économies ' + ofMonth(id), amount, date: L.ecoDay(id), rec: false, share: '100', status: 'actual', at: Date.now() }];
    $('#dlg').close(); return commit('Économies notées.');
  }
  if (kind === 'rapide') {
    const text = String(data.phrase || '').trim();
    if (!text) return toast('Écris ou dicte une phrase d’abord.');
    const q = L.parseQuick(text, today());
    if (!q.alerts.length) q.alerts = [q.type === 'todo' ? '0' : '1440'];
    if (L.ABSENCES.includes(q.type)) q.alerts = [];
    const understood = `J’ai compris : ${fr(q.date)}${q.start ? ' à ' + q.start.replace(':', ' h ') : ''}. Vérifie puis touche Enregistrer.`;
    f.reset(); return form('events', { ...q, understood });
  }
  if (fail(f, problems(f))) return;
  if (kind === 'events') { data.alerts = new FormData(f).getAll('alert'); delete data.alert; }
  if (kind === 'off') { kind = 'events'; data.type = 'heures'; }
  if (kind === 'push') {
    const url = data.relayUrl.trim().replace(/\/+$/, '');
    if (!/^https:\/\/[a-z0-9.-]+\.workers\.dev$/i.test(url)) return fail(f, [['relayUrl', 'doit ressembler à https://ene10.ton-nom.workers.dev']]);
    Object.assign(S.settings, { relayUrl: url, relayCode: data.relayCode.trim() }); await save();
    const b = f.querySelector('button.main'); b.disabled = true; b.textContent = 'Activation…';
    try { await enablePush(); await save(); render(); settings('rappels'); toast('Notifications activées.'); }
    catch (err) { b.disabled = false; b.textContent = 'Activer les notifications'; fail(f, [['relayUrl', err.message]]); }
    return;
  }
  if (kind === 'settings') {
    const { start, ...rest } = data;
    if ('summaryTime' in rest) rest.pushHide = !!rest.pushHide;
    if ('lim_loyer' in rest) { const limits = {}; for (const k in CATS) { limits[k] = rest['lim_' + k]; delete rest['lim_' + k]; } rest.limits = limits; }
    Object.assign(S.settings, rest); if (start) S.start = start;
    $('#dlg').close(); return commit('Réglages enregistrés.');
  }
  if (kind === 'pay') {
    const realLines = {};
    for (const [, k] of PAY_ROWS) { realLines[k] = data['real_' + k]; delete data['real_' + k]; }
    S.pay = [...S.pay.filter(p => p.id !== id), { ...data, id, realLines }];
    $('#dlg').close(); return commit('Enregistré.');
  }
  const old = S[kind].find(x => x.id === id) || {}, item = { ...old, ...data, id: id || uid() };
  if (old.nodate && data.date !== old.date) delete item.nodate;
  if (kind === 'events') {
    const bad = [];
    if (data.end && data.end < item.date) bad.push(['end', 'la date de fin est avant le début']);
    if (data.until && data.until < item.date) bad.push(['until', 'cette date est avant le début']);
    if (data.stop && !item.start) bad.push(['start', 'à remplir si tu mets une heure de fin']);
    if (data.stop && item.start && data.stop <= item.start && !(item.end > item.date)) bad.push(['stop', 'l’heure de fin est avant le début']);
    if (!item.title && ['perso', 'pro', 'todo'].includes(item.type)) bad.push(['title', 'à remplir']);
    if (fail(f, bad)) return;
  }
  if (kind === 'money') item.rec = !!data.rec;
  if (kind === 'money' && item.rec) item.status = 'planned';
  if (kind === 'money') { const w = warning(item, id); if (w && f.dataset.confirmed !== w) { f.dataset.confirmed = w; showWarning(f); f.querySelector('.main').textContent = 'Ajouter quand même'; return; } }
  if (kind === 'notes') {
    item.fav = !!data.fav; item.at = Date.now(); delete item.upload;
    const up = data.upload;
    if (up?.size) {
      if (up.size > 15e6) return fail(f, [['upload', 'fichier trop lourd, 15 Mo maximum']]);
      const s = store('files', 'readwrite'), key = uid(); s.put(up, key); await done(s);
      if (old.file) store('files', 'readwrite').delete(old.file);
      item.file = key; item.fileName = up.name;
    }
  }
  S[kind] = [...S[kind].filter(x => x.id !== item.id), item];
  $('#dlg').close(); await commit('Enregistré.');
  if (kind === 'career') settings();
  if (kind === 'events' && item.alerts?.length) offerCalendar([item], `${item.title || TYPES[item.type]} est enregistré`);
});
function showWarning(f) {
  const data = Object.fromEntries(new FormData(f)), w = warning(data, f.dataset.id), box = f.querySelector('#warn');
  box.textContent = w; box.hidden = !w;
  f.querySelector('#catRow').hidden = data.kind !== 'out';
}
for (const type of ['input', 'change']) document.addEventListener(type, e => { const f = e.target.closest('form[data-kind=money]'); if (f) { showWarning(f); f.querySelector('.main').textContent = 'Enregistrer'; delete f.dataset.confirmed; } });
document.addEventListener('change', e => { const k = e.target.dataset.change; if (k === 'planname') { S.settings.planName = e.target.value.trim(); save(); } if (k === 'planning' && e.target.files.length) { const files = [...e.target.files]; e.target.value = ''; importPlanning(files); } });
document.addEventListener('change', e => { if (e.target.dataset.change === 'modele' && e.target.files.length) importModel([...e.target.files]); });
document.addEventListener('change', e => {
  const k = e.target.dataset.change;
  if (k === 'day' && e.target.value) { day = e.target.value; render(); }
  if (k === 'fav') { favOnly = e.target.checked; $('#list').innerHTML = noteList(); }
  if (k === 'profile' && e.target.files[0]) importProfile(e.target.files[0]);
  if (k === 'restore' && e.target.files[0]) restore(e.target.files[0]);
});
document.addEventListener('input', e => { if (e.target.dataset.input === 'fq') { fq = e.target.value; $('#flist').innerHTML = ficheList(); } if (e.target.dataset.input === 'xq') { xq = e.target.value; $('#xlist').innerHTML = xpList(); } if (e.target.dataset.input === 'q') { query = e.target.value; $('#list').innerHTML = noteList(); } });
/* glisser le calendrier pour changer de mois */
let touchX = null;
document.addEventListener('touchstart', e => { touchX = e.target.closest('.calcard') ? e.touches[0].clientX : null; }, { passive: true });
document.addEventListener('touchend', e => { const dx = touchX === null ? 0 : e.changedTouches[0].clientX - touchX; if (Math.abs(dx) > 60) document.querySelector(`.calcard [data-act=month][data-id="${dx < 0 ? 1 : -1}"]`)?.click(); }, { passive: true });

/* rafraîchit les rappels et la date */
let seen = today();
function tick() { if (!db || $('#dlg').open) return; if (today() !== seen) { seen = day = today(); month = seen.slice(0, 7); render(); } else if (tab === 'today' && document.activeElement.tagName !== 'INPUT') render(); }
setInterval(tick, 60000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) tick(); });

(async () => {
  try {
    db = await open();
    const saved = await req(store('kv').get('state'));
    if (saved) S = upgrade(saved); else await save();
    const go = () => { const to = location.hash.slice(1); if (TABS[to]) { tab = to; day = today(); history.replaceState(null, '', location.pathname); if ($('#dlg').open) $('#dlg').close(); render(); } };
    addEventListener('hashchange', go); go();
    render();
    navigator.storage?.persist?.();
    if ('serviceWorker' in navigator) { await navigator.serviceWorker.register('sw.js'); syncSoon(); }
  } catch (e) { if (!db) $('#view').textContent = 'Stockage indisponible. Quittez la navigation privée puis rouvrez.'; }
})();
