// ══════════════════════════════════════════════════════════════
// API — the same v1 Truth Map endpoints, key header, sign-in token and
// stale-while-revalidate cache as truth-map-world.html.
// ══════════════════════════════════════════════════════════════
(function () {
  const CFG = TM.CFG;

  // ── Sign-in (shared with the Truth Map: same sessionStorage key) ──
  const SESSION_STORE = 'truthmap.session';
  function readSession() {
    try {
      const v = JSON.parse(sessionStorage.getItem(SESSION_STORE) || 'null');
      return v && v.token && new Date(v.sessionExpiresAt) > new Date() ? v : null;
    } catch (e) { return null; }
  }
  function saveSession(v) {
    try { if (v) sessionStorage.setItem(SESSION_STORE, JSON.stringify(v)); else sessionStorage.removeItem(SESSION_STORE); } catch (e) {}
  }
  TM.SESSION = readSession();

  function hdrs() {
    const h = { Accept: 'application/json' };
    if (CFG.apiKey) h[CFG.apiKeyHeader || 'api-key'] = (CFG.apiKeyPrefix || '') + CFG.apiKey;
    if (TM.SESSION) h['X-Truth-Map-Token'] = TM.SESSION.token;
    return h;
  }
  function apiUrl(name, params = {}) {
    const path = CFG.endpoints[name]; if (!path) throw new Error('Unknown endpoint "' + name + '"');
    const S = TM.SESSION;
    const all = S && S.orgId && name !== 'me' ? { ...params, orgIds: S.orgId } : params;
    const qs = new URLSearchParams(Object.entries(all).filter(([, v]) => v != null && v !== '')).toString();
    const base = String((!S && CFG.endpointBases[name]) || CFG.apiBase).replace(/\/+$/, '');
    return base + path + (qs ? '?' + qs : '');
  }

  async function liveFetch(name, params = {}) {
    const url = apiUrl(name, params);
    const ms = CFG.timeouts[name] || CFG.timeoutMs || 12000;
    let r;
    try { r = await fetch(url, { headers: hdrs(), signal: AbortSignal.timeout(ms), ...(TM.SESSION ? { cache: 'no-store' } : {}) }); }
    catch (e) {
      console.warn('[Analytics] request failed', name, e);
      const err = new Error(e.name === 'TimeoutError' ? 'the data service took too long to respond' : 'could not reach the data service (check your internet connection)');
      err.kind = 'network'; throw err;
    }
    if (TM.SESSION && (r.status === 401 || r.status === 403)) {
      sessionRefused(r.status);
      const err = new Error('your session has ended'); err.kind = 'auth'; err.status = r.status; throw err;
    }
    if (r.status === 401 || r.status === 403) {
      const err = new Error('the data service refused access (the access key may have changed). Ask an admin to update it');
      err.kind = 'auth'; err.status = r.status; throw err;
    }
    if (!r.ok) {
      let detail = '';
      try { const j = await r.json(); detail = Array.isArray(j.message) ? j.message.map(String).join('; ') : String(j.message || ''); } catch (e) {}
      const plain = detail && !/[\/]|https?:|cannot get/i.test(detail) ? ': ' + detail : '';
      const err = new Error(`the data service returned an error (${r.status})${plain}`);
      err.kind = 'http'; err.status = r.status; err.detail = detail; throw err;
    }
    return r.json();
  }

  // ── Cache: memory + localStorage (public answers only), shared namespace with the Truth Map ──
  const CACHE_NS = 'truthmap.cache.v1:';
  const MEM = new Map(), INFLIGHT = new Map();
  const scopeKey = () => TM.SESSION ? 'truthmap.signedin:' + TM.SESSION.username + '|' + (TM.SESSION.orgId || 'all') + '|' : CACHE_NS;
  const cacheKey = (name, params) => scopeKey() + (CFG.endpointBases[name] || CFG.apiBase) + '|' + name + '|' +
    new URLSearchParams(Object.entries(params || {}).map(([k, v]) => [k, String(v)]).sort()).toString();
  function cacheGet(k) {
    if (MEM.has(k)) return MEM.get(k);
    if (!k.startsWith(CACHE_NS)) return null;
    try { const v = JSON.parse(localStorage.getItem(k) || 'null'); if (v) { MEM.set(k, v); return v; } } catch (e) {}
    return null;
  }
  function cacheKeys() { const ks = []; try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && k.startsWith(CACHE_NS)) ks.push(k); } } catch (e) {} return ks; }
  function cacheSet(k, data) {
    const v = { t: Date.now(), data }; MEM.set(k, v);
    if (!k.startsWith(CACHE_NS)) return;
    const raw = JSON.stringify(v);
    try { localStorage.setItem(k, raw); }
    catch (e) {
      const ks = cacheKeys().map(x => { try { return [x, JSON.parse(localStorage.getItem(x)).t || 0]; } catch (_) { return [x, 0]; } }).sort((a, b) => a[1] - b[1]);
      ks.slice(0, Math.max(1, Math.ceil(ks.length / 2))).forEach(([x]) => { try { localStorage.removeItem(x); } catch (_) {} });
      try { localStorage.setItem(k, raw); } catch (_) {}
    }
  }
  function cacheClear() { MEM.clear(); cacheKeys().forEach(k => { try { localStorage.removeItem(k); } catch (e) {} }); }

  // Track when each answer was actually fetched from the API (for the "live" badge)
  TM.lastFetch = null;
  function cachedFetch(name, params, { force = false, onStale } = {}) {
    const c = CFG.cache, k = cacheKey(name, params);
    const fetchFresh = () => {
      if (INFLIGHT.has(k)) return INFLIGHT.get(k);
      const p = liveFetch(name, params).then(d => { TM.lastFetch = new Date(); if (c.enabled) cacheSet(k, d); return d; }).finally(() => INFLIGHT.delete(k));
      INFLIGHT.set(k, p); return p;
    };
    if (!c.enabled || force) return fetchFresh();
    const hit = cacheGet(k), age = hit ? Date.now() - hit.t : Infinity;
    if (hit && age < (c.fresh[name] ?? 0)) return Promise.resolve(hit.data);
    if (hit && age < c.maxAge) {
      fetchFresh().then(d => { if (onStale && JSON.stringify(d) !== JSON.stringify(hit.data)) onStale(d); }).catch(() => {});
      return Promise.resolve(hit.data);
    }
    return fetchFresh();
  }

  // force: set by a manual / automatic live refresh so every call goes to the API
  TM.api = (name, params) => cachedFetch(name, params, { force: TM.force, onStale: () => TM.onStaleData && TM.onStaleData() });
  TM.cacheClear = cacheClear;

  // ── Sign-in / sign-out ──
  function endSession() { TM.SESSION = null; saveSession(null); location.reload(); }
  function sessionRefused(status) {
    if (status === 403 && TM.SESSION.orgId) { TM.SESSION.orgId = null; saveSession(TM.SESSION); location.reload(); return; }
    try { sessionStorage.setItem('truthmap.signedOutNote', '1'); } catch (e) {}
    endSession();
  }
  async function login(username, password) {
    const r = await fetch(apiUrl('login'), { method: 'POST', headers: { ...hdrs(), 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password }), cache: 'no-store', signal: AbortSignal.timeout(CFG.timeoutMs || 12000) });
    if (r.status === 401 || r.status === 400) { const e = new Error('bad'); e.kind = 'credentials'; throw e; }
    if (!r.ok) { const e = new Error('unavailable'); e.kind = 'unavailable'; throw e; }
    const body = await r.json();
    saveSession({ token: body.token, username: body.username, orgs: body.orgs, sessionExpiresAt: body.sessionExpiresAt, orgId: null });
    location.reload();
  }
  async function refreshSession() {
    try {
      const me = await liveFetch('me');
      TM.SESSION.orgs = me.orgs;
      if (TM.SESSION.orgId && !me.orgs.some(o => o.id === TM.SESSION.orgId)) TM.SESSION.orgId = null;
      saveSession(TM.SESSION);
    } catch (e) { console.warn('[Analytics] could not refresh the session', e); }
  }
  function setOrgFilter(v) { TM.SESSION.orgId = v ? Number(v) : null; saveSession(TM.SESSION); location.reload(); }

  Object.assign(TM, { liveFetch, apiUrl, login, endSession, refreshSession, setOrgFilter });
})();
