/* ===== Sampark core: shared by Google Apps Script backend and the browser demo =====
 * Keep this file free of browser-only and Apps-Script-only APIs.
 * A "store" must provide: all(table), append(table,row), upsert(table,row), remove(table,id),
 * appendMany(table,rows), savePhoto(base64, mime, fileName, folderName) -> url, now() -> Date
 */
var SAMPARK_TABLES = {
  Settings: ['key', 'value', 'note'],
  Regions: ['id', 'name', 'partnersPlanned', 'dailyTarget', 'aliases', 'active', 'order'],
  People: ['id', 'name', 'role', 'region', 'reportsTo', 'mobile', 'pin', 'target', 'active'],
  MicroMarkets: ['id', 'region', 'name', 'active'],
  CPs: ['id', 'name', 'rera', 'region', 'microMarket', 'address', 'ownerName', 'ownerMobile', 'lat', 'lng', 'source', 'addedBy', 'addedAt'],
  Projects: ['id', 'region', 'name', 'location', 'type', 'stage', 'active', 'order'],
  Competitors: ['id', 'region', 'name', 'active'],
  Questions: ['id', 'status', 'order', 'text', 'type', 'options', 'maxPick', 'required', 'active', 'help', 'showIf', 'screen'],
  Visits: ['id', 'submittedAt', 'visitDate', 'smId', 'smName', 'smRole', 'tlName', 'coachName', 'region',
    'cpId', 'cpName', 'rera', 'microMarket', 'isNewCp', 'ownerName', 'ownerMobile', 'metWith', 'personName', 'personMobile',
    'personEmail', 'isHeadOffice', 'hoLocation', 'interested', 'interestedLocations', 'outcome', 'rescheduleDate',
    'notMetReason', 'teamSize', 'status', 'intent', 'capability', 'suggestedCategory', 'category', 'followUpDate',
    'answers', 'photoUrl', 'photoHash', 'photoLat', 'photoLng', 'photoTime', 'photoAddress', 'gpsSource',
    'gpsEdited', 'deviceLat', 'deviceLng', 'deviceAccuracy', 'distanceM', 'officeDistanceM', 'flags', 'reviewNote', 'otherCities', 'followUpDone', 'followUpRemark', 'followUpLastAt', 'followUpCount']
};

var SAMPARK_EDITABLE = ['Settings', 'Regions', 'People', 'MicroMarkets', 'CPs', 'Projects', 'Competitors', 'Questions', 'Visits'];

var SAMPARK_STATUSES = { NEW: 'New / Dormant', WALKIN: 'Walk-in active', BOOKING: 'Booking active' };

var SAMPARK_FLAGS = {
  PHOTO_OLD: 'Photo taken more than 24 h before submitting',
  PHOTO_FUTURE: 'Photo time is in the future',
  NO_GPS: 'No location on the photo',
  GPS_EDITED: 'Photo location or time typed by hand',
  NO_PHONE_LOCATION: 'Phone GPS not shared at submit',
  FAR_FROM_PHONE: 'Photo place far from phone GPS',
  FAR_FROM_OFFICE: 'Far from this CP\'s office seen earlier',
  DUP_PHOTO: 'Same photo uploaded before',
  CITY_MISMATCH: 'Photo city not in SM region',
  NOT_MET: 'CP not met'
};

function samparkId(prefix) {
  return prefix + Date.now().toString(36).toUpperCase() + Math.floor(Math.random() * 1296).toString(36).toUpperCase();
}

function samparkTruthy(v) {
  if (v === true) return true;
  var s = String(v === undefined || v === null ? '' : v).trim().toLowerCase();
  return s === 'true' || s === 'yes' || s === 'y' || s === '1';
}

function samparkHaversine(lat1, lng1, lat2, lng2) {
  var a1 = Number(lat1), o1 = Number(lng1), a2 = Number(lat2), o2 = Number(lng2);
  if (!isFinite(a1) || !isFinite(o1) || !isFinite(a2) || !isFinite(o2)) return null;
  if ((a1 === 0 && o1 === 0) || (a2 === 0 && o2 === 0)) return null;
  var R = 6371000, toR = Math.PI / 180;
  var dA = (a2 - a1) * toR, dO = (o2 - o1) * toR;
  var h = Math.sin(dA / 2) * Math.sin(dA / 2) + Math.cos(a1 * toR) * Math.cos(a2 * toR) * Math.sin(dO / 2) * Math.sin(dO / 2);
  return Math.round(2 * R * Math.asin(Math.sqrt(h)));
}

function samparkAddDays(ds, n) {
  var p = String(ds).split('-'); var d = new Date(Date.UTC(+p[0], +p[1] - 1, +p[2] + n));
  return d.toISOString().slice(0, 10);
}
function samparkNorm(s) {
  return String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
}

