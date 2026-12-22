/* ===== Admin portal and dashboard ===== */
var A = { pin: '', personId: '', me: null, role: '', t: null, tab: 'summary', f: {}, charts: [], map: null, flagLabels: {} };
var BRAND = '#A31F34';
var PAL = ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17', '#6a4ce2', '#ec4647'];
var STATUS_COLOR = { NEW: PAL[0], WALKIN: PAL[1], BOOKING: PAL[2] };
var CAT_COLOR = { P0: PAL[6], P1: PAL[2], P2: PAL[3], P3: '#8a94a3', P4: PAL[0] };
var STATUS_LABEL = { NEW: 'New / Dormant', WALKIN: 'Walk-in active', BOOKING: 'Booking active', ALL: 'Every CP' };

function adminStart(root) {
  var saved = {};
  try { saved = JSON.parse(sessionStorage.getItem('sampark_admin2') || '{}'); } catch (e) { }
  if (saved.pin) return adminLoad(root, saved.pin, true, saved.personId || '');
  adminLogin(root);
}

function adminLogin(root, msg) {
  var mode = 'person', who = { id: '' };
  var nameIn = h('input', { type: 'text', placeholder: 'Start typing your name', autocomplete: 'off' });
  var list = h('div', { class: 'suggest hidden' });
  var nameField = h('div', { class: 'field' }, h('label', { class: 'req' }, 'Your name'), nameIn, list);
  var pin = h('input', { type: 'password', inputmode: 'numeric', placeholder: 'PIN', autocomplete: 'off' });
  var pinLabel = h('label', { class: 'req' }, 'Your PIN (same as on the visit form)');
  var errBox = h('div', { class: msg ? 'err' : 'hidden' }, msg || '');
  var btn = h('button', { class: 'btn block' }, 'Open dashboard');
  var people = [];
  var modeChips = chipGroup([{ value: 'person', label: 'Coach / team lead' }, { value: 'admin', label: 'Admin / manager' }], {
    value: 'person', onchange: function (v) {
      mode = v || 'person'; modeChips.set(mode);
      nameField.classList.toggle('hidden', mode !== 'person');
      pinLabel.textContent = mode === 'person' ? 'Your PIN (same as on the visit form)' : 'Admin or manager PIN';
    }
  });
  nameIn.addEventListener('input', function () {
    who.id = '';
    var q = nameIn.value.trim().toLowerCase(); clear(list);
    if (q.length < 2) { list.classList.add('hidden'); return; }
    var words = q.split(/\s+/);
    var hits = people.filter(function (p) { var n = String(p.name).toLowerCase(); return words.every(function (w) { return n.indexOf(w) >= 0; }); }).slice(0, 6);
    if (!hits.length) list.appendChild(h('div', { class: 'muted' }, 'No coach or team lead with that name.'));
    hits.forEach(function (p) { list.appendChild(h('div', { onclick: function () { who.id = p.id; nameIn.value = p.name; list.classList.add('hidden'); pin.focus(); } }, h('b', {}, p.name), h('small', {}, (p.role === 'TL' ? 'Team lead' : 'Coach') + ' · ' + p.region))); });
    list.classList.remove('hidden');
  });
  var go = function () {
    if (mode === 'person' && !who.id) { errBox.className = 'err'; errBox.textContent = 'Type your name and tap it in the list.'; return; }
    btn.disabled = true;
    adminLoad(root, pin.value.trim(), false, mode === 'person' ? who.id : '').then(function () { btn.disabled = false; });
  };
  btn.addEventListener('click', go);
  pin.addEventListener('keydown', function (e) { if (e.key === 'Enter') go(); });
  clear(root);
  api({ action: 'bootstrap' }).then(function (b) {
    people = (b.people || []).filter(function (p) { return p.role === 'TL' || p.role === 'Coach'; });
    add(root, [topbar('Sampark · Dashboard', 'Channel partner outreach'), demoBanner(),
      h('div', { class: 'wrap', style: { maxWidth: '440px' } }, h('div', { class: 'card' },
        h('h2', {}, 'Open the dashboard'),
        h('div', { class: 'field' }, modeChips),
        h('div', { class: 'hint', style: { marginTop: '-6px', marginBottom: '12px' } }, 'Coaches see their region. Team leads see their own team.'),
        S.demo ? h('div', { class: 'note' }, 'Demo: coach "Virat Vandre" or team lead "Sumit Mishra" with PIN 1234. Admin PIN 1111, manager PIN 2222.') : null,
        nameField, h('div', { class: 'field' }, pinLabel, pin), errBox, btn))]);
  });
}

