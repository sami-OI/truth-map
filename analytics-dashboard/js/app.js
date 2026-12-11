// ══════════════════════════════════════════════════════════════
// APP — boot, filters, tabs, KPIs, live refresh, sign-in.
// URL hash keeps the view: #country=Kenya&course=89&tab=risk
// ══════════════════════════════════════════════════════════════
(function () {
  const CFG = TM.CFG, ST = TM.ST, $ = id => document.getElementById(id);
  const { fmt, esc } = TM.charts, { fp, pctOf } = TM;
  const G = TM.charts, D = TM.diagrams;
  let TAB = 'overview';
  const DIRTY = new Set();

  // ── messages ──
  function showErr(msg, ms = 12000) { const e = $('err'); e.textContent = '⚠ ' + msg; e.style.display = 'block'; clearTimeout(showErr.t); showErr.t = setTimeout(() => e.style.display = 'none', ms); }
  function busy(on, msg) { $('busy').classList.toggle('on', on); if (msg) $('busy-msg').textContent = msg; }
  function badge(state, text) { const b = $('live-badge'); b.className = 'live-badge ' + state; b.textContent = text; }
  function stamp() {
    const ts = (TM.lastFetch || new Date()).toLocaleTimeString();
    badge('live', '● LIVE · ' + ts);
    $('foot-src').textContent = CFG.apiBase.replace(/^https?:\/\//, '').split('/')[0] + (TM.SESSION ? ' · signed in as ' + TM.SESSION.username : ' · public numbers');
    $('foot-ts').textContent = ts;
  }

  // ── renderers per tab ──
  const V = TM.ADVV;
  // open data arrives in pieces; each piece redraws the tabs that use it
  const onPiece = piece => markDirty(...(piece === 'programme' ? ['context', 'sources'] : ['context', 'labour', 'connectivity', 'priority', 'sources', 'ontology']));
  const RENDER = {
    overview: () => { G.renderOverview(); D.renderWorldMap(); D.renderOverviewTree(); },
    reach: () => { G.renderReach(); D.renderReachTree(); },
    activation: () => { G.renderActivation(); D.renderActivationSankey(); },
    gender: G.renderGender, courses: G.renderCourses, age: G.renderAge,
    cohort: () => { G.renderCohort(); V.renderCohortAdvanced(); },
    about: () => TM.renderAbout(), context: V.renderContext, labour: V.renderLabour, connectivity: V.renderConnectivity, priority: V.renderPriority, sources: V.renderSources,
    assessment: G.renderAssessment, risk: G.renderRisk, interventions: G.renderInterventions,
    ontology: D.renderOntology, quality: G.renderQuality,
  };
  function markDirty(...tabs) { (tabs.length ? tabs : Object.keys(RENDER)).forEach(t => DIRTY.add(t)); renderCurrent(); }
  function renderCurrent() {
    if (!DIRTY.has(TAB)) return;
    DIRTY.delete(TAB);
    try { RENDER[TAB](); } catch (e) { console.error('[Analytics] render', TAB, e); showErr('Could not draw this tab: ' + e.message); }
    TM.verdict(TAB);
  }
  function goTab(t) {
    if (!RENDER[t]) t = 'overview';
    if (TM.admin.isHidden('tab:' + t) && !TM.admin.isOn()) { firstVisibleTab(); return; }
    TAB = t;
    document.querySelectorAll('#tabs .story-tab').forEach(x => x.classList.toggle('active', x.dataset.tab === t));
    // two-level nav: the group row picks a section, the tab row shows only that section's tabs
    const grp = document.querySelector(`#tabs .story-tab[data-tab="${t}"]`)?.dataset.grp;
    document.querySelectorAll('#tabs .grp').forEach(x => x.classList.toggle('on', x.dataset.grp === grp));
    document.querySelectorAll('#tabs .story-tab').forEach(x => { x.hidden = x.dataset.grp !== grp; });
    document.querySelectorAll('.story-panel').forEach(p => p.classList.toggle('active', p.id === 'panel-' + t));
    writeHash();
    DIRTY.add(t); // always redraw on show: canvases inside hidden panels have no size
    renderCurrent();
  }
  function firstVisibleTab() {
    const t = [...document.querySelectorAll('#tabs .story-tab')].find(x => !TM.admin.isHidden('tab:' + x.dataset.tab));
    if (t && t.dataset.tab !== TAB) goTab(t.dataset.tab);
  }
  $('tabs').addEventListener('click', e => {
    const g = e.target.closest('.grp');
    if (g) { const first = [...document.querySelectorAll(`#tabs .story-tab[data-grp="${g.dataset.grp}"]`)].find(x => TM.admin.isOn() || !TM.admin.isHidden('tab:' + x.dataset.tab)); if (first) goTab(first.dataset.tab); }
  });
  $('tabs').addEventListener('click', e => { const t = e.target.closest('.story-tab'); if (t && !e.target.closest('[data-hk-btn]')) goTab(t.dataset.tab); });

  // ── hash ──
  function readHash() { return Object.fromEntries(new URLSearchParams(location.hash.slice(1))); }
  function writeHash() {
    const p = new URLSearchParams();
    if (ST.entry) p.set('country', ST.entry.name);
    if (ST.courseId != null) p.set('course', ST.courseId);
    p.set('tab', TAB);
    history.replaceState(null, '', '#' + p.toString());
  }

  // links / back button that change the hash (writeHash uses replaceState, which doesn't fire this)
  addEventListener('hashchange', async () => {
    const h = readHash();
    const en = h.country && ST.world?.mapped.find(e => e.name.toLowerCase() === h.country.toLowerCase());
    if (en && en.key !== ST.entry?.key) await openCountry(en);
    if (h.course && Number(h.course) !== ST.courseId && ST.courses.some(c => String(c.courseId) === h.course)) await setCourse(Number(h.course));
    if (h.tab && h.tab !== TAB) goTab(h.tab);
  });

  // ── KPIs + selectors ──
  function updateKPIs() {
    const W = ST.world, t = TM.countryTotals(), cb = ST.courseBreakdown.find(c => c.courseId === ST.courseId);
    $('k-countries').textContent = W ? W.mapped.length : '—';
    $('k-registered').textContent = fmt(ST.entry ? ST.entry.registered : 0);
    $('k-registered-l').textContent = 'Registered · ' + (ST.entry?.label || '—');
    $('k-loggedin').textContent = t.registered ? fmt(t.loggedIn) + ' · ' + Math.round(t.loggedInPct) + '%' : '—';
    $('k-enrolled').textContent = fmt(cb ? cb.enrolled : t.enrolled);
    $('k-completed').textContent = cb ? fmt(cb.completed) + ' · ' + Math.round(pctOf(cb.completed, cb.enrolled) || 0) + '%' : ST.cbPending ? '…' : '—';
    $('k-female').textContent = fp(t.femalePct);
    $('k-risk').textContent = fmt(ST.counties.reduce((a, c) => a + c.atRisk, 0));
    $('k-triggers').textContent = fmt(ST.interventions.length);
    $('eyebrow-scope').textContent = (ST.entry?.label || '') + ' · ' + TM.courseTitle(ST.courses.find(c => c.courseId === ST.courseId));
  }
  function fillCountrySelect() {
    const W = ST.world;
    $('country-sel').innerHTML = W.mapped.map(e => `<option value="${esc(e.key)}"${e.key === ST.entry?.key ? ' selected' : ''}>${esc(e.label)} · ${fmt(e.registered)}</option>`).join('');
  }
  function fillCourseSelect() {
    const enr = new Map(ST.courseBreakdown.map(c => [c.courseId, c.enrolled]));
    const list = [...ST.courses].sort((a, b) => (enr.get(b.courseId) || 0) - (enr.get(a.courseId) || 0));
    $('course-sel').innerHTML = list.map(c => `<option value="${c.courseId}"${c.courseId === ST.courseId ? ' selected' : ''}>${esc(TM.courseTitle(c))}${enr.has(c.courseId) ? ' · ' + fmt(enr.get(c.courseId)) + ' enrolled' : ''}</option>`).join('');
    $('fb-note').textContent = ST.cbPending ? 'Loading course completion… (slow the first time for large countries)' : `${ST.counties.length} ${(ST.entry?.divisionLabelPlural || 'counties').toLowerCase()} · ${ST.courses.length} courses`;
  }
  $('country-sel').onchange = e => { const en = ST.world.mapped.find(x => x.key === e.target.value); if (en) openCountry(en); };
  $('course-sel').onchange = e => setCourse(Number(e.target.value));

  // ── loading ──
  async function openCountry(entry, { keepCourse = false, quiet = false } = {}) {
    if (!quiet) busy(true, 'Loading ' + entry.label + '…');
    try {
      const ok = await TM.loadCountry(entry, { keepCourse, onLate: err => {
        if (err) showErr('Course breakdown for ' + entry.label + ' failed: ' + err.message + '. Completion figures are unavailable.');
        fillCourseSelect(); updateKPIs(); markDirty();
      } });
      if (!ok) return;
      fillCountrySelect();
      await loadCourseData({ quiet: true });
      if (TM.ADV.prog) TM.ADV.loadCountry(onPiece);
    } catch (e) { console.error(e); showErr('Could not load ' + entry.label + ': ' + e.message); }
    finally { if (!quiet) busy(false); }
  }
  async function setCourse(id) {
    ST.courseId = id; busy(true, 'Loading course…');
    try { await loadCourseData({ quiet: true }); } catch (e) { showErr('Could not load the course: ' + e.message); } finally { busy(false); }
  }
  async function loadCourseData() {
    await TM.loadCourse();
    fillCourseSelect(); updateKPIs(); writeHash(); stamp();
    markDirty();
    // secondary data in the background; each redraws the tabs that use it
    TM.loadAssessment().then(() => markDirty('assessment', 'ontology'));
    TM.loadCohort().then(() => markDirty('cohort', 'ontology'));
    if (ST.matrixFor !== ST.entry.key) TM.loadMatrix().then(() => markDirty('courses'));
  }
  async function reloadCohort() {
    ST.cohort = null; ST.cohortErr = null; markDirty('cohort');
    await TM.loadCohort(); markDirty('cohort', 'ontology');
  }
  function setCohortRange(from, to) {
    const cur = TM.ymOf(new Date()); if (to > cur) to = cur; if (from > to) [from, to] = [to, from];
    const max = CFG.cohortMaxMonths || 24;
    if (TM.ymDiff(from, to) + 1 > max) { from = TM.ymShift(to, -(max - 1)); showErr(`Cohort range limited to ${max} months.`, 5000); }
    ST.cohortRange = { from, to }; reloadCohort();
  }
  $('co-from').onchange = e => e.target.value && setCohortRange(e.target.value, TM.cohortRange().to);
  $('co-to').onchange = e => e.target.value && setCohortRange(TM.cohortRange().from, e.target.value);
  document.querySelector('.co-quick').onclick = e => { const b = e.target.closest('[data-months]'); if (!b) return; const to = TM.ymOf(new Date()); setCohortRange(TM.ymShift(to, -(+b.dataset.months - 1)), to); };

  // ── live refresh ──
  let nextAt = 0;
  async function refresh({ manual = false } = {}) {
    if (refresh.running) return; refresh.running = true;
    TM.force = true; if (manual) busy(true, 'Fetching live numbers…');
    badge('stale', '↻ Refreshing…');
    try {
      await TM.loadWorld();
      const e = ST.entry && ST.world.mapped.find(x => x.key === ST.entry.key);
      ST.matrixFor = null; TM.ADV.prog = null;
      if (e) await openCountry(e, { keepCourse: true, quiet: true });
      await TM.ADV.loadAll(onPiece);
      fillCountrySelect(); markDirty();
    } catch (err) { badge('err', '◎ Refresh failed'); showErr('Live refresh failed: ' + err.message); }
    finally { TM.force = false; refresh.running = false; busy(false); schedule(); }
  }
  function schedule() { nextAt = $('auto-ref').checked && CFG.refreshMinutes > 0 ? Date.now() + CFG.refreshMinutes * 60e3 : 0; }
  setInterval(() => {
    if (!nextAt) { $('auto-ref-in').textContent = ''; return; }
    const s = Math.max(0, Math.round((nextAt - Date.now()) / 1000));
    $('auto-ref-in').textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
    if (s === 0 && !document.hidden) refresh();
  }, 1000);
  $('auto-ref').onchange = schedule;
  $('refresh-btn').onclick = () => refresh({ manual: true });
  // background revalidation brought different numbers → redraw from the fresh cache
  TM.onStaleData = () => { clearTimeout(TM.onStaleData.t); TM.onStaleData.t = setTimeout(() => refresh(), 600); };
  let resizeT;
  addEventListener('resize', () => { clearTimeout(resizeT); resizeT = setTimeout(() => { DIRTY.add(TAB); renderCurrent(); }, 250); });

  // ── sign-in ──
  function renderAuth() {
    const btn = $('auth-btn'), scope = $('org-scope');
    btn.style.display = CFG.apiBase ? '' : 'none';
    btn.textContent = TM.SESSION ? 'Sign out' : 'Sign in';
    if (!TM.SESSION) { scope.innerHTML = ''; return; }
    const orgs = nested(TM.SESSION.orgs || []);
    if (orgs.length < 2) { scope.innerHTML = `<span class="org-chip">${esc(orgs[0]?.name || 'No active organisations')}</span>`; return; }
    scope.innerHTML = `<select id="orgsel" aria-label="Organisation"><option value="">All my organisations</option>${orgs.map(o => `<option value="${o.id}"${o.id === TM.SESSION.orgId ? ' selected' : ''}>${'  '.repeat(o.depth)}${esc(o.name)}</option>`).join('')}</select>`;
    $('orgsel').onchange = e => TM.setOrgFilter(e.target.value);
  }
  function nested(orgs) {
    const ids = new Set(orgs.map(o => o.id)), kids = new Map();
    orgs.forEach(o => { const p = ids.has(o.parentOrgId) ? o.parentOrgId : null; kids.set(p, [...(kids.get(p) || []), o]); });
    const out = [], walk = (p, d) => (kids.get(p) || []).forEach(o => { out.push({ ...o, depth: d }); walk(o.id, d + 1); });
    walk(null, 0); return out;
  }
  $('auth-btn').onclick = () => { if (TM.SESSION) { TM.endSession(); return; } $('si-err').textContent = ''; $('si-pass').value = ''; $('signin-dlg').classList.add('on'); setTimeout(() => $('si-user').focus(), 0); };
  $('si-cancel').onclick = () => $('signin-dlg').classList.remove('on');
  $('signin-form').addEventListener('submit', async e => {
    e.preventDefault(); $('si-ok').disabled = true; $('si-err').textContent = '';
    try { await TM.login($('si-user').value.trim(), $('si-pass').value); }
    catch (err) { $('si-err').textContent = err.kind === 'credentials' ? 'That username and password did not work, or there have been too many attempts.' : err.kind === 'unavailable' ? 'Sign-in is not available right now.' : 'Could not reach the sign-in service.'; }
    finally { $('si-ok').disabled = false; }
  });

  // ── boot ──
  // less text on screen: a card's plain subtitle becomes an ⓘ you hover; subtitles with controls stay
  function quietSubs() {
    document.querySelectorAll('.card-sub').forEach(sub => {
      if (sub.id || sub.querySelector('select,input,button,.key-dot')) return;
      const title = sub.parentElement.querySelector('.card-title'); if (!title) return;
      const i = document.createElement('span'); i.className = 'info'; i.textContent = 'i'; i.title = sub.textContent.trim();
      title.appendChild(i); sub.remove();
    });
  }
  async function boot() {
    quietSubs();
    TM.admin.init();
    if (!TM.CONFIGURED || !CFG.apiBase) {
      badge('err', '◎ Not configured');
      showErr('The dashboard is not configured: run "npm run dashboard:config" in the project folder to create truth-map-config.js.', 60000);
      return;
    }
    if (CFG.dataMode === 'sample') showErr('DASHBOARD_DATA_MODE is "sample", but this dashboard shows live data only. Loading live data.', 8000);
    if (TM.SESSION) await TM.refreshSession();
    renderAuth();
    try { if (sessionStorage.getItem('truthmap.signedOutNote')) { sessionStorage.removeItem('truthmap.signedOutNote'); showErr('Your session has ended, so you are seeing public numbers. Sign in again to see your organisations.'); } } catch (e) {}
    busy(true, 'Fetching countries…');
    // world outlines first: their names help merge country spellings
    await D.loadTopo().catch(e => console.warn('[Analytics] world outlines', e));
    try { await TM.loadWorld(); }
    catch (e) { badge('err', '◎ Data unavailable'); showErr('Could not load the country list: ' + e.message, 60000); busy(false); return; }
    const h = readHash();
    if (h.tab) TAB = h.tab;
    const want = (h.country || CFG.defaultCountry || '').toLowerCase();
    const entry = ST.world.mapped.find(e => e.name.toLowerCase() === want || e.label.toLowerCase() === want) || ST.world.mapped[0];
    fillCountrySelect();
    if (entry) {
      busy(true, 'Loading ' + entry.label + '…');
      try {
        await TM.loadCountry(entry, { onLate: err => { if (err) showErr('Course breakdown failed: ' + err.message); fillCourseSelect(); updateKPIs(); markDirty(); } });
        if (h.course && ST.courses.some(c => String(c.courseId) === h.course)) ST.courseId = Number(h.course);
        await loadCourseData();
      } catch (e) { console.error(e); showErr('Could not load ' + entry.label + ': ' + e.message); }
    }
    busy(false);
    goTab(TAB);
    schedule();
    TM.ADV.loadAll(onPiece).catch(e => console.warn('[Analytics] open data', e));
  }

  TM.app = { openCountry, setCourse, showErr, markDirty, tab: () => TAB, firstVisibleTab };
  boot();
})();
