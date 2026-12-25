/*!
 * 灯河 / 千灯阵 stage
 * Copyright (C) 2026 树下 contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 *
 * A perspective lantern array: five receding rows, visible cables, suspended
 * strings, timber posts, glow pools and atmospheric haze. Nearer lanterns are
 * larger, sharper and brighter; far ones shrink and fade toward the vanishing
 * point. A few vector spark accents are decorative only; all art is local.
 */
(function (root) {
  'use strict';
  var Core = root.ShuxiaCore;

  function esc(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (ch) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
    });
  }

  var SKINS = {
    lantern: { a: '#ffbe74', b: '#c3442d', cap: '#f0ca84', glow: 'rgba(255, 168, 82, 0.55)', line: 'rgba(101, 30, 20, 0.45)' },
    sky: { a: '#ffe2a4', b: '#d98e45', cap: '#f5dcab', glow: 'rgba(255, 214, 140, 0.52)', line: 'rgba(117, 70, 27, 0.38)' },
    star: { a: '#ffe7a8', b: '#d7a04d', cap: '#f6dfab', glow: 'rgba(255, 220, 150, 0.50)', line: 'rgba(109, 76, 30, 0.36)' },
    moon: { a: '#e8f1ff', b: '#8fa7cb', cap: '#dbe5f4', glow: 'rgba(190, 215, 255, 0.46)', line: 'rgba(45, 62, 92, 0.36)' },
    snowflake: { a: '#d6f6f4', b: '#6fa9ad', cap: '#d9efed', glow: 'rgba(180, 239, 236, 0.42)', line: 'rgba(35, 76, 82, 0.36)' },
    // Unlit lamps: a quiet silhouette so an empty river still reads as a lantern array.
    ghost: { a: '#26314a', b: '#131b2e', cap: '#665845', glow: 'rgba(255, 192, 120, 0.06)', line: 'rgba(242, 196, 123, 0.28)' }
  };

  function allowedOrnaments(theme) {
    var ids = (theme && Array.isArray(theme.ornaments) ? theme.ornaments : []).filter(function (id) { return !!SKINS[id]; });
    return ids.length ? ids : ['lantern', 'sky', 'star'];
  }

  function skinFor(item, theme) {
    var allowed = allowedOrnaments(theme);
    var id = item && item.ornament;
    if (allowed.indexOf(id) === -1) id = allowed[0];
    return { id: id, skin: SKINS[id] || SKINS.lantern };
  }

  /**
   * Build the perspective field. depth 0 = far horizon, 1 = foreground.
   * Each row is a hanging cable running across the scene; lantern x positions
   * are compressed by `spread` so all rows converge toward the same vanishing
   * point around (200, 170).
   */
  function buildSlots() {
    var rows = [
      { depth: 0.10, n: 5, y: 206, spread: 58, phase: 0.00 },
      { depth: 0.29, n: 5, y: 246, spread: 108, phase: 0.10 },
      { depth: 0.50, n: 5, y: 304, spread: 168, phase: 0.03 },
      { depth: 0.73, n: 4, y: 378, spread: 232, phase: 0.08 },
      { depth: 0.96, n: 4, y: 452, spread: 292, phase: 0.02 }
    ];
    var slots = [];
    rows.forEach(function (row, ri) {
      for (var j = 0; j < row.n; j++) {
        var u = row.n === 1 ? 0 : (j / (row.n - 1)) - 0.5;
        var jitter = Math.sin((j + 1) * 12.7 + ri * 5.3) * (3 + row.depth * 5);
        var x = 200 + u * row.spread + jitter;
        var y = row.y + Math.cos((j + 2) * 8.1 + ri) * (2 + row.depth * 7);
        // small perspective sway: outer, nearer lanterns hang a little lower
        y += Math.abs(u) * (4 + row.depth * 12);
        var scale = 0.28 + row.depth * 1.0;
        var width = 7.0 + row.depth * 10.5;
        slots.push({
          row: ri, col: j, depth: row.depth, x: x, y: y, scale: scale, width: width,
          cableY: row.y - 34 - row.depth * 28,
          half: 64 + row.depth * 330,
          sag: 8 + row.depth * 18,
          groundY: row.y + 30 + row.depth * 20,
          sway: (j % 2 ? 1 : -1) * (1.2 + row.depth * 2.4)
        });
      }
    });
    return slots;
  }

  var SLOTS = buildSlots();
  // Items attach only to mid/near rows, so they remain comfortable to tap.
  var ITEM_SLOTS = SLOTS.filter(function (s) { return s.depth >= 0.29; }).sort(function (a, b) {
    // Spread early letters across rows rather than stacking them along one cable.
    var sa = Math.abs(a.x - 200) * 0.7 + Math.abs(a.y - 336) * 0.45;
    var sb = Math.abs(b.x - 200) * 0.7 + Math.abs(b.y - 336) * 0.45;
    return sa - sb;
  });

  function nearestSlot(x, y) {
    var best = SLOTS[SLOTS.length - 1];
    var bestScore = Infinity;
    SLOTS.forEach(function (s) {
      var score = Math.abs(s.x - x) * 0.25 + Math.abs(s.y - y);
      if (Math.abs(x - 200) > s.half) score += 1000;
      if (score < bestScore) { bestScore = score; best = s; }
    });
    return best;
  }

  function lanternSvg(skin, extra) {
    return '<svg class="lantern-art" viewBox="0 0 72 100" aria-hidden="true">' +
      '<line x1="36" y1="0" x2="36" y2="17" stroke="rgba(242,196,123,0.55)" stroke-width="1.4"/>' +
      '<ellipse cx="36" cy="52" rx="31" ry="34" fill="' + skin.glow + '" opacity="0.55" style="filter:blur(3px)"/>' +
      '<rect x="26" y="15" width="20" height="5" rx="1.8" fill="' + skin.cap + '"/>' +
      '<ellipse cx="36" cy="52" rx="26" ry="30" fill="' + skin.b + '"/>' +
      '<ellipse cx="32" cy="46" rx="21" ry="25" fill="' + skin.a + '" opacity="0.84"/>' +
      '<g fill="none" stroke="' + skin.line + '" stroke-width="1.15" opacity="0.72">' +
        '<ellipse cx="36" cy="52" rx="26" ry="30"/>' +
        '<path d="M22 27Q26 52 22 77M30 23Q35 52 30 81M42 23Q37 52 42 81M50 27Q46 52 50 77"/>' +
      '</g>' +
      '<path d="M27 51l9-10 9 10-9 10z" fill="rgba(255,244,206,0.72)"/>' +
      '<path d="M36 46l2.9 6 6.3.6-4.8 4.2 1.4 6.2L36 59.8 30.2 63l1.4-6.2-4.8-4.2 6.3-.6z" fill="rgba(255,246,214,0.88)"/>' +
      '<rect x="28" y="80" width="16" height="4" rx="1.5" fill="' + skin.cap + '"/>' +
      '<path d="M36 84v10M32 94Q36 101 40 94" fill="none" stroke="' + skin.cap + '" stroke-width="1.4" stroke-linecap="round"/>' +
      (extra || '') + '</svg>';
  }

  function cableLayer(entries) {
    var rows = {};
    SLOTS.forEach(function (s) {
      if (!rows[s.row]) rows[s.row] = s;
    });
    var rowList = Object.keys(rows).map(function (key) { return rows[Number(key)]; })
      .sort(function (a, b) { return a.depth - b.depth; });
    var posts = [], cables = [], threads = [];
    rowList.forEach(function (s) {
      var x1 = 200 - s.half, x2 = 200 + s.half;
      var cy = s.cableY, sag = s.sag;
      var w = 1.8 + s.depth * 5.2;
      // Two timber posts support each cable; they grow heavier toward the viewer.
      [-1, 1].forEach(function (side) {
        var xt = side < 0 ? x1 : x2;
        var xb = Math.max(5, Math.min(395, xt + side * (3 + s.depth * 12)));
        posts.push('<g class="lantern-post-group depth-' + depthClass(s.depth) + '">' +
          '<path class="lantern-post-shadow" d="M' + xt.toFixed(1) + ' ' + (cy - 1).toFixed(1) + ' L' + xb.toFixed(1) + ' ' + s.groundY.toFixed(1) + '" stroke-width="' + (w + 1.8).toFixed(1) + '"/>' +
          '<path class="lantern-post" d="M' + xt.toFixed(1) + ' ' + (cy - 1).toFixed(1) + ' L' + xb.toFixed(1) + ' ' + s.groundY.toFixed(1) + '" stroke-width="' + w.toFixed(1) + '"/>' +
          '<path class="lantern-post-hi" d="M' + (xt + 0.7).toFixed(1) + ' ' + (cy + 2).toFixed(1) + ' L' + (xb + 0.7).toFixed(1) + ' ' + (s.groundY - 2).toFixed(1) + '" stroke-width="' + (0.7 + s.depth * 0.6).toFixed(1) + '"/>' +
          '<ellipse class="lantern-post-foot" cx="' + xb.toFixed(1) + '" cy="' + s.groundY.toFixed(1) + '" rx="' + (w * 2.1).toFixed(1) + '" ry="' + (w * 0.7).toFixed(1) + '"/>' +
          '<circle class="lantern-post-cap" cx="' + xt.toFixed(1) + '" cy="' + (cy - 2).toFixed(1) + '" r="' + (w * 0.8).toFixed(1) + '"/>' +
          '</g>');
      });
      cables.push('<path class="lantern-cable" d="M' + x1.toFixed(1) + ' ' + cy.toFixed(1) + ' Q200 ' + (cy + sag * 2).toFixed(1) + ' ' + x2.toFixed(1) + ' ' + cy.toFixed(1) + '"/>');
      // A fine thread from the actual cable point to the top of each lantern.
      // The quadratic curve is parameterized by t so x = 200 + half * (2t - 1).
      // Lanterns scale around 18% from their top (see .lantern-item); account
      // for the non-square 4:5 stage and that transform-origin so the thread
      // lands exactly on the cap.
      (entries || []).forEach(function (entry) {
        if (entry.row !== s.row) return;
        var x = Math.max(x1, Math.min(x2, entry.x));
        var t = 0.5 + (x - 200) / (2 * s.half);
        if (t < 0 || t > 1) return;
        var y1 = cy + 4 * sag * t * (1 - t);
        var height = entry.width * 5.77778;
        var scale = entry.scale || 1;
        var y2 = entry.y - height / 2 + height * 0.18 * (1 - scale) + 0.5;
        if (y2 > y1 + 1) threads.push('<path class="lantern-thread" d="M' + x.toFixed(1) + ' ' + y1.toFixed(1) + ' V' + y2.toFixed(1) + '"/>');
      });
    });
    // Tiny distant lamps at the vanishing point and glowing reflections below.
    var far = [];
    for (var i = 0; i < 14; i++) {
      var fx = 172 + (i * 37 % 56);
      var fy = 166 + (i * 13 % 28);
      far.push('<circle class="lantern-far-dot" cx="' + fx + '" cy="' + fy + '" r="' + (0.7 + (i % 3) * 0.45).toFixed(1) + '"/>');
    }
    return '<svg class="lantern-structure" viewBox="0 0 400 520" preserveAspectRatio="none" aria-hidden="true">' +
      '<defs><radialGradient id="lanternHorizon" cx="0.5" cy="0.5" r="0.5">' +
        '<stop offset="0" stop-color="#ffd48f" stop-opacity="0.34"/>' +
        '<stop offset="0.45" stop-color="#e49d54" stop-opacity="0.12"/>' +
        '<stop offset="1" stop-color="#e49d54" stop-opacity="0"/>' +
      '</radialGradient></defs>' +
      '<ellipse cx="200" cy="196" rx="104" ry="54" fill="url(#lanternHorizon)"/>' +
      '<rect x="0" y="0" width="400" height="520" fill="none"/>' +
      '<g class="lantern-posts">' + posts.join('') + '</g>' +
      '<g class="lantern-cables">' + cables.join('') + '</g>' +
      '<g class="lantern-threads">' + threads.join('') + '</g>' +
      '<g class="lantern-far">' + far.join('') + '</g>' +
      '</svg>';
  }

  function charmSvg(kind) {
    var i, a, x, y;
    if (kind === 'firework') {
      var rays = '';
      for (i = 0; i < 16; i++) {
        a = Math.PI * 2 * i / 16;
        var r1 = i % 2 ? 10 : 12;
        var r2 = i % 2 ? 22 : 27;
        rays += '<path d="M' + (32 + Math.cos(a) * r1).toFixed(1) + ' ' + (32 + Math.sin(a) * r1).toFixed(1) +
          'L' + (32 + Math.cos(a) * r2).toFixed(1) + ' ' + (32 + Math.sin(a) * r2).toFixed(1) + '"/>';
        if (i % 2 === 0) {
          rays += '<circle cx="' + (32 + Math.cos(a) * 30).toFixed(1) + '" cy="' + (32 + Math.sin(a) * 30).toFixed(1) + '" r="1.4" fill="currentColor" stroke="none"/>';
        }
      }
      return '<svg viewBox="0 0 64 64" aria-hidden="true" focusable="false">' +
        '<g fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round">' + rays + '</g>' +
        '<circle cx="32" cy="32" r="2.1" fill="currentColor"/></svg>';
    }
    if (kind === 'sparkle') {
      return '<svg viewBox="0 0 64 64" aria-hidden="true" focusable="false">' +
        '<path d="M32 2C33.6 20 44 30.4 62 32 44 33.6 33.6 44 32 62 30.4 44 20 33.6 2 32 20 30.4 30.4 20 32 2Z" fill="currentColor"/>' +
        '<circle cx="13" cy="48" r="1.8" fill="currentColor" opacity="0.75"/>' +
        '<circle cx="52" cy="17" r="1.4" fill="currentColor" opacity="0.65"/></svg>';
    }
    if (kind === 'burst') {
      var spokes = '';
      for (i = 0; i < 8; i++) {
        a = Math.PI * 2 * i / 8;
        x = 32 + Math.cos(a) * 24;
        y = 32 + Math.sin(a) * 24;
        spokes += '<path d="M' + x.toFixed(1) + ' ' + y.toFixed(1) + 'L' + (32 + Math.cos(a) * 31).toFixed(1) + ' ' + (32 + Math.sin(a) * 31).toFixed(1) + '"/>';
      }
      return '<svg viewBox="0 0 64 64" aria-hidden="true" focusable="false">' +
        '<g fill="none" stroke="currentColor" stroke-width="1.15" stroke-linecap="round">' + spokes +
        '<circle cx="32" cy="32" r="17" stroke-dasharray="1.5 5"/></g>' +
        '<path d="M32 21l2.8 8.2L43 32l-8.2 2.8L32 43l-2.8-8.2L21 32l8.2-2.8z" fill="currentColor"/></svg>';
    }
    if (kind === 'plum') {
      var petals = '';
      for (i = 0; i < 5; i++) {
        a = -Math.PI / 2 + i * Math.PI * 2 / 5;
        x = 32 + Math.cos(a) * 11;
        y = 32 + Math.sin(a) * 11;
        petals += '<circle cx="' + x.toFixed(1) + '" cy="' + y.toFixed(1) + '" r="8.6"/>';
      }
      return '<svg viewBox="0 0 64 64" aria-hidden="true" focusable="false">' +
        '<g fill="currentColor" fill-opacity="0.28" stroke="currentColor" stroke-width="1.05">' + petals + '</g>' +
        '<circle cx="32" cy="32" r="3.4" fill="currentColor"/>' +
        '<circle cx="29" cy="29" r="0.9" fill="currentColor"/>' +
        '<circle cx="35" cy="29" r="0.9" fill="currentColor"/>' +
        '<circle cx="32" cy="35" r="0.9" fill="currentColor"/></svg>';
    }
    return '';
  }

  function charmLayer() {
    return '<div class="lantern-charms" aria-hidden="true">' +
      '<span class="lantern-charm charm-firework">' + charmSvg('firework') + '</span>' +
      '<span class="lantern-charm charm-sparkle">' + charmSvg('sparkle') + '</span>' +
      '<span class="lantern-charm charm-plum">' + charmSvg('plum') + '</span>' +
      '<span class="lantern-charm charm-burst">' + charmSvg('burst') + '</span>' +
      '</div>';
  }

  function ghostLayer(occupiedSlots) {
    var pieces = [];
    SLOTS.forEach(function (s) {
      if (occupiedSlots[s.row + ':' + s.col]) return;
      pieces.push('<span class="lantern-item lantern-ghost depth-' + depthClass(s.depth) + '" ' +
        'style="--x:' + (s.x / 4).toFixed(2) + '%;--y:' + (s.y / 5.2).toFixed(2) + '%;--w:' + s.width.toFixed(1) + '%;--s:' + s.scale.toFixed(2) + ';--sway:' + s.sway.toFixed(2) + 'px" ' +
        'aria-hidden="true">' + lanternSvg(SKINS.ghost) + '</span>');
    });
    return '<div class="lantern-ghosts" aria-hidden="true">' + pieces.join('') + '</div>';
  }

  function render(items, theme, options) {
    items = Array.isArray(items) ? items : [];
    var decor = (options && options.decor) || {};
    var positions = (decor.positions && typeof decor.positions === 'object') ? decor.positions : {};
    var extras = Array.isArray(decor.extras) ? decor.extras : [];
    var allowed = allowedOrnaments(theme);
    var occupied = {};
    for (var i = 0; i < items.length; i++) {
      var slot = ITEM_SLOTS[i % ITEM_SLOTS.length];
      var cycle = Math.floor(i / ITEM_SLOTS.length);
      var dx = cycle ? ((cycle % 2 ? 1 : -1) * Math.min(24, 8 * cycle)) : 0;
      var entry = {
        index: i,
        item: items[i],
        slot: slot,
        x: Math.max(24, Math.min(376, slot.x + dx)),
        y: Math.max(190, Math.min(474, slot.y + (cycle ? Math.min(10, 4 * cycle) : 0)))
      };
      if (!occupied[slot.row + ':' + slot.col]) occupied[slot.row + ':' + slot.col] = entry;
      else {
        // If there are more items than slots, nudge extras slightly so they do not fully overlap.
        var k = cycle;
        entry.x = Math.max(24, Math.min(376, slot.x + ((k % 2 ? 1 : -1) * (k * 7))));
        entry.y = Math.max(190, Math.min(474, slot.y - (k * 6)));
      }
      var manual = positions[items[i].id];
      if (manual && typeof manual.x === 'number' && typeof manual.y === 'number' && isFinite(manual.x) && isFinite(manual.y)) {
        entry.x = Math.max(16, Math.min(384, manual.x * 4));
        entry.y = Math.max(80, Math.min(496, manual.y * 5.2));
        entry.slot = nearestSlot(entry.x, entry.y);
      }
      items[i].__lanternEntry = entry;
    }
    var pieceHtml = [];
    var entryList = [];
    var occupiedSlots = {};
    items.forEach(function (item) {
      var e = item.__lanternEntry;
      delete item.__lanternEntry;
      var skin = skinFor(item, theme);
      var s = e.slot;
      occupiedSlots[s.row + ':' + s.col] = true;
      var name = item.name || '匿名朋友';
      var label = item.sealed ? '一盏还封着的灯，来自 ' + name + '，点击查看' : name + ' 的灯，点击拆开';
      var w = s.width + Math.min(1.5, (e.x - s.x) * 0.02);
      entryList.push({ row: s.row, x: e.x, y: e.y, width: w, scale: s.scale });
      pieceHtml.push({
        depth: s.depth + 0.01,
        html: '<button type="button" class="lantern-item lantern-trigger orn-' + skin.id + (item.sealed ? ' is-sealed' : '') + ' depth-' + depthClass(s.depth) + '" ' +
          'style="--x:' + (e.x / 4).toFixed(2) + '%;--y:' + (e.y / 5.2).toFixed(2) + '%;--w:' + w.toFixed(1) + '%;--s:' + s.scale.toFixed(2) + ';--sway:' + s.sway.toFixed(2) + 'px" ' +
          'data-action="open-letter" data-tree-id="' + esc(item.treeId) + '" data-message-id="' + esc(item.id) + '" aria-label="' + esc(label) + '">' +
          lanternSvg(skin.skin) + '</button>'
      });
    });
    extras.forEach(function (extra) {
      if (!extra || allowed.indexOf(extra.kind) === -1) return;
      var ex = Number(extra.x), ey = Number(extra.y);
      if (!isFinite(ex) || !isFinite(ey)) return;
      ex = Math.max(2.5, Math.min(97.5, ex));
      ey = Math.max(2.5, Math.min(97.5, ey));
      var cx = ex * 4, cy = ey * 5.2;
      var s = nearestSlot(cx, cy);
      var w = (s.width + Math.min(1.5, Math.abs(cx - s.x) * 0.012)) * 0.86;
      var scale = s.scale * 0.86;
      entryList.push({ row: s.row, x: cx, y: cy, width: w, scale: scale });
      pieceHtml.push({
        depth: s.depth - 0.005,
        html: '<span class="lantern-item lantern-deco deco-extra orn-' + esc(extra.kind) + ' depth-' + depthClass(s.depth) + '" ' +
          'style="--x:' + ex.toFixed(2) + '%;--y:' + ey.toFixed(2) + '%;--w:' + w.toFixed(1) + '%;--s:' + scale.toFixed(2) + ';--sway:' + (s.sway * 0.85).toFixed(2) + 'px" ' +
          'data-deco-id="' + esc(extra.id) + '" data-deco-kind="' + esc(extra.kind) + '" aria-hidden="true">' +
          lanternSvg(SKINS[extra.kind]) + '</span>'
      });
    });
    pieceHtml.sort(function (a, b) { return a.depth - b.depth; });
    return '<div class="lantern-stage">' +
      '<div class="lantern-veil" aria-hidden="true"></div>' +
      cableLayer(entryList.concat(SLOTS.filter(function (s) { return !occupiedSlots[s.row + ':' + s.col]; }).map(function (s) {
        return { row: s.row, x: s.x, y: s.y, width: s.width, scale: s.scale };
      }))) +
      ghostLayer(occupiedSlots) +
      '<div class="lantern-field">' + pieceHtml.map(function (p) { return p.html; }).join('') + '</div>' +
      charmLayer() +
      '<div class="lantern-fog" aria-hidden="true"></div>' +
      '</div>';
  }

  function depthClass(depth) {
    if (depth < 0.2) return 'far';
    if (depth < 0.6) return 'mid';
    return 'near';
  }

  root.ShuxiaStages.register('lantern', render);
  root.ShuxiaLanternStage = {
    skins: SKINS,
    slots: SLOTS,
    render: render
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
