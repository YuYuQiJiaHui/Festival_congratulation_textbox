/*!
 * 岁时 / 秋日暖信 stage
 * Copyright (C) 2026 树下 contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 *
 * A ginkgo tree growing in from the right edge with golden leaves across the
 * top. Each birthday letter is a ginkgo leaf drifting in the canopy; click
 * one to open it. The stage uses local SVG/CSS assets only.
 */
(function (root) {
  'use strict';

  function esc(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (ch) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
    });
  }

  var SLOTS = [
    { x: 17, y: 20, s: 0.96 }, { x: 33, y: 17, s: 1.02 }, { x: 50, y: 15, s: 0.90 },
    { x: 66, y: 20, s: 1.00 }, { x: 24, y: 33, s: 0.90 }, { x: 40, y: 30, s: 1.02 },
    { x: 57, y: 32, s: 0.94 }, { x: 15, y: 46, s: 0.86 }, { x: 31, y: 44, s: 0.98 },
    { x: 47, y: 47, s: 1.06 }, { x: 63, y: 50, s: 0.92 }, { x: 23, y: 59, s: 0.92 },
    { x: 39, y: 60, s: 1.00 }, { x: 55, y: 63, s: 0.96 }, { x: 31, y: 73, s: 1.04 }
  ];
  var FALLBACK = ['leaf', 'star', 'leaf', 'candy', 'leaf', 'envelope', 'moon', 'leaf', 'star', 'leaf', 'moon', 'leaf', 'candy', 'leaf', 'leaf'];

  function allowedOrnaments(theme) {
    var ids = (theme && Array.isArray(theme.ornaments) ? theme.ornaments : []);
    return ids.length ? ids : ['leaf', 'star', 'envelope', 'candy', 'moon', 'snowflake', 'ball', 'bell'];
  }

  function ornSvg(id) {
    return '<svg class="birthday-orn-svg" viewBox="0 0 120 120" aria-hidden="true"><use href="#orn-' + esc(id) + '"></use></svg>';
  }

  function leafImg(root) {
    return '<img class="autumn-leaf-img" src="' + esc(root + 'autumn/ginkgo-leaf.svg') + '" alt="" aria-hidden="true" draggable="false">';
  }

  function render(items, theme) {
    items = Array.isArray(items) ? items : [];
    var allowed = allowedOrnaments(theme);
    var root = (theme && theme.assetsRoot) || 'assets/themes/birthday/';
    var pieces = [];
    SLOTS.forEach(function (slot, idx) {
      var assigned = items[idx];
      var kind = assigned ? assigned.ornament : FALLBACK[idx % FALLBACK.length];
      if (!assigned && allowed.indexOf(kind) === -1) kind = 'leaf';
      if (assigned && allowed.indexOf(kind) === -1) kind = allowed[idx % allowed.length];
      var style = '--x:' + slot.x + '%;--y:' + slot.y + '%;--s:' + slot.s;
      var mark = '<span class="autumn-leaf-mark">' + leafImg(root) +
        '<span class="autumn-orn-badge">' + ornSvg(kind) + '</span></span>';
      if (assigned) {
        var name = assigned.name || '匿名朋友';
        var label = assigned.sealed ? '一片还封着的银杏叶，来自 ' + name + '，点击查看' : name + ' 的银杏叶，点击拆开';
        pieces.push(
          '<button type="button" class="birthday-item autumn-item autumn-leaf-item orn-' + esc(kind) + (assigned.sealed ? ' is-sealed' : '') + '" ' +
          'style="' + style + '" data-action="open-letter" data-tree-id="' + esc(assigned.treeId) + '" data-message-id="' + esc(assigned.id) + '" ' +
          'aria-label="' + esc(label) + '">' + mark + '</button>'
        );
      } else {
        pieces.push(
          '<span class="birthday-item birthday-deco autumn-deco" aria-hidden="true" style="' + style + '">' + mark + '</span>'
        );
      }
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