function adminLoad(root, pin, silent, personId) {
  personId = personId || '';
  return api({ action: 'adminData', adminPin: pin, personId: personId }).then(function (r) {
    if (!r.ok) { sessionStorage.removeItem('sampark_admin2'); adminLogin(root, silent ? null : r.error); return; }
    sessionStorage.setItem('sampark_admin2', JSON.stringify({ pin: pin, personId: personId }));
    A.pin = pin; A.personId = personId; A.me = r.me || null; A.role = r.role; A.t = r.tables; A.flagLabels = r.flagLabels || {};
    if (['summary', 'dash', 'visits', 'insights'].indexOf(A.tab) < 0 && A.role !== 'admin') A.tab = 'summary';
    A.t.Visits.forEach(function (v) {
      try { v._a = typeof v.answers === 'string' ? JSON.parse(v.answers || '{}') : (v.answers || {}); } catch (e) { v._a = {}; }
      v._flags = String(v.flags || '').split(',').map(function (x) { return x.trim(); }).filter(String);
      v._met = String(v.outcome || 'Met') === 'Met';
      v.personMobile = String(v.personMobile || '').replace(/^'/, '');
    });
    adminShell(root);
  }).catch(function (e) { clear(root); root.appendChild(h('div', { class: 'wrap' }, h('div', { class: 'err' }, 'Could not load: ' + (e.message || e)))); });
}

function settingsMap() { var m = {}; (A.t.Settings || []).forEach(function (s) { m[s.key] = s.value; }); return m; }
function regionsList() { return A.t.Regions.filter(function (r) { return truthy(r.active === '' ? 'TRUE' : r.active); }).sort(function (a, b) { return (+a.order || 0) - (+b.order || 0); }); }
function peopleById() { var m = {}; A.t.People.forEach(function (p) { m[p.id] = p; }); return m; }

/** Name block at the top of the side menu: who is logged in, their role and what they cover. */
function whoBox() {
  var regs = A.t.Regions.map(function (r) { return r.name; }).join(', ');
  var name, role, lines = [];
  if (A.role === 'admin') { name = 'Admin'; role = 'Full access'; lines.push('All regions'); }
  else if (A.role === 'viewer') { name = 'Manager'; role = 'Read only'; lines.push('All regions'); }
  else {
    name = A.me.name; role = A.role === 'coach' ? 'Coach (RSH)' : 'Team lead';
    lines.push(A.role === 'coach' ? regs : (A.me.region || regs));
    if (A.role === 'tl' && A.me.coachName) lines.push('Coach: ' + A.me.coachName);
  }
  return h('div', { class: 'who' }, h('div', { class: 'who-av' }, String(name).split(' ').map(function (w) { return w[0]; }).join('').slice(0, 2).toUpperCase()),
    h('div', { class: 'who-t' }, h('div', { class: 'who-n' }, name), h('div', { class: 'who-r' }, role), lines.map(function (l) { return h('div', { class: 'who-l' }, l); })));
}

function adminShell(root) {
  A.root = root;
  clear(root);
  var tabs = [['summary', 'Summary'], ['dash', 'Dashboard'], ['insights', 'Questionnaire insights'], ['visits', 'Visit log']];
  var setup = [['People', 'People'], ['Regions', 'Regions'], ['MicroMarkets', 'Micro markets'], ['CPs', 'CP list'], ['Projects', 'Projects'], ['Competitors', 'Competitors'], ['Questions', 'Questions'], ['Settings', 'Settings']];
  var tabBar = h('nav', { class: 'tabs side-nav' });
  function addTab(t, label, extra) {
    tabBar.appendChild(h('button', { class: 'tab' + (A.tab === t ? ' on' : '') + (extra || ''), onclick: function () { A.tab = t; adminShell(root); } }, label));
  }
  tabs.forEach(function (t) { addTab(t[0], t[1]); });
  if (A.role === 'admin') { tabBar.appendChild(h('div', { class: 'nav-label' }, 'Setup')); setup.forEach(function (t, i) { addTab(t[0], t[1], i === 0 ? ' sep' : ''); }); }
  var body = h('div', { class: 'wrap wide' });
  var side = h('aside', { class: 'side' }, whoBox(), tabBar);
  var smLink = location.href.split('#')[0].replace(/([?&])page=admin/, '$1page=sm');
  add(root, [topbar(settingsMap().eventName ? settingsMap().eventName + ' · Dashboard' : 'Sampark · Dashboard', null,
    h('div', { style: { display: 'flex', gap: '8px' } },
      h('button', { class: 'link', onclick: function () { adminLoad(root, A.pin, true, A.personId); } }, 'Refresh'),
      h('button', { class: 'link', onclick: function () { sessionStorage.removeItem('sampark_admin2'); A.f = {}; adminLogin(root); } }, 'Log out'))),
  demoBanner(), h('div', { class: 'ashell' }, side, h('main', { class: 'amain' }, body))]);
  A.charts.forEach(function (c) { try { c.destroy(); } catch (e) { } });
  A.charts = [];
  if (A.map) { try { A.map.remove(); } catch (e) { } A.map = null; }
  if (A.tab === 'summary') renderLeaderSummary(body);
  else if (A.tab === 'dash') renderDashboard(body);
  else if (A.tab === 'visits') renderVisits(body);
  else if (A.tab === 'insights') renderInsights(body);
  else renderTable(body, A.tab, root);
  void smLink;
}

/* ---------- Filters ---------- */
function filterBar(onchange, opts) {
  opts = opts || {};
  var f = A.f;
  var regs = regionsList().map(function (r) { return r.name; });
  var tls = A.t.People.filter(function (p) { return p.role === 'TL'; });
  var sms = A.t.People.filter(function (p) { return p.role === 'SM' || p.role === 'TL' || p.role === 'Coach'; });
  function sel(key, label, options) {
    var s = h('select', {}, h('option', { value: '' }, 'All'), options.map(function (o) { return h('option', { value: o[0] }, o[1]); }));
    s.value = f[key] || '';
    s.addEventListener('change', function () { f[key] = s.value; onchange(); });
    return h('label', { class: 'f' }, label, s);
  }
  function date(key, label) {
    var i = h('input', { type: 'date', value: f[key] || '' });
    i.addEventListener('change', function () { f[key] = i.value; onchange(); });
    return h('label', { class: 'f' }, label, i);
  }
  var nAct = ['from', 'to', 'region', 'tl', 'sm', 'status', 'category'].filter(function (k) { return f[k]; }).length;
  var det = h('details', { class: 'fbox' }, h('summary', {}, 'Filters' + (nAct ? ' · ' + nAct + ' on' : '')), h('div', { class: 'filters' },
    date('from', 'From'), date('to', 'To'),
    sel('region', 'Region', regs.map(function (r) { return [r, r]; })),
    sel('tl', 'Team lead', tls.filter(function (t) { return !f.region || t.region === f.region; }).map(function (t) { return [t.name, t.name]; })),
    sel('sm', 'Sourcing manager', sms.filter(function (t) { return !f.region || t.region === f.region; }).map(function (t) { return [t.id, t.name]; })),
    opts.noStatus ? null : sel('status', 'CP status', [['NEW', 'New / Dormant'], ['WALKIN', 'Walk-in active'], ['BOOKING', 'Booking active']]),
    opts.noStatus ? null : sel('category', 'Category', ['P0', 'P1', 'P2', 'P3', 'P4'].map(function (p) { return [p, p]; })),
    h('button', { class: 'btn ghost small', onclick: function () { A.f = {}; onchange(); } }, 'Clear')));
  // Folded into one "Filters" line until someone opens it; stays open while they work with it.
  if (A.filtersOpen) det.open = true;
  det.addEventListener('toggle', function () { A.filtersOpen = det.open; });
  return det;
}

function filtered(skipStatus) {
  var f = A.f;
  return A.t.Visits.filter(function (v) {
    if (f.from && v.visitDate < f.from) return false;
    if (f.to && v.visitDate > f.to) return false;
    if (f.region && v.region !== f.region) return false;
    if (f.tl && v.tlName !== f.tl) return false;
    if (f.sm && v.smId !== f.sm) return false;
    if (!skipStatus && f.status && v.status !== f.status) return false;
    if (!skipStatus && f.category && v.category !== f.category) return false;
    return true;
  });
}

/** Latest met visit per CP */
function latestByCp(vs) {
  var m = {};
  vs.forEach(function (v) { if (!v._met) return; var k = v.cpId || v.cpName; if (!m[k] || m[k].submittedAt < v.submittedAt) m[k] = v; });
  return Object.keys(m).map(function (k) { return m[k]; });
}

function countBy(arr, fn) { var m = {}; arr.forEach(function (x) { var k = fn(x); if (k === undefined || k === null || k === '') return; (Array.isArray(k) ? k : [k]).forEach(function (kk) { m[kk] = (m[kk] || 0) + 1; }); }); return m; }

function chart(canvas, cfg) {
  if (!window.Chart) { canvas.parentNode.replaceChild(h('div', { class: 'muted' }, 'Charts could not load (no internet?).'), canvas); return null; }
  Chart.defaults.font.family = getComputedStyle(document.body).fontFamily;
  Chart.defaults.color = '#5b6675';
  var c = new Chart(canvas, cfg);
  A.charts.push(c);
  return c;
}
function barOpts(extra) {
  var o = {
    responsive: true, maintainAspectRatio: false, animation: false,
    plugins: { legend: { display: false }, tooltip: { mode: 'index', intersect: false } },
    scales: { x: { grid: { display: false } }, y: { beginAtZero: true, grid: { color: '#eef1f4' }, ticks: { precision: 0 } } },
    datasets: { bar: { borderRadius: 4, borderSkipped: 'start', maxBarThickness: 36 } }
  };
  return Object.assign(o, extra || {});
}
function card(title, sub, content, cls) {
  return h('div', { class: 'card ' + (cls || '') }, h('h3', {}, title), sub ? h('div', { class: 'hint', style: { marginTop: '-4px', marginBottom: '10px' } }, sub) : null, content);
}
function canvasBox(tall) { var c = h('canvas'); return { box: h('div', { class: 'chartbox' + (tall ? ' tall' : '') }, c), c: c }; }

/* ---------- Dashboard ---------- */
function renderDashboard(body) {
  clear(body);
  body.appendChild(filterBar(function () { renderDashboard(body); }));
  var vs = filtered();
  var met = vs.filter(function (v) { return v._met; });
  var cps = latestByCp(vs);
  var regs = regionsList();
  var planned = regs.filter(function (r) { return !A.f.region || r.name === A.f.region; }).reduce(function (s, r) { return s + (Number(r.partnersPlanned) || 0); }, 0);
  if (A.role === 'tl') planned = Number(A.me.target) || 0;
  var today = todayStr();
  var flagged = vs.filter(function (v) { return v._flags.some(function (f) { return f !== 'NOT_MET'; }); });
  // Who sees which follow-ups: admin/manager = due today or overdue; TL = overdue only; coach = only those the TL also let slide (overdue by escalateDays or more).
  var escDays = Number(settingsMap().escalateDays) || 3;
  var dueCut = A.role === 'coach' ? addDays(today, -escDays) : A.role === 'tl' ? addDays(today, -1) : today;
  var due = cps.filter(function (v) { return v.followUpDate && v.followUpDate <= dueCut && !v.followUpDone; });
  var dueLabel = A.role === 'coach' ? ['Follow-ups for attention', 'pending more than ' + escDays + ' days'] : A.role === 'tl' ? ['Follow-ups pending', 'past their date in your team'] : ['Follow-ups due', 'today or overdue'];
  var newCps = met.filter(function (v) { return truthy(v.isNewCp); });

  body.appendChild(h('div', { class: 'kpis' },
    kpi(met.length, 'Visits completed', vs.length - met.length ? (vs.length - met.length) + ' more where CP was not met' : ''),
    kpi(cps.length, 'Unique CPs met', planned ? Math.round(cps.length * 100 / planned) + '% of ' + planned + ' planned' : ''),
    kpi(met.filter(function (v) { return v.visitDate === today; }).length, 'Visits today', fmtDate(today)),
    kpi(newCps.length, 'New CPs found', 'not in the uploaded list'),
    kpi(flagged.length, 'Visits needing review', 'a photo or location check to look at'),
    kpi(due.length, dueLabel[0], dueLabel[1])));

  body.appendChild(h('div', { style: { textAlign: 'right', margin: '-4px 0 10px' } }, h('button', { class: 'btn ghost small', onclick: function () { A.tab = 'visits'; adminShell(A.root); } }, 'See all visits →')));
  var grid = h('div', { class: 'dgrid' });
  body.appendChild(grid);

  // Region progress table
  var byRegion = {};
  regs.forEach(function (r) { byRegion[r.name] = { r: r, cps: {}, visits: 0, today: 0 }; });
  met.forEach(function (v) {
    var b = byRegion[v.region] || (byRegion[v.region] = { r: { name: v.region, partnersPlanned: 0 }, cps: {}, visits: 0, today: 0 });
    b.cps[v.cpId || v.cpName] = 1; b.visits++; if (v.visitDate === today) b.today++;
  });
  var rt = h('table', { class: 't' }, h('thead', {}, h('tr', {}, h('th', {}, 'Region'), h('th', { class: 'n' }, 'CPs met / planned'), h('th', {}, 'Coverage'))));
  var tb = h('tbody');
  Object.keys(byRegion).forEach(function (k) {
    var b = byRegion[k]; if (A.f.region && k !== A.f.region) return;
    var n = Object.keys(b.cps).length, p = Number(b.r.partnersPlanned) || 0, pct = p ? Math.round(n * 100 / p) : 0;
    tb.appendChild(h('tr', {}, h('td', {}, k), h('td', { class: 'n' }, n + ' / ' + p),
      h('td', {}, h('div', { style: { display: 'flex', alignItems: 'center', gap: '8px' } }, h('div', { class: 'bar', style: { flex: '1' } }, h('i', { style: { width: Math.min(100, pct) + '%' } })), h('span', { class: 'muted', style: { fontSize: '12px', width: '36px' } }, pct + '%')))));
  });
  rt.appendChild(tb);
  if (A.role !== 'tl') grid.appendChild(card('Region-wise visits', 'Unique CPs met against partners planned per region. Visit counts are in the SM table.', h('div', { class: 'tscroll' }, rt)));

  // Daily outreach
  var days = {};
  vs.forEach(function (v) { days[v.visitDate] = days[v.visitDate] || { met: 0, notMet: 0 }; days[v.visitDate][v._met ? 'met' : 'notMet']++; });
  var s = settingsMap();
  var start = A.f.from || s.eventStart || '', end = A.f.to || s.eventEnd || '';
  var keys = Object.keys(days).sort();
  if (start && end && start <= end) { keys = []; for (var d = start; d <= end && keys.length < 120; d = addDays(d, 1)) keys.push(d); }
  var active = A.t.People.filter(function (p) { return p.role === 'SM' && truthy(p.active === '' ? 'TRUE' : p.active) && (!A.f.region || p.region === A.f.region) && (!A.f.tl || (peopleById()[p.reportsTo] || {}).name === A.f.tl) && (!A.f.sm || p.id === A.f.sm); });
  var targetMap = {}; regs.forEach(function (r) { targetMap[r.name] = Number(r.dailyTarget) || 0; });
  var dailyPlan = active.reduce(function (t, p) { return t + (targetMap[p.region] || 0); }, 0);
  var dc = canvasBox();
  grid.appendChild(card('Daily outreach', 'Dashed line: daily plan of ' + dailyPlan + ' visits', [dc.box, h('div', { class: 'legend' }, h('span', {}, h('i', { style: { background: BRAND } }), 'CP met'), h('span', {}, h('i', { style: { background: '#c3ccd7' } }), 'CP not met'), h('span', {}, h('i', { style: { background: '#1E1A1C', height: '2px' } }), 'Daily plan'))]));
  chart(dc.c, {
    type: 'bar',
    data: {
      labels: keys.map(fmtDate), datasets: [
        { label: 'CP met', data: keys.map(function (k) { return (days[k] || {}).met || 0; }), backgroundColor: BRAND, stack: 's' },
        { label: 'CP not met', data: keys.map(function (k) { return (days[k] || {}).notMet || 0; }), backgroundColor: '#c3ccd7', stack: 's' },
        { label: 'Daily plan', type: 'line', data: keys.map(function () { return dailyPlan; }), borderColor: '#1E1A1C', borderWidth: 2, borderDash: [6, 4], pointRadius: 0 }
      ]
    },
    options: barOpts({ scales: { x: { stacked: true, grid: { display: false } }, y: { stacked: true, beginAtZero: true, grid: { color: '#eef1f4' }, ticks: { precision: 0 } } } })
  });

  // Status x category grid
  var cats = ['P0', 'P1', 'P2', 'P3', 'P4'], sts = ['NEW', 'WALKIN', 'BOOKING'];
  var grid2 = {}; var maxc = 1;
  cps.forEach(function (v) { var k = v.status + '|' + v.category; grid2[k] = (grid2[k] || 0) + 1; maxc = Math.max(maxc, grid2[k]); });
  var ht = h('table', { class: 't heat' }, h('thead', {}, h('tr', {}, h('th', {}, ''), cats.map(function (c) { return h('th', { class: 'n', style: { textAlign: 'center' } }, c); }), h('th', { class: 'n' }, 'Total'))));
  var hb = h('tbody');
  sts.forEach(function (st) {
    var tot = 0;
    hb.appendChild(h('tr', {}, h('td', {}, STATUS_LABEL[st]), cats.map(function (c) {
      var n = grid2[st + '|' + c] || 0; tot += n;
      var a = n / maxc;
      return h('td', { class: 'c', style: { background: 'rgba(163,31,52,' + (0.06 + a * 0.7).toFixed(2) + ')', color: a > 0.55 ? '#fff' : 'var(--ink)' } }, n);
    }), h('td', { class: 'n' }, String(tot))));
  });
  ht.appendChild(hb);
  grid.appendChild(card('CP status × category', 'Unique CPs, latest visit. P2 needs incentives, P4 needs training (deck slide 11).', ht));

  // Category by region
  var cr = canvasBox();
  var regNames = regs.map(function (r) { return r.name; }).filter(function (r) { return !A.f.region || r === A.f.region; });
  grid.appendChild(card('CP category by region', 'Unique CPs met', [cr.box, h('div', { class: 'legend' }, cats.map(function (c) { return h('span', {}, h('i', { style: { background: CAT_COLOR[c] } }), c); }))]));
  chart(cr.c, {
    type: 'bar',
    data: { labels: regNames, datasets: cats.map(function (c) { return { label: c, data: regNames.map(function (r) { return cps.filter(function (v) { return v.region === r && v.category === c; }).length; }), backgroundColor: CAT_COLOR[c], stack: 'a', borderColor: '#fff', borderWidth: { top: 2 } }; }) },
    options: barOpts({ scales: { x: { stacked: true, grid: { display: false } }, y: { stacked: true, beginAtZero: true, grid: { color: '#eef1f4' }, ticks: { precision: 0 } } } })
  });

  // Interest by location
  var il = countBy(met.filter(function (v) { return v.interested && v.interested !== 'No'; }), function (v) { return String(v.interestedLocations || '').split(';').map(function (x) { return x.trim(); }).filter(String); });
  var intr = countBy(met, function (v) { return v.interested; });
  var ic = canvasBox();
  grid.appendChild(card('Where CPs want to work with ASL', 'Interested: Yes ' + (intr.Yes || 0) + ' · Maybe ' + (intr.Maybe || 0) + ' · No ' + (intr.No || 0), ic.box));
  var ilk = Object.keys(il).sort(function (a, b) { return il[b] - il[a]; });
  chart(ic.c, { type: 'bar', data: { labels: ilk, datasets: [{ label: 'CPs', data: ilk.map(function (k) { return il[k]; }), backgroundColor: PAL[2] }] }, options: barOpts({ indexAxis: 'y', scales: { x: { beginAtZero: true, ticks: { precision: 0 }, grid: { color: '#eef1f4' } }, y: { grid: { display: false } } } }) });

  var lateDays = function (d) { return Math.round((new Date(today) - new Date(d)) / 86400000); };
  // Follow-ups: summary tiles first, table on demand
  var fuBuckets = [
    { k: 'today', l: 'Due today', f: function (v) { return lateDays(v.followUpDate) === 0; } },
    { k: 'l1', l: '1 to 2 days past date', f: function (v) { var n = lateDays(v.followUpDate); return n >= 1 && n <= 2; } },
    { k: 'l3', l: '3 to 7 days past date', f: function (v) { var n = lateDays(v.followUpDate); return n >= 3 && n <= 7; }, warn: 1 },
    { k: 'l8', l: 'Over a week past date', f: function (v) { return lateDays(v.followUpDate) > 7; }, warn: 1 }
  ].filter(function (b) { return due.some(b.f); });
  function fuTable(rows) {
    return h('div', { class: 'tscroll', style: { maxHeight: '340px' } }, h('table', { class: 't' },
      h('thead', {}, h('tr', {}, h('th', {}, 'Due'), h('th', {}, 'CP'), h('th', {}, 'SM'), A.role !== 'tl' ? h('th', {}, 'TL') : null, h('th', {}, 'Contact'))),
      h('tbody', {}, rows.slice().sort(function (a, b) { return a.followUpDate < b.followUpDate ? -1 : 1; }).map(function (v) {
        var late = lateDays(v.followUpDate);
        return h('tr', {}, h('td', {}, fmtDate(v.followUpDate), late > 0 ? h('span', { class: 'badge warn', style: { marginLeft: '6px' } }, late + 'd past date') : null), h('td', {}, cpLink(v)), h('td', {}, v.smName), A.role !== 'tl' ? h('td', {}, v.tlName || '') : null, h('td', {}, v.personName + ' ' + (v.personMobile || '')));
      }))));
  }
  grid.appendChild(drillCard((A.role === 'coach' ? 'Follow-up calls for attention (' : A.role === 'tl' ? 'Follow-up calls pending (' : 'Follow-up calls due (') + due.length + ')',
    A.role === 'coach' ? 'Follow-ups pending for more than ' + escDays + ' days. Tap a tile or a name to see the calls.'
      : A.role === 'tl' ? 'Your team\'s follow-ups past their date. After ' + escDays + ' days they are also shared with the coach. Tap a tile or a name to see the calls.'
      : 'Follow-up date reached and not yet done. Tap a tile or a name to see the calls.',
    due.length ? fuBuckets.map(function (b) { return { v: due.filter(b.f).length, l: b.l, warn: b.warn, rows: due.filter(b.f) }; }) : [],
    topBy(due, A.role === 'coach' ? 'tlName' : 'smName'), fuTable, due, 'All follow-ups are on time.'));

  // Follow-up remarks
  var doneFu = vs.filter(function (v) { return v.followUpRemark; }).sort(function (a, b) { return String(b.followUpLastAt || b.followUpDone).localeCompare(String(a.followUpLastAt || a.followUpDone)); });
  var wk = addDays(today, -6);
  function remTable(rows) {
    return h('div', { class: 'tscroll', style: { maxHeight: '340px' } }, h('table', { class: 't' },
      h('thead', {}, h('tr', {}, h('th', {}, 'Last call'), h('th', {}, 'CP'), h('th', {}, 'SM'), h('th', {}, 'Latest remark'), h('th', {}, 'Calls'), h('th', {}, 'Status'))),
      h('tbody', {}, rows.slice(0, 300).map(function (v) {
        var last = String(v.followUpRemark).split('\n')[0].replace(/^\d{4}-\d{2}-\d{2}: /, '').replace(/ \(next [^)]*\)$/, '');
        var open = !v.followUpDone;
        return h('tr', {}, h('td', {}, fmtDate(v.followUpLastAt || v.followUpDone)), h('td', {}, cpLink(v)), h('td', {}, v.smName), h('td', {}, last), h('td', { class: 'n' }, String(v.followUpCount || 1)),
          h('td', {}, open ? h('span', { class: 'badge' }, 'Next ' + fmtDate(v._met ? v.followUpDate : (v.rescheduleDate || v.followUpDate))) : 'Closed'));
      }))));
  }
  var remRe = doneFu.filter(function (v) { return !v.followUpDone; }), remClosed = doneFu.filter(function (v) { return v.followUpDone; });
  var remWeek = doneFu.filter(function (v) { return String(v.followUpLastAt || v.followUpDone) >= wk; });
  if (A.role !== 'coach') grid.appendChild(drillCard('Follow-up remarks (' + doneFu.length + ')', 'Calls the SMs logged with a remark. Tap a tile or a name to read the remarks.',
    doneFu.length ? [{ v: remWeek.length, l: 'Calls in the last 7 days', rows: remWeek }, { v: remClosed.length, l: 'Closed', rows: remClosed }, { v: remRe.length, l: 'CP gave a new date', rows: remRe }] : [],
    topBy(doneFu, 'smName'), remTable, doneFu, 'No follow-up remarks yet.'));

  // Questionnaire pending
  var metKeys = {}; vs.forEach(function (v) { if (v._met) metKeys[v.cpId || v.cpName] = 1; });
  var lastNm = {}; vs.forEach(function (v) { var k = v.cpId || v.cpName; if (v._met || metKeys[k]) return; if (!lastNm[k] || lastNm[k].submittedAt < v.submittedAt) lastNm[k] = v; });
  var pending = Object.keys(lastNm).map(function (k) { return lastNm[k]; });
  function pendTable(rows) {
    return h('div', { class: 'tscroll', style: { maxHeight: '340px' } }, h('table', { class: 't' },
      h('thead', {}, h('tr', {}, h('th', {}, 'CP'), h('th', {}, 'SM'), h('th', {}, 'Last outcome'), h('th', {}, 'Revisit'))),
      h('tbody', {}, rows.map(function (v) { return h('tr', {}, h('td', {}, cpLink(v)), h('td', {}, v.smName), h('td', {}, v.outcome + (v.notMetReason ? ': ' + v.notMetReason : '')), h('td', {}, v.rescheduleDate ? fmtDate(v.rescheduleDate) : '')); }))));
  }
  var pDated = pending.filter(function (v) { return v.rescheduleDate && !v.followUpDone; }), pLate = pDated.filter(function (v) { return v.rescheduleDate < today; }), pNoDate = pending.filter(function (v) { return !v.rescheduleDate || v.followUpDone; });
  grid.appendChild(drillCard('Questionnaire pending (' + pending.length + ')', 'CPs visited but never met, so the questionnaire is not filled. It is asked in full on the revisit. Tap to see the CPs.',
    pending.length ? [{ v: pDated.length, l: 'Revisit planned', rows: pDated }, { v: pLate.length, l: 'Revisit date passed', warn: 1, rows: pLate }, { v: pNoDate.length, l: 'No revisit date', warn: 1, rows: pNoDate }] : [],
    topBy(pending, 'smName'), pendTable, pending, 'None. Every visited CP has been met.'));

  // Visit quality: only the checks that are failing
  var fl = countBy(vs, function (v) { return v._flags; });
  var failing = Object.keys(A.flagLabels).filter(function (k) { return fl[k]; });
  function qTable(rows) {
    return h('div', { class: 'tscroll', style: { maxHeight: '340px' } }, h('table', { class: 't' },
      h('thead', {}, h('tr', {}, h('th', {}, 'Submitted'), h('th', {}, 'CP'), h('th', {}, 'SM'), h('th', {}, 'Checks'), h('th', {}, ''))),
      h('tbody', {}, rows.slice().sort(function (a, b) { return a.submittedAt < b.submittedAt ? 1 : -1; }).slice(0, 300).map(function (v) {
        return h('tr', {}, h('td', {}, fmtDateTime(v.submittedAt)), h('td', {}, cpLink(v)), h('td', {}, v.smName), h('td', {}, v._flags.map(function (f) { return A.flagLabels[f] || f; }).join('; ')),
          h('td', {}, h('button', { class: 'btn ghost small', onclick: function () { visitModal(v); } }, 'Open')));
      }))));
  }
  grid.appendChild(drillCard('Visit quality checks', failing.length ? 'Only the checks that need a look. Tap one to see those visits.' : '',
    failing.map(function (k) { var rows = vs.filter(function (v) { return v._flags.indexOf(k) >= 0; }); return { v: rows.length, l: A.flagLabels[k], warn: k !== 'NOT_MET', rows: rows }; }),
    null, qTable, null, 'All checks passed. Nothing to review.'));

  // People-wise: coach / TL / SM, FTD or LTD, drill down
  grid.insertBefore(teamCard(vs), grid.firstChild);
  var opc = opportunityCard(cps); opc.classList.add('span2'); grid.insertBefore(opc, grid.children[1]);
  // Action cards first, charts after
  Array.prototype.slice.call(grid.children).forEach(function (c) {
    var t = (c.querySelector('h3') || {}).textContent || '';
    if (/^(Region-wise visits|Daily outreach|CP status × category|CP category by region|Where CPs want to work)/.test(t)) grid.appendChild(c);
  });
}

