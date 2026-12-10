// ══════════════════════════════════════════════════════════════
// ADVANCED DATA — joins Truth Map learner data with the open sources
// (external.js) and computes the advanced measures:
//   • programme benchmark: activation per country vs World Bank / Gapminder context
//   • labour-market join: learners vs KLMIS vacancies per Kenyan county
//   • connectivity join: IODA outages per former province vs never-logged-in %
//   • Priority Index (0–100, adjustable weights) + convergence detection
//   • what-if simulator and marginal-yield ranking
//   • registration forecast (least squares with prediction band)
// ══════════════════════════════════════════════════════════════
(function () {
  const ST = TM.ST, EXT = TM.EXT, { n, pctOf } = TM;
  const A = TM.ADV = {
    prog: null, wb: null, gm: null, ioda: null, iodaRegions: null, gdacs: null, klmis: null, errors: {},
    weights: { access: 25, assignment: 15, stall: 15, gender: 15, connectivity: 15, demandGap: 15 },
  };
  const ISO2_FALLBACK = { KEN: 'KE', UGA: 'UG', NPL: 'NP', GBR: 'GB', IND: 'IN', MYS: 'MY', AFG: 'AF', USA: 'US', BGD: 'BD', LKA: 'LK', ECU: 'EC',
    ZAF: 'ZA', FIN: 'FI', KHM: 'KH', NGA: 'NG', GHA: 'GH', TZA: 'TZ', RWA: 'RW', PAK: 'PK', JPN: 'JP', PHL: 'PH', SOM: 'SO', ETH: 'ET' };
  const iso2Of = iso3 => EXT.ISO2[iso3] || ISO2_FALLBACK[iso3] || null;
  A.iso2Of = iso2Of;

  // ── Kenya geography: county → former province, county polygons ──
  const KGEO = window.TM_KENYA_GEO;
  const PROVINCE = {}; (KGEO?.features || []).forEach(f => PROVINCE[f.properties.name] = f.properties.province);
  A.PROVINCE = PROVINCE; A.KGEO = KGEO;
  const isKenya = () => ST.entry?.name === 'Kenya';
  A.isKenya = isKenya;

  // ── 1. Programme benchmark: every country's learner totals (course-independent) ──
  async function statsFor(entry) {
    if (ST.entry && entry.key === ST.entry.key && ST.counties.length) {
      const t = TM.countryTotals(); return { registered: t.registered, neverLoggedIn: t.neverLoggedIn, female: t.registeredFemale };
    }
    const names = entry.raw.map(r => r.name);
    const lists = await Promise.all(names.map(r => TM.api('courses', { country: r }).catch(() => null)));
    const courseId = lists.flatMap(l => l?.courses || [])[0]?.courseId;
    if (courseId == null) return null;
    // registered / never-logged-in / female don't depend on the course (checked against the API)
    const resps = await Promise.all(names.map(r => TM.api('countyBreakdown', { country: r, courseId, groupBy: 'total' }).catch(() => null)));
    const t = { registered: 0, neverLoggedIn: 0, female: 0 };
    resps.forEach(r => (r?.counties || []).forEach(c => { t.registered += n(c.registeredUsers); t.neverLoggedIn += n(c.neverLoggedInUsers); t.female += n(c.registeredFemaleUsers); }));
    return t;
  }
  async function loadProgramme() {
    const entries = ST.world.mapped.filter(e => e.registered >= 20).slice(0, 24);
    const iso = entries.map(e => EXT.iso3Of(e.name));
    const [stats, wb, gm] = await Promise.all([
      Promise.all(entries.map(e => statsFor(e).catch(() => null))),
      EXT.worldBank(iso).catch(e => { A.errors.worldbank = e; return {}; }),
      EXT.gapminder(iso).catch(e => { A.errors.gapminder = e; return { rows: [] }; }),
    ]);
    A.wb = wb; A.gm = gm;
    A.prog = entries.map((e, i) => {
      const s = stats[i], iso3 = iso[i], w = wb[iso3] || {};
      const lat = k => EXT.latest(w[k]);
      return { entry: e, iso3, label: e.label, registered: s?.registered ?? e.registered,
        loggedInPct: s && s.registered ? (s.registered - s.neverLoggedIn) / s.registered * 100 : null,
        femalePct: s && s.registered ? s.female / s.registered * 100 : null,
        internet: lat('internet'), mobile: lat('mobile'), electricity: lat('electricity'), youthUnemp: lat('youthUnemp'), neetF: lat('neetF'), gdpPpp: lat('gdpPpp'), series: w };
    });
  }

  // ── 2. Selected-country context: outages, hazards, labour market ──
  // Calls can overlap (boot, country change, live refresh): results are built locally and only the latest call commits them.
  let ctxSeq = 0;
  async function loadCountryContext() {
    const e = ST.entry; if (!e) return;
    const seq = ++ctxSeq;
    if (A.ctxKey !== e.key) { A.ioda = A.iodaRegions = A.gdacs = null; A.ctxKey = e.key; }   // don't show another country's data
    const iso3 = EXT.iso3Of(e.name), iso2 = iso3 && iso2Of(iso3);
    const r = { ioda: null, iodaRegions: null, gdacs: null }, err = { ioda: null, gdacs: null };
    const jobs = [];
    if (iso2) {
      jobs.push(EXT.iodaCountry(iso2).then(d => r.ioda = d, x => err.ioda = x));
      jobs.push(EXT.iodaRegions(iso2).then(d => r.iodaRegions = d, x => err.ioda = x));
    }
    jobs.push(EXT.gdacs(e.name).then(d => r.gdacs = d, x => { err.gdacs = x; r.gdacs = []; }));
    if (isKenya() && (!A.klmis || TM.force)) jobs.push(loadKlmis());
    await Promise.all(jobs);
    if (seq !== ctxSeq) return;
    Object.assign(A, r); Object.assign(A.errors, err);
  }
  async function loadKlmis() {
    try {
      const [counties, sectors, occupations, pressure, quality] = await Promise.all([
        EXT.klmis.counties(), EXT.klmis.sectors().catch(() => null), EXT.klmis.occupations().catch(() => null),
        EXT.klmis.pressure().catch(() => null), EXT.klmis.quality().catch(() => null)]);
      const clean = TM.regionCleaner('Kenya');
      const byCounty = {};
      (counties.counties || []).forEach(c => {
        const nm = clean.match(c.name) ; if (!nm) return;           // "Other", "EAC" are not counties
        const x = byCounty[nm] ||= { name: nm, ids: [], vacancies: 0, topSector: c.top_sector };
        x.ids.push(c.id); x.vacancies += n(c.count);
      });
      A.klmis = { total: counties.total, byCounty, sectors, occupations, pressure, quality, skills: {} };
    } catch (err) { A.errors.klmis = err; A.klmis = null; }
  }
  A.loadSkills = async county => {
    const key = county || '_all';
    if (A.klmis?.skills[key]) return A.klmis.skills[key];
    const id = county ? A.klmis?.byCounty[county]?.ids[0] : null;
    if (county && id == null) return { labels: [], values: [] };
    const d = await EXT.klmis.skills(id, 20);
    if (A.klmis) A.klmis.skills[key] = d;
    return d;
  };

  // ── 3. Joins at county / province level ──
  const regionOf = name => isKenya() ? PROVINCE[name] : name;
  function provinceRollup() {
    const P = {};
    ST.counties.forEach(c => {
      // Kenya: IODA reports by former province. Elsewhere IODA regions are usually the same first-level units as ours.
      const p = regionOf(c.name); if (!p) return;
      const x = P[p] ||= { name: p, registered: 0, neverLoggedIn: 0, enrolled: 0, counties: [] };
      x.registered += c.registered; x.neverLoggedIn += c.neverLoggedIn; x.enrolled += c.enrolled; x.counties.push(c.name);
    });
    const canon = isKenya() ? (x => x) : (() => { const cl = TM.regionCleaner(ST.entry?.name || ''); return x => cl.match?.(x) || x; })();
    (A.iodaRegions || []).forEach(r => { r = { ...r, region: canon(r.region) }; const x = P[r.region] ||= { name: r.region, registered: 0, neverLoggedIn: 0, enrolled: 0, counties: [] }; x.events = r.events; x.score = r.score; });
    return Object.values(P).map(x => ({ ...x, neverLoggedInPct: pctOf(x.neverLoggedIn, x.registered), events: x.events || 0 }));
  }
  A.provinceRollup = provinceRollup;
  function countyJoin() {
    const prov = Object.fromEntries(provinceRollup().map(p => [p.name, p]));
    const maxEv = Math.max(1, ...Object.values(prov).map(p => p.events || 0));
    const real = ST.counties.filter(c => c.name !== TM.UNSPECIFIED && c.name !== 'Unknown');
    const K = isKenya() ? A.klmis : null;   // KLMIS and the province map are Kenya-only
    const rows = real.map(c => {
      const v = K?.byCounty[c.name];
      const p = prov[regionOf(c.name)];
      return { c, name: c.name, province: isKenya() ? PROVINCE[c.name] || null : c.name,
        vacancies: K ? (v?.vacancies || 0) : null, topSector: v?.topSector || null,
        vacPer100: K && c.registered ? (v?.vacancies || 0) / c.registered * 100 : null,
        outageEvents: p && A.iodaRegions ? p.events : null, outageNorm: p && A.iodaRegions ? (p.events || 0) / maxEv : null };
    });
    // Small counties make raw vacancies-per-learner explode (5 learners, 181 vacancies → 3,620 per 100).
    // Empirical-Bayes smoothing: pull each county toward the national rate with K pseudo-learners.
    if (K) {
      const tv = rows.reduce((s, r) => s + r.vacancies, 0), tr = rows.reduce((s, r) => s + r.c.registered, 0), R = tr ? tv / tr : 0, K = 100;
      rows.forEach(r => { r.vacPer100Adj = (r.vacancies + K * R) / (r.c.registered + K) * 100; });
    }
    return rows;
  }
  A.countyJoin = countyJoin;

  // ── Learners ↔ jobs: share of our learners vs share of Kenya's advertised jobs, per county ──
  A.jobMatch = () => {
    if (!isKenya() || !A.klmis) return null;
    const rows = countyJoin().filter(r => r.c.registered > 0);
    const jobsAll = Object.values(A.klmis.byCounty).reduce((s, v) => s + v.vacancies, 0);
    const learners = rows.reduce((s, r) => s + r.c.registered, 0);
    if (!jobsAll || !learners) return null;
    const by = {};
    rows.forEach(r => by[r.name] = { name: r.name, learners: r.c.registered, jobs: r.vacancies || 0 });
    Object.values(A.klmis.byCounty).forEach(v => { by[v.name] ||= { name: v.name, learners: 0, jobs: v.vacancies }; });
    const list = Object.values(by).map(x => ({ ...x, shareL: x.learners / learners * 100, shareJ: x.jobs / jobsAll * 100 }));
    const short = list.filter(x => x.learners > 0 && x.shareJ < x.shareL);      // fewer jobs than learners, proportionally
    return { list, learners, jobsAll, shortL: short.reduce((s, x) => s + x.shareL, 0), shortJ: short.reduce((s, x) => s + x.shareJ, 0), shortN: short.length,
      noLearners: list.filter(x => !x.learners && x.jobs > 0).sort((a, b) => b.jobs - a.jobs) };
  };
  // skills our AI-literacy courses build: digital / ICT / data
  A.DIGITAL = /(comput|\bict\b|digital|data|software|program|excel|microsoft|\bai\b|artificial|internet|online|technolog|\bit\b|coding|web|cyber|network|system)/i;

  // ── 4. Priority Index + convergence ──
  const SIGNALS = {
    access: { label: 'Never logged in', color: '#6d4cb5', src: 'Truth Map' },
    assignment: { label: 'Logged in, not enrolled', color: '#2a78d6', src: 'Truth Map' },
    stall: { label: 'Enrolled, not completing', color: '#1d7ea8', src: 'Truth Map' },
    gender: { label: 'Low female share', color: '#e89a2a', src: 'Truth Map' },
    connectivity: { label: 'Internet outages (province)', color: '#d14a2e', src: 'IODA' },
    demandGap: { label: 'Few local vacancies', color: '#8a6d3b', src: 'KLMIS' },
  };
  A.SIGNALS = SIGNALS;
  function priorityIndex() {
    const rows = countyJoin().filter(r => r.c.registered >= 1);
    // demand gap on a log scale of the smoothed ratio: 1 = fewest vacancies per learner, 0 = most
    const lv = rows.map(r => r.vacPer100Adj).filter(v => v != null && v > 0).map(Math.log);
    const [lo, hi] = lv.length ? [Math.min(...lv), Math.max(...lv)] : [0, 0];
    return rows.map(r => {
      const c = r.c, sig = {
        access: n(c.neverLoggedInPct) / 100,
        assignment: c.riskSignals?.assignment ?? 0,
        stall: c.riskSignals?.stall ?? 0,
        gender: c.riskSignals?.gender ?? 0,
        connectivity: r.outageNorm,
        demandGap: r.vacPer100Adj != null && hi > lo ? 1 - (Math.log(Math.max(r.vacPer100Adj, Math.exp(lo))) - lo) / (hi - lo) : null,
      };
      let W = 0, score = 0; const parts = {};
      Object.entries(A.weights).forEach(([k, w]) => { if (sig[k] == null || !w) return; W += w; });
      Object.entries(A.weights).forEach(([k, w]) => { parts[k] = sig[k] == null || !W ? 0 : sig[k] * w / W * 100; score += parts[k]; });
      const adverse = Object.entries(sig).filter(([k, v]) => v != null && v >= 0.5 && A.weights[k] > 0).map(([k]) => k);
      return { ...r, sig, parts, index: Math.round(score), adverse, convergence: adverse.length >= 3 };
    }).sort((a, b) => b.index - a.index);
  }
  A.priorityIndex = priorityIndex;

  // ── 5. What-if simulator and marginal yield ──
  // a = share of never-logged-in brought online, b = share of logged-in-not-enrolled enrolled, c = completion uplift (pp)
  function simulate(c, a, b, cpp) {
    const comp = c.estCompletionPct != null ? c.estCompletionPct / 100 : (TM.completionRates().overall ?? 0);
    const extraLogged = c.neverLoggedIn * a;
    const loggedIn = c.loggedIn + extraLogged;
    const extraEnrol = Math.max(0, loggedIn - c.enrolled) * b;
    const enrolled = c.enrolled + extraEnrol;
    const comp2 = Math.min(1, comp + cpp / 100);
    return { before: { loggedIn: c.loggedIn, enrolled: c.enrolled, completed: c.enrolled * comp },
      after: { loggedIn, enrolled, completed: enrolled * comp2 } };
  }
  A.simulate = simulate;
  // completions gained per 100 never-logged-in learners reached (onboarding), given each county's conversion
  function marginalYield() {
    const cr = TM.completionRates().overall ?? 0;
    return ST.counties.filter(c => c.neverLoggedIn > 0 && c.name !== TM.UNSPECIFIED).map(c => {
      const enrolOfLogged = c.loggedIn ? c.enrolled / c.loggedIn : 0;
      const comp = c.estCompletionPct != null ? c.estCompletionPct / 100 : cr;
      return { name: c.name, reach: c.neverLoggedIn, yield100: 100 * enrolOfLogged * comp, potential: c.neverLoggedIn * enrolOfLogged * comp };
    }).sort((a, b) => b.potential - a.potential);
  }
  A.marginalYield = marginalYield;

  // ── 6. Forecast: least squares on monthly registrations, 80% prediction band ──
  function forecast(values, ahead = 3) {
    const k = values.length; if (k < 3) return null;
    const xs = values.map((_, i) => i), mx = (k - 1) / 2, my = values.reduce((a, b) => a + b, 0) / k;
    let sxy = 0, sxx = 0; xs.forEach((x, i) => { sxy += (x - mx) * (values[i] - my); sxx += (x - mx) ** 2; });
    const b = sxx ? sxy / sxx : 0, a = my - b * mx;
    const res = values.map((v, i) => v - (a + b * i)), s = Math.sqrt(res.reduce((t, r) => t + r * r, 0) / Math.max(1, k - 2));
    const pts = []; for (let i = k; i < k + ahead; i++) {
      const se = s * Math.sqrt(1 + 1 / k + (i - mx) ** 2 / (sxx || 1)), y = Math.max(0, a + b * i);
      pts.push({ i, y, lo: Math.max(0, y - 1.28 * se), hi: y + 1.28 * se });
    }
    return { slope: b, intercept: a, sigma: s, pts, fitted: xs.map(x => a + b * x) };
  }
  A.forecast = forecast;

  // weighted least squares (weights = learners) for "expected activation given connectivity"
  A.wls = (pts) => {
    const W = pts.reduce((s, p) => s + p.w, 0); if (pts.length < 3 || !W) return null;
    const mx = pts.reduce((s, p) => s + p.w * p.x, 0) / W, my = pts.reduce((s, p) => s + p.w * p.y, 0) / W;
    let sxy = 0, sxx = 0; pts.forEach(p => { sxy += p.w * (p.x - mx) * (p.y - my); sxx += p.w * (p.x - mx) ** 2; });
    const b = sxx ? sxy / sxx : 0; return { a: my - b * mx, b };
  };

  // ── orchestration ──
  A.loadAll = async onPiece => {
    const t1 = loadProgramme().then(() => onPiece('programme'), e => { A.errors.programme = e; onPiece('programme'); });
    const t2 = loadCountryContext().then(() => onPiece('country'));
    await Promise.all([t1, t2]);
  };
  A.loadCountry = async onPiece => { A.prog?.forEach(p => { if (p.entry.key === ST.entry?.key) { const t = TM.countryTotals(); p.loggedInPct = t.loggedInPct; } }); await loadCountryContext(); onPiece('country'); };
})();
