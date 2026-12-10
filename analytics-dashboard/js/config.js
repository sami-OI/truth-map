// ══════════════════════════════════════════════════════════════
// CONFIG — same settings as the Truth Map (truth-map-world.html).
// Layered, last one wins:
//   1. DEFAULT_CONFIG below
//   2. window.TRUTH_MAP_CONFIG from ../truth-map-config.js (generated from .env by
//      `npm run dashboard:config`; shared with the Truth Map)
//   3. ?data=live|sample in the URL (data mode only)
// ══════════════════════════════════════════════════════════════
(function () {
  const DEFAULT_CONFIG = {
    apiBase: '',
    apiKey: '',
    apiKeyHeader: 'api-key',
    apiKeyPrefix: '',
    dataMode: 'live',
    timeoutMs: 12000,
    timeouts: { courseBreakdown: 90000, countyBreakdown: 45000, cohortProgress: 45000 },
    // Live refresh: re-query the API every N minutes (0 = off). Manual refresh bypasses the cache.
    refreshMinutes: 5,
    // Cohort range: the API answers 6 months in ~2 s for Kenya, but 12 months can hit its 60 s limit
    cohortMonths: 6,
    cohortMaxMonths: 24,
    // How many courses the County × Course matrix loads (largest first)
    matrixCourses: 8,
    cache: {
      enabled: true,
      fresh: { countries: 5 * 60e3, courses: 30 * 60e3, countyBreakdown: 10 * 60e3, courseBreakdown: 30 * 60e3,
        assignmentScores: 15 * 60e3, cohortProgress: 15 * 60e3 },
      maxAge: 7 * 24 * 3600e3,
    },
    defaultCourse: 'OIAI AI Literacy Skills',
    defaultCountry: 'Kenya',
    endpoints: {
      countries: '/countries',
      courses: '/countries/courses',
      countyBreakdown: '/countries/county-breakdown',
      courseBreakdown: '/countries/course-breakdown',
      assignmentScores: '/countries/assignment-scores',
      cohortProgress: '/countries/cohort-progress',
      login: '/auth/login',
      me: '/me',
    },
    // Items hidden for everyone in THIS dashboard (DASHBOARD_ANALYTICS_HIDDEN in .env)
    analyticsHidden: [],
    adminPin: '',
  };
  const F = window.TRUTH_MAP_CONFIG || {};
  const CFG = {
    ...DEFAULT_CONFIG, ...F,
    endpointBases: { ...(F.endpointBases || {}) },
    endpoints: { ...DEFAULT_CONFIG.endpoints, ...(F.endpoints || {}) },
    timeouts: { ...DEFAULT_CONFIG.timeouts, ...(F.timeouts || {}) },
    cache: { ...DEFAULT_CONFIG.cache, ...(F.cache || {}), fresh: { ...DEFAULT_CONFIG.cache.fresh, ...((F.cache || {}).fresh || {}) } },
  };
  CFG.apiBase = String(CFG.apiBase || '').replace(/\/+$/, '');
  CFG.dataMode = new URLSearchParams(location.search).get('data') || CFG.dataMode || 'live';
  if (!Array.isArray(CFG.analyticsHidden)) CFG.analyticsHidden = [];
  window.TM = window.TM || {};
  TM.CFG = CFG;
  TM.CONFIGURED = !!window.TRUTH_MAP_CONFIG;
})();
