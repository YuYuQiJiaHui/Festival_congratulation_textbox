/*!
 * 树下 · art.js
 * Procedural artwork: SVG/CSS handles the page; Canvas draws cards and posters.
 * Requires vendor/qrcode.js and vendor/jsQR.js at runtime.
 */
(function (root) {
  'use strict';
  var SERIF = '"Songti SC","STSong","Noto Serif CJK SC","Noto Serif SC","SimSun",serif';
  var SANS = '"PingFang SC","Microsoft YaHei","Noto Sans CJK SC","Heiti SC",sans-serif';
  var W = 1080, H = 1440;
  var GOLD = '#e7c88f';
  var INK = '#08110d';
  var DEFAULT_PALETTE = {
    ink: INK,
    gold: GOLD,
    text: '#f1e8d5',
    muted: 'rgba(239,230,212,0.70)',
    sceneTop: '#0d2018',
    sceneMid: '#09150f',
    sceneBottom: '#050c08',
    sceneGlowWarm: 'rgba(231,200,143,0.13)',
    sceneGlowCool: 'rgba(130,190,150,0.05)',
    frame: 'rgba(231,200,143,0.28)',
    frameSoft: 'rgba(231,200,143,0.10)',
    ground: 'rgba(165,210,185,0.09)',
    starCore: '#efe6d4',
    tree: '#8fbf9f',
    paper: '#f6efe0',
    paperLight: '#fcf7ec',
    paperMid: '#f4ebd8',
    paperShade: '#eadcc3',
    paperInk: '#2e2117',
    paperInkSoft: '#33241a',
    paperMuted: '#6f5438',
    paperFaint: '#9b7a56',
    accent: '#9a6b38',
    accentSoft: 'rgba(142,100,48,0.42)',
    accentLine: 'rgba(142,100,48,0.30)',
    accentFaint: 'rgba(142,100,48,0.18)',
    grainLight: '#ffffff',
    grainDark: '#6d4b2a',
    wash: 'rgba(255,252,240,0.35)',
    seal: '#a43b3b',
    qrBg: '#f7f4ea',
    qrInner: '#fffdf7',
    headerMuted: 'rgba(239,230,212,0.58)',
    footerMuted: 'rgba(239,230,212,0.38)',
    caption: 'rgba(239,230,212,0.58)'
  };
  function resolveTheme(data) {
    try {
      var themes = root.ShuxiaThemes;
      if (themes) return themes.get(data && data.themeId, data && data.styleId);
    } catch (e) { /* fall back to defaults */ }
    return null;
  }
  function resolvePalette(data) {
    var theme = resolveTheme(data);
    var art = (theme && theme.art) || {};
    var pal = {};
    Object.keys(DEFAULT_PALETTE).forEach(function (key) {
      pal[key] = (art[key] == null || art[key] === '') ? DEFAULT_PALETTE[key] : art[key];
    });
    return pal;
  }

  function canvas() {
    var c = document.createElement('canvas');
    c.width = W; c.height = H;
    return c;
  }
  function roundRect(ctx, x, y, w, h, r) {
    var rr = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.lineTo(x + w - rr, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
    ctx.lineTo(x + w, y + h - rr);
    ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
    ctx.lineTo(x + rr, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
    ctx.lineTo(x, y + rr);
    ctx.quadraticCurveTo(x, y, x + rr, y);
    ctx.closePath();
  }
  function prng(seedText) {
    var h = 2166136261;
    for (var i = 0; i < seedText.length; i++) { h ^= seedText.charCodeAt(i); h = Math.imul(h, 16777619); }
    return function () {
      h += 0x6d2b79f5;
      var t = h;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function fitText(ctx, text, maxWidth, baseSize, family, weight) {
    var size = baseSize;
    while (size > 20) {
      ctx.font = (weight || '400') + ' ' + size + 'px ' + family;
      if (ctx.measureText(text).width <= maxWidth) return size;
      size -= 2;
    }
    ctx.font = (weight || '400') + ' ' + size + 'px ' + family;
    return size;
  }
  function drawScene(ctx, seedText, pal) {
    pal = pal || DEFAULT_PALETTE;
    var g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, pal.sceneTop);
    g.addColorStop(0.55, pal.sceneMid);
    g.addColorStop(1, pal.sceneBottom);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    var rg = ctx.createRadialGradient(830, 180, 10, 830, 180, 560);
    rg.addColorStop(0, pal.sceneGlowWarm);
    rg.addColorStop(0.5, pal.sceneGlowCool);
    rg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = rg;
    ctx.fillRect(0, 0, W, H);
    var rnd = prng(seedText || 'shuxia');
    // distant stars
    for (var i = 0; i < 110; i++) {
      var x = rnd() * W, y = rnd() * H * 0.9, r = rnd() * 1.8 + 0.4;
      ctx.globalAlpha = 0.16 + rnd() * 0.5;
      ctx.fillStyle = rnd() > 0.25 ? pal.starCore : pal.gold;
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
    // snowy ground haze
    var ground = ctx.createLinearGradient(0, H - 340, 0, H);
    ground.addColorStop(0, 'rgba(0,0,0,0)');
    ground.addColorStop(1, pal.ground);
    ctx.fillStyle = ground;
    ctx.fillRect(0, H - 340, W, 340);
    // thin frame
    ctx.strokeStyle = pal.frame;
    ctx.lineWidth = 2;
    roundRect(ctx, 36, 36, W - 72, H - 72, 26);
    ctx.stroke();
    ctx.strokeStyle = pal.frameSoft;
    ctx.lineWidth = 1;
    roundRect(ctx, 52, 52, W - 104, H - 104, 18);
    ctx.stroke();
  }
  function drawHeader(ctx, rightText, pal, copy) {
    pal = pal || DEFAULT_PALETTE;
    copy = copy || {};
    var brand = copy.brand || '树下';
    var brandEn = copy.brandEn || 'SHUXIA';
    var brandLine = Array.from(brand).join(' ') + '  /  ' + Array.from(brandEn).join(' ');
    ctx.save();
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.fillStyle = pal.gold;
    ctx.font = '500 25px ' + SANS;
    ctx.fillText(brandLine, 84, 92);
    if (rightText) {
      ctx.textAlign = 'right';
      ctx.fillStyle = pal.headerMuted;
      ctx.font = '400 22px ' + SANS;
      var t = rightText.length > 18 ? rightText.slice(0, 18) + '…' : rightText;
      ctx.fillText(t, W - 84, 92);
    }
    ctx.restore();
  }
  function drawFooter(ctx, text, pal) {
    pal = pal || DEFAULT_PALETTE;
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = pal.footerMuted;
    ctx.font = '400 18px ' + SANS;
    ctx.fillText(text, W / 2, H - 78);
    ctx.restore();
  }
  function drawLanternMotif(ctx, cx, baseY, height, alpha, pal) {
    pal = pal || DEFAULT_PALETTE;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = pal.tree;
    var rows = 4;
    for (var r = 0; r < rows; r++) {
      var y = baseY - height + height * (r / rows) * 0.84 + height * 0.13;
      var half = height * (0.14 + r * 0.085);
      var count = 2 + r;
      for (var i = 0; i < count; i++) {
        var t = count === 1 ? 0.5 : i / (count - 1);
        var x = cx - half + t * half * 2;
        var rx = height * (0.048 + r * 0.012);
        var ry = rx * 1.12;
        ctx.beginPath();
        ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }
  function drawTreeSilhouette(ctx, cx, baseY, height, alpha, pal) {
    pal = pal || DEFAULT_PALETTE;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = pal.tree;
    var w = height * 0.52;
    function tier(topY, base, half) {
      ctx.beginPath();
      ctx.moveTo(cx, topY);
      ctx.lineTo(cx + half, base);
      ctx.lineTo(cx + half * 0.56, base * 1);
      ctx.lineTo(cx - half * 0.56, base);
      ctx.lineTo(cx - half, base);
      ctx.closePath();
      ctx.fill();
    }
    tier(baseY - height, baseY - height * 0.56, w * 0.44);
    tier(baseY - height * 0.78, baseY - height * 0.28, w * 0.72);
    tier(baseY - height * 0.55, baseY, w);
    ctx.fillRect(cx - height * 0.035, baseY, height * 0.07, height * 0.10);
    ctx.restore();
  }
  function drawQrPanel(ctx, text, x, y, size, opts, pal) {
    pal = pal || DEFAULT_PALETTE;
    ctx.save();
    roundRect(ctx, x, y, size, size, 30);
    ctx.fillStyle = pal.qrBg;
    ctx.shadowColor = 'rgba(0,0,0,0.45)';
    ctx.shadowBlur = 34;
    ctx.shadowOffsetY = 14;
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;
    var qr = root.qrcode(0, 'M');
    qr.addData(String(text), 'Byte');
    qr.make();
    var count = qr.getModuleCount();
    var margin = 4;
    var total = count + margin * 2;
    var inner = size - 44;
    var moduleSize, quiet, drawn, ox, oy;
    if (opts && opts.scale) {
      // Render QR modules at integer device pixels, then composite into the design-space panel.
      var px = Math.max(1, Math.floor(inner * opts.scale / total));
      var qrCanvas = document.createElement('canvas');
      qrCanvas.width = total * px;
      qrCanvas.height = total * px;
      var qctx = qrCanvas.getContext('2d');
      qctx.fillStyle = pal.qrInner;
      qctx.fillRect(0, 0, qrCanvas.width, qrCanvas.height);
      qctx.fillStyle = pal.ink;
      for (var rr = 0; rr < count; rr++) {
        for (var cc = 0; cc < count; cc++) {
          if (qr.isDark(rr, cc)) {
            qctx.fillRect((cc + margin) * px, (rr + margin) * px, px, px);
          }
        }
      }
      drawn = qrCanvas.width / opts.scale;
      ox = x + (size - drawn) / 2;
      oy = y + (size - drawn) / 2;
      moduleSize = px / opts.scale;
      quiet = margin * moduleSize;
      var prevSmoothing = ctx.imageSmoothingEnabled;
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(qrCanvas, ox, oy, drawn, drawn);
      ctx.imageSmoothingEnabled = prevSmoothing;
    } else {
      moduleSize = Math.max(1, Math.floor(inner / total));
      quiet = margin * moduleSize;
      drawn = total * moduleSize;
      ox = x + (size - drawn) / 2;
      oy = y + (size - drawn) / 2;
      ctx.fillStyle = pal.qrInner;
      ctx.fillRect(ox, oy, drawn, drawn);
      ctx.fillStyle = pal.ink;
      for (var r = 0; r < count; r++) {
        for (var c = 0; c < count; c++) {
          if (qr.isDark(r, c)) {
            ctx.fillRect(ox + (c + margin) * moduleSize, oy + (r + margin) * moduleSize, moduleSize, moduleSize);
          }
        }
      }
    }
    ctx.restore();
    return { moduleSize: moduleSize, count: count, total: total, quiet: quiet };
  }
  function drawOrnamentSeal(ctx, cx, cy, r, color, pal) {
    pal = pal || DEFAULT_PALETTE;
    ctx.save();
    var g = ctx.createRadialGradient(cx - r * 0.35, cy - r * 0.4, r * 0.1, cx, cy, r);
    g.addColorStop(0, 'rgba(255,255,255,0.35)');
    g.addColorStop(0.35, color);
    g.addColorStop(1, 'rgba(0,0,0,0.55)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = pal.gold;
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
    var star = r * 0.48;
    ctx.fillStyle = pal.starCore;
    ctx.beginPath();
    for (var i = 0; i < 10; i++) {
      var ang = -Math.PI / 2 + i * Math.PI / 5;
      var rr = i % 2 === 0 ? star : star * 0.45;
      var px = cx + Math.cos(ang) * rr, py = cy + Math.sin(ang) * rr;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath(); ctx.fill();
    ctx.restore();
  }

  var STICKERS = [
    { id: 'heart', label: '红心' },
    { id: 'star', label: '星星' },
    { id: 'snow', label: '雪花' },
    { id: 'holly', label: '冬青' },
    { id: 'bell', label: '铃铛' },
    { id: 'gift', label: '礼物' },
    { id: 'candy', label: '拐杖糖' },
    { id: 'moon', label: '月牙' }
  ];
  var MAX_STICKERS = 6;
  // Sticker positions are stored in card design coordinates (1080 x 1440).
  var CARD_X = 70, CARD_Y = 122;
  var STICKER_ZONE = { xMin: 130, xMax: 950, yMin: 302, yMax: 857 };
  var MIN_STICKER_SIZE = 70;
  var MAX_STICKER_SIZE = 380;
  var STICKER_LAYOUTS = {
    1: [[470, 430, 250, -4]],
    2: [[300, 430, 190, -8], [640, 450, 210, 6]],
    3: [[240, 360, 160, -10], [500, 490, 210, 4], [760, 390, 160, 8]],
    4: [[200, 330, 135, -10], [360, 600, 160, 6], [610, 320, 155, 8], [800, 590, 150, -6]],
    5: [[170, 310, 125, -12], [360, 610, 150, 5], [520, 320, 125, 8], [700, 610, 155, -5], [850, 360, 115, 12]],
    6: [[150, 290, 120, -12], [330, 580, 135, 6], [500, 320, 110, 10], [660, 580, 140, -6], [825, 320, 130, 8], [880, 640, 95, 16]]
  };
  var stickerThumbCache = {};
  function isSticker(id) {
    for (var i = 0; i < STICKERS.length; i++) if (STICKERS[i].id === id) return true;
    return false;
  }
  function numOr(value, fallback) {
    return typeof value === 'number' && isFinite(value) ? value : fallback;
  }
  function clampSticker(sticker) {
    if (!sticker || !isSticker(sticker.id)) return null;
    var size = Math.min(MAX_STICKER_SIZE, Math.max(MIN_STICKER_SIZE, numOr(sticker.s, 160)));
    var radius = size * 0.53;
    var minX = STICKER_ZONE.xMin + radius, maxX = STICKER_ZONE.xMax - radius;
    var minY = STICKER_ZONE.yMin + radius, maxY = STICKER_ZONE.yMax - radius;
    var x = numOr(sticker.x, (STICKER_ZONE.xMin + STICKER_ZONE.xMax) / 2);
    var y = numOr(sticker.y, (STICKER_ZONE.yMin + STICKER_ZONE.yMax) / 2);
    x = minX > maxX ? (STICKER_ZONE.xMin + STICKER_ZONE.xMax) / 2 : Math.min(maxX, Math.max(minX, x));
    y = minY > maxY ? (STICKER_ZONE.yMin + STICKER_ZONE.yMax) / 2 : Math.min(maxY, Math.max(minY, y));
    return {
      id: sticker.id,
      x: Math.round(x * 100) / 100,
      y: Math.round(y * 100) / 100,
      s: Math.round(size * 100) / 100,
      r: Math.round(numOr(sticker.r, 0) * 10) / 10
    };
  }
  function normalizeStickers(list) {
    var out = [];
    if (!Array.isArray(list)) return out;
    var seen = {}, legacy = [];
    for (var i = 0; i < list.length; i++) {
      var raw = list[i];
      var id = typeof raw === 'string' ? raw : (raw && typeof raw === 'object' ? raw.id : null);
      if (!isSticker(id) || seen[id]) continue;
      seen[id] = true;
      if (raw && typeof raw === 'object' && typeof raw.x === 'number' && typeof raw.y === 'number' && typeof raw.s === 'number') {
        out.push({ id: id, x: raw.x, y: raw.y, s: raw.s, r: raw.r, _fixed: true });
      } else {
        out.push({ id: id, _legacy: true });
      }
      if (out.length >= MAX_STICKERS) break;
    }
    var layout = STICKER_LAYOUTS[out.length] || [];
    for (var j = 0; j < out.length; j++) {
      if (out[j]._legacy) {
        var lay = layout[j] || STICKER_LAYOUTS[1][0];
        out[j] = { id: out[j].id, x: CARD_X + lay[0], y: CARD_Y + lay[1], s: lay[2], r: lay[3] };
      }
    }
    for (var k = 0; k < out.length; k++) out[k] = clampSticker(out[k]);
    return out;
  }
  function addSticker(list, id) {
    var out = normalizeStickers(list);
    if (!isSticker(id) || out.length >= MAX_STICKERS || out.some(function (s) { return s.id === id; })) return out;
    var layout = STICKER_LAYOUTS[out.length + 1] || STICKER_LAYOUTS[MAX_STICKERS];
    var chosen = null;
    for (var i = 0; i < layout.length; i++) {
      var candidate = layout[i];
      var cx = CARD_X + candidate[0], cy = CARD_Y + candidate[1];
      var clear = true;
      for (var j = 0; j < out.length; j++) {
        var other = out[j];
        var minDist = (other.s + candidate[2]) * 0.53 * 0.9;
        if (Math.sqrt((other.x - cx) * (other.x - cx) + (other.y - cy) * (other.y - cy)) < minDist) { clear = false; break; }
      }
      if (clear) { chosen = candidate; break; }
    }
    var lay = chosen || layout[out.length] || STICKER_LAYOUTS[1][0];
    out.push(clampSticker({ id: id, x: CARD_X + lay[0], y: CARD_Y + lay[1], s: lay[2], r: lay[3] }));
    return out;
  }
  function syncStickerSelection(previous, ids) {
    var prev = normalizeStickers(previous);
    var wanted = [];
    if (Array.isArray(ids)) {
      for (var i = 0; i < ids.length; i++) {
        if (isSticker(ids[i]) && wanted.indexOf(ids[i]) === -1 && wanted.length < MAX_STICKERS) wanted.push(ids[i]);
      }
    }
    var out = [];
    for (var j = 0; j < prev.length; j++) if (wanted.indexOf(prev[j].id) >= 0) out.push(prev[j]);
    for (var k = 0; k < wanted.length; k++) {
      if (!out.some(function (s) { return s.id === wanted[k]; }) && out.length < MAX_STICKERS) out = addSticker(out, wanted[k]);
    }
    return out;
  }
  function drawSticker(ctx, id, cx, cy, size, angle) {
    if (!isSticker(id)) return;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate((angle || 0) * Math.PI / 180);
    // Die-cut paper backing.
    ctx.save();
    ctx.shadowColor = 'rgba(60,40,20,0.26)';
    ctx.shadowBlur = size * 0.09;
    ctx.shadowOffsetY = size * 0.03;
    ctx.fillStyle = '#fffaf0';
    ctx.beginPath();
    ctx.arc(0, 0, size * 0.53, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    ctx.strokeStyle = 'rgba(150,110,60,0.22)';
    ctx.lineWidth = Math.max(1, size * 0.016);
    ctx.beginPath();
    ctx.arc(0, 0, size * 0.53, 0, Math.PI * 2);
    ctx.stroke();
    var R = size * 0.34;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    if (id === 'heart') {
      var hg = ctx.createLinearGradient(0, -R, 0, R);
      hg.addColorStop(0, '#e76868');
      hg.addColorStop(1, '#a8323e');
      ctx.fillStyle = hg;
      ctx.beginPath();
      ctx.moveTo(0, R * 0.86);
      ctx.bezierCurveTo(-R * 1.35, -R * 0.02, -R * 0.74, -R * 1.05, 0, -R * 0.36);
      ctx.bezierCurveTo(R * 0.74, -R * 1.05, R * 1.35, -R * 0.02, 0, R * 0.86);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.34)';
      ctx.beginPath();
      ctx.ellipse(-R * 0.42, -R * 0.44, R * 0.16, R * 0.24, -0.5, 0, Math.PI * 2);
      ctx.fill();
    } else if (id === 'star') {
      ctx.beginPath();
      for (var si = 0; si < 10; si++) {
        var sa = -Math.PI / 2 + si * Math.PI / 5;
        var sr = si % 2 === 0 ? R : R * 0.44;
        var sx = Math.cos(sa) * sr, sy = Math.sin(sa) * sr;
        if (si === 0) ctx.moveTo(sx, sy); else ctx.lineTo(sx, sy);
      }
      ctx.closePath();
      ctx.fillStyle = '#e7c88f';
      ctx.fill();
      ctx.strokeStyle = '#c29a58';
      ctx.lineWidth = R * 0.08;
      ctx.stroke();
    } else if (id === 'snow') {
      ctx.strokeStyle = '#a9d8d2';
      ctx.lineWidth = R * 0.13;
      for (var ni = 0; ni < 6; ni++) {
        var na = ni * Math.PI / 3;
        var ux = Math.cos(na), uy = Math.sin(na);
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(ux * R * 0.92, uy * R * 0.92);
        ctx.moveTo(ux * R * 0.56, uy * R * 0.56);
        ctx.lineTo(Math.cos(na + 0.62) * R * 0.80, Math.sin(na + 0.62) * R * 0.80);
        ctx.moveTo(ux * R * 0.56, uy * R * 0.56);
        ctx.lineTo(Math.cos(na - 0.62) * R * 0.80, Math.sin(na - 0.62) * R * 0.80);
        ctx.stroke();
      }
      ctx.fillStyle = '#e7c88f';
      ctx.beginPath();
      ctx.arc(0, 0, R * 0.16, 0, Math.PI * 2);
      ctx.fill();
    } else if (id === 'holly') {
      function leaf(rot) {
        ctx.save();
        ctx.rotate(rot);
        ctx.fillStyle = '#3f7f4b';
        ctx.beginPath();
        ctx.moveTo(0, -R * 0.92);
        ctx.bezierCurveTo(R * 0.62, -R * 0.45, R * 0.54, R * 0.42, 0, R * 0.70);
        ctx.bezierCurveTo(-R * 0.54, R * 0.42, -R * 0.62, -R * 0.45, 0, -R * 0.92);
        ctx.fill();
        ctx.strokeStyle = 'rgba(20,55,30,0.42)';
        ctx.lineWidth = R * 0.06;
        ctx.beginPath();
        ctx.moveTo(0, -R * 0.78);
        ctx.lineTo(0, R * 0.55);
        ctx.stroke();
        ctx.restore();
      }
      leaf(-0.78); leaf(0.78); leaf(0);
      ctx.fillStyle = '#c74343';
      [[-R * 0.26, R * 0.30], [R * 0.26, R * 0.32], [0, R * 0.58]].forEach(function (p) {
        ctx.beginPath(); ctx.arc(p[0], p[1], R * 0.17, 0, Math.PI * 2); ctx.fill();
      });
    } else if (id === 'bell') {
      var bg = ctx.createLinearGradient(-R, -R, R, R);
      bg.addColorStop(0, '#f0d38f');
      bg.addColorStop(0.55, '#d6ad62');
      bg.addColorStop(1, '#a77d3a');
      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.moveTo(0, -R * 0.82);
      ctx.bezierCurveTo(-R * 0.72, -R * 0.55, -R * 0.62, R * 0.18, -R * 0.86, R * 0.46);
      ctx.lineTo(R * 0.86, R * 0.46);
      ctx.bezierCurveTo(R * 0.62, R * 0.18, R * 0.72, -R * 0.55, 0, -R * 0.82);
      ctx.fill();
      ctx.strokeStyle = '#8d682e';
      ctx.lineWidth = R * 0.07;
      ctx.beginPath();
      ctx.moveTo(-R * 0.62, R * 0.40);
      ctx.quadraticCurveTo(0, R * 0.56, R * 0.62, R * 0.40);
      ctx.stroke();
      ctx.fillStyle = '#c99d52';
      ctx.beginPath(); ctx.arc(0, R * 0.68, R * 0.17, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#b98d4b';
      ctx.lineWidth = R * 0.10;
      ctx.beginPath(); ctx.arc(0, -R * 0.82, R * 0.16, Math.PI, 0); ctx.stroke();
    } else if (id === 'gift') {
      ctx.fillStyle = '#b94b4b';
      roundRect(ctx, -R * 0.78, -R * 0.22, R * 1.56, R * 1.02, R * 0.08);
      ctx.fill();
      ctx.fillStyle = '#d4ae6a';
      ctx.fillRect(-R * 0.15, -R * 0.22, R * 0.30, R * 1.02);
      ctx.fillRect(-R * 0.78, R * 0.12, R * 1.56, R * 0.18);
      ctx.fillStyle = '#e7c88f';
      ctx.beginPath(); ctx.arc(-R * 0.34, -R * 0.34, R * 0.24, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(R * 0.34, -R * 0.34, R * 0.24, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fff3d6';
      ctx.beginPath(); ctx.arc(-R * 0.34, -R * 0.34, R * 0.08, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(R * 0.34, -R * 0.34, R * 0.08, 0, Math.PI * 2); ctx.fill();
    } else if (id === 'candy') {
      function candyStroke(color, dashed) {
        ctx.strokeStyle = color;
        ctx.lineWidth = R * 0.42;
        ctx.setLineDash(dashed ? [R * 0.30, R * 0.30] : []);
        ctx.beginPath();
        ctx.moveTo(-R * 0.46, R * 0.80);
        ctx.bezierCurveTo(-R * 0.46, R * 0.18, R * 0.46, R * 0.10, R * 0.46, -R * 0.30);
        ctx.bezierCurveTo(R * 0.46, -R * 0.86, -R * 0.26, -R * 0.86, -R * 0.26, -R * 0.42);
        ctx.stroke();
        ctx.setLineDash([]);
      }
      candyStroke('#f4eee2', false);
      candyStroke('#b84848', true);
    } else if (id === 'moon') {
      ctx.fillStyle = '#e7c88f';
      ctx.beginPath(); ctx.arc(0, 0, R * 0.82, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fffaf0';
      ctx.beginPath(); ctx.arc(R * 0.34, -R * 0.16, R * 0.70, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#d7dfcb';
      ctx.beginPath(); ctx.arc(-R * 0.12, -R * 0.10, R * 0.10, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#e7c88f';
      ctx.beginPath();
      for (var mi = 0; mi < 10; mi++) {
        var ma = -Math.PI / 2 + mi * Math.PI / 5;
        var mr = mi % 2 === 0 ? R * 0.22 : R * 0.10;
        var mx = R * 0.32 + Math.cos(ma) * mr, my = R * 0.48 + Math.sin(ma) * mr;
        if (mi === 0) ctx.moveTo(mx, my); else ctx.lineTo(mx, my);
      }
      ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  }
  function stickerThumbUrl(id, px) {
    if (!isSticker(id)) return '';
    var size = px || 48;
    var key = id + ':' + size;
    if (stickerThumbCache[key]) return stickerThumbCache[key];
    var dpr = 2;
    var c = document.createElement('canvas');
    c.width = size * dpr;
    c.height = size * dpr;
    var tctx = c.getContext('2d');
    tctx.scale(dpr, dpr);
    drawSticker(tctx, id, size / 2, size / 2, size / 1.06, 0);
    stickerThumbCache[key] = c.toDataURL('image/png');
    return stickerThumbCache[key];
  }

  function wrapCanvasText(ctx, text, maxWidth) {
    var lines = [];
    var paragraphs = String(text).split('\n');
    for (var p = 0; p < paragraphs.length; p++) {
      var para = paragraphs[p];
      if (!para) { lines.push(''); continue; }
      var chars = Array.from(para);
      var line = '';
      for (var i = 0; i < chars.length; i++) {
        var ch = chars[i];
        if (line && ctx.measureText(line + ch).width > maxWidth) {
          lines.push(line);
          line = ch;
        } else {
          line += ch;
        }
      }
      if (line) lines.push(line);
    }
    return lines;
  }
  function cardDateText(ms) {
    var d = new Date(typeof ms === 'number' ? ms : Date.now());
    function p(n) { return n < 10 ? '0' + n : String(n); }
    return d.getFullYear() + '.' + p(d.getMonth() + 1) + '.' + p(d.getDate());
  }
  function makeMessageCard(data) {
    data = data || {};
    var pal = resolvePalette(data);
    var theme = resolveTheme(data);
    var copy = (theme && theme.copy) || {};
    // 2.5x device scale keeps the long-payload QR at 4-5 pixels per module.
    var S = 2.5;
    var c = document.createElement('canvas');
    c.width = Math.round(W * S);
    c.height = Math.round(H * S);
    var ctx = c.getContext('2d');
    ctx.scale(S, S);
    drawScene(ctx, data.field ? String(data.field).slice(0, 64) : 'message', pal);
    drawHeader(ctx, '', pal, copy);
    var cx = 70, cy = 122, cw = 940, ch = 1210;
    var ix = cx + 64, right = cx + cw - 64, iw = right - ix;
    // --- paper card ---
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.5)';
    ctx.shadowBlur = 42;
    ctx.shadowOffsetY = 20;
    roundRect(ctx, cx, cy, cw, ch, 28);
    ctx.fillStyle = pal.paper;
    ctx.fill();
    ctx.restore();
    var paper = ctx.createLinearGradient(cx, cy, cx + cw, cy + ch);
    paper.addColorStop(0, pal.paperLight);
    paper.addColorStop(0.5, pal.paperMid);
    paper.addColorStop(1, pal.paperShade);
    roundRect(ctx, cx, cy, cw, ch, 28);
    ctx.fillStyle = paper;
    ctx.fill();
    ctx.save();
    roundRect(ctx, cx, cy, cw, ch, 28);
    ctx.clip();
    var rnd = prng(data.field ? String(data.field).slice(0, 96) : 'paper');
    for (var g = 0; g < 320; g++) {
      var gx = cx + rnd() * cw, gy = cy + rnd() * ch;
      ctx.globalAlpha = 0.035 + rnd() * 0.05;
      ctx.fillStyle = rnd() > 0.45 ? pal.grainDark : pal.grainLight;
      ctx.beginPath(); ctx.arc(gx, gy, 0.6 + rnd() * 1.2, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
    var wash = ctx.createRadialGradient(cx + cw * 0.25, cy + ch * 0.16, 10, cx + cw * 0.25, cy + ch * 0.16, cw * 0.8);
    wash.addColorStop(0, pal.wash);
    wash.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = wash;
    ctx.fillRect(cx, cy, cw, ch);
    // A quiet brand watermark under the stickers.
    if (theme && theme.id === 'newyear') drawLanternMotif(ctx, cx + cw * 0.80, cy + 700, 360, 0.045, pal);
    else drawTreeSilhouette(ctx, cx + cw * 0.80, cy + 670, 360, 0.045, pal);
    ctx.restore();
    ctx.save();
    ctx.strokeStyle = pal.accentSoft;
    ctx.lineWidth = 1.5;
    roundRect(ctx, cx + 14, cy + 14, cw - 28, ch - 28, 20);
    ctx.stroke();
    ctx.strokeStyle = pal.accentFaint;
    ctx.lineWidth = 1;
    roundRect(ctx, cx + 22, cy + 22, cw - 44, ch - 44, 16);
    ctx.stroke();
    ctx.restore();
    // --- recipient only: the card carries no message or sender plaintext ---
    ctx.save();
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.fillStyle = pal.accent;
    ctx.font = '600 28px ' + SANS;
    ctx.fillText('To', ix, cy + 92);
    ctx.fillStyle = pal.paperInk;
    var recipient = '@' + (data.recipient || data.ownerName || copy.cardRecipientFallback || '树主');
    fitText(ctx, recipient, iw - 120, 46, SERIF, '700');
    ctx.fillText(recipient, ix + 58, cy + 92);
    ctx.restore();
    drawOrnamentSeal(ctx, right - 30, cy + 92, 34, data.sealColor || pal.seal, pal);
    // --- rules ---
    function rule(y) {
      ctx.save();
      ctx.strokeStyle = pal.accentLine;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(ix, y);
      ctx.lineTo(right, y);
      ctx.stroke();
      ctx.restore();
    }
    rule(cy + 152);
    // --- stickers (optional; positions and sizes are stored in card coordinates) ---
    var stickers = normalizeStickers(data.stickers);
    for (var st = 0; st < stickers.length; st++) {
      var sticker = stickers[st];
      drawSticker(ctx, sticker.id, sticker.x, sticker.y, sticker.s, sticker.r);
    }
    rule(cy + 752);
    // --- QR seal / footer ---
    var qrSize = 400;
    var qy = cy + 776;
    drawQrPanel(ctx, data.field, ix, qy, qrSize, { scale: S }, pal);
    var fx = ix + qrSize + 38;
    ctx.save();
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.fillStyle = pal.accent;
    ctx.font = '600 19px ' + SANS;
    ctx.fillText(copy.cardSealLabel || '封 缄 联  ·  SCAN TO UNSEAL', fx, qy + 36);
    ctx.fillStyle = pal.paperInkSoft;
    ctx.font = '500 30px ' + SERIF;
    ctx.fillText(copy.cardOwnerLine1 || '把这张贺卡发给树主', fx, qy + 92);
    ctx.fillStyle = pal.paperMuted;
    ctx.font = '400 21px ' + SANS;
    ctx.fillText(copy.cardOwnerLine2 || '树主在《树下》上传这张图片，', fx, qy + 146);
    ctx.fillText(copy.cardOwnerLine3 || '信就会飞到树上。', fx, qy + 180);
    ctx.fillStyle = pal.paperFaint;
    ctx.font = '400 17px ' + SANS;
    ctx.fillText('扫不了图？让发信人复制', fx, qy + 262);
    ctx.fillText('「密文字段」发给你。', fx, qy + 290);
    ctx.restore();
    // --- caption outside the card ---
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = pal.caption;
    ctx.font = '400 24px ' + SANS;
    ctx.fillText(copy.cardCaption || '把这张贺卡发给树主 · 树主在《树下》里上传图片就能拆开', W / 2, 1368);
    ctx.restore();
    return c;
  }

  function makeInvitePoster(data) {
    data = data || {};
    var pal = resolvePalette(data);
    var theme = resolveTheme(data);
    var copy = (theme && theme.copy) || {};
    var c = canvas(), ctx = c.getContext('2d');
    drawScene(ctx, data.url || 'invite', pal);
    drawHeader(ctx, copy.invitePosterHeader || '一封只属于你的信', pal, copy);
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = pal.text;
    var title = (copy.inviteTitlePrefix || '给 @') + data.ownerName + (copy.inviteTitleSuffix || ' 的树');
    fitText(ctx, title, 900, 60, SERIF, '700');
    ctx.fillText(title, W / 2, 172);
    ctx.fillStyle = pal.muted;
    ctx.font = '400 28px ' + SANS;
    var inviteSub = copy.inviteSubtitle || '挂一份祝福';
    var sub = data.treeName ? ('「' + data.treeName + '」 · ' + inviteSub) : inviteSub;
    fitText(ctx, sub, 860, 28, SANS, '400');
    ctx.fillText(sub, W / 2, 234);
    ctx.restore();
    if (theme && theme.id === 'newyear') drawLanternMotif(ctx, 910, 780, 560, 0.10, pal);
    else drawTreeSilhouette(ctx, 910, 720, 560, 0.10, pal);
    drawQrPanel(ctx, data.url, 140, 300, 800, null, pal);
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = pal.text;
    ctx.font = '500 34px ' + SERIF;
    ctx.fillText(copy.invitePosterCta || '扫一扫，写一封只属于你的信', W / 2, 1176);
    ctx.fillStyle = pal.muted;
    ctx.font = '400 23px ' + SANS;
    ctx.fillText(copy.invitePosterNote || '不用注册，不用下载；写下的字不会上传到任何服务器。', W / 2, 1224);
    ctx.fillStyle = pal.gold;
    ctx.font = '400 21px ' + SANS;
    ctx.fillText(data.sourceLabel || '', W / 2, 1284);
    ctx.restore();
    drawFooter(ctx, '密文只有' + (copy.ownerWord || '树主') + '能拆开 · ' + (copy.brand || '树下'), pal);
    return c;
  }

  function makePromoPoster(data) {
    data = data || {};
    var pal = resolvePalette(data);
    var theme = resolveTheme(data);
    var copy = (theme && theme.copy) || {};
    var c = canvas(), ctx = c.getContext('2d');
    drawScene(ctx, data.url || 'promo', pal);
    drawHeader(ctx, copy.promoHeader || '一棵只属于你的树', pal, copy);
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = pal.text;
    ctx.font = '700 92px ' + SERIF;
    ctx.fillText(copy.promoTitle || '树 下', W / 2, 180);
    ctx.fillStyle = pal.gold;
    ctx.font = '400 28px ' + SANS;
    ctx.fillText(copy.promoSubtitle || 'S H U X I A  ·  把祝福挂上树', W / 2, 252);
    ctx.fillStyle = pal.muted;
    ctx.font = '400 25px ' + SANS;
    ctx.fillText(copy.promoLead || '朋友写下祝福，封进一张贺卡；你把它挂到自己的树上。', W / 2, 304);
    ctx.restore();
    if (theme && theme.id === 'newyear') drawLanternMotif(ctx, 880, 800, 600, 0.10, pal);
    else drawTreeSilhouette(ctx, 880, 760, 600, 0.10, pal);
    drawQrPanel(ctx, data.url, 140, 350, 800, null, pal);
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = pal.text;
    ctx.font = '500 34px ' + SERIF;
    ctx.fillText(copy.promoQrCta || '扫码，种下你的第一棵树', W / 2, 1222);
    ctx.fillStyle = pal.muted;
    ctx.font = '400 23px ' + SANS;
    ctx.fillText(copy.promoTagline || '无账号 · 无服务器 · 没有公开广场', W / 2, 1272);
    ctx.restore();
    drawFooter(ctx, copy.promoFooter || '所有数据只存在你的浏览器里 · 请先备份你的树', pal);
    return c;
  }

  // ---------- QR image decoding (local only) ----------
  function loadImage(file) {
    if (typeof createImageBitmap === 'function') {
      return createImageBitmap(file).catch(function () { return loadImageElement(file); });
    }
    return loadImageElement(file);
  }
  function loadImageElement(file) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(file);
      var img = new Image();
      img.onload = function () { URL.revokeObjectURL(url); resolve(img); };
      img.onerror = function () { URL.revokeObjectURL(url); reject(new Error('图片读不出来。')); };
      img.src = url;
    });
  }
  function tryDecodeSource(source, sw, sh) {
    function attempt(dstW, dstH, sx, sy, srcW, srcH) {
      var canvasEl = document.createElement('canvas');
      canvasEl.width = dstW; canvasEl.height = dstH;
      var ctx = canvasEl.getContext('2d', { willReadFrequently: true });
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(source, sx, sy, srcW, srcH, 0, 0, dstW, dstH);
      var img = ctx.getImageData(0, 0, dstW, dstH);
      if (typeof root.jsQR !== 'function') throw new Error('二维码识别组件没有加载。');
      var result = root.jsQR(img.data, dstW, dstH, { inversionAttempts: 'attemptBoth' });
      if (result && result.data) return result.data;
      // nearest-neighbour upscaling sometimes helps small screenshots
      if (dstW < 900) {
        var up = document.createElement('canvas');
        up.width = dstW * 2; up.height = dstH * 2;
        var uctx = up.getContext('2d');
        uctx.imageSmoothingEnabled = false;
        uctx.drawImage(canvasEl, 0, 0, up.width, up.height);
        var uimg = uctx.getImageData(0, 0, up.width, up.height);
        var r2 = root.jsQR(uimg.data, up.width, up.height, { inversionAttempts: 'attemptBoth' });
        if (r2 && r2.data) return r2.data;
      }
      return null;
    }
    var maxDim = Math.max(sw, sh);
    var scales = [2000, 1400, 1000, 700];
    for (var i = 0; i < scales.length; i++) {
      var target = Math.min(maxDim, scales[i]);
      var ratio = target / maxDim;
      var w = Math.max(1, Math.round(sw * ratio));
      var h = Math.max(1, Math.round(sh * ratio));
      var got = attempt(w, h, 0, 0, sw, sh);
      if (got) return got;
    }
    // Center square crop (our cards put the QR in the middle).
    var side = Math.min(sw, sh);
    var crops = [[0.82, 0.5, 0.5], [0.62, 0.5, 0.5], [0.82, 0.5, 0.42]];
    for (var c = 0; c < crops.length; c++) {
      var frac = crops[c][0], cx = sw * crops[c][1], cy = sh * crops[c][2];
      var size = side * frac;
      var sx = Math.max(0, Math.round(cx - size / 2));
      var sy = Math.max(0, Math.round(cy - size / 2));
      if (sx + size > sw) sx = sw - size;
      if (sy + size > sh) sy = sh - size;
      var target2 = Math.min(size, 1400);
      var ratio2 = target2 / size;
      var got2 = attempt(Math.round(size * ratio2), Math.round(size * ratio2), sx, sy, size, size);
      if (got2) return got2;
    }
    return null;
  }
  async function decodeQrImage(file) {
    if (!file) throw new Error('没有选择图片。');
    if (file.size > 25 * 1024 * 1024) throw new Error('图片太大（超过 25MB），请压缩或截屏后再试。');
    var source = await loadImage(file);
    var sw = source.width || source.naturalWidth;
    var sh = source.height || source.naturalHeight;
    if (!sw || !sh) throw new Error('图片尺寸读不出来。');
    var text = tryDecodeSource(source, sw, sh);
    if (!text) throw new Error('没有在图片里找到二维码。请换一张清晰的贺卡图，或让朋友复制「密文字段」发给你。');
    return text;
  }

  root.ShuxiaArt = {
    makeMessageCard: makeMessageCard,
    makeInvitePoster: makeInvitePoster,
    makePromoPoster: makePromoPoster,
    decodeQrImage: decodeQrImage,
    STICKERS: STICKERS,
    MAX_STICKERS: MAX_STICKERS,
    STICKER_ZONE: STICKER_ZONE,
    MIN_STICKER_SIZE: MIN_STICKER_SIZE,
    MAX_STICKER_SIZE: MAX_STICKER_SIZE,
    isSticker: isSticker,
    normalizeStickers: normalizeStickers,
    clampSticker: clampSticker,
    addSticker: addSticker,
    syncStickerSelection: syncStickerSelection,
    stickerThumbUrl: stickerThumbUrl,
    _prng: prng
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
