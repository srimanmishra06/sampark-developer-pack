/* ---------- Leader summary: the first page for admin, manager, coach and TL ----------
 * Written points, alerts and a big-CP watch list, built from the data in the browser by fixed rules.
 * No AI service is called, so it is free, instant and private. A platform team can later send the same
 * facts to an AI model to rewrite them; the rules below decide what is important. */

function ansOf(v, id) { var a = (v._a || {})[id]; return a === undefined ? '' : a; }
function ansList(v, id) { var a = ansOf(v, id); return Array.isArray(a) ? a : (a === '' ? [] : [a]); }
function pct(n, d) { return d ? Math.round(n * 100 / d) : 0; }
function plural(n, one, many) { return n + ' ' + (n === 1 ? one : (many || one + 's')); }

/** Ranking weight for CPs (sorting only; who counts as high-capability is set in Settings). */
var HC_ORDER = {
  team: ['Individual CP', '2 to 5', '6 to 20', '21 to 50', '51 to 100', '100+'],
  yearly: ['Under 25 Cr', '25 to 50 Cr', '50 to 100 Cr', '100 to 150 Cr', '150 Cr+'],
  book: ['1', '2 to 3', '4 to 10', 'More than 10']
};
function hcRules() {
  var s = settingsMap();
  function val(k, d) { return s[k] === undefined ? d : String(s[k]).trim(); }
  return {
    cats: val('hcCategories', 'P0, P1').split(',').map(function (x) { return x.trim().toUpperCase(); }).filter(String),
    team: val('hcTeamSize', '21 to 50'), yearly: val('hcYearly', '50 to 100 Cr'), book: val('hcBookings', 'More than 10'),
    min: Math.max(1, Number(val('hcMinMatch', '2')) || 1)
  };
}
function hcAtLeast(list, v, min) { var a = list.indexOf(v), b = list.indexOf(min); return !!min && a >= 0 && b >= 0 && a >= b; }
function hcChecks(v, R) {
  R = R || hcRules();
  return [
    R.cats.length && R.cats.indexOf(String(v.category || '').toUpperCase()) >= 0 ? v.category : '',
    hcAtLeast(HC_ORDER.team, v.teamSize, R.team) ? 'team ' + v.teamSize : '',
    hcAtLeast(HC_ORDER.yearly, ansOf(v, 'C1'), R.yearly) ? ansOf(v, 'C1') + '/yr' : '',
    hcAtLeast(HC_ORDER.book, ansOf(v, 'B1'), R.book) ? ansOf(v, 'B1') + ' bookings with us' : ''
  ].filter(String);
}
function cpScore(v) {
  var s = 0;
  s += { P0: 3, P1: 2 }[v.category] || 0;
  s += { '100+': 3, '51 to 100': 2, '21 to 50': 1 }[v.teamSize] || 0;
  s += { '150 Cr+': 3, '100 to 150 Cr': 2, '50 to 100 Cr': 1 }[ansOf(v, 'C1')] || 0;
  s += { 'More than 10': 2, '4 to 10': 1 }[ansOf(v, 'B1')] || 0;
  s += ansOf(v, 'W1') === 'More than 10' ? 1 : 0;
  return s;
}
function isHighCap(v, R) { R = R || hcRules(); return hcChecks(v, R).length >= R.min; }
function hcCriteriaText(R) {
  R = R || hcRules();
  var parts = [];
  if (R.cats.length) parts.push(R.cats.join('/'));
  function plus(x) { var m = String(x).match(/^(\d+)/); return m ? m[1] + '+' : x; }
  if (R.team) parts.push(R.team === 'Individual CP' ? 'any team size' : 'a team of ' + plus(R.team));
  if (R.yearly) parts.push('yearly business of ' + plus(R.yearly).replace(/\+$/, ' Cr+'));
  if (R.book) parts.push((R.book === 'More than 10' ? 'more than 10' : plus(R.book)) + ' bookings with us');
  if (!parts.length) return 'No criteria set. Admin can set them in Settings.';
  return (R.min > 1 ? 'Meets at least ' + R.min + ' of: ' : 'Any of: ') + parts.join('; ') + '. Admin can change these in Settings.';
}
function bigWhy(v) { return hcChecks(v).join(' · '); }
function topCount(rows, fn, n) {
  var m = countBy(rows, fn);
  return Object.keys(m).filter(function (k) { return k && k !== 'None of these' && k !== 'Nothing right now' && k !== 'Other' && String(k).indexOf('Other: ') !== 0; }).sort(function (a, b) { return m[b] - m[a]; }).slice(0, n || 3).map(function (k) { return { k: String(k).indexOf('Other: ') === 0 ? 'Other' : k, n: m[k] }; });
}