/** A card that shows a summary (tiles + top names) and opens the detail table only when asked. */
function drillCard(title, sub, tilesArr, top, tableFn, allRows, emptyText) {
  var detail = h('div', { class: 'drill hidden' });
  var openKey = null;
  function show(key, label, rows) {
    if (openKey === key) { openKey = null; detail.classList.add('hidden'); clear(detail); paintOn(); return; }
    openKey = key; clear(detail); detail.classList.remove('hidden');
    add(detail, [h('div', { class: 'drill-head' }, h('b', {}, label + ' · ' + rows.length), h('button', { class: 'link', onclick: function () { show(key); } }, 'Hide')), tableFn(rows)]);
    paintOn();
  }
  var btns = [];
  function paintOn() { btns.forEach(function (b) { b.el.classList.toggle('on', b.key === openKey); }); }
  var tileBox = tilesArr && tilesArr.length ? h('div', { class: 'stiles' }, tilesArr.map(function (t, i) {
    var el = h('button', { type: 'button', class: 'stile' + (t.warn && t.v ? ' warn' : ''), onclick: function () { if (t.v) show('t' + i, t.l, t.rows); } }, h('div', { class: 'v' }, String(t.v)), h('div', { class: 'l' }, t.l), t.hint ? h('div', { class: 's' }, t.hint) : null);
    btns.push({ key: 't' + i, el: el });
    return el;
  })) : h('div', { class: 'muted' }, emptyText || 'Nothing here.');
  var topBox = top && top.length ? h('div', { class: 'topnames' }, h('span', { class: 'hint' }, 'Most: '), top.map(function (t, i) {
    var el = h('button', { type: 'button', class: 'chip small', onclick: function () { show('n' + i, t.name, t.rows); } }, t.name + ' · ' + t.rows.length);
    btns.push({ key: 'n' + i, el: el });
    return el;
  })) : null;
  var all = allRows && allRows.length ? h('button', { class: 'btn ghost small', style: { marginTop: '10px' }, onclick: function () { show('all', 'All', allRows); } }, 'See all ' + allRows.length) : null;
  return card(title, sub, [tileBox, topBox, all, detail]);
}
function topBy(rows, key, n) {
  var m = {};
  rows.forEach(function (v) { var k = v[key] || '(none)'; (m[k] = m[k] || []).push(v); });
  return Object.keys(m).map(function (k) { return { name: k, rows: m[k] }; }).sort(function (a, b) { return b.rows.length - a.rows.length; }).slice(0, n || 5);
}

