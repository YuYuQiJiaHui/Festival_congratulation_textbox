/*!
 * 岁时 / 秋日暖信 stage
 * Copyright (C) 2026 树下 contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 *
 * A ginkgo tree growing in from the right edge with golden leaves across the
 * top. Each birthday letter is one of several ginkgo-leaf variants drifting
 * in the canopy; only real letters are rendered. The stage uses local
 * SVG/CSS assets only.
 */
(function (root) {
  'use strict';

  function esc(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (ch) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
    });
  }

  var SLOTS = [
    { x: 17, y: 20, s: 0.96, r: -10 }, { x: 33, y: 17, s: 1.02, r: 6 }, { x: 50, y: 15, s: 0.90, r: 14 },
    { x: 66, y: 20, s: 1.00, r: -8 }, { x: 24, y: 33, s: 0.90, r: 12 }, { x: 40, y: 30, s: 1.02, r: -5 },
    { x: 57, y: 32, s: 0.94, r: 8 }, { x: 15, y: 46, s: 0.86, r: -14 }, { x: 31, y: 44, s: 0.98, r: 4 },
    { x: 47, y: 47, s: 1.06, r: 10 }, { x: 63, y: 50, s: 0.92, r: -7 }, { x: 23, y: 59, s: 0.92, r: 15 },
    { x: 39, y: 60, s: 1.00, r: -10 }, { x: 55, y: 63, s: 0.96, r: 5 }, { x: 31, y: 73, s: 1.04, r: -4 }
  ];
  var FALLBACK = ['ginkgo-gold', 'ginkgo-amber', 'ginkgo-pale', 'ginkgo-jade'];

  function allowedOrnaments(theme) {
    var ids = (theme && Array.isArray(theme.ornaments) ? theme.ornaments : []).filter(function (id) {
      return /^ginkgo-(gold|amber|jade|pale)$/.test(id);
    });
    return ids.length ? ids : FALLBACK.slice();
  }

  function ornSvg(id) {
    return '<svg class="birthday-orn-svg" viewBox="0 0 40 40" aria-hidden="true"><use href="#orn-' + esc(id) + '"></use></svg>';
  }

  function render(items, theme, options) {
    items = Array.isArray(items) ? items : [];
    var allowed = allowedOrnaments(theme);
    var root = (theme && theme.assetsRoot) || 'assets/themes/birthday/';
    var decor = (options && options.decor) || {};
    var positions = (decor.positions && typeof decor.positions === 'object') ? decor.positions : {};
    var extras = Array.isArray(decor.extras) ? decor.extras : [];
    var pieces = [];
    items.forEach(function (item, idx) {
      var slot = SLOTS[idx % SLOTS.length];
      var kind = (item && item.ornament) || allowed[idx % allowed.length];
      if (allowed.indexOf(kind) === -1) kind = allowed[idx % allowed.length];
      var x = slot.x, y = slot.y;
      var manual = positions[item.id];
      if (manual && typeof manual.x === 'number' && typeof manual.y === 'number' && isFinite(manual.x) && isFinite(manual.y)) {
        x = Math.max(5, Math.min(95, manual.x));
        y = Math.max(5, Math.min(95, manual.y));
      }
      var style = '--x:' + x.toFixed(2) + '%;--y:' + y.toFixed(2) + '%;--s:' + slot.s + ';--r:' + (slot.r || 0) + 'deg';
      var name = item.name || '匿名朋友';
      var label = item.sealed ? '一片还封着的银杏叶，来自 ' + name + '，点击查看' : name + ' 的银杏叶，点击拆开';
      pieces.push(
        '<button type="button" class="birthday-item autumn-item autumn-leaf-item orn-' + esc(kind) + (item.sealed ? ' is-sealed' : '') + '" ' +
        'style="' + style + '" data-action="open-letter" data-tree-id="' + esc(item.treeId) + '" data-message-id="' + esc(item.id) + '" ' +
        'aria-label="' + esc(label) + '"><span class="autumn-mark">' + ornSvg(kind) + '</span></button>'
      );
    });
    extras.forEach(function (extra, idx) {
      if (!extra || allowed.indexOf(extra.kind) === -1) return;
      var ex = Number(extra.x), ey = Number(extra.y);
      if (!isFinite(ex) || !isFinite(ey)) return;
      ex = Math.max(2, Math.min(98, ex));
      ey = Math.max(2, Math.min(98, ey));
      var base = SLOTS[idx % SLOTS.length];
      var s = (base.s || 1) * 0.68;
      var r = (idx % 2 ? 1 : -1) * 7;
      var style = '--x:' + ex.toFixed(2) + '%;--y:' + ey.toFixed(2) + '%;--s:' + s.toFixed(2) +
        ';--r:' + r + 'deg;--dur:' + (6.4 + (idx % 5) * 0.4).toFixed(2) + 's;--delay:-' + (idx * 0.6).toFixed(2) + 's';
      pieces.push(
        '<span class="birthday-item birthday-deco deco-extra autumn-item orn-' + esc(extra.kind) + '" style="' + style + '" ' +
        'data-deco-id="' + esc(extra.id) + '" data-deco-kind="' + esc(extra.kind) + '" aria-hidden="true">' +
        '<span class="autumn-mark">' + ornSvg(extra.kind) + '</span></span>'
      );
    });
    return '<div class="birthday-stage birthday-autumn-stage">' +
      '<img class="birthday-stage-bg" src="' + esc(root + 'autumn/scene-ginkgo.svg') + '" alt="" aria-hidden="true" draggable="false">' +
      '<div class="birthday-stage-sun autumn-stage-sun" aria-hidden="true"></div>' +
      '<div class="autumn-drift" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></div>' +
      '<div class="birthday-field">' + pieces.join('') + '</div>' +
      '</div>';
  }

  root.ShuxiaStages.register('birthday-autumn', render);
  root.ShuxiaAutumnStage = { slots: SLOTS, render: render };
})(typeof globalThis !== 'undefined' ? globalThis : this);
