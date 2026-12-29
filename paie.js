/* Calcul du brut au net, reconstitué sur des bulletins IEG 2026 (non-cadre, sous le plafond de la Sécurité sociale). */
(function (root) {
  const r = x => Math.round((x + Math.sign(x) * 1e-7) * 100) / 100;
  const SS = [['Vieillesse plafonnée', 6.90], ['Vieillesse déplafonnée', 0.40], ['Retraite complémentaire T1', 3.15], ['CEG T1', 0.86], ['Retraite supplémentaire', 0.20]];
  const IEG = [['CAMIEG', 0.68], ['CAMIEG solidarité', 1.15], ['Prévoyance', 0.123], ['Couverture santé (CSM) famille', 0.59]];
  const PLAFOND = 4005;

  function compute(i) {
    const n = k => +i[k] || 0;
    const hs = r(n('hsHours') * n('hsRate'));
    const gross = r(n('base') + n('grat') + n('icfs') + hs + n('astreinte') + n('other') + n('energy') + n('benefit'));
    const iegBase = r(n('base') + n('grat'));
    const lines = [...IEG.map(([label, t]) => ({ label, base: iegBase, t, amount: r(iegBase * t / 100) })),
      ...SS.map(([label, t]) => ({ label, base: gross, t, amount: r(gross * t / 100) }))];
    const retSup = r(gross * 1.65 / 100), csm = r(iegBase * 1.096 / 100);
    const prevo = r(r(iegBase * 0.494 / 100) + r(iegBase * 0.380 / 100) + csm);
    const inKind = n('energy') + n('benefit');
    const b98 = r((gross - inKind) * 0.9825), b100 = r(inKind + retSup);
    const csg = (label, base, t) => ({ label, base, t, amount: r(base * t / 100) });
    const ded = [csg('CSG déductible (salaire)', b98, 6.8), csg('CSG déductible (100 %)', b100, 6.8), csg('CSG déductible (prévoyance)', prevo, 6.8)];
    const nded = [csg('CSG non déductible (100 %)', b100, 2.4), csg('CSG non déductible (prévoyance)', prevo, 2.4), csg('CSG non déductible (salaire)', b98, 2.4), csg('CRDS', r(b98 + b100), 0.5), csg('CRDS (prévoyance)', prevo, 0.5)];
    const sum = l => r(l.reduce((a, x) => a + x.amount, 0));
    const all = [...lines, ...ded, ...nded];
    const contributions = sum(all), exo = r(hs * 11.31 / 100);
    const netSocial = r(gross - contributions + exo);
    const hsFree = r(hs - r(r(hs * 0.9825) * 0.068));
    const taxable = r(gross - sum(lines) - sum(ded) + exo - hsFree + csm);
    const tax = r(taxable * n('pas') / 100);
    const beforeTax = r(netSocial + n('refunds') - n('energy'));
    return { hs, gross, lines: all, contributions, exo, netSocial, taxable, tax, beforeTax, net: r(beforeTax - tax), overCeiling: gross > PLAFOND };
  }
  const api = { compute, round: r };
  if (typeof module !== 'undefined') module.exports = api; else root.Paie = api;
})(this);
