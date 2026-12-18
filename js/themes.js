/*!
 * 树下 · themes.js
 * Copyright (C) 2026 树下 contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 *
 * Theme registry. A theme is a festival-level package; each theme can contain
 * one or more styles. A resolved theme is the base theme merged with one style.
 * Only local, declared data is used. No network access.
 */
(function (root) {
  'use strict';

  var DEFAULT_ID = 'christmas';
  var ID_PATTERN = /^[a-z0-9][a-z0-9_-]{0,31}$/;
  var registry = Object.create(null);
  var order = [];
  var appliedVars = [];

  function clone(value) {
    return value == null ? value : JSON.parse(JSON.stringify(value));
  }
  function isObj(value) {
    return !!value && typeof value === 'object' && !Array.isArray(value);
  }
  function merge(base, patch) {
    var out = base || {};
    if (!isObj(patch)) return out;
    Object.keys(patch).forEach(function (key) {
      var value = patch[key];
      if (isObj(value) && isObj(out[key])) out[key] = merge(out[key], value);
      else out[key] = clone(value);
    });
    return out;
  }
  function normalizeId(value) {
    var id = String(value == null ? '' : value).trim().toLowerCase();
    return ID_PATTERN.test(id) ? id : DEFAULT_ID;
  }
  function normalizeRevealRule(rule) {
    var out = { immediate: false, month: 12, day: 25, hour: 0, minute: 0 };
    if (!isObj(rule)) return out;
    out.immediate = rule.immediate === true;
    var month = Number(rule.month), day = Number(rule.day);
    var hour = Number(rule.hour), minute = Number(rule.minute);
    if (Number.isInteger(month) && month >= 1 && month <= 12) out.month = month;
    var maxDay = new Date(2024, out.month, 0).getDate();
    if (Number.isInteger(day) && day >= 1 && day <= maxDay) out.day = day;
    if (Number.isInteger(hour) && hour >= 0 && hour <= 23) out.hour = hour;
    if (Number.isInteger(minute) && minute >= 0 && minute <= 59) out.minute = minute;
    return out;
  }
  function normalizeTime(time) {
    return { defaultReveal: normalizeRevealRule(isObj(time) ? time.defaultReveal : null) };
  }
  function normalizeIcons(icons) {
    var src = isObj(icons) ? icons : {};
    var mark = typeof src.mark === 'string' && src.mark ? src.mark : 'tree';
    return {
      mark: mark,
      object: typeof src.object === 'string' && src.object ? src.object : mark,
      favicon: typeof src.favicon === 'string' && src.favicon ? src.favicon : 'favicon.svg'
    };
  }
  function isLocalAudioPath(src) {
    if (!src || src.charAt(0) === '/' || src.indexOf('\\') !== -1 || src.indexOf('//') !== -1) return false;
    if (/^[a-z][a-z0-9+.-]*:/i.test(src)) return false;
    if (!/^assets\/[A-Za-z0-9][A-Za-z0-9._/-]*$/.test(src)) return false;
    return src.split('/').indexOf('..') === -1;
  }
  function normalizeAudio(audio) {
    var src = isObj(audio) ? audio : {};
    var file = typeof src.src === 'string' ? src.src.trim() : '';
    if (!isLocalAudioPath(file)) file = '';
    var volume = Number(src.volume);
    if (!Number.isFinite(volume)) volume = 0.35;
    volume = Math.min(1, Math.max(0, volume));
    var fadeMs = Number(src.fadeMs);
    if (!Number.isFinite(fadeMs)) fadeMs = 600;
    fadeMs = Math.min(5000, Math.max(0, Math.round(fadeMs)));
    return {
      enabled: src.enabled === true && !!file,
      src: file,
      type: typeof src.type === 'string' ? src.type.trim() : '',
      loop: src.loop !== false,
      volume: volume,
      fadeMs: fadeMs,
      title: typeof src.title === 'string' ? src.title : '',
      credit: typeof src.credit === 'string' ? src.credit : '',
      license: typeof src.license === 'string' ? src.license : ''
    };
  }
  function normalizeTheme(theme) {
    var t = clone(theme);
    if (!t || typeof t !== 'object') throw new Error('主题包必须是对象。');
    if (typeof t.id !== 'string' || !ID_PATTERN.test(t.id)) throw new Error('主题 id 不合法。');
    t.name = typeof t.name === 'string' && t.name ? t.name : t.id;
    t.time = normalizeTime(t.time);
    t.tokens = isObj(t.tokens) ? t.tokens : {};
    t.background = isObj(t.background) ? t.background : {};
    t.art = isObj(t.art) ? t.art : {};
    t.copy = isObj(t.copy) ? t.copy : {};
    t.ornaments = Array.isArray(t.ornaments) ? t.ornaments.slice() : [];
    t.decor = isObj(t.decor) ? t.decor : {};
    t.emoji = isObj(t.emoji) ? t.emoji : { review: 'pending', items: [] };
    t.snow = isObj(t.snow) ? t.snow : {};
    t.icons = normalizeIcons(t.icons);
    t.audio = normalizeAudio(t.audio);
    t.metaColor = typeof t.metaColor === 'string' ? t.metaColor : '#07110c';
    t.assetsRoot = typeof t.assetsRoot === 'string' ? t.assetsRoot : 'assets/themes/' + t.id + '/';

    var styles = {};
    var styleOrder = [];
    if (Array.isArray(t.styles)) {
      t.styles.forEach(function (style) {
        if (!isObj(style) || typeof style.id !== 'string' || !ID_PATTERN.test(style.id)) throw new Error('样式 id 不合法。');
        if (styles[style.id]) throw new Error('样式 id 重复：' + style.id);
        styles[style.id] = style;
        styleOrder.push(style.id);
      });
    } else if (isObj(t.styles)) {
      Object.keys(t.styles).forEach(function (key) {
        var style = t.styles[key];
        if (!isObj(style)) style = {};
        var id = typeof style.id === 'string' && ID_PATTERN.test(style.id) ? style.id : key;
        if (!ID_PATTERN.test(id)) throw new Error('样式 id 不合法。');
        if (styles[id]) throw new Error('样式 id 重复：' + id);
        style.id = id;
        styles[id] = style;
        styleOrder.push(id);
      });
    }
    // A theme without style definitions still works as a single implicit style.
    if (!styleOrder.length) {
      var implicit = typeof t.defaultStyle === 'string' && ID_PATTERN.test(t.defaultStyle) ? t.defaultStyle : 'default';
      styles[implicit] = { id: implicit, name: t.name };
      styleOrder.push(implicit);
    }
    t.defaultStyle = (typeof t.defaultStyle === 'string' && styles[t.defaultStyle]) ? t.defaultStyle : styleOrder[0];
    styleOrder.forEach(function (id) {
      var s = styles[id];
      s.id = id;
      s.name = typeof s.name === 'string' && s.name ? s.name : (id === t.defaultStyle ? t.name : id);
      s.description = typeof s.description === 'string' ? s.description : '';
      s.stage = typeof s.stage === 'string' && s.stage ? s.stage : 'tree';
      s.ornaments = Array.isArray(s.ornaments) ? s.ornaments.slice() : t.ornaments.slice();
    });
    t.styles = styles;
    t.styleOrder = styleOrder;
    delete t.stage;
    return t;
  }
  function register(theme) {
    var t = normalizeTheme(theme);
    if (registry[t.id]) throw new Error('主题 id 已注册：' + t.id);
    registry[t.id] = t;
    order.push(t.id);
    return t;
  }
  function themeOrDefault(id) {
    var key = normalizeId(id);
    return registry[key] || registry[DEFAULT_ID] || null;
  }
  function normalizeStyleId(themeId, styleId) {
    var theme = themeOrDefault(themeId);
    if (!theme) return '';
    var key = String(styleId == null ? '' : styleId).trim().toLowerCase();
    if (key && theme.styles[key]) return key;
    return theme.defaultStyle;
  }
  function resolve(id, styleId) {
    var theme = themeOrDefault(id);
    if (!theme) return null;
    var sid = normalizeStyleId(theme.id, styleId);
    var base = clone(theme);
    delete base.styles;
    delete base.styleOrder;
    delete base.defaultStyle;
    var merged = merge(base, theme.styles[sid]);
    merged.id = theme.id;
    merged.name = theme.name;
    merged.styleId = sid;
    merged.styleName = theme.styles[sid].name || sid;
    merged.styleDescription = theme.styles[sid].description || '';
    merged.defaultStyle = theme.defaultStyle;
    merged.styles = clone(theme.styles);
    merged.styleOrder = theme.styleOrder.slice();
    merged.stage = theme.styles[sid].stage || 'tree';
    merged.copy = isObj(merged.copy) ? merged.copy : {};
    merged.icons = normalizeIcons(merged.icons);
    merged.audio = normalizeAudio(merged.audio);
    return merged;
  }
  function cssVarName(key) {
    return key.indexOf('--') === 0 ? key : '--' + key;
  }
  function apply(id, styleId) {
    var theme = resolve(id, styleId);
    if (!theme || typeof document === 'undefined' || !document.documentElement) return theme;
    var el = document.documentElement;
    el.setAttribute('data-theme', theme.id);
    el.setAttribute('data-style', theme.styleId);
    for (var i = 0; i < appliedVars.length; i++) el.style.removeProperty(appliedVars[i]);
    appliedVars = [];
    function setVar(name, value) {
      if (value == null) return;
      el.style.setProperty(name, String(value));
      appliedVars.push(name);
    }
    Object.keys(theme.tokens).forEach(function (key) { setVar(cssVarName(key), theme.tokens[key]); });
    if (theme.background && theme.background.css) setVar('--page-bg', theme.background.css);
    var snow = theme.snow || {};
    setVar('--snow-opacity', snow.enabled === false ? 0 : (snow.opacity == null ? 0.86 : snow.opacity));
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta && theme.metaColor) meta.setAttribute('content', theme.metaColor);
    try {
      root.dispatchEvent(new CustomEvent('shuxia:themechange', { detail: { id: theme.id, styleId: theme.styleId, theme: theme } }));
    } catch (e) { /* older WebViews */ }
    return theme;
  }
  function currentId() {
    if (typeof document === 'undefined' || !document.documentElement) return DEFAULT_ID;
    return normalizeId(document.documentElement.getAttribute('data-theme'));
  }
  function currentStyleId() {
    if (typeof document === 'undefined' || !document.documentElement) return '';
    var theme = themeOrDefault(currentId());
    return theme ? normalizeStyleId(theme.id, document.documentElement.getAttribute('data-style')) : '';
  }
  function current() { return resolve(currentId(), currentStyleId()); }
  function list() {
    return order.map(function (id) {
      var t = registry[id];
      return {
        id: id,
        name: t.name,
        defaultStyle: t.defaultStyle,
        styles: t.styleOrder.map(function (sid) {
          return { id: sid, name: t.styles[sid].name, description: t.styles[sid].description || '' };
        }),
        current: id === currentId()
      };
    });
  }
  function styles(themeId) {
    var t = themeOrDefault(themeId);
    if (!t) return [];
    return t.styleOrder.map(function (sid) {
      return { id: sid, name: t.styles[sid].name, description: t.styles[sid].description || '' };
    });
  }
  function defaultRevealRule(themeId) {
    var t = themeOrDefault(themeId);
    if (!t) return normalizeRevealRule(null);
    return clone(t.time.defaultReveal);
  }
  function audio(themeId, styleId) {
    var theme = resolve(themeId, styleId);
    return theme ? clone(theme.audio) : null;
  }
  function has(id) {
    var key = String(id == null ? '' : id).trim().toLowerCase();
    return ID_PATTERN.test(key) && Object.prototype.hasOwnProperty.call(registry, key);
  }

  root.ShuxiaThemes = {
    DEFAULT_ID: DEFAULT_ID,
    normalizeId: normalizeId,
    normalizeStyleId: normalizeStyleId,
    normalizeAudio: normalizeAudio,
    register: register,
    has: has,
    get: resolve,
    audio: audio,
    list: list,
    styles: styles,
    defaultRevealRule: defaultRevealRule,
    current: current,
    currentId: currentId,
    currentStyleId: currentStyleId,
    apply: apply
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