// Summary always covers everything the person can see: no filters here (they live on Dashboard and Visit log).
function renderLeaderSummary(body) {
  var saved = A.f; A.f = {};
  try { leaderSummary(body); } finally { A.f = saved; }
}
function leaderSummary(body) {
  clear(body);
  var vs = filtered();
  var met = vs.filter(function (v) { return v._met; });
  var cps = latestByCp(vs);
  var today = todayStr();
  var s = settingsMap();
  var regs = regionsList();
  var planned = regs.filter(function (r) { return !A.f.region || r.name === A.f.region; }).reduce(function (t, r) { return t + (Number(r.partnersPlanned) || 0); }, 0);
  if (A.role === 'tl') planned = Number(A.me.target) || 0;
  if (A.role === 'coach') planned = regs.reduce(function (t, r) { return t + (Number(r.partnersPlanned) || 0); }, 0);
  var sms = A.t.People.filter(function (p) { return p.role === 'SM' && truthy(p.active === '' ? 'TRUE' : p.active) && (!A.f.region || p.region === A.f.region); });
  var regT = {}; regs.forEach(function (r) { regT[r.name] = Number(r.dailyTarget) || 0; });
  var dailyPlan = sms.reduce(function (t, p) { return t + (regT[p.region] || 0); }, 0);
  var escDays = Number(s.escalateDays) || 3;

  /* ---- Pace ---- */
  var start = s.eventStart || '', end = s.eventEnd || '';
  var dayList = {}; met.forEach(function (v) { dayList[v.visitDate] = 1; });
  // Before the event (or in the demo) there may be no visits up to today: then measure pace up to the latest visit day.
  var allDays = Object.keys(dayList).sort();
  var asOf = allDays.some(function (d) { return d <= today; }) ? today : (allDays[allDays.length - 1] || today);
  var activeDays = allDays.filter(function (d) { return d <= asOf; });
  var last3 = activeDays.slice(-3);
  var pace = last3.length ? met.filter(function (v) { return last3.indexOf(v.visitDate) >= 0; }).length / last3.length : 0;
  var daysLeft = 0;
  if (end) { var from = asOf > start ? asOf : start; for (var d = addDays(from, 1); d <= end && daysLeft < 60; d = addDays(d, 1)) daysLeft++; }
  var uniqPerVisit = met.length ? cps.length / met.length : 1;
  var projected = Math.round(cps.length + pace * daysLeft * uniqPerVisit);
  var todayMet = met.filter(function (v) { return v.visitDate === today; }).length;

  /* ---- Facts ---- */
  var interested = cps.filter(function (v) { return v.interested === 'Yes' || v.interested === 'Maybe'; });
  var walkin = cps.filter(function (v) { return v.status === 'WALKIN'; }), booking = cps.filter(function (v) { return v.status === 'BOOKING'; });
  var hcR = hcRules();
  var big = cps.filter(function (v) { return isHighCap(v, hcR); }).sort(function (a, b) { return hcChecks(b, hcR).length - hcChecks(a, hcR).length || cpScore(b) - cpScore(a); });
  var wants = topCount(cps, function (v) { return ansList(v, 'C7'); });
  var devs = topCount(cps, function (v) { return ansList(v, 'C4').filter(function (x) { return x !== 'Other'; }); });
  var fit = topCount(cps, function (v) { return ansList(v, 'C3').map(function (x) { return String(x).replace(/ \(upcoming\)$/, ''); }); });
  var commitWalk = cps.reduce(function (t, v) { return t + (Number(ansOf(v, 'N5')) || 0); }, 0);
  var expBook = cps.reduce(function (t, v) { return t + (Number(ansOf(v, 'W6')) || 0); }, 0);
  var expBookQ = cps.reduce(function (t, v) { return t + (Number(ansOf(v, 'B5')) || 0); }, 0);
  var hot = cps.filter(function (v) { return /Already running|Within 15 days/.test(ansOf(v, 'C12')); });
  var nri = cps.filter(function (v) { return ansOf(v, 'C9') === 'Focus'; });
  var otherCity = {}; cps.forEach(function (v) { String(v.interestedLocations || '').split(';').map(function (x) { return x.trim(); }).forEach(function (c) { if (c && c !== v.region) otherCity[c] = (otherCity[c] || 0) + 1; }); });
  var oc = Object.keys(otherCity).sort(function (a, b) { return otherCity[b] - otherCity[a]; });
  var notConv = topCount(walkin, function (v) { return ansOf(v, 'W2'); }, 1);
  var payoutBad = booking.filter(function (v) { return /Delayed|pending/i.test(ansOf(v, 'B2')); });
  var lowRating = walkin.filter(function (v) { var r = Number(ansOf(v, 'W3')); return r && r <= 2; });
  var openFu = cps.filter(function (v) { return v.followUpDate && !v.followUpDone; });
  var lateFu = openFu.filter(function (v) { return v.followUpDate < today; });
  var escalated = openFu.filter(function (v) { return v.followUpDate <= addDays(today, -escDays); });

  /* ---- Smart summaries: one for CP outreach, one for the questionnaire. Short, each line ends in what to do. ---- */
  var who = A.role === 'tl' ? 'your team' : A.role === 'coach' ? 'your region' + (regs.length > 1 ? 's' : '') : 'all regions';
  var nriAny = cps.filter(function (v) { return ansOf(v, 'C8') === 'Yes'; });
  var nriAbroad = nri.filter(function (v) { return ansOf(v, 'C10') === 'Yes'; });
  // Suggestions are for TLs only. Coaches and admin are leaders: they get the facts, without suggested actions.
  var leader = A.role !== 'tl';
  function noSug(t) { return leader ? String(t || '').replace(/\s*Suggested:[^]*$/, '').trim() : t; }
  function li(head, text, tone) { text = noSug(text); return h('li', {}, h('b', {}, head + ' '), tone ? h('span', { class: tone }, text) : text); }
  var out = [];
  if (planned) out.push(li(pct(cps.length, planned) + '% covered.', plural(cps.length, 'CP') + ' met of ' + planned + ' planned for ' + who + '. ' +
    (daysLeft && pace ? (projected < planned ? 'Current pace reaches ~' + pct(projected, planned) + '% by ' + fmtDate(end) + '. Suggested: about ' + Math.ceil((planned - cps.length) / Math.max(1, daysLeft)) + ' new CPs a day to reach the plan.' : 'On track to finish.') : '')));
  if (!(start && today < start) && dailyPlan) out.push(li('Today ' + todayMet + ' of ' + dailyPlan + '.', todayMet < dailyPlan ? (dailyPlan - todayMet) + ' visits to go.' : 'Plan achieved.', todayMet < dailyPlan ? '' : 'pos'));
  if (cps.length) out.push(li('Mix:', walkin.length + ' walk-in active, ' + booking.length + ' booking active; ' + pct(interested.length, cps.length) + '% interested in ASL.'));
  if (A.role === 'coach') out.push(escalated.length ? li(plural(escalated.length, 'follow-up') + ' pending more than ' + escDays + ' days.', 'Suggested: review these with the TLs.') : li('Follow-ups:', 'none pending more than ' + escDays + ' days.'));
  else if (lateFu.length) out.push(li(plural(lateFu.length, 'follow-up') + ' pending past their date.', 'Suggested: close these first in the next calling slot.'));
  if (commitWalk || expBook || expBookQ) out.push(li('Promised:', [commitWalk ? commitWalk + ' walk-ins' : '', expBook ? expBook + ' bookings' : ''].filter(String).join(' and ') + ' in 30 days' + (expBookQ ? ', ' + expBookQ + ' bookings next quarter' : '') + '. Suggested: confirm progress on each in follow-up calls.'));
  var reconnect = cps.filter(function (v) { return ansOf(v, 'N1') === 'Yes, but stopped'; });
  var nriP = cps.filter(function (v) { return ansOf(v, 'C9') === 'Focus' || ansOf(v, 'C10') === 'Yes'; });
  var opsTxt = [hot.length ? hot.length + ' ready for a campaign' : '', nriP.length ? nriP.length + ' NRI partners' : '', oc.length ? cps.filter(function (v) { return String(v.interestedLocations || '').split(';').some(function (c) { c = c.trim(); return c && c !== v.region; }); }).length + ' interested in other cities' : '', reconnect.length ? reconnect.length + ' former partners to reconnect' : ''].filter(String);
  if (opsTxt.length) out.push(li('Opportunities:', opsTxt.join(', ') + '. Details below.', 'pos'));

  var qs = [];
  function top1(rows, id) { var t = topCount(rows, function (v) { return ansList(v, id).map(function (x) { return String(x).replace(/ \(upcoming\)$/, ''); }); }, 2); return t; }
  var newCps = cps.filter(function (v) { return v.status === 'NEW'; });
  var nBlock = top1(newCps, 'N2'), nUnlock = top1(newCps, 'N4');
  if (nBlock.length) qs.push(li('New/dormant CPs', 'are not active yet, mostly because of "' + nBlock[0].k + '" (' + pct(nBlock[0].n, newCps.length) + '%).' + (nUnlock.length ? ' First walk-in needs: ' + nUnlock.map(function (x) { return x.k.charAt(0).toLowerCase() + x.k.slice(1).replace(/\bcp\b/g, 'CP'); }).join(' and ') + '.' : '')));
  var wFix = top1(walkin, 'W4');
  var ratings = walkin.map(function (v) { return Number(ansOf(v, 'W3')); }).filter(function (n) { return n; });
  if (notConv.length) qs.push(li('Walk-ins are not converting yet,', 'mostly due to "' + notConv[0].k + '".' + (wFix.length ? ' CPs ask for ' + wFix.map(function (x) { return x.k.charAt(0).toLowerCase() + x.k.slice(1).replace(/\bcp\b/g, 'CP'); }).join(' and ') + '.' : '') + (ratings.length ? ' Sales office rated ' + (ratings.reduce(function (a, b) { return a + b; }, 0) / ratings.length).toFixed(1) + '/5.' : '')));
  var bMore = top1(booking, 'B4');
  if (booking.length) qs.push(li('Booking CPs:', pct(payoutBad.length, booking.length) + '% report payout delays' + (bMore.length ? '; to do more they want ' + bMore.map(function (x) { return x.k.charAt(0).toLowerCase() + x.k.slice(1).replace(/\bcp\b/g, 'CP'); }).join(' and ') : '') + '.'));
  if (wants.length) qs.push(li('They choose a developer on', wants.slice(0, 2).map(function (w) { return w.k.charAt(0).toLowerCase() + w.k.slice(1); }).join(' and ') + (devs.length ? '; today they mostly sell ' + devs.slice(0, 2).map(function (d) { return d.k; }).join(' and ') : '') + '.'));
  if (fit.length) qs.push(li('Best-fit projects:', fit.slice(0, 3).map(function (f) { return f.k; }).join(', ') + '. Suggested: lead the next pitch with these.'));

  /* ---- Alerts ---- */
  var alerts = [];
  function alert(level, text, rows, why) { if (rows.length) alerts.push({ level: level, text: text, rows: rows, why: noSug(why) }); }
  var hcCut = A.role === 'coach' ? addDays(today, -escDays) : addDays(today, -1);
  var hcLate = big.filter(function (v) { return v.followUpDate && !v.followUpDone && v.followUpDate <= hcCut; });
  alert(3, plural(payoutBad.length, 'booking CP') + ' report delayed or pending brokerage', payoutBad, 'Suggested: share the list with accounts to clear pending payouts.');
  if (A.role !== 'tl') alert(2, plural(escalated.length, 'follow-up') + ' pending for more than ' + escDays + ' days', escalated, 'Suggested: review these with the TLs.');
  else alert(2, plural(lateFu.length, 'follow-up') + ' pending past their date in your team', lateFu, 'Suggested: close these first in the next calling slot.');
  alert(2, plural(lowRating.length, 'walk-in CP') + ' rated our sales office 2 or lower', lowRating, 'Suggested: review with the closing team at those projects.');
  // SM pace
  var pById = peopleById();
  var tlOf = function (p) { return (pById[p.reportsTo] || {}).name || ''; };
  var smRows = sms.map(function (p) {
    var mine = met.filter(function (v) { return v.smId === p.id; });
    var d2 = mine.filter(function (v) { return v.visitDate >= addDays(today, -1) && v.visitDate <= today; }).length;
    var days = {}; mine.forEach(function (v) { days[v.visitDate] = 1; });
    var avg = Object.keys(days).length ? mine.length / Object.keys(days).length : 0;
    return { p: p, d2: d2, avg: avg, target: regT[p.region] || 0, flags: vs.filter(function (v) { return v.smId === p.id && v._flags.some(function (f) { return f !== 'NOT_MET'; }); }).length, total: vs.filter(function (v) { return v.smId === p.id; }).length };
  });
  var inEvent = (!start || today >= start) && (!end || today <= end);
  var idle = smRows.filter(function (r) { return r.d2 === 0; });
  if (inEvent || met.some(function (v) { return v.visitDate === today; })) alert(2, plural(idle.length, 'SM') + ' with no visit yesterday or today', idle.map(function (r) { return { smName: r.p.name, region: r.p.region, _sm: true, note: tlOf(r.p) ? 'TL: ' + tlOf(r.p) : '' }; }), 'Suggested: a quick check-in with each.');
  var slow = smRows.filter(function (r) { return r.target && r.avg && r.avg < r.target * 0.7; });
  alert(1, plural(slow.length, 'SM') + ' averaging under 70% of the daily target', slow.map(function (r) { return { smName: r.p.name, region: r.p.region, _sm: true, note: r.avg.toFixed(1) + ' a day vs ' + r.target + (tlOf(r.p) ? ' · TL: ' + tlOf(r.p) : '') }; }), '');
  var flaggy = smRows.filter(function (r) { return r.total >= 5 && r.flags / r.total > 0.2; });
  alert(1, plural(flaggy.length, 'SM') + ' with more than 20% of visits not passing photo or location checks', flaggy.map(function (r) { return { smName: r.p.name, region: r.p.region, _sm: true, note: r.flags + ' of ' + r.total + ' visits' + (tlOf(r.p) ? ' · TL: ' + tlOf(r.p) : '') }; }), 'Suggested: review their visits (See all visits on the Dashboard); often a GPS camera app setting.');
  alerts.sort(function (a, b) { return b.level - a.level; });

  /* ---- Layout ---- */
  body.appendChild(h('div', { class: 'brief-title' }, h('h2', {}, (A.me ? A.me.name.split(' ')[0] + ', your' : 'Your') + ' summary · ' + fmtDate(today)),
    h('span', { class: 'hint' }, 'Written from the visits for ' + who + '. Details are in the Dashboard and Questionnaire insights tabs.')));
  body.appendChild(h('div', { class: 'brief2' },
    h('div', { class: 'card brief' }, h('h3', {}, 'CP outreach'), h('ul', { class: 'brief-points' }, out.length ? out : [h('li', {}, 'No visits yet.')])),
    h('div', { class: 'card brief' }, h('h3', {}, 'What CPs are telling us'), h('ul', { class: 'brief-points' }, qs.length ? qs : [h('li', {}, 'No answers yet.')]))));

  var grid = h('div', { class: 'dgrid' });
  body.appendChild(grid);
  if (A.role === 'coach') grid.appendChild(tlScorecard(vs, regT, escDays));
  var opc = opportunityCard(cps); opc.classList.add('span2'); grid.appendChild(opc);

  // Alerts
  var alBox = h('div');
  if (!alerts.length) add(alBox, h('div', { class: 'muted' }, 'Everything looks fine right now.'));
  alerts.forEach(function (a) {
    var det = h('div', { class: 'drill hidden' });
    var row = h('div', { class: 'alert lv' + a.level },
      h('div', { class: 'alert-main' }, h('span', { class: 'dot' }), h('div', {}, h('b', {}, a.text), a.why ? h('div', { class: 'hint' }, a.why) : null)),
      h('button', { class: 'btn ghost small', onclick: function () {
        if (!det.classList.contains('hidden')) { det.classList.add('hidden'); return; }
        clear(det).classList.remove('hidden');
        add(det, h('div', { class: 'tscroll', style: { maxHeight: '300px' } }, h('table', { class: 't' }, h('tbody', {}, a.rows.slice(0, 100).map(function (v) {
          return v._sm ? h('tr', {}, h('td', {}, v.smName), h('td', {}, v.region), h('td', {}, v.note || ''))
            : h('tr', {}, h('td', {}, cpLink(v)), h('td', {}, v.category || ''), h('td', {}, v.smName), h('td', {}, v.followUpDate && !v.followUpDone ? 'Follow-up ' + fmtDate(v.followUpDate) : ''), h('td', {}, v.personMobile || ''));
        })))));
      } }, 'See'), det);
    add(alBox, row);
  });
  grid.appendChild(card('For your attention (' + alerts.length + ')', 'Most important first. Tap See for the names.', alBox, 'span2'));

  // Big CP watch
  var bigBox = big.length ? h('div', { class: 'tscroll', style: { maxHeight: '420px' } }, h('table', { class: 't' },
    h('thead', {}, h('tr', {}, h('th', {}, 'CP'), h('th', {}, 'Capability'), h('th', {}, 'Status'), h('th', {}, 'Interested'), h('th', {}, 'Sells today'), h('th', {}, 'Fits our'), h('th', {}, 'Wants'), h('th', {}, 'Next step'))),
    h('tbody', {}, big.slice(0, 10).map(function (v) {
      var nxt = v.followUpDate && !v.followUpDone ? (v.followUpDate < today ? h('span', { class: 'badge warn' }, 'Call due since ' + fmtDate(v.followUpDate)) : 'Call ' + fmtDate(v.followUpDate)) : 'No follow-up set';
      return h('tr', {}, h('td', {}, cpLink(v), h('div', { class: 'hint' }, v.region + ' · ' + v.smName)), h('td', {}, bigWhy(v)), h('td', {}, STATUS_LABEL[v.status] || ''),
        h('td', {}, v.interested + (v.interestedLocations ? ' (' + v.interestedLocations + ')' : '')), h('td', {}, ansList(v, 'C4').join(', ')),
        h('td', {}, ansList(v, 'C3').join(', ')), h('td', {}, ansList(v, 'C7').join(', ')), h('td', {}, nxt));
    })))) : h('div', { class: 'muted' }, 'No high-capability CPs met yet.');
  grid.appendChild(card('High-capability CPs (top ' + Math.min(10, big.length) + ' of ' + big.length + ')', hcCriteriaText(hcR), bigBox, 'span2'));

  // Funnel
  var fc = canvasBox();
  var funnel = [['CPs visited', Object.keys(vs.reduce(function (o, v) { o[v.cpId || v.cpName] = 1; return o; }, {})).length], ['Met', cps.length], ['Interested', interested.length], ['Walk-in active', walkin.length], ['Booking active', booking.length]];
  grid.appendChild(card('From visit to business', 'Unique CPs at each step', fc.box));
  chart(fc.c, { type: 'bar', data: { labels: funnel.map(function (f) { return f[0]; }), datasets: [{ label: 'CPs', data: funnel.map(function (f) { return f[1]; }), backgroundColor: [PAL[0], PAL[0], PAL[2], PAL[3], BRAND] }] }, options: barOpts({ indexAxis: 'y', scales: { x: { beginAtZero: true, ticks: { precision: 0 }, grid: { color: '#eef1f4' } }, y: { grid: { display: false } } } }) });

  // CP category mix (pie)
  var catc = canvasBox(); var catsL = ['P0', 'P1', 'P2', 'P3', 'P4'];
  grid.appendChild(card('CP category mix', 'Unique CPs met, latest visit', catc.box));
  chart(catc.c, { type: 'doughnut', data: { labels: catsL, datasets: [{ data: catsL.map(function (c) { return cps.filter(function (v) { return v.category === c; }).length; }), backgroundColor: catsL.map(function (c) { return CAT_COLOR[c]; }), borderColor: '#fff', borderWidth: 2 }] },
    options: { responsive: true, maintainAspectRatio: false, animation: false, plugins: { legend: { position: 'right' } } } });

  // What they want / who they sell
  [['What CPs want from a developer', 'C7', PAL[2]]].forEach(function (x) {
    var m = countBy(cps, function (v) { return ansList(v, x[1]).filter(function (a) { return a !== 'Other'; }); });
    var ks = Object.keys(m).sort(function (a, b) { return m[b] - m[a]; }).slice(0, 8);
    if (!ks.length) return;
    var cb = canvasBox(ks.length > 6);
    grid.appendChild(card(x[0], 'Unique CPs, latest answer', cb.box));
    chart(cb.c, { type: 'bar', data: { labels: ks, datasets: [{ label: 'CPs', data: ks.map(function (k2) { return m[k2]; }), backgroundColor: x[2] }] }, options: barOpts({ indexAxis: 'y', scales: { x: { beginAtZero: true, ticks: { precision: 0 }, grid: { color: '#eef1f4' } }, y: { grid: { display: false } } } }) });
  });
  // Charts before the big-CP list
  Array.prototype.slice.call(grid.children).forEach(function (c) { if (/^High-capability CPs/.test((c.querySelector('h3') || {}).textContent || '')) grid.appendChild(c); });
}

