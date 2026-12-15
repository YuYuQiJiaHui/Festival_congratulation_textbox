/*!
 * 树下 · scene.js
 * Copyright (C) 2026 树下 contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 *
 * Local theme scene renderer. It only draws assets declared by the active
 * theme in themes.js; no network requests and no remote images are allowed.
 */
(function (root) {
  'use strict';

  var hostId = 'scene-bg';

  function getThemes() {
    return root.ShuxiaThemes || null;
  }

  function pickTheme(theme) {
    if (theme && typeof theme === 'object') return theme;
    var themes = getThemes();
    return themes ? themes.current() : null;
  }

  function escapeHtml(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function assetUrl(theme, file) {
    if (!file) return '';
    var src = String(file);
    if (/^(?:https?:)?\/\//i.test(src) || /^data:/i.test(src)) return '';
    return (theme.assetsRoot || '') + src;
  }

  function layerHtml(theme, layer) {
    if (!layer || typeof layer !== 'object') return '';
    if (layer.type === 'image') {
      var src = assetUrl(theme, layer.src);
      if (!src) return '';
      var cls = 'scene-asset ' + (layer.className || '');
      return '<img class="' + escapeHtml(cls.trim()) + '" src="' + escapeHtml(src) + '" alt="" aria-hidden="true" draggable="false">';
    }
    if (layer.type === 'div') {
      return '<div class="scene-asset ' + escapeHtml((layer.className || '').trim()) + '" aria-hidden="true"></div>';
    }
    return '';
  }

  function sceneHtml(theme) {
    var bg = theme.background || {};
    var layers = Array.isArray(bg.layers) ? bg.layers : [];
    var pieces = [];
    if (layers.length) {
      pieces.push('<div class="scene-sky" aria-hidden="true"></div>');
      layers.forEach(function (layer) {
        var html = layerHtml(theme, layer);
        if (html) pieces.push(html);
      });
      pieces.push('<div class="scene-vignette" aria-hidden="true"></div>');
    }
    return pieces.join('');
  }

  function render(theme) {
    var t = pickTheme(theme);
    var host = typeof document !== 'undefined' ? document.getElementById(hostId) : null;
    if (!t || !host) return;
    host.innerHTML = sceneHtml(t);
    host.setAttribute('data-scene', (t.background && t.background.scene) || t.id || '');
  }

  function heroDecor(theme) {
    var t = pickTheme(theme);
    if (!t) return '';
    var hero = (t.background && t.background.hero) || {};
    var files = [
      ['garland', 'hero-garland'],
      ['wreath', 'hero-wreath'],
      ['gifts', 'hero-gifts']
    ];
    var pieces = [];
    files.forEach(function (item) {
      var src = assetUrl(t, hero[item[0]]);
      if (src) {
        pieces.push('<img class="hero-deco-asset ' + item[1] + '" src="' + escapeHtml(src) + '" alt="" aria-hidden="true" draggable="false">');
      }
    });
    return pieces.length ? '<div class="hero-deco" aria-hidden="true">' + pieces.join('') + '</div>' : '';
  }

  function init() {
    var themes = getThemes();
    if (!themes) return;
    render(themes.current());
    root.addEventListener('shuxia:themechange', function (event) {
      var detail = event && event.detail ? event.detail : null;
      render(detail && detail.theme ? detail.theme : themes.current());
    });
  }

  root.ShuxiaScene = {
    render: render,
    heroDecor: heroDecor,
    sceneHtml: sceneHtml
  };

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
    else init();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
