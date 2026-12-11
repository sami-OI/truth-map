// ══════════════════════════════════════════════════════════════
// ADVANCED VIEWS — Context, Labour Market, Connectivity & Hazards,
// Priority Index, Sources, and the advanced Cohort cards.
// Includes a Gapminder-style animated motion chart and a Kenya county map.
// ══════════════════════════════════════════════════════════════
(function () {
  const ST = TM.ST, A = TM.ADV, EXT = TM.EXT, { n, pctOf, fp } = TM;
  const { C, PAL, hexA, tier, esc, fmt, short, mk, empty, pctAxis, cntAxis, grid } = TM.charts;
  const $ = id => document.getElementById(id);
  const tt = $('tt');
  const showTT = (ev, html) => { tt.innerHTML = html; tt.style.display = 'block'; tt.style.left = Math.min(ev.clientX + 14, innerWidth - 330) + 'px'; tt.style.top = (ev.clientY + 14) + 'px'; };
  const hideTT = () => { tt.style.display = 'none'; };
  const boxMsg = (id, msg) => { const el = $(id); if (el) el.innerHTML = `<div class="empty">${esc(msg)}</div>`; };
  const kpis = (id, arr) => { $(id).innerHTML = arr.map(([v, l, s]) => `<div><b>${v}</b><span>${l}</span>${s ? `<i class="src">${s}</i>` : ''}</div>`).join(''); };
  const srcTag = k => `<span class="src-tag" title="${esc(EXT.SOURCES[k].name)}">${EXT.SOURCES[k].short}</span>`;
  const r1 = v => v == null ? '—' : (+v).toFixed(1);
  const money = v => v == null ? '—' : '$' + Math.round(v).toLocaleString();

  // ════════ Gapminder-style motion chart (D3) ════════
  const MOTION = {};
  function motion(id, cfg) {
    const el = $(id); if (!el) return;
    clearInterval(MOTION[id]?.timer);
    el.innerHTML = '';
    const W = Math.max(320, el.clientWidth), H = Math.max(260, el.clientHeight - 40);
    const m = { l: 56, r: (cfg.rMax || 26) + 12, t: (cfg.rMax || 26) / 2 + 6, b: 38 };
    const all = cfg.series.flatMap(s => cfg.frames.map((f, i) => s.values[i]).filter(v => v && v.x != null && v.y != null));
    if (!all.length) { boxMsg(id, cfg.emptyMsg || 'No data.'); return; }
    const xExt = d3.extent(all, d => d.x), yExt = cfg.y.domain || d3.extent(all, d => d.y);
    const x = (cfg.x.log ? d3.scaleLog().domain([Math.max(cfg.x.minLog || 1, xExt[0] * .8), xExt[1] * 1.2]) : d3.scaleLinear().domain([0, xExt[1] * 1.08])).range([m.l, W - m.r]).clamp(true);
    const y = d3.scaleLinear().domain([Math.min(0, yExt[0]), yExt[1] * (cfg.y.domain ? 1 : 1.08)]).range([H - m.b, m.t]).nice();
    const rMax = d3.max(all, d => d.r) || 1, r = d3.scaleSqrt().domain([0, rMax]).range([2, cfg.rMax || 26]);
    const svg = d3.select(el).append('svg').attr('viewBox', `0 0 ${W} ${H}`).style('height', H + 'px');
    const yearTxt = svg.append('text').attr('x', W / 2).attr('y', H / 2 + 30).attr('text-anchor', 'middle').attr('font-size', Math.min(120, W / 5)).attr('fill', '#EEF2F6').attr('font-family', 'Comfortaa, sans-serif');
    svg.append('g').attr('transform', `translate(0,${H - m.b})`).call(d3.axisBottom(x).ticks(6, cfg.x.log ? '~s' : undefined).tickFormat(cfg.x.fmt || null)).call(g => g.selectAll('text').attr('fill', '#475569'));
    svg.append('g').attr('transform', `translate(${m.l},0)`).call(d3.axisLeft(y).ticks(6).tickFormat(cfg.y.fmt || null)).call(g => g.selectAll('text').attr('fill', '#475569'));
    svg.append('text').attr('x', W - m.r).attr('y', H - 4).attr('text-anchor', 'end').attr('font-size', 11).attr('fill', '#475569').text(cfg.x.label);
    svg.append('text').attr('transform', `translate(12,${m.t}) rotate(-90)`).attr('text-anchor', 'end').attr('font-size', 11).attr('fill', '#475569').text(cfg.y.label);
    const trailG = svg.append('g'), bubG = svg.append('g');
    const trails = new Set(cfg.trails || []);
    const ctl = document.createElement('div'); ctl.className = 'motion-ctl';
    ctl.innerHTML = `<button class="btn sm" data-play>▶ Play</button><input type="range" min="0" max="${cfg.frames.length - 1}" value="${cfg.frames.length - 1}"><span class="mono" data-lbl></span><span class="fb-note">Click a bubble to draw its trail</span>`;
    el.appendChild(ctl);
    const slider = ctl.querySelector('input'), lbl = ctl.querySelector('[data-lbl]'), playB = ctl.querySelector('[data-play]');
    function draw(i, dur = 250) {
      yearTxt.text(cfg.frames[i]); lbl.textContent = cfg.frames[i];
      const data = cfg.series.map(s => ({ s, v: s.values[i] })).filter(d => d.v && d.v.x != null && d.v.y != null).sort((a, b) => b.v.r - a.v.r);
      const g = bubG.selectAll('g.b').data(data, d => d.s.id);
      g.exit().transition().duration(dur).style('opacity', 0).remove();
      const ge = g.enter().append('g').attr('class', 'b').style('cursor', 'pointer')
        .attr('transform', d => `translate(${x(d.v.x)},${y(d.v.y)})`)
        .on('mousemove', (ev, d) => showTT(ev, cfg.tip(d.s, d.v, cfg.frames[+slider.value]))).on('mouseleave', hideTT)
        .on('click', (ev, d) => { trails.has(d.s.id) ? trails.delete(d.s.id) : trails.add(d.s.id); drawTrails(+slider.value); });
      ge.append('circle').attr('stroke', '#fff').attr('stroke-width', 1);
      ge.append('text').attr('font-size', 10.5).attr('fill', C.ink).attr('paint-order', 'stroke').attr('stroke', '#fff').attr('stroke-width', 3);
      const all2 = ge.merge(g);
      all2.transition().duration(dur).ease(d3.easeLinear).attr('transform', d => `translate(${x(d.v.x)},${y(d.v.y)})`);
      all2.select('circle').transition().duration(dur).attr('r', d => r(d.v.r || 0)).attr('fill', d => hexA(d.s.color, d.s.highlight ? .85 : .55)).attr('stroke', d => d.s.highlight ? C.ink : '#fff').attr('stroke-width', d => d.s.highlight ? 2 : 1);
      all2.select('text').attr('x', d => r(d.v.r || 0) + 3).attr('dy', '0.35em').text(d => d.s.highlight || r(d.v.r || 0) > 10 || trails.has(d.s.id) ? d.s.label : '');
      drawTrails(i);
    }
    function drawTrails(i) {
      const tr = cfg.series.filter(s => trails.has(s.id)).map(s => ({ s, pts: s.values.slice(0, i + 1).map((v, k) => v && v.x != null && v.y != null ? [x(v.x), y(v.y), cfg.frames[k]] : null).filter(Boolean) }));
      const p = trailG.selectAll('path').data(tr, d => d.s.id); p.exit().remove();
      p.enter().append('path').attr('fill', 'none').attr('stroke-width', 1.5).merge(p).attr('stroke', d => d.s.color).attr('d', d => d3.line()(d.pts.map(q => [q[0], q[1]])));
      const dots = trailG.selectAll('circle').data(tr.flatMap(d => d.pts.map(q => ({ q, s: d.s })))); dots.exit().remove();
      dots.enter().append('circle').attr('r', 2.5).merge(dots).attr('cx', d => d.q[0]).attr('cy', d => d.q[1]).attr('fill', d => d.s.color);
    }
    slider.oninput = () => draw(+slider.value, 0);
    playB.onclick = () => {
      const st = MOTION[id];
      if (st.timer) { clearInterval(st.timer); st.timer = null; playB.textContent = '▶ Play'; return; }
      if (+slider.value >= cfg.frames.length - 1) slider.value = 0;
      playB.textContent = '❚❚ Pause';
      st.timer = setInterval(() => { const v = +slider.value + 1; if (v >= cfg.frames.length) { clearInterval(st.timer); st.timer = null; playB.textContent = '▶ Play'; return; } slider.value = v; draw(v, cfg.step || 500); }, cfg.step || 500);
    };
    MOTION[id] = { timer: null };
    draw(cfg.frames.length - 1, 0);
  }

  // ════════ Kenya county map (D3) ════════
  function kenyaMap(id, { value, color, fmtV, label, points = [], tip, legend }) {
    const el = $(id); if (!el) return;
    if (!A.KGEO) { boxMsg(id, 'Kenya boundaries did not load.'); return; }
    el.innerHTML = '';
    const W = Math.max(300, el.clientWidth), H = Math.max(260, el.clientHeight);
    const proj = d3.geoMercator().fitSize([W, H - 20], A.KGEO), path = d3.geoPath(proj);
    const svg = d3.select(el).append('svg').attr('viewBox', `0 0 ${W} ${H}`);
    svg.append('g').selectAll('path').data(A.KGEO.features).join('path').attr('d', path)
      .attr('fill', f => { const v = value(f.properties.name); return v == null ? '#F1F5F9' : color(v); }).attr('stroke', '#fff').attr('stroke-width', .8)
      .on('mousemove', (ev, f) => showTT(ev, tip ? tip(f.properties.name, value(f.properties.name)) : `<b>${esc(f.properties.name)}</b> · ${esc(f.properties.province)}<br>${label}: ${fmtV(value(f.properties.name))}`))
      .on('mouseleave', hideTT);
    svg.append('g').selectAll('circle').data(points.filter(p => p.lon != null)).join('circle')
      .attr('cx', p => proj([p.lon, p.lat])[0]).attr('cy', p => proj([p.lon, p.lat])[1]).attr('r', p => p.r || 6)
      .attr('fill', p => hexA(p.color || C.red, .7)).attr('stroke', '#fff')
      .on('mousemove', (ev, p) => showTT(ev, p.tip)).on('mouseleave', hideTT);
    if (legend) { const lg = document.createElement('div'); lg.className = 'map-legend'; lg.innerHTML = legend; el.appendChild(lg); }
  }
  const seq = (max, from = '#EAF1FA', to = '#2A5494') => d3.scaleSequential([0, Math.max(1e-9, max)], d3.interpolateRgb(from, to));

  // ════════ CONTEXT (World Bank + Gapminder) ════════
  function renderContext() {
    const P = A.prog;
    if (!P) { ['c-cx-conn'].forEach(id => empty(id, 'Loading open data…')); boxMsg('cx-motion', 'Loading World Bank and Gapminder data…'); $('cx-table').innerHTML = ''; $('cx-card').innerHTML = ''; return; }
    const sel = ST.entry?.key;
    // country card (Argos-style): sparklines of indicators for the selected country
    const me = P.find(p => p.entry.key === sel);
    const gmRows = (A.gm?.rows || []).filter(r => r.iso3 === me?.iso3);
    const g = gmRows[gmRows.length - 1];
    $('cx-card-t').textContent = `Country card · ${ST.entry?.label || ''}`;
    $('cx-card').innerHTML = me ? Object.entries(EXT.WB_IND).map(([code, m]) => {
      const s = me.series[m.key], l = EXT.latest(s);
      return `<div class="spark"><div class="sp-h"><span>${esc(m.label)}</span><b>${l ? r1(l.value) : '—'}</b></div><div class="sp-u">${esc(m.unit)}${l ? ' · ' + l.year : ''} ${srcTag('worldbank')}</div><canvas id="sp-${m.key}" height="46"></canvas></div>`;
    }).join('') + (g ? `<div class="spark"><div class="sp-h"><span>Median daily income</span><b>$${r1(g.income)}</b></div><div class="sp-u">2021 PPP $ per day · ${g.year} ${srcTag('gapminder')}</div><canvas id="sp-income" height="46"></canvas></div>
      <div class="spark"><div class="sp-h"><span>Life expectancy</span><b>${r1(g.lex)}</b></div><div class="sp-u">years · ${g.year} ${srcTag('gapminder')}</div><canvas id="sp-lex" height="46"></canvas></div>` : '') : '<div class="fb-note">No World Bank code for this country.</div>';
    const spark = (cid, pts, col) => { if (!$(cid) || !pts?.length) return; mk(cid, { type: 'line', data: { labels: pts.map(p => p.year), datasets: [{ data: pts.map(p => p.value), borderColor: col, backgroundColor: hexA(col, .12), fill: true, pointRadius: 0, borderWidth: 1.6, tension: .25 }] },
      options: { animation: false, plugins: { legend: { display: false }, tooltip: { callbacks: { label: c => r1(c.raw) } } }, scales: { x: { display: false }, y: { display: false } } } }); };
    if (me) { Object.values(EXT.WB_IND).forEach((m, i) => spark('sp-' + m.key, me.series[m.key], m.better === 'down' ? C.red : PAL[i % PAL.length]));
      spark('sp-income', gmRows.filter(r => r.year >= 2000).map(r => ({ year: r.year, value: r.income })), C.teal); spark('sp-lex', gmRows.filter(r => r.year >= 2000).map(r => ({ year: r.year, value: r.lex })), C.green); }

    // connectivity vs activation, weighted regression → over/under performers
    const pts = P.filter(p => p.internet && p.loggedInPct != null && p.registered >= 20);
    const reg = A.wls(pts.map(p => ({ x: p.internet.value, y: p.loggedInPct, w: Math.sqrt(p.registered) })));
    const mxR = Math.max(1, ...pts.map(p => p.registered));
    if (pts.length < 2) empty('c-cx-conn', 'Not enough countries with World Bank internet data.');
    else mk('c-cx-conn', { type: 'bubble', data: { datasets: [
      { label: 'Countries', data: pts.map(p => ({ x: p.internet.value, y: p.loggedInPct, r: 4 + Math.sqrt(p.registered / mxR) * 20, p })),
        backgroundColor: pts.map(p => hexA(p.entry.key === sel ? C.green : C.teal, p.entry.key === sel ? .8 : .45)), borderColor: pts.map(p => p.entry.key === sel ? C.ink : C.teal) },
      ...(reg ? [{ type: 'line', label: 'Expected (weighted fit)', data: [0, 100].map(xv => ({ x: xv, y: Math.max(0, Math.min(100, reg.a + reg.b * xv)) })), borderColor: C.amber, borderDash: [5, 4], pointRadius: 0, borderWidth: 1.5 }] : [])] },
      options: { plugins: { tooltip: { callbacks: { label: c => c.raw.p ? `${c.raw.p.label}: ${r1(c.raw.x)}% online (${c.raw.p.internet.year}), ${r1(c.raw.y)}% of ${fmt(c.raw.p.registered)} learners logged in` + (reg ? `, ${c.raw.y - (reg.a + reg.b * c.raw.x) >= 0 ? '+' : ''}${r1(c.raw.y - (reg.a + reg.b * c.raw.x))}pp vs expected` : '') : '' } } },
        scales: { x: pctAxis({ title: { display: true, text: 'Population using the internet (World Bank)' } }), y: pctAxis({ title: { display: true, text: 'Truth Map learners who logged in' } }) } } });
    if (reg) {
      const resid = pts.map(p => ({ p, d: p.loggedInPct - (reg.a + reg.b * p.internet.value) })).sort((a, b) => b.d - a.d);
      $('cx-conn-i').innerHTML = `Each extra 10 points of national internet use goes with <b>${reg.b >= 0 ? '+' : ''}${r1(reg.b * 10)}pp</b> activation across ${pts.length} countries (learner-weighted). ` +
        `Best above expectation: <b>${esc(resid[0].p.label)}</b> (${resid[0].d >= 0 ? '+' : ''}${r1(resid[0].d)}pp). Furthest below: <b>${esc(resid[resid.length - 1].p.label)}</b> (${r1(resid[resid.length - 1].d)}pp): the gap there is not explained by connectivity alone.`;
    }

    // motion chart: GDP vs internet over time (Gapminder style), size = population
    const years = []; for (let y = 2000; y <= new Date().getFullYear() - 1; y++) years.push(y);
    const gmBy = d3.group(A.gm?.rows || [], r => r.iso3);
    const series = P.filter(p => p.iso3 && gmBy.has(p.iso3)).map((p, i) => {
      const gm = gmBy.get(p.iso3), wbI = p.series.internet || [];
      let lastI = null;
      return { id: p.iso3, label: p.label, color: PAL[i % PAL.length], highlight: p.entry.key === sel, reg: p.registered,
        values: years.map(yv => { const g2 = gm.find(r => r.year === yv); const wi = wbI.find(s => s.year === yv); if (wi) lastI = wi.value; return g2 ? { x: g2.gdp, y: wi ? wi.value : null, r: g2.pop, income: g2.income, lex: g2.lex } : null; }) };
    });
    const lastYear = years.filter((y, i) => series.some(s => s.values[i]?.y != null)).pop();
    const fr = years.filter(y => y <= (lastYear || years[years.length - 1]));
    motion('cx-motion', { frames: fr, series: series.map(s => ({ ...s, values: s.values.slice(0, fr.length) })), trails: series.filter(s => s.highlight).map(s => s.id),
      x: { label: 'GDP per person (PPP $, log) · Gapminder', log: true, minLog: 300, fmt: d3.format('~s') }, y: { label: 'Internet users % · World Bank', domain: [0, 100], fmt: v => v + '%' }, rMax: 34, step: 450,
      emptyMsg: 'No Gapminder data for these countries.',
      tip: (s, v, yr) => `<b>${esc(s.label)}</b> · ${yr}<br>GDP/person ${money(v.x)} · internet ${r1(v.y)}%<br>population ${d3.format('.3s')(v.r)} · income $${r1(v.income)}/day · life exp. ${r1(v.lex)}<br>Truth Map learners: ${fmt(s.reg)}` });

    // indicator matrix (heat, column-normalised)
    const cols = [['registered', 'Learners', fmt, 'up', 'Truth Map'], ['loggedInPct', 'Logged in %', r1, 'up', 'Truth Map'], ['femalePct', 'Female %', r1, 'up', 'Truth Map'],
      ['internet', 'Internet %', v => r1(v?.value), 'up', 'World Bank'], ['mobile', 'Mobile /100', v => r1(v?.value), 'up', 'World Bank'], ['electricity', 'Electricity %', v => r1(v?.value), 'up', 'World Bank'],
      ['youthUnemp', 'Youth unemp. %', v => r1(v?.value), 'down', 'World Bank'], ['neetF', 'Female NEET %', v => r1(v?.value), 'down', 'World Bank'], ['gdpPpp', 'GDP/person PPP', v => money(v?.value), 'up', 'World Bank']];
    const val = (p, k) => { const v = p[k]; return v == null ? null : typeof v === 'object' ? v.value : v; };
    const ext = Object.fromEntries(cols.map(([k]) => [k, d3.extent(P.map(p => val(p, k)).filter(v => v != null))]));
    $('cx-table').innerHTML = `<thead><tr><th>Country</th>${cols.map(([, l, , , s]) => `<th title="${s}">${l}</th>`).join('')}</tr></thead><tbody>` +
      P.map(p => `<tr class="${p.entry.key === sel ? 'sel' : ''}"><td>${esc(p.label)}</td>` + cols.map(([k, , f, better]) => {
        const v = val(p, k); if (v == null) return '<td></td>';
        const [lo, hi] = ext[k], t = hi > lo ? (v - lo) / (hi - lo) : .5, good = better === 'up' ? t : 1 - t;
        return `<td style="background:${hexA(good >= .5 ? C.green : C.red, .06 + Math.abs(good - .5) * .7)}" title="${typeof p[k] === 'object' && p[k] ? 'year ' + p[k].year : ''}">${f(p[k])}</td>`;
      }).join('') + '</tr>').join('') + '</tbody>';

    // readiness radar: selected vs programme median (normalised 0–100, higher = better)
    const keys = ['internet', 'mobile', 'electricity', 'youthUnemp', 'neetF'];
    const norm = (k, v) => { if (v == null) return null; const [lo, hi] = ext[k]; const t = hi > lo ? (v - lo) / (hi - lo) * 100 : 50; return EXT.WB_IND[Object.keys(EXT.WB_IND).find(c => EXT.WB_IND[c].key === k)].better === 'down' ? 100 - t : t; };
    const med = k => d3.median(P.map(p => val(p, k)).filter(v => v != null));
    if (!me) empty('c-cx-radar', 'No data for this country.');
    else mk('c-cx-radar', { type: 'radar', data: { labels: keys.map(k => ({ internet: 'Internet use', mobile: 'Mobile subs.', electricity: 'Electricity', youthUnemp: 'Youth employment', neetF: 'Young women in EET' })[k]), datasets: [
      { label: ST.entry.label, data: keys.map(k => norm(k, val(me, k))), borderColor: C.green, backgroundColor: hexA(C.green, .15), borderWidth: 2 },
      { label: 'Programme median', data: keys.map(k => norm(k, med(k))), borderColor: C.grey, backgroundColor: hexA(C.grey, .08), borderDash: [4, 3] }] },
      options: { scales: { r: { min: 0, max: 100, ticks: { display: false }, grid: { color: '#E2E8F0' }, pointLabels: { font: { size: 10 } } } } } });
  }

  // ════════ LABOUR MARKET (KLMIS, Kenya) ════════
  let LM_METRIC = 'vacPer100', LM_COUNTY = '';
  function renderLabour() {
    const note = $('lm-msg');
    if (!A.isKenya()) { note.style.display = 'block'; note.textContent = 'KLMIS covers Kenya only. Pick Kenya to see job demand next to learners.'; clearLabour(); return; }
    if (!A.klmis) { note.style.display = 'block'; note.textContent = A.errors.klmis ? 'KLMIS is unavailable right now: ' + A.errors.klmis.message : 'Loading Kenya job vacancies from KLMIS…'; clearLabour(); return; }
    note.style.display = 'none';
    const K = A.klmis, rows = A.countyJoin();
    const learners = rows.reduce((s, r) => s + r.c.registered, 0), vac = Object.values(K.byCounty).reduce((s, c) => s + c.vacancies, 0);
    const q = K.quality;
    drawChain(K, rows); drawButterfly();
    // map
    const metrics = {
      vacPer100: ['Vacancies per 100 learners (smoothed)', r => r.vacPer100Adj, v => r1(v)], vacancies: ['Vacancies (KLMIS)', r => r.vacancies, fmt],
      registered: ['Registered learners', r => r.c.registered, fmt], neverLoggedInPct: ['Never logged in %', r => r.c.neverLoggedInPct, v => r1(v) + '%'],
      index: ['Priority Index', r => r.index, v => v], outageEvents: ['Internet outage events (province, 365 d)', r => r.outageEvents, fmt] };
    $('lm-metric').innerHTML = Object.entries(metrics).map(([k, [l]]) => `<option value="${k}"${k === LM_METRIC ? ' selected' : ''}>${l}</option>`).join('');
    const PI = Object.fromEntries(A.priorityIndex().map(r => [r.name, r]));
    const byName = Object.fromEntries(rows.map(r => [r.name, { ...r, index: PI[r.name]?.index }]));
    // counties with vacancies but no learners still show on the vacancy maps
    Object.values(K.byCounty).forEach(v => { if (!byName[v.name]) byName[v.name] = { name: v.name, vacancies: v.vacancies, topSector: v.topSector, c: { registered: 0, neverLoggedInPct: null } }; });
    const [ml, fn, ff] = metrics[LM_METRIC];
    const vals = Object.values(byName).map(fn).filter(v => v != null && isFinite(v));
    const scale = d3.scaleSequentialQuantile(vals.length ? vals : [0, 1], d3.interpolateRgb('#EAF1FA', ['neverLoggedInPct', 'index', 'outageEvents'].includes(LM_METRIC) ? '#6D28D9' : '#2A5494'));
    kenyaMap('lm-map', { value: nm => { const r = byName[nm]; const v = r ? fn(r) : null; return v == null || !isFinite(v) || (LM_METRIC === 'vacancies' && v <= 0) ? null : v; }, color: scale, fmtV: v => v == null ? '—' : ff(v), label: ml,
      tip: (nm) => { const r = byName[nm]; return `<b>${esc(nm)}</b> · ${esc(A.PROVINCE[nm] || '')}<br>${ml}: <b>${r && fn(r) != null ? ff(fn(r)) : '—'}</b>` + (r ? `<br>${fmt(r.c.registered)} learners · ${fmt(r.vacancies || 0)} vacancies${r.topSector ? '<br>Top sector: ' + esc(short(r.topSector, 40)) : ''}` : ''); },
      legend: `${esc(ml)} · shaded by rank (quantiles), light → dark · grey = no data` });
    // supply–demand quadrant
    const pts = rows.filter(r => r.c.registered > 0 && r.vacancies > 0);
    const mx = d3.median(pts, r => r.c.registered), my = d3.median(pts, r => r.vacancies);
    if (pts.length < 2) empty('c-lm-quad', 'Not enough counties with both learners and vacancies.');
    else mk('c-lm-quad', { type: 'bubble', data: { datasets: [{ data: pts.map(r => ({ x: r.c.registered, y: r.vacancies, r: 4 + Math.sqrt(r.c.enrolled / Math.max(1, d3.max(pts, p => p.c.enrolled))) * 16, row: r })),
      backgroundColor: pts.map(r => hexA(tier(r.c.enrolRatePct, 60, 30), .55)), borderColor: pts.map(r => tier(r.c.enrolRatePct, 60, 30)) }] },
      options: { plugins: { legend: { display: false }, tooltip: { callbacks: { label: c => `${c.raw.row.name}: ${fmt(c.raw.x)} learners, ${fmt(c.raw.y)} vacancies, ${fp(c.raw.row.c.enrolRatePct)} enrolled` } } },
        refLines: [{ x: mx, color: C.grey }, { y: my, color: C.grey }],
        scales: { x: { type: 'logarithmic', grid, title: { display: true, text: 'Registered learners (Truth Map, log)' } }, y: { type: 'logarithmic', grid, title: { display: true, text: 'Advertised vacancies (KLMIS, log)' } } } } });
    const hiHi = pts.filter(r => r.c.registered >= mx && r.vacancies >= my).map(r => r.name), loHi = pts.filter(r => r.c.registered < mx && r.vacancies >= my).map(r => r.name);
    const noLearners = Object.values(K.byCounty).filter(v => !rows.some(r => r.name === v.name && r.c.registered > 0)).sort((a, b) => b.vacancies - a.vacancies).slice(0, 6);
    $('lm-quad-i').innerHTML = `<b>Strong both</b> (job pathways ready): ${esc(hiHi.join(', ') || '—')}. <b>Demand ahead of learners</b> (recruit here): ${esc(loHi.join(', ') || '—')}.` +
      (noLearners.length ? ` <b>Hiring, but no learners yet:</b> ${noLearners.map(v => `${esc(v.name)} (${fmt(v.vacancies)})`).join(', ')}.` : '');
    // sectors / occupations / quality / pressure
    const bar = (cid, d, col, horiz = true) => { if (!d?.labels?.length) return empty(cid, 'No data.');
      mk(cid, { type: 'bar', data: { labels: d.labels.map(l => short(l.replace(/^\d+ — /, ''), 34)), datasets: [{ data: d.values, backgroundColor: hexA(col, .78), borderRadius: 3 }] },
        options: { indexAxis: horiz ? 'y' : 'x', plugins: { legend: { display: false } }, scales: { x: horiz ? cntAxis() : { grid: { display: false } }, y: horiz ? { grid: { display: false }, ticks: { font: { size: 10 } } } : cntAxis() } } }); };
    bar('c-lm-sector', K.sectors, '#5AADAD');
    // skills
    const opts = Object.values(K.byCounty).sort((a, b) => b.vacancies - a.vacancies);
    $('lm-skill-county').innerHTML = `<option value="">All Kenya</option>` + opts.map(v => `<option value="${esc(v.name)}"${v.name === LM_COUNTY ? ' selected' : ''}>${esc(v.name)} · ${fmt(v.vacancies)}</option>`).join('');
    renderSkills();
    // table
    const T = [...rows].filter(r => r.c.registered > 0).sort((a, b) => b.c.registered - a.c.registered);
    $('lm-table').innerHTML = `<thead><tr><th>County</th><th class="num">Learners</th><th class="num">Enrolled</th><th class="num">Est. completed</th><th class="num">Vacancies</th><th class="num" title="Smoothed toward the national rate so small counties don't dominate">Vac. / 100 learners*</th><th>Top hiring sector</th></tr></thead><tbody>` +
      T.map(r => `<tr><td>${esc(r.name)}</td><td class="num">${fmt(r.c.registered)}</td><td class="num">${fmt(r.c.enrolled)}</td><td class="num">${fmt(r.c.estCompleted)}</td><td class="num">${fmt(r.vacancies)}</td><td class="num" title="raw ${r1(r.vacPer100)}">${r1(r.vacPer100Adj)}</td><td>${esc(short(r.topSector || '—', 46))}</td></tr>`).join('') + '</tbody>';
  }
  async function renderSkills() {
    empty('c-lm-skills', 'Loading skills in demand…');
    try { const d = await A.loadSkills(LM_COUNTY);
      if (!d?.labels?.length) return empty('c-lm-skills', 'No skills data for this county.');
      const dig = d.labels.map(l => A.DIGITAL.test(l));
      mk('c-lm-skills', { type: 'bar', data: { labels: d.labels.map(l => short(l, 34)), datasets: [{ data: d.values, backgroundColor: dig.map(x => x ? hexA(C.green, .85) : hexA('#5AADAD', .35)), borderRadius: 3 }] },
        options: { indexAxis: 'y', plugins: { legend: { display: false } }, scales: { x: cntAxis(), y: { grid: { display: false }, ticks: { font: { size: 10 } } } } } });
      const tot = d.values.reduce((a, b) => a + b, 0), dv = d.values.reduce((a, b, i) => a + (dig[i] ? b : 0), 0);
      $('lm-skills-i').innerHTML = tot ? `<b class="big-i">${Math.round(dv / tot * 100)}%</b> of skill mentions${LM_COUNTY ? ' in ' + esc(LM_COUNTY) : ''} are digital: what our courses build.` : '';
    } catch (e) { empty('c-lm-skills', 'KLMIS skills unavailable: ' + e.message); }
  }
  function clearLabour() { ['c-lm-quad', 'c-lm-sector', 'c-lm-skills', 'c-lm-butterfly'].forEach(id => empty(id, '—')); boxMsg('lm-map', '—'); boxMsg('lm-chain', '—'); $('lm-table').innerHTML = ''; $('lm-quad-i').textContent = ''; $('lm-skills-i').textContent = ''; }

  // ── the relationship, drawn: our data (green) → join → KLMIS (brown) ──
  function drawChain(K, rows) {
    const el = $('lm-chain'); el.innerHTML = '';
    const W = Math.max(640, el.clientWidth), H = Math.max(200, el.clientHeight);
    const learners = rows.reduce((s, r) => s + r.c.registered, 0), withL = rows.filter(r => r.c.registered > 0);
    const matched = withL.filter(r => K.byCounty[r.name]).length, digital = (K.skills._all?.labels || []).filter(l => A.DIGITAL.test(l)).length;
    const G = '#396FB9', B = '#5AADAD';
    const nodes = [
      { id: 'l', x: .08, y: .3, c: G, t: fmt(learners), s: 'learners with a county' },
      { id: 'c', x: .3, y: .3, c: G, t: withL.length, s: 'counties' },
      { id: 'k', x: .52, y: .3, c: B, t: Object.keys(K.byCounty).length, s: 'KLMIS counties' },
      { id: 'v', x: .73, y: .3, c: B, t: fmt(K.total), s: 'job vacancies' },
      { id: 'sk', x: .92, y: .3, c: B, t: 'Skills', s: 'employers ask for' },
      { id: 'co', x: .3, y: .8, c: G, t: 'Courses', s: 'AI literacy' },
      { id: 'se', x: .73, y: .8, c: B, t: K.sectors?.labels?.length || '—', s: 'sectors hiring' },
    ];
    const N = Object.fromEntries(nodes.map(n => [n.id, n]));
    const links = [['l', 'c', 'live in'], ['c', 'k', `${matched} matched by name`, true], ['k', 'v', 'advertise'], ['v', 'sk', 'need'], ['v', 'se', 'in'], ['co', 'sk', 'teach digital skills', false, true]];
    const svg = d3.select(el).append('svg').attr('viewBox', `0 0 ${W} ${H}`);
    svg.append('defs').append('marker').attr('id', 'ch-arr').attr('viewBox', '0 0 10 6').attr('refX', 10).attr('refY', 3).attr('markerWidth', 8).attr('markerHeight', 8).attr('orient', 'auto').append('path').attr('d', 'M0,0L10,3L0,6z').attr('fill', '#94A3B8');
    const P = n => [n.x * W, n.y * H];
    links.forEach(([a, b, lab, join, dash]) => {
      const [x1, y1] = P(N[a]), [x2, y2] = P(N[b]), dx = x2 - x1, dy = y2 - y1, L = Math.hypot(dx, dy), ux = dx / L, uy = dy / L;
      const s = [x1 + ux * 62, y1 + uy * 30], e = [x2 - ux * 66, y2 - uy * 32];
      svg.append('line').attr('x1', s[0]).attr('y1', s[1]).attr('x2', e[0]).attr('y2', e[1]).attr('stroke', join ? C.ink : '#94A3B8').attr('stroke-width', join ? 2.5 : 1.5).attr('stroke-dasharray', dash ? '5 4' : null).attr('marker-end', 'url(#ch-arr)');
      svg.append('text').attr('x', (s[0] + e[0]) / 2).attr('y', (s[1] + e[1]) / 2 - 7).attr('text-anchor', 'middle').attr('font-size', 11.5).attr('font-weight', join ? 700 : 400).attr('fill', join ? C.ink : '#475569').attr('paint-order', 'stroke').attr('stroke', '#fff').attr('stroke-width', 4).text(lab);
    });
    const g = svg.append('g').selectAll('g').data(nodes).join('g').attr('transform', n => `translate(${P(n)})`);
    g.append('rect').attr('x', -60).attr('y', -28).attr('width', 120).attr('height', 56).attr('rx', 12).attr('fill', n => hexA(n.c, .1)).attr('stroke', n => n.c).attr('stroke-width', 1.6);
    g.append('text').attr('text-anchor', 'middle').attr('y', -2).attr('font-family', 'Comfortaa, sans-serif').attr('font-size', 20).attr('fill', C.ink).text(n => n.t);
    g.append('text').attr('text-anchor', 'middle').attr('y', 16).attr('font-size', 11).attr('fill', '#475569').text(n => n.s);
  }
  // ── butterfly: share of our learners (left) vs share of Kenya's jobs (right) ──
  function drawButterfly() {
    const M = A.jobMatch(); if (!M) return empty('c-lm-butterfly', 'No data.');
    const top = [...M.list].sort((a, b) => Math.max(b.shareL, b.shareJ) - Math.max(a.shareL, a.shareJ)).slice(0, 16);
    mk('c-lm-butterfly', { type: 'bar', data: { labels: top.map(x => x.name), datasets: [
      { label: 'Our learners', data: top.map(x => -x.shareL), backgroundColor: hexA(C.green, .85), borderRadius: 3 },
      { label: 'Kenya\'s jobs', data: top.map(x => x.shareJ), backgroundColor: hexA('#5AADAD', .75), borderRadius: 3 }] },
      options: { indexAxis: 'y', plugins: { tooltip: { callbacks: { label: c => `${c.dataset.label}: ${Math.abs(c.raw).toFixed(1)}% (${fmt(c.datasetIndex ? top[c.dataIndex].jobs : top[c.dataIndex].learners)})` } } },
        scales: { x: { stacked: true, grid, ticks: { callback: v => Math.abs(v) + '%' } }, y: { stacked: true, grid: { display: false } } } } });
  }
  $('lm-metric').onchange = e => { LM_METRIC = e.target.value; renderLabour(); };
  $('lm-skill-county').onchange = e => { LM_COUNTY = e.target.value; renderSkills(); };

  // ════════ CONNECTIVITY & HAZARDS (IODA + GDACS) ════════
  function renderConnectivity() {
    const I = A.ioda, R = A.iodaRegions || [], G = A.gdacs;
    const msg = $('cn-msg');
    msg.style.display = !I && !G ? 'block' : 'none';
    msg.textContent = A.errors.ioda ? 'IODA is unavailable: ' + A.errors.ioda.message : 'Loading internet outages (IODA) and disasters (GDACS)…';
    const worst = [...R].sort((a, b) => b.events - a.events)[0];
    kpis('cn-kpis', [[I ? fmt(I.events) : '…', 'Outage events, country (365 d)', 'IODA'], [R.length ? fmt(R.reduce((s, r) => s + r.events, 0)) : '—', 'Regional outage events', 'IODA'],
      [worst ? esc(worst.region) : '—', 'Most affected region', 'IODA'], [G ? fmt(G.length) : '…', 'Disaster events (12 m)', 'GDACS'],
      [G ? fmt(G.filter(e => /red|orange/i.test(e.alert)).length) : '…', 'Orange / red alerts', 'GDACS']]);
    // province join (Kenya) or plain regions
    let prov = A.provinceRollup().filter(p => p.registered || p.events);
    prov.sort((a, b) => b.events - a.events);
    const joined = prov.some(p => p.registered > 0 && p.events > 0);
    if (!A.isKenya()) prov = prov.filter(p => p.events > 0 || p.registered >= 50).slice(0, 25);   // districts: keep the chart readable
    const unit = A.isKenya() ? 'provinces' : (ST.entry?.divisionLabelPlural || 'regions').toLowerCase();
    if (!prov.length) empty('c-cn-prov', I ? 'No regional outage data for this country.' : 'Loading…');
    else mk('c-cn-prov', { type: 'bar', data: { labels: prov.map(p => p.name), datasets: [
      { label: 'Outage events (IODA, 365 d)', data: prov.map(p => p.events), backgroundColor: hexA(C.red, .7), borderRadius: 3, yAxisID: 'y' },
      ...(joined ? [{ type: 'line', label: 'Never logged in % (Truth Map)', data: prov.map(p => p.neverLoggedInPct == null ? null : +p.neverLoggedInPct.toFixed(1)), borderColor: C.purple, backgroundColor: C.purple, yAxisID: 'y2', tension: .2, spanGaps: true }] : [])] },
      options: { scales: { y: { ...cntAxis(), position: 'left', title: { display: true, text: 'Outage events' } }, ...(joined ? { y2: { ...pctAxis(), position: 'right', grid: { display: false } } } : {}), x: { grid: { display: false } } } } });
    const pj = prov.filter(p => p.registered >= 20 && p.neverLoggedInPct != null);
    const rr = TM.pearson(pj.map(p => p.events), pj.map(p => p.neverLoggedInPct));
    $('cn-prov-i').innerHTML = joined ? (rr == null ? `Need at least 3 ${unit} with learners to correlate.` :
      `Across ${pj.length} ${unit} with learners, outage frequency and never-logged-in % correlate at <b>r = ${rr.toFixed(2)}</b>` + (rr < 0.2 ? ': outages alone do not explain who never logs in (the most-hit region is often the capital, which also has the best access). ' : ': regions with more outages tend to have more learners who never log in. ') +
      (pj.filter(p => p.events >= d3.median(prov, x => x.events) && p.neverLoggedInPct > 50).map(p => `<b>${esc(p.name)}</b>`).join(', ') || 'No province') + ' combine frequent outages with &gt;50% never logged in: onboarding there needs offline-first content or SMS.') : `IODA region names did not match ${unit} with learners, so outages cannot be joined to learners here.`;
    // timeline: outage events per month per region
    const ev = I?.regionEvents || [];
    const months = [...new Set(ev.map(e => TM.ymOf(e.start)))].sort();
    const regs = [...new Set(ev.map(e => e.region))];
    if (!ev.length) empty('c-cn-timeline', I ? 'No regional outage events in the last 365 days.' : 'Loading…');
    else mk('c-cn-timeline', { type: 'bar', data: { labels: months, datasets: regs.map((rg, i) => ({ label: rg, data: months.map(m => ev.filter(e => e.region === rg && TM.ymOf(e.start) === m).length), backgroundColor: hexA(PAL[i % PAL.length], .8) })) },
      options: { scales: { x: { stacked: true, grid: { display: false } }, y: { ...cntAxis(), stacked: true } }, plugins: { legend: { labels: { font: { size: 10 } } } } } });
    // map (Kenya): province outages shaded + GDACS points
    if (A.isKenya()) {
      const pv = Object.fromEntries(A.provinceRollup().map(p => [p.name, p.events]));
      const pts = (G || []).filter(e => e.coords).map(e => ({ lon: e.coords[0], lat: e.coords[1], r: 7, color: /red/i.test(e.alert) ? C.red : /orange/i.test(e.alert) ? C.amber : C.green,
        tip: `<b>${esc(e.type)}</b> · ${esc(e.alert)} alert<br>${esc(short(e.name, 80))}<br>${e.from.toLocaleDateString()} → ${e.to.toLocaleDateString()}<br>${esc(e.severity)}` }));
      kenyaMap('cn-map', { value: nm => pv[A.PROVINCE[nm]] ?? null, color: seq(d3.max(Object.values(pv)) || 1, '#EDE9FE', '#6D28D9'), fmtV: fmt, label: 'Outage events in province (365 d)', points: pts,
        legend: 'Shade = IODA outage events in the county\'s former province · dots = GDACS events (orange/red = alert)' });
    } else boxMsg('cn-map', 'County map is available for Kenya.');
    // GDACS gantt + list
    if (!G) { empty('c-cn-gdacs', 'Loading…'); $('cn-gdacs-list').innerHTML = ''; }
    else if (!G.length) { empty('c-cn-gdacs', A.errors.gdacs ? 'GDACS unavailable: ' + A.errors.gdacs.message : 'No GDACS disaster events in the last 12 months.'); $('cn-gdacs-list').innerHTML = ''; }
    else {
      const ev2 = [...G].sort((a, b) => a.from - b.from), col = e => /red/i.test(e.alert) ? C.red : /orange/i.test(e.alert) ? C.amber : C.green;
      mk('c-cn-gdacs', { type: 'bar', data: { labels: ev2.map(e => `${e.type} · ${e.from.toLocaleDateString(undefined, { month: 'short', year: '2-digit' })}`),
        datasets: [{ data: ev2.map(e => [+e.from, +Math.max(+e.to, +e.from + 864e5)]), backgroundColor: ev2.map(e => hexA(col(e), .75)), borderRadius: 3 }] },
        options: { indexAxis: 'y', plugins: { legend: { display: false }, tooltip: { callbacks: { label: c => `${ev2[c.dataIndex].alert} · ${short(ev2[c.dataIndex].name, 70)}` } } },
          scales: { x: { type: 'linear', min: Date.now() - 365 * 864e5, max: Date.now(), grid, ticks: { callback: v => new Date(v).toLocaleDateString(undefined, { month: 'short', year: '2-digit' }) } }, y: { grid: { display: false } } } } });
      $('cn-gdacs-list').innerHTML = ev2.reverse().map(e => `<div class="irow i-${/red/i.test(e.alert) ? 'critical' : /orange/i.test(e.alert) ? 'high' : 'medium'}"><div class="ititle"><span>${esc(e.type)}</span><span class="badge b-${/red/i.test(e.alert) ? 'critical' : /orange/i.test(e.alert) ? 'high' : 'low'}">${esc(e.alert)}</span></div>
        <div class="icounty">${e.from.toLocaleDateString()} → ${e.to.toLocaleDateString()} · ${esc(e.severity)}</div><div class="ibody">${esc(e.name)} ${e.url ? `<a href="${esc(e.url)}" target="_blank" rel="noopener">report ↗</a>` : ''}</div></div>`).join('');
    }
  }

  // ════════ PRIORITY INDEX, CONVERGENCE, SIMULATOR ════════
  function renderPriority() {
    const sl = $('pi-weights');
    if (!sl.dataset.built) {
      sl.innerHTML = Object.entries(A.SIGNALS).map(([k, s]) => `<label class="wt"><span><i style="background:${s.color}"></i>${esc(s.label)} <small>${s.src}</small></span>
        <input type="range" min="0" max="40" step="5" value="${A.weights[k]}" data-w="${k}"><b data-wv="${k}">${A.weights[k]}</b></label>`).join('') +
        `<button class="btn sm" id="pi-reset">Reset weights</button>`;
      sl.oninput = e => { const k = e.target.dataset.w; if (!k) return; A.weights[k] = +e.target.value; sl.querySelector(`[data-wv="${k}"]`).textContent = e.target.value; clearTimeout(sl.t); sl.t = setTimeout(renderPriorityCharts, 120); };
      sl.querySelector('#pi-reset').onclick = () => { Object.assign(A.weights, { access: 25, assignment: 15, stall: 15, gender: 15, connectivity: 15, demandGap: 15 }); sl.querySelectorAll('[data-w]').forEach(i => { i.value = A.weights[i.dataset.w]; sl.querySelector(`[data-wv="${i.dataset.w}"]`).textContent = i.value; }); renderPriorityCharts(); };
      sl.dataset.built = '1';
    }
    renderPriorityCharts(); renderSim();
  }
  function renderPriorityCharts() {
    const rows = A.priorityIndex().filter(r => r.c.registered >= 5);
    const avail = Object.keys(A.SIGNALS).filter(k => A.weights[k] > 0 && rows.some(r => r.sig[k] != null));
    $('pi-avail').textContent = `Signals with data for ${ST.entry?.label}: ${avail.map(k => A.SIGNALS[k].label).join(' · ')}. Missing signals are left out and the remaining weights rescaled.`;
    if (!rows.length) { empty('c-pi-rank', 'No county data.'); return; }
    const t = rows.slice(0, 25);
    mk('c-pi-rank', { type: 'bar', data: { labels: t.map(r => (r.convergence ? '◆ ' : '') + r.name), datasets: avail.map(k => ({ label: A.SIGNALS[k].label, data: t.map(r => +r.parts[k].toFixed(1)), backgroundColor: hexA(A.SIGNALS[k].color, .8) })) },
      options: { indexAxis: 'y', scales: { x: { stacked: true, min: 0, max: 100, grid }, y: { stacked: true, grid: { display: false } } }, plugins: { tooltip: { callbacks: { footer: it => `Index ${t[it[0].dataIndex].index} · ${fmt(t[it[0].dataIndex].c.registered)} learners` } } } } });
    // priority matrix: index vs learners at risk
    const mxR = Math.max(1, ...rows.map(r => r.c.registered));
    mk('c-pi-matrix', { type: 'bubble', data: { datasets: [{ data: rows.map(r => ({ x: r.index, y: r.c.atRisk, r: 4 + Math.sqrt(r.c.registered / mxR) * 16, row: r })),
      backgroundColor: rows.map(r => hexA(r.convergence ? C.purple : C.teal, .55)), borderColor: rows.map(r => r.convergence ? C.purple : C.teal) }] },
      options: { plugins: { legend: { display: false }, tooltip: { callbacks: { label: c => `${c.raw.row.name}: index ${c.raw.x}, ${fmt(c.raw.y)} learners at risk${c.raw.row.convergence ? ' · convergence: ' + c.raw.row.adverse.map(k => A.SIGNALS[k].label.toLowerCase()).join(', ') : ''}` } } },
        refLines: [{ x: 50, color: C.grey }], scales: { x: { min: 0, max: 100, grid, title: { display: true, text: 'Priority Index' } }, y: { type: 'logarithmic', grid, title: { display: true, text: 'Learners at risk (log)' } } } } });
    const conv = rows.filter(r => r.convergence);
    $('pi-conv').innerHTML = `<thead><tr><th>County</th><th class="num">Index</th><th class="num">Learners</th><th>Adverse signals (≥ 0.5)</th></tr></thead><tbody>` +
      (conv.length ? conv.map(r => `<tr><td><b>${esc(r.name)}</b></td><td class="num">${r.index}</td><td class="num">${fmt(r.c.registered)}</td><td>${r.adverse.map(k => `<span class="chip" style="border-color:${A.SIGNALS[k].color};color:${A.SIGNALS[k].color}">${esc(A.SIGNALS[k].label)}</span>`).join(' ')}</td></tr>`).join('')
        : '<tr><td colspan="4" class="fb-note">No county has three or more adverse signals with the current weights.</td></tr>') + '</tbody>';
    if (A.isKenya()) {
      const by = Object.fromEntries(rows.map(r => [r.name, r]));
      kenyaMap('pi-map', { value: nm => by[nm]?.index ?? null, color: seq(100, '#EDE9FE', '#4C1D95'), fmtV: v => v ?? '—', label: 'Priority Index',
        tip: nm => { const r = by[nm]; return `<b>${esc(nm)}</b><br>${r ? `Index <b>${r.index}</b> · ${fmt(r.c.registered)} learners${r.convergence ? '<br>◆ convergence' : ''}` : 'No learners'}`; },
        points: rows.filter(r => r.convergence).map(r => { const f = A.KGEO.features.find(x => x.properties.name === r.name); const c = f && d3.geoCentroid(f); return c ? { lon: c[0], lat: c[1], r: 5, color: C.ink, tip: `<b>◆ ${esc(r.name)}</b>: ${r.adverse.length} adverse signals` } : null; }).filter(Boolean),
        legend: 'Darker = higher priority · ◆ dots = convergence (3+ adverse signals)' });
    } else boxMsg('pi-map', 'County map is available for Kenya.');
  }
  function renderSim() {
    const selEl = $('sim-county');
    const cs = ST.counties.filter(c => c.name !== TM.UNSPECIFIED && c.registered > 0);
    const cur = selEl.value;
    selEl.innerHTML = `<option value="">All ${esc((ST.entry?.divisionLabelPlural || 'counties').toLowerCase())}</option>` + cs.map(c => `<option${c.name === cur ? ' selected' : ''}>${esc(c.name)}</option>`).join('');
    const a = +$('sim-a').value / 100, b = +$('sim-b').value / 100, cpp = +$('sim-c').value;
    $('sim-a-v').textContent = $('sim-a').value + '%'; $('sim-b-v').textContent = $('sim-b').value + '%'; $('sim-c-v').textContent = '+' + $('sim-c').value + 'pp';
    const pick = selEl.value ? cs.filter(c => c.name === selEl.value) : cs;
    const tot = { before: { loggedIn: 0, enrolled: 0, completed: 0 }, after: { loggedIn: 0, enrolled: 0, completed: 0 } };
    pick.forEach(c => { const s = A.simulate(c, a, b, cpp); ['before', 'after'].forEach(w => Object.keys(tot[w]).forEach(k => tot[w][k] += s[w][k])); });
    const labels = ['Logged in', 'Enrolled', 'Completed (est.)'], keys = ['loggedIn', 'enrolled', 'completed'];
    mk('c-sim', { type: 'bar', data: { labels, datasets: [
      { label: 'Today', data: keys.map(k => Math.round(tot.before[k])), backgroundColor: hexA(C.grey, .6), borderRadius: 3 },
      { label: 'With intervention', data: keys.map(k => Math.round(tot.after[k])), backgroundColor: hexA(C.green, .85), borderRadius: 3 }] },
      options: { scales: { y: cntAxis(), x: { grid: { display: false } } } } });
    $('sim-i').innerHTML = keys.map((k, i) => `${labels[i]}: <b>${fmt(Math.round(tot.before[k]))} → ${fmt(Math.round(tot.after[k]))}</b> (+${fmt(Math.round(tot.after[k] - tot.before[k]))})`).join(' · ');
    const my = A.marginalYield().slice(0, 15);
    if (!my.length) empty('c-sim-yield', 'No county data.');
    else mk('c-sim-yield', { type: 'bar', data: { labels: my.map(m => m.name), datasets: [
      { label: 'Completions if every never-logged-in learner were onboarded', data: my.map(m => Math.round(m.potential)), backgroundColor: hexA(C.purple, .75), borderRadius: 3, xAxisID: 'x' }] },
      options: { indexAxis: 'y', plugins: { tooltip: { callbacks: { afterLabel: c => `${r1(my[c.dataIndex].yield100)} completions per 100 learners onboarded · ${fmt(my[c.dataIndex].reach)} never logged in` } } }, scales: { x: cntAxis(), y: { grid: { display: false } } } } });
  }
  ['sim-a', 'sim-b', 'sim-c', 'sim-county'].forEach(id => $(id).addEventListener('input', renderSim));

  // ════════ ADVANCED COHORT CARDS: forecast + county motion chart ════════
  function renderCohortAdvanced() {
    const K = ST.cohort;
    if (!K) { empty('c-co-fc', 'Loading cohorts…'); boxMsg('co-motion', 'Loading cohorts…'); return; }
    const ms = K.months, reg = ms.map(m => K.byMonth[m].registeredUsers), enr = ms.map(m => K.byMonth[m].enrolledUsers);
    // leave out the current (incomplete) month from the fit
    const cur = TM.ymOf(new Date()), fitN = ms[ms.length - 1] === cur ? ms.length - 1 : ms.length;
    const F = A.forecast(reg.slice(0, fitN), 3), FE = A.forecast(enr.slice(0, fitN), 3);
    if (!F) empty('c-co-fc', 'Need at least 3 complete months to forecast.');
    else {
      const fut = F.pts.map(p => TM.ymShift(ms[0], p.i)), labels = [...ms.slice(0, fitN), ...fut];
      const pad = a => [...Array(fitN - 1).fill(null), a];
      mk('c-co-fc', { type: 'line', data: { labels, datasets: [
        { label: 'Registered', data: reg.slice(0, fitN), borderColor: C.teal, backgroundColor: C.teal, tension: .2 },
        { label: 'Forecast', data: [...pad(reg[fitN - 1]), ...F.pts.map(p => Math.round(p.y))], borderColor: C.teal, borderDash: [5, 4], pointRadius: 3 },
        { label: '80% band (high)', data: [...pad(reg[fitN - 1]), ...F.pts.map(p => Math.round(p.hi))], borderColor: 'transparent', backgroundColor: hexA(C.teal, .15), fill: '+1', pointRadius: 0 },
        { label: '80% band (low)', data: [...pad(reg[fitN - 1]), ...F.pts.map(p => Math.max(0, Math.round(p.lo)))], borderColor: 'transparent', pointRadius: 0 },
        { label: 'Enrolled', data: enr.slice(0, fitN), borderColor: C.green, backgroundColor: C.green, tension: .2 },
        ...(FE ? [{ label: 'Enrolled forecast', data: [...pad(enr[fitN - 1]), ...FE.pts.map(p => Math.round(p.y))], borderColor: C.green, borderDash: [5, 4], pointRadius: 3 }] : [])] },
        options: { plugins: { legend: { labels: { filter: i => !/band/.test(i.text) } } }, scales: { y: cntAxis(), x: { grid: { display: false } } } } });
      $('co-fc-i').innerHTML = `Trend: <b>${F.slope >= 0 ? '+' : ''}${r1(F.slope)}</b> registrations per month (least squares on ${fitN} complete months; the current month is left out). Next 3 months: ${F.pts.map(p => `${fmt(Math.round(p.y))} (${fmt(Math.max(0, Math.round(p.lo)))}–${fmt(Math.round(p.hi))})`).join(', ')}.`;
    }
    // county motion: cumulative registered vs cumulative enrolment rate
    const cs = K.counties.filter(c => c.county !== TM.UNSPECIFIED).slice(0, 18);
    const series = cs.map((c, i) => { let R = 0, E = 0, D = 0; return { id: c.county, label: c.county, color: PAL[i % PAL.length], highlight: i < 3,
      values: ms.map(m => { const x = K.countyMonth.get(c.county + '|' + m); if (x) { R += x.registeredUsers; E += x.enrolledUsers; D += x.completedUsers; } return R ? { x: R, y: E / R * 100, r: Math.max(E, .1), enrolled: E, completed: D } : null; }) }; });
    motion('co-motion', { frames: ms, series, x: { label: 'Cumulative registrations (log)', log: true, minLog: 1, fmt: d3.format('~s') }, y: { label: 'Enrolled % of the cohort', domain: [0, 100], fmt: v => v + '%' }, rMax: 26, step: 700,
      emptyMsg: 'No county cohorts in this range.', tip: (s, v, m) => `<b>${esc(s.label)}</b> · up to ${m}<br>${fmt(v.x)} registered · ${fmt(v.enrolled)} enrolled (${r1(v.y)}%) · ${fmt(v.completed)} completed` });
  }

  // ════════ SOURCES (provenance, Argos-style attributions) ════════
  function renderSources() {
    const P = EXT.PROV, S = EXT.SOURCES;
    const dot = s => `<span class="dot d-${s}"></span>${s}`;
    $('src-table').innerHTML = `<thead><tr><th>Source</th><th>What it adds</th><th>Status</th><th>Last fetched</th><th class="num">Calls</th><th class="num">Records</th><th>Refresh</th><th>Licence</th></tr></thead><tbody>
      <tr><td><b>Truth Map data service</b><br><span class="mono">${esc(TM.CFG.apiBase.replace(/^https?:\/\//, ''))}</span></td><td>Learners: registered, logged in, enrolled, completed, cohorts, assessment</td><td>${dot(ST.counties.length ? 'ok' : 'idle')}</td><td>${TM.lastFetch ? TM.lastFetch.toLocaleString() : 'browser cache (refreshes in the background)'}</td><td class="num">—</td><td class="num">${fmt(ST.counties.length)} counties</td><td>${TM.CFG.refreshMinutes} min</td><td>Internal</td></tr>` +
      Object.entries(S).map(([k, s]) => `<tr><td><b>${esc(s.name)}</b><br><a class="mono" href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.url.replace(/^https?:\/\//, ''))}</a></td><td>${esc(s.what)}</td>
        <td>${dot(P[k].status)}${P[k].error ? `<br><small>${esc(P[k].error)}</small>` : ''}</td><td>${P[k].fetchedAt ? P[k].fetchedAt.toLocaleString() : '—'}</td><td class="num">${P[k].calls}</td><td class="num">${fmt(P[k].records)}</td>
        <td>${s.ttl >= 864e5 ? s.ttl / 36e5 + ' h' : s.ttl / 6e4 + ' min'}</td><td>${esc(s.licence)}</td></tr>`).join('') + '</tbody>';
    $('src-endpoints').innerHTML = Object.entries(P).map(([k, p]) => `<div><b>${esc(S[k].short)}</b>: ${[...p.endpoints].map(e => `<code>${esc(e.replace(/^https?:\/\//, ''))}</code>`).join(' ') || '<span class="fb-note">not called yet</span>'}</div>`).join('');
  }

  TM.ADVV = { renderContext, renderLabour, renderConnectivity, renderPriority, renderSources, renderCohortAdvanced };
})();
