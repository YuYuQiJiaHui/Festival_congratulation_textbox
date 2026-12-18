/*!
 * 岁时 / 春日森系 stage
 * Copyright (C) 2026 树下 contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 *
 * An ins-style spring flower sea under a blue sky with kites. Each birthday
 * letter is a butterfly drifting above the flowers; click one to open it.
 * The stage uses local SVG/CSS assets only.
 */
(function (root) {
  'use strict';

  function esc(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (ch) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
    });
  }

  var SLOTS = [
    { x: 24, y: 24, s: 0.98 }, { x: 43, y: 19, s: 0.86 }, { x: 61, y: 25, s: 0.94 },
    { x: 77, y: 34, s: 0.80 }, { x: 17, y: 39, s: 0.84 }, { x: 35, y: 37, s: 0.92 },
    { x: 53, y: 42, s: 1.02 }, { x: 72, y: 50, s: 0.88 }, { x: 26, y: 54, s: 0.96 },
    { x: 44, y: 57, s: 0.88 }, { x: 62, y: 62, s: 0.98 }, { x: 19, y: 65, s: 0.82 },
    { x: 38, y: 68, s: 0.94 }, { x: 55, y: 73, s: 0.90 }, { x: 74, y: 71, s: 0.84 }
  ];
  var FALLBACK = ['flower', 'star', 'flower', 'candy', 'flower', 'moon', 'flower', 'envelope', 'flower', 'star', 'flower', 'ball', 'flower', 'snowflake', 'flower'];

  function allowedOrnaments(theme) {
    var ids = (theme && Array.isArray(theme.ornaments) ? theme.ornaments : []);
    return ids.length ? ids : ['flower', 'star', 'envelope', 'candy', 'moon', 'snowflake', 'ball'];
  }

  function ornSvg(id) {
    return '<svg class="birthday-orn-svg" viewBox="0 0 120 120" aria-hidden="true"><use href="#orn-' + esc(id) + '"></use></svg>';
  }

  function butterflyImg(root) {
    return '<img class="spring-butterfly-img" src="' + esc(root + 'spring/butterfly.svg') + '" alt="" aria-hidden="true" draggable="false">';
  }

  function render(items, theme) {
    items = Array.isArray(items) ? items : [];
    var allowed = allowedOrnaments(theme);
    var root = (theme && theme.assetsRoot) || 'assets/themes/birthday/';
    var pieces = [];
    SLOTS.forEach(function (slot, idx) {
      var assigned = items[idx];
      var kind = assigned ? assigned.ornament : FALLBACK[idx % FALLBACK.length];
      if (!assigned && allowed.indexOf(kind) === -1) kind = 'flower';
      if (assigned && allowed.indexOf(kind) === -1) kind = allowed[idx % allowed.length];
      var style = '--x:' + slot.x + '%;--y:' + slot.y + '%;--s:' + slot.s;
      var mark = '<span class="spring-butterfly">' + butterflyImg(root) +
        '<span class="spring-orn-badge">' + ornSvg(kind) + '</span></span>';
      if (assigned) {
        var name = assigned.name || '匿名朋友';
        var label = assigned.sealed ? '一只还封着的蝴蝶，来自 ' + name + '，点击查看' : name + ' 的蝴蝶，点击拆开';
        pieces.push(
          '<button type="button" class="birthday-item spring-item spring-butterfly-item orn-' + esc(kind) + (assigned.sealed ? ' is-sealed' : '') + '" ' +
          'style="' + style + '" data-action="open-letter" data-tree-id="' + esc(assigned.treeId) + '" data-message-id="' + esc(assigned.id) + '" ' +
          'aria-label="' + esc(label) + '">' + mark + '</button>'
        );
      } else {
        pieces.push(
          '<span class="birthday-item birthday-deco spring-deco" aria-hidden="true" style="' + style + '">' + mark + '</span>'
        );
      }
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