/** Coach-wise, TL-wise and SM-wise visits, FTD or LTD. Click a row to go one level down. */
function teamCard(vs) {
  var levels = A.role === 'tl' ? ['SM'] : A.role === 'coach' ? ['TL', 'SM'] : ['Coach', 'TL', 'SM'];
  var st = A.teamView || (A.teamView = { level: levels[0], period: 'LTD', parent: null });
  if (levels.indexOf(st.level) < 0) { st.level = levels[0]; st.parent = null; }
  var box = h('div');
  var byId = peopleById();
  var regT = {}; regionsList().forEach(function (r) { regT[r.name] = Number(r.dailyTarget) || 0; });
  function smsUnder(p) {
    var out = [];
    (function walk(id) { A.t.People.forEach(function (x) { if (x.reportsTo === id) { if (x.role === 'SM') out.push(x.id); walk(x.id); } }); })(p.id);
    if (p.role === 'Coach') A.t.People.forEach(function (x) { if (x.role === 'SM' && x.region === p.region && out.indexOf(x.id) < 0) out.push(x.id); });
    out.push(p.id);
    return out;
  }
  function paint() {
    clear(box);
    var today = todayStr();
    var pv = st.period === 'FTD' ? vs.filter(function (v) { return v.visitDate === today; }) : vs;
    var people = A.t.People.filter(function (p) { return p.role === st.level && truthy(p.active === '' ? 'TRUE' : p.active); });
    if (st.parent) people = people.filter(function (p) { return smsUnder(st.parent).indexOf(p.id) >= 0 || p.reportsTo === st.parent.id; });
    if (A.f.region) people = people.filter(function (p) { return p.region === A.f.region; });
    var rows = people.map(function (p) {
      var ids = p.role === 'SM' ? [p.id] : smsUnder(p);
      var mine = pv.filter(function (v) { return ids.indexOf(v.smId) >= 0; });
      var met = mine.filter(function (v) { return v._met; });
      var latest = latestByCp(mine);
      var smCount = p.role === 'SM' ? 1 : ids.length - 1;
      var target = st.period === 'FTD' ? (regT[p.region] || 0) * smCount : 0;
      return { p: p, name: p.name, region: p.region, parent: (byId[p.reportsTo] || {}).name || '', sms: smCount, visits: met.length, cps: latest.length, notMet: mine.length - met.length,
        walkin: latest.filter(function (v) { return v.status === 'WALKIN'; }).length, booking: latest.filter(function (v) { return v.status === 'BOOKING'; }).length,
        big: latest.filter(function (v) { return v.category === 'P0' || v.category === 'P1'; }).length,
        flags: mine.filter(function (v) { return v._flags.some(function (f) { return f !== 'NOT_MET'; }); }).length, target: target };
    });
    var head = h('div', { class: 'teambar' },
      h('div', { class: 'chips' }, levels.map(function (l) { return h('button', { type: 'button', class: 'chip' + (st.level === l ? ' on' : ''), onclick: function () { st.level = l; st.parent = null; paint(); } }, l === 'Coach' ? 'Coach (RSH)' : l + '-wise'); })),
      h('div', { class: 'chips' }, ['FTD', 'LTD'].map(function (p) { return h('button', { type: 'button', class: 'chip' + (st.period === p ? ' on' : ''), onclick: function () { st.period = p; paint(); } }, p === 'FTD' ? 'FTD (today)' : 'LTD (till date)'); })));
    add(box, head);
    if (st.parent) add(box, h('div', { class: 'drill-head' }, h('span', {}, 'Under ' + st.parent.name), h('button', { class: 'link', onclick: function () { st.level = levels[Math.max(0, levels.indexOf(st.level) - 1)]; st.parent = null; paint(); } }, '← Back')));
    var next = levels[levels.indexOf(st.level) + 1];
    var cols = [{ k: 'name', l: st.level === 'Coach' ? 'Coach (RSH)' : st.level, f: function (r) { return next ? h('button', { class: 'link', onclick: function () { st.parent = r.p; st.level = next; paint(); } }, r.name + ' ›') : r.name; } },
      { k: 'region', l: 'Region' }];
    if (st.level === 'SM') cols.push({ k: 'parent', l: 'TL' });
    if (st.level !== 'SM') cols.push({ k: 'sms', l: 'SMs', n: 1 });
    cols = cols.concat([
      { k: 'visits', l: st.period === 'FTD' ? 'Visits today' : 'Visits', n: 1, f: function (r) { return r.target ? h('span', { class: 'badge ' + (r.visits >= r.target ? 'good' : 'warn') }, r.visits + ' / ' + r.target) : String(r.visits); } },
      { k: 'cps', l: 'CPs met', n: 1 }, { k: 'walkin', l: 'Walk-in active', n: 1 }, { k: 'booking', l: 'Booking active', n: 1 },
      { k: 'notMet', l: 'Not met', n: 1 }, { k: 'flags', l: 'Needs review', n: 1, f: function (r) { return r.flags ? h('span', { class: 'badge warn' }, String(r.flags)) : '0'; } }]);
    var allIds = {}; rows.forEach(function (r) { (r.p.role === 'SM' ? [r.p.id] : smsUnder(r.p)).forEach(function (i) { allIds[i] = 1; }); });
    var allV = pv.filter(function (v) { return allIds[v.smId]; });
    var tot = { visits: allV.filter(function (v) { return v._met; }).length, cps: latestByCp(allV).length };
    add(box, h('div', { class: 'hint', style: { margin: '6px 0' } }, rows.length + ' ' + (st.level === 'Coach' ? 'coaches' : st.level + 's') + ' · ' + tot.visits + ' visits · ' + tot.cps + ' unique CPs met (a CP met by two people counts once here)' + (next ? ' · tap a name to see their ' + (next === 'TL' ? 'TLs' : 'SMs') : '')));
    add(box, rows.length ? sortableTable(cols, rows, 'visits') : h('div', { class: 'muted' }, 'No one here.'));
  }
  paint();
  return card('Visits by team', 'FTD = today, LTD = since the event started. Start with the summary row and tap a name to go deeper.', box, 'span2');
}

function kpi(v, l, s) { return h('div', { class: 'kpi' }, h('div', { class: 'v' }, String(v)), h('div', { class: 'l' }, l), s ? h('div', { class: 's' }, s) : null); }

function smStats(vs) {
  var people = A.t.People.filter(function (p) { return p.role === 'SM' || vs.some(function (v) { return v.smId === p.id; }); });
  var regT = {}; regionsList().forEach(function (r) { regT[r.name] = Number(r.dailyTarget) || 0; });
  var byId = peopleById();
  return people.filter(function (p) {
    if (A.f.region && p.region !== A.f.region) return false;
    if (A.f.sm && p.id !== A.f.sm) return false;
    if (A.f.tl && (byId[p.reportsTo] || {}).name !== A.f.tl && p.name !== A.f.tl) return false;
    return true;
  }).map(function (p) {
    var mine = vs.filter(function (v) { return v.smId === p.id; });
    var met = mine.filter(function (v) { return v._met; });
    var latest = latestByCp(mine);
    var days = {}; met.forEach(function (v) { days[v.visitDate] = 1; });
    var nd = Object.keys(days).length;
    return {
      id: p.id, name: p.name, region: p.region, tl: (byId[p.reportsTo] || {}).name || '', visits: met.length, cps: latest.length,
      today: met.filter(function (v) { return v.visitDate === todayStr(); }).length,
      avg: nd ? +(met.length / nd).toFixed(1) : 0, target: regT[p.region] || 0,
      walkin: latest.filter(function (v) { return v.status === 'WALKIN'; }).length,
      booking: latest.filter(function (v) { return v.status === 'BOOKING'; }).length,
      newCps: met.filter(function (v) { return truthy(v.isNewCp); }).length,
      flags: mine.filter(function (v) { return v._flags.some(function (f) { return f !== 'NOT_MET'; }); }).length,
      notMet: mine.length - met.length
    };
  });
}

function sortableTable(cols, rows, initialKey) {
  var key = initialKey || cols[0].k, dir = -1;
  var wrap = h('div', { class: 'tscroll' });
  function paint() {
    rows.sort(function (a, b) { var x = a[key], y = b[key]; if (typeof x === 'number' && typeof y === 'number') return (x - y) * dir; return String(x).localeCompare(String(y)) * dir; });
    clear(wrap).appendChild(h('table', { class: 't' },
      h('thead', {}, h('tr', {}, cols.map(function (c) { return h('th', { class: c.n ? 'n' : '', onclick: function () { if (key === c.k) dir = -dir; else { key = c.k; dir = c.n ? -1 : 1; } paint(); } }, c.l + (key === c.k ? (dir < 0 ? ' ↓' : ' ↑') : '')); }))),
      h('tbody', {}, rows.map(function (r, i) { return h('tr', {}, cols.map(function (c) { return h('td', { class: c.n ? 'n' : '' }, c.f ? c.f(r, i) : String(r[c.k] === undefined ? '' : r[c.k])); })); }))));
  }
  paint();
  return wrap;
}

function smTable(vs) {
  var rows = smStats(vs);
  return sortableTable([
    { k: 'name', l: 'SM' }, { k: 'region', l: 'Region' }, { k: 'tl', l: 'Team lead' },
    { k: 'visits', l: 'Visits', n: 1 }, { k: 'cps', l: 'Unique CPs', n: 1 }, { k: 'today', l: 'Today', n: 1 },
    { k: 'avg', l: 'Visits per day / target', n: 1, f: function (r) { var c = r.target && r.avg < r.target ? 'warn' : 'good'; return h('span', { class: 'badge ' + (r.visits ? c : '') }, r.avg + (r.target ? ' / ' + r.target : '')); } },
    { k: 'walkin', l: 'Walk-in active', n: 1 }, { k: 'booking', l: 'Booking active', n: 1 }, { k: 'newCps', l: 'New CPs', n: 1 },
    { k: 'notMet', l: 'Not met', n: 1 }, { k: 'flags', l: 'Needs review', n: 1, f: function (r) { return r.flags ? h('span', { class: 'badge warn' }, String(r.flags)) : '0'; } }
  ], rows, 'visits');
}

function tlTable(vs) {
  var byId = peopleById();
  var tls = A.t.People.filter(function (p) { return p.role === 'TL' && (!A.f.region || p.region === A.f.region); });
  var rows = tls.map(function (t) {
    var smIds = A.t.People.filter(function (p) { return p.reportsTo === t.id; }).map(function (p) { return p.id; });
    var mine = vs.filter(function (v) { return smIds.indexOf(v.smId) >= 0 || v.smId === t.id; });
    var cps = latestByCp(mine).length;
    var target = Number(t.target) || 0;
    return { name: t.name, region: t.region, coach: (byId[t.reportsTo] || {}).name || '', sms: smIds.length, visits: mine.filter(function (v) { return v._met; }).length, cps: cps, target: target, pct: target ? Math.round(cps * 100 / target) : 0 };
  });
  return sortableTable([
    { k: 'name', l: 'Team lead' }, { k: 'region', l: 'Region' },
    { k: 'cps', l: 'CPs met / target', n: 1, f: function (r) { return r.cps + ' / ' + (r.target || '-'); } },
    { k: 'pct', l: 'Done', f: function (r) { return h('div', { style: { display: 'flex', alignItems: 'center', gap: '6px' } }, h('div', { class: 'bar', style: { flex: '1' } }, h('i', { style: { width: Math.min(100, r.pct) + '%' } })), h('span', { class: 'muted', style: { fontSize: '12px' } }, r.pct + '%')); } }
  ], rows, 'pct');
}


