/* QEC Medha Onneshon 2026 - certificate maker (no dependencies).
   QECCert.config()            -> settings from certificate/config.json (cached)
   QECCert.make(rec[,cfg])     -> Promise<Blob>  one A4 landscape PDF
   QECCert.zip(files[,cb])     -> Promise<Blob>  ZIP of {name, blob}
   QECCert.fileName(rec)       -> "Certificate_<roll>_<Name>.pdf"
   rec = { name, roll, cls, merit }  (merit may be empty: participant certificate)
   Layout numbers are the same as the approved template (2048 x 1448 grid). */
(function (g) {
  'use strict';
  var BASE = (document.currentScript && document.currentScript.src ? document.currentScript.src : location.href).replace(/[^\/]*(\?.*)?$/, '');
  var VER = (document.currentScript && /[?&]v=([\w.-]+)/.exec(document.currentScript.src || '') || [0, ''])[1];
  var Q = VER ? '?v=' + VER : '';
  var W = 2048, H = 1448, OUT_W = 2923;            // template grid; A4 landscape at 250 dpi
  var PURPLE = '#4a0f52', INK = '#2b2b2b', SOFT = '#3a3a3a', GREY = '#8a8a8a', BN_SCALE = 0.96;
  var cache = {};

  function once(k, fn) { return cache[k] || (cache[k] = fn()); }
  function config() {
    return once('cfg', function () {
      return fetch(BASE + 'config.json' + (Q || '?t=' + Math.floor(Date.now() / 60000)), { cache: 'no-cache' }).then(function (r) { if (!r.ok) throw new Error('config'); return r.json(); });
    });
  }
  function loadImg(src) {
    return once('img:' + src, function () {
      return new Promise(function (ok, bad) { var i = new Image(); i.onload = function () { ok(i); }; i.onerror = function () { bad(new Error('Could not load ' + src)); }; i.src = src; });
    });
  }
  function loadFonts() {
    return once('fonts', function () {
      var def = [['QEC Lora', 'lora-400.woff2', '400', 'normal'], ['QEC Lora', 'lora-600.woff2', '600', 'normal'], ['QEC Lora', 'lora-400i.woff2', '400', 'italic'],
        ['QEC Lora', 'lora-600i.woff2', '600', 'italic'], ['QEC Bengali', 'bengali-600.woff2', '600', 'normal']];
      return Promise.all(def.map(function (d) {
        var f = new FontFace(d[0], 'url(' + BASE + 'fonts/' + d[1] + Q + ')', { weight: d[2], style: d[3] });
        return f.load().then(function (x) { document.fonts.add(x); });
      }));
    });
  }
  function assets() { return Promise.all([loadFonts(), loadImg(BASE + 'base.jpg' + Q), loadImg(BASE + 'sig-coo.png' + Q)]).then(function (a) { return { base: a[1], coo: a[2] }; }); }

  function ordinal(n) { n = +n; var v = n % 100, s = (v >= 11 && v <= 13) ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' }[n % 10] || 'th'); return n + s; }
  function cleanName(n) {
    n = String(n == null ? '' : n).replace(/\s+/g, ' ').trim();
    if (n && (n === n.toUpperCase() || n === n.toLowerCase()) && /[A-Za-z]/.test(n)) n = n.toLowerCase().replace(/(^|[\s.'-])([a-z])/g, function (m, a, b) { return a + b.toUpperCase(); });
    return n;
  }
  function certNo(rec, cfg) { return cfg.certPrefix + '-C' + rec.cls + '/' + cfg.year + '/' + rec.roll; }
  function isMerit(rec, cfg) { var m = parseInt(rec.merit, 10); return m > 0 && m <= cfg.meritThreshold; }
  function fileName(rec) { return 'Certificate_' + rec.roll + '_' + (cleanName(rec.name).replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'Student') + '.pdf'; }

  /* fonts: [style, weight, family] */
  var R = ['normal', '400', 'QEC Lora'], B = ['normal', '600', 'QEC Lora'], I = ['italic', '400', 'QEC Lora'], SI = ['italic', '600', 'QEC Lora'], BN = ['normal', '600', 'QEC Bengali'];
  function fnt(f, size) { return f[0] + ' ' + f[1] + ' ' + size + 'px "' + f[2] + '", "QEC Bengali", Georgia, serif'; }
  function runW(ctx, runs, size) { var t = 0; runs.forEach(function (r) { var s = r[1] === BN ? size * BN_SCALE : size; ctx.font = fnt(r[1], s); t += ctx.measureText(r[0]).width; }); return t; }
  function centred(ctx, runs, cx, y, size) {
    var x = cx - runW(ctx, runs, size) / 2; ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'left';
    runs.forEach(function (r) { var s = r[1] === BN ? size * BN_SCALE : size; ctx.font = fnt(r[1], s); ctx.fillStyle = r[2]; ctx.fillText(r[0], x, y); x += ctx.measureText(r[0]).width; });
  }
  function linesFor(rec, cfg) {
    var ex = cfg.examEn, bn = cfg.examBn, c = rec.cls;
    var exam = [[ex, B, INK], [' (', R, INK], [bn, BN, INK], [')', R, INK]];
    var wish = [['QEC Academy is proud of this achievement and wishes continued success at every step ahead.', I, SOFT]];
    if (isMerit(rec, cfg)) return [[['In recognition of outstanding performance in the', R, INK]], exam,
      [['organized by QEC Academy, securing the ', R, INK], [ordinal(rec.merit) + ' Merit Position', B, PURPLE], [' in Class ' + c + '.', R, INK]], wish];
    return [[['In recognition of participating in and successfully passing the', R, INK]], exam, [['for Class ' + c + ', organized by QEC Academy.', R, INK]], wish];
  }

  function paint(ctx, a, rec, cfg) {
    ctx.save(); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, OUT_W, Math.round(OUT_W * H / W));
    var k = OUT_W / W; ctx.scale(k, k); ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(a.base, 0, 0, W, H);
    var cx = 1024, name = cleanName(rec.name), size = 73, maxw = 930;
    ctx.font = fnt(SI, size); while (size > 44 && ctx.measureText(name).width > maxw) { size--; ctx.font = fnt(SI, size); }
    if (ctx.measureText(name).width <= maxw) centred(ctx, [[name, SI, PURPLE]], cx, 653, size);
    else {
      var w = name.split(' '), best = 1, bd = 1e9;
      for (var i = 1; i < w.length; i++) { var d = Math.abs(runW(ctx, [[w.slice(0, i).join(' '), SI, 0]], 44) - runW(ctx, [[w.slice(i).join(' '), SI, 0]], 44)); if (d < bd) { bd = d; best = i; } }
      centred(ctx, [[w.slice(0, best).join(' '), SI, PURPLE]], cx, 628, 44); centred(ctx, [[w.slice(best).join(' '), SI, PURPLE]], cx, 676, 44);
    }
    centred(ctx, [['Exam Roll: ' + rec.roll, R, SOFT]], cx, 729, 30.4);
    linesFor(rec, cfg).forEach(function (ln, i) { centred(ctx, ln, cx, 813 + 34 * 1.006 + 55 * i, 34); });
    centred(ctx, [['Date: ' + cfg.issueDate, R, SOFT]], cx, 1078 + 30.4 * 1.006, 30.4);
    centred(ctx, [[cfg.leftLabel, R, INK]], 461.5, 1224.8 + 28 * 1.006, 28);
    centred(ctx, [[cfg.rightLabel, R, INK]], 1586.5, 1224.8 + 28 * 1.006, 28);
    ctx.font = fnt(R, 18.2); ctx.fillStyle = GREY; ctx.textAlign = 'left'; ctx.fillText(certNo(rec, cfg), 172, 1327.8 + 18.2 * 1.006);
    var hh = 132, ww = hh * a.coo.naturalWidth / a.coo.naturalHeight; ctx.drawImage(a.coo, 461.5 - ww / 2, 1212 - hh, ww, hh);
    ctx.restore();
  }

  var _cv = null;
  function jpegBytes(rec, cfg) {
    return assets().then(function (a) {
      var cv = _cv || (_cv = document.createElement('canvas')); cv.width = OUT_W; cv.height = Math.round(OUT_W * H / W);
      var ctx = cv.getContext('2d'); paint(ctx, a, rec, cfg);
      return new Promise(function (ok, bad) { cv.toBlob(function (b) { if (!b) return bad(new Error('Could not draw the certificate')); b.arrayBuffer().then(function (x) { ok({ bytes: new Uint8Array(x), w: cv.width, h: cv.height }); }, bad); }, 'image/jpeg', 0.93); });
    });
  }

  /* one-page PDF around the JPEG */
  function pdf(j, title, subject) {
    var enc = new TextEncoder(), parts = [], off = [], len = 0;
    function put(x) { var b = typeof x === 'string' ? enc.encode(x) : x; parts.push(b); len += b.length; }
    function obj(n, body) { off[n] = len; put(n + ' 0 obj\n'); put(body); put('\nendobj\n'); }
    var pw = 841.89, ph = 595.28, esc = function (s) { return String(s).replace(/[^\x20-\x7e]/g, '?').replace(/([()\\])/g, '\\$1'); };
    put('%PDF-1.4\n%\xe2\xe3\xcf\xd3\n');
    obj(1, '<< /Type /Catalog /Pages 2 0 R >>'); obj(2, '<< /Type /Pages /Kids [3 0 R] /Count 1 >>');
    obj(3, '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + pw + ' ' + ph + '] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>');
    off[4] = len; put('4 0 obj\n<< /Type /XObject /Subtype /Image /Width ' + j.w + ' /Height ' + j.h + ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' + j.bytes.length + ' >>\nstream\n'); put(j.bytes); put('\nendstream\nendobj\n');
    var cs = 'q ' + pw + ' 0 0 ' + ph + ' 0 0 cm /Im0 Do Q'; obj(5, '<< /Length ' + cs.length + ' >>\nstream\n' + cs + '\nendstream');
    obj(6, '<< /Title (' + esc(title) + ') /Author (QEC Academy) /Subject (' + esc(subject) + ') /Producer (QEC Academy) >>');
    var x = len; put('xref\n0 7\n0000000000 65535 f \n'); for (var n = 1; n <= 6; n++) put(('0000000000' + off[n]).slice(-10) + ' 00000 n \n');
    put('trailer\n<< /Size 7 /Root 1 0 R /Info 6 0 R >>\nstartxref\n' + x + '\n%%EOF\n');
    return new Blob(parts, { type: 'application/pdf' });
  }

  function make(rec, cfg) {
    return (cfg ? Promise.resolve(cfg) : config()).then(function (c) {
      rec = { name: cleanName(rec.name), roll: String(rec.roll).trim(), cls: String(rec.cls).trim(), merit: rec.merit };
      return jpegBytes(rec, c).then(function (j) { return pdf(j, 'Certificate - ' + rec.name + ' - ' + c.examEn, certNo(rec, c)); });
    });
  }

  /* ZIP (store, no compression: PDFs are already compressed) */
  var CRC = (function () { var t = new Uint32Array(256); for (var n = 0; n < 256; n++) { var c = n; for (var k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  function crc32(u) { var c = 0xFFFFFFFF; for (var i = 0; i < u.length; i++) c = CRC[(c ^ u[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
  function zip(files, cb) {
    var enc = new TextEncoder(), out = [], cen = [], off = 0, i = 0, d = new Date();
    var dt = ((d.getFullYear() - 1980) << 9 | (d.getMonth() + 1) << 5 | d.getDate()) & 0xFFFF, tm = (d.getHours() << 11 | d.getMinutes() << 5 | (d.getSeconds() >> 1)) & 0xFFFF;
    function u16(v) { return [v & 255, (v >> 8) & 255]; } function u32(v) { return [v & 255, (v >>> 8) & 255, (v >>> 16) & 255, (v >>> 24) & 255]; }
    function next() {
      if (i >= files.length) {
        var cs = 0; cen.forEach(function (c) { cs += c.length; out.push(c); });
        var e = [0x50, 0x4b, 5, 6, 0, 0, 0, 0].concat(u16(files.length), u16(files.length), u32(cs), u32(off), [0, 0]); out.push(new Uint8Array(e));
        return Promise.resolve(new Blob(out, { type: 'application/zip' }));
      }
      var f = files[i++]; return f.blob.arrayBuffer().then(function (ab) {
        var data = new Uint8Array(ab), nm = enc.encode(f.name), crc = crc32(data);
        var lh = new Uint8Array([0x50, 0x4b, 3, 4].concat(u16(20), u16(0x0800), u16(0), u16(tm), u16(dt), u32(crc), u32(data.length), u32(data.length), u16(nm.length), u16(0)));
        out.push(lh, nm, data);
        cen.push(new Uint8Array([0x50, 0x4b, 1, 2].concat(u16(20), u16(20), u16(0x0800), u16(0), u16(tm), u16(dt), u32(crc), u32(data.length), u32(data.length), u16(nm.length), u16(0), u16(0), u16(0), u16(0), u32(0), u32(off)).concat(Array.prototype.slice.call(nm))));
        off += lh.length + nm.length + data.length; if (cb) cb(i, files.length); return next();
      });
    }
    return next();
  }

  g.QECCert = { config: config, make: make, zip: zip, fileName: fileName, isMerit: isMerit, preload: assets, certNo: certNo };
})(window);
