// ══════════════════════════════════════════════════════════════
// VERDICTS — one loud sentence per tab, computed from the live data,
// plus one line on what to do about it. Shown at the top of each tab.
// ══════════════════════════════════════════════════════════════
(function () {
  const ST = TM.ST, A = TM.ADV;
  const f = v => Math.round(v).toLocaleString();
  const p = v => v == null || !isFinite(v) ? '—' : Math.round(v) + '%';
  const b = s => `<b>${s}</b>`;
  const real = () => ST.counties.filter(c => c.name !== TM.UNSPECIFIED && c.name !== 'Unknown' && c.registered > 0);
  const where = () => ST.entry?.label || 'this country';
  const unit = () => (ST.entry?.divisionLabel || 'county').toLowerCase();
  const units = () => (ST.entry?.divisionLabelPlural || 'counties').toLowerCase();

  const V = {
    overview() {
      const m = [...(ST.world?.mapped || [])].sort((a, b) => b.registered - a.registered); if (!m.length) return null;
      const tot = m.reduce((s, x) => s + x.registered, 0), top = m[0];
      return { tone: 'info', big: `${b(p(top.registered / tot * 100))} of our ${f(tot)} learners are in ${b(top.label)}.`, so: `${m.length} countries in total. Start with ${top.label}, it decides the programme's numbers.` };
    },
    reach() {
      const c = real().sort((a, b) => b.registered - a.registered); if (!c.length) return null;
      const tot = c.reduce((s, x) => s + x.registered, 0), k = Math.min(3, c.length), sh = c.slice(0, k).reduce((s, x) => s + x.registered, 0) / tot * 100;
      return { tone: sh > 50 ? 'warn' : 'info', big: `${k} ${units()} hold ${b(p(sh))} of learners in ${where()}.`, so: `${c.slice(0, k).map(x => x.name).join(', ')}. ${c.length - k} others share the rest.` };
    },
    activation() {
      const t = TM.countryTotals(); if (!t.registered) return null;
      const n = Math.round(t.neverLoggedInPct / 10);
      return { tone: t.neverLoggedInPct > 50 ? 'bad' : t.neverLoggedInPct > 30 ? 'warn' : 'good',
        big: `${b(n + ' in 10')} learners never logged in.`, so: `Of those who did log in, ${p(t.loggedInEnrolPct)} enrolled. The biggest loss is before the first login: fix onboarding first.` };
    },
    gender() {
      const t = TM.countryTotals(); if (!t.registered) return null;
      const mNli = (t.neverLoggedIn - t.neverLoggedInFemale) / Math.max(1, t.registered - t.registeredFemale) * 100, gap = t.femaleNeverLoggedInPct - mNli;
      return { tone: t.femalePct < 35 || gap > 10 ? 'bad' : t.femalePct < 45 ? 'warn' : 'good',
        big: `Women are ${b(p(t.femalePct))} of learners.`, so: gap > 3 ? `Women are ${Math.round(gap)} points more likely to never log in than men.` : gap < -3 ? `Women log in more often than men (${Math.round(-gap)} points).` : 'Women and men log in at about the same rate.' };
    },
    courses() {
      const cb = ST.courseBreakdown.filter(c => c.enrolled >= 20).map(c => ({ ...c, r: c.completed / c.enrolled * 100 })).sort((a, b) => b.r - a.r); if (!cb.length) return null;
      const t = c => TM.courseTitle(ST.courses.find(x => x.courseId === c.courseId));
      const all = cb.reduce((s, c) => s + c.completed, 0) / cb.reduce((s, c) => s + c.enrolled, 0) * 100;
      return { tone: all >= 50 ? 'good' : 'warn', big: `${b(p(all))} of enrolled learners complete their course.`, so: cb.length > 1 ? `Best: ${t(cb[0])} (${p(cb[0].r)}). Lowest: ${t(cb[cb.length - 1])} (${p(cb[cb.length - 1].r)}).` : `${t(cb[0])}.` };
    },
    age() {
      const a = ST.ages.filter(x => x.registered > 0 && x.name !== 'Unknown').sort((a, b) => b.registered - a.registered); if (!a.length) return null;
      const tot = a.reduce((s, x) => s + x.registered, 0), cr = TM.completionRates().byAge;
      const best = [...a].filter(x => cr[x.name] != null && x.enrolled >= 20).sort((x, y) => cr[y.name] - cr[x.name])[0];
      return { tone: 'info', big: `${b(a[0].name)} learners are the biggest group: ${b(p(a[0].registered / tot * 100))}.`, so: best ? `${best.name} learners complete most often (${p(cr[best.name] * 100)}).` : '' };
    },
    cohort() {
      const K = ST.cohort; if (!K || !A) return null;
      const ms = K.months, cur = TM.ymOf(new Date()), n = ms[ms.length - 1] === cur ? ms.length - 1 : ms.length;
      const F = A.forecast(ms.slice(0, n).map(m => K.byMonth[m].registeredUsers), 3); if (!F) return null;
      const up = F.slope >= 0;
      return { tone: up ? 'good' : 'bad', big: `Registrations are ${b(up ? 'rising' : 'falling')}: ${b((up ? '+' : '') + f(F.slope))} a month.`, so: `About ${f(Math.max(0, F.pts[0].y))} new learners expected next month.` };
    },
    assessment() {
      const o = ST.assessment?.totals?.overall; if (!o || o.averageScore == null) return null;
      const rt = (ST.assessment.totals.responseTypes || []).filter(r => r.averageScore != null).sort((a, b) => a.averageScore - b.averageScore)[0];
      return { tone: o.correctRatePercent >= 60 ? 'good' : 'warn', big: `Learners get ${b(p(o.correctRatePercent))} of answers right.`, so: rt ? `Hardest question type: ${rt.responseType.replace(/_/g, ' ')}.` : '' };
    },
    risk() {
      const t = TM.countryTotals(), c = real().sort((a, b) => b.riskScore - a.riskScore); if (!c.length) return null;
      const hi = c.filter(x => x.riskBand === 'high');
      return { tone: hi.length ? 'bad' : 'warn', big: `${b(f(t.atRisk))} learners are at risk of dropping out.`, so: `Highest risk: ${c.slice(0, 3).map(x => x.name).join(', ')}. ${hi.length} ${units()} in the high band.` };
    },
    interventions() {
      const I = ST.interventions; if (!I.length) return { tone: 'good', big: 'No intervention triggers fired.', so: '' };
      const by = d3.rollups(I, v => v.length, x => x.action).sort((a, b) => b[1] - a[1]);
      return { tone: 'warn', big: `${b(I.length)} triggers across ${b(new Set(I.map(x => x.county)).size)} ${units()}.`, so: `Most needed: ${by[0][0].replace(/_/g, ' ').toLowerCase()} (${by[0][1]}).` };
    },
    labour() {
      const M = A?.jobMatch(); if (!M) return null;
      const gap = M.list.filter(x => x.learners).sort((a, b) => (b.shareL - b.shareJ) - (a.shareL - a.shareJ)).slice(0, 3).map(x => x.name);
      return { tone: 'bad', big: `${b(p(M.shortL))} of our learners live where Kenya has only ${b(p(M.shortJ))} of its jobs.`,
        so: `Biggest gaps: ${gap.join(', ')}. Hiring with no learners yet: ${M.noLearners.slice(0, 3).map(x => x.name).join(', ') || '—'}. Link courses to remote and digital work, or recruit where jobs are.` };
    },
    connectivity() {
      if (!A?.iodaRegions) return null;
      const pr = A.provinceRollup().filter(x => x.registered >= 20 && x.neverLoggedInPct != null);
      const r = TM.pearson(pr.map(x => x.events), pr.map(x => x.neverLoggedInPct));
      const hit = pr.filter(x => x.events >= d3.median(pr, y => y.events) && x.neverLoggedInPct > 50).map(x => x.name);
      if (r == null) return { tone: 'info', big: `${b(f(A.ioda?.events || 0))} internet outages in ${where()} in the last year.`, so: '' };
      return { tone: r > .3 ? 'bad' : 'info', big: r > .3 ? `Where the internet fails more, ${b('fewer learners log in')}.` : `Outages ${b('do not explain')} who never logs in.`,
        so: hit.length ? `${hit.join(', ')}: frequent outages and most learners never logged in. Offer offline or SMS onboarding there.` : 'Look at onboarding, not connectivity, first.' };
    },
    context() {
      const P = A?.prog; if (!P) return null;
      const pts = P.filter(x => x.internet && x.loggedInPct != null && x.registered >= 20);
      const reg = A.wls(pts.map(x => ({ x: x.internet.value, y: x.loggedInPct, w: Math.sqrt(x.registered) })));
      const me = pts.find(x => x.entry.key === ST.entry?.key); if (!reg || !me) return null;
      const d = me.loggedInPct - (reg.a + reg.b * me.internet.value);
      return { tone: d >= 0 ? 'good' : 'bad', big: `${where()} activates ${b(Math.abs(Math.round(d)) + ' points ' + (d >= 0 ? 'above' : 'below'))} what its internet use predicts.`,
        so: d >= 0 ? 'Onboarding works better than the country context suggests.' : 'The gap is not about connectivity: look at onboarding and devices.' };
    },
    priority() {
      if (!A) return null;
      const r = A.priorityIndex().filter(x => x.c.registered >= 5); if (!r.length) return null;
      const cv = r.filter(x => x.convergence);
      return { tone: cv.length ? 'bad' : 'warn', big: `Act first in ${b(r.slice(0, 3).map(x => x.name).join(', '))}.`, so: `${cv.length} ${units()} have several problems at once (◆). One fix won't be enough there.` };
    },
    ontology() {
      const cs = ST.counties.filter(c => c.name !== TM.UNSPECIFIED && c.name !== 'Unknown');
      const act = cs.filter(c => (c.triggers || []).length);
      if (!cs.length) return null;
      const login = cs.filter(c => c.neverLoggedInPct > 50).length;
      return { tone: act.length / cs.length > .5 ? 'bad' : act.length ? 'warn' : 'good',
        big: `${b(act.length)} of ${cs.length} ${units()} need action.`,
        so: login ? `In ${login} of them most learners never logged in: getting people to log in is the first fix.` : 'Pick the biggest box below and start there.' };
    },
    quality() {
      const t = ST.counties.reduce((s, c) => s + c.registered, 0), u = ST.counties.filter(c => c.name === TM.UNSPECIFIED || c.name === 'Unknown').reduce((s, c) => s + c.registered, 0);
      if (!t) return null;
      return { tone: u / t > .1 ? 'warn' : 'good', big: `${b(p((t - u) / t * 100))} of learners are placed in a ${unit()}.`, so: u ? `${f(u)} could not be placed: their ${unit()} was blank or unreadable.` : '' };
    },
    sources() {
      const P = Object.values(TM.EXT.PROV), ok = P.filter(x => x.status === 'ok').length;
      return { tone: ok === P.length ? 'good' : 'warn', big: `${b(ok + ' of ' + P.length)} outside sources are live, plus our own data.`, so: 'Each one shows its licence and when it was last fetched.' };
    },
  };

  function render(tab) {
    const el = document.getElementById('v-' + tab); if (!el) return;
    let v = null;
    try { v = V[tab] && V[tab](); } catch (e) { console.warn('[Analytics] verdict', tab, e); }
    if (!v) { el.style.display = 'none'; return; }
    el.style.display = '';
    el.className = 'verdict t-' + v.tone;
    el.innerHTML = `<div class="v-big">${v.big}</div>${v.so ? `<div class="v-so">${v.so}</div>` : ''}`;
  }
  TM.verdict = render;
})();
