/*!
 * 树下 / 圣诞树样式舞台
 * Copyright (C) 2026 树下 contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 *
 * Christmas tree style stage. Kept as its own style package so a theme can
 * carry multiple styles without hard-coding the stage into app.js.
 */
(function (root) {
  'use strict';
  var Core = root.ShuxiaCore;
  var Themes = root.ShuxiaThemes;
  function esc(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (ch) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
    });
  }
  function themeOrnaments(theme) {
    theme = theme || Themes.current();
    var allowed = (theme.ornaments || []).filter(Core.isOrnament);
    return allowed.length ? allowed : Core.ORNAMENT_IDS.slice();
  }
  function ornSvg(id, cls, theme) {
    var allowed = themeOrnaments(theme);
    if (allowed.indexOf(id) === -1) id = allowed[0] || 'ball';
    if (!Core.isOrnament(id)) id = 'ball';
    return '<svg' + (cls ? ' class="' + esc(cls) + '"' : '') + ' viewBox="0 0 40 40" aria-hidden="true"><use href="#orn-' + id + '"></use></svg>';
  }
  function tierPath(apexY, baseY, halfW) {
    var x = 200, w = halfW, b = baseY, t = apexY, h = b - t;
    var d = 'M' + x + ' ' + t;
    d += 'C' + (x + w * 0.22) + ' ' + (t + h * 0.32) + ' ' + (x + w * 0.72) + ' ' + (t + h * 0.72) + ' ' + (x + w) + ' ' + (b - 4);
    d += 'Q' + (x + w * 0.78) + ' ' + (b - 28) + ' ' + (x + w * 0.52) + ' ' + (b - 11);
    d += 'Q' + (x + w * 0.36) + ' ' + (b + 8) + ' ' + (x + w * 0.22) + ' ' + (b - 9);
    d += 'Q' + (x + w * 0.08) + ' ' + (b - 27) + ' ' + x + ' ' + (b - 11);
    d += 'Q' + (x - w * 0.08) + ' ' + (b - 27) + ' ' + (x - w * 0.22) + ' ' + (b - 9);
    d += 'Q' + (x - w * 0.36) + ' ' + (b + 8) + ' ' + (x - w * 0.52) + ' ' + (b - 11);
    d += 'Q' + (x - w * 0.78) + ' ' + (b - 28) + ' ' + (x - w) + ' ' + (b - 4);
    d += 'C' + (x - w * 0.72) + ' ' + (t + h * 0.72) + ' ' + (x - w * 0.22) + ' ' + (t + h * 0.32) + ' ' + x + ' ' + t + 'Z';
    return d;
  }
  function treeTierHtml(t) {
    var yTop = t.top, yBase = t.base, hw = t.hw, h = yBase - yTop;
    var d = tierPath(yTop, yBase, hw);
    var veins = '<path d="M200 ' + (yTop + h * 0.42) + ' Q' + (200 + hw * 0.20) + ' ' + (yTop + h * 0.55) + ' ' + (200 + hw * 0.50) + ' ' + (yTop + h * 0.86) + '" fill="none"/>' +
      '<path d="M' + (200 + hw * 0.10) + ' ' + (yTop + h * 0.34) + ' Q' + (200 + hw * 0.40) + ' ' + (yTop + h * 0.54) + ' ' + (200 + hw * 0.86) + ' ' + (yTop + h * 0.88) + '" fill="none"/>' +
      '<path d="M200 ' + (yTop + h * 0.42) + ' Q' + (200 - hw * 0.20) + ' ' + (yTop + h * 0.55) + ' ' + (200 - hw * 0.50) + ' ' + (yTop + h * 0.86) + '" fill="none"/>' +
      '<path d="M' + (200 - hw * 0.10) + ' ' + (yTop + h * 0.34) + ' Q' + (200 - hw * 0.40) + ' ' + (yTop + h * 0.54) + ' ' + (200 - hw * 0.86) + ' ' + (yTop + h * 0.88) + '" fill="none"/>';
    var snow = '<path d="M200 ' + (yTop + 4) + ' C' + (200 + hw * 0.32) + ' ' + (yTop + h * 0.42) + ' ' + (200 + hw * 0.82) + ' ' + (yTop + h * 0.82) + ' ' + (200 + hw * 0.98) + ' ' + (yBase - 10) + '" fill="none"/>' +
      '<path d="M200 ' + (yTop + 4) + ' C' + (200 - hw * 0.32) + ' ' + (yTop + h * 0.42) + ' ' + (200 - hw * 0.82) + ' ' + (yTop + h * 0.82) + ' ' + (200 - hw * 0.98) + ' ' + (yBase - 10) + '" fill="none"/>';
    var lights = '<g class="tree-lights" fill="#f4d28f">' + (t.lights || []).map(function (p) {
      return '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="' + (p[2] || 2.1) + '"' + (p[3] ? ' fill="' + p[3] + '"' : '') + '/>';
    }).join('') + '</g>';
    return '<g class="tree-tier">' +
      '<path d="' + d + '" fill="' + t.grad + '" filter="url(#tierShadow)"/>' +
      '<g class="tree-veins" fill="none" stroke="#c4e2ca" stroke-opacity="0.16" stroke-width="1.8" stroke-linecap="round">' + veins + '</g>' +
      '<g class="tree-snow" fill="none" stroke="#eef5ea" stroke-opacity="0.22" stroke-width="2" stroke-linecap="round">' + snow + '</g>' +
      lights + '</g>';
  }
  function treeBaseHtml(tree, theme) {
    var fallback = Themes.get(Themes.DEFAULT_ID).tree;
    var base = (tree && tree.base) || fallback.base || {};
    var parts = '';
    if (base.snow !== false) {
      parts += '<ellipse cx="200" cy="488" rx="150" ry="18" fill="rgba(222,236,227,0.24)"/>' +
        '<path d="M66 494 Q130 474 200 482 Q270 472 334 494 Q270 504 200 502 Q130 504 66 494Z" fill="rgba(222,236,227,0.18)"/>';
    }
    (Array.isArray(base.gifts) ? base.gifts : []).forEach(function (g) {
      var x = Number(g.x) || 200, y = Number(g.y) || 496;
      var w = Math.max(18, Number(g.w) || 46), h = Math.max(14, Number(g.h) || 32);
      var rot = Number(g.rot) || 0;
      var color = esc(g.color || '#9f373a');
      var ribbon = esc(g.ribbon || '#e7c88f');
      var rw = Math.max(4, w * 0.17), rh = Math.max(3, h * 0.16);
      parts += '<g transform="translate(' + x + ' ' + y + ') rotate(' + rot + ')" filter="url(#tierShadow)">' +
        '<rect x="' + (-w / 2).toFixed(2) + '" y="' + (-h).toFixed(2) + '" width="' + w.toFixed(2) + '" height="' + h.toFixed(2) + '" rx="3.5" fill="' + color + '"/>' +
        '<rect x="' + (-w / 2 - 2).toFixed(2) + '" y="' + (-h - 3).toFixed(2) + '" width="' + (w + 4).toFixed(2) + '" height="' + (h * 0.26).toFixed(2) + '" rx="2.5" fill="' + color + '" opacity="0.78"/>' +
        '<rect x="' + (-rw / 2).toFixed(2) + '" y="' + (-h).toFixed(2) + '" width="' + rw.toFixed(2) + '" height="' + h.toFixed(2) + '" fill="' + ribbon + '"/>' +
        '<rect x="' + (-w / 2).toFixed(2) + '" y="' + (-h * 0.62 - rh / 2).toFixed(2) + '" width="' + w.toFixed(2) + '" height="' + rh.toFixed(2) + '" fill="' + ribbon + '"/>' +
        '<circle cx="' + (-rw * 0.7).toFixed(2) + '" cy="' + (-h - 1).toFixed(2) + '" r="' + (rw * 0.55).toFixed(2) + '" fill="' + ribbon + '"/>' +
        '<circle cx="' + (rw * 0.7).toFixed(2) + '" cy="' + (-h - 1).toFixed(2) + '" r="' + (rw * 0.55).toFixed(2) + '" fill="' + ribbon + '"/>' +
        '<circle cx="0" cy="' + (-h - 1).toFixed(2) + '" r="' + (rw * 0.35).toFixed(2) + '" fill="' + ribbon + '"/>' +
        '</g>';
    });
    return parts;
  }
  function treeSvgHtml(theme) {
    theme = theme || Themes.current();
    var tree = theme.tree || {};
    var fallback = Themes.get(Themes.DEFAULT_ID).tree;
    var tiers = (Array.isArray(tree.tiers) && tree.tiers.length) ? tree.tiers : fallback.tiers;
    var starId = Core.isOrnament(tree.starId) ? tree.starId : 'star';
    var ariaLabel = tree.ariaLabel || '一棵挂着灯和祝福的圣诞树';
    var tiersHtml = tiers.map(treeTierHtml).join('');
    return '<svg class="tree-svg" viewBox="0 0 400 520" role="img" aria-label="' + esc(ariaLabel) + '">' +
      '<ellipse cx="200" cy="486" rx="156" ry="17" fill="rgba(0,0,0,0.4)"/>' +
      '<ellipse cx="200" cy="490" rx="176" ry="18" fill="rgba(190,220,200,0.06)"/>' +
      '<circle cx="200" cy="246" r="184" fill="url(#treeHalo)"/>' +
      '<path d="M187 420 C190 444 184 470 176 482 Q200 492 224 482 C216 470 210 444 213 420Z" fill="url(#trunkGrad)"/>' +
      '<path d="M192 450 Q198 462 194 478 M208 450 Q202 462 206 478" fill="none" stroke="#3d2b1c" stroke-opacity="0.55" stroke-width="1.4" stroke-linecap="round"/>' +
      tiersHtml +
      treeBaseHtml(tree, theme) +
      '<g class="tree-star"><circle cx="200" cy="44" r="31" fill="url(#starGlow)"/><use href="#orn-' + starId + '" x="170" y="14" width="60" height="60"></use></g>' +
      '</svg>';
  }
  function render(items, theme, options) {
    theme = theme || Themes.current();
    var tree = theme.tree || {};
    var fallback = Themes.get(Themes.DEFAULT_ID).tree;
    var slots = (Array.isArray(tree.slots) && tree.slots.length) ? tree.slots : fallback.slots;
    var itemOrder = (Array.isArray(tree.itemOrder) && tree.itemOrder.length) ? tree.itemOrder : fallback.itemOrder;
    var decor = (options && options.decor) || {};
    var positions = (decor.positions && typeof decor.positions === 'object') ? decor.positions : {};
    var extras = Array.isArray(decor.extras) ? decor.extras : [];
    var allowed = themeOrnaments(theme);
    var strings = [];
    var ornaments = '';
    function addString(x, y, size) {
      var half = size === 'small' ? 14.8 : (size === 'tiny' ? 11.8 : 18.8);
      var top = Math.max(54, y - 42);
      strings.push('<line x1="' + x + '" y1="' + top + '" x2="' + x + '" y2="' + (y - half + 1) + '"></line>' +
        '<circle cx="' + x + '" cy="' + top + '" r="1.7"></circle>');
    }
    function ornStyle(x, y) {
      return '--x:' + (x / 4).toFixed(2) + '%;--y:' + (y / 5.2).toFixed(2) + '%';
    }
    items = Array.isArray(items) ? items : [];
    var orderLen = itemOrder.length || slots.length || 1;
    items.forEach(function (item, index) {
      var slot = slots[itemOrder[index % orderLen]] || slots[0] || [200, 386];
      var cycle = Math.floor(index / orderLen);
      var x = slot[0] + (cycle > 0 ? ((cycle % 2 === 0 ? 1 : -1) * 8 * cycle) : 0);
      var y = slot[1] + (cycle > 0 ? Math.min(14, 5 * cycle) : 0);
      var manual = positions[item.id];
      if (manual && typeof manual.x === 'number' && typeof manual.y === 'number' && isFinite(manual.x) && isFinite(manual.y)) {
        x = manual.x * 4;
        y = manual.y * 5.2;
      }
      x = Math.max(38, Math.min(362, x));
      y = Math.max(92, Math.min(460, y));
      var size = index >= 24 ? 'tiny' : (items.length > 12 ? 'small' : '');
      addString(x, y, size);
      var name = item.name || '匿名朋友';
      var label = item.sealed ? '一封还封着的信，来自 ' + name + '，点击查看' : name + ' 的信，点击拆开';
      ornaments += '<button type="button" class="ornament' + (item.sealed ? ' is-sealed' : '') + (size ? ' ' + size : '') + '" style="' + ornStyle(x, y) + '" ' +
        'data-action="open-letter" data-tree-id="' + esc(item.treeId) + '" data-message-id="' + esc(item.id) + '" ' +
        'aria-label="' + esc(label) + '">' + ornSvg(item.ornament, '', theme) + '</button>';
    });
    extras.forEach(function (extra) {
      if (!extra || allowed.indexOf(extra.kind) === -1) return;
      var ex = Number(extra.x), ey = Number(extra.y);
      if (!isFinite(ex) || !isFinite(ey)) return;
      ex = Math.max(2, Math.min(98, ex));
      ey = Math.max(2, Math.min(98, ey));
      ornaments += '<span class="ornament deco deco-extra" style="--x:' + ex.toFixed(2) + '%;--y:' + ey.toFixed(2) + '%" ' +
        'data-deco-id="' + esc(extra.id) + '" data-deco-kind="' + esc(extra.kind) + '" aria-hidden="true">' +
        ornSvg(extra.kind, '', theme) + '</span>';
    });
    var stringHtml = strings.length ? '<svg class="tree-strings" viewBox="0 0 400 520" aria-hidden="true">' + strings.join('') + '</svg>' : '';
    return '<div class="tree-stage">' + treeSvgHtml(theme) + stringHtml + ornaments + '</div>';
  }


  if (root.ShuxiaStages) root.ShuxiaStages.register('tree', render);
})(typeof globalThis !== 'undefined' ? globalThis : this);
