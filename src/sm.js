/* ===== SM visit app ===== */
var SM = { boot: null, me: null, pin: '', stats: null, followUps: [] };

var CATEGORY_INFO = {
  P0: 'Insignia / elite partner (meeting by the Coach)',
  P1: 'Intent and capability to work: priority support',
  P2: 'Capable, low intent: find the blocker, offer incentives',
  P3: 'Low capability, low intent: digital updates only',
  P4: 'High intent, low capability: training and mentoring'
};

function smStart(root) {
  clear(root).appendChild(h('div', { class: 'wrap center', style: { paddingTop: '80px' } }, h('span', { class: 'spinner' }), ' Loading…'));
  api({ action: 'bootstrap' }).then(function (b) {
    if (!b.ok) throw new Error(b.error);
    SM.boot = b;
    var saved = {};
    try { saved = JSON.parse(localStorage.getItem('sampark_sm') || '{}'); } catch (e) { }
    if (saved.smId && b.people.some(function (p) { return p.id === saved.smId; })) {
      return doLogin(root, saved.smId, saved.pin || '', true);
    }
    smLogin(root);
  }).catch(function (e) { fatal(root, e); });
}

function fatal(root, e) {
  clear(root).appendChild(h('div', { class: 'wrap' }, h('div', { class: 'err' }, 'Could not load: ' + (e && e.message ? e.message : e)),
    h('button', { class: 'btn block', onclick: function () { location.reload(); } }, 'Try again')));
}

function smLogin(root, msg) {
  var b = SM.boot;
  var sel = { value: '' };
  var nameIn = h('input', { type: 'text', id: 'smName', placeholder: 'Start typing your name', autocomplete: 'off', autocapitalize: 'words' });
  var list = h('div', { class: 'suggest hidden' });
  var info = h('div', { class: 'note hidden' });
  function pick(p) {
    sel.value = p ? p.id : '';
    list.classList.add('hidden');
    if (!p) { info.classList.add('hidden'); return; }
    nameIn.value = p.name;
    info.classList.remove('hidden');
    clear(info);
    add(info, [h('div', {}, h('b', {}, 'Region: '), p.region || '-'), h('div', {}, h('b', {}, 'Team lead: '), p.tlName || '-'), p.coachName ? h('div', {}, h('b', {}, 'Coach: '), p.coachName) : null]);
  }
  nameIn.addEventListener('input', function () {
    pick(null);
    var q = nameIn.value.trim().toLowerCase();
    clear(list);
    if (q.length < 2) { list.classList.add('hidden'); return; }
    var words = q.split(/\s+/);
    var hits = b.people.filter(function (p) { var n = String(p.name).toLowerCase(); return words.every(function (w) { return n.indexOf(w) >= 0; }); }).slice(0, 6);
    if (!hits.length) list.appendChild(h('div', { class: 'muted' }, 'No match. Check the spelling or ask your admin to add you.'));
    hits.forEach(function (p) {
      list.appendChild(h('div', { onclick: function () { pick(p); pin.focus(); } }, h('b', {}, p.name), h('small', {}, [p.role !== 'SM' ? p.role : '', p.region, p.tlName ? 'TL: ' + p.tlName : ''].filter(String).join(' · '))));
    });
    list.classList.remove('hidden');
  });
  var pin = h('input', { type: 'password', inputmode: 'numeric', maxlength: '6', placeholder: '4-digit PIN', autocomplete: 'off' });
  var errBox = h('div', { class: msg ? 'err' : 'hidden' }, msg || '');
  var btn = h('button', { class: 'btn block' }, 'Continue');
  btn.addEventListener('click', function () {
    if (!sel.value) { errBox.className = 'err'; errBox.textContent = 'Type your name and tap it in the list.'; return; }
    btn.disabled = true; btn.textContent = 'Checking…';
    doLogin(root, sel.value, pin.value, false).then(function () { btn.disabled = false; btn.textContent = 'Continue'; });
  });
  clear(root);
  add(root, [topbar(b.settings.eventName + ' · CP visit', 'Channel partner outreach'), demoBanner(),
    h('div', { class: 'wrap' },
      h('div', { class: 'card' },
        h('h2', {}, 'Who are you?'),
        b.people.length ? null : h('div', { class: 'note' }, 'No names are set up yet. Your admin adds SMs in the admin portal.'),
        h('div', { class: 'field' }, h('label', { class: 'req' }, 'Your name'), nameIn, list),
        info,
        b.settings.requirePin ? h('div', { class: 'field' }, h('label', { class: 'req' }, 'Your PIN'), pin, h('div', { class: 'hint' }, 'Given to you by your admin. This phone remembers it.')) : null,
        errBox, btn))]);
}

function doLogin(root, smId, pin, silent) {
  return api({ action: 'login', smId: smId, pin: pin, today: todayStr() }).then(function (r) {
    if (!r.ok) {
      localStorage.removeItem('sampark_sm');
      smLogin(root, silent ? null : r.error);
      return;
    }
    SM.me = r.person; SM.pin = pin; SM.stats = r.stats; SM.followUps = r.followUps || [];
    localStorage.setItem('sampark_sm', JSON.stringify({ smId: smId, pin: pin }));
    smHome(root);
  }).catch(function (e) { fatal(root, e); });
}