/* ---------- Visits ---------- */
function renderVisits(body) {
  clear(body);
  body.appendChild(filterBar(function () { renderVisits(body); }));
  var vs = filtered().slice().sort(function (a, b) { return a.submittedAt < b.submittedAt ? 1 : -1; });
  var q = h('input', { type: 'text', placeholder: 'Search CP, SM, person, mobile…', value: A.f.q || '' });
  var flagSel = h('select', { style: { width: 'auto', minHeight: '36px' } }, h('option', { value: '' }, 'Any flag'), Object.keys(A.flagLabels).map(function (k) { return h('option', { value: k }, A.flagLabels[k]); }));
  flagSel.value = A.f.flag || '';
  var holder = h('div');
  function paint() {
    var s = samparkNorm(q.value);
    var rows = vs.filter(function (v) {
      if (flagSel.value && v._flags.indexOf(flagSel.value) < 0) return false;
      if (!s) return true;
      return samparkNorm([v.cpName, v.smName, v.personName, v.personMobile, v.rera, v.microMarket, v.tlName].join(' ')).indexOf(s) >= 0;
    });
    clear(holder).appendChild(h('div', { class: 'hint', style: { marginBottom: '6px' } }, rows.length + ' visits'));
    var t = h('table', { class: 't' }, h('thead', {}, h('tr', {}, ['Date', 'SM', 'Region', 'CP', 'Met with', 'Status', 'Category', 'Checks', 'Photo', 'Location'].map(function (x) { return h('th', {}, x); }))));
    var tb = h('tbody');
    rows.slice(0, 500).forEach(function (v) {
      tb.appendChild(h('tr', { class: 'click', onclick: function () { visitModal(v); } },
        h('td', {}, fmtDateTime(v.submittedAt)), h('td', {}, v.smName), h('td', {}, v.region),
        h('td', {}, h('b', {}, cpLink(v)), truthy(v.isNewCp) ? h('span', { class: 'badge', style: { marginLeft: '6px' } }, 'new') : null),
        h('td', {}, v._met ? v.metWith : h('span', { class: 'badge' }, v.outcome)), h('td', {}, STATUS_LABEL[v.status] || ''), h('td', {}, v.category || ''),
        h('td', {}, v._flags.filter(function (f) { return f !== 'NOT_MET'; }).map(function (f) { return h('span', { class: 'badge warn', style: { marginRight: '4px' } }, A.flagLabels[f] || f); })),
        h('td', {}, v.photoUrl ? h('a', { href: v.photoUrl, target: '_blank', onclick: function (e) { e.stopPropagation(); } }, 'Open') : ''),
        h('td', {}, v.photoLat ? h('a', { href: gmapUrl(v.photoLat, v.photoLng), target: '_blank', onclick: function (e) { e.stopPropagation(); } }, 'Google Maps') : '')));
    });
    t.appendChild(tb);
    holder.appendChild(h('div', { class: 'tscroll', style: { maxHeight: '640px' } }, t));
    if (rows.length > 500) holder.appendChild(h('div', { class: 'hint' }, 'Showing the latest 500. Narrow the filters or export to see all.'));
    holder._rows = rows;
  }
  q.addEventListener('input', function () { A.f.q = q.value; paint(); });
  flagSel.addEventListener('change', function () { A.f.flag = flagSel.value; paint(); });
  body.appendChild(h('div', { class: 'card' },
    h('div', { class: 'toolbar' }, q, flagSel, h('div', { class: 'grow' }),
      h('button', { class: 'btn small', onclick: function () { exportVisits(holder._rows); } }, 'Export to Excel (CSV)')),
    holder));
  paint();
}

function qText(id) { var q = A.t.Questions.filter(function (x) { return x.id === id; })[0]; return q ? q.text : id; }
function answerStr(a) { return Array.isArray(a) ? a.join('; ') : String(a === undefined ? '' : a); }

function visitModal(v) {
  var rows = [
    ['Submitted', fmtDateTime(v.submittedAt)], ['SM', v.smName + ' (' + v.region + ')'], ['Team lead', v.tlName], ['CP', v.cpName + (truthy(v.isNewCp) ? ' (new)' : '')],
    ['RERA', v.rera], ['Micro market', v.microMarket], ['Owner / promoter', v.ownerName + (v.ownerMobile ? ' (' + v.ownerMobile + ')' : '')], ['Met with', v.metWith], ['Person', v.personName],
    ['Mobile', v.personMobile], ['Email', v.personEmail], ['Head office?', v.isHeadOffice + (v.hoLocation ? ': ' + v.hoLocation : '')],
    ['Interested in ASL', v.interested + (v.interestedLocations ? ' (' + v.interestedLocations + ')' : '')], ['Other ASL locations too?', v.otherCities], ['Team size', v.teamSize],
    ['Outcome', v.outcome + (v.rescheduleDate ? ', new date ' + v.rescheduleDate : '') + (v.notMetReason ? ', ' + v.notMetReason : '')],
    ['Status', STATUS_LABEL[v.status] || ''], ['Intent / capability', [v.intent, v.capability].filter(String).join(' / ')], ['Category', v.category + (v.suggestedCategory && v.suggestedCategory !== v.category ? ' (suggested ' + v.suggestedCategory + ')' : '')],
    ['Follow-up date', v.followUpDate], ['Follow-up done', v.followUpDone ? fmtDate(v.followUpDone) : ''], ['Follow-up history', v.followUpRemark ? h('div', { style: { whiteSpace: 'pre-wrap' } }, v.followUpRemark) : ''], ['Photo GPS', v.photoLat ? h('span', {}, v.photoLat + ', ' + v.photoLng + ' (' + gpsSrcLabel(v.gpsSource) + ') ', h('a', { href: gmapUrl(v.photoLat, v.photoLng), target: '_blank' }, 'Open in Google Maps')) : 'none'], ['Photo time', fmtDateTime(v.photoTime)],
    ['Photo address', v.photoAddress], ['Phone location', v.deviceLat ? h('span', {}, v.deviceLat + ', ' + v.deviceLng + ' (±' + v.deviceAccuracy + ' m) ', h('a', { href: gmapUrl(v.deviceLat, v.deviceLng), target: '_blank' }, 'Open in Google Maps')) : 'not shared'], ['Photo vs phone', v.distanceM !== '' ? v.distanceM + ' m' : ''],
    ['Checks', v._flags.map(function (f) { return A.flagLabels[f] || f; }).join('; ') || 'All passed']
  ];
  var kv = h('div', { class: 'kv' });
  rows.forEach(function (r) { if (r[1] === '' || r[1] === undefined) return; kv.appendChild(h('div', { class: 'k' }, r[0])); kv.appendChild(h('div', {}, r[1] instanceof Node ? r[1] : String(r[1]))); });
  var ans = h('div', { class: 'kv', style: { marginTop: '12px' } });
  Object.keys(v._a || {}).forEach(function (k) { ans.appendChild(h('div', { class: 'k' }, qText(k))); ans.appendChild(h('div', {}, answerStr(v._a[k]))); });
  var photo = v.photoUrl ? h('a', { href: v.photoUrl, target: '_blank' }, h('img', { src: driveThumb(v.photoUrl), 'data-photo': v.photoUrl, alt: 'Visit photo', style: { width: '100%', maxHeight: '320px', objectFit: 'contain', borderRadius: '10px', background: '#eee', marginBottom: '10px' } })) : null;
  var m = modal(v.cpName, h('div', {}, photo, kv, Object.keys(v._a || {}).length ? h('h3', { style: { marginTop: '16px' } }, 'Questionnaire') : null, ans),
    [h('button', { class: 'btn ghost', onclick: function () { m.close(); cpDetail(v); } }, 'All visits to this CP'), h('button', { class: 'btn ghost', onclick: function () { m.close(); } }, 'Close')]);
}
function gpsSrcLabel(x) { x = String(x || ''); return x.indexOf('exif') === 0 ? 'from photo data' + (x.indexOf('edited') > 0 ? ', edited' : '') : x.indexOf('ocr') === 0 ? 'read from photo strip' + (x.indexOf('edited') > 0 ? ', edited' : '') : 'typed by SM'; }
function gmapUrl(lat, lng) { return 'https://www.google.com/maps/search/?api=1&query=' + lat + ',' + lng; }
function driveThumb(url) {
  if (window.SamparkSP && SamparkSP.photoId(url)) { setTimeout(fillSpThumbs, 0); return ''; }
  var m = String(url).match(/\/d\/([^/]+)/); return m ? 'https://drive.google.com/thumbnail?id=' + m[1] + '&sz=w800' : url; }

function fillSpThumbs() {
  Array.prototype.forEach.call(document.querySelectorAll('img[data-photo]'), function (img) {
    if (img.getAttribute('src') || img._sp) return;
    img._sp = 1;
    SamparkSP.thumb(img.getAttribute('data-photo')).then(function (u) { if (u) img.src = u; });
  });
}
function csvCell(v) { var s = String(v === undefined || v === null ? '' : v); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }
function downloadCsv(name, rows) {
  var csv = '\ufeff' + rows.map(function (r) { return r.map(csvCell).join(','); }).join('\n');
  saveBlob(name, new Blob([csv], { type: 'text/csv' }));
}
function exportVisits(rows) {
  var base = SAMPARK_TABLES.Visits.filter(function (k) { return k !== 'answers'; });
  var qs = A.t.Questions.slice().sort(function (a, b) { return (a.status + a.order) < (b.status + b.order) ? -1 : 1; });
  var out = [base.concat(qs.map(function (q) { return q.id + ' ' + q.text; }))];
  rows.forEach(function (v) { out.push(base.map(function (k) { return v[k]; }).concat(qs.map(function (q) { return answerStr((v._a || {})[q.id]); }))); });
  downloadCsv('sampark-visits-' + todayStr() + '.csv', out);
}

