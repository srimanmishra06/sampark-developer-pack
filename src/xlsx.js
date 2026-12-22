/* ===== Tiny Excel (.xlsx) writer and reader, no library needed ===== */
var Xlsx = (function () {
  var CRC = (function () { var t = []; for (var n = 0; n < 256; n++) { var c = n; for (var k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  function crc32(b) { var c = 0xFFFFFFFF; for (var i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
  function esc(s) { return String(s === undefined || s === null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, ''); }
  function colName(i) { var s = ''; i++; while (i) { var m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; }
  function zip(files) { // files: [{name, data: Uint8Array}] stored, no compression
    var enc = new TextEncoder(), parts = [], central = [], off = 0;
    files.forEach(function (f) {
      var nm = enc.encode(f.name), d = f.data, crc = crc32(d);
      var lh = new DataView(new ArrayBuffer(30));
      lh.setUint32(0, 0x04034b50, true); lh.setUint16(4, 20, true); lh.setUint16(8, 0, true); lh.setUint16(10, 0, true); lh.setUint16(12, 0x21, true);
      lh.setUint32(14, crc, true); lh.setUint32(18, d.length, true); lh.setUint32(22, d.length, true); lh.setUint16(26, nm.length, true);
      parts.push(new Uint8Array(lh.buffer), nm, d);
      var ch = new DataView(new ArrayBuffer(46));
      ch.setUint32(0, 0x02014b50, true); ch.setUint16(4, 20, true); ch.setUint16(6, 20, true); ch.setUint16(14, 0x21, true);
      ch.setUint32(16, crc, true); ch.setUint32(20, d.length, true); ch.setUint32(24, d.length, true); ch.setUint16(28, nm.length, true); ch.setUint32(42, off, true);
      central.push(new Uint8Array(ch.buffer), nm);
      off += 30 + nm.length + d.length;
    });
    var csize = central.reduce(function (a, b) { return a + b.length; }, 0);
    var end = new DataView(new ArrayBuffer(22));
    end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true); end.setUint32(12, csize, true); end.setUint32(16, off, true);
    return new Blob(parts.concat(central, [new Uint8Array(end.buffer)]), { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  }
  function sheetXml(s) {
    var rows = s.rows, widths = s.widths || [];
    var ncol = rows.reduce(function (m, r) { return Math.max(m, r.length); }, 1);
    var cols = '<cols>';
    for (var i = 0; i < ncol; i++) cols += '<col min="' + (i + 1) + '" max="' + (i + 1) + '" width="' + (widths[i] || 20) + '" style="2" customWidth="1"/>';
    cols += '</cols>';
    var body = rows.map(function (r, ri) {
      return '<row r="' + (ri + 1) + '">' + r.map(function (v, ci) {
        return '<c r="' + colName(ci) + (ri + 1) + '" t="inlineStr" s="' + (ri === 0 && s.header ? 1 : 2) + '"><is><t xml:space="preserve">' + esc(v) + '</t></is></c>';
      }).join('') + '</row>';
    }).join('');
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
      (s.header ? '<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>' : '') +
      cols + '<sheetData>' + body + '</sheetData></worksheet>';
  }
  /** sheets: [{name, rows: [[...]], header: true, widths: []}] */
  function write(sheets) {
    var enc = new TextEncoder(), ns = 'http://schemas.openxmlformats.org/';
    var f = [
      ['[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="' + ns + 'package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
        sheets.map(function (s, i) { return '<Override PartName="/xl/worksheets/sheet' + (i + 1) + '.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>'; }).join('') + '</Types>'],
      ['_rels/.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="' + ns + 'package/2006/relationships"><Relationship Id="rId1" Type="' + ns + 'officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>'],
      ['xl/workbook.xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="' + ns + 'spreadsheetml/2006/main" xmlns:r="' + ns + 'officeDocument/2006/relationships"><sheets>' +
        sheets.map(function (s, i) { return '<sheet name="' + esc(s.name).slice(0, 31) + '" sheetId="' + (i + 1) + '" r:id="rId' + (i + 1) + '"/>'; }).join('') + '</sheets></workbook>'],
      ['xl/_rels/workbook.xml.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="' + ns + 'package/2006/relationships">' +
        sheets.map(function (s, i) { return '<Relationship Id="rId' + (i + 1) + '" Type="' + ns + 'officeDocument/2006/relationships/worksheet" Target="worksheets/sheet' + (i + 1) + '.xml"/>'; }).join('') +
        '<Relationship Id="rId' + (sheets.length + 1) + '" Type="' + ns + 'officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>'],
      ['xl/styles.xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="' + ns + 'spreadsheetml/2006/main">' +
        '<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font></fonts>' +
        '<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFA31F34"/></patternFill></fill></fills>' +
        '<borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs>' +
        '<cellXfs count="3"><xf/><xf fontId="1" fillId="2" numFmtId="49" applyFont="1" applyFill="1" applyNumberFormat="1"/><xf numFmtId="49" applyNumberFormat="1"><alignment wrapText="1" vertical="top"/></xf></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>']
    ];
    sheets.forEach(function (s, i) { f.push(['xl/worksheets/sheet' + (i + 1) + '.xml', sheetXml(s)]); });
    return zip(f.map(function (x) { return { name: x[0], data: enc.encode(x[1]) }; }));
  }

  function unzip(buf) {
    var dv = new DataView(buf), u8 = new Uint8Array(buf), dec = new TextDecoder();
    var e = -1; for (var i = buf.byteLength - 22; i >= Math.max(0, buf.byteLength - 70000); i--) if (dv.getUint32(i, true) === 0x06054b50) { e = i; break; }
    if (e < 0) throw new Error('This is not an .xlsx file.');
    var n = dv.getUint16(e + 10, true), p = dv.getUint32(e + 16, true), out = {};
    for (var k = 0; k < n; k++) {
      var method = dv.getUint16(p + 10, true), csz = dv.getUint32(p + 20, true), nl = dv.getUint16(p + 28, true), xl = dv.getUint16(p + 30, true), cl = dv.getUint16(p + 32, true), lo = dv.getUint32(p + 42, true);
      var name = dec.decode(u8.subarray(p + 46, p + 46 + nl));
      var ds = lo + 30 + dv.getUint16(lo + 26, true) + dv.getUint16(lo + 28, true);
      out[name] = { method: method, data: u8.subarray(ds, ds + csz) };
      p += 46 + nl + xl + cl;
    }
    return out;
  }
  function inflate(ent) {
    if (ent.method === 0) return Promise.resolve(new TextDecoder().decode(ent.data));
    if (typeof DecompressionStream === 'undefined') return Promise.reject(new Error('This browser cannot open .xlsx files. Use Chrome, or save the file as CSV.'));
    var stream = new Blob([ent.data]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
    return new Response(stream).text();
  }
  /** Reads the first sheet of an .xlsx file into rows of strings. */
  function read(buf) {
    var files = unzip(buf), dp = new DOMParser();
    function get(n) { var k = Object.keys(files).filter(function (x) { return x.replace(/^\//, '').toLowerCase() === n.toLowerCase(); })[0]; return k ? inflate(files[k]) : Promise.resolve(''); }
    function tags(doc, name) { return Array.prototype.slice.call(doc.getElementsByTagNameNS('*', name)); }
    return Promise.all([get('xl/workbook.xml'), get('xl/_rels/workbook.xml.rels'), get('xl/sharedStrings.xml')]).then(function (r) {
      var wb = dp.parseFromString(r[0], 'application/xml'), rels = dp.parseFromString(r[1] || '<x/>', 'application/xml');
      var first = tags(wb, 'sheet')[0];
      var rid = first ? (first.getAttribute('r:id') || first.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id')) : '';
      var rel = tags(rels, 'Relationship').filter(function (x) { return x.getAttribute('Id') === rid; })[0];
      var target = rel ? rel.getAttribute('Target').replace(/^\/?xl\//, '').replace(/^\//, '') : 'worksheets/sheet1.xml';
      var ss = r[2] ? tags(dp.parseFromString(r[2], 'application/xml'), 'si').map(function (si) { return tags(si, 't').map(function (t) { return t.textContent; }).join(''); }) : [];
      return get('xl/' + target).then(function (x) {
        var rows = [];
        tags(dp.parseFromString(x, 'application/xml'), 'row').forEach(function (row) {
          var ri = (+row.getAttribute('r') || rows.length + 1) - 1, out = [];
          tags(row, 'c').forEach(function (c, ci) {
            var ref = c.getAttribute('r'), col = ci;
            if (ref) { col = 0; var L = ref.match(/^[A-Z]+/)[0]; for (var i = 0; i < L.length; i++) col = col * 26 + L.charCodeAt(i) - 64; col--; }
            var t = c.getAttribute('t'), v = tags(c, 'v')[0], val = '';
            if (t === 's') val = ss[+(v ? v.textContent : 0)] || '';
            else if (t === 'inlineStr') val = tags(c, 't').map(function (z) { return z.textContent; }).join('');
            else if (t === 'b') val = v && v.textContent === '1' ? 'TRUE' : 'FALSE';
            else val = v ? v.textContent : '';
            if (t !== 's' && t !== 'inlineStr' && /^-?\d+\.\d{9,}$/.test(val)) val = String(+(+val).toFixed(6));
            out[col] = String(val).trim();
          });
          for (var j = 0; j < out.length; j++) if (out[j] === undefined) out[j] = '';
          rows[ri] = out;
        });
        return rows.filter(function (r) { return r && r.some(String); });
      });
    });
  }
  function download(name, sheets) {
    saveBlob(name, write(sheets));
  }
  return { write: write, read: read, download: download };
})();
