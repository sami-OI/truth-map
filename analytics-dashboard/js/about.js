// ══════════════════════════════════════════════════════════════
// ABOUT — OpenStreetMap reference map of where the programme is,
// colour key and the list of data sources.
// ══════════════════════════════════════════════════════════════
(function () {
  const ST = TM.ST;
  let MAP = null, LAYER = null;
  const GREEN = '#396FB9';

  async function renderAbout() {
    const S = TM.EXT.SOURCES;
    document.getElementById('about-src').innerHTML =
      `<li><span class="key-dot g"></span><b>Truth Map</b>&nbsp;our learners</li>` +
      Object.values(S).map(s => `<li><span class="key-dot b"></span><a href="${s.url}" target="_blank" rel="noopener"><b>${s.short}</b></a>&nbsp;${s.licence}</li>`).join('') +
      `<li><span class="key-dot b"></span><a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener"><b>OpenStreetMap</b></a>&nbsp;street map, ODbL</li>`;

    const el = document.getElementById('about-map');
    if (!window.L) { el.innerHTML = '<div class="empty">The street map could not load.</div>'; return; }
    if (!MAP) {
      MAP = L.map(el, { zoomSnap: .25, minZoom: 2, scrollWheelZoom: false, attributionControl: true });
      MAP.attributionControl.setPrefix(false);
      // OpenStreetMap standard tiles (light use, attribution required). Override with CFG.aboutTiles = {url, attribution}.
      // tile.openstreetmap.org refuses embedded apps (blank referrer → "Access blocked"), so OpenStreetMap
      // data is drawn by OSM France first, falling back to Esri's street map (also OSM-based) if that fails.
      const OSM = '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';
      const chain = [TM.CFG.aboutTiles,
        { url: 'https://{s}.tile.openstreetmap.fr/osmfr/{z}/{x}/{y}.png', subdomains: 'abc', attribution: OSM + ' · tiles © OSM France' },
        { url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}', attribution: OSM + ' · Tiles © Esri, HERE, Garmin' }].filter(Boolean);
      let i = 0, errs = 0, layer;
      const use = () => {
        if (layer) layer.remove();
        const T = chain[i]; errs = 0;
        layer = L.tileLayer(T.url, { maxZoom: 18, subdomains: T.subdomains || 'abc', attribution: T.attribution })
          .on('tileerror', () => { if (++errs >= 3 && i < chain.length - 1) { i++; use(); } }).addTo(MAP);
      };
      use();
    }
    MAP.invalidateSize();
    if (LAYER) LAYER.remove();
    LAYER = L.layerGroup().addTo(MAP);

    const topo = await TM.diagrams.loadTopo().catch(() => null);
    const feats = new Map((topo?.features || []).map(f => [f.properties.name, f]));
    const list = (ST.world?.mapped || []).filter(e => feats.has(e.name));
    const max = Math.max(1, ...list.map(e => e.registered));
    const pts = [];
    list.forEach(e => {
      const [lon, lat] = d3.geoCentroid(feats.get(e.name)); pts.push([lat, lon]);
      L.circleMarker([lat, lon], { radius: 6 + Math.sqrt(e.registered / max) * 30, color: GREEN, weight: 1.5, fillColor: GREEN, fillOpacity: e.key === ST.entry?.key ? .55 : .3 })
        .bindTooltip(`<b>${e.label}</b><br>${e.registered.toLocaleString()} learners`)
        .on('click', () => MAP.flyToBounds(L.geoJSON(feats.get(e.name)).getBounds(), { padding: [20, 20], duration: .8 }))
        .addTo(LAYER);
    });
    // Kenya: learners per county on the street map
    if (TM.ADV.isKenya() && TM.ADV.KGEO) {
      const by = new Map(ST.counties.map(c => [c.name, c]));
      const cmax = Math.max(1, ...ST.counties.map(c => c.registered));
      TM.ADV.KGEO.features.forEach(f => {
        const c = by.get(f.properties.name); if (!c || !c.registered) return;
        const [lon, lat] = d3.geoCentroid(f);
        L.circleMarker([lat, lon], { radius: 3 + Math.sqrt(c.registered / cmax) * 16, color: '#2A5494', weight: 1, fillColor: GREEN, fillOpacity: .6 })
          .bindTooltip(`<b>${c.name}</b><br>${c.registered.toLocaleString()} learners`).addTo(LAYER);
      });
    }
    if (pts.length) MAP.fitBounds(L.latLngBounds(pts).pad(.1), { maxZoom: 5 });
    else MAP.setView([0, 30], 3);
  }
  TM.renderAbout = renderAbout;
})();
