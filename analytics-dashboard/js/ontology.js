// ══════════════════════════════════════════════════════════════
// ONTOLOGY — the Truth Map Learning Ontology (tm:).
//   TBox  : classes, object / datatype properties, axioms (OWL-style)
//   ABox  : individuals built from the live API answers
//   Rules : SWRL-style rules evaluated in the browser → inferred triples
//   Export: JSON-LD and Turtle of TBox + ABox + inferences
// ══════════════════════════════════════════════════════════════
(function () {
  const NS = 'https://oiedu.co.uk/ontology/truth-map#';

  // ── TBox: classes ──
  // group drives colour and position in the schema diagram
  const CLASSES = [
    { id: 'Agent', group: 'core', desc: 'Something that acts: a person or an organisation.' },
    { id: 'Organisation', parent: 'Agent', group: 'actor', desc: 'Partner organisation that registers learners and assigns courses. Signing in scopes every answer to its organisations.' },
    { id: 'Learner', parent: 'Agent', group: 'actor', desc: 'A registered person. The API exposes learners only as counts (registeredUsers), never as individuals.' },
    { id: 'Place', group: 'core', desc: 'A geographic area.' },
    { id: 'Country', parent: 'Place', group: 'place', desc: 'Country value from the user record, merged across spellings (KENYA, Kenya, a county typed as country).' },
    { id: 'County', parent: 'Place', group: 'place', desc: 'First-level division (county / province / district), cleaned from free text.' },
    { id: 'LearningResource', group: 'core', desc: 'Something a learner learns from.' },
    { id: 'Course', parent: 'LearningResource', group: 'learning', desc: 'A course (track) offered to learners in a country.' },
    { id: 'Assessment', parent: 'LearningResource', group: 'learning', desc: 'The scored assignments of one course.' },
    { id: 'ResponseType', group: 'learning', desc: 'Question format: mcq, true_false, ordering, match_following, fill_in_blanks, word_quest, open_question.' },
    { id: 'Event', group: 'core', desc: 'Something that happens to a learner at a point in time.' },
    { id: 'Session', parent: 'Event', group: 'event', desc: 'A log-in. A learner with no Session is "never logged in".' },
    { id: 'Enrollment', parent: 'Event', group: 'event', desc: 'Assignment of a learner to one course.' },
    { id: 'Completion', parent: 'Event', group: 'event', desc: 'Finishing a course. Awards a credential.' },
    { id: 'Dimension', group: 'core', desc: 'A way of slicing learners.' },
    { id: 'AgeGroup', parent: 'Dimension', group: 'dimension', desc: 'Teen · Youth · Young Adult · Adult · Unknown.' },
    { id: 'Gender', parent: 'Dimension', group: 'dimension', desc: 'Female / male, from registeredFemaleUsers etc.' },
    { id: 'CohortMonth', parent: 'Dimension', group: 'dimension', desc: 'Calendar month in which a learner registered.' },
    { id: 'FunnelStage', group: 'analytic', desc: 'Registered → Logged in → Enrolled → Completed. Ordered by tm:precedes.' },
    { id: 'RiskSignal', group: 'analytic', desc: 'One broken relationship that contributes to dropout risk (5 signals, weighted).' },
    { id: 'RiskBand', group: 'analytic', desc: 'High (≥45) · Medium (25–45) · Low (<25).' },
    { id: 'InterventionTrigger', group: 'analytic', desc: 'A rule that fires on a county when a metric crosses a threshold.' },
    { id: 'Action', group: 'analytic', desc: 'Programme response recommended by a trigger.' },
    // ── open-data extension (World Bank, Gapminder, KLMIS, IODA, GDACS) ──
    { id: 'Province', parent: 'Place', group: 'place', desc: 'Kenya former province: the unit IODA reports internet outages for. Groups counties.' },
    { id: 'DataSource', group: 'external', desc: 'Where a fact came from: Truth Map API, World Bank, Gapminder, KLMIS, IODA or GDACS. Every external fact carries tm:fromSource.' },
    { id: 'DevelopmentIndicator', group: 'external', desc: 'A national indicator for one year (internet use, mobile subscriptions, electricity, youth unemployment, NEET, GDP).' },
    { id: 'InternetOutage', parent: 'Event', group: 'external', desc: 'An internet connectivity outage detected by IODA (BGP, active probing, telescope) in a region.' },
    { id: 'Hazard', parent: 'Event', group: 'external', desc: 'A natural disaster event from GDACS: flood, drought, cyclone, earthquake, volcano, wildfire.' },
    { id: 'Vacancy', group: 'external', desc: 'Advertised job demand in a county (KLMIS vacancy intelligence).' },
    { id: 'Sector', group: 'external', desc: 'Economic sector of a vacancy (ISIC-style, from KLMIS).' },
    { id: 'Skill', group: 'external', desc: 'A skill employers ask for in vacancies (KLMIS).' },
  ];
  // Defined (inferred) classes: membership is computed by the reasoner, never asserted
  const DEFINED = [
    { id: 'ActivationCrisisCounty', dl: 'County ⊓ ∃neverLoggedInPct.[>50]', trigger: 'ACTIVATION_CRISIS' },
    { id: 'GenderGapCounty', dl: 'County ⊓ ∃femalePct.[<35]', trigger: 'GENDER_GAP' },
    { id: 'FemaleAccessGapCounty', dl: 'County ⊓ ∃(femaleNeverLoggedInPct − maleNeverLoggedInPct).[>15]', trigger: 'FEMALE_ACCESS_GAP' },
    { id: 'FemaleEnrolmentDropCounty', dl: 'County ⊓ ∃(femalePct − femaleEnrolledPct).[>15]', trigger: 'FEMALE_ENROLMENT_DROP' },
    { id: 'LowEnrolmentCounty', dl: 'County ⊓ ∃enrolRatePct.[<30]', trigger: 'LOW_ENROLMENT' },
    { id: 'StalledCohortCounty', dl: 'County ⊓ ∃estCompletionPct.[<30]', trigger: 'STALLED_COHORT' },
    { id: 'HighRiskCounty', dl: 'County ⊓ ∃riskScore.[>45]', trigger: 'HIGH_DROPOUT_RISK' },
    { id: 'ParityCounty', dl: 'County ⊓ ∃femalePct.[≥45]', test: c => c.femalePct != null && c.femalePct >= 45 },
    { id: 'StrongActivationCounty', dl: 'County ⊓ ∃loggedInPct.[≥60]', test: c => c.loggedInPct != null && c.loggedInPct >= 60 },
    { id: 'SmallSampleCounty', dl: 'County ⊓ ∃registeredUsers.[<10]', test: c => c.registered < 10 },
    { id: 'InterventionCounty', dl: 'County ⊓ ∃firesTrigger.InterventionTrigger', test: c => (c.triggers || []).length > 0 },
    // open-data defined classes: x = the county's Priority Index record (TM.ADV)
    { id: 'ConnectivityConstrainedCounty', dl: 'County ⊓ ∃inProvince.(∃affectedByOutage.InternetOutage ≥ median) ⊓ ∃neverLoggedInPct.[>50]', test: (c, x) => x?.sig.connectivity != null && x.sig.connectivity >= .5 && c.neverLoggedInPct > 50 },
    { id: 'HighDemandCounty', dl: 'County ⊓ ∃vacanciesPer100Learners.[top third, log scale]', test: (c, x) => x?.sig.demandGap != null && x.sig.demandGap <= 1 / 3 },
    { id: 'ConvergenceCounty', dl: 'County ⊓ ≥3 adverseSignal.RiskSignal (signal ≥ 0.5)', test: (c, x) => !!x?.convergence },
  ];

  // ── TBox: object properties ──
  const OBJ_PROPS = [
    { id: 'hasDivision', domain: 'Country', range: 'County', inverse: 'locatedIn', src: 'county-breakdown' },
    { id: 'locatedIn', domain: 'County', range: 'Country', chars: ['functional'], inverse: 'hasDivision', src: 'county-breakdown' },
    { id: 'hasLearner', domain: 'County', range: 'Learner', src: 'county-breakdown · registeredUsers' },
    { id: 'memberOf', domain: 'Learner', range: 'Organisation', src: '/me · orgIds' },
    { id: 'logsIn', domain: 'Learner', range: 'Session', src: 'county-breakdown · neverLoggedInUsers (absence)' },
    { id: 'enrolledIn', domain: 'Learner', range: 'Enrollment', src: 'county-breakdown · enrolledUsers' },
    { id: 'forCourse', domain: 'Enrollment', range: 'Course', chars: ['functional'], src: 'courseId' },
    { id: 'resultsIn', domain: 'Enrollment', range: 'Completion', src: 'course-breakdown · completedUsers' },
    { id: 'offeredIn', domain: 'Course', range: 'Country', src: 'countries/courses' },
    { id: 'assessedBy', domain: 'Course', range: 'Assessment', src: 'assignment-scores' },
    { id: 'hasResponseType', domain: 'Assessment', range: 'ResponseType', src: 'assignment-scores · responseTypes' },
    { id: 'inAgeGroup', domain: 'Learner', range: 'AgeGroup', chars: ['functional'], src: 'groupBy=ageGroup' },
    { id: 'hasGender', domain: 'Learner', range: 'Gender', chars: ['functional'], src: '*FemaleUsers fields' },
    { id: 'registeredIn', domain: 'Learner', range: 'CohortMonth', chars: ['functional'], src: 'cohort-progress' },
    { id: 'precedes', domain: 'FunnelStage', range: 'FunnelStage', chars: ['transitive', 'asymmetric'], src: 'model' },
    { id: 'hasRiskBand', domain: 'County', range: 'RiskBand', chars: ['functional'], src: 'risk model' },
    { id: 'drivenBy', domain: 'County', range: 'RiskSignal', src: 'risk model' },
    { id: 'firesTrigger', domain: 'County', range: 'InterventionTrigger', src: 'intervention rules' },
    { id: 'recommends', domain: 'InterventionTrigger', range: 'Action', src: 'intervention rules' },
    { id: 'needsAction', domain: 'County', range: 'Action', chain: ['firesTrigger', 'recommends'], src: 'property chain' },
    { id: 'mitigates', domain: 'Action', range: 'RiskSignal', src: 'risk model' },
    { id: 'inProvince', domain: 'County', range: 'Province', chars: ['functional'], src: 'Kenya county → former province' },
    { id: 'hasVacancyDemand', domain: 'County', range: 'Vacancy', src: 'KLMIS · counties' },
    { id: 'inSector', domain: 'Vacancy', range: 'Sector', src: 'KLMIS · top_sector' },
    { id: 'demandsSkill', domain: 'Vacancy', range: 'Skill', src: 'KLMIS · skills' },
    { id: 'affectedByOutage', domain: 'Province', range: 'InternetOutage', src: 'IODA · outages/events' },
    { id: 'exposedTo', domain: 'Country', range: 'Hazard', src: 'GDACS · events' },
    { id: 'hasIndicator', domain: 'Country', range: 'DevelopmentIndicator', src: 'World Bank · Gapminder' },
    { id: 'fromSource', domain: 'DevelopmentIndicator', range: 'DataSource', src: 'provenance' },
  ];
  // ── TBox: datatype properties (with the API field each one comes from) ──
  const DATA_PROPS = [
    ['registeredUsers', 'County', 'xsd:integer', 'county-breakdown', 'registeredUsers'],
    ['registeredFemaleUsers', 'County', 'xsd:integer', 'county-breakdown', 'registeredFemaleUsers'],
    ['enrolledUsers', 'County', 'xsd:integer', 'county-breakdown', 'enrolledUsers'],
    ['neverLoggedInUsers', 'County', 'xsd:integer', 'county-breakdown', 'neverLoggedInUsers'],
    ['loggedInPct', 'County', 'xsd:decimal', 'derived', '(registered − neverLoggedIn) ÷ registered'],
    ['neverLoggedInPct', 'County', 'xsd:decimal', 'derived', 'neverLoggedIn ÷ registered'],
    ['enrolRatePct', 'County', 'xsd:decimal', 'derived', 'enrolled ÷ registered'],
    ['femalePct', 'County', 'xsd:decimal', 'derived', 'registeredFemale ÷ registered'],
    ['femaleEnrolledPct', 'County', 'xsd:decimal', 'derived', 'enrolledFemale ÷ enrolled'],
    ['estCompletionPct', 'County', 'xsd:decimal', 'derived', 'course completion rate by age, weighted by the county age mix'],
    ['riskScore', 'County', 'xsd:integer', 'derived', 'Σ weight × signal (0–100)'],
    ['completedUsers', 'Course', 'xsd:integer', 'course-breakdown', 'totals.completedUsers'],
    ['averageScore', 'Assessment', 'xsd:decimal', 'assignment-scores', 'overall.averageScore'],
    ['correctRatePercent', 'Assessment', 'xsd:decimal', 'assignment-scores', 'overall.correctRatePercent'],
    ['averageTimeTaken', 'ResponseType', 'xsd:decimal', 'assignment-scores', 'responseTypes[].averageTimeTaken'],
    ['vacancies', 'County', 'xsd:integer', 'KLMIS', 'counties[].count'],
    ['vacanciesPer100Learners', 'County', 'xsd:decimal', 'derived', '(vacancies + 100 × national rate) ÷ (registered + 100) × 100 (empirical-Bayes smoothed)'],
    ['priorityIndex', 'County', 'xsd:integer', 'derived', 'Σ weight × signal over 6 signals, rescaled to available ones'],
    ['outageEvents', 'Province', 'xsd:integer', 'IODA', 'outage events in the last 365 days'],
    ['indicatorValue', 'DevelopmentIndicator', 'xsd:decimal', 'World Bank', 'value'],
    ['year', 'DevelopmentIndicator', 'xsd:gYear', 'World Bank', 'date'],
    ['alertLevel', 'Hazard', 'xsd:string', 'GDACS', 'alertlevel'],
  ];
  const STAGES = ['Registered', 'LoggedIn', 'Enrolled', 'Completed'];
  const ACTION_MITIGATES = {
    ONBOARDING_OUTREACH: ['access'], COURSE_ASSIGNMENT_FOLLOWUP: ['assignment'], REENGAGEMENT_CAMPAIGN: ['stall'],
    WOMENS_OUTREACH_PARTNERSHIP: ['femaleAccess', 'gender'], FIELD_TEAM_VISIT: ['access', 'assignment', 'stall'], MONITOR: [],
  };

  // ── IRIs ──
  const slug = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9]+/g, '_').replace(/^_|_$/g, '');
  const iri = {
    country: e => 'country/' + slug(e.name), county: (e, c) => 'county/' + slug(e.name) + '/' + slug(c),
    course: id => 'course/' + id, age: a => 'age/' + slug(a), trigger: t => 'trigger/' + t, action: a => 'action/' + a,
    signal: s => 'signal/' + s, band: b => 'band/' + b, stage: s => 'stage/' + s, rtype: t => 'responseType/' + t,
    assessment: id => 'assessment/course_' + id, month: m => 'cohort/' + m, org: id => 'org/' + id,
    province: p => 'province/' + slug(p), source: k => 'source/' + k, indicator: (e, k) => 'indicator/' + slug(e.name) + '/' + k,
    hazard: h => 'hazard/' + slug(h.type + '_' + h.from.toISOString().slice(0, 10) + '_' + h.name).slice(0, 80), vacancy: c => 'vacancy/' + slug(c),
    sector: s => 'sector/' + slug(s).slice(0, 60), outage: (p, i) => 'outage/' + slug(p) + '/' + i,
  };

  // ── Build the ABox from the current state, then run the reasoner ──
  function build() {
    const ST = TM.ST, e = ST.entry;
    const T = [];            // asserted triples [s, p, o, isLiteral]
    const I = [];            // inferred triples [s, p, o, isLiteral, rule]
    const nodes = new Map(); // for the knowledge graph
    const node = (id, cls, label, extra = {}) => { if (!nodes.has(id)) nodes.set(id, { id, cls, label, ...extra }); return nodes.get(id); };
    const add = (s, p, o, lit = false) => T.push([s, p, o, lit]);
    const infer = (s, p, o, rule, lit = false) => I.push([s, p, o, lit, rule]);
    if (!e) return { T, I, nodes: [], links: [] };
    const ADV = TM.ADV, EXT = TM.EXT;
    let PIX = {};
    try { if (ADV && ST.counties.length) PIX = Object.fromEntries(ADV.priorityIndex().map(r => [r.name, r])); } catch (err) { console.warn('[Analytics] priority index', err); }

    // ── open-data facts, each tied to its tm:DataSource ──
    function externalFacts() {
      if (!ADV || !EXT) return;
      const cIri = iri.country(e);
      Object.entries(EXT.SOURCES).forEach(([k, s]) => { add(iri.source(k), 'rdf:type', 'tm:DataSource'); add(iri.source(k), 'rdfs:label', s.name, true); add(iri.source(k), 'tm:licence', s.licence, true); });
      const me = ADV.prog?.find(p => p.entry.key === e.key);
      if (me) Object.values(EXT.WB_IND).forEach(m => { const l = me[m.key]; if (!l) return;
        const id = iri.indicator(e, m.key); add(cIri, 'tm:hasIndicator', id); add(id, 'rdf:type', 'tm:DevelopmentIndicator'); add(id, 'rdfs:label', m.label, true);
        add(id, 'tm:indicatorValue', +(+l.value).toFixed(2), true); add(id, 'tm:year', l.year, true); add(id, 'tm:fromSource', iri.source('worldbank')); });
      (ADV.gdacs || []).forEach(h => { const id = iri.hazard(h); add(cIri, 'tm:exposedTo', id); add(id, 'rdf:type', 'tm:Hazard'); add(id, 'rdfs:label', h.type + ': ' + h.name, true); add(id, 'tm:alertLevel', h.alert, true); add(id, 'tm:fromSource', iri.source('gdacs')); });
      if (ADV.isKenya()) {
        ADV.provinceRollup().forEach(p => { const id = iri.province(p.name); add(id, 'rdf:type', 'tm:Province'); add(id, 'rdfs:label', p.name, true); add(id, 'tm:outageEvents', p.events, true); add(id, 'tm:fromSource', iri.source('ioda'));
          if (p.events > 0) infer(id, 'tm:affectedByOutage', iri.outage(p.name, 'last365d'), 'IODA events > 0'); });
        ST.counties.forEach(c => { const pv = ADV.PROVINCE[c.name]; if (pv) add(iri.county(e, c.name), 'tm:inProvince', iri.province(pv)); });
        Object.values(ADV.klmis?.byCounty || {}).forEach(v => { const cid = iri.county(e, v.name), vid = iri.vacancy(v.name);
          add(cid, 'tm:hasVacancyDemand', vid); add(vid, 'rdf:type', 'tm:Vacancy'); add(cid, 'tm:vacancies', v.vacancies, true); add(vid, 'tm:fromSource', iri.source('klmis'));
          if (v.topSector) { add(vid, 'tm:inSector', iri.sector(v.topSector)); add(iri.sector(v.topSector), 'rdf:type', 'tm:Sector'); add(iri.sector(v.topSector), 'rdfs:label', v.topSector, true); } });
        Object.values(PIX).forEach(x => x.vacPer100Adj != null && isFinite(x.vacPer100Adj) && infer(iri.county(e, x.name), 'tm:vacanciesPer100Learners', +x.vacPer100Adj.toFixed(2), 'derivation rule', true));
      }
    }

    const cIri = iri.country(e);
    node(cIri, 'Country', e.label, { value: e.registered });
    add(cIri, 'rdf:type', 'tm:Country'); add(cIri, 'rdfs:label', e.label, true);
    add(cIri, 'tm:registeredUsers', e.registered, true);
    e.raw.forEach(r => add(cIri, 'tm:sourceValue', r.name, true));

    // funnel stages
    STAGES.forEach((s, i) => {
      add(iri.stage(s), 'rdf:type', 'tm:FunnelStage');
      if (i < STAGES.length - 1) add(iri.stage(s), 'tm:precedes', iri.stage(STAGES[i + 1]));
    });
    // transitive closure of precedes (rule: transitivity)
    for (let i = 0; i < STAGES.length; i++) for (let j = i + 2; j < STAGES.length; j++)
      infer(iri.stage(STAGES[i]), 'tm:precedes', iri.stage(STAGES[j]), 'owl:TransitiveProperty(precedes)');

    // courses
    const sel = ST.courseId;
    const cbBy = new Map(ST.courseBreakdown.map(c => [c.courseId, c]));
    ST.courses.forEach(c => {
      const id = iri.course(c.courseId), cb = cbBy.get(c.courseId);
      add(id, 'rdf:type', 'tm:Course'); add(id, 'rdfs:label', TM.courseTitle(c), true); add(id, 'tm:offeredIn', cIri);
      if (cb) { add(id, 'tm:enrolledUsers', cb.enrolled, true); add(id, 'tm:completedUsers', cb.completed, true); }
      if (c.courseId === sel || (cb && cb.enrolled > 0 && [...cbBy.values()].indexOf(cb) < 8))
        node(id, 'Course', TM.courseTitle(c), { value: cb ? cb.enrolled : 0, selected: c.courseId === sel, completed: cb?.completed });
    });
    // age groups (selected course)
    ST.ages.forEach(a => {
      const id = iri.age(a.name);
      add(id, 'rdf:type', 'tm:AgeGroup'); add(id, 'rdfs:label', a.name, true);
      node(id, 'AgeGroup', a.name, { value: a.registered, row: a });
    });
    // risk signals, bands, triggers, actions
    Object.entries(TM.RISK_PARTS).forEach(([k, p]) => { add(iri.signal(k), 'rdf:type', 'tm:RiskSignal'); add(iri.signal(k), 'rdfs:label', p.label, true); add(iri.signal(k), 'tm:weight', TM.RISK_WEIGHTS[k], true); });
    ['high', 'medium', 'low'].forEach(b => add(iri.band(b), 'rdf:type', 'tm:RiskBand'));
    TM.TRIGGER_RULES.forEach(r => {
      add(iri.trigger(r.code), 'rdf:type', 'tm:InterventionTrigger'); add(iri.trigger(r.code), 'tm:recommends', iri.action(r.action));
      add(iri.trigger(r.code), 'tm:threshold', r.threshold, true);
    });
    Object.entries(ACTION_MITIGATES).forEach(([a, sigs]) => { add(iri.action(a), 'rdf:type', 'tm:Action'); sigs.forEach(s => add(iri.action(a), 'tm:mitigates', iri.signal(s))); });

    // counties
    ST.counties.forEach(c => {
      const id = iri.county(e, c.name);
      node(id, 'County', c.name, { value: c.registered, row: c });
      add(id, 'rdf:type', 'tm:County'); add(id, 'rdfs:label', c.name, true);
      add(cIri, 'tm:hasDivision', id);
      infer(id, 'tm:locatedIn', cIri, 'owl:inverseOf(hasDivision, locatedIn)');
      [['registeredUsers', c.registered], ['registeredFemaleUsers', c.registeredFemale], ['enrolledUsers', c.enrolled], ['neverLoggedInUsers', c.neverLoggedIn]]
        .forEach(([p, v]) => add(id, 'tm:' + p, v, true));
      [['loggedInPct', c.loggedInPct], ['neverLoggedInPct', c.neverLoggedInPct], ['enrolRatePct', c.enrolRatePct], ['femalePct', c.femalePct],
        ['femaleEnrolledPct', c.femaleEnrolledPct], ['estCompletionPct', c.estCompletionPct], ['riskScore', c.riskScore]]
        .forEach(([p, v]) => v != null && isFinite(v) && infer(id, 'tm:' + p, +(+v).toFixed(2), 'derivation rule', true));
      infer(id, 'tm:hasRiskBand', iri.band(c.riskBand), 'R-band: riskScore ≥45 high · ≥25 medium');
      infer(id, 'tm:drivenBy', iri.signal(c.riskDriver), 'R-driver: argmax(weight × signal)');
      (c.triggers || []).forEach(t => {
        infer(id, 'tm:firesTrigger', iri.trigger(t.trigger), `SWRL ${t.trigger}: ${t.label} ${t.op} ${t.threshold}${t.unit}`);
        infer(id, 'rdf:type', 'tm:' + t.cls, `DL ${t.cls}`);
        infer(id, 'tm:needsAction', iri.action(t.action), 'property chain firesTrigger ∘ recommends');
      });
      DEFINED.filter(d => d.test && d.test(c, PIX[c.name])).forEach(d => infer(id, 'rdf:type', 'tm:' + d.id, 'DL ' + d.id));
      if (PIX[c.name]) infer(id, 'tm:priorityIndex', PIX[c.name].index, 'Priority Index (weighted, open data)', true);
    });
    externalFacts();

    // assessment
    if (ST.assessment && sel != null) {
      const aId = iri.assessment(sel), A = ST.assessment.totals;
      add(iri.course(sel), 'tm:assessedBy', aId); add(aId, 'rdf:type', 'tm:Assessment');
      if (A.overall.averageScore != null) add(aId, 'tm:averageScore', +A.overall.averageScore.toFixed(2), true);
      if (A.overall.correctRatePercent != null) add(aId, 'tm:correctRatePercent', +A.overall.correctRatePercent.toFixed(2), true);
      node(aId, 'Assessment', 'Assessment', { value: A.overall.studentsAttempted, row: A.overall });
      A.responseTypes.forEach(r => {
        const id = iri.rtype(r.responseType);
        add(aId, 'tm:hasResponseType', id); add(id, 'rdf:type', 'tm:ResponseType');
        if (r.averageScore != null) add(id, 'tm:averageScore', +r.averageScore.toFixed(2), true);
        node(id, 'ResponseType', r.responseType.replace(/_/g, ' '), { value: r.totalResponses, row: r });
      });
    }
    // cohorts
    if (ST.cohort) ST.cohort.months.forEach(m => {
      const x = ST.cohort.byMonth[m]; add(iri.month(m), 'rdf:type', 'tm:CohortMonth');
      add(iri.month(m), 'tm:registeredUsers', x.registeredUsers, true); add(iri.month(m), 'tm:completedUsers', x.completedUsers, true);
    });
    // organisations (signed in)
    (TM.SESSION?.orgs || []).forEach(o => { add(iri.org(o.id), 'rdf:type', 'tm:Organisation'); add(iri.org(o.id), 'rdfs:label', o.name, true); });

    // ── knowledge-graph links (asserted + inferred, between visible nodes) ──
    const links = [];
    const link = (s, t, p, kind = 'asserted', w = 1) => { if (nodes.has(s) && nodes.has(t)) links.push({ source: s, target: t, p, kind, w }); };
    const firing = new Set(), acting = new Set();
    ST.counties.forEach(c => (c.triggers || []).forEach(t => { firing.add(t.trigger); acting.add(t.action); }));
    TM.TRIGGER_RULES.filter(r => firing.has(r.code)).forEach(r => node(iri.trigger(r.code), 'InterventionTrigger', r.code.replace(/_/g, ' '), { value: ST.interventions.filter(i => i.trigger === r.code).length, rule: r }));
    [...acting].forEach(a => node(iri.action(a), 'Action', a.replace(/_/g, ' '), { value: ST.interventions.filter(i => i.action === a).length }));
    const drivers = new Set(ST.counties.map(c => c.riskDriver));
    [...drivers].forEach(k => node(iri.signal(k), 'RiskSignal', TM.RISK_PARTS[k].label, { value: ST.counties.filter(c => c.riskDriver === k).length }));
    ['high', 'medium', 'low'].forEach(b => { const k = ST.counties.filter(c => c.riskBand === b).length; if (k) node(iri.band(b), 'RiskBand', b + ' risk', { value: k, band: b }); });

    ST.counties.forEach(c => {
      const id = iri.county(e, c.name);
      link(cIri, id, 'hasDivision', 'asserted', c.registered);
      link(id, iri.band(c.riskBand), 'hasRiskBand', 'inferred');
      link(id, iri.signal(c.riskDriver), 'drivenBy', 'inferred');
      (c.triggers || []).forEach(t => link(id, iri.trigger(t.trigger), 'firesTrigger', 'inferred'));
    });
    TM.TRIGGER_RULES.forEach(r => link(iri.trigger(r.code), iri.action(r.action), 'recommends'));
    Object.entries(ACTION_MITIGATES).forEach(([a, s]) => s.forEach(k => link(iri.action(a), iri.signal(k), 'mitigates')));
    ST.courses.forEach(c => link(iri.course(c.courseId), cIri, 'offeredIn'));
    if (sel != null) ST.ages.forEach(a => link(iri.course(sel), iri.age(a.name), 'enrolsAgeGroup', 'asserted', a.enrolled));
    if (ST.assessment && sel != null) {
      link(iri.course(sel), iri.assessment(sel), 'assessedBy');
      ST.assessment.totals.responseTypes.forEach(r => link(iri.assessment(sel), iri.rtype(r.responseType), 'hasResponseType'));
    }
    return { T, I, nodes: [...nodes.values()], links };
  }

  // ── Exports ──
  const curie = s => /^(rdf|rdfs|owl|xsd|tm):/.test(s) ? s : 'tm:' + s;
  // Turtle prefixed names can't contain "/", so individuals are written as full IRIs
  const ttlName = s => { const c = curie(s); return c.includes('/') ? `<${NS}${c.slice(3)}>` : c; };
  const ttlTerm = (o, lit) => {
    if (!lit) return ttlName(o);
    if (typeof o === 'number') return Number.isInteger(o) ? String(o) : `"${o}"^^xsd:decimal`;
    return JSON.stringify(String(o));
  };
  function tboxTurtle() {
    const out = [];
    out.push('tm:TruthMapOntology a owl:Ontology ; rdfs:label "Truth Map Learning Ontology" .', '');
    CLASSES.forEach(c => out.push(`tm:${c.id} a owl:Class${c.parent ? ` ; rdfs:subClassOf tm:${c.parent}` : ''} ; rdfs:comment ${JSON.stringify(c.desc)} .`));
    DEFINED.forEach(d => out.push(`tm:${d.id} a owl:Class ; rdfs:subClassOf tm:County ; rdfs:comment ${JSON.stringify('Defined: ' + d.dl)} .`));
    out.push('');
    OBJ_PROPS.forEach(p => {
      const ch = (p.chars || []).map(x => ' , owl:' + ({ functional: 'FunctionalProperty', transitive: 'TransitiveProperty', asymmetric: 'AsymmetricProperty' }[x])).join('');
      out.push(`tm:${p.id} a owl:ObjectProperty${ch} ; rdfs:domain tm:${p.domain} ; rdfs:range tm:${p.range}` +
        (p.inverse ? ` ; owl:inverseOf tm:${p.inverse}` : '') + (p.chain ? ` ; owl:propertyChainAxiom ( ${p.chain.map(x => 'tm:' + x).join(' ')} )` : '') + ' .');
    });
    DATA_PROPS.forEach(([id, d, r]) => out.push(`tm:${id} a owl:DatatypeProperty ; rdfs:domain tm:${d} ; rdfs:range ${r} .`));
    return out.join('\n');
  }
  function toTurtle(g) {
    const head = `@prefix tm: <${NS}> .\n@prefix rdf: <http://www.w3.org/1999/02/22-rdf-syntax-ns#> .\n@prefix rdfs: <http://www.w3.org/2000/01/rdf-schema#> .\n@prefix owl: <http://www.w3.org/2002/07/owl#> .\n@prefix xsd: <http://www.w3.org/2001/XMLSchema#> .\n\n`;
    const S = TM.ST, meta = `# Generated ${new Date().toISOString()} · ${S.entry?.label} · ${TM.courseTitle(S.courses.find(c => c.courseId === S.courseId))}\n\n`;
    const ab = g.T.map(([s, p, o, l]) => `${ttlName(s)} ${p === 'rdf:type' ? 'a' : curie(p)} ${ttlTerm(o, l)} .`);
    const inf = g.I.map(([s, p, o, l, r]) => `${ttlName(s)} ${p === 'rdf:type' ? 'a' : curie(p)} ${ttlTerm(o, l)} .  # inferred: ${r.replace(/\n/g, ' ')}`);
    return head + meta + '# ── TBox ──\n' + tboxTurtle() + '\n\n# ── ABox (asserted from the API) ──\n' + ab.join('\n') + '\n\n# ── Inferred by the reasoner ──\n' + inf.join('\n') + '\n';
  }
  function toJsonLd(g) {
    const subj = new Map();
    const put = (s, p, o, l) => {
      const id = curie(s), e = subj.get(id) || subj.set(id, { '@id': id }).get(id);
      const key = p === 'rdf:type' ? '@type' : curie(p), val = p === 'rdf:type' ? curie(o) : l ? o : { '@id': curie(o) };
      e[key] = e[key] === undefined ? val : [].concat(e[key], val);
    };
    g.T.forEach(([s, p, o, l]) => put(s, p, o, l));
    g.I.forEach(([s, p, o, l]) => put(s, p, o, l));
    return JSON.stringify({
      '@context': { tm: NS, rdf: 'http://www.w3.org/1999/02/22-rdf-syntax-ns#', rdfs: 'http://www.w3.org/2000/01/rdf-schema#', owl: 'http://www.w3.org/2002/07/owl#', xsd: 'http://www.w3.org/2001/XMLSchema#' },
      '@graph': [...subj.values()],
    }, null, 2);
  }

  Object.assign(TM, { ONTO: { NS, CLASSES, DEFINED, OBJ_PROPS, DATA_PROPS, STAGES, ACTION_MITIGATES, build, toTurtle, toJsonLd, iri, curie } });
})();
