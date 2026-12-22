/* ===== SharePoint mode: Microsoft sign-in + SharePoint Lists through Microsoft Graph =====
 * Turned on when window.SAMPARK_SP has clientId and siteUrl. The page (for example on GitHub Pages)
 * signs the user in with their company Microsoft account, reads the Sampark lists into memory,
 * runs the same SamparkCore logic in the browser and writes the changes back to SharePoint.
 */
var SamparkSP = (function () {
  var GRAPH = 'https://graph.microsoft.com/v1.0';
  var SCOPE = 'https://graph.microsoft.com/Sites.ReadWrite.All https://graph.microsoft.com/Sites.Manage.All openid profile offline_access';
  var TOK = 'sampark_sp_token', PEND = 'sampark_sp_pending';
  var PHOTO_FOLDER = 'Sampark visit photos';
  function cfg() { return window.SAMPARK_SP || {}; }
  function enabled() { var c = cfg(); return !!(c.clientId && c.siteUrl); }
  function authBase() { return (cfg().authority || 'https://login.microsoftonline.com') + '/' + (cfg().tenantId || 'organizations') + '/oauth2/v2.0/'; }
  function graphBase() { return cfg().graph || GRAPH; }
  function redirectUri() { return cfg().redirectUri || (location.origin + location.pathname); }
  function listName(t) { return 'Sampark ' + t; }
  function col(k) { return 'sp' + k.charAt(0).toUpperCase() + k.slice(1); }
  function keyOf(t) { return t === 'Settings' ? 'key' : 'id'; }

  /* ---- Sign-in: OAuth 2.0 authorization code with PKCE (single-page app) ---- */
  function b64url(bytes) { var s = ''; bytes = new Uint8Array(bytes); for (var i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
  function randomStr(n) { var a = new Uint8Array(n); crypto.getRandomValues(a); return b64url(a); }
  function getTok() { try { return JSON.parse(localStorage.getItem(TOK) || 'null'); } catch (e) { return null; } }
  function setTok(t) { if (t) localStorage.setItem(TOK, JSON.stringify(t)); else localStorage.removeItem(TOK); }
  function jwtClaims(t) { try { var p = t.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'); return JSON.parse(decodeURIComponent(escape(atob(p + '==='.slice((p.length + 3) % 4))))); } catch (e) { return {}; } }

  async function signIn() {
    var verifier = randomStr(48), state = randomStr(16);
    var challenge = b64url(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)));
    sessionStorage.setItem(PEND, JSON.stringify({ verifier: verifier, state: state, back: location.search + location.hash }));
    var q = new URLSearchParams({ client_id: cfg().clientId, response_type: 'code', redirect_uri: redirectUri(), response_mode: 'query', scope: SCOPE, state: state, code_challenge: challenge, code_challenge_method: 'S256', prompt: 'select_account' });
    location.assign(authBase() + 'authorize?' + q.toString());
  }
  function saveTokenResponse(j) {
    if (!j.access_token) throw new Error(j.error_description || j.error || 'Sign-in failed');
    var old = getTok() || {};
    var claims = j.id_token ? jwtClaims(j.id_token) : (old.user || {});
    setTok({ access: j.access_token, refresh: j.refresh_token || old.refresh, exp: Date.now() + (Number(j.expires_in) || 3600) * 1000, user: { name: claims.name || '', email: claims.preferred_username || claims.email || '' } });
  }
  async function tokenPost(params) {
    params.client_id = cfg().clientId; params.scope = SCOPE;
    var r = await fetch(authBase() + 'token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(params).toString() });
    var j = await r.json();
    if (!r.ok) throw new Error(j.error_description || j.error || ('Sign-in failed (' + r.status + ')'));
    saveTokenResponse(j);
  }
  /** Finishes the sign-in when Microsoft sends the browser back with ?code=… */
  async function handleRedirect() {
    var q = new URLSearchParams(location.search);
    if (!q.get('code') && !q.get('error')) return;
    var pend = null; try { pend = JSON.parse(sessionStorage.getItem(PEND) || 'null'); } catch (e) { }
    sessionStorage.removeItem(PEND);
    var back = pend && pend.back ? pend.back : '';
    history.replaceState(null, '', location.pathname + back);
    if (q.get('error')) throw new Error(q.get('error_description') || q.get('error'));
    if (!pend || pend.state !== q.get('state')) throw new Error('Sign-in expired. Please sign in again.');
    await tokenPost({ grant_type: 'authorization_code', code: q.get('code'), redirect_uri: redirectUri(), code_verifier: pend.verifier });
  }
  async function accessToken() {
    var t = getTok();
    if (!t) return null;
    if (t.exp - Date.now() > 120000) return t.access;
    if (!t.refresh) return null;
    try { await tokenPost({ grant_type: 'refresh_token', refresh_token: t.refresh }); return getTok().access; } catch (e) { setTok(null); return null; }
  }
  function signOut() { setTok(null); location.reload(); }
  function user() { var t = getTok(); return t ? t.user : null; }

  /* ---- Graph calls ---- */
  async function g(method, path, body, opt) {
    opt = opt || {};
    for (var attempt = 0; attempt < 5; attempt++) {
      var tk = await accessToken();
      if (!tk) { await signIn(); throw new Error('Signing in…'); }
      var headers = { Authorization: 'Bearer ' + tk };
      var payload = body;
      if (body !== undefined && !(body instanceof Blob) && !(body instanceof ArrayBuffer)) { headers['Content-Type'] = 'application/json'; payload = JSON.stringify(body); }
      if (opt.type) headers['Content-Type'] = opt.type;
      var r = await fetch(path.indexOf('http') === 0 ? path : graphBase() + path, { method: method, headers: headers, body: payload });
      if (r.status === 429 || r.status === 503 || r.status === 504) { await new Promise(function (res) { setTimeout(res, (Number(r.headers.get('Retry-After')) || (attempt + 1) * 2) * 1000); }); continue; }
      if (r.status === 401 && attempt === 0) { var t = getTok(); if (t) { t.exp = 0; setTok(t); } continue; }
      if (opt.raw) { if (!r.ok) throw new Error('SharePoint error ' + r.status); return r; }
      var txt = await r.text();
      var j = txt ? JSON.parse(txt) : {};
      if (!r.ok) { var e = new Error((j.error && j.error.message) || ('SharePoint error ' + r.status)); e.status = r.status; throw e; }
      return j;
    }
    throw new Error('SharePoint is busy. Please try again in a minute.');
  }
  async function batch(reqs) { // reqs: [{method,url,body}] -> responses in order
    var out = new Array(reqs.length);
    for (var i = 0; i < reqs.length; i += 20) {
      var chunk = reqs.slice(i, i + 20);
      var pending = chunk.map(function (r, j) { return { id: String(j), method: r.method, url: r.url, headers: r.body ? { 'Content-Type': 'application/json' } : undefined, body: r.body }; });
      for (var tries = 0; pending.length && tries < 6; tries++) {
        var res = await g('POST', '/$batch', { requests: pending });
        var retry = [], wait = 0;
        res.responses.forEach(function (x) {
          if (x.status === 429 || x.status === 503) { retry.push(pending.filter(function (p) { return p.id === x.id; })[0]); wait = Math.max(wait, Number((x.headers || {})['Retry-After']) || 3); return; }
          if (x.status >= 300) throw new Error(((x.body || {}).error || {}).message || ('SharePoint error ' + x.status));
          out[i + Number(x.id)] = x.body;
        });
        pending = retry;
        if (pending.length) await new Promise(function (r) { setTimeout(r, wait * 1000); });
      }
      if (pending.length) throw new Error('SharePoint is busy. Please try again in a minute.');
    }
    return out;
  }

  /* ---- Site, lists and data in memory ---- */
  var site = null, lists = {}, db = {}, loadedAt = 0;
  async function resolveSite() {
    if (site) return site;
    var u = String(cfg().siteUrl).replace(/^https?:\/\//, '').replace(/\/+$/, '');
    var i = u.indexOf('/');
    var s = await g('GET', '/sites/' + (i < 0 ? u : u.slice(0, i) + ':' + u.slice(i)) + '?$select=id,displayName,webUrl');
    site = s.id;
    return site;
  }
  async function findLists() {
    var sid = await resolveSite();
    var r = await g('GET', '/sites/' + sid + '/lists?$select=id,displayName&$top=999');
    lists = {};
    (r.value || []).forEach(function (l) { Object.keys(SAMPARK_TABLES).forEach(function (t) { if (l.displayName === listName(t)) lists[t] = l.id; }); });
    return Object.keys(SAMPARK_TABLES).filter(function (t) { return !lists[t]; });
  }
  function fromItem(t, it) {
    var f = it.fields || {}, row = { _sp: it.id };
    SAMPARK_TABLES[t].forEach(function (k) { var v = f[col(k)]; row[k] = v === undefined || v === null ? '' : String(v); });
    return row;
  }
  function toFields(t, row) {
    var f = { Title: String(row[keyOf(t)] === undefined ? '' : row[keyOf(t)]).slice(0, 250) };
    SAMPARK_TABLES[t].forEach(function (k) {
      var v = row[k];
      if (v === undefined || v === null) v = '';
      else if (v instanceof Date) v = v.toISOString();
      else if (typeof v === 'object') v = JSON.stringify(v);
      else if (v === true) v = 'TRUE'; else if (v === false) v = 'FALSE';
      f[col(k)] = String(v);
    });
    return f;
  }
  async function readList(t) {
    var sid = await resolveSite(), rows = [];
    var url = '/sites/' + sid + '/lists/' + lists[t] + '/items?$expand=fields&$top=999';
    while (url) {
      var r = await g('GET', url);
      (r.value || []).forEach(function (it) { rows.push(fromItem(t, it)); });
      url = r['@odata.nextLink'] || null;
    }
    return rows;
  }
  async function loadAll(force) {
    if (!force && loadedAt && Date.now() - loadedAt < 15000) return [];
    var missing = await findLists();
    if (missing.length) return missing;
    var ts = Object.keys(SAMPARK_TABLES);
    var res = await Promise.all(ts.map(readList));
    db = {}; ts.forEach(function (t, i) { db[t] = res[i]; });
    loadedAt = Date.now();
    return [];
  }

  /* ---- Store used by SamparkCore: reads from memory, queues writes ---- */
  var queue = [], photos = [];
  var store = {
    keyOf: keyOf,
    all: function (t) { return db[t] || (db[t] = []); },
    append: function (t, row) { this.all(t).push(row); queue.push({ op: 'add', t: t, row: row }); },
    appendMany: function (t, rows) { var self = this; rows.forEach(function (r) { self.append(t, r); }); },
    upsert: function (t, row) {
      var k = keyOf(t), a = this.all(t);
      var found = a.filter(function (r) { return String(r[k]) === String(row[k]); })[0];
      if (!found) return this.append(t, row);
      if (found !== row) Object.keys(row).forEach(function (x) { if (x !== '_sp') found[x] = row[x]; });
      if (found._sp && !queue.some(function (q) { return q.op === 'update' && q.row === found; })) queue.push({ op: 'update', t: t, row: found });
    },
    remove: function (t, id) {
      var k = keyOf(t), a = this.all(t);
      var found = a.filter(function (r) { return String(r[k]) === String(id); })[0];
      if (!found) return;
      db[t] = a.filter(function (r) { return r !== found; });
      queue = queue.filter(function (q) { return q.row !== found; });
      if (found._sp) queue.push({ op: 'delete', t: t, row: found });
    },
    savePhoto: function (base64, mime, fileName, folderName) {
      var token = '__SP_PHOTO_' + photos.length + '__';
      photos.push({ token: token, base64: base64, mime: mime, name: fileName, folder: folderName || 'Other' });
      return token;
    },
    now: function () { return new Date(); }
  };
  function safeName(s) { return String(s || '').replace(/["*:<>?/\\|#%]/g, '-').trim() || 'file'; }
  async function flush() {
    var sid = await resolveSite();
    var map = {};
    for (var i = 0; i < photos.length; i++) {
      var p = photos[i];
      var bin = Uint8Array.from(atob(p.base64), function (c) { return c.charCodeAt(0); });
      var path = '/sites/' + sid + '/drive/root:/' + encodeURIComponent(PHOTO_FOLDER) + '/' + encodeURIComponent(safeName(p.folder)) + '/' + encodeURIComponent(safeName(p.name)) + ':/content?@microsoft.graph.conflictBehavior=rename';
      var item = await g('PUT', path, new Blob([bin], { type: p.mime || 'image/jpeg' }), { type: p.mime || 'image/jpeg' });
      map[p.token] = item.webUrl + '#spid=' + item.id;
    }
    photos = [];
    var q = queue; queue = [];
    q.forEach(function (x) { if (x.row && typeof x.row.photoUrl === 'string' && map[x.row.photoUrl]) x.row.photoUrl = map[x.row.photoUrl]; });
    var reqs = q.map(function (x) {
      var base = '/sites/' + sid + '/lists/' + lists[x.t] + '/items';
      if (x.op === 'add') return { method: 'POST', url: base, body: { fields: toFields(x.t, x.row) } };
      if (x.op === 'update') return { method: 'PATCH', url: base + '/' + x.row._sp + '/fields', body: toFields(x.t, x.row) };
      return { method: 'DELETE', url: base + '/' + x.row._sp };
    });
    var res = await batch(reqs);
    q.forEach(function (x, i) { if (x.op === 'add' && res[i] && res[i].id) x.row._sp = res[i].id; });
  }

  var chain = Promise.resolve();
  /** Same contract as the Apps Script api(): one request in, one JSON answer out. */
  function call(req) {
    var run = chain.then(async function () {
      try {
        var write = ['submitVisit', 'followUpDone', 'saveRow', 'deleteRow', 'bulkCPs', 'bulkRows'].indexOf(req.action) >= 0;
        var missing = await loadAll(write || req.action === 'bootstrap' || req.action === 'adminData');
        if (missing.length) return { ok: false, error: 'SharePoint lists are not set up yet. Ask the admin to open the dashboard link and set them up.' };
        queue = []; photos = [];
        var res = SamparkCore(store).handle(JSON.parse(JSON.stringify(req)));
        if (queue.length || photos.length) {
          try { await flush(); } catch (e) { loadedAt = 0; return { ok: false, error: 'Not saved to SharePoint: ' + (e.message || e) }; }
        }
        return JSON.parse(JSON.stringify(res));
      } catch (e) { loadedAt = 0; return { ok: false, error: e.message || String(e) }; }
    });
    chain = run.catch(function () { });
    return run;
  }

  /** One-time setup: creates the lists (with all columns) and fills the starting data. */
  async function setup(onStep) {
    onStep = onStep || function () { };
    var missing = await findLists();
    var sid = await resolveSite();
    var seed = samparkSeed(), pins = null;
    for (var i = 0; i < Object.keys(SAMPARK_TABLES).length; i++) {
      var t = Object.keys(SAMPARK_TABLES)[i];
      var cols = SAMPARK_TABLES[t].map(function (k) { return { name: col(k), displayName: k, text: { allowMultipleLines: true, textType: 'plain' } }; });
      if (missing.indexOf(t) >= 0) {
        onStep('Creating list ' + listName(t) + '…');
        var l = await g('POST', '/sites/' + sid + '/lists', { displayName: listName(t), columns: cols, list: { template: 'genericList' } });
        lists[t] = l.id;
      } else {
        var have = await g('GET', '/sites/' + sid + '/lists/' + lists[t] + '/columns?$select=name&$top=999');
        var names = (have.value || []).map(function (c) { return c.name; });
        for (var c = 0; c < cols.length; c++) if (names.indexOf(cols[c].name) < 0) { onStep('Adding column ' + cols[c].displayName + ' to ' + listName(t) + '…'); await g('POST', '/sites/' + sid + '/lists/' + lists[t] + '/columns', cols[c]); }
      }
    }
    await loadAll(true);
    var add = [];
    Object.keys(seed).forEach(function (t) {
      if (!seed[t] || !seed[t].length) return;
      if (t === 'Settings') {
        var have = {}; db.Settings.forEach(function (r) { have[r.key] = 1; });
        seed.Settings.forEach(function (r) {
          if (have[r.key]) return;
          if (r.key === 'adminPin' || r.key === 'viewerPin') { r.value = String(100000 + Math.floor(Math.random() * 900000)); pins = pins || {}; pins[r.key] = r.value; }
          add.push({ op: 'add', t: t, row: r });
        });
      } else if (!db[t].length) seed[t].forEach(function (r) { add.push({ op: 'add', t: t, row: r }); });
    });
    if (add.length) {
      onStep('Filling ' + add.length + ' starting rows (regions, projects, questions, settings)…');
      queue = add; await flush();
    }
    loadedAt = 0;
    return { ok: true, pins: pins };
  }

  /* ---- Photo thumbnails (SharePoint photos need the signed-in token) ---- */
  var thumbs = {};
  function photoId(url) { var m = String(url || '').match(/#spid=([^&]+)/); return m ? m[1] : null; }
  function thumb(url) {
    var id = photoId(url);
    if (!id) return Promise.resolve(null);
    if (!thumbs[id]) thumbs[id] = resolveSite().then(function (sid) { return g('GET', '/sites/' + sid + '/drive/items/' + id + '/thumbnails/0/large/content', undefined, { raw: true }); })
      .then(function (r) { return r.blob(); }).then(function (b) { return URL.createObjectURL(b); }).catch(function () { return null; });
    return thumbs[id];
  }

  /** Runs before the app: sign-in, then a setup screen if the lists do not exist yet. */
  async function ready(root, start) {
    try { await handleRedirect(); } catch (e) { return signInScreen(root, e.message || String(e)); }
    if (!(await accessToken())) return signInScreen(root);
    var missing;
    try { missing = await loadAll(true); } catch (e) { return signInScreen(root, 'Could not open the SharePoint site: ' + (e.message || e) + '. Check that you are a member of the Sampark site.'); }
    if (missing.length) return setupScreen(root, missing, start);
    start(root);
  }
  function shell(root, body) {
    clear(root);
    root.appendChild(h('div', { class: 'wrap', style: { maxWidth: '520px', margin: '0 auto', padding: '40px 16px' } },
      h('div', { style: { textAlign: 'center', marginBottom: '18px' } }, window.SAMPARK_LOGO ? h('img', { src: window.SAMPARK_LOGO, alt: 'Arvind SmartSpaces', style: { height: '44px' } }) : null),
      h('div', { class: 'card' }, body)));
  }
  function signInScreen(root, error) {
    shell(root, [h('h2', {}, 'Sampark'), h('p', { class: 'muted' }, 'Sign in with your Arvind SmartSpaces Microsoft account to continue.'),
      error ? h('div', { class: 'err', style: { marginBottom: '10px' } }, error) : null,
      h('button', { class: 'btn block', onclick: function () { signIn(); } }, 'Sign in with Microsoft')]);
  }
  function setupScreen(root, missing, start) {
    var msg = h('div', { class: 'hint', style: { marginTop: '10px' } });
    var btn = h('button', { class: 'btn block' }, 'Set up SharePoint lists');
    btn.addEventListener('click', function () {
      btn.disabled = true;
      setup(function (s) { msg.textContent = s; }).then(function (r) {
        clear(msg);
        add(msg, [h('div', { class: 'ok' }, 'Done. The lists are ready.'),
          r.pins ? h('div', { class: 'note' }, 'Admin PIN: ', h('b', {}, r.pins.adminPin), '   Viewer PIN: ', h('b', {}, r.pins.viewerPin), '. Note them down; they are also in the "Sampark Settings" list.') : null,
          h('button', { class: 'btn', style: { marginTop: '10px' }, onclick: function () { start(root); } }, 'Open Sampark')]);
      }).catch(function (e) { btn.disabled = false; msg.className = 'err'; msg.textContent = 'Setup failed: ' + (e.message || e) + '. Only an owner of the SharePoint site can create lists.'; });
    });
    shell(root, [h('h2', {}, 'First-time setup'),
      h('p', {}, 'The Sampark lists are not in the SharePoint site yet (' + missing.length + ' missing). An owner of the site clicks the button once; it creates 9 lists and a "' + PHOTO_FOLDER + '" folder for photos, and fills in the regions, projects and questions.'),
      btn, msg]);
  }

  return { enabled: enabled, call: call, ready: ready, user: user, signOut: signOut, thumb: thumb, photoId: photoId, _store: store, _setup: setup, _loadAll: loadAll };
})();