/* ---------- Questionnaire insights ---------- */
function renderInsights(body) {
  clear(body);
  body.appendChild(filterBar(function () { renderInsights(body); }, {}));
  var vs = latestByCp(filtered());
  body.appendChild(h('div', { class: 'note' }, 'Each CP is counted once, using the answers from its latest visit where it was met. Every chart below is built from the answers SMs pick, so new questions added in the Questions tab show up here automatically. Written answers are read on each CP\'s page: click a CP name anywhere on the dashboard.'));
  ['NEW', 'WALKIN', 'BOOKING', 'ALL'].forEach(function (st) {
    var qs = A.t.Questions.filter(function (q) { return q.status === st && q.type !== 'text'; }).sort(function (a, b) { return (+a.order || 0) - (+b.order || 0); });
    if (!qs.length) return;
    var pool = vs.filter(function (v) { return st === 'ALL' || v.status === st; });
    body.appendChild(h('h3', { style: { margin: '18px 4px 10px' } }, STATUS_LABEL[st] + ' · ' + pool.length + ' CPs'));
    var grid = h('div', { class: 'dgrid' });
    body.appendChild(grid);
    qs.forEach(function (q) {
      var answers = pool.map(function (v) { return (v._a || {})[q.id]; }).filter(function (a) { return a !== undefined && a !== '' && !(Array.isArray(a) && !a.length); });
      var head = q.id + '. ' + q.text + (truthy(q.active === '' ? 'TRUE' : q.active) ? '' : ' (hidden)');
      var sub = answers.length + ' answers';
      if (q.type === 'single' || q.type === 'multi' || q.type === 'yesno') {
        var c = countBy(answers, function (a) { return (Array.isArray(a) ? a : [a]).map(function (x) { return String(x).indexOf('Other: ') === 0 ? 'Other' : String(x); }); });
        var ks = Object.keys(c).sort(function (a, b) { return c[b] - c[a]; }).slice(0, 12);
        var cb = canvasBox(ks.length > 7);
        grid.appendChild(card(head, sub + (q.type === 'multi' ? ' · more than one could be picked' : ''), answers.length ? cb.box : h('div', { class: 'muted' }, 'No answers yet')));
        if (answers.length) chart(cb.c, { type: 'bar', data: { labels: ks.map(function (k) { return k.length > 30 ? k.slice(0, 28) + '…' : k; }), datasets: [{ label: 'Answers', data: ks.map(function (k) { return c[k]; }), backgroundColor: BRAND }] }, options: barOpts({ indexAxis: 'y', plugins: { legend: { display: false }, tooltip: { callbacks: { title: function (it) { return ks[it[0].dataIndex]; } } } }, scales: { x: { beginAtZero: true, ticks: { precision: 0 }, grid: { color: '#eef1f4' } }, y: { grid: { display: false } } } }) });
        var others = answers.reduce(function (o, a) { (Array.isArray(a) ? a : [a]).forEach(function (x) { if (String(x).indexOf('Other: ') === 0) o.push(String(x).slice(7)); }); return o; }, []);
        if (others.length) grid.lastChild.appendChild(h('div', { class: 'hint' }, 'Other: ' + others.slice(0, 12).join(' · ')));
      } else if (q.type === 'rating') {
        var nums = answers.map(Number).filter(isFinite);
        var avg = nums.length ? (nums.reduce(function (a, b) { return a + b; }, 0) / nums.length).toFixed(1) : '-';
        var rr = rangeOf(q, 1, 5), labels = [];
        for (var i = rr[0]; i <= rr[1]; i++) labels.push(String(i));
        var cb2 = canvasBox();
        var byReg = {}; pool.forEach(function (v) { var a = Number((v._a || {})[q.id]); if (isFinite(a) && a) { byReg[v.region] = byReg[v.region] || []; byReg[v.region].push(a); } });
        grid.appendChild(card(head, 'Average ' + avg + ' from ' + nums.length + ' ratings · by region: ' + Object.keys(byReg).map(function (r) { var a = byReg[r]; return r + ' ' + (a.reduce(function (x, y) { return x + y; }, 0) / a.length).toFixed(1); }).join(', '), cb2.box));
        chart(cb2.c, { type: 'bar', data: { labels: labels, datasets: [{ label: 'Ratings', data: labels.map(function (l) { return nums.filter(function (n) { return String(n) === l; }).length; }), backgroundColor: PAL[2] }] }, options: barOpts() });
      } else if (q.type === 'number') {
        var ns = answers.map(Number).filter(isFinite);
        var sum = ns.reduce(function (a, b) { return a + b; }, 0);
        var byR = {}; pool.forEach(function (v) { var a = Number((v._a || {})[q.id]); if (isFinite(a)) byR[v.region] = (byR[v.region] || 0) + a; });
        var rk = Object.keys(byR);
        var cb3 = canvasBox();
        grid.appendChild(card(head, 'Total ' + sum + ' · average ' + (ns.length ? (sum / ns.length).toFixed(1) : '-') + ' per CP', cb3.box));
        chart(cb3.c, { type: 'bar', data: { labels: rk, datasets: [{ label: 'Total', data: rk.map(function (r) { return byR[r]; }), backgroundColor: PAL[6] }] }, options: barOpts() });
      } else {
        grid.appendChild(card(head, sub, h('div', { class: 'muted' }, answers.length ? 'Written answers: read them on each CP\'s page (click a CP name anywhere on the dashboard).' : 'No answers yet')));
      }
    });
  });
}
/* ---------- CP detail page: every visit to one CP, with full written answers ---------- */
function cpKey(v) { return v.cpId ? 'id:' + v.cpId : 'n:' + samparkNorm(v.cpName); }
function cpLink(v) {
  return h('a', { href: '#', class: 'cplink', onclick: function (e) { e.preventDefault(); e.stopPropagation(); cpDetail(v); } }, v.cpName);
}
function cpDetail(v0) {
  var key = cpKey(v0);
  var visits = A.t.Visits.filter(function (v) { return cpKey(v) === key; }).sort(function (a, b) { return a.submittedAt < b.submittedAt ? 1 : -1; });
  var cp = v0.cpId ? A.t.CPs.filter(function (c) { return c.id === v0.cpId; })[0] : null;
  var last = visits.filter(function (v) { return v._met; })[0] || visits[0] || v0;
  var info = [
    ['RERA', (cp && cp.rera) || last.rera], ['Region', (cp && cp.region) || last.region], ['Micro market', (cp && cp.microMarket) || last.microMarket],
    ['Owner / promoter', (cp && cp.ownerName) || last.ownerName], ['Owner mobile', (cp && cp.ownerMobile) || last.ownerMobile], ['Address', cp && cp.address],
    ['Office location', cp && cp.lat ? h('a', { href: gmapUrl(cp.lat, cp.lng), target: '_blank' }, 'Open in Google Maps') : ''],
    ['Latest status', STATUS_LABEL[last.status] || ''], ['Category', last.category],
    ['Interested in ASL', last.interested ? last.interested + (last.interestedLocations ? ' (' + last.interestedLocations + ')' : '') : ''],
    ['Visits', visits.length + (visits.length === 1 ? ' visit' : ' visits') + ' by ' + Object.keys(visits.reduce(function (o, v) { o[v.smName] = 1; return o; }, {})).join(', ')]
  ];
  var kv = h('div', { class: 'kv' });
  info.forEach(function (r) { if (r[1] === '' || r[1] === undefined || r[1] === null) return; kv.appendChild(h('div', { class: 'k' }, r[0])); kv.appendChild(h('div', {}, r[1] instanceof Node ? r[1] : String(r[1]))); });
  var list = h('div');
  visits.forEach(function (v) {
    var head = [fmtDateTime(v.submittedAt), v.smName + (v.tlName ? ' (TL ' + v.tlName + ')' : '')].join(' · ');
    var meta = (v._met ? [v.metWith + (v.personName ? ': ' + v.personName : ''), v.personMobile, STATUS_LABEL[v.status] || '', v.category].filter(String).join(' · ') : v.outcome + (v.notMetReason ? ': ' + v.notMetReason : ''))
      + (v.followUpRemark ? ' · Follow-up calls: ' + String(v.followUpRemark).split('\n').join(' / ') : '');
    var ans = h('div', { class: 'kv', style: { marginTop: '8px' } });
    Object.keys(v._a || {}).forEach(function (k) {
      var q = A.t.Questions.filter(function (x) { return x.id === k; })[0];
      ans.appendChild(h('div', { class: 'k' }, qText(k)));
      ans.appendChild(h('div', { style: q && q.type === 'text' ? { whiteSpace: 'pre-wrap', background: 'var(--tint)', padding: '6px 8px', borderRadius: '8px' } : {} }, answerStr(v._a[k])));
    });
    var links = [
      v.photoUrl ? h('a', { href: v.photoUrl, target: '_blank' }, 'Photo') : null,
      v.photoLat ? h('a', { href: gmapUrl(v.photoLat, v.photoLng), target: '_blank' }, 'Google Maps') : null,
      h('a', { href: '#', onclick: function (e) { e.preventDefault(); visitModal(v); } }, 'Full visit details')
    ].filter(Boolean);
    list.appendChild(h('div', { class: 'cpvisit' },
      v.photoUrl ? h('a', { href: v.photoUrl, target: '_blank' }, h('img', { src: driveThumb(v.photoUrl), 'data-photo': v.photoUrl, alt: 'Visit photo', class: 'cpthumb' })) : null,
      h('div', { style: { fontWeight: '600' } }, head),
      h('div', { class: 'hint' }, meta),
      v._flags.filter(function (f) { return f !== 'NOT_MET'; }).length ? h('div', {}, v._flags.filter(function (f) { return f !== 'NOT_MET'; }).map(function (f) { return h('span', { class: 'badge warn', style: { marginRight: '4px' } }, A.flagLabels[f] || f); })) : null,
      Object.keys(v._a || {}).length ? ans : null,
      h('div', { class: 'cplinks' }, links)));
  });
  var m = modal(v0.cpName, h('div', {}, kv, h('h3', { style: { marginTop: '16px' } }, 'All visits, newest first'), list),
    [h('button', { class: 'btn ghost', onclick: function () { m.close(); } }, 'Close')]);
}