/** NRI table and one-line-per-question summary, shown at the top of Questionnaire insights. */
function questionnaireDigest(body, cps) {
  var grid2 = h('div', { class: 'dgrid' });
  body.appendChild(grid2);
  var nri = cps.filter(function (v) { return ansOf(v, 'C9') === 'Focus'; });
  var nriAny = cps.filter(function (v) { return ansOf(v, 'C8') === 'Yes'; });
  var nriAbroad = nri.filter(function (v) { return ansOf(v, 'C10') === 'Yes'; });
  // What the questionnaire says: one line per question, grouped by CP status. Questions added later show up here too.
  var qBox = h('div', { class: 'qsum' });
  ['NEW', 'WALKIN', 'BOOKING', 'ALL'].forEach(function (st) {
    var pool = cps.filter(function (v) { return st === 'ALL' || v.status === st; });
    var qs = A.t.Questions.filter(function (q) { return q.status === st && q.type !== 'text' && truthy(q.active === '' ? 'TRUE' : q.active); }).sort(function (a, b) { return (+a.order || 0) - (+b.order || 0); });
    var lines = [];
    qs.forEach(function (q) {
      var answered = pool.filter(function (v) { var a = ansOf(v, q.id); return a !== '' && !(Array.isArray(a) && !a.length); });
      if (!answered.length) return;
      var txt;
      if (q.type === 'rating') { var nums = answered.map(function (v) { return Number(ansOf(v, q.id)); }).filter(isFinite); txt = 'average ' + (nums.reduce(function (a, b) { return a + b; }, 0) / nums.length).toFixed(1) + ' out of ' + rangeOf(q, 1, 5)[1]; }
      else if (q.type === 'number') { var tot = answered.reduce(function (a, v) { return a + (Number(ansOf(v, q.id)) || 0); }, 0); txt = 'total ' + tot + ', average ' + (tot / answered.length).toFixed(1) + ' per CP'; }
      else {
        var top = topCount(answered, function (v) { return ansList(v, q.id).map(function (x) { return String(x).replace(/ \(upcoming\)$/, ''); }); }, 3);
        txt = top.map(function (t) { return t.k + ' ' + pct(t.n, answered.length) + '%'; }).join(' · ');
      }
      if (txt) lines.push(h('li', {}, h('span', { class: 'muted' }, String(q.text).replace(/[?:.]\s*$/, '') + ': '), h('b', {}, txt)));
    });
    if (lines.length) add(qBox, [h('h4', {}, STATUS_LABEL[st] + ' · ' + plural(pool.length, 'CP')), h('ul', {}, lines)]);
  });
  grid2.appendChild(card('What the questionnaire says', 'Top answers per question, each CP counted once (latest visit). Written answers are on each CP\'s page. Full charts are in Questionnaire insights.', qBox.firstChild ? qBox : h('div', { class: 'muted' }, 'No answers yet.'), 'span2'));

}

