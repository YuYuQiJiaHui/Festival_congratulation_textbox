/*!
 * 岁时 / 春日森系 stage
 * Copyright (C) 2026 树下 contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 *
 * An airy spring flower wall. The stage itself is local SVG/CSS only; each
 * birthday letter hangs as a small blossom marker on an arched trellis.
 */
(function (root) {
  'use strict';

  function esc(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (ch) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
    });
  }

  var SLOTS = [
    { x: 50, y: 18, s: 1.00 }, { x: 32, y: 25, s: 0.92 }, { x: 68, y: 25, s: 0.92 },
    { x: 18, y: 37, s: 0.86 }, { x: 82, y: 37, s: 0.86 }, { x: 47, y: 39, s: 1.04 },
    { x: 28, y: 51, s: 0.94 }, { x: 72, y: 51, s: 0.94 }, { x: 12, y: 64, s: 0.84 },
    { x: 88, y: 64, s: 0.84 }, { x: 42, y: 66, s: 1.05 }, { x: 59, y: 74, s: 0.96 },
    { x: 25, y: 80, s: 0.95 }, { x: 75, y: 80, s: 0.95 }, { x: 50, y: 88, s: 1.10 }
  ];
  var FALLBACK = ['flower', 'flower', 'star', 'flower', 'candy', 'flower', 'envelope', 'moon', 'flower', 'snowflake', 'flower', 'ball', 'flower', 'star', 'flower'];

  function allowedOrnaments(theme) {
    var ids = (theme && Array.isArray(theme.ornaments) ? theme.ornaments : []);
    return ids.length ? ids : ['flower', 'star', 'envelope', 'candy', 'moon', 'snowflake', 'ball'];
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
      // Decorative blossoms fill empty spots so early stages still feel alive.
      var assigned = items[idx];
      var kind = assigned ? assigned.ornament : FALLBACK[idx % FALLBACK.length];
      if (!assigned && allowed.indexOf(kind) === -1) kind = 'flower';
      if (assigned && allowed.indexOf(kind) === -1) kind = allowed[idx % allowed.length];
      var style = '--x:' + slot.x + '%;--y:' + slot.y + '%;--s:' + slot.s;
      if (assigned) {
        var name = assigned.name || '匿名朋友';
        var label = assigned.sealed ? '一朵还封着的花，来自 ' + name + '，点击查看' : name + ' 的花，点击拆开';
        pieces.push(
          '<button type="button" class="birthday-item spring-item orn-' + esc(kind) + (assigned.sealed ? ' is-sealed' : '') + '" ' +
          'style="' + style + '" data-action="open-letter" data-tree-id="' + esc(assigned.treeId) + '" data-message-id="' + esc(assigned.id) + '" ' +
          'aria-label="' + esc(label) + '"><span class="birthday-disc">' + ornSvg(kind) + '</span></button>'
        );
      } else {
        pieces.push(
          '<span class="birthday-item birthday-deco spring-deco" aria-hidden="true" style="' + style + '"><span class="birthday-disc">' + ornSvg(kind) + '</span></span>'
        );
      }
    });
    return '<div class="birthday-stage birthday-spring-stage">' +
      '<img class="birthday-stage-bg" src="' + esc(root + 'spring/scene-meadow.svg') + '" alt="" aria-hidden="true" draggable="false">' +
      '<div class="birthday-stage-sun spring-stage-sun" aria-hidden="true"></div>' +
      '<div class="spring-trellis" aria-hidden="true"><i class="spring-arch left"></i><i class="spring-arch right"></i><i class="spring-beam"></i></div>' +
      '<div class="birthday-field">' + pieces.join('') + '</div>' +
      '<div class="spring-foreground" aria-hidden="true"><i></i><i></i><i></i><i></i></div>' +
      '</div>';
  }

  root.ShuxiaStages.register('birthday-spring', render);
  root.ShuxiaSpringStage = { slots: SLOTS, render: render };
})(typeof globalThis !== 'undefined' ? globalThis : this);
