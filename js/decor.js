/*!
 * 树下 · decor.js
 * Copyright (C) 2026 树下 contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 *
 * Pure helpers for the owner's local stage arrangement ("布置模式").
 * Positions are percentages of the stage; extra pieces are decorative only.
 * Stored on the local tree record, keyed by theme:style, never uploaded.
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.ShuxiaDecor = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var MAX_EXTRAS = 24;
  var MAX_POSITION_ENTRIES = 2048;
  var STYLE_KEY_PATTERN = /^[a-z0-9][a-z0-9_-]{0,31}:[a-z0-9][a-z0-9_-]{0,31}$/;
  var KIND_PATTERN = /^[a-z0-9][a-z0-9-]{0,31}$/;
  var ID_PATTERN = /^[A-Za-z0-9_-]{1,80}$/;
  var BOUNDS = {
    tree: { minX: 10, maxX: 90, minY: 18, maxY: 88 },
    lantern: { minX: 7, maxX: 93, minY: 22, maxY: 92 },
    spring: { minX: 8, maxX: 92, minY: 8, maxY: 82 },
    autumn: { minX: 8, maxX: 92, minY: 6, maxY: 84 }
  };
  var DEFAULT_BOUNDS = { minX: 5, maxX: 95, minY: 5, maxY: 95 };
  var EXTRA_SEEDS = [
    [50, 48], [38, 56], [62, 56], [50, 36], [30, 42], [70, 42],
    [42, 68], [58, 68], [26, 66], [74, 66], [50, 78], [50, 24]
  ];
  var DEFAULT_STYLES = { christmas: 'tree', newyear: 'lantern', birthday: 'spring' };

  function isPlainObject(value) {
    return !!value && typeof value === 'object' && !Array.isArray(value);
  }
  function has(obj, key) { return Object.prototype.hasOwnProperty.call(obj, key); }
  function round1(n) { return Math.round(n * 10) / 10; }
  function clamp(n, lo, hi) { return Math.max(lo, Math.min(hi, n)); }

  function styleKey(theme) {
    if (!theme || typeof theme !== 'object') return '';
    var id = String(theme.id == null ? '' : theme.id).trim().toLowerCase();
    if (!/^[a-z0-9][a-z0-9_-]{0,31}$/.test(id)) return '';
    var style = theme.styleId || theme.style || DEFAULT_STYLES[id] || '';
    style = String(style).trim().toLowerCase();
    if (!/^[a-z0-9][a-z0-9_-]{0,31}$/.test(style)) return '';
    return id + ':' + style;
  }

  function bounds(theme) {
    var key = styleKey(theme);
    var style = key ? key.split(':')[1] : '';
    var box = BOUNDS[style] || DEFAULT_BOUNDS;
    return { minX: box.minX, maxX: box.maxX, minY: box.minY, maxY: box.maxY };
  }

  function normalizePoint(x, y, theme) {
    if (typeof x !== 'number' || typeof y !== 'number' || !isFinite(x) || !isFinite(y)) return null;
    var b = bounds(theme);
    return { x: round1(clamp(x, b.minX, b.maxX)), y: round1(clamp(y, b.minY, b.maxY)) };
  }

  function normalizeLayout(raw, theme) {
    var out = { positions: {}, extras: [] };
    if (!isPlainObject(raw)) return out;
    if (isPlainObject(raw.positions)) {
      var keys = Object.keys(raw.positions);
      for (var i = 0; i < keys.length && i < MAX_POSITION_ENTRIES; i++) {
        var mid = keys[i];
        if (!mid || mid.length > 128) continue;
        var p = raw.positions[mid];
        if (!isPlainObject(p)) continue;
        var pt = normalizePoint(p.x, p.y, theme);
        if (pt) out.positions[mid] = pt;
      }
    }
    if (Array.isArray(raw.extras)) {
      var seen = Object.create(null);
      for (var j = 0; j < raw.extras.length && out.extras.length < MAX_EXTRAS; j++) {
        var ex = raw.extras[j];
        if (!isPlainObject(ex)) continue;
        var id = typeof ex.id === 'string' ? ex.id : '';
        var kind = typeof ex.kind === 'string' ? ex.kind : '';
        if (!ID_PATTERN.test(id) || seen[id] || !KIND_PATTERN.test(kind)) continue;
        var ept = normalizePoint(ex.x, ex.y, theme);
        if (!ept) continue;
        seen[id] = true;
        out.extras.push({ id: id, kind: kind, x: ept.x, y: ept.y });
      }
    }
    return out;
  }

  function normalizeDecor(raw) {
    var out = {};
    if (!isPlainObject(raw)) return out;
    var keys = Object.keys(raw);
    for (var i = 0; i < keys.length && i < 64; i++) {
      var k = keys[i];
      if (!STYLE_KEY_PATTERN.test(k)) continue;
      var parts = k.split(':');
      out[k] = normalizeLayout(raw[k], { id: parts[0], styleId: parts[1] });
    }
    return out;
  }

  function layoutFor(tree, theme) {
    var empty = { positions: {}, extras: [] };
    if (!tree || typeof tree !== 'object') return empty;
    var key = styleKey(theme);
    if (!key) return empty;
    return normalizeLayout(isPlainObject(tree.decor) ? tree.decor[key] : null, theme);
  }

  function getLayout(tree, theme) {
    var key = styleKey(theme);
    if (!tree || typeof tree !== 'object' || !key) return null;
    if (!isPlainObject(tree.decor)) tree.decor = {};
    var layout = normalizeLayout(tree.decor[key], theme);
    tree.decor[key] = layout;
    return layout;
  }

  function hasLayout(layout) {
    if (!layout) return false;
    var n = isPlainObject(layout.positions) ? Object.keys(layout.positions).length : 0;
    return n > 0 || (Array.isArray(layout.extras) && layout.extras.length > 0);
  }

  function setPosition(tree, theme, messageId, x, y) {
    if (typeof messageId !== 'string' || !messageId || messageId.length > 128) return null;
    var pt = normalizePoint(x, y, theme);
    if (!pt) return null;
    var layout = getLayout(tree, theme);
    if (!layout) return null;
    layout.positions[messageId] = { x: pt.x, y: pt.y };
    return { x: pt.x, y: pt.y };
  }

  function clearPositions(tree, theme) {
    var layout = getLayout(tree, theme);
    if (!layout) return false;
    layout.positions = {};
    return true;
  }

  function newExtraId(layout) {
    var id;
    do {
      id = 'dc_' + Date.now().toString(36) + Math.floor(Math.random() * 1679616).toString(36);
    } while (layout.extras.some(function (e) { return e.id === id; }));
    return id;
  }

  function addExtra(tree, theme, kind, x, y) {
    if (typeof kind !== 'string' || !KIND_PATTERN.test(kind)) return null;
    var layout = getLayout(tree, theme);
    if (!layout) return null;
    if (layout.extras.length >= MAX_EXTRAS) return null;
    var pt = normalizePoint(x, y, theme);
    if (!pt) {
      var start = layout.extras.length % EXTRA_SEEDS.length;
      for (var k = 0; k < EXTRA_SEEDS.length && !pt; k++) {
        var seed = EXTRA_SEEDS[(start + k) % EXTRA_SEEDS.length];
        var candidate = normalizePoint(seed[0], seed[1], theme);
        if (!candidate) continue;
        var taken = layout.extras.some(function (e) { return e.x === candidate.x && e.y === candidate.y; });
        if (!taken) pt = candidate;
      }
      if (!pt) pt = normalizePoint(50, 50, theme);
    }
    if (!pt) return null;
    var extra = { id: newExtraId(layout), kind: kind, x: pt.x, y: pt.y };
    layout.extras.push(extra);
    return { id: extra.id, kind: extra.kind, x: extra.x, y: extra.y };
  }

  function moveExtra(tree, theme, id, x, y) {
    if (typeof id !== 'string' || !id) return null;
    var pt = normalizePoint(x, y, theme);
    if (!pt) return null;
    var layout = getLayout(tree, theme);
    if (!layout) return null;
    for (var i = 0; i < layout.extras.length; i++) {
      if (layout.extras[i].id !== id) continue;
      layout.extras[i].x = pt.x;
      layout.extras[i].y = pt.y;
      return { x: pt.x, y: pt.y };
    }
    return null;
  }

  function removeExtra(tree, theme, id) {
    if (typeof id !== 'string' || !id) return false;
    var layout = getLayout(tree, theme);
    if (!layout) return false;
    var before = layout.extras.length;
    layout.extras = layout.extras.filter(function (e) { return e.id !== id; });
    return layout.extras.length !== before;
  }

  function clearExtras(tree, theme) {
    var layout = getLayout(tree, theme);
    if (!layout) return false;
    layout.extras = [];
    return true;
  }

  function reset(tree, theme) {
    var key = styleKey(theme);
    if (!tree || typeof tree !== 'object' || !key) return false;
    if (isPlainObject(tree.decor) && has(tree.decor, key)) delete tree.decor[key];
    return true;
  }

  return {
    MAX_EXTRAS: MAX_EXTRAS,
    styleKey: styleKey,
    bounds: bounds,
    normalizePoint: normalizePoint,
    normalizeLayout: normalizeLayout,
    normalizeDecor: normalizeDecor,
    layoutFor: layoutFor,
    getLayout: getLayout,
    hasLayout: hasLayout,
    setPosition: setPosition,
    clearPositions: clearPositions,
    addExtra: addExtra,
    moveExtra: moveExtra,
    removeExtra: removeExtra,
    clearExtras: clearExtras,
    reset: reset
  };
});
