/* ===== Demo backend: same core logic, data kept in this browser's localStorage ===== */
var SamparkDemo = (function () {
  var KEY = 'sampark_demo_v17';
  var db = null;

  function rng(seed) { return function () { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; }; }

  function build() {
    var d = samparkSeed();
    d.Settings.forEach(function (s) { if (s.key === 'adminPin') s.value = '1111'; if (s.key === 'viewerPin') s.value = '2222'; });
    var R = rng(42);
    var pick = function (a) { return a[Math.floor(R() * a.length)]; };
    var people = [];
    var pid = 0;
    function person(name, role, region, reportsTo, target) {
      var p = { id: 'P' + (++pid), name: name, role: role, region: region, reportsTo: reportsTo || '', mobile: '', pin: '1234', target: target || '', active: 'TRUE' };
      people.push(p); return p;
    }
    // Team structure from the Sampark deck (slide 7); SM names are placeholders.
    var plan = [
      ['Ahmedabad', 'Virat Vandre', [['Sumit Mishra', 5, 250], ['Parth Rediar', 5, 250]]],
      ['Vadodara', '', [['Tejas', 3, 150]]],
      ['Bangalore', 'Sreedhar', [['Sukreet', 5, 300], ['Rahul', 5, 300]]],
      ['Mumbai', 'Anuj', [['Rohan', 5, 300], ['Lokesh', 5, 300]]],
      ['Delhi', '', []],
      ['Pune', '', []]
    ];
    var coachAhd = null;
    plan.forEach(function (pl) {
      var coach = pl[1] ? person(pl[1], 'Coach', pl[0]) : (pl[0] === 'Vadodara' ? coachAhd : null);
      if (pl[0] === 'Ahmedabad') coachAhd = coach;
      pl[2].forEach(function (t) {
        var tl = person(t[0], 'TL', pl[0], coach ? coach.id : '', t[2]);
        for (var i = 1; i <= t[1]; i++) person(pl[0] + ' SM ' + (people.filter(function (x) { return x.role === 'SM' && x.region === pl[0]; }).length + 1), 'SM', pl[0], tl.id);
      });
      // Delhi and Pune are independent: no TL or coach, only admin and the manager (viewer PIN) see them.
      if (pl[0] === 'Delhi') { person('Meghal', 'SM', 'Delhi', ''); person('Delhi SM 2', 'SM', 'Delhi', ''); }
      if (pl[0] === 'Pune') person('Pune SM 1', 'SM', 'Pune', '');
    });
    d.People = people;

    var mms = { Ahmedabad: ['SG Highway', 'Prahlad Nagar', 'Bopal', 'Satellite', 'Naroda', 'Chandkheda'], Mumbai: ['Andheri', 'Goregaon', 'Thane', 'Navi Mumbai', 'Borivali'], Bangalore: ['Whitefield', 'Sarjapur Road', 'Hebbal', 'Electronic City', 'Devanahalli'], Delhi: ['Gurugram', 'Noida', 'Dwarka'], Pune: ['Kothrud', 'Hinjewadi', 'Baner'], Vadodara: ['Alkapuri', 'Gotri', 'Ajwa Road'] };
    var centers = { Ahmedabad: [23.03, 72.55], Mumbai: [19.12, 72.88], Bangalore: [12.97, 77.62], Delhi: [28.55, 77.10], Pune: [18.53, 73.84], Vadodara: [22.31, 73.18] };
    d.MicroMarkets = [];
    Object.keys(mms).forEach(function (rg) { mms[rg].forEach(function (n) { d.MicroMarkets.push({ id: 'M' + (d.MicroMarkets.length + 1), region: rg, name: n, active: 'TRUE' }); }); });

    var w1 = ['Shree', 'Om', 'Sai', 'Prime', 'Royal', 'Urban', 'Galaxy', 'Metro', 'Sunrise', 'Golden', 'Trust', 'Vision', 'Elite', 'City', 'Blue Sky', 'Landmark'];
    var w2 = ['Realty', 'Estates', 'Properties', 'Homes', 'Realtors', 'Infra', 'Property Desk', 'Associates'];
    d.CPs = [];
    var used = {};
    Object.keys(mms).forEach(function (rg) {
      var n = { Ahmedabad: 40, Mumbai: 40, Bangalore: 40, Delhi: 10, Pune: 10, Vadodara: 15 }[rg];
      for (var i = 0; i < n; i++) {
        var nm;
        do { nm = pick(w1) + ' ' + pick(w2); } while (used[nm + rg]);
        used[nm + rg] = 1;
        d.CPs.push({ id: 'CP' + (d.CPs.length + 1), name: nm, rera: 'DEMO/' + rg.slice(0, 3).toUpperCase() + '/' + (1000 + d.CPs.length), region: rg, microMarket: pick(mms[rg]), address: '', ownerName: '', lat: '', lng: '', source: 'Upload', addedBy: 'Admin', addedAt: '2026-12-20T10:00:00Z' });
      }
    });

    // Sample visits over the first days of the event
    var core = SamparkCore(mem());
    var days = ['2026-12-28', '2026-12-30', '2026-12-31', '2027-01-01', '2027-01-04', '2027-01-05', '2027-01-06'];
    var qs = d.Questions;
    var sms = people.filter(function (p) { return p.role === 'SM'; });
    var cpIdx = {};
    var visits = [];
    days.forEach(function (day, di) {
      sms.forEach(function (sm) {
        var n = Math.floor(R() * 4) + (di < 2 ? 1 : 2);
        for (var k = 0; k < n; k++) {
          var pool = d.CPs.filter(function (c) { return c.region === sm.region; });
          cpIdx[sm.region] = (cpIdx[sm.region] || 0) + 1;
          var cp = pool[(cpIdx[sm.region] - 1) % pool.length];
          var c0 = centers[sm.region];
          var lat = +(c0[0] + (R() - 0.5) * 0.12).toFixed(6), lng = +(c0[1] + (R() - 0.5) * 0.12).toFixed(6);
          var met = R() > 0.08;
          var st = R() < 0.45 ? 'NEW' : (R() < 0.6 ? 'WALKIN' : 'BOOKING');
          var hi = R() > 0.45 ? 'High' : 'Low', cap = R() > 0.5 ? 'High' : 'Low';
          var cat = cap === 'High' ? (hi === 'High' ? 'P1' : 'P2') : (hi === 'High' ? 'P4' : 'P3');
          var ans = {};
          qs.filter(function (q) { return q.status === st || q.status === 'ALL'; }).forEach(function (q) {
            var cond = String(q.showIf || '').split('=');
            if (cond.length === 2) { var pa = ans[cond[0].trim()]; if ((Array.isArray(pa) ? pa : [pa]).indexOf(cond[1].trim()) < 0) return; }
            if (q.type === 'yesno') { ans[q.id] = R() > 0.55 ? 'Yes' : 'No'; return; }
            if (q.type === 'text' && /international office/i.test(q.text)) { ans[q.id] = pick(['Dubai, UAE', 'London, UK', 'Singapore', 'New Jersey, USA']); return; }
            var opts = questionOptions(q, sm.region, { projects: d.Projects, competitors: d.Competitors });
            if (q.type === 'single') {
              var weighted = opts.concat(opts.slice(0, 3));
              ans[q.id] = pick(weighted);
            } else if (q.type === 'multi') {
              var a = [pick(opts)]; var b2 = pick(opts); if (b2 !== a[0] && R() > 0.4) a.push(b2); ans[q.id] = a;
            } else if (q.type === 'rating') ans[q.id] = Math.min(5, Math.max(1, Math.round(2.5 + R() * 2.6)));
            else if (q.type === 'number') ans[q.id] = Math.floor(R() * (st === 'NEW' ? 5 : 8));
            else if (q.type === 'text' && R() > 0.5) ans[q.id] = pick(['Wants faster brokerage payout after booking.', 'Closing manager did not follow up with the customer after the site visit.', 'Prices are high compared to nearby projects.', 'Needs project training for his team.', 'Happy with the support, wants early access to the next launch.', 'Had a tagging dispute last year, still unhappy.']);
          });
          var flagsRoll = R();
          var t = new Date(day + 'T' + String(10 + Math.floor(R() * 8)).padStart(2, '0') + ':' + String(Math.floor(R() * 60)).padStart(2, '0') + ':00+05:30');
          visits.push({
            id: 'VDEMO' + visits.length, submittedAt: new Date(t.getTime() + (flagsRoll < 0.05 ? 30 : 0.3) * 3600000).toISOString(), visitDate: day,
            smId: sm.id, cpId: cp.id, cpName: cp.name, rera: cp.rera, microMarket: cp.microMarket, isNewCp: R() < 0.1 ? 'TRUE' : 'FALSE',
            ownerName: 'Owner of ' + cp.name, metWith: pick(['Owner/Promoter', 'Owner/Promoter', 'City head', 'Team lead', 'RM']), personName: 'Contact person', personMobile: "'9" + String(Math.floor(R() * 1e9)).padStart(9, '0'), personEmail: '',
            isHeadOffice: R() > 0.2 ? 'Yes' : 'No', hoLocation: '', interested: pick(['Yes', 'Yes', 'Maybe', 'No']), interestedLocations: (['Ahmedabad', 'Mumbai', 'Bangalore', 'Vadodara'].indexOf(sm.region) >= 0 ? sm.region : pick(['Ahmedabad', 'Mumbai', 'Bangalore'])) + (R() > 0.7 ? '; ' + pick(['Ahmedabad', 'Mumbai', 'Bangalore', 'Vadodara']) : ''),
            outcome: met ? 'Met' : pick(['CP not available', 'Rescheduled']), rescheduleDate: '', notMetReason: met ? '' : 'Owner travelling', teamSize: pick(['Individual CP', '2 to 5', '2 to 5', '6 to 20', '6 to 20', '21 to 50', '51 to 100', '100+']),
            status: met ? st : '', intent: met ? hi : '', capability: met ? cap : '', suggestedCategory: met ? cat : '', category: met ? (R() < 0.04 ? 'P0' : cat) : '', followUpDate: addDays(todayStr(), Math.floor(R() * 12) - 4), followUpDone: R() < 0.25 ? todayStr() : '',
            answers: JSON.stringify(met ? ans : {}), photoUrl: '', photoHash: 'h' + visits.length, photoLat: lat, photoLng: lng, photoTime: t.toISOString(), photoAddress: cp.microMarket + ', ' + sm.region + ', India', gpsSource: R() > 0.3 ? 'exif' : 'ocr', gpsEdited: flagsRoll > 0.97 ? 'TRUE' : 'FALSE',
            deviceLat: lat, deviceLng: lng, deviceAccuracy: 20, distanceM: flagsRoll > 0.95 ? 1800 : Math.floor(R() * 60), officeDistanceM: '',
            flags: [met ? '' : 'NOT_MET', flagsRoll < 0.05 ? 'PHOTO_OLD' : '', flagsRoll > 0.95 ? 'FAR_FROM_PHONE' : '', flagsRoll > 0.97 ? 'GPS_EDITED' : ''].filter(String).join(', '), reviewNote: ''
          });
        }
      });
    });
    // Each SM gets one CP that was never met, with a revisit due tomorrow, so the "questionnaire pending" revisit shows in the demo.
    var pendingNames = ['Shree Ganesh Realty', 'Om Sai Properties', 'Landmark Estates', 'Keystone Realtors', 'Harmony Homes', 'Blue Door Realty', 'Prime Nest', 'Urban Key Realtors'];
    people.filter(function (p) { return p.role === 'SM'; }).forEach(function (p, i) {
      var base = visits.filter(function (v) { return v.smId === p.id; }).sort(function (x, y) { return x.submittedAt < y.submittedAt ? 1 : -1; })[0];
      if (!base) return;
      var cp = { id: 'CP' + (d.CPs.length + 1), name: pendingNames[i % pendingNames.length] + ' ' + p.region.slice(0, 3), rera: '', region: p.region, microMarket: base.microMarket, address: '', ownerName: '', lat: '', lng: '', source: 'Upload', addedBy: 'Admin', addedAt: '2026-12-20T10:00:00Z' };
      d.CPs.push(cp);
      var v = JSON.parse(JSON.stringify(base));
      v.id = 'VDEMO' + visits.length; v.cpId = cp.id; v.cpName = cp.name; v.rera = ''; v.ownerName = 'Owner of ' + cp.name; v.photoHash = 'h' + visits.length;
      v.outcome = 'CP not available'; v.notMetReason = 'Owner travelling'; v.status = ''; v.intent = ''; v.capability = ''; v.suggestedCategory = ''; v.category = '';
      v.answers = '{}'; v.flags = 'NOT_MET'; v.followUpDone = ''; v.rescheduleDate = addDays(todayStr(), 1); v.followUpDate = v.rescheduleDate;
      visits.push(v);
    });
    var FU_REMARKS = ['Spoke to owner. Will bring 2 clients for site visit on Sunday.', 'Shared Iconia brochure and payout grid on WhatsApp.', 'CP busy this week, call again after 5 Jan.', 'Asked for empanelment form, sent it.', 'Not picking up, sent a message.'];
    var byId = {}; people.forEach(function (p) { byId[p.id] = p; });
    visits.forEach(function (v) {
      var sm = byId[v.smId], tl = byId[sm.reportsTo], coach = tl && byId[tl.reportsTo];
      if (v.followUpDone) { v.followUpRemark = v.followUpDone + ': ' + FU_REMARKS[(v.cpName || '').length % FU_REMARKS.length]; v.followUpLastAt = v.followUpDone; v.followUpCount = 1; }
      v.otherCities = v.interested !== 'No' && ['Ahmedabad', 'Mumbai', 'Bangalore', 'Vadodara'].indexOf(sm.region) >= 0 ? (String(v.interestedLocations).indexOf(';') >= 0 ? 'Yes' : 'No') : ''; v.smName = sm.name; v.smRole = 'SM'; v.tlName = tl ? tl.name : ''; v.coachName = coach ? coach.name : ''; v.region = sm.region;
    });
    d.Visits = visits;
    void core;
    return d;
  }

  function mem() {
    return {
      keyOf: function (t) { return t === 'Settings' ? 'key' : 'id'; },
      all: function (t) { return db[t] || (db[t] = []); },
      append: function (t, row) { this.all(t).push(row); save(); },
      appendMany: function (t, rows) { var a = this.all(t); rows.forEach(function (r) { a.push(r); }); save(); },
      upsert: function (t, row) {
        var k = this.keyOf(t), a = this.all(t);
        for (var i = 0; i < a.length; i++) if (String(a[i][k]) === String(row[k])) { a[i] = row; save(); return; }
        a.push(row); save();
      },
      remove: function (t, id) { var k = this.keyOf(t); db[t] = this.all(t).filter(function (r) { return String(r[k]) !== String(id); }); save(); },
      savePhoto: function () { return ''; },
      now: function () { return new Date(); }
    };
  }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(db)); } catch (e) { } }
  function load() {
    if (db) return;
    try { db = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { db = null; }
    if (!db) { db = {}; db = build(); save(); }
  }

  return {
    call: function (req) {
      load();
      var res = SamparkCore(mem()).handle(JSON.parse(JSON.stringify(req)));
      return new Promise(function (r) { setTimeout(function () { r(JSON.parse(JSON.stringify(res))); }, 250); });
    },
    reset: function () { localStorage.removeItem(KEY); db = null; }
  };
})();
