// ══════════════════════════════════════════════════════════════
// MODEL — loads one country + course from the live API and derives every
// measure the dashboard shows. Formulas match truth-map-world.html.
// ══════════════════════════════════════════════════════════════
(function () {
  const CFG = TM.CFG;
  const n = v => Number(v) || 0;
  const pctOf = (a, b) => b ? a / b * 100 : null;
  const AGE_ORDER = ['Teen', 'Youth', 'Young Adult', 'Adult', 'Unknown'];
  const LOW_N = 10;

  const ST = TM.ST = {
    world: null, rawCountries: [], entry: null,
    courses: [], courseBreakdown: [], cbPending: false, courseId: null,
    counties: [], ages: [], cells: [], interventions: [], cleanup: new Map(),
    assessment: null, assessmentErr: null, cohort: null, cohortErr: null, cohortRange: null,
    matrix: null, matrixFor: null, nav: 0,
  };

  // ── rows ──
  function blankRow(name) { return { name, registered: 0, registeredFemale: 0, enrolled: 0, enrolledFemale: 0, neverLoggedIn: 0, neverLoggedInFemale: 0 }; }
  function addInto(o, g) {
    o.registered += n(g.registeredUsers); o.registeredFemale += n(g.registeredFemaleUsers);
    o.enrolled += n(g.enrolledUsers); o.enrolledFemale += n(g.enrolledFemaleUsers);
    o.neverLoggedIn += n(g.neverLoggedInUsers); o.neverLoggedInFemale += n(g.neverLoggedInFemaleUsers);
  }
  function deriveRow(o) {
    const loggedIn = Math.max(0, o.registered - o.neverLoggedIn);
    return { ...o, loggedIn,
      enrolRatePct: pctOf(o.enrolled, o.registered),
      loggedInPct: pctOf(loggedIn, o.registered),
      neverLoggedInPct: pctOf(o.neverLoggedIn, o.registered),
      femalePct: pctOf(o.registeredFemale, o.registered),
      femaleEnrolledPct: pctOf(o.enrolledFemale, o.enrolled),
      femaleNeverLoggedInPct: pctOf(o.neverLoggedInFemale, o.registeredFemale),
      loggedInEnrolPct: pctOf(o.enrolled, loggedIn),
    };
  }
  // county-breakdown responses (one per raw country value) → county / age / county×age rows
  function buildRows(resps, countryName) {
    const cty = new Map(), age = new Map(), cell = new Map(), cleanup = new Map();
    const cleaner = TM.regionCleaner(countryName);
    resps.forEach(r => {
      const ownCounty = cleaner.hasList ? cleaner.match(r?.country, { fuzzy: false }) : null;
      (r?.counties || []).forEach(c => {
        const raw = String(c.county ?? '').trim();
        let cname = cleaner.clean(raw);
        if (cname === TM.UNSPECIFIED && ownCounty) cname = ownCounty;
        const groups = Array.isArray(c.ageGroups) ? c.ageGroups : [c];
        const reg = groups.reduce((s, g) => s + n(g.registeredUsers), 0);
        if (!cleanup.has(cname)) cleanup.set(cname, new Map());
        cleanup.get(cname).set(raw || '(blank)', (cleanup.get(cname).get(raw || '(blank)') || 0) + reg);
        const ck = cname.toLowerCase();
        if (!cty.has(ck)) cty.set(ck, blankRow(cname));
        groups.forEach(g => {
          addInto(cty.get(ck), g);
          if (g.ageGroup != null) {
            if (!age.has(g.ageGroup)) age.set(g.ageGroup, blankRow(g.ageGroup));
            addInto(age.get(g.ageGroup), g);
            const key = ck + '|' + g.ageGroup;
            if (!cell.has(key)) cell.set(key, { ...blankRow(cname + ' · ' + g.ageGroup), county: cname, age: g.ageGroup });
            addInto(cell.get(key), g);
          }
        });
      });
    });
    const ord = a => { const i = AGE_ORDER.indexOf(a.name); return i < 0 ? 99 : i; };
    return {
      cleanup,
      counties: [...cty.values()].map(deriveRow).filter(c => c.registered > 0).sort((a, b) => b.registered - a.registered),
      ages: [...age.values()].map(deriveRow).sort((a, b) => ord(a) - ord(b)),
      cells: [...cell.values()].map(deriveRow).filter(c => c.registered > 0),
    };
  }

  function mergeCourses(listResps, breakdown) {
    const m = new Map();
    listResps.forEach(r => (r?.courses || []).forEach(c => { if (!m.has(c.courseId)) m.set(c.courseId, { courseId: c.courseId, title: c.title, internalTitle: c.internalTitle }); }));
    breakdown.forEach(c => { if (!m.has(c.courseId)) m.set(c.courseId, { courseId: c.courseId, title: c.title, internalTitle: c.internalTitle }); });
    return [...m.values()];
  }
  function mergeCourseBreakdown(resps) {
    const m = new Map();
    resps.forEach(r => (r?.courses || []).forEach(c => {
      const e = m.get(c.courseId) || { courseId: c.courseId, title: c.title, internalTitle: c.internalTitle, enrolled: 0, completed: 0, ages: {} };
      m.set(c.courseId, e);
      e.enrolled += n(c.totals?.enrolledUsers); e.completed += n(c.totals?.completedUsers);
      (c.ageGroups || []).forEach(a => {
        const x = e.ages[a.ageGroup] || (e.ages[a.ageGroup] = { enrolled: 0, completed: 0 });
        x.enrolled += n(a.enrolledUsers); x.completed += n(a.completedUsers);
      });
    }));
    return [...m.values()].sort((a, b) => b.enrolled - a.enrolled);
  }
  function defaultCourseId(courses) {
    const want = String(CFG.defaultCourse || '').trim().toLowerCase();
    const t = c => [c.title, c.internalTitle].filter(Boolean).map(x => String(x).trim().toLowerCase());
    const hit = want && (courses.find(c => t(c).includes(want)) || courses.find(c => t(c).some(x => x.includes(want))));
    return (hit || courses[0])?.courseId ?? null;
  }
  const courseTitle = c => c ? (c.title || c.internalTitle || ('Course ' + c.courseId)) : '—';

  // ── Dropout risk model (identical weights to the Truth Map) ──
  const RISK_WEIGHTS = { access: 35, assignment: 25, stall: 20, femaleAccess: 10, gender: 10 };
  const RISK_PARTS = {
    access: { label: 'Never logged in', color: '#6D28D9', action: 'ONBOARDING_OUTREACH' },
    assignment: { label: 'Logged in, not enrolled', color: '#2A5494', action: 'COURSE_ASSIGNMENT_FOLLOWUP' },
    stall: { label: 'Enrolled, not completing', color: '#5AADAD', action: 'REENGAGEMENT_CAMPAIGN' },
    femaleAccess: { label: 'Female access gap', color: '#8B5CF6', action: 'WOMENS_OUTREACH_PARTNERSHIP' },
    gender: { label: 'Low female share', color: '#80C5C5', action: 'WOMENS_OUTREACH_PARTNERSHIP' },
  };
  const riskBand = s => s >= 45 ? 'high' : s >= 25 ? 'medium' : 'low';
  function completionRates() {
    const cb = ST.courseBreakdown.find(c => c.courseId === ST.courseId);
    const overall = cb && cb.enrolled ? cb.completed / cb.enrolled : null;
    const byAge = {};
    if (cb) Object.entries(cb.ages).forEach(([a, x]) => { byAge[a] = x.enrolled ? x.completed / x.enrolled : overall; });
    return { overall, byAge };
  }
  function scoreRisk(r, estComp) {
    const clamp = v => Math.max(0, Math.min(1, v));
    const maleNliPct = pctOf(r.neverLoggedIn - r.neverLoggedInFemale, r.registered - r.registeredFemale);
    const sig = {
      access: clamp(n(r.neverLoggedInPct) / 100),
      assignment: r.loggedIn ? clamp((r.loggedIn - r.enrolled) / r.loggedIn) : 0,
      stall: r.enrolled && estComp != null ? clamp(1 - estComp) : 0,
      femaleAccess: r.femaleNeverLoggedInPct != null && maleNliPct != null ? clamp((r.femaleNeverLoggedInPct - maleNliPct) / 100) : 0,
      gender: r.femalePct != null ? clamp((45 - r.femalePct) / 45) : 0,
    };
    const parts = {}; let score = 0;
    Object.keys(RISK_WEIGHTS).forEach(k => { parts[k] = sig[k] * RISK_WEIGHTS[k]; score += parts[k]; });
    const driver = Object.keys(parts).reduce((a, b) => parts[b] > parts[a] ? b : a);
    const stalled = estComp != null ? Math.round(r.enrolled * (1 - estComp)) : 0;
    return {
      riskScore: Math.round(score), riskBand: riskBand(score), riskParts: parts, riskSignals: sig, riskDriver: driver,
      action: score < 15 ? 'MONITOR' : RISK_PARTS[driver].action,
      atRisk: r.neverLoggedIn + Math.max(0, r.loggedIn - r.enrolled) + stalled,
      estCompleted: r.enrolled - stalled,
      estCompletionPct: r.enrolled && estComp != null ? estComp * 100 : null,
      maleNeverLoggedInPct: maleNliPct,
    };
  }

  // ── Intervention rules (the code version of v_tm_county_interventions) ──
  const fp = v => v == null ? '—' : v.toFixed(1) + '%';
  const TRIGGER_RULES = [
    { code: 'ACTIVATION_CRISIS', label: 'Never logged in %', op: '>', threshold: 50, critical: 70, unit: '%', base: 'high', action: 'ONBOARDING_OUTREACH', cls: 'ActivationCrisisCounty',
      metric: r => r.neverLoggedInPct,
      why: r => `${fp(r.neverLoggedInPct)} of registered learners (${r.neverLoggedIn} of ${r.registered}) never logged in. The Learner→Session relationship was never triggered: device access or onboarding.` },
    { code: 'GENDER_GAP', label: 'Female % of registered', op: '<', threshold: 35, critical: 25, unit: '%', base: 'high', action: 'WOMENS_OUTREACH_PARTNERSHIP', cls: 'GenderGapCounty',
      metric: r => r.femalePct,
      why: r => `Only ${fp(r.femalePct)} of registered learners are female. The County's social context limits who can access, not learner capability.` },
    { code: 'FEMALE_ACCESS_GAP', label: 'Female − male never-logged-in', op: '>', threshold: 15, critical: 30, unit: 'pp', base: 'high', action: 'WOMENS_OUTREACH_PARTNERSHIP', cls: 'FemaleAccessGapCounty',
      metric: r => r.femaleNeverLoggedInPct != null && r.maleNeverLoggedInPct != null ? r.femaleNeverLoggedInPct - r.maleNeverLoggedInPct : null,
      why: r => `${fp(r.femaleNeverLoggedInPct)} of women never logged in vs ${fp(r.maleNeverLoggedInPct)} of men. Women register but can't get onto a device.` },
    { code: 'FEMALE_ENROLMENT_DROP', label: 'Female % drop, registered → enrolled', op: '>', threshold: 15, critical: 30, unit: 'pp', base: 'high', action: 'WOMENS_OUTREACH_PARTNERSHIP', cls: 'FemaleEnrolmentDropCounty',
      metric: r => r.femalePct != null && r.femaleEnrolledPct != null ? r.femalePct - r.femaleEnrolledPct : null,
      why: r => `Women are ${fp(r.femalePct)} of registrations but ${fp(r.femaleEnrolledPct)} of enrolments, so they drop out at course assignment.` },
    { code: 'LOW_ENROLMENT', label: 'Enrolment rate %', op: '<', threshold: 30, critical: 15, unit: '%', base: 'medium', action: 'COURSE_ASSIGNMENT_FOLLOWUP', cls: 'LowEnrolmentCounty',
      metric: r => r.enrolRatePct,
      why: r => `Only ${fp(r.enrolRatePct)} of registered learners are enrolled on this course. Learners are present, but the course hasn't been assigned to them.` },
    { code: 'STALLED_COHORT', label: 'Est. completion of enrolled %', op: '<', threshold: 30, critical: 15, unit: '%', base: 'medium', action: 'REENGAGEMENT_CAMPAIGN', cls: 'StalledCohortCounty',
      metric: r => r.estCompletionPct,
      why: r => `An estimated ${fp(r.estCompletionPct)} of enrolled learners complete (from this course's completion rate by age group). The enrolled cohort is stalling.` },
    { code: 'HIGH_DROPOUT_RISK', label: 'Dropout risk score', op: '>', threshold: 45, critical: 60, unit: '', base: 'high', action: 'FIELD_TEAM_VISIT', cls: 'HighRiskCounty',
      metric: r => r.riskScore,
      why: r => `Risk score ${r.riskScore}/100, mostly driven by "${RISK_PARTS[r.riskDriver].label.toLowerCase()}". About ${r.atRisk} learners are at risk.` },
  ];
  function deriveInterventions(counties) {
    const out = [];
    counties.filter(c => c.name !== TM.UNSPECIFIED && c.name !== 'Unknown').forEach(c => TRIGGER_RULES.forEach(rule => {
      const m = rule.metric(c);
      if (m == null || !isFinite(m)) return;
      const past = v => rule.op === '>' ? m > v : m < v;
      if (!past(rule.threshold)) return;
      out.push({ county: c.name, n: c.registered, trigger: rule.code, cls: rule.cls, label: rule.label, metric: m, threshold: rule.threshold, op: rule.op, unit: rule.unit,
        severity: past(rule.critical) ? 'critical' : rule.base, action: rule.action, rationale: rule.why(c) });
    }));
    const rank = { critical: 0, high: 1, medium: 2 };
    return out.sort((a, b) => rank[a.severity] - rank[b.severity] || b.n - a.n);
  }
  function enrichRows() {
    const cr = completionRates(), rate = a => cr.byAge[a] ?? cr.overall;
    ST.cells.forEach(c => Object.assign(c, scoreRisk(c, rate(c.age))));
    ST.ages.forEach(a => Object.assign(a, scoreRisk(a, rate(a.name))));
    ST.counties.forEach(c => {
      let e = 0, done = 0;
      ST.cells.filter(x => x.county === c.name).forEach(x => { const r = rate(x.age); if (r != null) { e += x.enrolled; done += x.enrolled * r; } });
      Object.assign(c, scoreRisk(c, e ? done / e : cr.overall));
    });
    ST.interventions = deriveInterventions(ST.counties);
    ST.counties.forEach(c => c.triggers = ST.interventions.filter(i => i.county === c.name));
  }
  function countryTotals() {
    const t = blankRow('All ' + (ST.entry?.divisionLabelPlural || 'counties').toLowerCase());
    ST.counties.forEach(c => ['registered', 'registeredFemale', 'enrolled', 'enrolledFemale', 'neverLoggedIn', 'neverLoggedInFemale'].forEach(k => t[k] += c[k]));
    const d = deriveRow(t);
    return Object.assign(d, scoreRisk(d, completionRates().overall));
  }

  // ── loaders ──
  const rawNames = () => (ST.entry?.raw || []).map(r => r.name);
  async function loadWorld() {
    ST.rawCountries = await TM.api('countries');
    ST.world = TM.aggregateCountries(ST.rawCountries);
  }
  // Loads course list + (slow) course breakdown. onLate fires when the breakdown arrives late.
  async function loadCountry(entry, { keepCourse = false, onLate } = {}) {
    const nav = ++ST.nav;
    const prevCourse = ST.courseId, same = ST.entry && ST.entry.key === entry.key;
    ST.entry = entry; ST.matrix = null; ST.matrixFor = null;
    const names = rawNames();
    const bdP = Promise.all(names.map(r => TM.api('courseBreakdown', { country: r })));
    bdP.catch(() => {});
    const listResps = await Promise.all(names.map(r => TM.api('courses', { country: r })));
    if (nav !== ST.nav) return false;
    const quick = await Promise.race([bdP.then(r => r, () => null), new Promise(res => setTimeout(() => res(undefined), 400))]);
    ST.cbPending = quick === undefined;
    ST.courseBreakdown = quick ? mergeCourseBreakdown(quick) : [];
    ST.courses = mergeCourses(listResps, ST.courseBreakdown);
    ST.courseId = keepCourse && same && ST.courses.some(c => c.courseId === prevCourse) ? prevCourse : defaultCourseId(ST.courses);
    if (ST.cbPending) bdP.then(resps => {
      if (nav !== ST.nav) return;
      ST.cbPending = false; ST.courseBreakdown = mergeCourseBreakdown(resps); ST.courses = mergeCourses(listResps, ST.courseBreakdown);
      enrichRows(); onLate && onLate();
    }, err => { if (nav !== ST.nav) return; ST.cbPending = false; onLate && onLate(err); });
    return true;
  }
  async function loadCourse() {
    const nav = ST.nav;
    ST.assessment = null; ST.assessmentErr = null; ST.cohort = null; ST.cohortErr = null;
    if (ST.courseId == null) { Object.assign(ST, { counties: [], ages: [], cells: [], interventions: [], cleanup: new Map() }); return; }
    const resps = await Promise.all(rawNames().map(r => TM.api('countyBreakdown', { country: r, courseId: ST.courseId, groupBy: 'ageGroup' })));
    if (nav !== ST.nav) return;
    Object.assign(ST, buildRows(resps, ST.entry.name));
    enrichRows();
  }

  // ── Assessment (assignment-scores) ──
  function mergeScoreBlocks(blocks) {
    const live = blocks.filter(Boolean);
    const sum = k => live.reduce((a, b) => a + n(b[k]), 0);
    const wavg = (k, w) => { const W = live.reduce((a, b) => a + (b[k] == null ? 0 : n(b[w])), 0); return W ? live.reduce((a, b) => a + (b[k] == null ? 0 : n(b[k]) * n(b[w])), 0) / W : null; };
    const cc = live.some(b => b.correctCount != null) ? sum('correctCount') : null, ic = live.some(b => b.incorrectCount != null) ? sum('incorrectCount') : null;
    return { averageScore: wavg('averageScore', 'studentsAttempted'), studentsAttempted: sum('studentsAttempted'), totalResponses: sum('totalResponses'),
      correctCount: cc, incorrectCount: ic, correctRatePercent: cc != null && (cc + ic) ? cc / (cc + ic) * 100 : null, averageTimeTaken: wavg('averageTimeTaken', 'totalResponses') };
  }
  function mergeScoreSets(sets) {
    const types = [...new Set(sets.flatMap(s => (s.responseTypes || []).map(r => r.responseType)))];
    return { overall: mergeScoreBlocks(sets.map(s => s.overall)),
      responseTypes: types.map(t => ({ responseType: t, ...mergeScoreBlocks(sets.map(s => (s.responseTypes || []).find(r => r.responseType === t))) })) };
  }
  async function loadAssessment() {
    const nav = ST.nav, courseId = ST.courseId;
    if (courseId == null) return;
    try {
      const all = await Promise.allSettled(rawNames().map(r => TM.api('assignmentScores', { country: r, courseId })));
      const resps = all.map(x => x.status === 'fulfilled' ? x.value : null);
      if (!resps.some(Boolean)) throw all.find(x => x.status === 'rejected')?.reason || new Error('no data');
      if (nav !== ST.nav || courseId !== ST.courseId) return;
      const cleaner = TM.regionCleaner(ST.entry.name), byCounty = new Map();
      resps.filter(Boolean).forEach(r => (r.counties || []).forEach(c => {
        const nm = cleaner.clean(c.county);
        if (!byCounty.has(nm)) byCounty.set(nm, []);
        byCounty.get(nm).push(c);
      }));
      ST.assessment = {
        totals: mergeScoreSets(resps.filter(Boolean).map(r => r.totals || {})),
        counties: [...byCounty.entries()].map(([county, sets]) => ({ county, ...mergeScoreSets(sets) })).sort((a, b) => b.overall.studentsAttempted - a.overall.studentsAttempted),
      };
    } catch (e) { if (nav === ST.nav) ST.assessmentErr = e; }
  }

  // ── Cohort progress (registration-month cohorts) ──
  const ymOf = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  const ymShift = (ym, k) => { let [y, m] = ym.split('-').map(Number); m += k; while (m < 1) { m += 12; y--; } while (m > 12) { m -= 12; y++; } return `${y}-${String(m).padStart(2, '0')}`; };
  const ymDiff = (a, b) => { const [y1, m1] = a.split('-').map(Number), [y2, m2] = b.split('-').map(Number); return (y2 - y1) * 12 + (m2 - m1); };
  const CO_FIELDS = ['registeredUsers', 'registeredFemaleUsers', 'enrolledUsers', 'enrolledFemaleUsers', 'completedUsers', 'completedFemaleUsers'];
  const coBlank = () => Object.fromEntries(CO_FIELDS.map(k => [k, 0]));
  const coAdd = (a, b) => { CO_FIELDS.forEach(k => a[k] += n(b?.[k])); return a; };
  function cohortRange() {
    if (!ST.cohortRange) { const to = ymOf(new Date()); ST.cohortRange = { from: ymShift(to, -((CFG.cohortMonths || 12) - 1)), to }; }
    return ST.cohortRange;
  }
  async function loadCohort() {
    const nav = ST.nav, courseId = ST.courseId, { from, to } = cohortRange();
    if (courseId == null) return;
    try {
      const all = await Promise.allSettled(rawNames().map(r => TM.api('cohortProgress', { country: r, courseId, from, to })));
      const resps = all.map(x => x.status === 'fulfilled' ? x.value : null);
      if (!resps.some(Boolean)) throw all.find(x => x.status === 'rejected')?.reason || new Error('no data');
      if (nav !== ST.nav || courseId !== ST.courseId) return;
      const months = []; for (let m = from; m <= to; m = ymShift(m, 1)) months.push(m);
      const cleaner = TM.regionCleaner(ST.entry.name);
      const byMonth = Object.fromEntries(months.map(m => [m, coBlank()]));
      const byAge = {}, byCounty = new Map(), countyMonth = new Map();
      resps.filter(Boolean).forEach(r => (r.counties || []).forEach(c => {
        const nm = cleaner.clean(c.county);
        if (!byCounty.has(nm)) byCounty.set(nm, coBlank());
        coAdd(byCounty.get(nm), c.totals);
        (c.months || []).forEach(mo => {
          if (byMonth[mo.month]) coAdd(byMonth[mo.month], mo.totals);
          const k = nm + '|' + mo.month; if (!countyMonth.has(k)) countyMonth.set(k, coBlank()); coAdd(countyMonth.get(k), mo.totals);
          (mo.ageGroups || []).forEach(a => { byAge[a.ageGroup] ??= Object.fromEntries(months.map(m => [m, coBlank()])); if (byAge[a.ageGroup][mo.month]) coAdd(byAge[a.ageGroup][mo.month], a); });
        });
      }));
      const totals = coBlank(); Object.values(byMonth).forEach(x => coAdd(totals, x));
      ST.cohort = { from, to, months, byMonth, byAge, totals,
        counties: [...byCounty.entries()].map(([county, t]) => ({ county, ...t })).filter(c => c.registeredUsers > 0).sort((a, b) => b.registeredUsers - a.registeredUsers),
        countyMonth };
    } catch (e) { if (nav === ST.nav) ST.cohortErr = e; }
  }

  // ── County × Course matrix: county-breakdown for the biggest courses ──
  async function loadMatrix() {
    const nav = ST.nav, key = ST.entry.key;
    const pool = (ST.courseBreakdown.length ? ST.courseBreakdown.filter(c => c.enrolled > 0) : ST.courses).slice(0, CFG.matrixCourses || 8);
    const results = await Promise.all(pool.map(async c => {
      try {
        const resps = await Promise.all(rawNames().map(r => TM.api('countyBreakdown', { country: r, courseId: c.courseId, groupBy: 'ageGroup' })));
        return { course: c, rows: buildRows(resps, ST.entry.name).counties };
      } catch (e) { return { course: c, rows: [], err: e }; }
    }));
    if (nav !== ST.nav) return;
    ST.matrix = results; ST.matrixFor = key;
  }

  function pearson(xs, ys) {
    const k = xs.length; if (k < 3) return null;
    const mx = xs.reduce((a, b) => a + b, 0) / k, my = ys.reduce((a, b) => a + b, 0) / k;
    let sxy = 0, sxx = 0, syy = 0;
    for (let i = 0; i < k; i++) { sxy += (xs[i] - mx) * (ys[i] - my); sxx += (xs[i] - mx) ** 2; syy += (ys[i] - my) ** 2; }
    return sxx && syy ? sxy / Math.sqrt(sxx * syy) : null;
  }

  Object.assign(TM, {
    n, pctOf, fp, AGE_ORDER, LOW_N, RISK_WEIGHTS, RISK_PARTS, TRIGGER_RULES, courseTitle, countryTotals, completionRates,
    loadWorld, loadCountry, loadCourse, loadAssessment, loadCohort, loadMatrix, cohortRange, ymOf, ymShift, ymDiff, pearson, enrichRows,
  });
})();