/** New business opportunities found in the answers. Each tile opens the CPs with the reason. */
function opportunityCard(cps) {
  function rows(filter, why) { return cps.filter(filter).map(function (v) { return { v: v, why: why(v), score: cpScore(v) }; }).sort(function (a, b) { return b.score - a.score; }); }
  var upc = function (v) { return ansList(v, 'C3').filter(function (x) { return /\(upcoming\)/.test(x); }); };
  var ops = [
    { l: 'NRI partners', d: 'Focus on NRI buyers or have an office abroad', r: rows(function (v) { return ansOf(v, 'C9') === 'Focus' || ansOf(v, 'C10') === 'Yes'; },
      function (v) { return [ansOf(v, 'C9') === 'Focus' ? 'Focus on NRIs' : 'NRIs come organically', ansOf(v, 'C10') === 'Yes' ? 'office abroad: ' + (ansOf(v, 'C11') || 'yes') : '', ansOf(v, 'C6') ? 'budget ' + ansOf(v, 'C6') : ''].filter(String).join(' · '); }) },
    { l: 'Ready for a campaign', d: 'Starting an ASL campaign within 15 days or already running', r: rows(function (v) { return /Already running|Within 15 days/.test(ansOf(v, 'C12')); }, function (v) { return ansOf(v, 'C12') + (ansList(v, 'C2').length ? ' · gets customers via ' + ansList(v, 'C2').slice(0, 2).join(', ') : ''); }) },
    { l: 'Business promised', d: 'Walk-ins or bookings they expect to bring', r: rows(function (v) { return Number(ansOf(v, 'N5')) > 0 || Number(ansOf(v, 'W6')) > 0 || Number(ansOf(v, 'B5')) > 0; },
      function (v) { return [Number(ansOf(v, 'N5')) ? ansOf(v, 'N5') + ' walk-ins in 30 days' : '', Number(ansOf(v, 'W6')) ? ansOf(v, 'W6') + ' bookings in 30 days' : '', Number(ansOf(v, 'B5')) ? ansOf(v, 'B5') + ' bookings next quarter' : ''].filter(String).join(' · '); }) },
    { l: 'Other cities', d: 'Want to sell our projects in another city too', r: rows(function (v) { return String(v.interestedLocations || '').split(';').some(function (c) { c = c.trim(); return c && c !== v.region; }); },
      function (v) { return 'Also interested in ' + String(v.interestedLocations).split(';').map(function (c) { return c.trim(); }).filter(function (c) { return c && c !== v.region; }).join(', '); }) },
    { l: 'Upcoming launches', d: 'Our upcoming projects fit their clients', r: rows(function (v) { return upc(v).length; }, function (v) { return upc(v).map(function (x) { return x.replace(/ \(upcoming\)$/, ''); }).join(', '); }) },
    { l: 'Partners to reconnect', d: 'Worked with ASL before and stopped', r: rows(function (v) { return ansOf(v, 'N1') === 'Yes, but stopped'; }, function (v) { return ansOf(v, 'N2') ? 'Reason: ' + ansOf(v, 'N2') : ''; }) },
    { l: 'Room to grow our share', d: 'Booking CPs where ASL is under 25% of their business', r: rows(function (v) { return v.status === 'BOOKING' && /Under 10%|10 to 25%/.test(ansOf(v, 'B3')); }, function (v) { return 'ASL share ' + ansOf(v, 'B3') + (ansList(v, 'B4').length ? ' · would do more with ' + ansList(v, 'B4').join(', ').toLowerCase() : ''); }) }
  ].filter(function (o) { return o.r.length; });
  function table(list) {
    return h('div', { class: 'tscroll', style: { maxHeight: '360px' } }, h('table', { class: 't' },
      h('thead', {}, h('tr', {}, h('th', {}, 'CP'), h('th', {}, 'Category'), h('th', {}, 'Opportunity'), h('th', {}, 'Contact'), h('th', {}, 'Next follow-up'))),
      h('tbody', {}, list.slice(0, 150).map(function (o) {
        var v = o.v;
        return h('tr', {}, h('td', {}, cpLink(v), h('div', { class: 'hint' }, v.region + ' · ' + v.smName)), h('td', {}, v.category || ''), h('td', {}, o.why),
          h('td', {}, (v.personName || '') + ' ' + (v.personMobile || '')), h('td', {}, v.followUpDate && !v.followUpDone ? fmtDate(v.followUpDate) : 'Not set'));
      }))));
  }
  var uniq = {}; ops.forEach(function (o) { o.r.forEach(function (x) { uniq[x.v.cpId || x.v.cpName] = 1; }); });
  return drillCard('Business opportunities', Object.keys(uniq).length + ' CPs show at least one opportunity. Tap a tile to see the CPs and what each one offers.',
    ops.map(function (o) { return { v: o.r.length, l: o.l, rows: o.r, hint: o.d }; }), null, table, null, 'No opportunities found yet.');
}

