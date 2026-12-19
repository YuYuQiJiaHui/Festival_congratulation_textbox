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
  function normalizeHex(value) {
    return typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value) ? value.toLowerCase() : '';
  }
  function hexRgb(hex) {
    return [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];
  }
  function rgbHex(rgb) {
    return '#' + rgb.map(function (v) { return ('0' + Math.max(0, Math.min(255, Math.round(v))).toString(16)).slice(-2); }).join('');
  }
  function mixHex(hex, target, ratio) {
    var a = hexRgb(hex), b = hexRgb(target);
    return rgbHex([a[0] + (b[0] - a[0]) * ratio, a[1] + (b[1] - a[1]) * ratio, a[2] + (b[2] - a[2]) * ratio]);
  }
  function shadeHex(hex, factor) {
    return rgbHex(hexRgb(hex).map(function (v) { return v * factor; }));
  }
  function luminanceOf(hex) {
    var c = hexRgb(hex);
    return (0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]) / 255;
  }
  function applyCardPaperColor(pal, value) {
    var hex = normalizeHex(value);
    if (!hex) return pal;
    pal.paper = hex;
    pal.paperMid = hex;
    pal.paperLight = mixHex(hex, '#ffffff', 0.32);
    pal.paperShade = mixHex(hex, '#000000', 0.16);
    if (luminanceOf(hex) < 0.52) {
      pal.paperInk = '#f8f2e4';
      pal.paperInkSoft = '#f3ead8';
      pal.paperMuted = 'rgba(248,242,228,0.78)';
      pal.paperFaint = 'rgba(248,242,228,0.58)';
      pal.accent = '#f2c47b';
      pal.accentSoft = 'rgba(242,196,123,0.50)';
      pal.accentLine = 'rgba(242,196,123,0.36)';
      pal.accentFaint = 'rgba(242,196,123,0.20)';
      pal.grainDark = '#f6e9cf';
      pal.wash = 'rgba(255,255,255,0.10)';
    }
    return pal;
  }
  function resolvePalette(data) {
    var theme = resolveTheme(data);
    var art = (theme && theme.art) || {};
    var pal = {};
    Object.keys(DEFAULT_PALETTE).forEach(function (key) {
      pal[key] = (art[key] == null || art[key] === '') ? DEFAULT_PALETTE[key] : art[key];
    });
    if (data && data.card) applyCardPaperColor(pal, data.card.paper);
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
  function drawScene(ctx, seedText, pal, width, height) {
    pal = pal || DEFAULT_PALETTE;
    var cw = width || W, chh = height || H;
    var g = ctx.createLinearGradient(0, 0, 0, chh);
    g.addColorStop(0, pal.sceneTop);
    g.addColorStop(0.55, pal.sceneMid);
    g.addColorStop(1, pal.sceneBottom);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, cw, chh);
    var rg = ctx.createRadialGradient(cw * 0.77, chh * 0.125, 10, cw * 0.77, chh * 0.125, Math.max(cw, chh) * 0.56);
    rg.addColorStop(0, pal.sceneGlowWarm);
    rg.addColorStop(0.5, pal.sceneGlowCool);
    rg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = rg;
    ctx.fillRect(0, 0, cw, chh);
    var rnd = prng(seedText || 'shuxia');
    // distant stars
    for (var i = 0; i < 110; i++) {
      var x = rnd() * cw, y = rnd() * chh * 0.9, r = rnd() * 1.8 + 0.4;
      ctx.globalAlpha = 0.16 + rnd() * 0.5;
      ctx.fillStyle = rnd() > 0.25 ? pal.starCore : pal.gold;
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
    // snowy ground haze
    var ground = ctx.createLinearGradient(0, chh - 340, 0, chh);
    ground.addColorStop(0, 'rgba(0,0,0,0)');
    ground.addColorStop(1, pal.ground);
    ctx.fillStyle = ground;
    ctx.fillRect(0, chh - 340, cw, 340);
    // thin frame
    ctx.strokeStyle = pal.frame;
    ctx.lineWidth = 2;
    roundRect(ctx, 36, 36, cw - 72, chh - 72, 26);
    ctx.stroke();
    ctx.strokeStyle = pal.frameSoft;
    ctx.lineWidth = 1;
    roundRect(ctx, 52, 52, cw - 104, chh - 104, 18);
    ctx.stroke();
  }
  function drawHeader(ctx, rightText, pal, copy, width) {
    pal = pal || DEFAULT_PALETTE;
    copy = copy || {};
    var cw = width || W;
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
      ctx.fillText(t, cw - 84, 92);
    }
    ctx.restore();
  }
  function drawFooter(ctx, text, pal, height) {
    pal = pal || DEFAULT_PALETTE;
    var chh = height || H;
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = pal.footerMuted;
    ctx.font = '400 18px ' + SANS;
    ctx.fillText(text, W / 2, chh - 78);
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
  var qrScriptPromises = Object.create(null);
  function ensureVendor(src, globalName) {
    if (typeof root[globalName] === 'function') return Promise.resolve();
    if (qrScriptPromises[src]) return qrScriptPromises[src];
    qrScriptPromises[src] = new Promise(function (resolve, reject) {
      var script = document.createElement('script');
      script.src = src;
      script.async = true;
      script.onload = function () {
        if (typeof root[globalName] !== 'function') {
          delete qrScriptPromises[src];
          reject(new Error('二维码组件没有正确加载。'));
          return;
        }
        resolve();
      };
      script.onerror = function () {
        delete qrScriptPromises[src];
        reject(new Error('二维码组件加载失败，请检查网络后重试。'));
      };
      document.head.appendChild(script);
    });
    return qrScriptPromises[src];
  }
  function ensureQrEncoder() { return ensureVendor('vendor/qrcode.js', 'qrcode'); }
  function ensureQrDecoder() { return ensureVendor('vendor/jsQR.js', 'jsQR'); }
  function drawQrPanel(ctx, text, x, y, size, opts, pal) {
    pal = pal || DEFAULT_PALETTE;
    if (typeof root.qrcode !== 'function') throw new Error('二维码组件没有加载。');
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
    var qrInk = (pal && pal.qrInk) || '#111111';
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
      qctx.fillStyle = qrInk;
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
      ctx.fillStyle = qrInk;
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
  var REAL_CARD_RATIOS = [
    { id: '3:4', label: '3 : 4', w: 3, h: 4, hint: '经典竖卡' },
    { id: '4:5', label: '4 : 5', w: 4, h: 5, hint: '稍短竖卡' },
    { id: '1:1', label: '1 : 1', w: 1, h: 1, hint: '方卡' },
    { id: '9:16', label: '9 : 16', w: 9, h: 16, hint: '长竖卡' }
  ];
  var MAX_DECORATIONS = 12;
  function getCardRatio(id) {
    for (var i = 0; i < REAL_CARD_RATIOS.length; i++) if (REAL_CARD_RATIOS[i].id === id) return REAL_CARD_RATIOS[i];
    return null;
  }
  function cardLayout(card) {
    var ratio = getCardRatio(card && card.ratio) || REAL_CARD_RATIOS[0];
    var height = Math.round(W * ratio.h / ratio.w);
    var ch = height - 230;
    var qy = CARD_Y + ch - 34 - 400;
    return {
      ratio: ratio.id, W: W, H: height, S: 2.5,
      cx: 70, cy: 122, cw: 940, ch: ch,
      qrX: 134, qrY: qy, qrSize: 400,
      zone: { xMin: 130, xMax: 950, yMin: 302, yMax: qy - 41 }
    };
  }
  function mapStickerLayout(lay, zone) {
    var z = zone || STICKER_ZONE;
    var nx = (CARD_X + lay[0] - STICKER_ZONE.xMin) / (STICKER_ZONE.xMax - STICKER_ZONE.xMin);
    var ny = (CARD_Y + lay[1] - STICKER_ZONE.yMin) / (STICKER_ZONE.yMax - STICKER_ZONE.yMin);
    return [z.xMin + nx * (z.xMax - z.xMin), z.yMin + ny * (z.yMax - z.yMin), lay[2], lay[3]];
  }
  var stickerThumbCache = {};
  function isSticker(id) {
    for (var i = 0; i < STICKERS.length; i++) if (STICKERS[i].id === id) return true;
    return false;
  }
  function numOr(value, fallback) {
    return typeof value === 'number' && isFinite(value) ? value : fallback;
  }
  function layerNumber(value, fallback) {
    return typeof value === 'number' && isFinite(value) ? value : fallback;
  }
  function copyLayerZ(target, source) {
    if (target && source && typeof source.z === 'number' && isFinite(source.z)) target.z = source.z;
    return target;
  }
  function clampSticker(sticker, zone) {
    if (!sticker || !isSticker(sticker.id)) return null;
    var z = zone || STICKER_ZONE;
    var zW = z.xMax - z.xMin, zH = z.yMax - z.yMin;
    var maxSize = Math.min(MAX_STICKER_SIZE, Math.max(MIN_STICKER_SIZE, Math.min(zW, zH) / 1.06));
    var size = Math.min(maxSize, Math.max(MIN_STICKER_SIZE, numOr(sticker.s, 160)));
    var radius = size * 0.53;
    var minX = z.xMin + radius, maxX = z.xMax - radius;
    var minY = z.yMin + radius, maxY = z.yMax - radius;
    var x = numOr(sticker.x, (z.xMin + z.xMax) / 2);
    var y = numOr(sticker.y, (z.yMin + z.yMax) / 2);
    x = minX > maxX ? (z.xMin + z.xMax) / 2 : Math.min(maxX, Math.max(minX, x));
    y = minY > maxY ? (z.yMin + z.yMax) / 2 : Math.min(maxY, Math.max(minY, y));
    return copyLayerZ({
      id: sticker.id,
      x: Math.round(x * 100) / 100,
      y: Math.round(y * 100) / 100,
      s: Math.round(size * 100) / 100,
      r: Math.round(numOr(sticker.r, 0) * 10) / 10
    }, sticker);
  }
  function normalizeStickers(list, zone) {
    var z = zone || STICKER_ZONE;
    var out = [];
    if (!Array.isArray(list)) return out;
    var seen = {}, legacy = [];
    for (var i = 0; i < list.length; i++) {
      var raw = list[i];
      var id = typeof raw === 'string' ? raw : (raw && typeof raw === 'object' ? raw.id : null);
      if (!isSticker(id) || seen[id]) continue;
      seen[id] = true;
      if (raw && typeof raw === 'object' && typeof raw.x === 'number' && typeof raw.y === 'number' && typeof raw.s === 'number') {
        out.push(copyLayerZ({ id: id, x: raw.x, y: raw.y, s: raw.s, r: raw.r, _fixed: true }, raw));
      } else {
        out.push({ id: id, _legacy: true });
      }
      if (out.length >= MAX_STICKERS) break;
    }
    var layout = STICKER_LAYOUTS[out.length] || [];
    for (var j = 0; j < out.length; j++) {
      if (out[j]._legacy) {
        var mapped = mapStickerLayout(layout[j] || STICKER_LAYOUTS[1][0], z);
        out[j] = { id: out[j].id, x: mapped[0], y: mapped[1], s: mapped[2], r: mapped[3] };
      }
    }
    for (var k = 0; k < out.length; k++) out[k] = clampSticker(out[k], z);
    return out;
  }
  function addSticker(list, id, zone) {
    var z = zone || STICKER_ZONE;
    var out = normalizeStickers(list, z);
    if (!isSticker(id) || out.length >= MAX_STICKERS || out.some(function (s) { return s.id === id; })) return out;
    var layout = (STICKER_LAYOUTS[out.length + 1] || STICKER_LAYOUTS[MAX_STICKERS]).map(function (lay) { return mapStickerLayout(lay, z); });
    var chosen = null;
    for (var i = 0; i < layout.length; i++) {
      var candidate = layout[i];
      var cx = candidate[0], cy = candidate[1];
      var clear = true;
      for (var j = 0; j < out.length; j++) {
        var other = out[j];
        var minDist = (other.s + candidate[2]) * 0.53 * 0.9;
        if (Math.sqrt((other.x - cx) * (other.x - cx) + (other.y - cy) * (other.y - cy)) < minDist) { clear = false; break; }
      }
      if (clear) { chosen = candidate; break; }
    }
    var lay = chosen || layout[out.length] || mapStickerLayout(STICKER_LAYOUTS[1][0], z);
    out.push(clampSticker({ id: id, x: lay[0], y: lay[1], s: lay[2], r: lay[3] }, z));
    return out;
  }
  function syncStickerSelection(previous, ids, zone) {
    var z = zone || STICKER_ZONE;
    var prev = normalizeStickers(previous, z);
    var wanted = [];
    if (Array.isArray(ids)) {
      for (var i = 0; i < ids.length; i++) {
        if (isSticker(ids[i]) && wanted.indexOf(ids[i]) === -1 && wanted.length < MAX_STICKERS) wanted.push(ids[i]);
      }
    }
    var out = [];
    for (var j = 0; j < prev.length; j++) if (wanted.indexOf(prev[j].id) >= 0) out.push(prev[j]);
    for (var k = 0; k < wanted.length; k++) {
      if (!out.some(function (s) { return s.id === wanted[k]; }) && out.length < MAX_STICKERS) out = addSticker(out, wanted[k], z);
    }
    return out;
  }
  function remapStickers(stickers, fromZone, toZone) {
    var fz = fromZone || STICKER_ZONE, tz = toZone || STICKER_ZONE;
    var list = normalizeStickers(stickers, fz);
    return list.map(function (s) {
      var nx = (s.x - fz.xMin) / (fz.xMax - fz.xMin);
      var ny = (s.y - fz.yMin) / (fz.yMax - fz.yMin);
      return clampSticker({ id: s.id, x: tz.xMin + nx * (tz.xMax - tz.xMin), y: tz.yMin + ny * (tz.yMax - tz.yMin), s: s.s, r: s.r, z: s.z }, tz);
    });
  }

  // ---------- Card asset packs (loaded from the editable JSON registry) ----------
  // Top-level registry: assets/registry.json. Each entry points to a folder's
  // pack.json; item files are resolved relative to that manifest. Add a folder,
  // write its pack.json, and register it in assets/registry.json — no JS edit.
  var ASSET_REGISTRY_URL = 'assets/registry.json';
  var assetRegistryPromise = null;
  var assetPacks = [];
  var assetImageCache = {};
  var emojiDataCache = {};
  function isLocalAssetPath(value) {
    if (typeof value !== 'string' || !value) return false;
    if (value.indexOf('\\') !== -1 || value.indexOf('..') !== -1) return false;
    if (/^[a-z][a-z0-9+.-]*:/i.test(value) || value.charAt(0) === '/') return false;
    return /^assets\/[A-Za-z0-9][A-Za-z0-9._/-]*$/.test(value);
  }
  function emojiDataUrl(emoji) {
    if (emojiDataCache[emoji]) return emojiDataCache[emoji];
    if (typeof document === 'undefined') return '';
    var c = document.createElement('canvas');
    c.width = 128; c.height = 128;
    var ctx = c.getContext('2d');
    ctx.clearRect(0, 0, 128, 128);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '96px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji","Twemoji Mozilla",sans-serif';
    ctx.fillText(emoji, 64, 68);
    var url = c.toDataURL('image/png');
    emojiDataCache[emoji] = url;
    return url;
  }
  function normalizeAssetPack(raw, manifestPath) {
    if (!raw || typeof raw !== 'object') return null;
    var id = typeof raw.id === 'string' && /^[a-z0-9][a-z0-9_-]{0,31}$/.test(raw.id) ? raw.id : '';
    if (!id) return null;
    var slash = manifestPath.lastIndexOf('/');
    var folder = slash < 0 ? 'assets/' : manifestPath.slice(0, slash + 1);
    if (!isLocalAssetPath(folder + 'x')) return null;
    var pack = {
      id: id,
      label: typeof raw.label === 'string' && raw.label ? raw.label : id,
      folder: folder,
      items: []
    };
    var seen = {};
    (Array.isArray(raw.items) ? raw.items : []).forEach(function (it) {
      if (!it || typeof it !== 'object') return;
      var itemId = typeof it.id === 'string' && /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/.test(it.id) ? it.id : '';
      if (!itemId || seen[itemId]) return;
      var label = typeof it.label === 'string' && it.label ? it.label : itemId;
      var w = Number(it.w != null ? it.w : it.width);
      var h = Number(it.h != null ? it.h : it.height);
      if (!Number.isFinite(w) || w <= 0) w = 128;
      if (!Number.isFinite(h) || h <= 0) h = 128;
      var item = { id: itemId, pack: id, label: label, w: w, h: h };
      if (it.source === 'emoji' || typeof it.emoji === 'string') {
        if (typeof it.emoji !== 'string' || !it.emoji) return;
        var emojiSrc = emojiDataUrl(it.emoji);
        if (!emojiSrc) return;
        item.src = emojiSrc;
      } else {
        var rel = typeof it.file === 'string' ? it.file.trim() : (typeof it.src === 'string' ? it.src.trim() : '');
        if (!rel) return;
        var full = folder + rel;
        if (!isLocalAssetPath(full)) return;
        item.src = full;
      }
      seen[itemId] = true;
      pack.items.push(item);
    });
    return pack.items.length ? pack : null;
  }
  function loadAssetRegistry() {
    if (assetRegistryPromise) return assetRegistryPromise;
    if (typeof fetch !== 'function' || typeof document === 'undefined') {
      assetPacks = [];
      assetRegistryPromise = Promise.resolve(assetPacks);
      return assetRegistryPromise;
    }
    assetRegistryPromise = fetch(ASSET_REGISTRY_URL, { cache: 'no-store' }).then(function (res) {
      if (!res.ok) throw new Error('素材注册表加载失败：' + res.status);
      return res.json();
    }).then(function (registry) {
      var list = registry && Array.isArray(registry.packs) ? registry.packs : [];
      return Promise.all(list.map(function (entry) {
        var manifestPath = typeof entry === 'string' ? entry : (entry && typeof entry.manifest === 'string' ? entry.manifest : '');
        manifestPath = String(manifestPath || '').trim();
        if (!isLocalAssetPath(manifestPath) || !/\.json$/i.test(manifestPath)) return null;
        return fetch(manifestPath, { cache: 'no-store' }).then(function (res) {
          if (!res.ok) throw new Error(res.status);
          return res.json();
        }).then(function (rawPack) {
          return normalizeAssetPack(rawPack, manifestPath);
        }).catch(function () { return null; });
      }));
    }).then(function (packs) {
      assetPacks = packs.filter(function (p) { return !!p; });
      return assetPacks;
    }).catch(function (err) {
      assetPacks = [];
      if (typeof console !== 'undefined' && console.warn) console.warn('素材注册表加载失败：', err);
      return assetPacks;
    });
    return assetRegistryPromise;
  }
  function cardAssetPacks() {
    return assetPacks;
  }
  function findAsset(packId, assetId) {
    var packs = cardAssetPacks();
    for (var i = 0; i < packs.length; i++) {
      if (packs[i].id !== packId) continue;
      for (var j = 0; j < packs[i].items.length; j++) if (packs[i].items[j].id === assetId) return packs[i].items[j];
    }
    return null;
  }
  function normalizeCard(raw) {
    var card = { ratio: '3:4', paper: '', decorations: [] };
    if (raw && typeof raw === 'object') {
      var ratio = getCardRatio(raw.ratio);
      if (ratio) card.ratio = ratio.id;
      var paper = normalizeHex(raw.paper);
      if (paper) card.paper = paper;
      card.decorations = normalizeDecorations(raw.decorations, cardLayout(card));
    }
    return card;
  }
  function clampDecoration(item, layout, asset) {
    if (!item) return null;
    var a = asset || findAsset(item.pack, item.asset);
    if (!a) return null;
    var L = layout || cardLayout(null);
    var z = L.zone;
    var aspect = (a.h || 1) / (a.w || 1);
    var maxW = Math.min(z.xMax - z.xMin, (z.yMax - z.yMin) / aspect);
    if (!(maxW > 0)) return null;
    var minW = Math.min(40, maxW);
    var w = Math.min(maxW, Math.max(minW, numOr(item.w, maxW * 0.38)));
    var h = w * aspect;
    var halfW = w / 2, halfH = h / 2;
    var minX = z.xMin + halfW, maxX = z.xMax - halfW;
    var minY = z.yMin + halfH, maxY = z.yMax - halfH;
    var x = numOr(item.x, (z.xMin + z.xMax) / 2);
    var y = numOr(item.y, (z.yMin + z.yMax) / 2);
    x = minX > maxX ? (z.xMin + z.xMax) / 2 : Math.min(maxX, Math.max(minX, x));
    y = minY > maxY ? (z.yMin + z.yMax) / 2 : Math.min(maxY, Math.max(minY, y));
    return copyLayerZ({
      uid: typeof item.uid === 'string' && item.uid ? item.uid : 'deco',
      pack: item.pack, asset: item.asset,
      x: Math.round(x * 100) / 100, y: Math.round(y * 100) / 100,
      w: Math.round(w * 100) / 100, r: Math.round(numOr(item.r, 0) * 10) / 10
    }, item);
  }
  function normalizeDecorations(list, layout) {
    var out = [];
    if (!Array.isArray(list)) return out;
    var seen = {};
    for (var i = 0; i < list.length && out.length < MAX_DECORATIONS; i++) {
      var raw = list[i];
      if (!raw || typeof raw !== 'object') continue;
      var pack = typeof raw.pack === 'string' ? raw.pack : '';
      var asset = typeof raw.asset === 'string' ? raw.asset : '';
      var a = findAsset(pack, asset);
      if (!a) continue;
      var uid = typeof raw.uid === 'string' && raw.uid ? raw.uid : ('deco-' + i);
      if (seen[uid]) uid = uid + '-' + i;
      seen[uid] = true;
      var item = clampDecoration({ uid: uid, pack: pack, asset: asset, x: raw.x, y: raw.y, w: raw.w, r: raw.r, z: raw.z }, layout, a);
      if (item) out.push(item);
    }
    return out;
  }
  function addDecoration(list, pack, assetId, layout) {
    var L = layout || cardLayout(null);
    var out = normalizeDecorations(list, L);
    if (out.length >= MAX_DECORATIONS) return out;
    var a = findAsset(pack, assetId);
    if (!a) return out;
    var z = L.zone;
    var aspect = (a.h || 1) / (a.w || 1);
    var maxW = Math.min(z.xMax - z.xMin, (z.yMax - z.yMin) / aspect);
    var w = Math.max(Math.min(40, maxW), Math.min(maxW, Math.min(240, (z.xMax - z.xMin) * 0.22)));
    var spots = [[-0.08, -0.06], [0.08, 0.04], [-0.12, 0.10], [0.12, -0.10], [0, 0.12], [0, -0.12]];
    var spot = spots[out.length % spots.length];
    var cx = (z.xMin + z.xMax) / 2 + (z.xMax - z.xMin) * spot[0];
    var cy = (z.yMin + z.yMax) / 2 + (z.yMax - z.yMin) * spot[1];
    var uid = 'd' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
    var added = clampDecoration({ uid: uid, pack: pack, asset: assetId, x: cx, y: cy, w: w, r: 0 }, L, a);
    if (added) out.push(added);
    return out;
  }
  function layerEntries(decorations, stickers) {
    var entries = [];
    (decorations || []).forEach(function (d, index) {
      if (!d) return;
      entries.push({ kind: 'deco', index: index, item: d, z: layerNumber(d.z, index) });
    });
    (stickers || []).forEach(function (s, index) {
      if (!s) return;
      entries.push({ kind: 'sticker', index: index, item: s, z: layerNumber(s.z, 1000 + index) });
    });
    entries.sort(function (a, b) {
      if (a.z !== b.z) return a.z - b.z;
      if (a.kind !== b.kind) return a.kind === 'deco' ? -1 : 1;
      return a.index - b.index;
    });
    return entries;
  }
  function nextLayerZ(decorations, stickers) {
    var max = -1;
    layerEntries(decorations, stickers).forEach(function (entry) {
      if (entry.z > max) max = entry.z;
    });
    return max + 1;
  }
  function remapDecoration(dec, fromLayout, toLayout) {
    var fz = (fromLayout || cardLayout(null)).zone, tz = (toLayout || cardLayout(null)).zone;
    var nx = (dec.x - fz.xMin) / (fz.xMax - fz.xMin);
    var ny = (dec.y - fz.yMin) / (fz.yMax - fz.yMin);
    return clampDecoration({
      uid: dec.uid, pack: dec.pack, asset: dec.asset,
      x: tz.xMin + nx * (tz.xMax - tz.xMin), y: tz.yMin + ny * (tz.yMax - tz.yMin),
      w: dec.w, r: dec.r, z: dec.z
    }, toLayout, findAsset(dec.pack, dec.asset));
  }
  function loadAssetImage(asset) {
    if (!asset || !asset.src) return Promise.reject(new Error('素材未找到。'));
    if (assetImageCache[asset.src]) return assetImageCache[asset.src];
    var p = new Promise(function (resolve, reject) {
      var img = new Image();
      img.onload = function () { resolve(img); };
      img.onerror = function () { reject(new Error('素材加载失败：' + asset.label)); };
      img.src = asset.src;
    });
    assetImageCache[asset.src] = p;
    return p;
  }
  function loadDecorationImages(decorations) {
    return Promise.all((decorations || []).map(function (d) {
      var a = findAsset(d.pack, d.asset);
      if (!a) return Promise.resolve(null);
      return loadAssetImage(a).then(function (img) { return { img: img, asset: a }; }).catch(function () { return null; });
    }));
  }
  function drawCardDecoration(ctx, d, loaded) {
    if (!loaded || !loaded.img) return;
    var aspect = (loaded.asset.h || 1) / (loaded.asset.w || 1);
    var h = d.w * aspect;
    ctx.save();
    ctx.translate(d.x, d.y);
    ctx.rotate((d.r || 0) * Math.PI / 180);
    ctx.drawImage(loaded.img, -d.w / 2, -h / 2, d.w, h);
    ctx.restore();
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
  async function makeMessageCard(data) {
    data = data || {};
    await ensureQrEncoder();
    var card = normalizeCard(data.card);
    var layout = cardLayout(card);
    var pal = resolvePalette({ card: card, themeId: data.themeId, styleId: data.styleId });
    var theme = resolveTheme(data);
    var copy = (theme && theme.copy) || {};
    // 2.5x device scale keeps the long-payload QR at 4-5 pixels per module.
    var S = layout.S;
    var c = document.createElement('canvas');
    c.width = Math.round(layout.W * S);
    c.height = Math.round(layout.H * S);
    var ctx = c.getContext('2d');
    ctx.scale(S, S);
    drawScene(ctx, data.field ? String(data.field).slice(0, 64) : 'message', pal, layout.W, layout.H);
    drawHeader(ctx, '', pal, copy, layout.W);
    var cx = layout.cx, cy = layout.cy, cw = layout.cw, ch = layout.ch;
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
    var wmH = Math.max(140, Math.min(360, layout.zone.yMax - layout.zone.yMin + 100));
    var wmBase = Math.min(cy + (theme && theme.id === 'newyear' ? 700 : 670), layout.qrY - 48);
    if (theme && theme.id === 'newyear') drawLanternMotif(ctx, cx + cw * 0.80, wmBase, wmH, 0.045, pal);
    else drawTreeSilhouette(ctx, cx + cw * 0.80, wmBase, wmH, 0.045, pal);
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
    // --- free decorations and fixed stickers share one layer order ---
    var decorations = card.decorations;
    var loadedDecorations = await loadDecorationImages(decorations);
    var stickers = normalizeStickers(data.stickers, layout.zone);
    var layers = layerEntries(decorations, stickers);
    for (var li = 0; li < layers.length; li++) {
      var layerEntry = layers[li];
      if (layerEntry.kind === 'deco') {
        drawCardDecoration(ctx, layerEntry.item, loadedDecorations[layerEntry.index]);
      } else {
        var sticker = layerEntry.item;
        drawSticker(ctx, sticker.id, sticker.x, sticker.y, sticker.s, sticker.r);
      }
    }
    rule(layout.qrY - 24);
    // --- QR seal / footer ---
    var qrSize = layout.qrSize;
    var qy = layout.qrY;
    drawQrPanel(ctx, data.qrText || data.field, ix, qy, qrSize, { scale: S }, pal);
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
    return c;
  }

  async function makeInvitePoster(data) {
    data = data || {};
    await ensureQrEncoder();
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

  async function makePromoPoster(data) {
    data = data || {};
    await ensureQrEncoder();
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
    await ensureQrDecoder();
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
    CARD_WIDTH: W,
    CARD_RATIOS: REAL_CARD_RATIOS,
    MAX_DECORATIONS: MAX_DECORATIONS,
    getCardRatio: getCardRatio,
    cardLayout: cardLayout,
    normalizeCard: normalizeCard,
    normalizeHex: normalizeHex,
    cardAssetPacks: cardAssetPacks,
    loadAssetRegistry: loadAssetRegistry,
    findAsset: findAsset,
    normalizeDecorations: normalizeDecorations,
    layerEntries: layerEntries,
    nextLayerZ: nextLayerZ,
    clampDecoration: clampDecoration,
    addDecoration: addDecoration,
    remapDecoration: remapDecoration,
    remapStickers: remapStickers,
    isSticker: isSticker,
    normalizeStickers: normalizeStickers,
    clampSticker: clampSticker,
    addSticker: addSticker,
    syncStickerSelection: syncStickerSelection,
    stickerThumbUrl: stickerThumbUrl,
    _prng: prng
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