/* ---- Calendar helpers: .ics file (any calendar app) and a Google Calendar link ---- */
function fuEvent(f) {
  var title = (f.kind || 'Follow-up call') + ': ' + f.cpName;
  var details = [f.personName ? 'Contact: ' + f.personName : '', f.personMobile ? 'Mobile: ' + f.personMobile : '', f.microMarket ? 'Area: ' + f.microMarket : '',
    f.status ? 'Status: ' + (SAMPARK_STATUSES[f.status] || f.status) : '', f.category ? 'Category: ' + f.category : '', 'Logged in Sampark CP visit tracker'].filter(String).join('\n');
  return { title: title, details: details, date: f.date };
}
function icsFor(f) {
  var e = fuEvent(f), d = String(e.date).replace(/-/g, '');
  var esc2 = function (x) { return String(x).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n'); };
  var stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Sampark//CP visits//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', 'BEGIN:VEVENT',
    'UID:sampark-' + (f.visitId || samparkId('F')) + '@sampark', 'DTSTAMP:' + stamp, 'DTSTART:' + d + 'T103000', 'DTEND:' + d + 'T104500',
    'SUMMARY:' + esc2(e.title), 'DESCRIPTION:' + esc2(e.details), 'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + esc2(e.title), 'TRIGGER:-PT30M', 'END:VALARM',
    'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
}
function gcalUrl(f) {
  var e = fuEvent(f), d = String(e.date).replace(/-/g, '');
  return 'https://calendar.google.com/calendar/render?action=TEMPLATE&text=' + encodeURIComponent(e.title) + '&dates=' + d + 'T103000/' + d + 'T104500&details=' + encodeURIComponent(e.details);
}
function calButtons(f) {
  return h('span', { class: 'calbtns' },
    h('button', { class: 'btn ghost small', type: 'button', onclick: function () { saveBlob('follow-up-' + String(f.cpName).replace(/[^A-Za-z0-9]+/g, '-').slice(0, 40) + '.ics', new Blob([icsFor(f)], { type: 'text/calendar' })); } }, 'Add to calendar'),
    h('a', { href: gcalUrl(f), target: '_blank', rel: 'noopener', class: 'small-link' }, 'Google Calendar'));
}

function draftKey() { return 'sampark_draft_' + (SM.me ? SM.me.id : ''); }
function readDraft() {
  try { var d = JSON.parse(localStorage.getItem(draftKey()) || 'null'); if (d && Date.now() - d.at < 3 * 86400000) return d; } catch (e) { }
  return null;
}

function fuGroups() {
  var list = SM.followUps || [], today = todayStr(), week = addDays(today, 7);
  return [{ key: 'overdue', label: 'Past date', items: list.filter(function (f) { return f.date < today; }) },
    { key: 'today', label: 'Today', items: list.filter(function (f) { return f.date === today; }) },
    { key: 'week', label: 'Next 7 days', items: list.filter(function (f) { return f.date > today && f.date <= week; }) }];
}

/** Full follow-up list, one group at a time. */
function smFollowUps(root, groupKey) {
  var me = SM.me;
  var body = h('div', { class: 'wrap' });
  clear(root);
  add(root, [topbar('My follow-ups', me.name, h('button', { class: 'link', onclick: function () { smHome(root); } }, 'Back')), demoBanner(), body]);
  function paint() {
    clear(body);
    var g = fuGroups(), cur = g.filter(function (x) { return x.key === groupKey; })[0] || g[0];
    add(body, h('div', { class: 'chips', style: { marginBottom: '12px' } }, g.map(function (x) {
      return h('button', { type: 'button', class: 'chip' + (x.key === cur.key ? ' on' : ''), onclick: function () { groupKey = x.key; paint(); } }, x.label + ' · ' + x.items.length);
    })));
    var card = h('div', { class: 'card' });
    add(body, card);
    if (!cur.items.length) { add(card, h('div', { class: 'muted' }, 'Nothing here.')); return; }
    cur.items.forEach(function (f) {
      var doneBtn = h('button', { class: 'btn ghost small', type: 'button' }, 'Done');
      var remarkIn = h('textarea', { rows: '2', placeholder: f.met ? 'What happened on the call? e.g. Will bring 2 clients for site visit on Sunday' : 'Why is this closed without a visit? e.g. CP not interested now' });
      var saveBtn = h('button', { class: 'btn small', type: 'button' }, 'Save');
      var nextIn = h('input', { type: 'date', min: addDays(todayStr(), 1) });
      var remarkBox = h('div', { class: 'fu-remark hidden' }, h('label', { class: 'req' }, 'Remark'), remarkIn,
        h('label', { style: { marginTop: '8px' } }, 'Next follow-up date (if the CP gave one)'), nextIn,
        h('div', { class: 'hint' }, 'Leave empty to close this follow-up. With a date, it moves to that day and stays in your list.'),
        h('div', { style: { display: 'flex', gap: '8px', marginTop: '8px' } }, saveBtn,
          h('button', { class: 'btn ghost small', type: 'button', onclick: function () { remarkBox.classList.add('hidden'); doneBtn.classList.remove('hidden'); } }, 'Cancel')));
      doneBtn.addEventListener('click', function () { doneBtn.classList.add('hidden'); remarkBox.classList.remove('hidden'); remarkIn.focus(); });
      saveBtn.addEventListener('click', function () {
        var remark = remarkIn.value.trim();
        if (!remark) { remarkIn.focus(); alertBox(remarkBox, 'Write a short remark first.'); return; }
        if (nextIn.value && nextIn.value <= todayStr()) { alertBox(remarkBox, 'Pick a next date after today, or leave it empty.'); return; }
        saveBtn.disabled = true; saveBtn.textContent = 'Saving…';
        api({ action: 'followUpDone', smId: me.id, pin: SM.pin, visitId: f.visitId, today: todayStr(), remark: remark, nextDate: nextIn.value }).then(function (r) {
          if (!r.ok) throw new Error(r.error);
          SM.followUps = r.followUps; paint();
        }).catch(function (e) { saveBtn.disabled = false; saveBtn.textContent = 'Save'; alertBox(remarkBox, e); });
      });
      var visitBtn = !f.met ? h('button', { class: 'btn accent small', type: 'button', onclick: function () { localStorage.removeItem(draftKey()); smVisitForm(root, null, f); } }, 'Start visit') : null;
      add(card, h('div', { class: 'fu' },
        h('div', { class: 'fu-main' }, h('b', {}, f.cpName), h('div', { class: 'hint' }, [f.kind, fmtDate(f.date), f.personName, f.personMobile, f.category].filter(String).join(' · ')),
          !f.met ? h('div', { class: 'hint', style: { color: 'var(--brand)' } }, 'Not met last time: the CP questionnaire is still pending.') : null),
        h('div', { class: 'fu-actions' },
          visitBtn,
          f.personMobile ? h('a', { class: 'btn ghost small', href: 'tel:' + f.personMobile }, 'Call') : null,
          doneBtn, calButtons(f)),
        remarkBox));
    });
  }
  paint();
  window.scrollTo(0, 0);
}

function smHome(root, flash) {
  var me = SM.me;
  var draft = readDraft();
  clear(root);
  var fuCard = h('div', { class: 'card' });
  (function () {
    var g = fuGroups();
    add(fuCard, [h('h2', {}, 'My follow-ups'),
      h('div', { class: 'fu-tiles' }, g.map(function (x) {
        return h('button', { type: 'button', class: 'fu-tile' + (x.key === 'overdue' && x.items.length ? ' late' : ''), onclick: function () { smFollowUps(root, x.key); } },
          h('div', { class: 'v' }, String(x.items.length)), h('div', { class: 'l' }, x.label));
      })),
      h('button', { class: 'btn ghost block', style: { marginTop: '10px' }, onclick: function () { smFollowUps(root, g[0].items.length ? 'overdue' : (g[1].items.length ? 'today' : 'week')); } }, 'Open follow-ups')]);
  })();
  add(root, [topbar(SM.boot.settings.eventName + ' · CP visit', me.name,
    h('button', { class: 'link', onclick: function () { localStorage.removeItem('sampark_sm'); smLogin(root); } }, 'Switch user')), demoBanner(),
  h('div', { class: 'wrap' },
    flash || null,
    h('div', { class: 'card' },
      h('div', { class: 'muted', style: { fontSize: '13px' } }, (me.role === 'Coach' ? [me.region, 'Coach'] : me.role === 'TL' ? [me.region, 'Team lead', me.coachName ? 'Coach: ' + me.coachName : '']
        : [me.region, me.tlName ? 'TL: ' + me.tlName : '', me.coachName ? 'Coach: ' + me.coachName : '']).filter(String).join(' · ')),
      h('div', { class: 'stats', style: { marginTop: '10px' } },
        h('div', { class: 'stat' }, h('div', { class: 'v' }, String(SM.stats.today || 0)), h('div', { class: 'l' }, 'FTD visits' + (SM.stats.dailyTarget ? ' · target ' + SM.stats.dailyTarget : ''))),
        h('div', { class: 'stat' }, h('div', { class: 'v' }, String(SM.stats.total || 0)), h('div', { class: 'l' }, 'LTD visits')),
        h('div', { class: 'stat' }, h('div', { class: 'v' }, String(SM.stats.metToday || 0)), h('div', { class: 'l' }, 'FTD CPs met')),
        h('div', { class: 'stat' }, h('div', { class: 'v' }, String(SM.stats.metTotal || 0)), h('div', { class: 'l' }, 'LTD unique CPs met'))),
      h('div', { class: 'hint', style: { marginTop: '6px' } }, 'FTD = today. LTD = all your Sampark visits till date.')),
    draft ? h('div', { class: 'note', style: { marginBottom: '12px' } }, h('b', {}, 'Unfinished visit' + (draft.cpName ? ': ' + draft.cpName : '') + '. '), 'Your answers are saved on this phone. ',
      h('div', { style: { display: 'flex', gap: '8px', marginTop: '8px' } },
        h('button', { class: 'btn small', onclick: function () { smVisitForm(root, draft); } }, 'Continue it'),
        h('button', { class: 'btn ghost small', onclick: function () { localStorage.removeItem(draftKey()); smHome(root, flash); } }, 'Discard'))) : null,
    h('button', { class: 'btn accent block', style: { fontSize: '17px', minHeight: '58px' }, onclick: function () { localStorage.removeItem(draftKey()); smVisitForm(root); } }, draft ? '+ Start a new CP visit' : '+ Log a CP visit'),
    fuCard,
    h('div', { class: 'note', style: { marginTop: '14px' } },
      h('b', {}, 'Before you start: '), 'take the selfie with the CP in the GPS camera app, at the CP office. Upload the original photo from your gallery, not a WhatsApp forward, so the location can be read.'))]);
}
function alertBox(parent, e) { var old = parent.querySelector(':scope > .err'); if (old) old.remove(); parent.appendChild(h('div', { class: 'err' }, String(e && e.message ? e.message : e))); }

/** start = an open revisit from My follow-ups: opens the form with that CP already picked. */
function smVisitForm(root, draft, start) {
  var b = SM.boot, me = SM.me;
  var region = me.region;
  var V = { clientId: draft && draft.clientId ? draft.clientId : samparkId('V'), outcome: 'Met', answers: {}, interestedLocations: [], gpsEdited: false };
  var device = null, photoState = { file: null, compressed: null, reading: false };
  getDeviceLocation(20000).then(function (d) { device = d; paintDevice(); });

  var form = h('div', { class: 'wrap' });
  var progress = h('div', { class: 'stepbar' });
  clear(root);
  add(root, [topbar('New CP visit', me.name + ' · ' + region, h('button', { class: 'link', onclick: function () { saveDraft(); smHome(root); } }, 'Close')), demoBanner(), progress, form]);

  /* ---- Step 1: CP and meeting ---- */
  var cpSearch = h('input', { type: 'text', placeholder: 'Type the CP name as per RERA', autocomplete: 'off' });
  var cpList = h('div', { class: 'suggest hidden' });
  var cpPicked = h('div', { class: 'hidden' });
  var newCpBox = h('div', { class: 'hidden' });
  var reraIn = h('input', { type: 'text', placeholder: 'Leave empty if not available' });
  var mmList = b.microMarkets.filter(function (m) { return m.region === region; }).map(function (m) { return m.name; });
  var mmIn = h('input', { type: 'text', placeholder: 'Area / micro market', list: 'mmlist' });
  var mmDl = h('datalist', { id: 'mmlist' }, mmList.map(function (m) { return h('option', { value: m }); }));
  var pickedCp = null;
  add(newCpBox, [h('div', { class: 'note' }, 'Not in our list, so this CP will be added as new.'),
    h('div', { class: 'field' }, h('label', {}, 'RERA number (optional)'), reraIn, h('div', { class: 'hint' }, 'Only if the CP has it handy. Not required.'))]);

  function showSuggestions() {
    var q = samparkNorm(cpSearch.value);
    clear(cpList);
    if (q.length < 2) { cpList.classList.add('hidden'); return; }
    var hits = b.cps.filter(function (c) { return samparkNorm(c.name).indexOf(q) >= 0 || (c.rera && samparkNorm(c.rera).indexOf(q) >= 0); });
    hits.sort(function (a, c) { return (a.region === region ? 0 : 1) - (c.region === region ? 0 : 1); });
    hits.slice(0, 8).forEach(function (c) {
      cpList.appendChild(h('div', { onclick: function () { pickCp(c); } }, h('b', {}, c.name), h('small', {}, [c.rera || 'No RERA on file', c.region, c.microMarket].filter(String).join(' · '))));
    });
    cpList.appendChild(h('div', { onclick: function () { pickCp(null); }, style: { color: 'var(--brand-2)', fontWeight: '600' } }, '+ Add "' + cpSearch.value.trim() + '" as a new CP'));
    cpList.classList.remove('hidden');
  }
  cpSearch.addEventListener('input', showSuggestions);
  function pickCp(c, noPrefill) {
    cpList.classList.add('hidden');
    pickedCp = c || null;
    V.cpId = c ? c.id : '';
    V.cpName = c ? c.name : cpSearch.value.trim();
    clear(cpPicked).className = 'picked';
    add(cpPicked, [h('div', {}, h('b', {}, V.cpName), h('div', { class: 'muted', style: { fontSize: '12.5px' } }, c ? [c.rera, c.region, c.microMarket].filter(String).join(' · ') : 'New CP')),
      h('button', { class: 'btn ghost small', type: 'button', onclick: function () { if (prefillNote) { finished = true; clearTimeout(saveT); localStorage.removeItem(draftKey()); smVisitForm(root); return; } V.cpId = ''; V.cpName = ''; pickedCp = null; cpPicked.className = 'hidden'; cpSearch.classList.remove('hidden'); newCpBox.classList.add('hidden'); cpSearch.focus(); } }, 'Change')]);
    if (c && c.qPending) add(cpPicked.firstChild, h('div', { class: 'pending' }, 'Not met on the last visit, so the CP questionnaire is still pending. If you meet the CP now, pick Met and it will be asked in full.'));
    cpSearch.classList.add('hidden');
    newCpBox.classList.toggle('hidden', !!c);
    if (c && c.microMarket) mmIn.value = c.microMarket;
    if (c && c.ownerName && !ownerIn.value) ownerIn.value = c.ownerName;
    if (c && c.ownerMobile && !ownerMobIn.value) ownerMobIn.value = c.ownerMobile;
    prefillNote = null;
    if (c && !noPrefill) loadLast(c);
  }
  /** Revisit: start from the CP's last met visit, so the SM only changes what is new. */
  var prefillNote = null;
  function loadLast(c) {
    var want = c.id;
    api({ action: 'cpLast', smId: me.id, pin: SM.pin, cpId: c.id, cpName: c.name }).then(function (r) {
      if (!r || !r.ok || !r.last || V.cpId !== want) return;
      var L = r.last;
      if (L.ownerName) ownerIn.value = L.ownerName;
      if (L.ownerMobile) ownerMobIn.value = L.ownerMobile;
      if (!personIn.value) personIn.value = L.personName; if (!mobIn.value) mobIn.value = String(L.personMobile || '').replace(/\D/g, '');
      if (!emailIn.value) emailIn.value = L.personEmail;
      metWith.set(L.metWith || ''); isHo.set(L.isHeadOffice || ''); hoIn.value = L.hoLocation || ''; hoBox.classList.toggle('hidden', L.isHeadOffice !== 'No');
      status.set(L.status || ''); intent.set(L.intent || ''); capability.set(L.capability || ''); suggest(); category.set(L.category || '');
      interested.set(L.interested || ''); locBox.classList.toggle('hidden', !L.interested || L.interested === 'No');
      var locs = String(L.interestedLocations || '').split(';').map(function (x) { return x.trim(); }).filter(function (x) { return x && x !== region; });
      otherAsk.set(L.otherCities || (locs.length ? 'Yes' : '')); if (homeHas) otherBox.classList.toggle('hidden', otherAsk.get() !== 'Yes');
      locGroup.set(locs); teamSize.set(L.teamSize || '');
      renderQuestions(L.answers || {});
      prefillNote = 'Filled in from the last visit on ' + fmtDate(L.visitDate) + (L.smName ? ' by ' + L.smName : '') + '. Change only what is new.';
      add(cpPicked.firstChild, h('div', { class: 'pending', style: { color: 'var(--ok, #1a7f37)' } }, prefillNote));
      paintPrefill();
    }).catch(function () { });
  }
  function paintPrefill() {
    [step3, step4, step5].forEach(function (st) {
      if (!st) return;
      var old = st.querySelector(':scope > .prefill'); if (old) old.remove();
      if (prefillNote) st.insertBefore(h('div', { class: 'note prefill' }, prefillNote), st.firstChild);
    });
  }

  var ownerIn = h('input', { type: 'text', placeholder: 'Owner or promoter name' });
  var ownerMobIn = h('input', { type: 'tel', inputmode: 'numeric', maxlength: '10', placeholder: '10-digit mobile (optional)' });
  var metWith = chipGroup(['Owner/Promoter', 'City head', 'Team lead', 'RM', 'Other'], { onchange: function (v) { if (v === 'Owner/Promoter') { if (!personIn.value) personIn.value = ownerIn.value; if (!mobIn.value) mobIn.value = ownerMobIn.value; } } });
  var personIn = h('input', { type: 'text', placeholder: 'Full name' });
  var mobIn = h('input', { type: 'tel', inputmode: 'numeric', maxlength: '10', placeholder: '10-digit mobile' });
  var emailIn = h('input', { type: 'email', placeholder: 'name@example.com' });
  var hoIn = h('input', { type: 'text', id: 'hoIn', placeholder: 'City and area' });
  var hoBox = h('div', { class: 'field hidden' }, h('label', { class: 'req' }, 'Where is the head office?'), hoIn);
  var isHo = chipGroup(['Yes', 'No'], { onchange: function (v) { hoBox.classList.toggle('hidden', v !== 'No'); } });

  var outcomeBox = h('div', { class: 'hidden' });
  var reschedIn = h('input', { type: 'date', value: addDays(todayStr(), 1) });
  var notMetIn = h('input', { type: 'text', placeholder: 'e.g. Owner travelling, office closed' });
  add(outcomeBox, [h('div', { class: 'row2' }, h('div', { class: 'field' }, h('label', {}, 'New visit date'), reschedIn), h('div', { class: 'field' }, h('label', {}, 'Reason'), notMetIn)),
    h('div', { class: 'hint' }, 'The new visit date shows in your follow-ups.')]);
  var contactBox = h('div', {},
    h('div', { class: 'row2' },
      h('div', { class: 'field' }, h('label', { class: 'req' }, 'Owner / promoter name'), ownerIn),
      h('div', { class: 'field' }, h('label', {}, 'Owner mobile'), ownerMobIn)),
    h('div', { class: 'field' }, h('label', { class: 'req' }, 'Meeting done with'), metWith),
    h('div', { class: 'field' }, h('label', { class: 'req' }, 'Name of the person met'), personIn),
    h('div', { class: 'row2' },
      h('div', { class: 'field' }, h('label', { class: 'req' }, 'Mobile'), mobIn),
      h('div', { class: 'field' }, h('label', {}, 'Email'), emailIn)),
    h('div', { class: 'field' }, h('label', { class: 'req' }, 'Is this the CP\'s head office?'), isHo), hoBox);
  function applyOutcome() {
    var met = V.outcome === 'Met';
    outcomeBox.classList.toggle('hidden', met);
    contactBox.classList.toggle('hidden', !met);
    paintProgress();
  }
  var outcome = chipGroup(['Met', 'CP not available', 'Rescheduled'], { value: 'Met', onchange: function (v) { V.outcome = v || 'Met'; applyOutcome(); } });
  var step1 = h('div', { class: 'card' },
    h('div', { class: 'field' }, h('label', { class: 'req' }, 'CP name (as per RERA)'), cpSearch, cpList, cpPicked, newCpBox),
    h('div', { class: 'field' }, h('label', {}, 'Micro market'), mmIn, mmDl),
    h('div', { class: 'field' }, h('label', { class: 'req' }, 'Visit outcome'), outcome), outcomeBox, contactBox);

  /* ---- Step 2: GPS photo ---- */
  var fileIn = h('input', { type: 'file', accept: 'image/*', class: 'hidden' });
  var photoBtn = h('button', { class: 'btn ghost block', type: 'button', onclick: function () { fileIn.click(); } }, 'Upload GPS photo (selfie with CP)');
  var preview = h('img', { class: 'photo-preview hidden', alt: 'Visit photo' });
  var readStatus = h('div', { class: 'hidden' });
  var latIn = h('input', { type: 'text', inputmode: 'decimal', placeholder: 'Latitude' });
  var lngIn = h('input', { type: 'text', inputmode: 'decimal', placeholder: 'Longitude' });
  var timeIn = h('input', { type: 'datetime-local' });
  var addrIn = h('input', { type: 'text', placeholder: 'Address from the photo' });
  [latIn, lngIn, timeIn, addrIn].forEach(function (el) { el.addEventListener('input', function () { V.gpsEdited = true; }); });
  var gpsBox = h('div', { class: 'gps-box hidden' },
    h('div', { class: 'lbl' }, 'Read from the photo (check and correct if needed)'),
    h('div', { class: 'row2' }, h('div', { class: 'field' }, h('label', {}, 'Latitude'), latIn), h('div', { class: 'field' }, h('label', {}, 'Longitude'), lngIn)),
    h('div', { class: 'field' }, h('label', {}, 'Photo date and time'), timeIn),
    h('div', { class: 'field', style: { marginBottom: '0' } }, h('label', {}, 'Address'), addrIn));
  var deviceLine = h('div', { class: 'hint', style: { marginTop: '8px' } });
  function paintDevice() {
    clear(deviceLine);
    if (device) add(deviceLine, [h('span', { class: 'badge good' }, 'Phone location captured'), ' ±' + device.acc + ' m']);
    else add(deviceLine, [h('span', { class: 'badge warn' }, 'Phone location not shared'), ' The phone\'s GPS is used to confirm the photo was taken here. Turn on location and allow it for this site when the browser asks, then ', h('a', { href: '#', onclick: function (e) { e.preventDefault(); deviceLine.textContent = 'Getting location…'; getDeviceLocation(20000).then(function (d) { device = d; paintDevice(); }); } }, 'try again'), '.']);
  }
  paintDevice();
  function toLocalInput(iso) {
    var d = new Date(iso); if (isNaN(d)) return '';
    var off = d.getTimezoneOffset();
    return new Date(d.getTime() - off * 60000).toISOString().slice(0, 16);
  }
  function setStatus(kind, html) { readStatus.className = kind; readStatus.innerHTML = html; }
  fileIn.addEventListener('change', function () {
    var f = fileIn.files && fileIn.files[0];
    if (!f) return;
    photoState.file = f; photoState.reading = true; photoState.compressed = null; V.gpsEdited = false;
    deviceLine.textContent = 'Getting phone location…';
    getDeviceLocation(20000).then(function (d) { if (d) device = d; paintDevice(); });
    preview.src = URL.createObjectURL(f); preview.classList.remove('hidden');
    photoBtn.textContent = 'Change photo';
    gpsBox.classList.add('hidden');
    setStatus('note', '<span class="spinner"></span> Reading location and time from the photo… (first time can take 10–20 seconds)');
    var exifP = Photo.readExif(f);
    var imgP = Photo.loadImage(f);
    Photo.hash(f).then(function (hs) { V.photoHash = hs; });
    imgP.then(function (img) { photoState.compressed = Photo.compress(img, 1600, 0.72); saveDraft(); });
    Promise.all([exifP, imgP]).then(function (r) {
      var ex = r[0], img = r[1];
      return Photo.ocr(img).catch(function (e) { return { error: e.message || String(e) }; }).then(function (oc) {
        var src = '';
        var lat = '', lng = '', time = '', addr = '';
        if (ex && ex.lat) { lat = ex.lat; lng = ex.lng; src = 'exif'; }
        if (ex && ex.time) time = ex.time;
        if (oc && !oc.error) {
          if (!lat && oc.lat && oc.lng) { lat = oc.lat; lng = oc.lng; src = 'ocr'; }
          if (oc.time) time = oc.time; // the strip time is what the SM sees, prefer it
          if (oc.address) addr = oc.address;
          if (!src && oc.time) src = 'ocr';
        }
        V.gpsSource = src || 'manual';
        latIn.value = lat; lngIn.value = lng; timeIn.value = time ? toLocalInput(time) : ''; addrIn.value = addr;
        gpsBox.classList.remove('hidden');
        if (lat && time) setStatus('ok', 'Location and time read from the photo' + (src === 'exif' ? ' (photo data)' : ' (photo text)') + '. Please check them.');
        else if (lat || time) setStatus('note', 'Read part of it. Please fill in what is missing from the strip on the photo.');
        else setStatus('err', 'Could not read the location from this photo. Type the Lat, Long, date and time shown on the photo strip. ' + (oc && oc.error ? '(' + esc(oc.error) + ')' : ''));
        photoState.reading = false;
        saveDraft();
      });
    }).catch(function (e) {
      photoState.reading = false;
      gpsBox.classList.remove('hidden');
      V.gpsSource = 'manual';
      setStatus('err', 'Could not open this photo: ' + esc(e.message || e));
    });
  });
  var step2 = h('div', { class: 'card' },
    h('div', { class: 'field' }, h('label', { class: 'req' }, 'GPS photo'), photoBtn, fileIn, preview, readStatus, gpsBox, deviceLine));

  /* ---- Step 3: Status and category ---- */
  var catHint = h('div', { class: 'hint' });
  var catOptions = ['P0', 'P1', 'P2', 'P3', 'P4'].filter(function (p) { return p !== 'P0' || me.role === 'Coach'; })
    .map(function (p) { return { value: p, label: [h('b', {}, p), h('small', {}, CATEGORY_INFO[p])] }; });
  var category = chipGroup(catOptions, { big: true });
  var status = chipGroup([
    { value: 'NEW', label: [h('b', {}, 'New / Dormant'), h('small', {}, 'No walk-ins or bookings with us yet, or stopped')] },
    { value: 'WALKIN', label: [h('b', {}, 'Walk-in active'), h('small', {}, 'Brought site visits, but no booking yet')] },
    { value: 'BOOKING', label: [h('b', {}, 'Booking active'), h('small', {}, 'A customer they brought has booked')] }
  ], { big: true, onchange: function () { renderQuestions(); } });
  function suggest() {
    var i = intent.get(), c = capability.get();
    if (!i || !c) { catHint.textContent = ''; return; }
    var p = c === 'High' ? (i === 'High' ? 'P1' : 'P2') : (i === 'High' ? 'P4' : 'P3');
    V.suggestedCategory = p;
    catHint.innerHTML = 'Suggested from intent and capability: <b>' + p + '</b>. Change it below if you judge differently.';
    if (!category.get() || category.get() !== p) category.set(p);
  }
  var intent = chipGroup(['High', 'Low'], { onchange: suggest });
  var capability = chipGroup(['High', 'Low'], { onchange: suggest });
  var step3 = h('div', { class: 'card' },
    h('div', { class: 'field' }, h('label', { class: 'req' }, 'CP status with ASL'), status),
    h('div', { class: 'row2' },
      h('div', { class: 'field' }, h('label', { class: 'req' }, 'Intent'), intent, h('div', { class: 'hint' }, 'Asks about launches, commits to walk-ins')),
      h('div', { class: 'field' }, h('label', { class: 'req' }, 'Capability'), capability, h('div', { class: 'hint' }, 'Team size, client base, past sales'))),
    h('div', { class: 'field' }, h('label', { class: 'req' }, 'CP category'), catHint, category));

  /* ---- Step 4: CP profile ---- */
  var locBox = h('div', { class: 'field hidden' });
  var locOptions = [];
  b.projects.forEach(function (p) { if (p.region && locOptions.indexOf(p.region) < 0) locOptions.push(p.region); });
  var homeHas = locOptions.indexOf(region) >= 0;
  var others = locOptions.filter(function (c) { return c !== region; });
  var locGroup = chipGroup(others, { multi: true, onchange: function () { citiesChanged(); } });
  var otherBox = h('div', { class: homeHas ? 'hidden' : '' }, h('label', { class: 'req' }, homeHas ? 'Which other cities?' : 'In which Arvind project cities do they want to work?'), locGroup,
    h('div', { class: 'hint' }, 'Only cities where Arvind SmartSpaces has projects. The list follows the Projects tab in admin.'));
  var otherAsk = chipGroup(['Yes', 'No'], { onchange: function (v) { otherBox.classList.toggle('hidden', v !== 'Yes'); citiesChanged(); } });
  add(locBox, homeHas ? [h('div', { class: 'field' }, h('label', { class: 'req' }, 'Besides ' + region + ', are they interested in other Arvind locations as well?'), otherAsk), otherBox] : [otherBox]);
  var interested = chipGroup(['Yes', 'Maybe', 'No'], { onchange: function (v) { locBox.classList.toggle('hidden', v === 'No' || !v); citiesChanged(); } });
  /** The CP's own city plus the other Arvind cities they are interested in. The project question lists projects of all of them. */
  function projectCities() {
    var keen = interested.get() && interested.get() !== 'No';
    var extra = keen && (!homeHas || otherAsk.get() === 'Yes') ? locGroup.get() : [];
    return [region].concat(extra.filter(function (c) { return c !== region; }));
  }
  var citiesKey = '';
  function citiesChanged() {
    var k = projectCities().join('|');
    if (k === citiesKey) return;
    citiesKey = k;
    if (typeof renderQuestions === 'function' && status.get() && b.questions.some(function (q) { return String(q.options || '').indexOf('{projects}') >= 0; })) renderQuestions();
  }
  var teamSize = chipGroup(['Individual CP', '2 to 5', '6 to 20', '21 to 50', '51 to 100', '100+']);
  var qProfile = h('div'), qStatus = h('div'), qFinal = h('div');
  var step4 = h('div', { class: 'card' },
    h('div', { class: 'field' }, h('label', { class: 'req' }, 'Interested to work with Arvind SmartSpaces?'), interested), locBox,
    h('div', { class: 'field' }, h('label', {}, 'CP team size'), teamSize), qProfile);
  var step5 = h('div', { class: 'card' }, qStatus);

  /* ---- Step 6: Wrap-up ---- */
  var followIn = h('input', { type: 'date', value: addDays(todayStr(), b.settings.followUpDays || 7) });
  var followBox = h('div', { class: 'field' }, h('label', {}, 'Follow-up call date'), followIn, h('div', { class: 'hint' }, 'Target: a follow-up call within 7 days of the visit. It appears in your follow-ups, and you can add it to your calendar.'));
  var summary = h('div', { class: 'summary' });
  var step6 = h('div', { class: 'card' }, qFinal, followBox, h('h3', { style: { marginTop: '14px' } }, 'Check before you submit'), summary);

  /* ---- Questions, split across steps 4, 5 and 6 ---- */
  var qWidgets = {}, qBlocks = [];
  function screenOf(q) { var s = String(q.screen || '').toLowerCase(); if (s === 'profile' || s === 'status' || s === 'final') return s; return q.status === 'ALL' ? 'profile' : 'status'; }
  function renderQuestions(prev) {
    var st = status.get();
    citiesKey = projectCities().join('|');
    var prevAnswers = prev || {};
    for (var k in qWidgets) prevAnswers[k] = qWidgets[k].get();
    [qProfile, qStatus, qFinal].forEach(clear);
    qWidgets = {}; qBlocks = [];
    if (!st) { qStatus.appendChild(h('div', { class: 'muted' }, 'Pick the CP status in step 3 first.')); return; }
    var qs = b.questions.filter(function (q) { return q.status === st; }).concat(b.questions.filter(function (q) { return q.status === 'ALL'; }));
    qs.forEach(function (q) {
      var w = questionWidget(q, projectCities(), b, prevAnswers[q.id]);
      qWidgets[q.id] = w;
      var num = h('span', { class: 'qn' });
      var el = h('div', { class: 'q' },
        h('div', { class: 'qt' + (truthy(q.required) ? ' req' : '') }, num, q.text),
        q.help ? h('div', { class: 'hint', style: { marginTop: '-4px', marginBottom: '6px' } }, q.help) : null,
        w.el);
      var sc = screenOf(q);
      qBlocks.push({ q: q, el: el, num: num, screen: sc });
      ({ profile: qProfile, status: qStatus, final: qFinal })[sc].appendChild(el);
    });
    if (!qStatus.firstChild) qStatus.appendChild(h('div', { class: 'muted' }, 'No extra questions for this status. Tap Next.'));
    refreshShown();
  }
  /** A question with showIf 'C8=Yes' appears only when C8 is answered Yes (and C8 itself is shown). */
  function qShown(q, seen) {
    var m = String(q.showIf || '').match(/^\s*([A-Za-z0-9]+)\s*=\s*(.+?)\s*$/);
    if (!m) return true;
    seen = seen || {};
    if (seen[q.id]) return true; seen[q.id] = 1;
    var parent = b.questions.filter(function (x) { return x.id === m[1]; })[0];
    if (!parent || !qWidgets[parent.id] || !qShown(parent, seen)) return false;
    var a = qWidgets[parent.id].get(), want = m[2].split('|').map(function (x) { return x.trim().toLowerCase(); });
    return (Array.isArray(a) ? a : [a]).some(function (x) { return want.indexOf(String(x).toLowerCase()) >= 0; });
  }
  function refreshShown() {
    var n = { profile: 0, status: 0, final: 0 };
    qBlocks.forEach(function (o) { var on = qShown(o.q); o.el.classList.toggle('hidden', !on); if (on) o.num.textContent = (++n[o.screen]) + '.'; });
  }
  [qProfile, qStatus, qFinal].forEach(function (c) { ['click', 'change', 'input'].forEach(function (ev) { c.addEventListener(ev, function () { setTimeout(refreshShown, 0); }); }); });
  function questionErrors(screen) {
    var errs = [];
    qBlocks.forEach(function (o) {
      if (o.screen !== screen || !qShown(o.q)) return;
      var a = qWidgets[o.q.id].get();
      var empty = a === '' || a === null || a === undefined || (Array.isArray(a) && !a.length);
      if (truthy(o.q.required) && empty) errs.push('Answer: ' + o.q.text);
    });
    return errs;
  }

  /* ---- Collect and check each step ---- */
  function met() { return V.outcome === 'Met'; }
  function check1() {
    var errs = [];
    if (!V.cpName) { if (cpSearch.value.trim()) pickCp(null); else errs.push('Enter the CP firm name.'); }
    V.rera = V.cpId ? '' : reraIn.value.trim();
    V.microMarket = mmIn.value.trim();
    V.ownerName = ownerIn.value.trim(); V.ownerMobile = ownerMobIn.value.replace(/\D/g, '');
    V.metWith = metWith.get(); V.personName = personIn.value.trim();
    V.personMobile = mobIn.value.replace(/\D/g, ''); V.personEmail = emailIn.value.trim();
    V.isHeadOffice = isHo.get(); V.hoLocation = V.isHeadOffice === 'No' ? hoIn.value.trim() : '';
    if (met()) {
      V.rescheduleDate = ''; V.notMetReason = '';
      if (!V.ownerName) errs.push('Enter the owner / promoter name.');
      if (V.ownerMobile && !/^[6-9]\d{9}$/.test(V.ownerMobile)) errs.push('Owner mobile should be 10 digits (or leave it empty).');
      if (!V.metWith) errs.push('Choose who the meeting was with.');
      if (!V.personName) errs.push('Enter the name of the person met.');
      if (!/^[6-9]\d{9}$/.test(V.personMobile)) errs.push('Enter a valid 10-digit mobile number.');
      if (V.personEmail && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(V.personEmail)) errs.push('Check the email address.');
      if (!V.isHeadOffice) errs.push('Answer: is this the head office?');
      if (V.isHeadOffice === 'No' && !V.hoLocation) errs.push('Enter the head office location.');
    } else { V.rescheduleDate = reschedIn.value; V.notMetReason = notMetIn.value.trim(); }
    return errs;
  }
  function check2() {
    var errs = [];
    if (!photoState.file) errs.push('Upload the GPS photo.');
    if (photoState.reading) errs.push('Wait a moment: the photo is still being read.');
    V.photoLat = latIn.value.trim() ? +latIn.value.trim() : '';
    V.photoLng = lngIn.value.trim() ? +lngIn.value.trim() : '';
    if (V.photoLat !== '' && !(V.photoLat >= -90 && V.photoLat <= 90)) errs.push('Latitude looks wrong.');
    if (V.photoLng !== '' && !(V.photoLng >= -180 && V.photoLng <= 180)) errs.push('Longitude looks wrong.');
    V.photoTime = timeIn.value ? new Date(timeIn.value).toISOString() : '';
    V.photoAddress = addrIn.value.trim();
    if (photoState.file && !photoState.reading && (V.photoLat === '' || !V.photoTime)) errs.push('Fill in the latitude, longitude and photo time from the photo strip.');
    return errs;
  }
  function check3() {
    var errs = [];
    V.status = status.get(); V.intent = intent.get(); V.capability = capability.get(); V.category = category.get();
    if (!V.status) errs.push('Choose the CP status.');
    if (!V.intent || !V.capability) errs.push('Rate intent and capability.');
    if (!V.category) errs.push('Choose the CP category.');
    return errs;
  }
  function check4() {
    var errs = [];
    V.interested = interested.get();
    var keen = V.interested && V.interested !== 'No';
    V.otherCities = keen && homeHas ? otherAsk.get() : '';
    V.interestedLocations = !keen ? [] : (homeHas ? [region] : []).concat(!homeHas || V.otherCities === 'Yes' ? locGroup.get() : []);
    V.teamSize = teamSize.get();
    if (!V.interested) errs.push('Answer: interested to work with ASL?');
    if (keen && homeHas && !V.otherCities) errs.push('Answer: are they interested in other Arvind locations as well?');
    if (keen && (!homeHas || V.otherCities === 'Yes') && !locGroup.get().length) errs.push('Pick the Arvind cities they are interested in.');
    return errs.concat(questionErrors('profile'));
  }
  function check5() { return questionErrors('status'); }
  function check6() { V.followUpDate = met() ? followIn.value : ''; return met() ? questionErrors('final') : []; }

  var steps = [
    { title: 'CP and meeting', el: step1, check: check1, show: function () { return true; } },
    { title: 'GPS photo', el: step2, check: check2, show: function () { return true; } },
    { title: 'Status and category', el: step3, check: check3, show: met },
    { title: 'CP profile', el: step4, check: check4, show: met },
    { title: 'Status questions', el: step5, check: check5, show: met },
    { title: 'Wrap-up and submit', el: step6, check: check6, show: function () { return true; } }
  ];
  steps.forEach(function (s) { s.el.classList.add('hidden'); form.appendChild(s.el); });
  var errBox = h('div', { class: 'hidden' });
  form.appendChild(errBox);
  var cur = 0;
  function visible() { return steps.filter(function (s) { return s.show(); }); }
  function paintProgress() {
    var vis = visible(), i = vis.indexOf(steps[cur]);
    clear(progress);
    add(progress, h('div', { class: 'in' },
      h('div', { class: 'stepnum' }, 'Step ' + (i + 1) + ' of ' + vis.length),
      h('div', { class: 'steptitle' }, steps[cur].title === 'Status questions' && status.get() ? SAMPARK_STATUSES[status.get()] + ' questions' : steps[cur].title),
      h('div', { class: 'bar' }, h('i', { style: { width: Math.round((i + 1) / vis.length * 100) + '%' } }))));
    backBtn.classList.toggle('hidden', cur === 0);
    nextBtn.textContent = steps[cur] === steps[5] ? 'Submit visit' : 'Next';
    nextBtn.className = 'btn ' + (steps[cur] === steps[5] ? 'accent' : '');
  }
  function go(to) {
    steps.forEach(function (s, i) { s.el.classList.toggle('hidden', i !== to); });
    cur = to; errBox.className = 'hidden';
    if (steps[cur] === steps[5]) { steps.forEach(function (s) { if (s.show() && s !== steps[5]) s.check(); }); paintSummary(); }
    paintProgress(); saveDraft();
    window.scrollTo(0, 0);
  }
  function showErrs(errs) {
    errBox.className = 'err';
    clear(errBox); add(errBox, [h('b', {}, 'Please fix these:'), h('ul', { style: { margin: '6px 0 0', paddingLeft: '18px' } }, errs.map(function (e) { return h('li', {}, e); }))]);
    errBox.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }
  var backBtn = h('button', { class: 'btn ghost', type: 'button' }, 'Back');
  var nextBtn = h('button', { class: 'btn', type: 'button' }, 'Next');
  backBtn.addEventListener('click', function () { for (var i = cur - 1; i >= 0; i--) if (steps[i].show()) return go(i); });
  nextBtn.addEventListener('click', function () {
    var errs = steps[cur].check();
    if (errs.length) return showErrs(errs);
    if (steps[cur] === steps[5]) return submitAll();
    for (var i = cur + 1; i < steps.length; i++) if (steps[i].show()) return go(i);
  });
  root.appendChild(h('div', { class: 'sticky-submit' }, h('div', { class: 'in stepnav' }, backBtn, nextBtn)));

  function paintSummary() {
    clear(summary);
    var rows = [['CP', V.cpName + (V.cpId ? '' : ' (new)')], ['Outcome', V.outcome + (V.rescheduleDate ? ', revisit ' + fmtDate(V.rescheduleDate) : '')],
      met() ? ['Met with', [V.metWith, V.personName, V.personMobile].filter(String).join(' · ')] : null,
      ['Photo', V.photoLat !== '' ? V.photoLat + ', ' + V.photoLng + (V.photoTime ? ' · ' + fmtDateTime(V.photoTime) : '') : 'missing'],
      met() ? ['Status / category', (SAMPARK_STATUSES[V.status] || '') + ' · ' + (V.category || '')] : null,
      met() ? ['Questions answered', String(qBlocks.filter(function (o) { if (!qShown(o.q)) return false; var a = qWidgets[o.q.id].get(); return !(a === '' || a === null || a === undefined || (Array.isArray(a) && !a.length)); }).length)] : null];
    rows.filter(Boolean).forEach(function (r) { add(summary, h('div', { class: 'kv' }, h('div', { class: 'k' }, r[0]), h('div', {}, r[1]))); });
    followBox.classList.toggle('hidden', !met());
    qFinal.classList.toggle('hidden', !met());
  }

  /* ---- Draft: saved on this phone at every step ---- */
  function answersNow() { var a = {}; for (var k in qWidgets) a[k] = qWidgets[k].get(); return a; }
  var finished = false;
  function saveDraft() {
    if (finished) return;
    try {
      var d = { at: Date.now(), clientId: V.clientId, step: cur, cpName: V.cpName || cpSearch.value.trim(), cp: pickedCp, cpText: cpSearch.value, rera: reraIn.value, mm: mmIn.value,
        outcome: V.outcome, resched: reschedIn.value, notMet: notMetIn.value, owner: ownerIn.value, ownerMob: ownerMobIn.value, metWith: metWith.get(), person: personIn.value,
        mob: mobIn.value, email: emailIn.value, isHo: isHo.get(), ho: hoIn.value, status: status.get(), intent: intent.get(), cap: capability.get(), cat: category.get(),
        interested: interested.get(), otherAsk: otherAsk.get(), locs: locGroup.get(), team: teamSize.get(), answers: answersNow(), follow: followIn.value,
        photo: photoState.compressed ? { b64: photoState.compressed.base64, mime: photoState.compressed.mime, hash: V.photoHash || '', lat: latIn.value, lng: lngIn.value, time: timeIn.value, addr: addrIn.value, src: V.gpsSource || '', edited: V.gpsEdited } : null };
      localStorage.setItem(draftKey(), JSON.stringify(d));
    } catch (e) { /* storage full: keep going without a draft */ }
  }
  var saveT = null;
  form.addEventListener('input', function () { clearTimeout(saveT); saveT = setTimeout(saveDraft, 800); });
  form.addEventListener('click', function () { clearTimeout(saveT); saveT = setTimeout(saveDraft, 800); });
  function restore(d) {
    if (d.cp) pickCp(d.cp, true); else if (d.cpName) { cpSearch.value = d.cpName; pickCp(null); reraIn.value = d.rera || ''; }
    mmIn.value = d.mm || mmIn.value;
    if (d.outcome) { outcome.set(d.outcome); V.outcome = d.outcome; }
    reschedIn.value = d.resched || reschedIn.value; notMetIn.value = d.notMet || '';
    ownerIn.value = d.owner || ''; ownerMobIn.value = d.ownerMob || ''; metWith.set(d.metWith || ''); personIn.value = d.person || '';
    mobIn.value = d.mob || ''; emailIn.value = d.email || ''; isHo.set(d.isHo || ''); hoIn.value = d.ho || ''; hoBox.classList.toggle('hidden', d.isHo !== 'No');
    status.set(d.status || ''); intent.set(d.intent || ''); capability.set(d.cap || ''); suggest(); category.set(d.cat || '');
    interested.set(d.interested || ''); locBox.classList.toggle('hidden', !d.interested || d.interested === 'No');
    otherAsk.set(d.otherAsk || ''); if (homeHas) otherBox.classList.toggle('hidden', d.otherAsk !== 'Yes');
    locGroup.set(d.locs || []); teamSize.set(d.team || '');
    renderQuestions(d.answers || {});
    if (d.follow) followIn.value = d.follow;
    if (d.photo) {
      photoState.file = { restored: true }; photoState.compressed = { base64: d.photo.b64, mime: d.photo.mime };
      V.photoHash = d.photo.hash; V.gpsSource = d.photo.src || 'manual'; V.gpsEdited = !!d.photo.edited;
      preview.src = 'data:' + d.photo.mime + ';base64,' + d.photo.b64; preview.classList.remove('hidden'); photoBtn.textContent = 'Change photo';
      latIn.value = d.photo.lat; lngIn.value = d.photo.lng; timeIn.value = d.photo.time; addrIn.value = d.photo.addr;
      gpsBox.classList.remove('hidden'); setStatus('note', 'Photo kept from your unfinished visit. Check the details below.');
    }
    applyOutcome();
    var to = Math.min(d.step || 0, 5);
    while (to > 0 && !steps[to].show()) to--;
    go(to);
  }

  function submitAll() {
    var all = [];
    steps.forEach(function (s, i) { if (s.show()) { var e = s.check(); if (e.length) all.push({ i: i, e: e }); } });
    if (all.length) { go(all[0].i); return showErrs(all[0].e); }
    V.answers = {};
    if (met()) qBlocks.forEach(function (o) {
      if (!qShown(o.q)) return;
      var a = qWidgets[o.q.id].get();
      if (!(a === '' || a === null || a === undefined || (Array.isArray(a) && !a.length))) V.answers[o.q.id] = a;
    });
    else { V.status = ''; V.intent = ''; V.capability = ''; V.category = ''; V.interested = ''; V.interestedLocations = []; V.otherCities = ''; V.teamSize = ''; }
    if (V.gpsEdited && V.gpsSource && V.gpsSource !== 'manual' && V.gpsSource.indexOf('+edited') < 0) V.gpsSource = V.gpsSource + '+edited';
    V.visitDate = todayStr();
    if (device) { V.deviceLat = device.lat; V.deviceLng = device.lng; V.deviceAccuracy = device.acc; }
    errBox.className = 'hidden';
    nextBtn.disabled = true; backBtn.disabled = true; nextBtn.innerHTML = '<span class="spinner"></span> Uploading…';
    var send = function () {
      var photo = photoState.compressed ? { base64: photoState.compressed.base64, mime: photoState.compressed.mime } : null;
      return api({ action: 'submitVisit', smId: me.id, pin: SM.pin, visit: V, photo: photo, today: todayStr() });
    };
    var wait = function () {
      if (!photoState.compressed) return new Promise(function (r) { setTimeout(r, 400); }).then(wait);
      return send();
    };
    wait().then(function (r) {
      if (!r.ok) throw new Error(r.error);
      finished = true; clearTimeout(saveT);
      localStorage.removeItem(draftKey());
      if (r.stats) SM.stats = r.stats; else if (!r.duplicate) { SM.stats.total++; SM.stats.today++; }
      if (r.followUps) SM.followUps = r.followUps;
      if (pickedCp) pickedCp.qPending = !met();
      var fu = met() ? (V.followUpDate ? { visitId: r.id, cpName: V.cpName, kind: 'Follow-up call', date: V.followUpDate, personName: V.personName, personMobile: V.personMobile, status: V.status, category: V.category, microMarket: V.microMarket } : null)
        : (V.rescheduleDate ? { visitId: r.id, cpName: V.cpName, kind: 'Revisit', date: V.rescheduleDate, personName: V.personName || V.ownerName, personMobile: V.personMobile || V.ownerMobile, microMarket: V.microMarket } : null);
      var msg = h('div', { class: 'ok' }, h('b', {}, 'Visit saved: ' + V.cpName + '.'),
        r.flags && r.flags.length ? h('div', { style: { marginTop: '6px', color: '#7a4a00' } }, 'Noted for review: ' + r.flags.join('; ') + '.') : null,
        fu ? h('div', { style: { marginTop: '8px' } }, fu.kind + ' on ' + fmtDate(fu.date) + ': ', calButtons(fu)) : null);
      window.scrollTo(0, 0);
      smHome(root, msg);
    }).catch(function (e) {
      nextBtn.disabled = false; backBtn.disabled = false; nextBtn.textContent = 'Try submitting again';
      errBox.className = 'err';
      errBox.textContent = 'Not saved: ' + (e && e.message ? e.message : e) + '. Check your internet and tap submit again; your answers are kept on this phone.';
    });
  }

  if (draft) restore(draft);
  else {
    if (start) {
      var sc = b.cps.filter(function (c) { return (start.cpId && c.id === start.cpId) || samparkNorm(c.name) === samparkNorm(start.cpName); })[0];
      if (sc) { sc.qPending = true; pickCp(sc); } else { cpSearch.value = start.cpName; pickCp(null); reraIn.value = start.rera || ''; add(cpPicked.firstChild, h('div', { class: 'pending' }, 'Not met on the last visit, so the CP questionnaire is still pending.')); }
      if (start.microMarket) mmIn.value = start.microMarket;
      if (start.personName && !personIn.value) personIn.value = start.personName;
      if (start.personMobile && !mobIn.value) mobIn.value = start.personMobile;
    }
    renderQuestions(); go(0);
  }
}

/** Builds an input for one question. Returns { el, get } */
function questionWidget(q, region, boot, prev) {
  var type = String(q.type || 'text');
  if (type === 'single' || type === 'multi' || type === 'yesno') {
    var opts = type === 'yesno' ? ['Yes', 'No'] : questionOptions(q, region, boot);
    var hasOther = opts.indexOf('Other') >= 0;
    var otherIn = h('input', { type: 'text', placeholder: 'Please specify', class: 'hidden', style: { marginTop: '8px' } });
    var prevOther = '';
    var prevVal = prev;
    if (prev !== undefined) {
      var arr = Array.isArray(prev) ? prev : [prev];
      arr = arr.map(function (x) { if (String(x).indexOf('Other: ') === 0) { prevOther = String(x).slice(7); return 'Other'; } return x; });
      prevVal = type === 'multi' ? arr : arr[0];
    }
    var many = opts.length > 8 && type === 'single';
    var cg;
    if (many) {
      cg = h('select', {}, h('option', { value: '' }, 'Choose one'), opts.map(function (o) { return h('option', { value: o }, o); }));
      if (prevVal) cg.value = prevVal;
      cg.addEventListener('change', function () { otherIn.classList.toggle('hidden', cg.value !== 'Other'); });
      cg.get = function () { return cg.value; };
    } else {
      cg = chipGroup(opts, {
        multi: type === 'multi', max: Number(q.maxPick) || 0, value: prevVal, toggle: true,
        onchange: function (v) { otherIn.classList.toggle('hidden', !(Array.isArray(v) ? v.indexOf('Other') >= 0 : v === 'Other')); }
      });
    }
    if (prevOther) { otherIn.value = prevOther; otherIn.classList.remove('hidden'); }
    var el = h('div', {}, cg, hasOther ? otherIn : null,
      type === 'multi' && Number(q.maxPick) ? h('div', { class: 'hint' }, 'Pick up to ' + q.maxPick) : null);
    return {
      el: el, get: function () {
        var v = cg.get();
        var fix = function (x) { return x === 'Other' && otherIn.value.trim() ? 'Other: ' + otherIn.value.trim() : x; };
        return Array.isArray(v) ? v.map(fix) : fix(v);
      }
    };
  }
  if (type === 'rating') {
    var rr = rangeOf(q, 1, 5), list = [];
    for (var i = rr[0]; i <= rr[1]; i++) list.push(String(i));
    var rg = chipGroup(list, { value: prev ? String(prev) : '', cls: 'rating', toggle: true });
    return { el: h('div', {}, rg, h('div', { class: 'hint' }, rr[0] + ' = poor, ' + rr[1] + ' = excellent')), get: function () { return rg.get() ? Number(rg.get()) : ''; } };
  }
  if (type === 'number') {
    var nr = rangeOf(q, 0, 100000);
    var n = h('input', { type: 'number', inputmode: 'numeric', min: String(nr[0]), max: String(nr[1]), value: prev !== undefined ? prev : '' });
    return { el: n, get: function () { return n.value === '' ? '' : Math.max(nr[0], Math.min(nr[1], Number(n.value))); } };
  }
  var ta = h('textarea', { placeholder: 'One or two lines, in the CP\'s words', maxlength: '200', style: { minHeight: '64px' } });
  if (prev) ta.value = prev;
  var cnt = h('div', { class: 'hint', style: { textAlign: 'right' } });
  var upd = function () { cnt.textContent = ta.value.length + ' / 200'; };
  ta.addEventListener('input', upd); upd();
  return { el: h('div', {}, ta, cnt), get: function () { return ta.value.trim(); } };
}
