// ══════════════════════════════════════════════════════════════
// EXTERNAL OPEN DATA — the "aggregate open sources" layer (the Argos Atlas idea):
// every source has a connector, its own cache lifetime, and a provenance record
// (endpoint, licence, last fetch, records, status) shown on the Sources tab.
//
//   World Bank WDI   api.worldbank.org/v2                 CC BY 4.0      country context, time series
//   Gapminder        small-waffle.gapminder.org (DDF)     CC BY 4.0      GDP, population, income, life exp.
//   KLMIS            labourmarket.go.ke vacancies API     Kenya Gov.     county job demand, skills, sectors
//   IODA             api.ioda.inetintel.cc.gatech.edu     Georgia Tech   internet outages, by region
//   GDACS            gdacs.org/gdacsapi                   EC/UN CC BY 4.0 droughts, floods, cyclones
//
// All five answer browsers directly (CORS), so no proxy is needed.
// ══════════════════════════════════════════════════════════════
(function () {
  const SOURCES = {
    worldbank: { name: 'World Bank · World Development Indicators', short: 'World Bank', url: 'https://data.worldbank.org', licence: 'CC BY 4.0', ttl: 24 * 3600e3,
      what: 'Internet use, mobile subscriptions, electricity access, youth unemployment, female NEET, GDP per person (PPP) per country, 2000 to latest' },
    gapminder: { name: 'Gapminder · Fasttrack (DDF, small-waffle API)', short: 'Gapminder', url: 'https://www.gapminder.org/data/', licence: 'CC BY 4.0', ttl: 24 * 3600e3,
      what: 'Population, GDP per person, life expectancy and median daily income per country and year (motion chart)' },
    klmis: { name: 'KLMIS · Kenya Labour Market Information System (job vacancies intelligence)', short: 'KLMIS', url: 'https://labourmarket.go.ke/vacancies_intelligence/', licence: 'Government of Kenya open data', ttl: 3600e3,
      what: 'Advertised vacancies by county, sector (KeSIC), occupation (KeSCO), skills in demand, job quality, hard-to-fill roles' },
    ioda: { name: 'IODA · Internet Outage Detection and Analysis (Georgia Tech)', short: 'IODA', url: 'https://ioda.inetintel.cc.gatech.edu', licence: 'IODA terms (attribution)', ttl: 15 * 60e3,
      what: 'Internet outage events and severity per country and per region (Kenya: former provinces), last 365 days' },
    gdacs: { name: 'GDACS · Global Disaster Alert and Coordination System (EC / UN)', short: 'GDACS', url: 'https://www.gdacs.org', licence: '© European Union, CC BY 4.0', ttl: 30 * 60e3,
      what: 'Droughts, floods, cyclones and earthquakes affecting the country, last 12 months, with alert level' },
  };
  const PROV = {};
  Object.keys(SOURCES).forEach(k => PROV[k] = { status: 'idle', calls: 0, records: 0, fetchedAt: null, error: null, endpoints: new Set() });

  // ── cache (localStorage; these are public open data, safe to keep) ──
  const NS = 'truthmap.ext.v1:';
  const MEM = new Map(), INFLIGHT = new Map();
  async function cached(src, url, { parse = r => r.json(), timeout = 30000, force = false } = {}) {
    const P = PROV[src], ttl = SOURCES[src].ttl, k = NS + url;
    P.endpoints.add(url.replace(/\?.*$/, ''));
    if (!force && !TM.force) {
      let hit = MEM.get(k);
      if (!hit) { try { hit = JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) {} }
      if (hit && Date.now() - hit.t < ttl) { MEM.set(k, hit); if (P.status === 'idle') { P.status = 'ok'; P.fetchedAt = new Date(hit.t); } return hit.data; }
    }
    if (INFLIGHT.has(k)) return INFLIGHT.get(k);
    P.status = P.status === 'ok' ? 'ok' : 'loading';
    const p = (async () => {
      try {
        // one retry: open-data APIs (World Bank especially) time out now and then
        let r;
        for (let i = 0; ; i++) {
          try { r = await fetch(url, { signal: AbortSignal.timeout(timeout) }); if (r.status >= 500 && i === 0) continue; break; }
          catch (e) { if (i > 0 || e.name !== 'TimeoutError') throw e; }
        }
        if (!r.ok) throw new Error('HTTP ' + r.status);
        const data = await parse(r);
        const v = { t: Date.now(), data }; MEM.set(k, v);
        try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* too big: memory only */ }
        P.status = 'ok'; P.calls++; P.fetchedAt = new Date(); P.error = null;
        return data;
      } catch (e) {
        P.status = 'error'; P.error = e.name === 'TimeoutError' ? 'timed out' : e.message;
        // fall back to an expired copy rather than nothing
        try { const old = JSON.parse(localStorage.getItem(k) || 'null'); if (old) { P.status = 'stale'; P.fetchedAt = new Date(old.t); return old.data; } } catch (_) {}
        throw e;
      } finally { INFLIGHT.delete(k); }
    })();
    INFLIGHT.set(k, p); return p;
  }

  // ── country codes for the programme's countries (canonical names from normalize.js) ──
  const ISO3 = {
    'Afghanistan': 'AFG', 'Argentina': 'ARG', 'Australia': 'AUS', 'Bangladesh': 'BGD', 'Bhutan': 'BTN', 'Brazil': 'BRA', 'Cameroon': 'CMR',
    'Canada': 'CAN', 'China': 'CHN', 'Dem. Rep. Congo': 'COD', 'Egypt': 'EGY', 'Ethiopia': 'ETH', 'France': 'FRA', 'Germany': 'DEU', 'Ghana': 'GHA',
    'India': 'IND', 'Indonesia': 'IDN', 'Ireland': 'IRL', 'Italy': 'ITA', 'Japan': 'JPN', 'Kenya': 'KEN', 'Malawi': 'MWI', 'Malaysia': 'MYS',
    'Mexico': 'MEX', 'Morocco': 'MAR', 'Mozambique': 'MOZ', 'Myanmar': 'MMR', 'Nepal': 'NPL', 'Netherlands': 'NLD', 'New Zealand': 'NZL',
    'Nigeria': 'NGA', 'Pakistan': 'PAK', 'Philippines': 'PHL', 'Portugal': 'PRT', 'Qatar': 'QAT', 'Russia': 'RUS', 'Rwanda': 'RWA',
    'Saudi Arabia': 'SAU', 'Sierra Leone': 'SLE', 'Singapore': 'SGP', 'Somalia': 'SOM', 'South Africa': 'ZAF', 'South Korea': 'KOR',
    'Spain': 'ESP', 'Ecuador': 'ECU', 'Finland': 'FIN', 'Sweden': 'SWE', 'Sri Lanka': 'LKA', 'Sudan': 'SDN', 'S. Sudan': 'SSD', 'Tanzania': 'TZA',
    'Thailand': 'THA', 'Turkey': 'TUR', 'Uganda': 'UGA', 'United Arab Emirates': 'ARE', 'United Kingdom': 'GBR', 'United States of America': 'USA',
    'Vietnam': 'VNM', 'Zambia': 'ZMB', 'Zimbabwe': 'ZWE', 'Cambodia': 'KHM', 'Laos': 'LAO', 'Tunisia': 'TUN', 'Senegal': 'SEN', 'Burundi': 'BDI',
  };
  const iso3Of = name => ISO3[name] || null;
  const ISO2 = {}; // filled from World Bank answers (country.id is ISO2)

  // ── World Bank ──
  const WB_IND = {
    'IT.NET.USER.ZS': { key: 'internet', label: 'Internet users', unit: '% of population', better: 'up' },
    'IT.CEL.SETS.P2': { key: 'mobile', label: 'Mobile subscriptions', unit: 'per 100 people', better: 'up' },
    'EG.ELC.ACCS.ZS': { key: 'electricity', label: 'Access to electricity', unit: '% of population', better: 'up' },
    'SL.UEM.1524.ZS': { key: 'youthUnemp', label: 'Youth unemployment', unit: '% of labour force 15–24', better: 'down' },
    'SL.UEM.NEET.FE.ZS': { key: 'neetF', label: 'Young women not in education, employment or training', unit: '% of female youth', better: 'down' },
    'NY.GDP.PCAP.PP.CD': { key: 'gdpPpp', label: 'GDP per person (PPP)', unit: 'current intl $', better: 'up' },
  };
  async function worldBank(isoList) {
    const codes = [...new Set(isoList.filter(Boolean))];
    if (!codes.length) return {};
    const year = new Date().getFullYear();
    const out = {}; // iso3 → key → [{year, value}]
    await Promise.all(Object.entries(WB_IND).map(async ([ind, meta]) => {
      const url = `https://api.worldbank.org/v2/country/${codes.join(';')}/indicator/${ind}?format=json&date=2000:${year}&per_page=5000`;
      try {
        const j = await cached('worldbank', url, { timeout: 45000 });
        (j[1] || []).forEach(r => {
          if (r.value == null) return;
          ISO2[r.countryiso3code] = r.country.id;
          ((out[r.countryiso3code] ??= {})[meta.key] ??= []).push({ year: +r.date, value: +r.value });
          PROV.worldbank.records++;
        });
      } catch (e) { console.warn('[Analytics] World Bank', ind, e.message); }
    }));
    Object.values(out).forEach(o => Object.values(o).forEach(s => s.sort((a, b) => a.year - b.year)));
    return out;
  }
  const latest = s => s && s.length ? s[s.length - 1] : null;

  // ── Gapminder (DDF query language, urlon-encoded) ──
  async function gapminder(isoList) {
    const geos = [...new Set(isoList.filter(Boolean).map(s => s.toLowerCase()))];
    if (!geos.length) return { rows: [] };
    const url = 'https://small-waffle.gapminder.org/v3/fasttrack/master?$language=en&select$key@=geo&=time;&value@=pop&=gdp_pcap&=lex&=mincpcap_cppp;;&from=datapoints&where$geo$/$in@'
      + geos.map(g => '=' + g).join('&') + ';;;';
    const j = await cached('gapminder', url, { timeout: 45000 });
    const year = new Date().getFullYear();
    const rows = (j.rows || []).filter(r => r[1] >= 1990 && r[1] <= year)
      .map(r => ({ iso3: r[0].toUpperCase(), year: r[1], pop: r[2], gdp: r[3], lex: r[4], income: r[5] }));
    PROV.gapminder.records = rows.length;
    return { rows };
  }

  // ── KLMIS vacancies (Kenya) ──
  const KL = 'https://labourmarket.go.ke/vacancies_intelligence_api/';
  const klmis = {
    counties: () => cached('klmis', KL + 'county-summary/').then(d => { PROV.klmis.records = d.total || 0; return d; }),
    skills: (countyId, limit = 15) => cached('klmis', KL + 'skills/?limit=' + limit + (countyId ? '&county=' + countyId : ''), { timeout: 40000 }),
    sectors: () => cached('klmis', KL + 'by-sector/?limit=15'),
    occupations: () => cached('klmis', KL + 'by-occupation/?level=1&limit=12'),
    pressure: () => cached('klmis', KL + 'pressure/'),
    quality: () => cached('klmis', KL + 'job-quality/'),
  };

  // ── IODA internet outages ──
  const IODA = 'https://api.ioda.inetintel.cc.gatech.edu/v2/';
  const window365 = () => { const now = Math.floor(Date.now() / 1000 / 900) * 900; return { from: now - 365 * 86400, until: now }; };
  async function iodaRegions(iso2) {
    const { from, until } = window365();
    const j = await cached('ioda', `${IODA}outages/summary?from=${from}&until=${until}&entityType=region&relatedTo=country/${iso2}&limit=200`);
    PROV.ioda.records += (j.data || []).length;
    return (j.data || []).map(d => ({ region: d.entity.name, code: d.entity.code, events: d.event_cnt, score: d.scores?.overall || 0 }));
  }
  async function iodaCountry(iso2) {
    const { from, until } = window365();
    const [sum, ev] = await Promise.all([
      cached('ioda', `${IODA}outages/summary?from=${from}&until=${until}&entityType=country&entityCode=${iso2}`),
      cached('ioda', `${IODA}outages/events?from=${from}&until=${until}&entityType=region&relatedTo=country/${iso2}&limit=2000&format=codf`, { timeout: 45000 })
        .catch(() => ({ data: [] })),
    ]);
    const s = (sum.data || [])[0];
    const events = (ev.data || []).map(e => ({ region: e.location_name, start: new Date(e.start * 1000), hours: e.duration / 3600, score: e.score, source: e.datasource }));
    PROV.ioda.records += events.length;
    return { events: s?.event_cnt || 0, score: s?.scores?.overall || 0, regionEvents: events };
  }

  // ── GDACS disasters ──
  async function gdacs(countryName) {
    const d = new Date(), to = d.toISOString().slice(0, 10), from = new Date(d - 365 * 864e5).toISOString().slice(0, 10);
    const name = TM.DISPLAY_NAMES[countryName] || countryName;
    const j = await cached('gdacs', `https://www.gdacs.org/gdacsapi/api/events/geteventlist/SEARCH?country=${encodeURIComponent(name)}&fromDate=${from}&toDate=${to}`, { timeout: 40000 })
      .catch(e => { if (/HTTP 404/.test(e.message)) return { features: [] }; throw e; }); // GDACS answers 404 for "no events"
    const TYPES = { DR: 'Drought', FL: 'Flood', TC: 'Tropical cyclone', EQ: 'Earthquake', VO: 'Volcano', WF: 'Wildfire' };
    const ev = (j.features || []).map(f => ({ type: TYPES[f.properties.eventtype] || f.properties.eventtype, code: f.properties.eventtype,
      name: f.properties.name, alert: f.properties.alertlevel, from: new Date(f.properties.fromdate), to: new Date(f.properties.todate),
      severity: f.properties.severitydata?.severitytext || '', coords: f.geometry?.coordinates, url: f.properties.url?.report }));
    PROV.gdacs.records = ev.length;
    return ev;
  }

  TM.EXT = { SOURCES, PROV, WB_IND, iso3Of, ISO2, worldBank, latest, gapminder, klmis, iodaRegions, iodaCountry, gdacs };
})();