/* ---------- Setup tables (admin only) ---------- */
function regionOpts() { return regionsList().map(function (r) { return r.name; }); }
var SCHEMA = {
  People: {
    title: 'People', help: 'Add SMs, team leads (captains) and coaches. An SM reports to a team lead; a team lead reports to a coach. SMs log in with their name and PIN.',
    cols: ['name', 'role', 'region', 'reportsTo', 'pin', 'active'],
    fields: function () {
      return [
        { k: 'name', l: 'Name', req: 1 },
        { k: 'role', l: 'Role', t: 'select', o: [['SM', 'SM (sourcing manager)'], ['TL', 'TL (team lead / captain)'], ['Coach', 'Coach'], ['Manager', 'Manager (dashboard only)']], req: 1 },
        { k: 'region', l: 'Region', t: 'select', o: regionOpts() },
        { k: 'reportsTo', l: 'Reports to', t: 'select', o: A.t.People.filter(function (p) { return p.role === 'TL' || p.role === 'Coach'; }).map(function (p) { return [p.id, p.name + ' (' + p.role + ', ' + p.region + ')']; }), hint: 'For an SM pick their TL; for a TL pick their coach. A coach also sees the whole region of every TL who reports to them.' },
        { k: 'mobile', l: 'Mobile' },
        { k: 'pin', l: 'PIN', hint: '4 digits. Leave empty and a PIN is created for you.', gen: 1 },
        { k: 'target', l: 'Partner target (for TLs)', t: 'number' },
        { k: 'active', l: 'Active', t: 'bool' }
      ];
    },
    show: { reportsTo: function (r) { return (peopleById()[r.reportsTo] || {}).name || ''; } },
    bulk: {
      cols: [['name', 'Name', 'Full name, as the person will type it to log in', 1], ['role', 'Role', 'SM, TL or Coach (Manager for dashboard only)', 1], ['region', 'Region', 'Exactly as in the Regions tab', 1],
        ['reportsTo', 'Reports to', 'Name of their TL (for an SM) or coach (for a TL). That person must be in the sheet or already added'], ['mobile', 'Mobile', '10 digits'],
        ['pin', 'PIN', '4 digits. Leave empty and one is created'], ['target', 'Target', 'TLs only: number of CPs their team should meet']],
      example: [['Virat Vandre', 'Coach', 'Ahmedabad', '', '9876500001', '', ''], ['Sumit Mishra', 'TL', 'Ahmedabad', 'Virat Vandre', '9876543210', '', '250'], ['Ravi Patel', 'SM', 'Ahmedabad', 'Sumit Mishra', '9876500000', '4821', '']]
    }
  },
  Regions: {
    title: 'Regions', help: 'Partners planned and visits per SM per day drive the coverage and daily-plan numbers on the dashboard.',
    cols: ['name', 'partnersPlanned', 'dailyTarget', 'aliases', 'order', 'active'],
    fields: function () { return [{ k: 'name', l: 'Region name', req: 1 }, { k: 'partnersPlanned', l: 'Partners planned', t: 'number' }, { k: 'dailyTarget', l: 'Visits per SM per day', t: 'number' }, { k: 'aliases', l: 'Place names in this region', hint: 'Comma separated. Used to check the city on the photo strip.' }, { k: 'order', l: 'Order', t: 'number' }, { k: 'active', l: 'Active', t: 'bool' }]; },
    bulk: { cols: [['name', 'Region name', '', 1], ['partnersPlanned', 'Partners planned', 'Number of CPs to meet in this region'], ['dailyTarget', 'Visits per SM per day', 'Number'], ['aliases', 'Place names in this region', 'Comma separated, used to check photo city']], example: [['Hyderabad', '200', '6', 'Hyderabad, Secunderabad, Gachibowli']] },
  },
  MicroMarkets: {
    title: 'Micro markets', help: 'Shown as suggestions when SMs type the micro market.', cols: ['region', 'name', 'active'],
    fields: function () { return [{ k: 'region', l: 'Region', t: 'select', o: regionOpts(), req: 1 }, { k: 'name', l: 'Micro market', req: 1 }, { k: 'active', l: 'Active', t: 'bool' }]; },
    bulk: { cols: [['region', 'Region', 'Exactly as in the Regions tab', 1], ['name', 'Micro market', '', 1]], example: [['Ahmedabad', 'SG Highway'], ['Ahmedabad', 'Bopal']] }
  },
  CPs: {
    title: 'CP list', help: 'SMs search this list by name or RERA number. CPs that SMs add as new appear here with source "SM". The office location is saved from the first visit.',
    cols: ['name', 'rera', 'region', 'microMarket', 'ownerName', 'source'],
    fields: function () { return [{ k: 'name', l: 'CP firm name', req: 1 }, { k: 'rera', l: 'RERA number' }, { k: 'region', l: 'Region', t: 'select', o: regionOpts() }, { k: 'microMarket', l: 'Micro market' }, { k: 'address', l: 'Address' }, { k: 'ownerName', l: 'Owner / promoter' }, { k: 'ownerMobile', l: 'Owner mobile' }, { k: 'lat', l: 'Office latitude' }, { k: 'lng', l: 'Office longitude' }]; },
    bulk: {
      cols: [['name', 'CP name', 'Firm name as per RERA', 1], ['rera', 'RERA number', 'Optional'], ['region', 'Region', 'Exactly as in the Regions tab', 1], ['microMarket', 'Micro market', 'Optional'], ['address', 'Address', 'Optional'], ['ownerName', 'Owner / promoter', 'Optional'], ['ownerMobile', 'Owner mobile', 'Optional, 10 digits']],
      example: [['Prime Key Realty', 'AG/GJ/AHMEDABAD/AHMEDABAD CITY/AA00123/2024', 'Ahmedabad', 'SG Highway', 'Office 12, Titanium City Centre', 'Rakesh Shah']]
    }
  },
  Projects: {
    title: 'Projects', help: 'Used in the question "Which ASL project fits their clients best?" for the SM\'s region.', cols: ['region', 'name', 'location', 'type', 'stage', 'active'],
    fields: function () { return [{ k: 'region', l: 'Region', t: 'select', o: regionOpts(), req: 1 }, { k: 'name', l: 'Project name', req: 1 }, { k: 'location', l: 'Location' }, { k: 'type', l: 'Type' }, { k: 'stage', l: 'Stage', t: 'select', o: [['Launched', 'Launched'], ['Upcoming', 'Upcoming']], hint: 'Upcoming projects show as "(upcoming)" to SMs' }, { k: 'order', l: 'Order', t: 'number' }, { k: 'active', l: 'Active', t: 'bool' }]; },
    bulk: { cols: [['region', 'Region', 'Exactly as in the Regions tab', 1], ['name', 'Project name', '', 1], ['location', 'Location', ''], ['type', 'Type', 'e.g. 3 & 4 BHK apartments'], ['stage', 'Stage', 'Launched or Upcoming']], example: [['Ahmedabad', 'Arvind Example', 'Shela', '3 BHK apartments', 'Upcoming']] }
  },
  Competitors: {
    title: 'Competitors', help: 'Used in the question "Which developers do they mostly sell today?" for the SM\'s region.', cols: ['region', 'name', 'active'],
    fields: function () { return [{ k: 'region', l: 'Region', t: 'select', o: regionOpts(), req: 1 }, { k: 'name', l: 'Developer name', req: 1 }, { k: 'active', l: 'Active', t: 'bool' }]; },
    bulk: { cols: [['region', 'Region', 'Exactly as in the Regions tab', 1], ['name', 'Developer name', '', 1]], example: [['Pune', 'Kolte-Patil'], ['Pune', 'Panchshil']] }
  },
  Questions: {
    title: 'Questions', help: 'Works like Google Forms. "Shown for" decides which CP status sees the question. Hide a question instead of deleting it to keep its old answers on the dashboard.',
    cols: ['status', 'order', 'text', 'type', 'required', 'active'],
    fields: function () {
      return [
        { k: 'status', l: 'Shown for', t: 'select', o: [['NEW', 'New / Dormant'], ['WALKIN', 'Walk-in active'], ['BOOKING', 'Booking active'], ['ALL', 'Every CP']], req: 1 },
        { k: 'order', l: 'Order', t: 'number' },
        { k: 'text', l: 'Question', req: 1, t: 'textarea' },
        { k: 'type', l: 'Answer type', t: 'select', o: [['single', 'Choose one'], ['multi', 'Choose many'], ['text', 'Written answer'], ['number', 'Number'], ['rating', 'Rating'], ['yesno', 'Yes / No']], req: 1 },
        { k: 'options', l: 'Options', t: 'textarea', hint: 'Separate with ; (semicolon). Add "Other" to let SMs type. {projects} and {competitors} insert the region lists. For number or rating write the range, e.g. 0-50 or 1-5.' },
        { k: 'maxPick', l: 'Max picks (choose many)', t: 'number' },
        { k: 'help', l: 'Help text for SMs' },
        { k: 'screen', l: 'Form step', t: 'select', o: [['profile', 'Step 4: CP profile'], ['status', 'Step 5: Status questions'], ['final', 'Step 6: Wrap-up']], hint: 'Which step of the SM form shows this question. Empty = step 5 for status questions, step 4 for Every CP.' },
        { k: 'showIf', l: 'Show only if (optional)', hint: 'Follow-up question: write the question ID, = and the answer, e.g. C8=Yes. It then appears only when C8 is answered Yes. Several answers: C9=Focus|Organic' },
        { k: 'required', l: 'Required', t: 'bool' },
        { k: 'active', l: 'Active (shown)', t: 'bool' }
      ];
    },
    bulk: {
      cols: [['status', 'Shown for', 'New / Dormant, Walk-in active, Booking active or Every CP', 1], ['order', 'Order', 'Number: position within that status'], ['text', 'Question', '', 1],
        ['type', 'Answer type', 'Choose one, Choose many, Written answer, Number, Rating or Yes / No', 1], ['options', 'Options', 'Separate with ; (semicolon). {projects} and {competitors} insert the region lists. Number or rating: range like 1-5'],
        ['maxPick', 'Max picks', 'Choose many only'], ['required', 'Required', 'TRUE or FALSE'], ['help', 'Help text for SMs', 'Optional'], ['showIf', 'Show only if', 'Optional follow-up rule, e.g. C8=Yes'], ['screen', 'Form step', 'profile, status or final (steps 4, 5, 6)']],
      example: [['Walk-in active', '7', 'Which of our projects did their walk-ins visit?', 'Choose many', '{projects}', '3', 'FALSE', '']]
    },
    show: { status: function (r) { return STATUS_LABEL[r.status] || r.status; } },
    sort: function (a, b) { var o = ['NEW', 'WALKIN', 'BOOKING', 'ALL']; return (o.indexOf(a.status) - o.indexOf(b.status)) || ((+a.order || 0) - (+b.order || 0)); }
  },
  Settings: {
    title: 'Settings', help: 'Change a value and save. PINs here give access to this dashboard: admin = full access, viewer = dashboard only.', cols: ['key', 'value', 'note'],
    fields: function () { return [{ k: 'key', l: 'Setting', ro: 1 }, { k: 'value', l: 'Value', t: 'textarea' }, { k: 'note', l: 'What it does', ro: 1 }]; }
  }
};

function renderTable(body, t, root) {
  clear(body);
  var sc = SCHEMA[t];
  var rows = (A.t[t] || []).slice();
  if (sc.sort) rows.sort(sc.sort);
  var search = h('input', { type: 'text', placeholder: 'Search…' });
  var regF = h('select', { style: { width: 'auto', minHeight: '36px' } }, h('option', { value: '' }, 'All regions'), regionOpts().map(function (r) { return h('option', { value: r }, r); }));
  var hasRegion = SAMPARK_TABLES[t].indexOf('region') >= 0;
  var holder = h('div');
  function paint() {
    var s = samparkNorm(search.value);
    var list = rows.filter(function (r) {
      if (regF.value && r.region !== regF.value) return false;
      if (!s) return true;
      return samparkNorm(SAMPARK_TABLES[t].map(function (k) { return r[k]; }).join(' ')).indexOf(s) >= 0;
    });
    var tbl = h('table', { class: 't' }, h('thead', {}, h('tr', {}, sc.cols.map(function (c) { return h('th', {}, (sc.labels && sc.labels[c]) || labelOf(sc, c)); }))));
    var tb = h('tbody');
    list.slice(0, 1000).forEach(function (r) {
      tb.appendChild(h('tr', { class: 'click', onclick: function () { editRow(t, r, root); } }, sc.cols.map(function (c) {
        var v = sc.show && sc.show[c] ? sc.show[c](r) : r[c];
        if (c === 'active' || c === 'required') v = truthy(v === '' && c === 'active' ? 'TRUE' : v) ? 'Yes' : 'No';
        if (c === 'pin') v = v ? '••••' : h('span', { class: 'badge warn' }, 'not set');
        return h('td', {}, v instanceof Node ? v : String(v === undefined ? '' : v));
      })));
    });
    tbl.appendChild(tb);
    clear(holder);
    add(holder, [h('div', { class: 'hint', style: { marginBottom: '6px' } }, list.length + ' rows'), h('div', { class: 'tscroll', style: { maxHeight: '640px' } }, tbl)]);
  }
  search.addEventListener('input', paint);
  regF.addEventListener('change', paint);
  body.appendChild(h('div', { class: 'card' },
    h('h2', {}, sc.title), h('div', { class: 'hint', style: { marginTop: '-6px', marginBottom: '12px' } }, sc.help),
    h('div', { class: 'toolbar' }, search, hasRegion ? regF : null, h('div', { class: 'grow' }),
      sc.bulk ? h('button', { class: 'btn ghost small', onclick: function () { bulkTemplate(t); } }, 'Download Excel template') : null,
      sc.bulk ? h('button', { class: 'btn ghost small', onclick: function () { bulkAdd(t, root); } }, 'Bulk upload (Excel)') : null,
      t === 'People' ? h('button', { class: 'btn ghost small', onclick: function () { downloadCsv('sampark-people-pins.csv', [['Name', 'Role', 'Region', 'Reports to', 'Mobile', 'PIN']].concat(A.t.People.map(function (p) { return [p.name, p.role, p.region, (peopleById()[p.reportsTo] || {}).name || '', p.mobile, p.pin]; }))); } }, 'Download names and PINs') : null,
      t !== 'Settings' ? h('button', { class: 'btn small', onclick: function () { editRow(t, null, root); } }, '+ Add') : null),
    holder));
  paint();
}
function labelOf(sc, k) { var f = sc.fields().filter(function (x) { return x.k === k; })[0]; return f ? f.l : k; }

