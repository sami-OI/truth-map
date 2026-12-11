// ══════════════════════════════════════════════════════════════
// DIAGRAMS — D3 renderers: world map, treemaps, Sankey flows, ontology
// schema (TBox), live knowledge graph (ABox), correlation matrix, and the
// ontology tables + RDF exports.
// ══════════════════════════════════════════════════════════════
(function () {
  const ST = TM.ST, { n, pctOf, fp } = TM;
  const { C, PAL, BAND, hexA, tier, esc, fmt, short } = TM.charts;
  const $ = id => document.getElementById(id);
  const tt = $('tt');
  const showTT = (ev, html) => { tt.innerHTML = html; tt.style.display = 'block'; const x = Math.min(ev.clientX + 14, innerWidth - 330); tt.style.left = x + 'px'; tt.style.top = (ev.clientY + 14) + 'px'; };
  const hideTT = () => { tt.style.display = 'none'; };
  const box = id => { const el = $(id); el.querySelector('.empty')?.remove(); const r = el.getBoundingClientRect(); return { el, w: Math.max(300, r.width), h: Math.max(200, r.height) }; };
  const emptyBox = (id, msg) => { const el = $(id); el.innerHTML = `<div class="empty">${esc(msg)}</div>`; };

  // ════════ WORLD MAP ════════
  let TOPO = null;
  async function loadTopo() {
    if (TOPO) return TOPO;
    const r = await fetch('https://cdn.jsdelivr.net/npm/world-atlas@2/countries-110m.json', { signal: AbortSignal.timeout(10000) });
    const topo = await r.json();
    TOPO = topojson.feature(topo, topo.objects.countries);
    TOPO.features = TOPO.features.filter(f => f.properties?.name !== 'Antarctica');
    TOPO.features.forEach(f => TM.addKnownCountry(f.properties?.name));
    return TOPO;
  }
  function renderWorldMap() {
    const W = ST.world; if (!W) return;
    const { el, w, h } = box('world-map');
    if (!TOPO) { emptyBox('world-map', 'World outlines could not load. Use the list on the right.'); return; }
    el.innerHTML = '';
    const by = new Map(W.mapped.map(e => [e.name, e]));
    const max = Math.max(...W.mapped.map(e => e.registered), 1);
    const color = d3.scaleSequentialLog([1, max], d3.interpolateRgb('#D0E2F5', '#2A5494'));
    const proj = d3.geoNaturalEarth1().fitSize([w, h], TOPO), path = d3.geoPath(proj);
    const svg = d3.select(el).append('svg').attr('viewBox', `0 0 ${w} ${h}`);
    const g = svg.append('g');
    g.selectAll('path').data(TOPO.features).join('path').attr('class', d => 'land' + (d.properties.name === ST.entry?.name ? ' sel' : ''))
      .attr('d', path).attr('fill', d => { const e = by.get(d.properties.name); return e ? color(Math.max(1, e.registered)) : '#F1F5F9'; })
      .on('mousemove', (ev, d) => { const e = by.get(d.properties.name); showTT(ev, `<b>${esc(e?.label || d.properties.name)}</b><br>${e ? fmt(e.registered) + ' registered learners' + (e.raw.length > 1 ? `<br><small>merged from ${e.raw.map(r => esc(r.name)).join(', ')}</small>` : '') : 'No learners'}`); })
      .on('mouseleave', hideTT).on('click', (ev, d) => { const e = by.get(d.properties.name); if (e) TM.app.openCountry(e); });
    // bubbles for countries
    const pts = W.mapped.map(e => { const f = TOPO.features.find(f => f.properties.name === e.name); return f ? { e, c: path.centroid(f) } : null; }).filter(p => p && isFinite(p.c[0]));
    g.selectAll('circle').data(pts).join('circle').attr('cx', p => p.c[0]).attr('cy', p => p.c[1]).attr('r', p => 2 + Math.sqrt(p.e.registered / max) * 22)
      .attr('fill', hexA(C.amber, .35)).attr('stroke', C.amber).attr('pointer-events', 'none');
    svg.call(d3.zoom().scaleExtent([1, 8]).on('zoom', ev => g.attr('transform', ev.transform)));
    const lg = document.createElement('div'); lg.className = 'map-legend'; lg.textContent = `Light → dark: 1 → ${fmt(max)} learners (log) · scroll to zoom`; el.appendChild(lg);
  }

  // ════════ TREEMAPS ════════
  function treemap(id, items, colorOf, tip, onClick) {
    if (!items.length) { emptyBox(id, 'No data.'); return; }
    const { el, w, h } = box(id); el.innerHTML = '';
    const root = d3.hierarchy({ children: items }).sum(d => d.value).sort((a, b) => b.value - a.value);
    d3.treemap().size([w, h]).padding(2).round(true)(root);
    const svg = d3.select(el).append('svg').attr('viewBox', `0 0 ${w} ${h}`);
    const cell = svg.selectAll('g').data(root.leaves()).join('g').attr('transform', d => `translate(${d.x0},${d.y0})`).style('cursor', onClick ? 'pointer' : 'default')
      .on('mousemove', (ev, d) => showTT(ev, tip(d.data))).on('mouseleave', hideTT).on('click', (ev, d) => onClick && onClick(d.data));
    cell.append('rect').attr('width', d => d.x1 - d.x0).attr('height', d => d.y1 - d.y0).attr('rx', 3).attr('fill', d => colorOf(d.data));
    cell.append('text').attr('x', 5).attr('y', 15).attr('fill', '#fff').attr('font-size', 11).attr('font-weight', 600)
      .text(d => (d.x1 - d.x0 > 50 && d.y1 - d.y0 > 20) ? short(d.data.label, Math.floor((d.x1 - d.x0) / 7)) : '');
    cell.append('text').attr('x', 5).attr('y', 29).attr('fill', 'rgba(255,255,255,.85)').attr('font-size', 10)
      .text(d => (d.x1 - d.x0 > 50 && d.y1 - d.y0 > 36) ? fmt(d.data.value) : '');
  }
  function renderOverviewTree() {
    const W = ST.world; if (!W) return;
    treemap('ov-treemap', W.all.filter(e => e.registered > 0).map(e => ({ label: e.label, value: e.registered, e })),
      d => d.e.key === ST.entry?.key ? C.green : d.e.mapped ? hexA(C.teal, .85) : C.grey,
      d => `<b>${esc(d.label)}</b><br>${fmt(d.value)} learners${d.e.mapped ? '' : '<br>not placed on a country'}`, d => d.e.mapped && TM.app.openCountry(d.e));
  }
  function renderReachTree() {
    const col = d3.scaleLinear([0, 30, 60, 100], [C.red, C.amber, C.green, '#2A5494']).clamp(true);
    treemap('reach-tree', ST.counties.map(c => ({ label: c.name, value: c.registered, c })), d => col(n(d.c.enrolRatePct)),
      d => `<b>${esc(d.label)}</b><br>${fmt(d.c.registered)} registered · ${fmt(d.c.enrolled)} enrolled (${fp(d.c.enrolRatePct)})<br>${fp(d.c.neverLoggedInPct)} never logged in · risk ${d.c.riskScore}`);
  }

  // ════════ SANKEY ════════
  function sankey(id, nodes, links, colorOf, unit = 'learners') {
    links = links.filter(l => l.value > 0);
    if (!links.length) { emptyBox(id, 'No flow to show.'); return; }
    const used = new Set(links.flatMap(l => [l.source, l.target]));
    nodes = nodes.filter(nd => used.has(nd.id));
    const { el, w, h } = box(id); el.innerHTML = '';
    const sk = d3.sankey().nodeId(d => d.id).nodeWidth(14).nodePadding(14).extent([[4, 8], [w - 4, h - 8]]);
    const G = sk({ nodes: nodes.map(d => ({ ...d })), links: links.map(d => ({ ...d })) });
    const svg = d3.select(el).append('svg').attr('viewBox', `0 0 ${w} ${h}`);
    svg.append('g').attr('fill', 'none').selectAll('path').data(G.links).join('path').attr('d', d3.sankeyLinkHorizontal())
      .attr('stroke', d => hexA(colorOf(d.target), .35)).attr('stroke-width', d => Math.max(1, d.width))
      .on('mousemove', (ev, d) => showTT(ev, `${esc(d.source.label)} → <b>${esc(d.target.label)}</b><br>${fmt(d.value)} ${unit} (${(d.value / d.source.value * 100).toFixed(1)}% of ${esc(d.source.label)})`)).on('mouseleave', hideTT);
    const nd = svg.append('g').selectAll('g').data(G.nodes).join('g');
    nd.append('rect').attr('x', d => d.x0).attr('y', d => d.y0).attr('height', d => Math.max(1, d.y1 - d.y0)).attr('width', d => d.x1 - d.x0).attr('fill', d => colorOf(d)).attr('rx', 2)
      .on('mousemove', (ev, d) => showTT(ev, `<b>${esc(d.label)}</b><br>${fmt(d.value)} ${unit}`)).on('mouseleave', hideTT);
    nd.append('text').attr('x', d => d.x0 < w / 2 ? d.x1 + 6 : d.x0 - 6).attr('y', d => (d.y0 + d.y1) / 2).attr('dy', '0.35em')
      .attr('text-anchor', d => d.x0 < w / 2 ? 'start' : 'end').attr('font-size', 11).attr('fill', C.ink).text(d => `${d.label} · ${fmt(d.value)}`);
  }
  function renderActivationSankey() {
    const cs = ST.counties, sum = f => cs.reduce((a, c) => a + f(c), 0);
    const reg = sum(c => c.registered), li = sum(c => c.loggedIn), nli = sum(c => c.neverLoggedIn), en = sum(c => c.enrolled), comp = sum(c => n(c.estCompleted));
    const hasComp = cs.some(c => c.estCompletionPct != null);
    const nodes = [{ id: 'reg', label: 'Registered', c: C.teal }, { id: 'li', label: 'Logged in', c: C.blue }, { id: 'nli', label: 'Never logged in', c: C.red },
      { id: 'en', label: 'Enrolled', c: C.green }, { id: 'nen', label: 'Not enrolled', c: C.amber }, { id: 'comp', label: 'Completed (est.)', c: C.purple }, { id: 'stall', label: 'Not completed (est.)', c: C.grey }];
    const links = [{ source: 'reg', target: 'li', value: li }, { source: 'reg', target: 'nli', value: nli }, { source: 'li', target: 'en', value: en }, { source: 'li', target: 'nen', value: Math.max(0, li - en) }];
    if (hasComp) links.push({ source: 'en', target: 'comp', value: comp }, { source: 'en', target: 'stall', value: Math.max(0, en - comp) });
    if (!reg) { emptyBox('act-sankey', 'No learners for this course.'); return; }
    sankey('act-sankey', nodes, links, d => d.c);
  }
  function renderOntoSankey() {
    const cs = ST.counties.filter(c => c.atRisk > 0);
    const nodes = [], links = [], add = (id, label, c) => { if (!nodes.some(x => x.id === id)) nodes.push({ id, label, c }); };
    const acc = new Map(), push = (s, t, v) => acc.set(s + '>' + t, (acc.get(s + '>' + t) || 0) + v);
    cs.forEach(c => {
      add('b:' + c.riskBand, c.riskBand + ' risk', BAND[c.riskBand]);
      add('d:' + c.riskDriver, TM.RISK_PARTS[c.riskDriver].label, TM.RISK_PARTS[c.riskDriver].color);
      add('a:' + c.action, c.action.replace(/_/g, ' ').toLowerCase(), c.action === 'MONITOR' ? C.grey : C.ink);
      push('b:' + c.riskBand, 'd:' + c.riskDriver, c.atRisk); push('d:' + c.riskDriver, 'a:' + c.action, c.atRisk);
    });
    acc.forEach((v, k) => { const [s, t] = k.split('>'); links.push({ source: s, target: t, value: v }); });
    sankey('onto-sankey', nodes, links, d => d.c, 'learners at risk');
  }

  // ════════ ONTOLOGY SCHEMA (TBox) ════════
  const GROUP_COLOR = { core: '#94A3B8', actor: C.teal, place: C.green, learning: C.blue, event: C.amber, dimension: '#5AADAD', analytic: C.purple, external: '#5AADAD' };
  // hand-placed layout on a 1000 × 480 grid
  const POS = {
    Agent: [70, 40], Organisation: [70, 150], Learner: [250, 150], Place: [470, 40], Country: [470, 120], County: [470, 240],
    Event: [250, 290], Session: [120, 330], Enrollment: [300, 400], Completion: [530, 440],
    LearningResource: [760, 40], Course: [760, 300], Assessment: [900, 380], ResponseType: [900, 460],
    Dimension: [70, 400], AgeGroup: [40, 470], Gender: [150, 470], CohortMonth: [260, 470],
    FunnelStage: [960, 200], RiskSignal: [640, 160], RiskBand: [640, 240], InterventionTrigger: [800, 160], Action: [920, 100],
    // open-data extension (lower band)
    Province: [660, 400], InternetOutage: [620, 540], Hazard: [760, 620], DevelopmentIndicator: [860, 540], DataSource: [960, 620],
    Vacancy: [330, 560], Sector: [210, 620], Skill: [450, 620],
  };
  function renderSchema() {
    const { el, w, h } = box('onto-schema'); el.innerHTML = '';
    const sx = w / 1000, sy = h / 640, P = id => [POS[id][0] * sx + 20, POS[id][1] * sy + 10];
    const svg = d3.select(el).append('svg').attr('viewBox', `0 0 ${w + 40} ${h + 20}`);
    const defs = svg.append('defs');
    [['arr', '#94A3B8'], ['arr-p', C.purple]].forEach(([id, col]) => defs.append('marker').attr('id', id).attr('viewBox', '0 0 10 6').attr('refX', 10).attr('refY', 3).attr('markerWidth', 9).attr('markerHeight', 9).attr('orient', 'auto')
      .append('path').attr('d', 'M0,0 L10,3 L0,6 z').attr('fill', col));
    const O = TM.ONTO;
    // subclass edges
    O.CLASSES.filter(c => c.parent).forEach(c => {
      const [x1, y1] = P(c.id), [x2, y2] = P(c.parent);
      svg.append('line').attr('x1', x1).attr('y1', y1).attr('x2', x2).attr('y2', y2).attr('stroke', '#CBD5E1').attr('stroke-dasharray', '4 3');
    });
    const shown = O.OBJ_PROPS.filter(p => POS[p.domain] && POS[p.range] && !['locatedIn', 'needsAction'].includes(p.id));
    const eg = svg.append('g');
    shown.forEach((p, i) => {
      let [x1, y1] = P(p.domain), [x2, y2] = P(p.range);
      const self = p.domain === p.range;
      const analytic = ['hasRiskBand', 'drivenBy', 'firesTrigger', 'recommends', 'mitigates', 'precedes'].includes(p.id);
      const external = ['inProvince', 'hasVacancyDemand', 'inSector', 'demandsSkill', 'affectedByOutage', 'exposedTo', 'hasIndicator', 'fromSource'].includes(p.id);
      let d, lx, ly;
      if (self) { d = `M${x1 - 10},${y1 - 14} C${x1 - 50},${y1 - 70} ${x1 + 50},${y1 - 70} ${x1 + 10},${y1 - 14}`; lx = x1; ly = y1 - 58; }
      else {
        const dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy) || 1, ux = dx / len, uy = dy / len;
        x1 += ux * 42; y1 += uy * 16; x2 -= ux * 46; y2 -= uy * 18;
        const mx = (x1 + x2) / 2 - uy * 18, my = (y1 + y2) / 2 + ux * 18;
        d = `M${x1},${y1} Q${mx},${my} ${x2},${y2}`; lx = mx; ly = my;
      }
      eg.append('path').attr('d', d).attr('fill', 'none').attr('stroke', analytic ? C.purple : external ? '#5AADAD' : '#94A3B8').attr('stroke-width', 1.3).attr('marker-end', `url(#${analytic ? 'arr-p' : 'arr'})`).attr('opacity', .8);
      eg.append('text').attr('x', lx).attr('y', ly).attr('text-anchor', 'middle').attr('font-size', 10).attr('font-family', 'ui-monospace, Menlo, monospace')
        .attr('fill', analytic ? C.purple : '#475569').attr('paint-order', 'stroke').attr('stroke', '#fff').attr('stroke-width', 3)
        .text(p.id + ((p.chars || []).includes('transitive') ? ' ⁺' : ''));
    });
    const ng = svg.append('g').selectAll('g').data(O.CLASSES).join('g').attr('transform', d => `translate(${P(d.id)})`).style('cursor', 'help')
      .on('mousemove', (ev, d) => showTT(ev, `<b>tm:${d.id}</b>${d.parent ? ` ⊑ tm:${d.parent}` : ''}<br>${esc(d.desc)}`)).on('mouseleave', hideTT);
    ng.append('rect').attr('x', d => -(d.id.length * 3.6 + 12)).attr('y', -13).attr('width', d => d.id.length * 7.2 + 24).attr('height', 26).attr('rx', 13)
      .attr('fill', d => d.group === 'core' ? '#fff' : hexA(GROUP_COLOR[d.group], .14)).attr('stroke', d => GROUP_COLOR[d.group]).attr('stroke-width', d => d.group === 'core' ? 1 : 1.6)
      .attr('stroke-dasharray', d => d.group === 'core' ? '3 2' : null);
    ng.append('text').attr('text-anchor', 'middle').attr('dy', '0.35em').attr('font-size', 12).attr('font-weight', 600).attr('fill', C.ink).text(d => d.id);
    // legend
    const lg = svg.append('g').attr('transform', `translate(10,${h - 40})`);
    [['Structural property', '#94A3B8'], ['Analytic / inferred', C.purple], ['Open data', '#5AADAD'], ['subClassOf', '#CBD5E1']].forEach(([t, c], i) => {
      lg.append('line').attr('x1', 0).attr('x2', 22).attr('y1', i * 16 - 16).attr('y2', i * 16 - 16).attr('stroke', c).attr('stroke-width', 2).attr('stroke-dasharray', i === 3 ? '4 3' : null);
      lg.append('text').attr('x', 28).attr('y', i * 16 - 12).attr('font-size', 10.5).attr('fill', '#475569').text(t);
    });
  }

  // ════════ KNOWLEDGE GRAPH (ABox) ════════
  const KG_CLASSES = { Country: C.ink, County: C.green, Course: C.blue, AgeGroup: '#5AADAD', RiskBand: C.purple, RiskSignal: C.red, InterventionTrigger: '#A78BFA', Action: C.amber, Assessment: C.teal, ResponseType: '#64748B' };
  const KG_ON = new Set(Object.keys(KG_CLASSES));
  let SIM = null, GRAPH = null;
  function renderKGFilters() {
    $('kg-filters').innerHTML = Object.entries(KG_CLASSES).map(([k, c]) => `<label><input type="checkbox" data-kg="${k}" ${KG_ON.has(k) ? 'checked' : ''}><i style="background:${c}"></i>${k}</label>`).join('');
    $('kg-filters').onchange = e => { const k = e.target.dataset.kg; if (!k) return; e.target.checked ? KG_ON.add(k) : KG_ON.delete(k); renderGraph(); };
  }
  function renderGraph() {
    const G = GRAPH; if (!G) return;
    if (SIM) SIM.stop();
    const nodes = G.nodes.filter(d => KG_ON.has(d.cls)).map(d => ({ ...d }));
    const ids = new Set(nodes.map(d => d.id));
    const links = G.links.filter(l => ids.has(l.source) && ids.has(l.target)).map(l => ({ ...l }));
    if (!nodes.length) { emptyBox('onto-graph', 'Nothing to show: turn on a class above.'); return; }
    const { el, w, h } = box('onto-graph'); el.innerHTML = '';
    const svg = d3.select(el).append('svg').attr('viewBox', `0 0 ${w} ${h}`);
    svg.append('defs').append('marker').attr('id', 'kg-arr').attr('viewBox', '0 0 10 6').attr('refX', 10).attr('refY', 3).attr('markerWidth', 7).attr('markerHeight', 7).attr('orient', 'auto')
      .append('path').attr('d', 'M0,0 L10,3 L0,6 z').attr('fill', '#94A3B8');
    const g = svg.append('g');
    const zoom = d3.zoom().scaleExtent([.3, 5]).on('zoom', ev => g.attr('transform', ev.transform)); svg.call(zoom);
    const maxBy = {}; nodes.forEach(d => maxBy[d.cls] = Math.max(maxBy[d.cls] || 1, n(d.value)));
    const R = d => d.cls === 'Country' ? 22 : d.cls === 'County' ? 5 + Math.sqrt(n(d.value) / maxBy.County) * 16 : 7 + Math.sqrt(n(d.value) / maxBy[d.cls]) * 8;
    const fill = d => d.cls === 'County' ? BAND[d.row.riskBand] : d.cls === 'RiskBand' ? BAND[d.band] : d.cls === 'Course' && d.selected ? C.green : KG_CLASSES[d.cls];
    const ring = { Country: 0, County: 1, Course: 1, AgeGroup: 2, Assessment: 2, ResponseType: 3, RiskBand: 2, RiskSignal: 2.5, InterventionTrigger: 2.5, Action: 3.2 };
    SIM = d3.forceSimulation(nodes)
      .force('link', d3.forceLink(links).id(d => d.id).distance(l => l.p === 'hasDivision' ? 90 : 70).strength(l => l.p === 'hasDivision' ? .25 : .5))
      .force('charge', d3.forceManyBody().strength(d => d.cls === 'County' ? -60 : -220))
      .force('radial', d3.forceRadial(d => (ring[d.cls] ?? 2) * Math.min(w, h) * .16, w / 2, h / 2).strength(.12))
      .force('collide', d3.forceCollide(d => R(d) + 3))
      .force('center', d3.forceCenter(w / 2, h / 2).strength(.04));
    const link = g.append('g').selectAll('line').data(links).join('line').attr('stroke', d => d.kind === 'inferred' ? C.purple : '#b9c8bd')
      .attr('stroke-opacity', .55).attr('stroke-dasharray', d => d.kind === 'inferred' ? '3 3' : null).attr('stroke-width', 1).attr('marker-end', 'url(#kg-arr)');
    const node = g.append('g').selectAll('g').data(nodes).join('g').style('cursor', 'pointer')
      .call(d3.drag().on('start', (ev, d) => { if (!ev.active) SIM.alphaTarget(.2).restart(); d.fx = d.x; d.fy = d.y; })
        .on('drag', (ev, d) => { d.fx = ev.x; d.fy = ev.y; }).on('end', (ev, d) => { if (!ev.active) SIM.alphaTarget(0); d.fx = null; d.fy = null; }))
      .on('mousemove', (ev, d) => showTT(ev, `<b>${esc(d.label)}</b> <small>tm:${d.cls}</small>${d.value != null ? '<br>' + fmt(d.value) : ''}`)).on('mouseleave', hideTT)
      .on('click', (ev, d) => { inspect(d.id); node.select('circle').attr('stroke', x => x.id === d.id ? C.ink : '#fff').attr('stroke-width', x => x.id === d.id ? 3 : 1.2);
        link.attr('stroke-opacity', l => l.source.id === d.id || l.target.id === d.id ? 1 : .15); });
    node.append('circle').attr('r', R).attr('fill', fill).attr('stroke', '#fff').attr('stroke-width', 1.2);
    node.append('text').attr('x', d => R(d) + 3).attr('dy', '0.35em').attr('font-size', d => d.cls === 'County' ? 9.5 : 10.5).attr('fill', C.ink)
      .attr('paint-order', 'stroke').attr('stroke', '#fff').attr('stroke-width', 3)
      .text(d => d.cls === 'County' && n(d.value) < maxBy.County * .03 ? '' : short(d.label, 22));
    SIM.on('end', () => { // fit the whole graph in view
      const b = g.node().getBBox(); if (!b.width) return;
      const k = Math.min(2, .92 * Math.min(w / b.width, h / b.height));
      svg.transition().duration(500).call(zoom.transform, d3.zoomIdentity.translate(w / 2 - k * (b.x + b.width / 2), h / 2 - k * (b.y + b.height / 2)).scale(k));
    });
    SIM.on('tick', () => {
      link.each(function (d) {
        const dx = d.target.x - d.source.x, dy = d.target.y - d.source.y, len = Math.hypot(dx, dy) || 1, r = R(d.target) + 2;
        d3.select(this).attr('x1', d.source.x).attr('y1', d.source.y).attr('x2', d.target.x - dx / len * r).attr('y2', d.target.y - dy / len * r);
      });
      node.attr('transform', d => `translate(${d.x},${d.y})`);
    });
  }
  function inspect(id) {
    const G = GRAPH, nd = G.nodes.find(x => x.id === id); if (!nd) return;
    const cur = TM.ONTO.curie;
    const out = G.T.filter(t => t[0] === id).map(t => [t, false]).concat(G.I.filter(t => t[0] === id).map(t => [t, true]));
    const inc = G.T.filter(t => t[2] === id && !t[3]).map(t => [t, false]).concat(G.I.filter(t => t[2] === id && !t[3]).map(t => [t, true])).slice(0, 40);
    const lbl = o => { const x = G.nodes.find(z => z.id === o); return x ? esc(x.label) : esc(cur(o)); };
    const row = ([t, inf], rev) => `<tr class="${inf ? 'inf' : ''}" title="${inf ? 'inferred: ' + esc(t[4]) : 'asserted from the API'}"><td>${rev ? '← ' : ''}${esc(cur(t[1]))}</td><td>${rev ? lbl(t[0]) : t[3] ? esc(typeof t[2] === 'number' ? t[2].toLocaleString() : t[2]) : lbl(t[2])}${inf ? ' <small>⚙</small>' : ''}</td></tr>`;
    let extra = '';
    if (nd.cls === 'County' && nd.row) {
      const r = nd.row;
      extra = `<p style="margin:8px 0">${fmt(r.registered)} registered → ${fmt(r.loggedIn)} logged in → ${fmt(r.enrolled)} enrolled → ~${fmt(r.estCompleted)} completed. Risk <b style="color:${BAND[r.riskBand]}">${r.riskScore}</b>, driven by ${TM.RISK_PARTS[r.riskDriver].label.toLowerCase()}.</p>`;
    }
    if (nd.cls === 'InterventionTrigger' && nd.rule) extra = `<p style="margin:8px 0" class="mono">${nd.rule.label} ${nd.rule.op} ${nd.rule.threshold}${nd.rule.unit} → ${nd.rule.action}</p>`;
    $('onto-inspect').innerHTML = `<h4>${esc(nd.label)}</h4><div class="cls">tm:${nd.cls} · ${esc(cur(id))}</div>${extra}
      <table>${out.map(r => row(r)).join('')}${inc.map(r => row(r, true)).join('')}</table>
      <p class="fb-note" style="margin-top:8px">Purple rows ⚙ are inferred by the reasoner; hover for the rule.</p>`;
  }

  // ════════ CORRELATION MATRIX ════════
  const CORR_VARS = [['registered', 'Registered'], ['neverLoggedInPct', 'Never logged in %'], ['enrolRatePct', 'Enrolment %'], ['loggedInEnrolPct', 'Logged-in → enrolled %'],
    ['femalePct', 'Female %'], ['femaleEnrolledPct', 'Female % enrolled'], ['estCompletionPct', 'Est. completion %'], ['riskScore', 'Risk score']];
  function renderCorr() {
    const cs = ST.counties.filter(c => c.registered >= 10 && c.name !== TM.UNSPECIFIED);
    if (cs.length < 3) { emptyBox('onto-corr', 'Need at least 3 counties with 10+ learners.'); return; }
    const vars = CORR_VARS.filter(([k]) => cs.filter(c => c[k] != null && isFinite(c[k])).length >= 3);
    const M = vars.map(([a]) => vars.map(([b]) => { const p = cs.filter(c => c[a] != null && c[b] != null); return TM.pearson(p.map(c => n(c[a])), p.map(c => n(c[b]))); }));
    const { el, w, h } = box('onto-corr'); el.innerHTML = '';
    const left = 140, topm = 10, size = Math.min(w - left - 10, h - topm - 100), cell = size / vars.length;
    const svg = d3.select(el).append('svg').attr('viewBox', `0 0 ${w} ${h}`);
    const col = d3.scaleLinear([-1, 0, 1], [C.red, '#f6f8f6', C.green]);
    vars.forEach(([, la], i) => {
      svg.append('text').attr('x', left - 6).attr('y', topm + i * cell + cell / 2).attr('dy', '0.35em').attr('text-anchor', 'end').attr('font-size', 10.5).attr('fill', '#475569').text(la);
      svg.append('text').attr('transform', `translate(${left + i * cell + cell / 2},${topm + size + 6}) rotate(40)`).attr('font-size', 10.5).attr('fill', '#475569').text(la);
      vars.forEach((_, j) => {
        const r = M[i][j];
        const gx = svg.append('g').attr('transform', `translate(${left + j * cell},${topm + i * cell})`)
          .on('mousemove', ev => showTT(ev, `${esc(vars[i][1])} × ${esc(vars[j][1])}<br><b>r = ${r == null ? '—' : r.toFixed(2)}</b> (n = ${cs.length})`)).on('mouseleave', hideTT);
        gx.append('rect').attr('width', cell - 2).attr('height', cell - 2).attr('rx', 3).attr('fill', r == null ? '#eee' : col(r));
        if (cell > 26) gx.append('text').attr('x', cell / 2 - 1).attr('y', cell / 2).attr('dy', '0.35em').attr('text-anchor', 'middle').attr('font-size', 10)
          .attr('fill', r != null && Math.abs(r) > .6 ? '#fff' : C.ink).text(r == null ? '' : r.toFixed(2));
      });
    });
  }

  // ════════ ONTOLOGY PANEL ════════
  // plain words for the reasoner's classes and actions
  const PLAIN = {
    ActivationCrisisCounty: ['Most never logged in', 'more than half of learners never logged in', 'bad'],
    GenderGapCounty: ['Few women', 'fewer than 35% of learners are women', 'bad'],
    FemaleAccessGapCounty: ['Women log in less', 'women are 15+ points more likely never to log in', 'bad'],
    FemaleEnrolmentDropCounty: ['Women drop before enrolling', 'share of women falls 15+ points from sign-up to enrolment', 'bad'],
    LowEnrolmentCounty: ['Few enrol', 'under 30% of learners enrol on a course', 'warn'],
    StalledCohortCounty: ['Few finish', 'under 30% expected to complete', 'warn'],
    HighRiskCounty: ['High dropout risk', 'risk score above 45 out of 100', 'bad'],
    ParityCounty: ['Gender balance', 'at least 45% of learners are women', 'good'],
    StrongActivationCounty: ['Strong log-in', '60% or more have logged in', 'good'],
    ConnectivityConstrainedCounty: ['Internet may be the cause', 'frequent outages and most never logged in', 'warn'],
    HighDemandCounty: ['Lots of jobs per learner', 'top third for job vacancies per learner', 'good'],
  };
  const ACTION_TXT = {
    ONBOARDING_OUTREACH: 'Help them log in', COURSE_ASSIGNMENT_FOLLOWUP: 'Get them onto a course', REENGAGEMENT_CAMPAIGN: 'Nudge them to finish',
    WOMENS_OUTREACH_PARTNERSHIP: 'Reach more women', FIELD_TEAM_VISIT: 'Send the field team', MONITOR: 'Keep watching',
  };
  const actionTxt = a => ACTION_TXT[a] || String(a || '').replace(/_/g, ' ').toLowerCase().replace(/^./, x => x.toUpperCase());
  const RANK = { bad: 0, warn: 1, good: 2 };

  function renderOntology() {
    const G = GRAPH = TM.ONTO.build(), O = TM.ONTO;
    const hits = O.DEFINED.filter(d => PLAIN[d.id]).map(d => ({ d, p: PLAIN[d.id], members: G.I.filter(t => t[1] === 'rdf:type' && t[2] === 'tm:' + d.id).map(t => G.nodes.find(x => x.id === t[0])?.label || t[0]) }))
      .filter(x => x.members.length).sort((a, b) => RANK[a.p[2]] - RANK[b.p[2]] || b.members.length - a.members.length);
    const total = ST.counties.filter(c => c.name !== 'Unspecified').length;
    $('onto-groups').innerHTML = hits.length ? hits.map(({ p: [name, rule, tone], members }) => `<div class="og t-${tone}">
      <div class="og-n">${members.length}<small> of ${total}</small></div><div class="og-name">${esc(name)}</div><div class="og-rule">${esc(rule)}</div>
      <div class="og-list">${members.slice(0, 6).map(m => `<span>${esc(m)}</span>`).join('')}${members.length > 6 ? `<span class="more">+${members.length - 6} more</span>` : ''}</div></div>`).join('')
      : '<div class="empty">No county matches any rule for this selection.</div>';

    // actions × risk band
    const cs = ST.counties.filter(c => c.atRisk > 0 && c.name !== 'Unspecified');
    const acts = [...new Set(cs.map(c => c.action))].sort((a, b) => d3.sum(cs.filter(c => c.action === b), c => c.atRisk) - d3.sum(cs.filter(c => c.action === a), c => c.atRisk));
    const BL = { high: 'High risk', medium: 'Medium risk', low: 'Low risk' };
    TM.charts.mk('c-onto-actions', { type: 'bar', data: { labels: acts.map(a => `${actionTxt(a)} · ${fmt(d3.sum(cs.filter(c => c.action === a), c => c.atRisk))}`), datasets: ['high', 'medium', 'low'].map(b => ({ label: BL[b], backgroundColor: BAND[b], borderRadius: 4,
        data: acts.map(a => d3.sum(cs.filter(c => c.action === a && c.riskBand === b), c => c.atRisk)) })) },
      options: { indexAxis: 'y', maintainAspectRatio: false, plugins: { legend: { position: 'bottom' }, tooltip: { callbacks: { label: x => `${x.dataset.label}: ${fmt(x.raw)} learners` } } },
        scales: { x: { stacked: true, title: { display: true, text: 'learners at risk' } }, y: { stacked: true, ticks: { font: { size: 13, weight: 600 } } } } } });
    const top = acts[0], topN = top ? d3.sum(cs.filter(c => c.action === top), c => c.atRisk) : 0, all = d3.sum(cs, c => c.atRisk);
    $('onto-actions-i').innerHTML = top ? `<b class="big-i">${actionTxt(top)}</b> covers ${Math.round(topN / all * 100)}% of learners at risk (${fmt(topN)}).` : '';

    // county by county
    const rows = cs.slice().sort((a, b) => b.atRisk - a.atRisk).slice(0, 12);
    $('onto-plain').innerHTML = '<thead><tr><th>County</th><th class="num">At risk</th><th>Main problem <small>(colour = risk)</small></th><th>Do this</th></tr></thead><tbody>' +
      rows.map(c => `<tr><td><b>${esc(c.name)}</b></td><td class="num">${fmt(c.atRisk)}</td><td><span class="chip" style="background:${hexA(BAND[c.riskBand], .22)};color:#0F172A" title="${c.riskBand} risk">${esc(TM.RISK_PARTS[c.riskDriver]?.label || '')}</span></td><td>${esc(actionTxt(c.action))}</td></tr>`).join('') + '</tbody>';

    const adv = $('onto-adv');
    if (!adv.dataset.wired) { adv.dataset.wired = 1; adv.addEventListener('toggle', () => { if (adv.open) renderOntologyAdvanced(); }); }
    if (adv.open) renderOntologyAdvanced();
  }

  function renderOntologyAdvanced() {
    const G = GRAPH, O = TM.ONTO; if (!G) return;
    const indiv = new Set(G.T.filter(t => t[1] === 'rdf:type').map(t => t[0]));
    const definedHits = O.DEFINED.map(d => ({ d, members: G.I.filter(t => t[1] === 'rdf:type' && t[2] === 'tm:' + d.id).map(t => G.nodes.find(x => x.id === t[0])?.label || t[0]) }));
    $('onto-stats').innerHTML = [[O.CLASSES.length + O.DEFINED.length, 'Classes', `${O.DEFINED.length} defined`], [O.OBJ_PROPS.length + O.DATA_PROPS.length, 'Properties', `${O.OBJ_PROPS.length} object · ${O.DATA_PROPS.length} data`],
      [indiv.size, 'Individuals', 'ABox, from the API'], [G.T.length, 'Asserted triples', 'from 6 endpoints'], [G.I.length, 'Inferred triples', 'by the reasoner'],
      [definedHits.reduce((a, x) => a + x.members.length, 0), 'Class memberships inferred', 'defined classes']]
      .map(([v, l, i]) => `<div><b>${Number(v).toLocaleString()}</b><span>${l}</span><i>${i}</i></div>`).join('');
    renderSchema();
    renderKGFilters(); renderGraph();
    const sel = G.nodes.find(x => x.cls === 'Country'); if (sel) inspect(sel.id);
    renderCorr(); TM.charts.renderOntoChain();
    $('onto-defined').innerHTML = '<thead><tr><th>Class</th><th>Plain words</th><th>Definition</th><th class="num">Counties</th></tr></thead><tbody>' +
      definedHits.map(({ d, members }) => `<tr><td class="mono">tm:${d.id}</td><td>${esc(PLAIN[d.id]?.[1] || '')}</td><td class="mono">${esc(d.dl)}</td><td class="num">${members.length}</td></tr>`).join('') + '</tbody>';
    renderInferred();
    $('onto-props').innerHTML = '<thead><tr><th>Property</th><th>Domain → Range</th><th>Characteristics</th><th>Source</th></tr></thead><tbody>' +
      O.OBJ_PROPS.map(p => `<tr><td class="mono">tm:${p.id}</td><td>${p.domain} → ${p.range}</td><td class="mono">${[...(p.chars || []), p.inverse ? 'inverseOf ' + p.inverse : '', p.chain ? 'chain ' + p.chain.join(' ∘ ') : ''].filter(Boolean).join(', ')}</td><td class="mono">${esc(p.src)}</td></tr>`).join('') + '</tbody>';
    $('onto-lineage').innerHTML = '<thead><tr><th>Datatype property</th><th>Domain</th><th>Type</th><th>Endpoint</th><th>Field / formula</th></tr></thead><tbody>' +
      O.DATA_PROPS.map(([id, d, r, ep, f]) => `<tr><td class="mono">tm:${id}</td><td>${d}</td><td class="mono">${r}</td><td class="mono">${ep}</td><td>${esc(f)}</td></tr>`).join('') + '</tbody>';
  }
  function renderInferred() {
    const G = GRAPH; if (!G) return;
    const q = ($('onto-inf-q').value || '').toLowerCase(), cur = TM.ONTO.curie;
    const lbl = s => G.nodes.find(x => x.id === s)?.label || cur(s);
    const rows = G.I.filter(t => !q || [lbl(t[0]), t[1], String(t[2]), t[4], lbl(t[2])].join(' ').toLowerCase().includes(q));
    $('onto-inf-count').textContent = `${rows.length.toLocaleString()} of ${G.I.length.toLocaleString()} inferred triples.`;
    $('onto-inferred').innerHTML = '<thead><tr><th>Subject</th><th>Predicate</th><th>Object</th><th>Rule</th></tr></thead><tbody>' +
      rows.slice(0, 400).map(t => `<tr><td>${esc(lbl(t[0]))}</td><td class="mono">${esc(cur(t[1]))}</td><td>${t[3] ? esc(t[2]) : `<span class="mono">${esc(cur(t[2]))}</span>`}</td><td class="mono" style="color:#6D28D9">${esc(t[4])}</td></tr>`).join('') +
      (rows.length > 400 ? `<tr><td colspan="4" class="fb-note">… ${rows.length - 400} more: download Turtle or JSON-LD for all of them.</td></tr>` : '') + '</tbody>';
  }
  function download(name, text, type) {
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }
  const fileBase = () => `truth-map-${(ST.entry?.label || 'all').replace(/\W+/g, '-').toLowerCase()}-course-${ST.courseId}`;
  $('onto-inf-q').addEventListener('input', renderInferred);
  $('exp-ttl').onclick = () => download(fileBase() + '.ttl', TM.ONTO.toTurtle(GRAPH || TM.ONTO.build()), 'text/turtle');
  $('exp-jsonld').onclick = () => download(fileBase() + '.jsonld', TM.ONTO.toJsonLd(GRAPH || TM.ONTO.build()), 'application/ld+json');
  $('exp-csv').onclick = () => {
    const cols = ['name', 'registered', 'registeredFemale', 'loggedIn', 'neverLoggedIn', 'enrolled', 'enrolledFemale', 'enrolRatePct', 'neverLoggedInPct', 'femalePct', 'femaleEnrolledPct', 'estCompletionPct', 'riskScore', 'riskBand', 'riskDriver', 'action', 'atRisk'];
    const q = v => v == null ? '' : /[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : typeof v === 'number' && !Number.isInteger(v) ? v.toFixed(2) : v;
    download(fileBase() + '.csv', [cols.join(','), ...ST.counties.map(c => cols.map(k => q(c[k])).join(','))].join('\n'), 'text/csv');
  };

  TM.diagrams = { loadTopo, renderWorldMap, renderOverviewTree, renderReachTree, renderActivationSankey, renderOntology };
})();
