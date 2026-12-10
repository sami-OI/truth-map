// ══════════════════════════════════════════════════════════════
// NORMALISATION — country and county names are free text in the database.
// Same rules as truth-map-world.html so both dashboards count learners the same way.
// ══════════════════════════════════════════════════════════════
(function () {
  const COUNTRY_ALIASES = {
    'nep': 'Nepal',
    'uk': 'United Kingdom', 'u.k.': 'United Kingdom', 'great britain': 'United Kingdom', 'britain': 'United Kingdom',
    'england': 'United Kingdom', 'scotland': 'United Kingdom', 'wales': 'United Kingdom', 'northern ireland': 'United Kingdom',
    'usa': 'United States of America', 'us': 'United States of America', 'u.s.': 'United States of America',
    'u.s.a.': 'United States of America', 'united states': 'United States of America', 'america': 'United States of America',
    'drc': 'Dem. Rep. Congo', 'dr congo': 'Dem. Rep. Congo', 'democratic republic of the congo': 'Dem. Rep. Congo',
    'south sudan': 'S. Sudan', 'ivory coast': "Côte d'Ivoire", "cote d'ivoire": "Côte d'Ivoire",
    'czech republic': 'Czechia', 'swaziland': 'eSwatini', 'eswatini': 'eSwatini',
    'uae': 'United Arab Emirates', 'korea': 'South Korea', 'republic of korea': 'South Korea',
    'viet nam': 'Vietnam', 'russian federation': 'Russia', 'srilanka': 'Sri Lanka',
  };
  const DISPLAY_NAMES = { 'United States of America': 'United States', 'Dem. Rep. Congo': 'DR Congo', 'S. Sudan': 'South Sudan' };
  // Known country names (extended at runtime with world-atlas names)
  const BASE_COUNTRIES = ['Afghanistan', 'Argentina', 'Australia', 'Bangladesh', 'Bhutan', 'Brazil', 'Cameroon', 'Canada', 'China',
    'Dem. Rep. Congo', 'Egypt', 'Ethiopia', 'France', 'Germany', 'Ghana', 'India', 'Indonesia', 'Ireland', 'Italy', 'Japan', 'Kenya',
    'Malawi', 'Malaysia', 'Mexico', 'Morocco', 'Mozambique', 'Myanmar', 'Nepal', 'Netherlands', 'New Zealand', 'Nigeria', 'Pakistan',
    'Philippines', 'Portugal', 'Qatar', 'Russia', 'Rwanda', 'Saudi Arabia', 'Sierra Leone', 'Singapore', 'Somalia', 'South Africa',
    'South Korea', 'Spain', 'Ecuador', 'Finland', 'Sweden', 'Sri Lanka', 'Sudan', 'S. Sudan', 'Tanzania', 'Thailand', 'Turkey',
    'Uganda', 'United Arab Emirates', 'United Kingdom', 'United States of America', 'Vietnam', 'Zambia', 'Zimbabwe'];
  const KNOWN = new Map(BASE_COUNTRIES.map(k => [k.toLowerCase(), k]));
  function addKnownCountry(name) { if (name) KNOWN.set(name.toLowerCase(), name); }

  // ── County cleanup ──
  const UNSPECIFIED = 'Unspecified';
  const KENYA_COUNTIES = ['Nairobi', 'Mombasa', 'Kwale', 'Kilifi', 'Tana River', 'Lamu', 'Taita Taveta', 'Garissa', 'Wajir', 'Mandera',
    'Marsabit', 'Isiolo', 'Meru', 'Tharaka-Nithi', 'Embu', 'Kitui', 'Machakos', 'Nyandarua', 'Nyeri', 'Kirinyaga', "Murang'a", 'Kiambu',
    'Turkana', 'West Pokot', 'Samburu', 'Uasin Gishu', 'Elgeyo-Marakwet', 'Nandi', 'Baringo', 'Laikipia', 'Nakuru', 'Narok', 'Kajiado',
    'Makueni', 'Kericho', 'Kakamega', 'Vihiga', 'Bungoma', 'Busia', 'Siaya', 'Homa Bay', 'Migori', 'Kisii', 'Bomet', 'Nyamira', 'Kisumu',
    'Trans Nzoia'];
  const REGION_LISTS = {
    Kenya: () => KENYA_COUNTIES,
    Nepal: () => ['Koshi', 'Madhesh', 'Bagmati', 'Gandaki', 'Lumbini', 'Karnali', 'Sudurpashchim'],
  };
  const REGION_SUBS = {
    Kenya: {
      'Busia': ['teso north', 'teso south', 'teso central', 'nambale', 'matayos', 'butula', 'funyula', 'budalangi', 'bunyala', 'samia'],
      'Turkana': ['loima', 'kibish', 'lodwar', 'kakuma', 'lokichoggio', 'lokichar'],
      'Mandera': ['banisa', 'banissa', 'kutulo', 'lafey', 'rhamu', 'takaba', 'elwak'],
      'Wajir': ['eldas', 'tarbaj', 'habaswein', 'bute', 'griftu'],
      'Garissa': ['dadaab', 'fafi', 'balambala', 'ijara', 'lagdera', 'hulugho'],
      'Siaya': ['bondo', 'gem', 'alego usonga', 'alego', 'rarieda', 'ugenya', 'ugunja', 'yala', 'syaia'],
      'Isiolo': ['garbatulla', 'merti', 'oldonyiro'],
      'Samburu': ['maralal', 'baragoi', 'wamba'],
      'Marsabit': ['north horr', 'laisamis', 'saku', 'moyale'],
      'Tana River': ['garsen', 'galole', 'bura', 'tana delta', 'hola'],
      'Elgeyo-Marakwet': ['keiyo north', 'keiyo south', 'marakwet east', 'marakwet west', 'iten', 'elgeomarakwet', 'elgeyo marakwet'],
      'Nairobi': ['westlands', 'kasarani', 'embakasi', 'langata', 'kibra', 'roysambu', 'dagoretti', 'starehe', 'mathare', 'makadara', 'kamukunji', 'ruaraka'],
    },
    Nepal: {
      'Koshi': ['province 1', 'biratnagar', 'dharan', 'itahari'],
      'Madhesh': ['province 2', 'janakpur', 'birgunj'],
      'Bagmati': ['bag', 'kathmandu', 'lalitpur', 'bhaktapur', 'chitwan'],
      'Gandaki': ['pokhara', 'kaski'],
      'Lumbini': ['butwal', 'bhairahawa'],
      'Sudurpashchim': ['sudurpaschim', 'dhangadhi'],
    },
  };
  const compactName = s => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
    .replace(/\b(county|city|resident|province|pradesh|state|region|district|sub|subcounty|constituency)\b/g, ' ')
    .replace(/[^a-z0-9]/g, '');
  function editDistance(a, b) {
    const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
    for (let j = 1; j <= b.length; j++) d[0][j] = j;
    for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) {
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
    return d[a.length][b.length];
  }
  const CLEANERS = {};
  function regionCleaner(country) {
    if (CLEANERS[country]) return CLEANERS[country];
    const list = REGION_LISTS[country]?.() || null;
    const exact = new Map(), subs = new Map(), memo = new Map();
    (list || []).forEach(n => exact.set(compactName(n), n));
    Object.entries(REGION_SUBS[country] || {}).forEach(([county, arr]) => arr.forEach(a => subs.set(compactName(a), county)));
    const byLen = [...exact.entries()].sort((a, b) => b[0].length - a[0].length);
    const match = (raw, { fuzzy = true } = {}) => {
      const k = compactName(raw); if (!k) return null;
      if (exact.has(k)) return exact.get(k);
      if (subs.has(k)) return subs.get(k);
      const pre = byLen.find(([ck]) => ck.length >= 4 && k.startsWith(ck)); if (pre) return pre[1];
      if (fuzzy && k.length >= 5) {
        let best = null, bd = 9;
        byLen.forEach(([ck, n]) => { const dd = editDistance(k, ck); if (dd < bd) { bd = dd; best = n; } });
        if (best && bd <= (k.length >= 8 ? 2 : 1)) return best;
      }
      return null;
    };
    const clean = raw => {
      const t = String(raw ?? '').trim();
      if (memo.has(t)) return memo.get(t);
      let out;
      if (!t || /^(unknown|other|n\/?a|none|-)$/i.test(t)) out = list ? UNSPECIFIED : 'Unknown';
      else {
        const first = t.split(/[;,]/).map(x => x.trim()).find(Boolean) || t;
        if (list) out = match(t) || match(first) || UNSPECIFIED;
        else out = subs.get(compactName(first)) || (first === first.toUpperCase() ? first.toLowerCase().replace(/\b\w/g, c => c.toUpperCase()) : first).replace(/\s+/g, ' ');
      }
      memo.set(t, out); return out;
    };
    return CLEANERS[country] = { clean, match, hasList: !!list };
  }

  function canonicalize(raw) {
    const k = String(raw ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
    if (!k) return null;
    const c = COUNTRY_ALIASES[k] || KNOWN.get(k);
    if (c) return c;
    // a county typed into the country field (Busia, TURKANA …) belongs to its country
    for (const country of Object.keys(REGION_LISTS)) if (regionCleaner(country).match(raw, { fuzzy: false })) return country;
    return null;
  }

  // Merge raw country values ("KENYA", "Kenya", "Busia") into one entry per real country
  function aggregateCountries(rows) {
    const byKey = {};
    (rows || []).forEach(r => {
      const raw = String(r.country ?? '').trim();
      const cnt = Number(r.registeredUsers) || 0;
      const canon = canonicalize(raw);
      const key = canon || '?' + raw.toLowerCase();
      const e = byKey[key] || (byKey[key] = { key, name: canon || raw || '(blank)', label: canon ? (DISPLAY_NAMES[canon] || canon) : (raw || '(blank)'),
        mapped: !!canon, raw: [], registered: 0, divisionLabel: r.divisionLabel || 'County', divisionLabelPlural: r.divisionLabelPlural || 'Counties' });
      e.raw.push({ name: raw, count: cnt }); e.registered += cnt;
    });
    const all = Object.values(byKey).sort((a, b) => b.registered - a.registered);
    return { all, mapped: all.filter(e => e.mapped), unmapped: all.filter(e => !e.mapped) };
  }

  Object.assign(TM, { canonicalize, aggregateCountries, regionCleaner, addKnownCountry, DISPLAY_NAMES, UNSPECIFIED });
})();