function editRow(t, row, root) {
  var sc = SCHEMA[t];
  var isNew = !row;
  row = row ? JSON.parse(JSON.stringify(row)) : { active: 'TRUE', required: 'TRUE' };
  var inputs = {};
  var body = h('div');
  sc.fields().forEach(function (f) {
    var v = row[f.k] === undefined ? '' : row[f.k];
    var el;
    if (f.t === 'select') {
      el = h('select', {}, h('option', { value: '' }, '-'), f.o.map(function (o) { var val = Array.isArray(o) ? o[0] : o, lab = Array.isArray(o) ? o[1] : o; return h('option', { value: val }, lab); }));
      el.value = v;
    } else if (f.t === 'bool') {
      el = h('select', {}, h('option', { value: 'TRUE' }, 'Yes'), h('option', { value: 'FALSE' }, 'No'));
      el.value = truthy(v === '' ? (f.k === 'active' ? 'TRUE' : 'FALSE') : v) ? 'TRUE' : 'FALSE';
    } else if (f.t === 'textarea') { el = h('textarea', {}); el.value = v; }
    else el = h('input', { type: f.t === 'number' ? 'number' : 'text', value: v });
    if (f.ro) el.setAttribute('readonly', '');
    inputs[f.k] = el;
    var extra = f.gen ? h('button', { class: 'btn ghost small', type: 'button', style: { marginTop: '6px' }, onclick: function () { el.value = String(Math.floor(1000 + Math.random() * 9000)); } }, 'Create a PIN') : null;
    body.appendChild(h('div', { class: 'field' }, h('label', { class: f.req ? 'req' : '' }, f.l), el, f.hint ? h('div', { class: 'hint' }, f.hint) : null, extra));
  });
  var errBox = h('div', { class: 'hidden' });
  body.appendChild(errBox);
  var saveBtn = h('button', { class: 'btn' }, 'Save');
  var delBtn = !isNew && t !== 'Settings' ? h('button', { class: 'btn danger' }, 'Delete') : null;
  var m = modal((isNew ? 'Add to ' : 'Edit ') + sc.title, body, [delBtn, h('div', { style: { flex: '1' } }), h('button', { class: 'btn ghost', onclick: function () { m.close(); } }, 'Cancel'), saveBtn]);
  saveBtn.addEventListener('click', function () {
    var out = { id: row.id };
    if (t === 'Settings') out = { key: row.key };
    var missing = [];
    sc.fields().forEach(function (f) { if (f.ro && t !== 'Settings') return; out[f.k] = inputs[f.k].value.trim ? inputs[f.k].value.trim() : inputs[f.k].value; if (f.req && !out[f.k]) missing.push(f.l); });
    if (t === 'People' && !out.pin) out.pin = String(Math.floor(1000 + Math.random() * 9000));
    if (t === 'People' && out.pin && !/^\d{4,6}$/.test(out.pin)) missing.push('PIN must be 4 to 6 digits');
    if (missing.length) { errBox.className = 'err'; errBox.textContent = 'Please fill: ' + missing.join(', '); return; }
    saveBtn.disabled = true; saveBtn.textContent = 'Saving…';
    api({ action: 'saveRow', adminPin: A.pin, table: t, row: out }).then(function (r) {
      if (!r.ok) throw new Error(r.error);
      m.close(); adminLoad(root, A.pin, true, A.personId);
    }).catch(function (e) { saveBtn.disabled = false; saveBtn.textContent = 'Save'; errBox.className = 'err'; errBox.textContent = e.message || e; });
  });
  if (delBtn) {
    var armed = false;
    delBtn.addEventListener('click', function () {
      if (!armed) { armed = true; delBtn.textContent = 'Click again to delete'; return; }
      delBtn.disabled = true;
      api({ action: 'deleteRow', adminPin: A.pin, table: t, id: row.id }).then(function (r) {
        if (!r.ok) throw new Error(r.error);
        m.close(); adminLoad(root, A.pin, true, A.personId);
      }).catch(function (e) { errBox.className = 'err'; errBox.textContent = e.message || e; delBtn.disabled = false; });
    });
  }
}

function parseCsv(text) {
  var rows = [], row = [], cell = '', q = false;
  text = String(text).replace(/^\ufeff/, '');
  var firstLine = text.split('\n')[0], delim = firstLine.indexOf('\t') >= 0 ? '\t' : ',';
  for (var i = 0; i < text.length; i++) {
    var ch = text[i];
    if (q) { if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (ch === '"') q = false; else cell += ch; }
    else if (ch === '"') q = true;
    else if (ch === delim) { row.push(cell.trim()); cell = ''; }
    else if (ch === '\n') { row.push(cell.trim()); rows.push(row); row = []; cell = ''; }
    else if (ch !== '\r') cell += ch;
  }
  if (cell || row.length) { row.push(cell.trim()); rows.push(row); }
  return rows.filter(function (r) { return r.some(String); });
}

function bulkKeys(sc) { return sc.bulk.cols.map(function (c) { return c[0]; }); }
function bulkTemplate(t) {
  var sc = SCHEMA[t], cols = sc.bulk.cols;
  var help = [['Column', 'Required?', 'What to enter']].concat(cols.map(function (c) { return [c[1], c[3] ? 'Yes' : 'No', c[2] || '']; }));
  help.push([], ['Regions you can use', '', regionOpts().join(', ')]);
  help.push(['Note', '', 'The example row(s) on the first sheet are skipped when you upload, so you can leave or delete them. Keep the header row.']);
  Xlsx.download('sampark-' + sc.title.toLowerCase().replace(/[^a-z]+/g, '-') + '-template.xlsx', [
    { name: sc.title, header: true, rows: [cols.map(function (c) { return c[1]; })].concat(sc.bulk.example), widths: cols.map(function (c) { return Math.max(14, Math.min(40, c[1].length + 6)); }) },
    { name: 'How to fill', header: true, rows: help, widths: [26, 11, 80] }
  ]);
}
/** Turns pasted or uploaded rows into objects. Uses the header row when there is one, so column order does not matter. */
function bulkRowsFrom(lines, sc) {
  var keys = bulkKeys(sc), map = {};
  sc.bulk.cols.forEach(function (c) { map[samparkNorm(c[0])] = c[0]; map[samparkNorm(c[1])] = c[0]; });
  var order = keys;
  if (lines.length) {
    var hits = lines[0].map(function (x) { return map[samparkNorm(x)] || null; });
    if (hits.filter(Boolean).length >= Math.min(2, keys.length)) { order = hits; lines = lines.slice(1); }
  }
  var ex = sc.bulk.example.map(function (r) { return samparkNorm(r.join('|')); });
  return lines.map(function (l) { var o = {}; order.forEach(function (k, i) { if (k) o[k] = l[i] || ''; }); return o; })
    .filter(function (o) { return ex.indexOf(samparkNorm(keys.map(function (k) { return o[k] || ''; }).join('|'))) < 0; });
}
function bulkAdd(t, root) {
  var sc = SCHEMA[t];
  var cols = bulkKeys(sc);
  var ta = h('textarea', { style: { minHeight: '160px', fontFamily: 'monospace', fontSize: '13px' }, placeholder: sc.bulk.cols.map(function (c) { return c[1]; }).join('\t') + '\n' + sc.bulk.example.map(function (r) { return r.join('\t'); }).join('\n') });
  var file = h('input', { type: 'file', accept: '.xlsx,.csv,.txt,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv' });
  var fileMsg = h('div', { class: 'hint' });
  file.addEventListener('change', function () {
    var f = file.files[0]; if (!f) return;
    fileMsg.textContent = 'Reading ' + f.name + '…';
    var p = /\.xlsx$/i.test(f.name) ? f.arrayBuffer().then(Xlsx.read).then(function (rows) {
      return rows.map(function (r) { return r.map(function (c) { c = String(c); return /[\t\n"]/.test(c) ? '"' + c.replace(/"/g, '""') + '"' : c; }).join('\t'); }).join('\n');
    }) : f.text();
    p.then(function (x) { ta.value = x; var n = bulkRowsFrom(parseCsv(x), sc).length; fileMsg.textContent = n ? n + (n === 1 ? ' row' : ' rows') + ' read from ' + f.name + '. Check them below, then click Add rows.' : 'No rows to add were read from ' + f.name + '. The example rows are skipped, so add your own rows under the header.'; })
      .catch(function (e) { fileMsg.textContent = 'Could not read the file: ' + (e.message || e); });
  });
  var errBox = h('div', { class: 'hidden' });
  var btn = h('button', { class: 'btn' }, 'Add rows');
  var m = modal('Bulk upload: ' + sc.title, h('div', {},
    h('div', { class: 'note' }, '1. ', h('a', { href: '#', onclick: function (e) { e.preventDefault(); bulkTemplate(t); } }, 'Download the Excel template'), ' and fill one row per ' + sc.title.replace(/s$/, '').toLowerCase() + '. The second sheet explains each column. 2. Upload the file here, or copy the rows from Excel and paste them in the box.'),
    h('div', { class: 'field' }, h('label', {}, 'Upload the filled Excel file (.xlsx or .csv)'), file, fileMsg),
    h('div', { class: 'field' }, h('label', {}, 'Or paste from Excel'), ta),
    errBox), [h('button', { class: 'btn ghost', onclick: function () { m.close(); } }, 'Cancel'), btn]);
  btn.addEventListener('click', function () {
    var rows = bulkRowsFrom(parseCsv(ta.value), sc);
    var people = A.t.People.slice();
    var errs = [];
    if (t === 'Questions') {
      var stMap = { newdormant: 'NEW', new: 'NEW', walkinactive: 'WALKIN', walkin: 'WALKIN', bookingactive: 'BOOKING', booking: 'BOOKING', everycp: 'ALL', all: 'ALL' };
      var tyMap = { chooseone: 'single', single: 'single', choosemany: 'multi', multi: 'multi', writtenanswer: 'text', text: 'text', written: 'text', number: 'number', rating: 'rating', yesno: 'yesno' };
      var qn = {}; A.t.Questions.forEach(function (q) { var m3 = String(q.id).match(/^([A-Z]+)(\d+)$/); if (m3) qn[m3[1]] = Math.max(qn[m3[1]] || 0, +m3[2]); });
      rows.forEach(function (r) {
        r.status = stMap[samparkNorm(r.status)] || ''; r.type = tyMap[samparkNorm(r.type)] || '';
        if (!r.status || !r.type) errs.push('Check "Shown for" and "Answer type" for: ' + r.text);
        var pre = { NEW: 'N', WALKIN: 'W', BOOKING: 'B', ALL: 'C' }[r.status];
        if (pre) { qn[pre] = (qn[pre] || 0) + 1; r.id = pre + qn[pre]; }
        r.required = /^(true|yes|y|1)$/i.test(r.required) ? 'TRUE' : 'FALSE';
      });
      rows = rows.filter(function (r) { return r.status && r.type && r.text; });
    }
    if (t === 'People') {
      rows.forEach(function (r, i) {
        r.id = samparkId('P') + i;
        r.role = ({ sm: 'SM', tl: 'TL', captain: 'TL', coach: 'Coach', manager: 'Manager' })[String(r.role).toLowerCase()] || 'SM';
        if (!r.pin) r.pin = String(Math.floor(1000 + Math.random() * 9000));
        people.push(r);
      });
      rows.forEach(function (r) {
        if (!r.reportsTo) return;
        var boss = people.filter(function (p) { return samparkNorm(p.name) === samparkNorm(r.reportsTo) && p !== r; })[0];
        if (boss) r.reportsTo = boss.id; else { errs.push('"' + r.reportsTo + '" (boss of ' + r.name + ') not found'); r.reportsTo = ''; }
      });
    }
    var regs = regionOpts();
    rows.forEach(function (r) { if (r.region && regs.indexOf(r.region) < 0) { var m2 = regs.filter(function (x) { return samparkNorm(x) === samparkNorm(r.region); })[0]; if (m2) r.region = m2; else errs.push('Unknown region "' + r.region + '" for ' + (r.name || '')); } });
    if (!rows.length) { errBox.className = 'err'; errBox.textContent = 'Nothing to add.'; return; }
    btn.disabled = true; btn.textContent = 'Adding…';
    var req = t === 'CPs' ? { action: 'bulkCPs', adminPin: A.pin, rows: rows } : { action: 'bulkRows', adminPin: A.pin, table: t, rows: rows };
    api(req).then(function (r) {
      if (!r.ok) throw new Error(r.error);
      clear(errBox).className = 'ok';
      add(errBox, ['Added ' + r.added + ' rows' + (r.skipped ? ', skipped ' + r.skipped + ' duplicates' : '') + '.', errs.length ? h('div', { style: { color: '#7a4a00' } }, 'Check: ' + errs.join('; ')) : null]);
      btn.textContent = 'Done';
      setTimeout(function () { m.close(); adminLoad(root, A.pin, true, A.personId); }, errs.length ? 4000 : 1200);
    }).catch(function (e) { btn.disabled = false; btn.textContent = 'Add rows'; errBox.className = 'err'; errBox.textContent = e.message || e; });
  });
}
