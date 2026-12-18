/*!
 * 树下 · theme-loader.js
 * Copyright (C) 2026 树下 contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 *
 * Loads theme packages and their style stages from js/themes/manifest.json on
 * demand. Only the currently used theme is fetched on first paint; the theme
 * gallery asks for all themes. Every entry and stylesheet is requested once.
 */
(function (root) {
  'use strict';

  var MANIFEST_URL = 'js/themes/manifest.json';
  var manifest = null;
  var manifestPromise = null;
  var scriptPromises = Object.create(null);
  var cssPromises = Object.create(null);
  var pendingStyles = Object.create(null);
  var loadedThemes = Object.create(null);
  var loadedStyles = Object.create(null);

  function normalizeId(value) {
    if (root.ShuxiaThemes && typeof root.ShuxiaThemes.normalizeId === 'function') {
      return root.ShuxiaThemes.normalizeId(value);
    }
    var id = String(value == null ? '' : value).trim().toLowerCase();
    return /^[a-z0-9][a-z0-9_-]{0,31}$/.test(id) ? id : 'christmas';
  }
  function isObj(value) {
    return !!value && typeof value === 'object' && !Array.isArray(value);
  }
  function styleList(theme) {
    return Array.isArray(theme && theme.styles) ? theme.styles.filter(isObj) : [];
  }
  function findTheme(id) {
    if (!manifest) return null;
    var key = normalizeId(id);
    var themes = Array.isArray(manifest.themes) ? manifest.themes : [];
    for (var i = 0; i < themes.length; i++) {
      if (themes[i] && normalizeId(themes[i].id) === key) return themes[i];
    }
    return null;
  }
  function defaultTheme() {
    var fallback = manifest && manifest.defaultTheme ? findTheme(manifest.defaultTheme) : null;
    if (fallback) return fallback;
    var themes = manifest && Array.isArray(manifest.themes) ? manifest.themes : [];
    return themes[0] || null;
  }
  function findStyle(theme, styleId) {
    var styles = styleList(theme);
    if (!styles.length) return null;
    var key = String(styleId == null ? '' : styleId).trim().toLowerCase();
    for (var i = 0; i < styles.length; i++) {
      if (styles[i] && String(styles[i].id || '').trim().toLowerCase() === key) return styles[i];
    }
    var fallback = styles[0];
    for (var j = 0; j < styles.length; j++) {
      if (styles[j] && styles[j].id === theme.defaultStyle) { fallback = styles[j]; break; }
    }
    return fallback;
  }
  function loadScript(src) {
    if (!src) return Promise.resolve();
    if (scriptPromises[src]) return scriptPromises[src];
    scriptPromises[src] = new Promise(function (resolve, reject) {
      var script = document.createElement('script');
      script.src = src;
      script.async = true;
      script.onload = function () { resolve(); };
      script.onerror = function () {
        delete scriptPromises[src];
        reject(new Error('脚本加载失败：' + src));
      };
      document.head.appendChild(script);
    });
    return scriptPromises[src];
  }
  function loadCss(href) {
    if (!href) return Promise.resolve();
    if (cssPromises[href]) return cssPromises[href];
    cssPromises[href] = new Promise(function (resolve, reject) {
      var link = document.createElement('link');
      link.rel = 'stylesheet';
      link.href = href;
      link.onload = function () { resolve(); };
      link.onerror = function () {
        delete cssPromises[href];
        if (link.parentNode) link.parentNode.removeChild(link);
        reject(new Error('样式加载失败：' + href));
      };
      document.head.appendChild(link);
    });
    return cssPromises[href];
  }
  function loadManifest() {
    if (manifest) return Promise.resolve(manifest);
    if (manifestPromise) return manifestPromise;
    manifestPromise = fetch(MANIFEST_URL, { cache: 'no-cache' }).then(function (response) {
      if (!response.ok) throw new Error('主题清单加载失败（' + response.status + '）');
      return response.json();
    }).then(function (data) {
      if (!isObj(data) || !Array.isArray(data.themes) || !data.themes.length) {
        throw new Error('主题清单格式不正确。');
      }
      manifest = data;
      return manifest;
    }).catch(function (err) {
      manifestPromise = null;
      throw err;
    });
    return manifestPromise;
  }
  function ensureTheme(themeId, styleId) {
    return loadManifest().then(function () {
      var requested = normalizeId(themeId);
      var theme = findTheme(requested);
      if (!theme) {
        requested = normalizeId('');
        theme = findTheme(requested) || defaultTheme();
      }
      if (!theme) throw new Error('主题清单里没有可用主题。');
      var style = findStyle(theme, styleId);
      var key = theme.id + ':' + (style ? style.id : '');
      if (loadedStyles[key]) return { themeId: theme.id, styleId: style ? style.id : '' };
      if (pendingStyles[key]) return pendingStyles[key];
      pendingStyles[key] = loadScript(theme.entry).then(function () {
        return style && style.entry ? loadScript(style.entry) : null;
      }).then(function () {
        if (!root.ShuxiaThemes || !root.ShuxiaThemes.has(theme.id)) {
          throw new Error('主题没有正确注册：' + theme.id);
        }
        var hrefs = [];
        if (Array.isArray(theme.css)) hrefs = hrefs.concat(theme.css);
        if (style && Array.isArray(style.css)) hrefs = hrefs.concat(style.css);
        return Promise.all(hrefs.map(loadCss));
      }).then(function () {
        loadedThemes[theme.id] = true;
        loadedStyles[key] = true;
        return { themeId: theme.id, styleId: style ? style.id : '' };
      }).catch(function (err) {
        delete pendingStyles[key];
        throw err;
      });
      return pendingStyles[key];
    });
  }
  function ensureAll() {
    return loadManifest().then(function () {
      var tasks = [];
      var themes = Array.isArray(manifest.themes) ? manifest.themes : [];
      themes.forEach(function (theme) {
        if (!isObj(theme)) return;
        var styles = styleList(theme);
        if (!styles.length) { tasks.push(ensureTheme(theme.id, '')); return; }
        styles.forEach(function (style) { tasks.push(ensureTheme(theme.id, style.id)); });
      });
      return Promise.all(tasks);
    });
  }
  function isThemeLoaded(themeId) {
    return !!(manifest && loadedThemes[normalizeId(themeId)]);
  }
  function isStyleLoaded(themeId, styleId) {
    return !!(manifest && loadedStyles[normalizeId(themeId) + ':' + String(styleId || '')]);
  }

  root.ShuxiaThemeLoader = {
    MANIFEST_URL: MANIFEST_URL,
    loadManifest: loadManifest,
    ensureTheme: ensureTheme,
    ensureAll: ensureAll,
    isThemeLoaded: isThemeLoaded,
    isStyleLoaded: isStyleLoaded
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
