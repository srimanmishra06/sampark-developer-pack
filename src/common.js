/* ===== Shared browser helpers ===== */
var S = { demo: false };

function samparkPage() {
  var p = String(window.SAMPARK_PAGE || '');
  if (p && p.indexOf('__') !== 0) return p;
  var q = new URLSearchParams(location.search).get('page');
  if (q) return q === 'admin' ? 'admin' : 'sm';
  return location.hash.indexOf('admin') >= 0 ? 'admin' : 'sm';
}

function isAppsScript() { return !!(window.google && google.script && google.script.run); }

function api(req) {
  if (window.SamparkSP && SamparkSP.enabled()) return SamparkSP.call(req);
  if (isAppsScript()) {
    return new Promise(function (res, rej) {
      google.script.run.withSuccessHandler(function (s) { res(JSON.parse(s)); }).withFailureHandler(function (e) { rej(e); }).api(JSON.stringify(req));
    });
  }
  if (window.SAMPARK_API_URL) {
    return fetch(window.SAMPARK_API_URL, { method: 'POST', body: JSON.stringify(req), redirect: 'follow' }).then(function (r) { return r.json(); });
  }
  S.demo = true;
  return SamparkDemo.call(req);
}

function h(tag, attrs) {
  var el = document.createElement(tag);
  attrs = attrs || {};
  for (var k in attrs) {
    var v = attrs[k];
    if (v === undefined || v === null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
    else if (k.indexOf('on') === 0 && typeof v === 'function') el.addEventListener(k.slice(2), v);
    else if (k === 'html') el.innerHTML = v;
    else if (k === 'value') el.value = v;
    else if (v === true) el.setAttribute(k, '');
    else el.setAttribute(k, v);
  }
  for (var i = 2; i < arguments.length; i++) add(el, arguments[i]);
  return el;
}
function add(el, c) {
  if (c === undefined || c === null || c === false) return;
  if (Array.isArray(c)) { c.forEach(function (x) { add(el, x); }); return; }
  el.appendChild(c instanceof Node ? c : document.createTextNode(String(c)));
}
function clear(el) { while (el.firstChild) el.removeChild(el.firstChild); return el; }
function $(sel, root) { return (root || document).querySelector(sel); }
function esc(s) { return String(s === undefined || s === null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

function todayStr(d) {
  d = d || new Date();
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}
function addDays(ds, n) { var d = new Date(ds + 'T00:00:00'); d.setDate(d.getDate() + n); return todayStr(d); }
function fmtDate(ds) {
  if (!ds) return '';
  var d = new Date(String(ds).length === 10 ? ds + 'T00:00:00' : ds);
  if (isNaN(d)) return ds;
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}
function fmtDateTime(iso) {
  if (!iso) return '';
  var d = new Date(iso);
  if (isNaN(d)) return iso;
  return d.toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
}
function truthy(v) { return samparkTruthy(v); }

/** Chip group: single or multi select. Returns element with .get() and .set() */
function chipGroup(options, opts) {
  opts = opts || {};
  var multi = !!opts.multi, max = opts.max || 0;
  var sel = multi ? (opts.value || []).slice() : (opts.value || '');
  var wrap = h('div', { class: 'chips' + (opts.cls ? ' ' + opts.cls : '') });
  var btns = [];
  options.forEach(function (o) {
    var val = typeof o === 'object' ? o.value : o;
    var label = typeof o === 'object' ? o.label : o;
    var b = h('button', { type: 'button', class: 'chip' + (opts.big ? ' big' : '') });
    if (typeof label === 'string') b.textContent = label; else add(b, label);
    b.dataset.v = val;
    b.addEventListener('click', function () {
      if (multi) {
        var i = sel.indexOf(val);
        if (i >= 0) sel.splice(i, 1);
        else { if (max && sel.length >= max) sel.shift(); sel.push(val); }
      } else sel = (sel === val && opts.toggle) ? '' : val;
      paint();
      if (opts.onchange) opts.onchange(multi ? sel.slice() : sel);
    });
    btns.push(b); wrap.appendChild(b);
  });
  function paint() { btns.forEach(function (b) { var on = multi ? sel.indexOf(b.dataset.v) >= 0 : sel === b.dataset.v; b.classList.toggle('on', on); }); }
  paint();
  wrap.get = function () { return multi ? sel.slice() : sel; };
  wrap.set = function (v) { sel = multi ? (v || []).slice() : (v || ''); paint(); };
  return wrap;
}

function modal(title, body, actions) {
  var bg = h('div', { class: 'modal-bg' });
  var m = h('div', { class: 'modal' }, h('h3', {}, title), body, h('div', { class: 'actions' }, actions || []));
  bg.appendChild(m);
  bg.addEventListener('click', function (e) { if (e.target === bg) close(); });
  function close() { if (bg.parentNode) bg.parentNode.removeChild(bg); }
  document.body.appendChild(bg);
  bg.close = close;
  return bg;
}

function loadScript(src) {
  return new Promise(function (res, rej) {
    var s = document.createElement('script');
    s.src = src; s.onload = res; s.onerror = function () { rej(new Error('Could not load ' + src)); };
    document.head.appendChild(s);
  });
}

/* ===== Photo: EXIF, OCR of the GPS strip, compression, hashing ===== */
var Photo = {
  readExif: function (file) {
    if (!window.exifr) return Promise.resolve(null);
    return exifr.parse(file, { gps: true, tiff: true, exif: true }).then(function (x) {
      if (!x) return null;
      var out = {};
      if (isFinite(x.latitude) && isFinite(x.longitude) && (x.latitude !== 0 || x.longitude !== 0)) { out.lat = +x.latitude.toFixed(6); out.lng = +x.longitude.toFixed(6); }
      var dt = x.DateTimeOriginal || x.CreateDate || x.ModifyDate;
      if (dt instanceof Date && !isNaN(dt)) out.time = dt.toISOString();
      return (out.lat || out.time) ? out : null;
    }).catch(function () { return null; });
  },

  loadImage: function (file) {
    return new Promise(function (res, rej) {
      var url = URL.createObjectURL(file);
      var img = new Image();
      img.onload = function () { res(img); };
      img.onerror = function () { rej(new Error('Could not open this image')); };
      img.src = url;
    });
  },

  /** Crop the bottom strip, upscale, grayscale, invert (white text on dark band -> dark text on light) */
  stripCanvas: function (img, mode) {
    var w = img.naturalWidth, hgt = img.naturalHeight;
    var sx = Math.round(w * 0.18), sy = Math.round(hgt * 0.74), sw = w - sx, sh = hgt - sy;
    var scale = Math.min(3, Math.max(1, 1800 / sw));
    var c = document.createElement('canvas');
    c.width = Math.round(sw * scale); c.height = Math.round(sh * scale);
    var ctx = c.getContext('2d');
    ctx.drawImage(img, sx, sy, sw, sh, 0, 0, c.width, c.height);
    var d = ctx.getImageData(0, 0, c.width, c.height), p = d.data;
    for (var i = 0; i < p.length; i += 4) {
      var g = 0.299 * p[i] + 0.587 * p[i + 1] + 0.114 * p[i + 2];
      var v = 255 - g;
      if (mode === 'threshold') v = v > 110 ? 255 : 0;
      p[i] = p[i + 1] = p[i + 2] = v;
    }
    ctx.putImageData(d, 0, 0);
    return c;
  },

  worker: null,
  getWorker: function () {
    if (Photo.worker) return Photo.worker;
    Photo.worker = loadScript('https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js').then(function () {
      if (!window.SAMPARK_TESSDATA) return Tesseract.createWorker('eng');
      // Language data shipped next to the page (used by the demo)
      // Put it in the same browser cache (IndexedDB keyval-store) that Tesseract reads before downloading.
      return fetch(window.SAMPARK_TESSDATA).then(function (r) { if (!r.ok) throw new Error('OCR data ' + r.status); return r.arrayBuffer(); })
        .then(function (buf) {
          return new Promise(function (res, rej) {
            var req = indexedDB.open('keyval-store');
            req.onupgradeneeded = function () { req.result.createObjectStore('keyval'); };
            req.onerror = function () { rej(req.error); };
            req.onsuccess = function () {
              var tx = req.result.transaction('keyval', 'readwrite');
              tx.objectStore('keyval').put(new Uint8Array(buf), './eng.traineddata');
              tx.oncomplete = function () { req.result.close(); res(); };
              tx.onerror = function () { rej(tx.error); };
            };
          });
        })
        .then(function () { return Tesseract.createWorker('eng'); });
    });
    return Photo.worker;
  },

  ocr: function (img) {
    return Photo.getWorker().then(function (worker) {
      var a = Photo.stripCanvas(img, 'threshold');
      return worker.recognize(a).then(function (r) {
        var parsed = parseGpsStrip(r.data.text);
        if (parsed.lat && parsed.time) return parsed;
        var b = Photo.stripCanvas(img, 'plain');
        return worker.recognize(b).then(function (r2) {
          var p2 = parseGpsStrip(r2.data.text);
          ['lat', 'lng', 'time', 'address', 'city'].forEach(function (k) { if (!parsed[k] && p2[k]) parsed[k] = p2[k]; });
          parsed.raw = (parsed.raw || '') + '\n---\n' + p2.raw;
          return parsed;
        });
      });
    });
  },

  compress: function (img, maxSide, quality) {
    var w = img.naturalWidth, hgt = img.naturalHeight;
    var s = Math.min(1, maxSide / Math.max(w, hgt));
    var c = document.createElement('canvas');
    c.width = Math.round(w * s); c.height = Math.round(hgt * s);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    var url = c.toDataURL('image/jpeg', quality);
    return { base64: url.split(',')[1], mime: 'image/jpeg', dataUrl: url };
  },

  hash: function (file) {
    return file.arrayBuffer().then(function (buf) {
      if (window.crypto && crypto.subtle) {
        return crypto.subtle.digest('SHA-256', buf).then(function (d) {
          return Array.from(new Uint8Array(d)).slice(0, 16).map(function (b) { return b.toString(16).padStart(2, '0'); }).join('');
        });
      }
      var a = new Uint8Array(buf), x = 2166136261;
      for (var i = 0; i < a.length; i += 7) { x ^= a[i]; x = Math.imul(x, 16777619); }
      return 'f' + (x >>> 0).toString(16) + '-' + a.length;
    });
  }
};

/** Parse the text strip of GPS Map Camera style photos. */
function parseGpsStrip(text, tzDefault) {
  var t = String(text || '').replace(/\r/g, '');
  var out = { raw: t };
  var lat = t.match(/La[ti1l][^0-9\-]{0,6}(-?\d{1,3}[.,]\d{3,8})/i);
  var lng = t.match(/Lo[n][g9]?[^0-9\-]{0,6}(-?\d{1,3}[.,]\d{3,8})/i);
  if (lat) out.lat = +lat[1].replace(',', '.');
  if (lng) out.lng = +lng[1].replace(',', '.');
  if (!lat || !lng) {
    var pair = t.match(/(-?\d{1,2}\.\d{4,8})\s*[°,;\s]+\s*[NS]?\s*,?\s*(-?\d{2,3}\.\d{4,8})/);
    if (pair) { out.lat = out.lat || +pair[1]; out.lng = out.lng || +pair[2]; }
  }
  if (out.lat && (out.lat < -90 || out.lat > 90)) delete out.lat;
  if (out.lng && (out.lng < -180 || out.lng > 180)) delete out.lng;
  var dm = t.match(/(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{4})\D{0,4}(\d{1,2})[:.](\d{2})(?:[:.](\d{2}))?\s*([AaPp]\.?[Mm])?/);
  if (dm) {
    var dd = +dm[1], mo = +dm[2], yy = +dm[3], hh = +dm[4], mi = +dm[5], ss = +(dm[6] || 0);
    var ap = dm[7] ? dm[7].replace('.', '').toUpperCase() : '';
    if (ap === 'PM' && hh < 12) hh += 12;
    if (ap === 'AM' && hh === 12) hh = 0;
    var tz = t.match(/GMT\s*([+\-])\s*(\d{1,2})[:.]?(\d{2})/i);
    var off = tz ? tz[1] + String(tz[2]).padStart(2, '0') + ':' + tz[3] : (tzDefault || '+05:30');
    if (mo > 12 && dd <= 12) { var tmp = dd; dd = mo; mo = tmp; }
    var iso = yy + '-' + String(mo).padStart(2, '0') + '-' + String(dd).padStart(2, '0') + 'T' + String(hh).padStart(2, '0') + ':' + String(mi).padStart(2, '0') + ':' + String(ss).padStart(2, '0') + off;
    var d = new Date(iso);
    if (!isNaN(d)) out.time = d.toISOString();
  }
  var lines = t.split('\n').map(function (l) { return l.replace(/[|_~=“”"]+/g, ' ').replace(/\s+/g, ' ').trim(); }).filter(Boolean);
  var addrLine = lines.filter(function (l) { return /\b\d{6}\b/.test(l) && /[A-Za-z]{3,}/.test(l); })[0];
  if (addrLine) out.address = addrLine.replace(/^(?:\S{1,3}\s+)+(?=[A-Z][A-Za-z]{2,})/, '').replace(/^[^A-Za-z0-9]+/, '');
  var cityLine = lines.filter(function (l) { return /India/i.test(l) && l !== addrLine && !/Lat|Long/i.test(l); })[0];
  if (cityLine) out.city = cityLine.replace(/^.*?([A-Z][A-Za-z ]+,\s*[A-Z]{2,},\s*India).*$/, '$1');
  if (!out.address && out.city) out.address = out.city;
  else if (out.address && out.city && out.address.indexOf(out.city.split(',')[0]) < 0) out.address = out.address + ' (' + out.city + ')';
  return out;
}

function getDeviceLocation(timeoutMs) {
  return new Promise(function (res) {
    if (!navigator.geolocation) return res(null);
    var done = false;
    var t = setTimeout(function () { if (!done) { done = true; res(null); } }, timeoutMs || 15000);
    navigator.geolocation.getCurrentPosition(function (p) {
      if (done) return; done = true; clearTimeout(t);
      res({ lat: +p.coords.latitude.toFixed(6), lng: +p.coords.longitude.toFixed(6), acc: Math.round(p.coords.accuracy) });
    }, function () { if (!done) { done = true; clearTimeout(t); res(null); } }, { enableHighAccuracy: true, timeout: timeoutMs || 15000, maximumAge: 60000 });
  });
}

function topbar(title, sub, right) {
  return h('div', { class: 'topbar' },
    h('img', { class: 'logo', src: window.SAMPARK_LOGO, alt: 'Arvind SmartSpaces' }),
    h('div', { class: 'divider' }),
    h('div', {}, h('div', { class: 'title' }, title), sub ? h('div', { class: 'sub' }, sub) : null),
    h('div', { class: 'spacer' }), right || null);
}

function demoBanner() {
  return S.demo ? h('div', { class: 'demo-banner' }, 'Demo mode: sample data saved only in this browser. Nothing is sent anywhere. ',
    h('a', { href: '#', onclick: function (e) { e.preventDefault(); SamparkDemo.reset(); location.reload(); } }, 'Reset demo data'), ' · ',
    h('a', { href: '#', onclick: function (e) { e.preventDefault(); var to = samparkPage() === 'admin' ? 'sm' : 'admin'; window.SAMPARK_PAGE = to; try { location.hash = to; } catch (x) { } var root = document.getElementById('app'); if (to === 'admin') adminStart(root); else smStart(root); } }, samparkPage() === 'admin' ? 'Switch to the SM visit form' : 'Switch to the dashboard (PIN 1111)')) : null;
}

/** Expand {projects} / {competitors} tokens in question options for a region */
function questionOptions(q, region, boot) {
  var opts = String(q.options || '').split(';').map(function (x) { return x.trim(); }).filter(Boolean);
  var out = [];
  opts.forEach(function (o) {
    if (o === '{projects}') {
      // region can be one city or a list: the CP's own city first, then the other cities they are interested in.
      var cities = [].concat(region || []).filter(Boolean);
      var home = cities[0];
      var ps = [];
      cities.forEach(function (c) { boot.projects.forEach(function (p) { if (p.region === c) ps.push(p); }); });
      if (!ps.length) ps = boot.projects;
      ps.forEach(function (p) {
        var name = p.name + (p.region && p.region !== home ? ', ' + p.region : '');
        out.push(name + (/^upcoming$/i.test(p.stage || '') ? ' (upcoming)' : ''));
      });
      out.push('None of these');
    } else if (o === '{competitors}') {
      var home0 = [].concat(region || [])[0];
      var cs = boot.competitors.filter(function (c) { return c.region === home0; });
      cs.forEach(function (c) { out.push(c.name); });
    } else out.push(o);
  });
  var seen = {};
  return out.filter(function (o) { if (seen[o]) return false; seen[o] = 1; return true; });
}

function rangeOf(q, defMin, defMax) {
  var m = String(q.options || '').match(/(-?\d+)\s*-\s*(-?\d+)/);
  return m ? [+m[1], +m[2]] : [defMin, defMax];
}

/** Saves a generated file. Inside the Claude demo it goes through the platform's download prompt. */
function saveBlob(name, blob) {
  function plain() { var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove(); }
  if (window.claude && typeof window.claude.use === 'function') {
    return window.claude.use('downloads').then(function (d) {
      if (!d) return plain();
      return d.save({ filename: name, data: blob }).catch(function (e) { if (e && e.code !== 'declined') alert('Could not download: ' + (e.message || e.code)); });
    }).catch(plain);
  }
  plain();
}
