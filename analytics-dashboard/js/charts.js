// ══════════════════════════════════════════════════════════════
// CHARTS — Chart.js renderers for every tab. Each render*() reads TM.ST.
// ══════════════════════════════════════════════════════════════
(function () {
  const { n, pctOf, fp } = TM;
  const ST = TM.ST;
  const C = { green: '#396FB9', amber: '#80C5C5', red: '#8B5CF6', teal: '#5AADAD', purple: '#6D28D9', blue: '#2A5494', grey: '#9e9e9e', ink: '#0F172A' };
  const PAL = ['#396FB9', '#80C5C5', '#8B5CF6', '#2A5494', '#5AADAD', '#A78BFA', '#9CC3E6', '#6D28D9', '#94A3B8', '#3E8C8C'];
  const BAND = { high: C.purple, medium: C.amber, low: C.green };
  const hexA = (h, a) => { const v = parseInt(h.slice(1), 16); return `rgba(${v >> 16 & 255},${v >> 8 & 255},${v & 255},${a})`; };
  const tier = (v, hi, lo) => v == null ? C.grey : v >= hi ? C.green : v >= lo ? C.amber : C.red;
  const tierInv = (v, lo, hi) => v == null ? C.grey : v <= lo ? C.green : v <= hi ? C.amber : C.red;
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmt = v => n(v).toLocaleString();
  const $ = id => document.getElementById(id);
  const short = (s, k = 26) => { s = String(s); return s.length > k ? s.slice(0, k - 1) + '…' : s; };

  Chart.defaults.font.family = "-apple-system, 'Segoe UI', Arial, sans-serif";
  Chart.defaults.font.size = 11;
  Chart.defaults.color = '#475569';
  Chart.defaults.plugins.legend.labels.boxWidth = 10;
  Chart.defaults.plugins.tooltip.backgroundColor = '#0F172A';
  Chart.defaults.maintainAspectRatio = false;
  Chart.defaults.animation.duration = 400;

  const CH = {};
  function clearEmpty(el) { el.parentElement.querySelector(':scope > .empty')?.remove(); }
  function mk(id, cfg) {
    const el = $(id); if (!el) return;
    if (CH[id]) CH[id].destroy();
    clearEmpty(el);
    CH[id] = new Chart(el, cfg);
    return CH[id];
  }
  function empty(id, msg) {
    const el = $(id); if (!el) return;
    if (CH[id]) { CH[id].destroy(); delete CH[id]; }
    clearEmpty(el);
    const d = document.createElement('div'); d.className = 'empty'; d.textContent = msg; el.parentElement.appendChild(d);
  }
  const grid = { color: '#EEF2F6' };
  const pctAxis = (extra = {}) => ({ min: 0, max: 100, grid, ticks: { callback: v => v + '%' }, ...extra });
  const cntAxis = (extra = {}) => ({ grid, beginAtZero: true, ticks: { precision: 0, callback: v => Number(v).toLocaleString() }, ...extra });
  // horizontal reference line plugin (per-chart option refLines: [{y|x, color, label}])
  const refLines = {
    id: 'refLines',
    afterDatasetsDraw(ch, _, opts) {
      const lines = ch.config.options.refLines; if (!lines) return;
      const { ctx, chartArea: a } = ch;
      lines.forEach(l => {
        ctx.save(); ctx.setLineDash([5, 4]); ctx.strokeStyle = l.color || C.red; ctx.lineWidth = 1.2; ctx.beginPath();
        if (l.y != null) { const y = ch.scales.y.getPixelForValue(l.y); ctx.moveTo(a.left, y); ctx.lineTo(a.right, y); }
        if (l.x != null) { const x = ch.scales.x.getPixelForValue(l.x); ctx.moveTo(x, a.top); ctx.lineTo(x, a.bottom); }
        if (l.diag) { const s = ch.scales; ctx.moveTo(s.x.getPixelForValue(0), s.y.getPixelForValue(0)); ctx.lineTo(s.x.getPixelForValue(100), s.y.getPixelForValue(100)); }
        ctx.stroke();
        if (l.label) { ctx.setLineDash([]); ctx.fillStyle = l.color || C.red; ctx.font = '10px sans-serif';
          const x = l.x != null ? ch.scales.x.getPixelForValue(l.x) + 4 : a.right - ctx.measureText(l.label).width - 4;
          const y = l.y != null ? ch.scales.y.getPixelForValue(l.y) - 4 : a.top + 12; ctx.fillText(l.label, x, y); }
        ctx.restore();
      });
    },
  };
  Chart.register(refLines);

  const curCourse = () => ST.courses.find(c => c.courseId === ST.courseId);
  const curCB = () => ST.courseBreakdown.find(c => c.courseId === ST.courseId);
  const real = () => ST.counties.filter(c => c.name !== TM.UNSPECIFIED && c.name !== 'Unknown');
  const top = (arr, k = 20) => arr.slice(0, k);
  const div = () => (ST.entry?.divisionLabel || 'County');

  // ════════ OVERVIEW ════════
  function renderOverview() {
    const W = ST.world; if (!W) return;
    const all = W.all, tot = all.reduce((a, e) => a + e.registered, 0);
    const t = top(all, 12);
    mk('c-ov-top', { type: 'bar', data: { labels: t.map(e => e.label), datasets: [{ data: t.map(e => e.registered), backgroundColor: t.map(e => e.key === ST.entry?.key ? C.green : e.mapped ? hexA(C.teal, .65) : hexA(C.grey, .6)), borderRadius: 4 }] },
      options: { indexAxis: 'y', plugins: { legend: { display: false }, tooltip: { callbacks: { label: c => `${fmt(c.raw)} learners (${(c.raw / tot * 100).toFixed(1)}%)` } } },
        scales: { x: cntAxis(), y: { grid: { display: false } } }, onClick: (e, els) => { if (els[0]) TM.app.openCountry(t[els[0].index]); } } });
    let cum = 0; const pts = all.map(e => (cum += e.registered) / tot * 100);
    const k80 = pts.findIndex(p => p >= 80) + 1;
    mk('c-ov-pareto', { type: 'line', data: { labels: all.map(e => e.label), datasets: [
      { label: 'Cumulative %', data: pts, borderColor: C.green, backgroundColor: hexA(C.green, .12), fill: true, pointRadius: 0, tension: .2 }] },
      options: { plugins: { legend: { display: false } }, refLines: [{ y: 80, color: C.amber, label: '80%' }],
        scales: { y: pctAxis(), x: { grid: { display: false }, ticks: { maxRotation: 60, autoSkip: true, maxTicksLimit: 18 } } } } });
    $('ov-pareto-i').textContent = tot ? `${k80} of ${all.length} country values hold 80% of the ${fmt(tot)} registered learners. ${W.unmapped.length} value(s) (${fmt(W.unmapped.reduce((a, e) => a + e.registered, 0))} learners) could not be placed on a country.` : '';
  }

  // ════════ REACH ════════
  function renderReach() {
    const cs = top(real(), 25);
    $('reach-bar-t').textContent = `Registered vs enrolled by ${div().toLowerCase()}`;
    if (!cs.length) { empty('c-reach', 'No county data for this course.'); empty('c-reach-bubble', 'No data.'); $('reach-list').innerHTML = ''; return; }
    mk('c-reach', { type: 'bar', data: { labels: cs.map(c => c.name), datasets: [
      { label: 'Registered', data: cs.map(c => c.registered), backgroundColor: hexA(C.teal, .35), borderRadius: 3 },
      { label: 'Enrolled', data: cs.map(c => c.enrolled), backgroundColor: hexA(C.green, .85), borderRadius: 3 }] },
      options: { indexAxis: 'y', plugins: { tooltip: { callbacks: { afterBody: it => { const c = cs[it[0].dataIndex]; return `Enrolment rate ${fp(c.enrolRatePct)}`; } } } },
        scales: { x: cntAxis(), y: { grid: { display: false } } } } });
    const mx = Math.max(...cs.map(c => c.enrolled), 1);
    mk('c-reach-bubble', { type: 'bubble', data: { datasets: [{ data: cs.map(c => ({ x: c.registered, y: n(c.enrolRatePct), r: 4 + Math.sqrt(c.enrolled / mx) * 18, c })),
      backgroundColor: cs.map(c => hexA(tier(c.enrolRatePct, 60, 30), .55)), borderColor: cs.map(c => tier(c.enrolRatePct, 60, 30)) }] },
      options: { plugins: { legend: { display: false }, tooltip: { callbacks: { label: x => `${x.raw.c.name}: ${fmt(x.raw.c.registered)} registered, ${fp(x.raw.c.enrolRatePct)} enrolled` } } },
        scales: { x: { type: 'logarithmic', grid, title: { display: true, text: 'Registered (log)' } }, y: pctAxis({ title: { display: true, text: 'Enrolment rate' } }) } } });
    const gaps = [...real()].map(c => ({ c, gap: c.registered - c.enrolled })).sort((a, b) => b.gap - a.gap).slice(0, 12);
    const gmx = Math.max(...gaps.map(g => g.gap), 1);
    $('reach-list').innerHTML = gaps.map(g => `<div class="bl-row"><span>${esc(g.c.name)}</span><div class="bl-track"><div class="bl-fill" style="width:${g.gap / gmx * 100}%;background:${tier(g.c.enrolRatePct, 60, 30)}"></div></div><span class="bl-n">${fmt(g.gap)}</span></div>`).join('');
  }

  // ════════ ACTIVATION ════════
  function renderActivation() {
    const t = TM.countryTotals(), cb = curCB(), completed = cb ? cb.completed : 0;
    const steps = [['Registered', t.registered, C.teal], ['Logged in', t.loggedIn, C.blue], ['Enrolled', t.enrolled, C.green], ['Completed', completed, C.purple]];
    mk('c-funnel', { type: 'bar', data: { labels: steps.map(s => s[0]), datasets: [{ data: steps.map(s => s[1]), backgroundColor: steps.map(s => hexA(s[2], .8)), borderRadius: 4 }] },
      options: { indexAxis: 'y', plugins: { legend: { display: false } }, scales: { x: cntAxis(), y: { grid: { display: false } } } } });
    const conv = [['Registered → logged in', pctOf(t.loggedIn, t.registered)], ['Logged in → enrolled', pctOf(t.enrolled, t.loggedIn)], ['Enrolled → completed', pctOf(completed, t.enrolled)]];
    $('funnel-steps').innerHTML = conv.map(([l, p]) => `<div class="fstep"><b style="color:${tier(p, 60, 40)}">${p == null ? '—' : p.toFixed(1) + '%'}</b>${l}</div>`).join('') +
      (ST.cbPending ? '<div class="fstep">Completion is still loading…</div>' : '') +
      (cb && cb.enrolled > t.enrolled ? `<div class="fstep" title="course-breakdown counts every enrolment in the country; county-breakdown counts learners with a county">Course total: ${fmt(cb.enrolled)} enrolled</div>` : '');
    const cs = top([...real()].sort((a, b) => n(b.neverLoggedInPct) - n(a.neverLoggedInPct)), 25);
    if (!cs.length) { ['c-never', 'c-act-stack', 'c-act-conv'].forEach(id => empty(id, 'No county data for this course.')); }
    else {
      mk('c-never', { type: 'bar', data: { labels: cs.map(c => c.name), datasets: [{ label: 'Never logged in %', data: cs.map(c => +n(c.neverLoggedInPct).toFixed(1)), backgroundColor: cs.map(c => hexA(tierInv(c.neverLoggedInPct, 30, 50), .8)), borderRadius: 3 }] },
        options: { indexAxis: 'y', plugins: { legend: { display: false }, tooltip: { callbacks: { label: x => `${x.raw}% (${fmt(cs[x.dataIndex].neverLoggedIn)} of ${fmt(cs[x.dataIndex].registered)})` } } },
          refLines: [{ x: 50, color: C.red, label: '50%' }], scales: { x: pctAxis(), y: { grid: { display: false } } } } });
      const bs = top(real(), 20);
      const sh = (c, v) => c.registered ? +(v / c.registered * 100).toFixed(1) : 0;
      mk('c-act-stack', { type: 'bar', data: { labels: bs.map(c => c.name), datasets: [
        { label: 'Never logged in', data: bs.map(c => sh(c, c.neverLoggedIn)), backgroundColor: hexA(C.red, .75) },
        { label: 'Logged in, not enrolled', data: bs.map(c => sh(c, Math.max(0, c.loggedIn - c.enrolled))), backgroundColor: hexA(C.amber, .75) },
        { label: 'Enrolled', data: bs.map(c => sh(c, c.enrolled)), backgroundColor: hexA(C.green, .8) }] },
        options: { indexAxis: 'y', scales: { x: { ...pctAxis(), stacked: true }, y: { stacked: true, grid: { display: false } } }, plugins: { tooltip: { callbacks: { label: x => `${x.dataset.label}: ${x.raw}%` } } } } });
      const pts = real().filter(c => c.registered >= 5);
      const mx = Math.max(...pts.map(c => c.registered), 1);
      mk('c-act-conv', { type: 'bubble', data: { datasets: [{ data: pts.map(c => ({ x: n(c.loggedInPct), y: n(c.loggedInEnrolPct), r: 4 + Math.sqrt(c.registered / mx) * 16, c })),
        backgroundColor: pts.map(c => hexA(BAND[c.riskBand], .5)), borderColor: pts.map(c => BAND[c.riskBand]) }] },
        options: { plugins: { legend: { display: false }, tooltip: { callbacks: { label: x => `${x.raw.c.name}: ${x.raw.x.toFixed(1)}% logged in, ${x.raw.y.toFixed(1)}% of those enrolled` } } },
          refLines: [{ x: 60, color: C.grey }, { y: 60, color: C.grey }],
          scales: { x: pctAxis({ title: { display: true, text: 'Registered → logged in' } }), y: pctAxis({ title: { display: true, text: 'Logged in → enrolled' } }) } } });
      const lowBoth = pts.filter(c => n(c.loggedInPct) < 60 && n(c.loggedInEnrolPct) < 60).map(c => c.name);
      $('act-conv-i').textContent = lowBoth.length ? `Broken at both edges (bottom-left): ${lowBoth.slice(0, 8).join(', ')}${lowBoth.length > 8 ? '…' : ''}.` : 'No county is below 60% at both stages.';
    }
    const ag = ST.ages.filter(a => a.registered);
    if (!ag.length) empty('c-act-age', 'No age-group data.');
    else mk('c-act-age', { type: 'bar', data: { labels: ag.map(a => a.name), datasets: [
      { label: 'Registered', data: ag.map(a => a.registered), backgroundColor: hexA(C.teal, .7), borderRadius: 3 },
      { label: 'Enrolled', data: ag.map(a => a.enrolled), backgroundColor: hexA(C.green, .8), borderRadius: 3 },
      { label: 'Never logged in', data: ag.map(a => a.neverLoggedIn), backgroundColor: hexA(C.red, .6), borderRadius: 3 }] },
      options: { scales: { y: cntAxis(), x: { grid: { display: false } } } } });
  }

  // ════════ GENDER ════════
  function renderGender() {
    const cs = real().filter(c => c.registered > 0);
    if (!cs.length) { ['c-gen-pct', 'c-gen-drop', 'c-gen-access', 'c-gen-chain'].forEach(id => empty(id, 'No data for this course.')); $('gen-table').innerHTML = ''; return; }
    const s = top([...cs].sort((a, b) => n(a.femalePct) - n(b.femalePct)), 25);
    mk('c-gen-pct', { type: 'bar', data: { labels: s.map(c => c.name), datasets: [{ label: 'Female %', data: s.map(c => +n(c.femalePct).toFixed(1)), backgroundColor: s.map(c => hexA(tier(c.femalePct, 45, 35), .8)), borderRadius: 3 }] },
      options: { indexAxis: 'y', plugins: { legend: { display: false } }, refLines: [{ x: 45, color: C.green, label: 'parity 45%' }], scales: { x: pctAxis(), y: { grid: { display: false } } } } });
    const pts = cs.filter(c => c.enrolled > 0 && c.femaleEnrolledPct != null);
    const mx = Math.max(...pts.map(c => c.registered), 1);
    if (!pts.length) empty('c-gen-drop', 'No enrolments on this course yet.');
    else mk('c-gen-drop', { type: 'bubble', data: { datasets: [{ data: pts.map(c => ({ x: n(c.femalePct), y: n(c.femaleEnrolledPct), r: 4 + Math.sqrt(c.registered / mx) * 16, c })),
      backgroundColor: pts.map(c => hexA(c.femaleEnrolledPct < c.femalePct - 5 ? C.red : c.femaleEnrolledPct > c.femalePct + 5 ? C.green : C.amber, .55)) }] },
      options: { plugins: { legend: { display: false }, tooltip: { callbacks: { label: x => `${x.raw.c.name}: ${x.raw.x.toFixed(1)}% → ${x.raw.y.toFixed(1)}% female` } } },
        refLines: [{ diag: true, color: C.grey }], scales: { x: pctAxis({ title: { display: true, text: 'Female % of registered' } }), y: pctAxis({ title: { display: true, text: 'Female % of enrolled' } }) } } });
    const a = top([...cs].filter(c => c.registeredFemale > 0 && c.registered - c.registeredFemale > 0), 18);
    mk('c-gen-access', { type: 'bar', data: { labels: a.map(c => c.name), datasets: [
      { label: 'Women never logged in %', data: a.map(c => +n(c.femaleNeverLoggedInPct).toFixed(1)), backgroundColor: hexA(C.purple, .75), borderRadius: 3 },
      { label: 'Men never logged in %', data: a.map(c => +n(c.maleNeverLoggedInPct).toFixed(1)), backgroundColor: hexA(C.teal, .6), borderRadius: 3 }] },
      options: { scales: { y: pctAxis(), x: { grid: { display: false }, ticks: { maxRotation: 50 } } } } });
    const t = TM.countryTotals();
    const fs = r => [r.femalePct, pctOf(r.registeredFemale - r.neverLoggedInFemale, r.loggedIn), r.femaleEnrolledPct].map(v => v == null ? null : +v.toFixed(1));
    const tc = top(cs, 7);
    mk('c-gen-chain', { type: 'line', data: { labels: ['Registered', 'Logged in', 'Enrolled'], datasets: [
      { label: 'All', data: fs(t), borderColor: C.ink, backgroundColor: C.ink, borderWidth: 3, tension: .2 },
      ...tc.map((c, i) => ({ label: c.name, data: fs(c), borderColor: hexA(PAL[i % PAL.length], .8), backgroundColor: PAL[i % PAL.length], borderWidth: 1.5, tension: .2, spanGaps: true }))] },
      options: { refLines: [{ y: 45, color: C.green }], scales: { y: pctAxis(), x: { grid } } } });
    const g = fs(t);
    $('gen-chain-i').textContent = g[0] != null && g[2] != null ? `Overall: ${g[0]}% female at registration → ${g[2]}% at enrolment (${g[2] - g[0] >= 0 ? '+' : ''}${(g[2] - g[0]).toFixed(1)}pp).` : '';
    $('gen-table').innerHTML = `<thead><tr><th>${div()}</th><th class="num">Registered</th><th class="num">Female</th><th class="num">Female %</th><th class="num">Female % enrolled</th><th class="num">Women never logged in</th><th class="num">Men never logged in</th><th class="num">Access gap</th></tr></thead><tbody>` +
      cs.map(c => { const gap = c.femaleNeverLoggedInPct != null && c.maleNeverLoggedInPct != null ? c.femaleNeverLoggedInPct - c.maleNeverLoggedInPct : null;
        return `<tr><td>${esc(c.name)}${c.registered < TM.LOW_N ? ' <span class="lown">n<10</span>' : ''}</td><td class="num">${fmt(c.registered)}</td><td class="num">${fmt(c.registeredFemale)}</td>
        <td class="num" style="color:${tier(c.femalePct, 45, 35)}">${fp(c.femalePct)}</td><td class="num">${fp(c.femaleEnrolledPct)}</td><td class="num">${fp(c.femaleNeverLoggedInPct)}</td><td class="num">${fp(c.maleNeverLoggedInPct)}</td>
        <td class="num" style="color:${gap > 15 ? C.red : 'inherit'}">${gap == null ? '—' : (gap > 0 ? '+' : '') + gap.toFixed(1) + 'pp'}</td></tr>`; }).join('') + '</tbody>';
  }

  // ════════ COURSES ════════
  function renderCourses() {
    const cb = ST.courseBreakdown.filter(c => c.enrolled > 0), sel = c => c.courseId === ST.courseId;
    if (!cb.length) { const m = ST.cbPending ? 'Loading course breakdown… (large countries take ~15 s the first time, then it is cached)' : 'No course enrolments in this country.';
      ['c-crs-main', 'c-crs-pct', 'c-crs-bubble'].forEach(id => empty(id, m)); $('crs-age').innerHTML = ''; }
    else {
      const t = top(cb, 15);
      mk('c-crs-main', { type: 'bar', data: { labels: t.map(c => short(TM.courseTitle(c))), datasets: [
        { label: 'Enrolled', data: t.map(c => c.enrolled), backgroundColor: t.map(c => hexA(C.teal, sel(c) ? .95 : .45)), borderColor: t.map(c => sel(c) ? C.ink : 'transparent'), borderWidth: 1.5, borderRadius: 3 },
        { label: 'Completed', data: t.map(c => c.completed), backgroundColor: t.map(c => hexA(C.green, sel(c) ? .95 : .55)), borderColor: t.map(c => sel(c) ? C.ink : 'transparent'), borderWidth: 1.5, borderRadius: 3 }] },
        options: { scales: { y: cntAxis(), x: { grid: { display: false }, ticks: { maxRotation: 45 } } }, onClick: (e, els) => { if (els[0]) TM.app.setCourse(t[els[0].index].courseId); } } });
      const wp = [...cb].map(c => ({ c, p: pctOf(c.completed, c.enrolled) })).sort((a, b) => b.p - a.p).slice(0, 15);
      mk('c-crs-pct', { type: 'bar', data: { labels: wp.map(x => short(TM.courseTitle(x.c))), datasets: [{ data: wp.map(x => +x.p.toFixed(1)), backgroundColor: wp.map(x => hexA(tier(x.p, 60, 30), sel(x.c) ? .95 : .6)), borderRadius: 3 }] },
        options: { indexAxis: 'y', plugins: { legend: { display: false }, tooltip: { callbacks: { label: x => `${x.raw}% (${fmt(wp[x.dataIndex].c.completed)} of ${fmt(wp[x.dataIndex].c.enrolled)})` } } }, scales: { x: pctAxis(), y: { grid: { display: false } } } } });
      const mc = Math.max(...cb.map(c => c.completed), 1);
      mk('c-crs-bubble', { type: 'bubble', data: { datasets: [{ data: cb.map(c => ({ x: c.enrolled, y: pctOf(c.completed, c.enrolled), r: 4 + Math.sqrt(c.completed / mc) * 18, c })),
        backgroundColor: cb.map(c => hexA(sel(c) ? C.green : C.teal, sel(c) ? .8 : .45)), borderColor: cb.map(c => sel(c) ? C.ink : C.teal) }] },
        options: { plugins: { legend: { display: false }, tooltip: { callbacks: { label: x => `${TM.courseTitle(x.raw.c)}: ${fmt(x.raw.c.completed)}/${fmt(x.raw.c.enrolled)} (${x.raw.y.toFixed(1)}%)` } } },
          scales: { x: { type: 'logarithmic', grid, title: { display: true, text: 'Enrolled (log)' } }, y: pctAxis({ title: { display: true, text: 'Completion %' } }) } } });
      const big = cb.filter(c => c.enrolled >= 30), best = [...big].sort((a, b) => b.completed / b.enrolled - a.completed / a.enrolled)[0];
      $('crs-bubble-i').textContent = best ? `Best-completing course with ≥ 30 enrolled: ${TM.courseTitle(best)} (${fp(pctOf(best.completed, best.enrolled))} of ${fmt(best.enrolled)}).` : '';
      const ages = TM.AGE_ORDER.filter(a => cb.some(c => c.ages[a]?.enrolled));
      $('crs-age').innerHTML = `<thead><tr><th>Course</th>${ages.map(a => `<th>${esc(a)}</th>`).join('')}<th>All</th></tr></thead><tbody>` +
        top(cb, 20).map(c => `<tr class="${sel(c) ? 'sel' : ''}"><td title="${esc(c.internalTitle || '')}">${esc(short(TM.courseTitle(c), 34))}</td>` +
          ages.map(a => heatCell(c.ages[a]?.completed, c.ages[a]?.enrolled)).join('') + heatCell(c.completed, c.enrolled) + '</tr>').join('') + '</tbody>';
    }
    renderMatrix();
  }
  function heatCell(num, den, col = C.green) {
    if (!den) return '<td></td>';
    const p = num / den * 100;
    return `<td style="background:${hexA(col, .06 + Math.min(p, 100) / 100 * .6)}" title="${fmt(num)} of ${fmt(den)}">${Math.round(p)}%<small>${fmt(num)}/${fmt(den)}</small></td>`;
  }
  function renderMatrix() {
    const M = ST.matrixFor === ST.entry?.key ? ST.matrix : null;
    if (!M) { $('crs-matrix').innerHTML = '<tbody><tr><td style="color:#94A3B8;font-weight:400">Loading county × course matrix…</td></tr></tbody>'; return; }
    const courses = M.filter(m => m.rows.length);
    const names = [...new Set(courses.flatMap(m => m.rows.filter(r => r.name !== TM.UNSPECIFIED).map(r => r.name)))];
    const reg = nm => Math.max(...courses.map(m => m.rows.find(r => r.name === nm)?.registered || 0));
    names.sort((a, b) => reg(b) - reg(a));
    $('crs-matrix-sub').textContent = `Enrolment rate (enrolled ÷ registered) per ${div().toLowerCase()} for the ${courses.length} largest courses · darker = higher`;
    $('crs-matrix').innerHTML = `<thead><tr><th>${div()}</th>${courses.map(m => `<th title="${esc(TM.courseTitle(m.course))}">${esc(short(TM.courseTitle(m.course), 16))}</th>`).join('')}</tr></thead><tbody>` +
      names.slice(0, 30).map(nm => `<tr><td>${esc(nm)}</td>` + courses.map(m => { const r = m.rows.find(x => x.name === nm); return r ? heatCell(r.enrolled, r.registered, C.teal) : '<td></td>'; }).join('') + '</tr>').join('') + '</tbody>';
  }

  // ════════ AGE ════════
  function renderAge() {
    const cb = ST.courseBreakdown.filter(c => c.enrolled >= 10).slice(0, 6);
    const ages = TM.AGE_ORDER.filter(a => a !== 'Unknown' && cb.some(c => c.ages[a]?.enrolled));
    if (!cb.length || !ages.length) empty('c-age-radar', ST.cbPending ? 'Loading course breakdown…' : 'No completion data by age.');
    else mk('c-age-radar', { type: 'radar', data: { labels: ages, datasets: cb.map((c, i) => ({ label: short(TM.courseTitle(c), 22),
      data: ages.map(a => c.ages[a]?.enrolled ? +(c.ages[a].completed / c.ages[a].enrolled * 100).toFixed(1) : null),
      borderColor: PAL[i % PAL.length], backgroundColor: hexA(PAL[i % PAL.length], .08), borderWidth: c.courseId === ST.courseId ? 3 : 1.5, pointRadius: 2 })) },
      options: { scales: { r: { min: 0, max: 100, ticks: { callback: v => v + '%', backdropColor: 'transparent' }, grid: { color: '#E2E8F0' } } } } });
    const ag = ST.ages.filter(a => a.registered), c = curCB();
    if (!ag.length) empty('c-age-rates', 'No age-group data.');
    else mk('c-age-rates', { type: 'bar', data: { labels: ag.map(a => a.name), datasets: [
      { label: 'Logged in %', data: ag.map(a => +n(a.loggedInPct).toFixed(1)), backgroundColor: hexA(C.blue, .7), borderRadius: 3 },
      { label: 'Enrolment %', data: ag.map(a => +n(a.enrolRatePct).toFixed(1)), backgroundColor: hexA(C.green, .75), borderRadius: 3 },
      { label: 'Completion % (of enrolled)', data: ag.map(a => c?.ages[a.name]?.enrolled ? +(c.ages[a.name].completed / c.ages[a.name].enrolled * 100).toFixed(1) : null), backgroundColor: hexA(C.purple, .7), borderRadius: 3 }] },
      options: { scales: { y: pctAxis(), x: { grid: { display: false } } } } });
    const ages2 = ST.ages.filter(a => a.registered).map(a => a.name);
    const rows = top(real(), 25);
    $('age-heat').innerHTML = `<thead><tr><th>${div()}</th>${ages2.map(a => `<th>${esc(a)}</th>`).join('')}</tr></thead><tbody>` +
      rows.map(r => `<tr><td>${esc(r.name)}</td>` + ages2.map(a => { const x = ST.cells.find(c => c.county === r.name && c.age === a); return x ? heatCell(x.enrolled, x.registered) : '<td></td>'; }).join('') + '</tr>').join('') + '</tbody>';
  }

  // ════════ COHORT ════════
  function renderCohort() {
    const msg = $('co-msg'), K = ST.cohort, ids = ['c-co-main', 'c-co-rate', 'c-co-gender', 'c-co-age'];
    const r = TM.cohortRange(); $('co-from').value = r.from; $('co-to').value = r.to;
    $('co-note').textContent = `${TM.ymDiff(r.from, r.to) + 1} months`;
    document.querySelectorAll('.co-quick .btn').forEach(b => b.classList.toggle('on', +b.dataset.months === TM.ymDiff(r.from, r.to) + 1 && r.to === TM.ymOf(new Date())));
    if (!K) {
      msg.style.display = 'block';
      msg.textContent = ST.cohortErr ? 'Cohort data is unavailable: ' + ST.cohortErr.message + (ST.cohortErr.kind === 'network' || ST.cohortErr.status === 504 ? '. Long ranges are slow for large countries: try 3 or 6 months.' : '')
        : `Loading cohorts… (${TM.ymDiff(r.from, r.to) + 1} months; longer ranges take longer)`;
      ids.forEach(id => empty(id, ST.cohortErr ? 'No cohort data.' : 'Loading…')); $('co-kpis').innerHTML = ''; $('co-heat').innerHTML = ''; return;
    }
    msg.style.display = 'none';
    const T = K.totals, ms = K.months, bm = ms.map(m => K.byMonth[m]);
    $('co-kpis').innerHTML = [[fmt(T.registeredUsers), 'Registered in range'], [fmt(T.enrolledUsers), 'Of those, enrolled'], [fmt(T.completedUsers), 'Of those, completed'],
      [fp(pctOf(T.enrolledUsers, T.registeredUsers)), 'Enrolment rate'], [fp(pctOf(T.completedUsers, T.enrolledUsers)), 'Completion of enrolled'], [fp(pctOf(T.registeredFemaleUsers, T.registeredUsers)), 'Female share']]
      .map(([v, l]) => `<div><b>${v}</b><span>${l}</span></div>`).join('');
    mk('c-co-main', { type: 'bar', data: { labels: ms, datasets: [
      { type: 'bar', label: 'Registered', data: bm.map(x => x.registeredUsers), backgroundColor: hexA(C.teal, .35), borderRadius: 3, order: 3 },
      { type: 'line', label: 'Enrolled', data: bm.map(x => x.enrolledUsers), borderColor: C.green, backgroundColor: C.green, tension: .25, order: 1 },
      { type: 'line', label: 'Completed', data: bm.map(x => x.completedUsers), borderColor: C.purple, backgroundColor: C.purple, tension: .25, order: 2 }] },
      options: { scales: { y: cntAxis(), x: { grid: { display: false } } } } });
    mk('c-co-rate', { type: 'line', data: { labels: ms, datasets: [
      { label: 'Enrolled % of registered', data: bm.map(x => pctOf(x.enrolledUsers, x.registeredUsers)), borderColor: C.green, backgroundColor: hexA(C.green, .1), fill: true, tension: .25, spanGaps: true },
      { label: 'Completed % of enrolled', data: bm.map(x => pctOf(x.completedUsers, x.enrolledUsers)), borderColor: C.purple, tension: .25, spanGaps: true }] },
      options: { scales: { y: pctAxis(), x: { grid: { display: false } } } } });
    mk('c-co-gender', { type: 'line', data: { labels: ms, datasets: [
      { label: 'Registered', data: bm.map(x => pctOf(x.registeredFemaleUsers, x.registeredUsers)), borderColor: C.teal, tension: .25, spanGaps: true },
      { label: 'Enrolled', data: bm.map(x => pctOf(x.enrolledFemaleUsers, x.enrolledUsers)), borderColor: C.green, tension: .25, spanGaps: true },
      { label: 'Completed', data: bm.map(x => pctOf(x.completedFemaleUsers, x.completedUsers)), borderColor: C.purple, tension: .25, spanGaps: true }] },
      options: { refLines: [{ y: 45, color: C.grey, label: '45%' }], scales: { y: pctAxis(), x: { grid: { display: false } } } } });
    const ageKeys = TM.AGE_ORDER.filter(a => K.byAge[a]);
    mk('c-co-age', { type: 'bar', data: { labels: ms, datasets: ageKeys.map((a, i) => ({ label: a, data: ms.map(m => K.byAge[a][m]?.registeredUsers || 0), backgroundColor: hexA(PAL[i % PAL.length], .75) })) },
      options: { scales: { x: { stacked: true, grid: { display: false } }, y: { ...cntAxis(), stacked: true } } } });
    const cs = K.counties.filter(c => c.county !== TM.UNSPECIFIED).slice(0, 20);
    const mx = Math.max(1, ...cs.flatMap(c => ms.map(m => K.countyMonth.get(c.county + '|' + m)?.registeredUsers || 0)));
    $('co-heat').innerHTML = `<thead><tr><th>${div()}</th>${ms.map(m => `<th>${m.slice(2)}</th>`).join('')}<th>Total</th></tr></thead><tbody>` +
      cs.map(c => `<tr><td>${esc(c.county)}</td>` + ms.map(m => { const v = K.countyMonth.get(c.county + '|' + m)?.registeredUsers || 0;
        return `<td style="background:${v ? hexA(C.teal, .08 + v / mx * .7) : 'transparent'}">${v || ''}</td>`; }).join('') + `<td><b>${fmt(c.registeredUsers)}</b></td></tr>`).join('') + '</tbody>';
  }

  // ════════ ASSESSMENT ════════
  function renderAssessment() {
    const msg = $('as-msg'), A = ST.assessment, ids = ['c-as-type', 'c-as-time', 'c-as-county'];
    if (!A || !A.totals.overall.studentsAttempted) {
      msg.style.display = 'block';
      msg.textContent = ST.assessmentErr ? 'Assessment results are unavailable: ' + ST.assessmentErr.message : A ? 'No assessment attempts on this course yet.' : 'Loading assessment results…';
      ids.forEach(id => empty(id, 'No assessment data.')); $('as-kpis').innerHTML = ''; $('as-heat').innerHTML = ''; $('as-type-i').textContent = ''; return;
    }
    msg.style.display = 'none';
    const O = A.totals.overall, rt = [...A.totals.responseTypes].filter(r => r.totalResponses).sort((a, b) => n(b.averageScore) - n(a.averageScore));
    const nm = s => s.replace(/_/g, ' ');
    $('as-kpis').innerHTML = [[fmt(O.studentsAttempted), 'Learners attempted'], [fmt(O.totalResponses), 'Responses'], [O.averageScore == null ? '—' : O.averageScore.toFixed(1), 'Average score'],
      [fp(O.correctRatePercent), 'Correct rate'], [O.averageTimeTaken == null ? '—' : Math.round(O.averageTimeTaken) + ' s', 'Avg time per response']].map(([v, l]) => `<div><b>${v}</b><span>${l}</span></div>`).join('');
    mk('c-as-type', { type: 'bar', data: { labels: rt.map(r => nm(r.responseType)), datasets: [
      { label: 'Average score', data: rt.map(r => r.averageScore == null ? null : +r.averageScore.toFixed(1)), backgroundColor: hexA(C.teal, .75), borderRadius: 3 },
      { label: 'Correct %', data: rt.map(r => r.correctRatePercent == null ? null : +r.correctRatePercent.toFixed(1)), backgroundColor: hexA(C.green, .75), borderRadius: 3 }] },
      options: { scales: { y: pctAxis({ ticks: { callback: v => v } }), x: { grid: { display: false } } } } });
    const worst = rt.filter(r => r.correctRatePercent != null).sort((a, b) => a.correctRatePercent - b.correctRatePercent)[0];
    $('as-type-i').textContent = worst ? `Hardest format: ${nm(worst.responseType)} (${fp(worst.correctRatePercent)} correct over ${fmt(worst.totalResponses)} responses).` : '';
    const pts = rt.filter(r => r.correctRatePercent != null && r.averageTimeTaken != null), mr = Math.max(...pts.map(r => r.totalResponses), 1);
    if (!pts.length) empty('c-as-time', 'No timing data.');
    else mk('c-as-time', { type: 'bubble', data: { datasets: [{ data: pts.map(r => ({ x: r.averageTimeTaken, y: r.correctRatePercent, r: 5 + Math.sqrt(r.totalResponses / mr) * 18, rt: r })),
      backgroundColor: pts.map((_, i) => hexA(PAL[i % PAL.length], .6)) }] },
      options: { plugins: { legend: { display: false }, tooltip: { callbacks: { label: x => `${nm(x.raw.rt.responseType)}: ${x.raw.y.toFixed(1)}% correct, ${Math.round(x.raw.x)} s, ${fmt(x.raw.rt.totalResponses)} responses` } } },
        scales: { x: { type: 'logarithmic', grid, title: { display: true, text: 'Average time (s, log)' } }, y: pctAxis({ title: { display: true, text: 'Correct %' } }) } } });
    const cs = A.counties.filter(c => c.overall.studentsAttempted && c.overall.averageScore != null).slice(0, 20);
    if (!cs.length) empty('c-as-county', 'No county breakdown.');
    else mk('c-as-county', { type: 'bar', data: { labels: cs.map(c => c.county), datasets: [{ label: 'Average score', data: cs.map(c => +c.overall.averageScore.toFixed(1)), backgroundColor: cs.map(c => hexA(tier(c.overall.averageScore, 75, 55), .75)), borderRadius: 3 }] },
      options: { indexAxis: 'y', plugins: { legend: { display: false }, tooltip: { callbacks: { afterLabel: x => `${cs[x.dataIndex].overall.studentsAttempted} learner(s)` } } }, scales: { x: pctAxis({ ticks: { callback: v => v } }), y: { grid: { display: false } } } } });
    const types = rt.map(r => r.responseType);
    $('as-heat').innerHTML = `<thead><tr><th>${div()}</th>${types.map(t => `<th>${esc(nm(t))}</th>`).join('')}</tr></thead><tbody>` +
      cs.map(c => `<tr><td>${esc(c.county)}</td>` + types.map(t => { const r = c.responseTypes.find(x => x.responseType === t); const v = r?.averageScore;
        return v == null ? '<td></td>' : `<td style="background:${hexA(tier(v, 75, 55), .12 + v / 100 * .45)}">${Math.round(v)}<small>${r.totalResponses}</small></td>`; }).join('') + '</tr>').join('') + '</tbody>';
  }

  // ════════ RISK ════════
  function renderRisk() {
    const cs = [...real()].sort((a, b) => b.riskScore - a.riskScore);
    if (!cs.length) { ['c-risk-stack', 'c-risk-scatter', 'c-risk-band', 'c-risk-driver', 'c-risk-age'].forEach(id => empty(id, 'No county data.')); $('risk-table').innerHTML = ''; return; }
    const t = top(cs, 25), keys = Object.keys(TM.RISK_PARTS);
    mk('c-risk-stack', { type: 'bar', data: { labels: t.map(c => c.name), datasets: keys.map(k => ({ label: TM.RISK_PARTS[k].label, data: t.map(c => +c.riskParts[k].toFixed(1)), backgroundColor: hexA(TM.RISK_PARTS[k].color, .8) })) },
      options: { indexAxis: 'y', refLines: [{ x: 45, color: C.purple, label: 'high' }, { x: 25, color: C.amber }], scales: { x: { stacked: true, min: 0, max: 100, grid }, y: { stacked: true, grid: { display: false } } } } });
    const mx = Math.max(...cs.map(c => c.registered), 1);
    mk('c-risk-scatter', { type: 'bubble', data: { datasets: ['high', 'medium', 'low'].map(b => ({ label: b, data: cs.filter(c => c.riskBand === b).map(c => ({ x: n(c.neverLoggedInPct), y: c.riskScore, r: 4 + Math.sqrt(c.registered / mx) * 16, c })),
      backgroundColor: hexA(BAND[b], .5), borderColor: BAND[b] })) },
      options: { plugins: { tooltip: { callbacks: { label: x => `${x.raw.c.name}: risk ${x.raw.y}, ${x.raw.x.toFixed(1)}% never logged in, driver: ${TM.RISK_PARTS[x.raw.c.riskDriver].label}` } } },
        refLines: [{ y: 45, color: C.purple }, { y: 25, color: C.amber }], scales: { x: pctAxis({ title: { display: true, text: 'Never logged in %' } }), y: { min: 0, max: 100, grid, title: { display: true, text: 'Risk score' } } } } });
    const bands = ['high', 'medium', 'low'];
    mk('c-risk-band', { type: 'doughnut', data: { labels: bands.map(b => b[0].toUpperCase() + b.slice(1)), datasets: [{ data: bands.map(b => cs.filter(c => c.riskBand === b).length), backgroundColor: bands.map(b => BAND[b]) }] },
      options: { cutout: '60%', plugins: { legend: { position: 'right' } } } });
    const byD = keys.map(k => cs.filter(c => c.riskDriver === k).reduce((a, c) => a + c.atRisk, 0));
    mk('c-risk-driver', { type: 'bar', data: { labels: keys.map(k => TM.RISK_PARTS[k].label), datasets: [{ data: byD, backgroundColor: keys.map(k => hexA(TM.RISK_PARTS[k].color, .8)), borderRadius: 3 }] },
      options: { indexAxis: 'y', plugins: { legend: { display: false } }, scales: { x: cntAxis(), y: { grid: { display: false } } } } });
    const ag = ST.ages.filter(a => a.registered);
    mk('c-risk-age', { type: 'bar', data: { labels: ag.map(a => a.name), datasets: [{ data: ag.map(a => a.riskScore), backgroundColor: ag.map(a => hexA(BAND[a.riskBand], .8)), borderRadius: 3 }] },
      options: { plugins: { legend: { display: false } }, scales: { y: { min: 0, max: 100, grid }, x: { grid: { display: false } } } } });
    const cols = [['name', div(), r => esc(r.name)], ['riskScore', 'Score', r => `<b style="color:${BAND[r.riskBand]}">${r.riskScore}</b>`], ['riskBand', 'Band', r => `<span class="badge b-${r.riskBand === 'high' ? 'critical' : r.riskBand}">${r.riskBand}</span>`],
      ['riskDriver', 'Main driver', r => TM.RISK_PARTS[r.riskDriver].label], ['registered', 'Registered', r => fmt(r.registered)], ['atRisk', 'At risk', r => fmt(r.atRisk)],
      ['neverLoggedInPct', 'Never logged in', r => fp(r.neverLoggedInPct)], ['enrolRatePct', 'Enrolled', r => fp(r.enrolRatePct)], ['estCompletionPct', 'Est. completion', r => fp(r.estCompletionPct)],
      ['femalePct', 'Female', r => fp(r.femalePct)], ['action', 'Action', r => `<span class="mono">${r.action}</span>`]];
    const st = renderRisk.sort || { k: 'riskScore', d: -1 };
    const rows = [...cs].sort((a, b) => { const x = a[st.k], y = b[st.k]; return (typeof x === 'string' ? String(x).localeCompare(y) : n(x) - n(y)) * st.d; });
    $('risk-table').innerHTML = `<thead><tr>${cols.map(([k, l]) => `<th data-k="${k}" class="${k === 'name' || k === 'riskDriver' || k === 'action' || k === 'riskBand' ? '' : 'num'}">${l}${st.k === k ? (st.d < 0 ? ' ↓' : ' ↑') : ''}</th>`).join('')}</tr></thead><tbody>` +
      rows.map(r => `<tr>${cols.map(([k, , f]) => `<td class="${k === 'name' || k === 'riskDriver' || k === 'action' || k === 'riskBand' ? '' : 'num'}">${f(r)}</td>`).join('')}</tr>`).join('') + '</tbody>';
    $('risk-table').querySelector('thead').onclick = e => { const k = e.target.closest('th')?.dataset.k; if (!k) return; renderRisk.sort = { k, d: st.k === k ? -st.d : -1 }; renderRisk(); };
  }

  // ════════ INTERVENTIONS ════════
  function renderInterventions() {
    const F = ST.interventions;
    $('iv-rules').innerHTML = '<thead><tr><th>Trigger</th><th>Fires when</th><th>Critical at</th><th>Severity</th><th>Action</th><th class="num">Fired</th></tr></thead><tbody>' +
      TM.TRIGGER_RULES.map(r => `<tr><td class="mono">${r.code}</td><td>${r.label} ${r.op === '>' ? '&gt;' : '&lt;'} ${r.threshold}${r.unit}</td><td class="mono">${r.op === '>' ? '&gt;' : '&lt;'} ${r.critical}${r.unit}</td>
        <td><span class="badge b-${r.base}">${r.base}</span></td><td class="mono">${r.action}</td><td class="num">${F.filter(i => i.trigger === r.code).length}</td></tr>`).join('') + '</tbody>';
    $('iv-feed').innerHTML = F.length ? F.slice(0, 150).map(iv => `<div class="irow i-${iv.severity}"><div class="ititle"><span>${iv.trigger.replace(/_/g, ' ')} <span class="mono">→ ${iv.action}</span></span>
      <span>${iv.n < TM.LOW_N ? `<span class="lown">small sample · n=${iv.n}</span> ` : ''}<span class="badge b-${iv.severity}">${iv.severity}</span> <span class="mono">${iv.metric.toFixed(1)}${iv.unit} ${iv.op === '>' ? '&gt;' : '&lt;'} ${iv.threshold}${iv.unit}</span></span></div>
      <div class="icounty">📍 ${esc(iv.county)} · ${fmt(iv.n)} learners</div><div class="ibody">${esc(iv.rationale)}</div></div>`).join('')
      : '<div class="fb-note" style="padding:12px">No triggers fired. Every county is within thresholds for this course.</div>';
    const trig = TM.TRIGGER_RULES.map(r => r.code).filter(c => F.some(i => i.trigger === c));
    if (!trig.length) ['c-iv-type', 'c-iv-sev', 'c-iv-action'].forEach(id => empty(id, 'No triggers fired.'));
    else {
      const sevs = ['critical', 'high', 'medium'], sc = { critical: C.purple, high: C.red, medium: C.amber };
      mk('c-iv-type', { type: 'bar', data: { labels: trig.map(t => t.replace(/_/g, ' ')), datasets: sevs.map(s => ({ label: s, data: trig.map(t => F.filter(i => i.trigger === t && i.severity === s).length), backgroundColor: hexA(sc[s], .8) })) },
        options: { indexAxis: 'y', scales: { x: { ...cntAxis(), stacked: true }, y: { stacked: true, grid: { display: false } } } } });
      const fires = {}; F.forEach(i => fires[i.county] = (fires[i.county] || 0) + (i.severity === 'critical' ? 3 : i.severity === 'high' ? 2 : 1));
      const fs = Object.entries(fires).sort((a, b) => b[1] - a[1]).slice(0, 20);
      mk('c-iv-sev', { type: 'bar', data: { labels: fs.map(d => d[0]), datasets: [{ data: fs.map(d => d[1]), backgroundColor: fs.map(d => hexA(d[1] >= 8 ? C.purple : d[1] >= 4 ? C.red : C.amber, .8)), borderRadius: 3 }] },
        options: { indexAxis: 'y', plugins: { legend: { display: false } }, scales: { x: cntAxis(), y: { grid: { display: false } } } } });
      const acts = [...new Set(F.map(i => i.action))];
      const learners = a => { const cs = new Set(F.filter(i => i.action === a).map(i => i.county)); return ST.counties.filter(c => cs.has(c.name)).reduce((s, c) => s + c.registered, 0); };
      mk('c-iv-action', { type: 'doughnut', data: { labels: acts.map(a => a.replace(/_/g, ' ').toLowerCase()), datasets: [{ data: acts.map(learners), backgroundColor: acts.map((_, i) => PAL[i % PAL.length]) }] },
        options: { cutout: '55%', plugins: { legend: { position: 'bottom', labels: { font: { size: 10 } } } } } });
    }
    const counties = [...new Set(F.map(i => i.county))].slice(0, 30);
    const sc = { critical: C.purple, high: C.red, medium: C.amber };
    $('iv-matrix').innerHTML = counties.length ? `<thead><tr><th>${div()}</th>${trig.map(t => `<th title="${t}">${t.split('_').map(w => w[0]).join('')}</th>`).join('')}</tr></thead><tbody>` +
      counties.map(c => `<tr><td>${esc(c)}</td>` + trig.map(t => { const iv = F.find(i => i.county === c && i.trigger === t); return iv ? `<td style="background:${hexA(sc[iv.severity], .7)};color:#fff" title="${iv.severity}">●</td>` : '<td></td>'; }).join('') + '</tr>').join('') + '</tbody>' : '';
  }

  // ════════ ONTOLOGY (Chart.js part) ════════
  function renderOntoChain() {
    const t = TM.countryTotals(), cb = curCB();
    const edges = [['County → Learner', 100], ['Learner → Session', pctOf(t.loggedIn, t.registered)], ['Session → Enrollment', pctOf(t.enrolled, t.loggedIn)], ['Enrollment → Completion', cb ? pctOf(cb.completed, cb.enrolled) : null]];
    mk('c-onto-chain', { type: 'bar', data: { labels: edges.map(e => e[0]), datasets: [{ data: edges.map(e => e[1] == null ? null : +e[1].toFixed(1)), backgroundColor: edges.map(e => hexA(tier(e[1], 60, 40), .8)), borderRadius: 4 }] },
      options: { plugins: { legend: { display: false } }, scales: { y: pctAxis(), x: { grid: { display: false } } } } });
    const weak = edges.slice(1).filter(e => e[1] != null).sort((a, b) => a[1] - b[1])[0];
    $('onto-chain-i').textContent = weak ? `Weakest edge: ${weak[0]} (${weak[1].toFixed(1)}% make it). That is where the chain breaks for this course.` : '';
  }

  // ════════ DATA QUALITY ════════
  function renderQuality() {
    const W = ST.world;
    if (W) {
      const tot = W.all.reduce((a, e) => a + e.registered, 0), un = W.unmapped.reduce((a, e) => a + e.registered, 0);
      const cs = ST.counties, creg = cs.reduce((a, c) => a + c.registered, 0), cun = cs.filter(c => c.name === TM.UNSPECIFIED || c.name === 'Unknown').reduce((a, c) => a + c.registered, 0);
      mk('c-dq-score', { type: 'bar', data: { labels: ['Country placed', `${div()} placed (${ST.entry?.label || ''})`], datasets: [
        { label: 'Placed', data: [pctOf(tot - un, tot), pctOf(creg - cun, creg)], backgroundColor: hexA(C.green, .8) },
        { label: 'Not placed', data: [pctOf(un, tot), pctOf(cun, creg)], backgroundColor: hexA(C.red, .6) }] },
        options: { indexAxis: 'y', scales: { x: { ...pctAxis(), stacked: true }, y: { stacked: true, grid: { display: false } } }, plugins: { tooltip: { callbacks: { label: x => `${x.dataset.label}: ${n(x.raw).toFixed(1)}%` } } } } });
      const merged = W.mapped.filter(e => e.raw.length > 1).length;
      $('dq-score-i').textContent = `${fmt(un)} of ${fmt(tot)} learners have a country value that matches no country. ${merged} countries were merged from several spellings. In ${ST.entry?.label || 'this country'}, ${fmt(cun)} of ${fmt(creg)} learners have no recognisable ${div().toLowerCase()}.`;
      $('dq-unmapped').innerHTML = '<thead><tr><th>Raw value</th><th class="num">Learners</th></tr></thead><tbody>' +
        (W.unmapped.length ? W.unmapped.map(e => `<tr><td>${esc(e.raw.map(r => r.name || '(blank)').join(', '))}</td><td class="num">${fmt(e.registered)}</td></tr>`).join('') : '<tr><td colspan="2">Every value was placed.</td></tr>') +
        '</tbody><thead><tr><th>Merged country</th><th class="num">From values</th></tr></thead><tbody>' +
        W.mapped.filter(e => e.raw.length > 1).map(e => `<tr><td>${esc(e.label)}</td><td class="num mono">${esc(e.raw.map(r => `${r.name} (${r.count})`).join(' · '))}</td></tr>`).join('') + '</tbody>';
    }
    const rows = [...ST.cleanup.entries()].map(([k, m]) => ({ k, total: [...m.values()].reduce((a, b) => a + b, 0), m })).sort((a, b) => b.total - a.total);
    $('dq-cleanup').innerHTML = `<thead><tr><th>Clean ${div().toLowerCase()}</th><th class="num">Learners</th><th>Raw values (learners)</th></tr></thead><tbody>` +
      rows.map(r => `<tr><td style="color:${r.k === TM.UNSPECIFIED ? C.red : 'inherit'}"><b>${esc(r.k)}</b></td><td class="num">${fmt(r.total)}</td><td class="mono">${[...r.m.entries()].sort((a, b) => b[1] - a[1]).slice(0, 25).map(([raw, c]) => `${esc(raw)} (${c})`).join(' · ')}${r.m.size > 25 ? ` … +${r.m.size - 25} more` : ''}</td></tr>`).join('') + '</tbody>';
  }

  TM.charts = { renderOverview, renderReach, renderActivation, renderGender, renderCourses, renderMatrix, renderAge, renderCohort, renderAssessment, renderRisk, renderInterventions, renderOntoChain, renderQuality, CH, C, PAL, BAND, hexA, tier, esc, fmt, short, mk, empty, pctAxis, cntAxis, grid, heatCell };
})();