/** Coach view: one row per TL with the numbers a coach needs to support each team. */
function tlScorecard(vs, regT, escDays) {
  var today = todayStr();
  var allLatest = latestByCp(vs);
  var tls = A.t.People.filter(function (p) { return p.role === 'TL' && truthy(p.active === '' ? 'TRUE' : p.active) && (!A.f.region || p.region === A.f.region); });
  var rows = tls.map(function (t) {
    var smIds = A.t.People.filter(function (p) { return p.reportsTo === t.id && p.role === 'SM'; }).map(function (p) { return p.id; });
    var mine = vs.filter(function (v) { return smIds.indexOf(v.smId) >= 0 || v.smId === t.id; });
    // Each CP counts once, for the team whose SM met it last, so the TL rows add up to the coach's totals.
    var cps = allLatest.filter(function (v) { return smIds.indexOf(v.smId) >= 0 || v.smId === t.id; });
    var target = Number(t.target) || 0;
    var plan = smIds.length * (regT[t.region] || 0);
    var esc = cps.filter(function (v) { return v.followUpDate && !v.followUpDone && v.followUpDate <= addDays(today, -escDays); }).length;
    return { t: t, name: t.name, region: t.region, sms: smIds.length, cps: cps.length, target: target, pctv: target ? Math.round(cps.length * 100 / target) : 0,
      today: mine.filter(function (v) { return v._met && v.visitDate === today; }).length, plan: plan, esc: esc,
      hc: cps.filter(function (v) { return isHighCap(v); }).length, booking: cps.filter(function (v) { return v.status === 'BOOKING'; }).length,
      review: mine.filter(function (v) { return v._flags.some(function (f) { return f !== 'NOT_MET'; }); }).length };
  });
  var table = sortableTable([
    { k: 'name', l: 'TL', f: function (r) { return h('div', {}, h('b', {}, r.name), h('div', { class: 'hint' }, r.region + ' · ' + plural(r.sms, 'SM'))); } },
    { k: 'pctv', l: 'CPs met / target', n: 1, f: function (r) { return h('div', {}, r.cps + ' / ' + (r.target || '-'), h('div', { class: 'bar', style: { marginTop: '4px' } }, h('i', { style: { width: Math.min(100, r.pctv) + '%' } }))); } },
    { k: 'today', l: 'Today / plan', n: 1, f: function (r) { return r.plan ? h('span', { class: 'badge ' + (r.today >= r.plan ? 'good' : '') }, r.today + ' / ' + r.plan) : String(r.today); } },
    { k: 'esc', l: 'Follow-ups ' + escDays + '+ days', n: 1, f: function (r) { return r.esc ? h('span', { class: 'badge warn' }, String(r.esc)) : '0'; } },
    { k: 'booking', l: 'Booking active', n: 1 },
    { k: 'review', l: 'Visits to review', n: 1 }
  ], rows, 'pctv');
  return card('Team leads at a glance', 'One row per TL. Tap a column to sort. Details per SM are in the Dashboard tab.', table, 'span2');
}