function samparkSeed() {
  var S = [
    ['eventName', 'Sampark', 'Shown at the top of every page'],
    ['adminPin', '', 'PIN for the admin portal (full access)'],
    ['viewerPin', '', 'PIN for managers: dashboard only, no edits'],
    ['requirePin', 'TRUE', 'TRUE = SMs must enter their PIN; FALSE = name only'],
    ['maxPhotoAgeHours', '24', 'Photo older than this is flagged'],
    ['maxDistanceM', '500', 'Photo vs phone location (metres) above this is flagged'],
    ['tzOffset', '+05:30', 'Time zone of photo times'],
    ['eventStart', '2026-12-28', 'First visit day'],
    ['eventEnd', '2027-01-13', 'Last visit day'],
    ['followUpDays', '7', 'Default follow-up date = visit + this many days'],
    ['escalateDays', '3', 'A follow-up overdue by this many days shows to the coach (TLs see every overdue follow-up)'],
    ['hcCategories', 'P0, P1', 'High-capability CPs: these CP categories count (comma separated, blank = not used)'],
    ['hcTeamSize', '21 to 50', 'High-capability CPs: team of this size or bigger (Individual CP, 2 to 5, 6 to 20, 21 to 50, 51 to 100, 100+; blank = not used)'],
    ['hcYearly', '50 to 100 Cr', 'High-capability CPs: yearly business of this or more (25 to 50 Cr, 50 to 100 Cr, 100 to 150 Cr, 150 Cr+; blank = not used)'],
    ['hcBookings', 'More than 10', 'High-capability CPs: bookings with ASL of this or more (2 to 3, 4 to 10, More than 10; blank = not used)'],
    ['hcMinMatch', '2', 'High-capability CPs: how many of the 4 checks above a CP must meet'],
  ].map(function (r) { return { key: r[0], value: r[1], note: r[2] }; });

  var regions = [
    ['Ahmedabad', 500, 5, 'Ahmedabad, Gandhinagar, Sanand, Bavla, Kalol, Mehsana', 1],
    ['Mumbai', 600, 6, 'Mumbai, Thane, Navi Mumbai, Panvel, Khopoli, Kalyan, Raigad', 2],
    ['Bangalore', 600, 6, 'Bangalore, Bengaluru, Devanahalli, Hosur', 3],
    ['Delhi', 75, 6, 'Delhi, Gurugram, Gurgaon, Noida, Ghaziabad, Faridabad', 4],
    ['Pune', 75, 6, 'Pune, Pimpri, Chinchwad, Hinjewadi', 5],
    ['Vadodara', 150, 4, 'Vadodara, Baroda', 6]
  ].map(function (r, i) {
    return { id: 'R' + (i + 1), name: r[0], partnersPlanned: r[1], dailyTarget: r[2], aliases: r[3], active: 'TRUE', order: r[4] };
  });

  // Source: ASL corporate presentation Nov 2026 and project pages. Stage: Launched or Upcoming.
  var projects = [
    ['Ahmedabad', 'Arvind Iconia', 'Vastrapur', '3 & 4 bed residences', 'Launched'],
    ['Ahmedabad', 'Arvind Sensora', 'Bavla, Metal Road', 'Residential plots', 'Launched'],
    ['Ahmedabad', 'Arvind Everland', 'Mankol, Sanand', 'Residential plots', 'Launched'],
    ['Ahmedabad', 'Arvind Aqua City', 'Kalyangadh', 'Plots and villas', 'Launched'],
    ['Ahmedabad', 'Arvind Uplands 3.0', 'Adroda', 'Residential plots', 'Launched'],
    ['Vadodara', 'Arvind Greenfields', 'Ajwa Road', 'Residential plots', 'Launched'],
    ['Bangalore', 'Arvind Sylva', 'Sarjapur Road', '3 & 4 bed residences', 'Launched'],
    ['Bangalore', 'Arvind Skycrest', 'Bannerghatta Road', '2, 3 & 4 bed residences', 'Launched'],
    ['Bangalore', 'Arvind The Park', 'Devanahalli', 'Villa plots', 'Launched'],
    ['Bangalore', 'Arvind Orchards', 'Devanahalli, STRR', 'Villa plots', 'Launched'],
    ['Bangalore', 'Arvind Forest Trails', 'Bangalore', 'Plotted development', 'Launched'],
    ['Bangalore', 'Arvind ITPL', 'ITPL Road, Whitefield', '3 & 4 bed residences', 'Upcoming'],
    ['Bangalore', 'Arvind Nagondanahalli', 'Nagondanahalli, Whitefield', 'High-rise residences', 'Upcoming'],
    ['Bangalore', 'Arvind Nallurhalli', 'Nallurhalli, Whitefield', 'Residences', 'Upcoming'],
    ['Bangalore', 'Arvind Mullur', 'Mullur, Sarjapur Road', 'Residences', 'Upcoming'],
    ['Mumbai', 'Arvind Khopoli', 'Khopoli', '92-acre plotted township', 'Upcoming'],
    ['Mumbai', 'Arvind Sigma', 'Goregaon West', 'High-rise residences (redevelopment)', 'Upcoming'],
    ['Mumbai', 'Arvind Harikripa', 'Santacruz', 'Residences (redevelopment)', 'Upcoming']
  ].map(function (r, i) {
    return { id: 'PR' + (i + 1), region: r[0], name: r[1], location: r[2], type: r[3], stage: r[4], active: 'TRUE', order: i + 1 };
  });

  var comp = {
    Ahmedabad: ['Adani Realty', 'Goyal & Co.', 'Shivalik Group', 'HN Safal', 'Bakeri Group', 'Sun Builders', 'Shilp Group', 'Ganesh Housing', 'Godrej Properties'],
    Vadodara: ['Vihav Group', 'Nilamber Group', 'Alembic Real Estate', 'Pancham Group', 'Vraj Group', 'BR Patel'],
    Bangalore: ['Prestige Group', 'Sobha', 'Brigade Group', 'Godrej Properties', 'Puravankara', 'Embassy Group', 'Total Environment', 'Mahindra Lifespaces'],
    Mumbai: ['Lodha', 'Godrej Properties', 'Oberoi Realty', 'Runwal', 'Hiranandani', 'Kalpataru', 'Rustomjee', 'Piramal Realty'],
    Pune: ['Kolte-Patil', 'Godrej Properties', 'Panchshil', 'VTP Realty', 'Pride Group', 'Kumar Properties', 'Goel Ganga'],
    Delhi: ['DLF', 'M3M', 'Godrej Properties', 'Signature Global', 'Sobha', 'Tata Housing', 'Max Estates', 'Smartworld']
  };
  var competitors = [];
  Object.keys(comp).forEach(function (rg) {
    comp[rg].forEach(function (n) { competitors.push({ id: 'C' + (competitors.length + 1), region: rg, name: n, active: 'TRUE' }); });
  });

  // [status, text, type, options, maxPick, required, help, showIf]  showIf = 'C8=Yes' shows the question only after that answer
  var Q = [
    ['NEW', 'Has this CP worked with ASL before?', 'single', 'Never; Yes, but stopped', '', 'TRUE'],
    ['NEW', 'Main reason they are not active with ASL', 'single', 'Not aware of our projects; No project in their area; Brokerage too low; Payout delays; Lead tagging disputes; Poor site or closing experience; Our price too high for their clients; Busy with other developers; Empanelment paperwork; Other', '', 'TRUE'],
    ['NEW', 'Tell us more, in the CP\'s words', 'text', '', '', 'FALSE'],
    ['NEW', 'What would get them to bring the first walk-in?', 'multi', 'Faster payout; Site visit for CP team; Project training; Marketing creatives; Nothing right now', '2', 'TRUE'],
    ['NEW', 'Walk-ins they commit to in the next 30 days', 'number', '0-50', '', 'TRUE'],
    ['WALKIN', 'Walk-ins they brought us in the last 3 months', 'single', '1 to 2; 3 to 5; 6 to 10; More than 10', '', 'TRUE'],
    ['WALKIN', 'Main reason those walk-ins have not booked', 'single', 'Price or budget mismatch; Preferred unit not available; Closing manager follow-up weak; Customer chose another developer; Loan or finance issue; Possession timeline; Customer still deciding; Other', '', 'TRUE'],
    ['WALKIN', 'CP\'s rating of our sales office experience', 'rating', '1-5', '', 'TRUE'],
    ['WALKIN', 'What would help convert their walk-ins?', 'multi', 'Price offer or scheme; Better closing manager follow-up; Joint closing meeting with CP; Project training; Home loan support', '2', 'TRUE'],
    ['WALKIN', 'A specific customer case or detail', 'text', '', '', 'FALSE'],
    ['WALKIN', 'Bookings they expect in the next 30 days', 'number', '0-20', '', 'TRUE'],
    ['BOOKING', 'Bookings done with ASL so far', 'single', '1; 2 to 3; 4 to 10; More than 10', '', 'TRUE'],
    ['BOOKING', 'Brokerage payout experience', 'single', 'On time; Delayed; Still pending', '', 'TRUE'],
    ['BOOKING', 'Share of their total business that goes to ASL', 'single', 'Under 10%; 10 to 25%; 25 to 50%; Over 50%', '', 'TRUE'],
    ['BOOKING', 'What would make them do more with ASL?', 'multi', 'Faster payout; More inventory; Co-marketing; Recognition', '2', 'TRUE'],
    ['BOOKING', 'Bookings they expect next quarter', 'number', '0-50', '', 'TRUE'],
    ['ALL', 'Approx. total business the CP does in a year', 'single', 'Under 25 Cr; 25 to 50 Cr; 50 to 100 Cr; 100 to 150 Cr; 150 Cr+', '', 'TRUE', 'Total sales value across all developers'],
    ['ALL', 'How do they get their customers? (mode of business)', 'multi', 'Digital marketing (Meta, Instagram); Google search ads (PPC); Property portals (99acres, MagicBricks, Housing); Word of mouth and referrals; Own customer database; Corporate tie-ups; Events and property expos; Walk-ins at their office; Other', '', 'TRUE'],
    ['ALL', 'Which ASL project fits their clients best?', 'multi', '{projects}', '', 'TRUE', 'Pick all that fit'],
    ['ALL', 'Which developers do they mostly sell today?', 'multi', '{competitors}; Other', '', 'FALSE'],
    ['ALL', 'What type of property do their customers buy?', 'multi', 'Vertical (apartments); Horizontal (villas, row houses); Plotted', '', 'TRUE', 'Pick all that apply'],
    ['ALL', 'Main budget segment of their customers', 'single', 'Under 50 L; 50 L to 1 Cr; 1 to 2 Cr; 2 to 3 Cr; Above 3 Cr', '', 'TRUE'],
    ['ALL', 'What matters most when they choose a developer?', 'multi', 'Payout time; Product and location; Brand; Closing team support; Marketing support; Lead protection', '2', 'TRUE'],
    ['ALL', 'Do they work with NRI customers?', 'yesno', '', '', 'TRUE'],
    ['ALL', 'Are NRIs a focus for them or do they come organically?', 'single', 'Focus; Organic', '', 'TRUE', 'Focus = they actively target NRI buyers. Organic = NRIs come on their own.', 'C8=Yes'],
    ['ALL', 'Do they have an office outside India?', 'yesno', '', '', 'TRUE', '', 'C9=Focus'],
    ['ALL', 'Where is their international office?', 'text', '', '', 'TRUE', 'City and country', 'C10=Yes'],
    ['ALL', 'When will they start a campaign with ASL?', 'single', 'Already running; Within 15 days; Within a month; 1 to 3 months; Not decided yet', '', 'TRUE'],
    ['ALL', 'Feedback or ask for ASL, in their words', 'text', '', '', 'FALSE']
  ];
  var counters = { NEW: 0, WALKIN: 0, BOOKING: 0, ALL: 0 };
  var prefix = { NEW: 'N', WALKIN: 'W', BOOKING: 'B', ALL: 'C' };
  var questions = Q.map(function (q) {
    counters[q[0]]++;
    return { id: prefix[q[0]] + counters[q[0]], status: q[0], order: counters[q[0]], text: q[1], type: q[2], options: q[3], maxPick: q[4], required: q[5], active: 'TRUE', help: q[6] || '', showIf: q[7] || '', screen: q[0] !== 'ALL' ? 'status' : (q[1].indexOf('Which ASL project') === 0 ? 'status' : (counters.ALL >= 8 ? 'final' : 'profile')) };
  });

  return { Settings: S, Regions: regions, Projects: projects, Competitors: competitors, Questions: questions, People: [], MicroMarkets: [], CPs: [], Visits: [] };
}

