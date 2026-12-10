// ══════════════════════════════════════════════════════════════
// ADMIN — hide / show tabs, KPI numbers and individual charts.
//   • Unlock with the same admin PIN as the Truth Map (DASHBOARD_ADMIN_PIN).
//   • Changes apply in this browser at once (localStorage).
//   • "Save for everyone" gives a DASHBOARD_ANALYTICS_HIDDEN= line for .env;
//     after `npm run dashboard:config` every viewer gets the same hidden set.
// The PIN deters casual users only: it is readable in truth-map-config.js.
// ══════════════════════════════════════════════════════════════
(function () {
  const CFG = TM.CFG, $ = id => document.getElementById(id), esc = TM.charts.esc;
  const STORE = 'truthmap.analytics.hidden';
  const BASE = [...CFG.analyticsHidden];
  // Local changes survive reloads until the team-wide list changes underneath them
  let HIDDEN = new Set(BASE);
  try {
    const s = JSON.parse(localStorage.getItem(STORE) || 'null');
    if (s && JSON.stringify([...(s.base || [])].sort()) === JSON.stringify([...BASE].sort())) HIDDEN = new Set(s.hidden || []);
    else localStorage.removeItem(STORE);
  } catch (e) {}
  const ITEMS = new Map(); // key → {group, label, el}
  const ADMIN = { on: false };

  function tag(el, key, group, label) {
    if (!el || ITEMS.has(key)) return;
    el.dataset.hk = key;
    if (getComputedStyle(el).position === 'static') el.style.position = 'relative';
    const b = document.createElement('span');
    b.className = 'hide-eye'; b.setAttribute('role', 'button'); b.tabIndex = 0; b.dataset.hkBtn = key; b.title = 'Hide or show this for everyone';
    el.appendChild(b);
    ITEMS.set(key, { group, label: String(label || key).replace(/\s+/g, ' ').trim(), el });
  }
  function tagAll() {
    document.querySelectorAll('#tabs .story-tab').forEach(t => tag(t, 'tab:' + t.dataset.tab, 'Tabs', t.childNodes[0].textContent));
    document.querySelectorAll('#kpi-row .kpi').forEach(k => tag(k, 'kpi:' + k.dataset.kpi, 'Headline numbers', k.querySelector('.kpi-l').textContent));
    document.querySelectorAll('.story-panel').forEach(p => {
      const tab = p.id.replace('panel-', ''), tabLabel = document.querySelector(`#tabs [data-tab="${tab}"]`)?.childNodes[0].textContent || tab;
      p.querySelectorAll('.card[data-card]').forEach(c => tag(c, 'chart:' + c.dataset.card, 'Charts · ' + tabLabel, c.querySelector('.card-title')?.textContent));
    });
  }
  function apply() {
    ITEMS.forEach((it, k) => {
      const h = HIDDEN.has(k);
      it.el.classList.toggle('hid', h && !ADMIN.on);
      it.el.classList.toggle('hid-preview', h && ADMIN.on);
      const b = it.el.querySelector(`:scope > [data-hk-btn="${CSS.escape(k)}"]`);
      if (b) { b.textContent = h ? 'Show' : 'Hide'; b.classList.toggle('off', h); }
    });
    $('ab-count').textContent = [...HIDDEN].filter(k => ITEMS.has(k)).length;
    const dirty = [...HIDDEN].sort().join(',') !== [...BASE].sort().join(',');
    $('ab-dirty').textContent = dirty ? ' · not saved for everyone yet' : '';
    // an open tab that is now hidden → first visible tab
    if (!ADMIN.on && TM.app && HIDDEN.has('tab:' + TM.app.tab())) TM.app.firstVisibleTab();
  }
  function set(k, on) {
    on ? HIDDEN.add(k) : HIDDEN.delete(k);
    try { localStorage.setItem(STORE, JSON.stringify({ base: BASE, hidden: [...HIDDEN] })); } catch (e) {}
    apply();
  }
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-hk-btn]');
    if (!b || !ADMIN.on) return;
    e.preventDefault(); e.stopPropagation();
    set(b.dataset.hkBtn, !HIDDEN.has(b.dataset.hkBtn));
  }, true);

  function toggle() {
    if (!ADMIN.on) {
      if (!CFG.adminPin) { TM.app.showErr('Admin mode is off: set DASHBOARD_ADMIN_PIN in .env, then run npm run dashboard:config.'); return; }
      if (sessionStorage.getItem('truthmap.admin') !== '1') { askPin(); return; }
    } else { try { sessionStorage.removeItem('truthmap.admin'); } catch (e) {} }
    ADMIN.on = !ADMIN.on;
    document.body.classList.toggle('admin', ADMIN.on);
    $('admin-btn').classList.toggle('on', ADMIN.on);
    $('admin-btn').textContent = ADMIN.on ? '🔓 Admin' : '🔒 Admin';
    apply();
  }
  function askPin() { $('pin-in').value = ''; $('pin-err').textContent = ''; $('pin-dlg').classList.add('on'); setTimeout(() => $('pin-in').focus(), 0); }
  const closePin = () => $('pin-dlg').classList.remove('on');
  $('pin-form').addEventListener('submit', e => {
    e.preventDefault();
    if (String($('pin-in').value).trim() !== String(CFG.adminPin)) { $('pin-err').textContent = 'That code is not right. Try again.'; $('pin-in').select(); return; }
    closePin();
    try { sessionStorage.setItem('truthmap.admin', '1'); } catch (e) {}
    toggle();
  });
  $('pin-cancel').onclick = closePin;
  $('admin-btn').onclick = toggle;

  // ── Manage list + save for everyone ──
  const closeList = () => $('hide-dlg').classList.remove('on');
  function openList() {
    const groups = {};
    ITEMS.forEach((it, k) => (groups[it.group] ??= []).push([k, it]));
    $('hide-box').innerHTML = `<h3>Hide or show</h3><p class="dlg-sub">Ticked = hidden. Covers every tab, including ones you are not looking at.</p>
      <div class="hd-list">${Object.entries(groups).map(([g, arr]) => `<div class="hd-grp">${esc(g)}</div>` +
        arr.map(([k, it]) => `<label class="hd-it"><input type="checkbox" data-hk-chk="${esc(k)}"${HIDDEN.has(k) ? ' checked' : ''}> ${esc(it.label)} <small>${esc(k)}</small></label>`).join('')).join('')}</div>
      <div class="dlg-act"><button class="btn" id="hd-all">Show everything</button><button class="btn pri" id="hd-save">Save for everyone…</button><button class="btn" id="hd-close" style="margin-left:auto">Close</button></div>`;
    $('hd-all').onclick = () => { HIDDEN.clear(); set('__', false); openList(); };
    $('hd-save').onclick = openSave; $('hd-close').onclick = closeList;
    $('hide-dlg').classList.add('on');
  }
  $('hide-dlg').addEventListener('change', e => { const c = e.target.closest('[data-hk-chk]'); if (c) set(c.dataset.hkChk, c.checked); });
  $('hide-dlg').addEventListener('click', e => { if (e.target.id === 'hide-dlg') closeList(); });
  function openSave() {
    const line = 'DASHBOARD_ANALYTICS_HIDDEN=' + [...HIDDEN].filter(k => ITEMS.has(k)).sort().join(',');
    $('hide-box').innerHTML = `<h3>Save for everyone</h3><p class="dlg-sub">A page can't change its own settings file, so this takes one step on the computer that holds the project.</p>
      <div class="hd-env" id="hd-line">${esc(line)}</div>
      <div class="dlg-act" style="justify-content:flex-start"><button class="btn pri" id="hd-copy">Copy line</button><span id="hd-copied" class="fb-note"></span></div>
      <ol class="hd-steps"><li>In the project's <b>.env</b>, replace the <b>DASHBOARD_ANALYTICS_HIDDEN=</b> line with the copied line (add it if missing).</li>
        <li>Run <b>npm run dashboard:config</b>.</li><li>Share the updated <b>truth-map-config.js</b>. Everyone's next page load hides the same items.</li></ol>
      <div class="dlg-act"><button class="btn" id="hd-back">← Back to list</button><button class="btn" id="hd-close2" style="margin-left:auto">Close</button></div>`;
    $('hd-copy').onclick = () => (navigator.clipboard?.writeText(line) || Promise.reject()).then(() => $('hd-copied').textContent = '✓ Copied', () => $('hd-copied').textContent = 'Select the line and press Ctrl/⌘+C');
    $('hd-back').onclick = openList; $('hd-close2').onclick = closeList;
  }
  $('manage-btn').onclick = openList;
  document.addEventListener('keydown', e => { if (e.key === 'Escape') { closePin(); closeList(); } });

  function init() {
    tagAll();
    if (sessionStorage.getItem('truthmap.admin') === '1' && CFG.adminPin) toggle(); else apply();
  }
  TM.admin = { init, isHidden: k => HIDDEN.has(k), isOn: () => ADMIN.on };
})();
