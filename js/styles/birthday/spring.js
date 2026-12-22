/*!
 * 岁时 / 春日森系 stage
 * Copyright (C) 2026 树下 contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 *
 * An ins-style spring flower sea under a blue sky with kites. Each birthday
 * letter is one of several butterfly variants drifting above the flowers;
 * only real letters are rendered, and positions are derived deterministically
 * from each letter id so reloads are stable while deletions leave others in
 * place. The stage uses local SVG/CSS assets only.
 */
(function (root) {
  'use strict';

  function esc(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (ch) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
    });
  }

  var SLOTS = [
    { x: 19, y: 22, s: 0.88 }, { x: 40, y: 17, s: 0.82 }, { x: 63, y: 24, s: 0.92 },
    { x: 78, y: 37, s: 0.78 }, { x: 15, y: 40, s: 0.84 }, { x: 34, y: 36, s: 0.94 },
    { x: 53, y: 42, s: 1.00 }, { x: 71, y: 52, s: 0.86 }, { x: 25, y: 55, s: 0.96 },
    { x: 45, y: 58, s: 0.88 }, { x: 63, y: 62, s: 0.98 }, { x: 18, y: 66, s: 0.80 },
    { x: 37, y: 69, s: 0.94 }, { x: 56, y: 73, s: 0.90 }, { x: 76, y: 70, s: 0.84 },
    { x: 29, y: 43, s: 0.78 }, { x: 57, y: 30, s: 0.82 }, { x: 69, y: 42, s: 0.80 }
  ];
  var FALLBACK = ['butterfly-pink', 'butterfly-white', 'butterfly-blue', 'butterfly-gold'];

  function hashString(text) {
    var h = 2166136261;
    text = String(text == null ? '' : text);
    for (var i = 0; i < text.length; i++) {
      h ^= text.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function rng(seed) {
    var a = seed >>> 0;
    return function () {
      a |= 0; a = a + 0x6D2B79F5 | 0;
      var t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }

  function allowedOrnaments(theme) {
    var ids = (theme && Array.isArray(theme.ornaments) ? theme.ornaments : []).filter(function (id) {
      return /^butterfly-(pink|blue|gold|white)$/.test(id);
    });
    return ids.length ? ids : FALLBACK.slice();
  }

  function ornSvg(id) {
    return '<svg class="birthday-orn-svg" viewBox="0 0 40 40" aria-hidden="true"><use href="#orn-' + esc(id) + '"></use></svg>';
  }

  function place(item, index, allowed) {
    // Positions come from the letter id only: deleting one butterfly never moves the rest.
    var seed = hashString((item && (item.id || item.treeId)) || ('spring-' + index));
    var rnd = rng(seed);
    var base = SLOTS[seed % SLOTS.length];
    var x = Math.max(11, Math.min(89, base.x + (rnd() - 0.5) * 15));
    var y = Math.max(13, Math.min(75, base.y + (rnd() - 0.5) * 11));
    var s = (0.78 + rnd() * 0.30) * (base.s || 1);
    var r = -18 + rnd() * 36;
    var dur = 5.4 + rnd() * 3.2;
    var delay = -(rnd() * 8);
    var kind = (item && item.ornament) || allowed[seed % allowed.length];
    if (allowed.indexOf(kind) === -1) kind = allowed[seed % allowed.length];
    return { x: x, y: y, s: s, r: r, dur: dur, delay: delay, kind: kind };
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
      var p = place(item, idx, allowed);
      var manual = positions[item.id];
      if (manual && typeof manual.x === 'number' && typeof manual.y === 'number' && isFinite(manual.x) && isFinite(manual.y)) {
        p.x = Math.max(5, Math.min(95, manual.x));
        p.y = Math.max(5, Math.min(95, manual.y));
      }
      var style = '--x:' + p.x.toFixed(2) + '%;--y:' + p.y.toFixed(2) + '%;--s:' + p.s.toFixed(2) +
        ';--r:' + p.r.toFixed(1) + 'deg;--dur:' + p.dur.toFixed(2) + 's;--delay:' + p.delay.toFixed(2) + 's';
      var name = item.name || '匿名朋友';
      var label = item.sealed ? '一只还封着的蝴蝶，来自 ' + name + '，点击查看' : name + ' 的蝴蝶，点击拆开';
      pieces.push(
        '<button type="button" class="birthday-item spring-item spring-butterfly-item orn-' + esc(p.kind) + (item.sealed ? ' is-sealed' : '') + '" ' +
        'style="' + style + '" data-action="open-letter" data-tree-id="' + esc(item.treeId) + '" data-message-id="' + esc(item.id) + '" ' +
        'aria-label="' + esc(label) + '"><span class="spring-mark">' + ornSvg(p.kind) + '</span></button>'
      );
    });
    extras.forEach(function (extra, idx) {
      if (!extra || allowed.indexOf(extra.kind) === -1) return;
      var ex = Number(extra.x), ey = Number(extra.y);
      if (!isFinite(ex) || !isFinite(ey)) return;
      ex = Math.max(2, Math.min(98, ex));
      ey = Math.max(2, Math.min(98, ey));
      var s = 0.62 + (idx % 3) * 0.05;
      var r = (idx % 2 ? 1 : -1) * 8;
      var style = '--x:' + ex.toFixed(2) + '%;--y:' + ey.toFixed(2) + '%;--s:' + s.toFixed(2) +
        ';--r:' + r + 'deg;--dur:' + (6.1 + (idx % 5) * 0.4).toFixed(2) + 's;--delay:-' + (idx * 0.7).toFixed(2) + 's';
      pieces.push(
        '<span class="birthday-item birthday-deco deco-extra spring-item orn-' + esc(extra.kind) + '" style="' + style + '" ' +
        'data-deco-id="' + esc(extra.id) + '" data-deco-kind="' + esc(extra.kind) + '" aria-hidden="true">' +
        '<span class="spring-mark">' + ornSvg(extra.kind) + '</span></span>'
      );
    });
    return '<div class="birthday-stage birthday-spring-stage">' +
      '<img class="birthday-stage-bg" src="' + esc(root + 'spring/scene-flowersea.svg') + '" alt="" aria-hidden="true" draggable="false">' +
      '<div class="birthday-stage-sun spring-stage-sun" aria-hidden="true"></div>' +
      '<div class="spring-petals" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></div>' +
      '<div class="birthday-field">' + pieces.join('') + '</div>' +
      '</div>';
  }

  root.ShuxiaStages.register('birthday-spring', render);
  root.ShuxiaSpringStage = { slots: SLOTS, render: render };
})(typeof globalThis !== 'undefined' ? globalThis : this);