function SamparkCore(store) {
  function settings() {
    var m = {};
    store.all('Settings').forEach(function (r) { m[String(r.key)] = r.value; });
    return m;
  }
  function active(rows) { return rows.filter(function (r) { return r.active === undefined || r.active === '' || samparkTruthy(r.active); }); }
  function byOrder(a, b) { return (Number(a.order) || 0) - (Number(b.order) || 0); }
  function err(msg) { return { ok: false, error: msg }; }
  function role(pin) {
    var s = settings();
    pin = String(pin || '').trim();
    if (!pin) return null;
    if (String(s.adminPin || '').trim() && pin === String(s.adminPin).trim()) return 'admin';
    if (String(s.viewerPin || '').trim() && pin === String(s.viewerPin).trim()) return 'viewer';
    return null;
  }
  function personById(id) {
    var p = store.all('People').filter(function (x) { return String(x.id) === String(id); });
    return p.length ? p[0] : null;
  }
  function publicPerson(p) {
    var tl = p.reportsTo ? personById(p.reportsTo) : null;
    var coach = tl && tl.reportsTo ? personById(tl.reportsTo) : null;
    if (String(p.role) === 'TL') { coach = tl; tl = p; }
    if (String(p.role) === 'Coach') { coach = p; tl = null; }
    return { id: p.id, name: p.name, role: p.role, region: p.region, tlName: tl ? tl.name : '', coachName: coach ? coach.name : '' };
  }
  function checkSm(smId, pin) {
    var p = personById(smId);
    if (!p || !samparkTruthy(p.active === '' || p.active === undefined ? 'TRUE' : p.active)) return { error: 'Name not found. Ask your admin to add you.' };
    var s = settings();
    if (samparkTruthy(s.requirePin === undefined || s.requirePin === '' ? 'TRUE' : s.requirePin)) {
      if (!String(p.pin || '').trim()) return { error: 'No PIN is set for you yet. Ask your admin.' };
      if (String(p.pin).trim() !== String(pin || '').trim()) return { error: 'Wrong PIN.' };
    }
    return { person: p };
  }

  function bootstrap() {
    var s = settings();
    var people = active(store.all('People')).filter(function (p) { return ['SM', 'TL', 'Coach'].indexOf(String(p.role)) >= 0; })
      .map(publicPerson).sort(function (a, b) { return String(a.name).localeCompare(String(b.name)); });
    // CPs visited at least once but never met: their questionnaire is still pending.
    var seen = {}, metOnce = {};
    store.all('Visits').forEach(function (v) { var k = v.cpId || samparkNorm(v.cpName); seen[k] = 1; if (String(v.outcome || 'Met') === 'Met') metOnce[k] = 1; });
    var cps = store.all('CPs').map(function (c) { return { id: c.id, name: c.name, rera: c.rera, region: c.region, microMarket: c.microMarket, ownerName: c.ownerName, ownerMobile: c.ownerMobile || '', qPending: !!(seen[c.id] && !metOnce[c.id]) }; });
    return {
      ok: true,
      settings: {
        eventName: s.eventName || 'Sampark',
        requirePin: samparkTruthy(s.requirePin === undefined || s.requirePin === '' ? 'TRUE' : s.requirePin),
        maxPhotoAgeHours: Number(s.maxPhotoAgeHours) || 24,
        maxDistanceM: Number(s.maxDistanceM) || 500,
        tzOffset: s.tzOffset || '+05:30',
        followUpDays: Number(s.followUpDays) || 7
      },
      regions: active(store.all('Regions')).sort(byOrder).map(function (r) { return { id: r.id, name: r.name }; }),
      people: people,
      microMarkets: active(store.all('MicroMarkets')).map(function (m) { return { region: m.region, name: m.name }; }),
      projects: active(store.all('Projects')).sort(byOrder).map(function (p) { return { region: p.region, name: p.name, location: p.location, type: p.type, stage: p.stage }; }),
      competitors: active(store.all('Competitors')).map(function (c) { return { region: c.region, name: c.name }; }),
      questions: active(store.all('Questions')).sort(byOrder),
      cps: cps
    };
  }

  function login(req) {
    var c = checkSm(req.smId, req.pin);
    if (c.error) return err(c.error);
    return { ok: true, person: publicPerson(c.person), stats: smStats(c.person, req.today), followUps: followUps(c.person, req.today) };
  }
  /** The SM's open follow-ups: latest visit per CP with a follow-up or revisit date, not yet marked done. */
  function followUps(p, today) {
    today = String(today || '');
    var latest = {};
    store.all('Visits').forEach(function (v) {
      if (String(v.smId) !== String(p.id)) return;
      var k = v.cpId || samparkNorm(v.cpName);
      if (!latest[k] || String(latest[k].submittedAt) < String(v.submittedAt)) latest[k] = v;
    });
    var horizon = today ? samparkAddDays(today, 7) : '9999';
    return Object.keys(latest).map(function (k) { return latest[k]; }).filter(function (v) {
      var met = String(v.outcome || 'Met') === 'Met';
      var d = met ? String(v.followUpDate || '') : String(v.rescheduleDate || v.followUpDate || '');
      return d && !String(v.followUpDone || '') && d <= horizon;
    }).map(function (v) {
      var met = String(v.outcome || 'Met') === 'Met';
      return { visitId: v.id, cpName: v.cpName, kind: met ? 'Follow-up call' : 'Revisit', date: met ? String(v.followUpDate) : String(v.rescheduleDate || v.followUpDate),
        personName: v.personName || v.ownerName || '', personMobile: String(v.personMobile || v.ownerMobile || '').replace(/\D/g, ''), status: v.status || '', category: v.category || '', microMarket: v.microMarket || '',
        met: met, cpId: v.cpId || '', rera: v.rera || '', region: v.region || '' };
    }).sort(function (a, b) { return a.date < b.date ? -1 : 1; }).slice(0, 40);
  }
  function followUpDone(req) {
    var c = checkSm(req.smId, req.pin);
    if (c.error) return err(c.error);
    var v = store.all('Visits').filter(function (x) { return String(x.id) === String(req.visitId) && String(x.smId) === String(req.smId); })[0];
    if (!v) return err('Visit not found.');
    var remark = String(req.remark || '').trim().replace(/\s+/g, ' ');
    var today = String(req.today || '') || store.now().toISOString().slice(0, 10);
    var next = String(req.nextDate || '').slice(0, 10);
    if (req.undo) { v.followUpDone = ''; store.upsert('Visits', v); return { ok: true, followUps: followUps(c.person, req.today) }; }
    if (!remark) return err('Add a remark: what happened on the follow-up.');
    if (next && !/^\d{4}-\d{2}-\d{2}$/.test(next)) return err('The next follow-up date is not valid.');
    if (next && next <= today) return err('The next follow-up date must be after today.');
    // Every call adds one line to the history, newest first: "2026-12-19: remark (next 2026-12-24)".
    var line = today + ': ' + remark.slice(0, 500) + (next ? ' (next ' + next + ')' : '');
    v.followUpRemark = (line + (v.followUpRemark ? '\n' + v.followUpRemark : '')).slice(0, 4000);
    v.followUpLastAt = today;
    v.followUpCount = (Number(v.followUpCount) || 0) + 1;
    if (next) {
      // The CP gave another date: the same follow-up moves to it and stays open.
      if (String(v.outcome || 'Met') === 'Met') v.followUpDate = next; else v.rescheduleDate = next;
      v.followUpDone = '';
    } else v.followUpDone = today;
    store.upsert('Visits', v);
    return { ok: true, followUps: followUps(c.person, req.today) };
  }
  /** The CP's latest visit where it was met (by any SM), so a revisit starts from what is already known. */
  function cpLast(req) {
    var c = checkSm(req.smId, req.pin);
    if (c.error) return err(c.error);
    var key = String(req.cpId || ''), nm = samparkNorm(req.cpName || '');
    var last = null;
    store.all('Visits').forEach(function (v) {
      if (String(v.outcome || 'Met') !== 'Met') return;
      if (!(key && String(v.cpId) === key) && !(nm && samparkNorm(v.cpName) === nm)) return;
      if (!last || String(last.submittedAt) < String(v.submittedAt)) last = v;
    });
    if (!last) return { ok: true, last: null };
    var a = {}; try { a = JSON.parse(last.answers || '{}'); } catch (e) { }
    var pick = ['visitDate', 'smName', 'ownerName', 'ownerMobile', 'metWith', 'personName', 'personMobile', 'personEmail', 'isHeadOffice', 'hoLocation', 'interested', 'interestedLocations', 'otherCities', 'teamSize', 'status', 'intent', 'capability', 'category'];
    var out = { answers: a };
    pick.forEach(function (k) { out[k] = last[k] === undefined || last[k] === null ? '' : String(last[k]).replace(/^'/, ''); });
    return { ok: true, last: out };
  }
  /** FTD = for the day, LTD = life till date, for one SM. */
  function smStats(p, today) {
    today = String(today || '');
    var mine = store.all('Visits').filter(function (v) { return String(v.smId) === String(p.id); });
    var met = mine.filter(function (v) { return String(v.outcome || 'Met') === 'Met'; });
    var uniq = function (a) { var o = {}; a.forEach(function (v) { o[v.cpId || v.cpName] = 1; }); return Object.keys(o).length; };
    var reg = store.all('Regions').filter(function (r) { return String(r.name) === String(p.region); })[0];
    return { today: mine.filter(function (v) { return String(v.visitDate) === today; }).length, total: mine.length,
      metToday: uniq(met.filter(function (v) { return String(v.visitDate) === today; })), metTotal: uniq(met),
      dailyTarget: reg ? Number(reg.dailyTarget) || 0 : 0 };
  }

  function submitVisit(req) {
    var c = checkSm(req.smId, req.pin);
    if (c.error) return err(c.error);
    var sm = publicPerson(c.person);
    var v = req.visit || {};
    var s = settings();
    if (!String(v.cpName || '').trim()) return err('CP name is missing.');
    var now = store.now();
    var visits = store.all('Visits');
    if (v.clientId) {
      var dupe = visits.filter(function (x) { return String(x.id) === String(v.clientId); });
      if (dupe.length) return { ok: true, id: dupe[0].id, duplicate: true, stats: smStats(c.person, req.today), followUps: followUps(c.person, req.today) };
    }
    var cps = store.all('CPs');
    var cp = null;
    if (v.cpId) cp = cps.filter(function (x) { return String(x.id) === String(v.cpId); })[0] || null;
    if (!cp && v.rera) cp = cps.filter(function (x) { return x.rera && samparkNorm(x.rera) === samparkNorm(v.rera); })[0] || null;
    if (!cp) cp = cps.filter(function (x) { return samparkNorm(x.name) === samparkNorm(v.cpName) && String(x.region) === String(sm.region); })[0] || null;
    var isNewCp = false;
    if (!cp) {
      isNewCp = true;
      cp = { id: samparkId('CP'), name: String(v.cpName).trim(), rera: v.rera || '', region: sm.region, microMarket: v.microMarket || '', address: v.photoAddress || '', ownerName: v.ownerName || '', ownerMobile: v.ownerMobile ? String(v.ownerMobile) : '', lat: '', lng: '', source: 'SM', addedBy: sm.name, addedAt: now.toISOString() };
      store.append('CPs', cp);
    }

    var flags = [];
    var met = String(v.outcome || 'Met') === 'Met';
    if (!met) flags.push('NOT_MET');
    var hasGps = v.photoLat !== '' && v.photoLat !== undefined && v.photoLat !== null && isFinite(Number(v.photoLat)) && Number(v.photoLat) !== 0;
    if (!hasGps) flags.push('NO_GPS');
    if (samparkTruthy(v.gpsEdited) || v.gpsSource === 'manual') flags.push('GPS_EDITED');
    if (v.photoTime) {
      var pt = new Date(v.photoTime).getTime();
      if (isFinite(pt)) {
        var ageH = (now.getTime() - pt) / 3600000;
        if (ageH > (Number(s.maxPhotoAgeHours) || 24)) flags.push('PHOTO_OLD');
        if (ageH < -0.25) flags.push('PHOTO_FUTURE');
      }
    }
    var dist = null;
    if (v.deviceLat === '' || v.deviceLat === undefined || v.deviceLat === null) flags.push('NO_PHONE_LOCATION');
    else if (hasGps) {
      dist = samparkHaversine(v.photoLat, v.photoLng, v.deviceLat, v.deviceLng);
      if (dist !== null && dist > (Number(s.maxDistanceM) || 500)) flags.push('FAR_FROM_PHONE');
    }
    var officeDist = null;
    if (hasGps && cp.lat !== '' && cp.lat !== undefined && cp.lat !== null && !isNewCp) {
      officeDist = samparkHaversine(v.photoLat, v.photoLng, cp.lat, cp.lng);
      if (officeDist !== null && officeDist > (Number(s.maxDistanceM) || 500)) flags.push('FAR_FROM_OFFICE');
    }
    if (v.photoHash) {
      var used = visits.filter(function (x) { return x.photoHash && String(x.photoHash) === String(v.photoHash); });
      if (used.length) flags.push('DUP_PHOTO');
    }
    if (v.photoAddress) {
      var rg = store.all('Regions').filter(function (r) { return String(r.name) === String(sm.region); })[0];
      if (rg) {
        var names = String(rg.aliases || rg.name).split(',').map(function (x) { return x.trim().toLowerCase(); }).filter(String);
        names.push(String(rg.name).toLowerCase());
        var addr = String(v.photoAddress).toLowerCase();
        if (!names.some(function (n) { return addr.indexOf(n) >= 0; })) flags.push('CITY_MISMATCH');
      }
    }
    // Save CP office pin from its first located, met visit at the head office
    if (hasGps && met && (cp.lat === '' || cp.lat === undefined || cp.lat === null)) {
      cp.lat = v.photoLat; cp.lng = v.photoLng;
      if (!cp.address && v.photoAddress) cp.address = v.photoAddress;
      if (!cp.ownerName && v.ownerName) cp.ownerName = v.ownerName;
      if (!cp.ownerMobile && v.ownerMobile) cp.ownerMobile = String(v.ownerMobile);
      store.upsert('CPs', cp);
    }

    var photoUrl = '';
    if (req.photo && req.photo.base64) {
      var fname = [now.toISOString().slice(0, 10), sm.name, cp.name].join(' - ').replace(/[\\/:*?"<>|]/g, '_') + '.jpg';
      photoUrl = store.savePhoto(req.photo.base64, req.photo.mime || 'image/jpeg', fname, sm.region || 'Other');
    }

    var row = {
      id: v.clientId || samparkId('V'),
      submittedAt: now.toISOString(),
      visitDate: v.visitDate || now.toISOString().slice(0, 10),
      smId: c.person.id, smName: sm.name, smRole: sm.role, tlName: sm.tlName, coachName: sm.coachName, region: sm.region,
      cpId: cp.id, cpName: cp.name, rera: v.rera || cp.rera || '', microMarket: v.microMarket || cp.microMarket || '', isNewCp: isNewCp ? 'TRUE' : 'FALSE',
      ownerName: v.ownerName || '', ownerMobile: v.ownerMobile ? String(v.ownerMobile) : '', metWith: v.metWith || '', personName: v.personName || '', personMobile: v.personMobile ? String(v.personMobile) : '',
      personEmail: v.personEmail || '', isHeadOffice: v.isHeadOffice || '', hoLocation: v.hoLocation || '',
      interested: v.interested || '', interestedLocations: (v.interestedLocations || []).join('; '), otherCities: v.otherCities || '',
      outcome: v.outcome || 'Met', rescheduleDate: v.rescheduleDate || '', notMetReason: v.notMetReason || '', teamSize: v.teamSize || '',
      status: met ? (v.status || '') : '', intent: met ? (v.intent || '') : '', capability: met ? (v.capability || '') : '',
      suggestedCategory: met ? (v.suggestedCategory || '') : '', category: met ? (v.category || '') : '', followUpDate: v.followUpDate || '',
      answers: met ? JSON.stringify(v.answers || {}) : '{}',
      photoUrl: photoUrl, photoHash: v.photoHash || '', photoLat: hasGps ? v.photoLat : '', photoLng: hasGps ? v.photoLng : '',
      photoTime: v.photoTime || '', photoAddress: v.photoAddress || '', gpsSource: v.gpsSource || '', gpsEdited: samparkTruthy(v.gpsEdited) ? 'TRUE' : 'FALSE',
      deviceLat: v.deviceLat === undefined ? '' : v.deviceLat, deviceLng: v.deviceLng === undefined ? '' : v.deviceLng, deviceAccuracy: v.deviceAccuracy || '',
      distanceM: dist === null ? '' : dist, officeDistanceM: officeDist === null ? '' : officeDist, flags: flags.join(', '), reviewNote: ''
    };
    store.append('Visits', row);
    // A visit where the CP was finally met closes this SM's open revisits for the same CP.
    if (met) visits.forEach(function (x) {
      if (x === row || String(x.smId) !== String(row.smId) || String(x.outcome || 'Met') === 'Met' || String(x.followUpDone || '')) return;
      if ((row.cpId && String(x.cpId) === String(row.cpId)) || samparkNorm(x.cpName) === samparkNorm(row.cpName)) {
        x.followUpDone = String(req.today || '') || now.toISOString().slice(0, 10);
        var t0 = String(req.today || '') || now.toISOString().slice(0, 10);
        x.followUpRemark = (t0 + ': Revisited and met. Questionnaire filled in that visit.' + (x.followUpRemark ? '\n' + x.followUpRemark : '')).slice(0, 4000);
        x.followUpLastAt = t0;
        store.upsert('Visits', x);
      }
    });
    return { ok: true, id: row.id, flags: flags.map(function (f) { return SAMPARK_FLAGS[f] || f; }), stats: smStats(c.person, req.today), followUps: followUps(c.person, req.today) };
  }

  /** Coach or TL dashboard access: their own name + their PIN. Returns the people and regions they may see. */
  function scopeFor(personId, pin) {
    var p = personById(personId);
    if (!p || !samparkTruthy(p.active === '' || p.active === undefined ? 'TRUE' : p.active)) return null;
    if (['Coach', 'TL'].indexOf(String(p.role)) < 0) return null;
    if (!String(p.pin || '').trim() || String(p.pin).trim() !== String(pin || '').trim()) return null;
    // Region is a hard boundary: a coach or TL only sees people, CPs and visits of their own region(s).
    // Coach = everyone in their region plus the regions of the TLs who report to them. TL = themselves + the people who report to them (directly or below) in their region.
    var people = store.all('People');
    var home = String(p.region || '');
    var ids = {}; ids[p.id] = 1;
    var regions = {};
    if (home) regions[home] = 1;
    if (String(p.role) === 'Coach') {
      // A coach also covers the region of any TL who reports to them (e.g. Vadodara TL -> Ahmedabad coach).
      people.forEach(function (x) { if (x.reportsTo === p.id && String(x.role) === 'TL' && x.region) regions[x.region] = 1; });
      people.forEach(function (x) { if (x.region && regions[x.region]) ids[x.id] = 1; });
    } else {
      var added = true;
      while (added) {
        added = false;
        people.forEach(function (x) { if (!ids[x.id] && ids[x.reportsTo] && String(x.region || '') === home) { ids[x.id] = 1; added = true; } });
      }
    }
    return { role: String(p.role) === 'Coach' ? 'coach' : 'tl', person: p, ids: ids, regions: regions };
  }

  function adminLogin(req) {
    if (req.personId) {
      var sc = scopeFor(req.personId, req.adminPin);
      if (!sc) return err('Name or PIN not right. Only coaches and team leads can open the dashboard with their name.');
      return { ok: true, role: sc.role };
    }
    var r = role(req.adminPin);
    if (!r) return err('Wrong PIN.');
    return { ok: true, role: r };
  }

  function adminData(req) {
    var sc = null, r;
    if (req.personId) {
      sc = scopeFor(req.personId, req.adminPin);
      if (!sc) return err('Name or PIN not right.');
      r = sc.role;
    } else {
      r = role(req.adminPin);
      if (!r) return err('Wrong PIN.');
    }
    var out = { ok: true, role: r, tables: {} };
    ['Regions', 'People', 'MicroMarkets', 'CPs', 'Projects', 'Competitors', 'Questions', 'Visits'].forEach(function (t) {
      var rows = store.all(t);
      if (t === 'People' && r !== 'admin') rows = rows.map(function (p) { var q = {}; for (var k in p) q[k] = p[k]; q.pin = ''; return q; });
      if (sc) {
        if (t === 'People') rows = rows.filter(function (p) { return sc.ids[p.id]; });
        if (t === 'Visits') rows = rows.filter(function (v) { return sc.ids[v.smId] && sc.regions[v.region]; });
        if (t === 'CPs' || t === 'Regions' || t === 'MicroMarkets') rows = rows.filter(function (x) { return sc.regions[t === 'Regions' ? x.name : x.region]; });
      }
      out.tables[t] = rows;
    });
    var s = store.all('Settings').slice();
    var have = {}; s.forEach(function (x) { have[String(x.key)] = 1; });
    samparkSeed().Settings.forEach(function (d) { if (!have[d.key]) s.push(d); });
    if (r !== 'admin') s = s.filter(function (x) { return ['adminPin', 'viewerPin'].indexOf(String(x.key)) < 0; });
    out.tables.Settings = s;
    out.flagLabels = SAMPARK_FLAGS;
    if (sc) out.me = { id: sc.person.id, name: sc.person.name, role: sc.person.role, region: sc.person.region, target: sc.person.target, coachName: (store.all('People').filter(function (p) { return String(p.id) === String(sc.person.reportsTo); })[0] || {}).name || '' };
    return out;
  }

  function saveRow(req) {
    if (role(req.adminPin) !== 'admin') return err('Only the admin PIN can make changes.');
    var t = req.table;
    if (SAMPARK_EDITABLE.indexOf(t) < 0) return err('Unknown table.');
    var row = req.row || {};
    var clean = {};
    SAMPARK_TABLES[t].forEach(function (h) { if (row[h] !== undefined) clean[h] = row[h]; });
    if (t === 'Settings') {
      if (!clean.key) return err('Setting key missing.');
      var ex = store.all('Settings').filter(function (x) { return String(x.key) === String(clean.key); })[0];
      if (ex) { ex.value = clean.value; store.upsert('Settings', ex); return { ok: true, row: ex }; }
      store.append('Settings', { key: clean.key, value: clean.value, note: clean.note || '' });
      return { ok: true, row: clean };
    }
    if (t === 'People' && clean.mobile) clean.mobile = String(clean.mobile).replace(/^'/, '');
    if (!clean.id) {
      var pre = { Regions: 'R', People: 'P', MicroMarkets: 'M', CPs: 'CP', Projects: 'PR', Competitors: 'C', Questions: 'Q', Visits: 'V' }[t];
      clean.id = samparkId(pre);
      if (t === 'CPs') { clean.source = clean.source || 'Admin'; clean.addedAt = store.now().toISOString(); }
      store.append(t, clean);
    } else {
      var existing = store.all(t).filter(function (x) { return String(x.id) === String(clean.id); })[0];
      if (existing) { for (var k in clean) existing[k] = clean[k]; store.upsert(t, existing); clean = existing; }
      else store.append(t, clean);
    }
    return { ok: true, row: clean };
  }

  function deleteRow(req) {
    if (role(req.adminPin) !== 'admin') return err('Only the admin PIN can make changes.');
    if (SAMPARK_EDITABLE.indexOf(req.table) < 0 || req.table === 'Settings') return err('Cannot delete here.');
    store.remove(req.table, req.id);
    return { ok: true };
  }

  function bulkCPs(req) {
    if (role(req.adminPin) !== 'admin') return err('Only the admin PIN can make changes.');
    var existing = store.all('CPs');
    var seenRera = {}, seenName = {};
    existing.forEach(function (c) {
      if (c.rera) seenRera[samparkNorm(c.rera)] = 1;
      seenName[samparkNorm(c.name) + '|' + c.region] = 1;
    });
    var add = [], skipped = 0, now = store.now().toISOString();
    (req.rows || []).forEach(function (r) {
      var name = String(r.name || '').trim();
      if (!name) { skipped++; return; }
      var kr = samparkNorm(r.rera), kn = samparkNorm(name) + '|' + (r.region || '');
      if ((kr && seenRera[kr]) || seenName[kn]) { skipped++; return; }
      if (kr) seenRera[kr] = 1;
      seenName[kn] = 1;
      add.push({ id: samparkId('CP') + add.length, name: name, rera: r.rera || '', region: r.region || '', microMarket: r.microMarket || '', address: r.address || '', ownerName: r.ownerName || '', ownerMobile: r.ownerMobile || '', lat: '', lng: '', source: 'Upload', addedBy: 'Admin', addedAt: now });
    });
    if (add.length) store.appendMany('CPs', add);
    return { ok: true, added: add.length, skipped: skipped };
  }

  function bulkRows(req) {
    if (role(req.adminPin) !== 'admin') return err('Only the admin PIN can make changes.');
    var t = req.table;
    if (['People', 'MicroMarkets', 'Projects', 'Competitors', 'Questions', 'Regions'].indexOf(t) < 0) return err('Bulk add not allowed for ' + t);
    var pre = { Regions: 'R', People: 'P', MicroMarkets: 'M', Projects: 'PR', Competitors: 'C', Questions: 'Q' }[t];
    var add = (req.rows || []).map(function (r, i) {
      var clean = {};
      SAMPARK_TABLES[t].forEach(function (h) { if (r[h] !== undefined) clean[h] = r[h]; });
      if (!clean.id) clean.id = samparkId(pre) + i;
      if (clean.active === undefined || clean.active === '') clean.active = 'TRUE';
      return clean;
    });
    if (add.length) store.appendMany(t, add);
    return { ok: true, added: add.length };
  }

  function handle(req) {
    try {
      req = req || {};
      switch (req.action) {
        case 'bootstrap': return bootstrap();
        case 'login': return login(req);
        case 'submitVisit': return submitVisit(req);
        case 'followUpDone': return followUpDone(req);
        case 'cpLast': return cpLast(req);
        case 'adminLogin': return adminLogin(req);
        case 'adminData': return adminData(req);
        case 'saveRow': return saveRow(req);
        case 'deleteRow': return deleteRow(req);
        case 'bulkCPs': return bulkCPs(req);
        case 'bulkRows': return bulkRows(req);
        default: return err('Unknown action: ' + req.action);
      }
    } catch (e) {
      return err('Server error: ' + (e && e.message ? e.message : e));
    }
  }
  return { handle: handle, role: role };
}


/* ===== Google Apps Script backend (paste into Code.gs of the Sheet's Apps Script project) =====
 * 1. Run setup() once from the editor.  2. Deploy > New deployment > Web app (Execute as: Me, Access: Anyone).
 */
var SAMPARK_CACHE = {};

function samparkSheet_(name) {
  var ss = SpreadsheetApp.getActive();
  var sh = ss.getSheetByName(name);
  if (!sh) {
    sh = ss.insertSheet(name);
    var headers = SAMPARK_TABLES[name];
    sh.getRange(1, 1, sh.getMaxRows(), headers.length).setNumberFormat('@');
    sh.getRange(1, 1, 1, headers.length).setValues([headers]).setFontWeight('bold').setBackground('#e8eef3');
    sh.setFrozenRows(1);
  }
  return sh;
}

function samparkCell_(v) {
  if (v instanceof Date) {
    var tz = Session.getScriptTimeZone();
    var hms = Utilities.formatDate(v, tz, 'HH:mm:ss');
    return hms === '00:00:00' ? Utilities.formatDate(v, tz, 'yyyy-MM-dd') : v.toISOString();
  }
  if (v === true) return 'TRUE';
  if (v === false) return 'FALSE';
  return v;
}

var SamparkGasStore = {
  keyOf: function (t) { return t === 'Settings' ? 'key' : 'id'; },
  all: function (t) {
    if (SAMPARK_CACHE[t]) return SAMPARK_CACHE[t];
    var sh = samparkSheet_(t);
    var headers = SAMPARK_TABLES[t];
    var last = sh.getLastRow();
    var rows = [];
    if (last > 1) {
      var vals = sh.getRange(2, 1, last - 1, headers.length).getValues();
      vals.forEach(function (r, i) {
        if (r.join('') === '') return;
        var o = { _row: i + 2 };
        headers.forEach(function (h, j) { o[h] = samparkCell_(r[j]); });
        rows.push(o);
      });
    }
    SAMPARK_CACHE[t] = rows;
    return rows;
  },
  toValues_: function (t, row) {
    return SAMPARK_TABLES[t].map(function (h) {
      var v = row[h];
      if (v === undefined || v === null) return '';
      if (typeof v === 'object') return JSON.stringify(v);
      return String(v);
    });
  },
  append: function (t, row) {
    var sh = samparkSheet_(t);
    var next = sh.getLastRow() + 1;
    var vals = this.toValues_(t, row);
    var rng = sh.getRange(next, 1, 1, vals.length);
    rng.setNumberFormat('@');
    rng.setValues([vals]);
    row._row = next;
    if (SAMPARK_CACHE[t]) SAMPARK_CACHE[t].push(row);
  },
  appendMany: function (t, rows) {
    if (!rows.length) return;
    var sh = samparkSheet_(t);
    var next = sh.getLastRow() + 1;
    var self = this;
    var vals = rows.map(function (r) { return self.toValues_(t, r); });
    var rng = sh.getRange(next, 1, vals.length, vals[0].length);
    rng.setNumberFormat('@');
    rng.setValues(vals);
    delete SAMPARK_CACHE[t];
  },
  upsert: function (t, row) {
    var key = this.keyOf(t);
    var rows = this.all(t);
    var found = rows.filter(function (r) { return String(r[key]) === String(row[key]); })[0];
    if (!found) return this.append(t, row);
    var sh = samparkSheet_(t);
    var vals = this.toValues_(t, row);
    sh.getRange(found._row, 1, 1, vals.length).setNumberFormat('@').setValues([vals]);
    for (var k in row) found[k] = row[k];
  },
  remove: function (t, id) {
    var key = this.keyOf(t);
    var found = this.all(t).filter(function (r) { return String(r[key]) === String(id); })[0];
    if (found) samparkSheet_(t).deleteRow(found._row);
    delete SAMPARK_CACHE[t];
  },
  savePhoto: function (base64, mime, fileName, folderName) {
    var root = samparkPhotoFolder_();
    var it = root.getFoldersByName(folderName);
    var folder = it.hasNext() ? it.next() : root.createFolder(folderName);
    var blob = Utilities.newBlob(Utilities.base64Decode(base64), mime, fileName);
    var file = folder.createFile(blob);
    try { file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW); } catch (e) { /* sharing may be blocked by policy */ }
    return 'https://drive.google.com/file/d/' + file.getId() + '/view';
  },
  now: function () { return new Date(); }
};

function samparkPhotoFolder_() {
  var props = PropertiesService.getScriptProperties();
  var id = props.getProperty('PHOTO_FOLDER_ID');
  if (id) { try { return DriveApp.getFolderById(id); } catch (e) { } }
  var f = DriveApp.createFolder('Sampark visit photos');
  props.setProperty('PHOTO_FOLDER_ID', f.getId());
  return f;
}

function samparkRun_(req) {
  SAMPARK_CACHE = {};
  var write = ['submitVisit', 'followUpDone', 'saveRow', 'deleteRow', 'bulkCPs', 'bulkRows'].indexOf(req.action) >= 0;
  var lock = null;
  if (write) { lock = LockService.getScriptLock(); lock.waitLock(30000); }
  try { return SamparkCore(SamparkGasStore).handle(req); }
  finally { if (lock) lock.releaseLock(); }
}

/** Called from the page when it is served by Apps Script */
function api(reqJson) {
  return JSON.stringify(samparkRun_(JSON.parse(reqJson)));
}

/** Called by the page when it is hosted elsewhere (GitHub Pages, Netlify, your website) */
function doPost(e) {
  var req = {};
  try { req = JSON.parse(e.postData.contents); } catch (x) { }
  return ContentService.createTextOutput(JSON.stringify(samparkRun_(req))).setMimeType(ContentService.MimeType.JSON);
}

function doGet(e) {
  var page = (e && e.parameter && e.parameter.page) || 'sm';
  if (page === 'api') {
    return ContentService.createTextOutput(JSON.stringify({ ok: true, message: 'Sampark API is running' })).setMimeType(ContentService.MimeType.JSON);
  }
  var html = HtmlService.createHtmlOutputFromFile('index').getContent()
    .replace('__SAMPARK_PAGE__', page === 'admin' ? 'admin' : 'sm')
    .replace('__SAMPARK_BASE__', ScriptApp.getService().getUrl());
  var s = {};
  SamparkGasStore.all('Settings').forEach(function (r) { s[r.key] = r.value; });
  return HtmlService.createHtmlOutput(html)
    .setTitle((s.eventName || 'Sampark') + (page === 'admin' ? ' Dashboard' : ' Visit'))
    .addMetaTag('viewport', 'width=device-width, initial-scale=1, maximum-scale=1')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

/** Run this once from the Apps Script editor. Safe to run again: it only fills empty sheets. */
function setup() {
  var seed = samparkSeed();
  var ss = SpreadsheetApp.getActive();
  Object.keys(SAMPARK_TABLES).forEach(function (t) {
    var sh = samparkSheet_(t);
    var heads = SAMPARK_TABLES[t];
    var cur = sh.getRange(1, 1, 1, Math.max(1, sh.getLastColumn())).getValues()[0];
    if (heads.some(function (x, i) { return cur[i] !== x; })) {
      sh.getRange(1, 1, 1, heads.length).setValues([heads]).setFontWeight('bold').setBackground('#f8ecee');
    }
    if (sh.getLastRow() <= 1 && seed[t] && seed[t].length) {
      if (t === 'Settings') {
        seed[t].forEach(function (r) {
          if (r.key === 'adminPin' || r.key === 'viewerPin') r.value = String(Math.floor(100000 + Math.random() * 900000));
        });
      }
      SamparkGasStore.appendMany(t, seed[t]);
    }
  });
  SAMPARK_CACHE = {};
  var have = {};
  SamparkGasStore.all('Settings').forEach(function (r) { have[r.key] = 1; });
  seed.Settings.forEach(function (r) { if (!have[r.key]) SamparkGasStore.append('Settings', r); });
  // Remove the nightly AI trigger left by an earlier version, if any
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'samparkAiNightly') ScriptApp.deleteTrigger(t); });
  var first = ss.getSheetByName('Sheet1');
  if (first && first.getLastRow() === 0 && ss.getSheets().length > 1) ss.deleteSheet(first);
  samparkPhotoFolder_();
  SAMPARK_CACHE = {};
  var s = {};
  SamparkGasStore.all('Settings').forEach(function (r) { s[r.key] = r.value; });
  Logger.log('Setup done. Admin PIN: ' + s.adminPin + '   Viewer PIN: ' + s.viewerPin + '   (also in the Settings sheet)');
}
