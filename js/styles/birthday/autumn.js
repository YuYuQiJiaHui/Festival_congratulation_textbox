/*!
 * 岁时 / 秋日暖信 stage
 * Copyright (C) 2026 树下 contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 *
 * A warm autumn letter line: leaves and small paper tags hang in front of an
 * amber hillside. The stage uses local SVG/CSS assets only.
 */
(function (root) {
  'use strict';

  function esc(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (ch) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
    });
  }

  var SLOTS = [
    { x: 27, y: 20, s: 0.92 }, { x: 50, y: 15, s: 1.02 }, { x: 73, y: 20, s: 0.92 },
    { x: 16, y: 37, s: 0.86 }, { x: 37, y: 34, s: 1.00 }, { x: 63, y: 34, s: 1.00 },
    { x: 84, y: 37, s: 0.86 }, { x: 27, y: 54, s: 0.98 }, { x: 50, y: 49, s: 1.08 },
    { x: 73, y: 54, s: 0.98 }, { x: 16, y: 72, s: 0.92 }, { x: 38, y: 69, s: 1.02 },
    { x: 62, y: 69, s: 1.02 }, { x: 84, y: 72, s: 0.92 }, { x: 50, y: 85, s: 1.10 }
  ];
  var FALLBACK = ['leaf', 'star', 'candy', 'leaf', 'envelope', 'moon', 'leaf', 'bell', 'leaf', 'star', 'leaf', 'candy', 'leaf', 'moon', 'leaf'];

  function allowedOrnaments(theme) {
    var ids = (theme && Array.isArray(theme.ornaments) ? theme.ornaments : []);
    return ids.length ? ids : ['leaf', 'star', 'envelope', 'candy', 'moon', 'snowflake', 'ball', 'bell'];
  }

  function ornSvg(id) {
    return '<svg class="birthday-orn-svg" viewBox="0 0 120 120" aria-hidden="true"><use href="#orn-' + esc(id) + '"></use></svg>';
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
      if (assigned) {
        var name = assigned.name || '匿名朋友';
        var label = assigned.sealed ? '一张还封着的秋笺，来自 ' + name + '，点击查看' : name + ' 的秋笺，点击拆开';
        pieces.push(
          '<button type="button" class="birthday-item autumn-item orn-' + esc(kind) + (assigned.sealed ? ' is-sealed' : '') + '" ' +
          'style="' + style + '" data-action="open-letter" data-tree-id="' + esc(assigned.treeId) + '" data-message-id="' + esc(assigned.id) + '" ' +
          'aria-label="' + esc(label) + '"><span class="birthday-disc">' + ornSvg(kind) + '</span></button>'
        );
      } else {
        pieces.push(
          '<span class="birthday-item birthday-deco autumn-deco" aria-hidden="true" style="' + style + '"><span class="birthday-disc">' + ornSvg(kind) + '</span></span>'
        );
      }
    });
    return '<div class="birthday-stage birthday-autumn-stage">' +
      '<img class="birthday-stage-bg" src="' + esc(root + 'autumn/scene-hills.svg') + '" alt="" aria-hidden="true" draggable="false">' +
      '<div class="birthday-stage-sun autumn-stage-sun" aria-hidden="true"></div>' +
      '<div class="autumn-lines" aria-hidden="true"><i></i><i></i><i></i><i></i></div>' +
      '<div class="birthday-field">' + pieces.join('') + '</div>' +
      '<div class="autumn-table" aria-hidden="true"><i class="table-runner"></i><i class="table-candle"></i><i class="table-gourd"></i></div>' +
      '</div>';
  }

  root.ShuxiaStages.register('birthday-autumn', render);
  root.ShuxiaAutumnStage = { slots: SLOTS, render: render };
})(typeof globalThis !== 'undefined' ? globalThis : this);
