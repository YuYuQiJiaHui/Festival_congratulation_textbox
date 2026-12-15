/*!
 * 树下 · themes.js
 * Copyright (C) 2026 树下 contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 *
 * Theme registry. Themes are plain local data; applying one writes its tokens
 * onto the root element as CSS custom properties and sets data-theme.
 * No network access and no external assets are loaded from this file.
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
  function normalizeId(value) {
    var id = String(value == null ? '' : value).trim().toLowerCase();
    return ID_PATTERN.test(id) ? id : DEFAULT_ID;
  }
  function normalizeTheme(theme) {
    var t = clone(theme);
    if (!t || typeof t !== 'object') throw new Error('主题包必须是对象。');
    if (typeof t.id !== 'string' || !ID_PATTERN.test(t.id)) throw new Error('主题 id 不合法。');
    t.tokens = (t.tokens && typeof t.tokens === 'object') ? t.tokens : {};
    t.background = (t.background && typeof t.background === 'object') ? t.background : {};
    t.art = (t.art && typeof t.art === 'object') ? t.art : {};
    t.tree = (t.tree && typeof t.tree === 'object') ? t.tree : {};
    t.decor = (t.decor && typeof t.decor === 'object') ? t.decor : {};
    t.emoji = (t.emoji && typeof t.emoji === 'object') ? t.emoji : { review: 'pending', items: [] };
    t.snow = (t.snow && typeof t.snow === 'object') ? t.snow : {};
    t.copy = (t.copy && typeof t.copy === 'object') ? t.copy : {};
    t.ornaments = Array.isArray(t.ornaments) ? t.ornaments.slice() : [];
    t.metaColor = typeof t.metaColor === 'string' ? t.metaColor : '#07110c';
    t.assetsRoot = typeof t.assetsRoot === 'string' ? t.assetsRoot : 'assets/themes/' + t.id + '/';
    return t;
  }
  function register(theme) {
    var t = normalizeTheme(theme);
    if (registry[t.id]) throw new Error('主题 id 已注册：' + t.id);
    registry[t.id] = t;
    order.push(t.id);
    return t;
  }
  function resolve(id) {
    var key = normalizeId(id);
    return registry[key] || registry[DEFAULT_ID];
  }
  function cssVarName(key) {
    return key.indexOf('--') === 0 ? key : '--' + key;
  }
  function apply(id) {
    var theme = resolve(id);
    if (typeof document === 'undefined' || !document.documentElement) return theme;
    var el = document.documentElement;
    el.setAttribute('data-theme', theme.id);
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
      root.dispatchEvent(new CustomEvent('shuxia:themechange', { detail: { id: theme.id, theme: theme } }));
    } catch (e) { /* older WebViews */ }
    return theme;
  }
  function currentId() {
    if (typeof document === 'undefined' || !document.documentElement) return DEFAULT_ID;
    return normalizeId(document.documentElement.getAttribute('data-theme'));
  }
  function current() { return resolve(currentId()); }
  function list() {
    return order.map(function (id) {
      return { id: id, name: registry[id].name || id, current: id === currentId() };
    });
  }
  function has(id) { return !!registry[normalizeId(id)]; }

  register({
    id: 'christmas',
    name: '圣诞夜',
    assetsRoot: 'assets/themes/christmas/',
    tokens: {
      '--bg': '#07110c',
      '--bg-2': '#0a1711',
      '--text': '#f1e8d5',
      '--muted': '#a8b3a5',
      '--faint': '#748276',
      '--gold': '#e7c88f',
      '--gold-hot': '#f7e2b8',
      '--green': '#8fbf9f',
      '--red': '#b84848',
      '--danger': '#e59a90',
      '--line': 'rgba(231, 200, 143, 0.16)',
      '--line-strong': 'rgba(231, 200, 143, 0.36)',
      '--glass': 'linear-gradient(155deg, rgba(26, 52, 38, 0.78), rgba(9, 22, 15, 0.78))',
      '--panel-dark': 'rgba(4, 12, 8, 0.34)',
      '--serif': '"Songti SC", "STSong", "Noto Serif CJK SC", "Noto Serif SC", "Source Han Serif SC", "SimSun", Georgia, serif',
      '--sans': '"PingFang SC", "Microsoft YaHei", "Noto Sans CJK SC", "Heiti SC", "Segoe UI", system-ui, sans-serif',
      '--mono': 'ui-monospace, "SFMono-Regular", Menlo, Consolas, "Liberation Mono", monospace',
      '--shadow': '0 24px 70px rgba(0, 0, 0, 0.34)',
      '--scene-top': '#10261b',
      '--scene-mid': '#08150f',
      '--scene-bottom': '#020705',
      '--scene-glow': 'rgba(231, 200, 143, 0.16)',
      '--scene-veil': 'rgba(3, 9, 6, 0.24)'
    },
    metaColor: '#07110c',
    background: {
      css: 'radial-gradient(ellipse 85% 55% at 50% -12%, rgba(45, 94, 66, 0.52), transparent 62%), radial-gradient(ellipse 48% 40% at 100% 8%, rgba(231, 200, 143, 0.09), transparent 70%), radial-gradient(ellipse 55% 45% at -5% 35%, rgba(80, 130, 105, 0.12), transparent 70%), linear-gradient(180deg, #07110c 0%, #0a1711 45%, #050b08 100%)',
      scene: 'christmas-night',
      layers: [
        { type: 'div', className: 'scene-moon' },
        { type: 'image', src: 'scene-hills.svg', className: 'scene-hills' },
        { type: 'image', src: 'scene-pines.svg', className: 'scene-pines scene-pines-left' },
        { type: 'image', src: 'scene-pines.svg', className: 'scene-pines scene-pines-right' },
        { type: 'image', src: 'scene-cabin.svg', className: 'scene-cabin' },
        { type: 'image', src: 'scene-gifts.svg', className: 'scene-gifts scene-gifts-left' },
        { type: 'image', src: 'scene-gifts.svg', className: 'scene-gifts scene-gifts-right' },
        { type: 'image', src: 'scene-snowfield.svg', className: 'scene-snowfield' }
      ],
      hero: {
        garland: 'scene-garland.svg',
        wreath: 'scene-wreath.svg',
        gifts: 'scene-gifts.svg'
      }
    },
    art: {
      ink: '#08110d',
      gold: '#e7c88f',
      text: '#f1e8d5',
      muted: 'rgba(239, 230, 212, 0.70)',
      sceneTop: '#10261b',
      sceneMid: '#08150f',
      sceneBottom: '#020705',
      sceneGlowWarm: 'rgba(231, 200, 143, 0.14)',
      sceneGlowCool: 'rgba(130, 190, 150, 0.055)',
      frame: 'rgba(231, 200, 143, 0.28)',
      frameSoft: 'rgba(231, 200, 143, 0.10)',
      ground: 'rgba(165, 210, 185, 0.09)',
      starCore: '#efe1bd',
      starGlow: 'rgba(239, 225, 189, 0.55)',
      tree: '#8fbf9f',
      treeLine: 'rgba(120, 170, 135, 0.9)',
      paper: '#f6efe0',
      paperLight: '#fcf7ec',
      paperMid: '#f4ebd8',
      paperShade: '#eadcc3',
      paperInk: '#2e2117',
      paperInkSoft: '#33241a',
      paperMuted: '#6f5438',
      paperFaint: '#9b7a56',
      accent: '#9a6b38',
      accentSoft: 'rgba(142, 100, 48, 0.42)',
      accentLine: 'rgba(142, 100, 48, 0.30)',
      accentFaint: 'rgba(142, 100, 48, 0.18)',
      grainLight: '#ffffff',
      grainDark: '#6d4b2a',
      wash: 'rgba(255, 252, 240, 0.35)',
      seal: '#a43b3b',
      qrBg: '#fcfaf5',
      headerMuted: 'rgba(239, 230, 212, 0.48)',
      footerMuted: 'rgba(239, 230, 212, 0.42)'
    },
    tree: {
      ariaLabel: '一棵挂着灯和祝福的圣诞树',
      starId: 'star',
      slots: [
        [200, 122], [176, 160], [224, 164],
        [156, 202], [242, 206], [200, 236],
        [126, 272], [272, 276], [166, 296], [236, 300],
        [98, 342], [302, 344], [146, 366], [254, 370], [200, 386],
        [66, 412], [132, 420], [200, 406], [268, 420], [334, 412],
        [100, 446], [166, 450], [234, 450], [300, 446]
      ],
      itemOrder: [0, 12, 13, 8, 9, 20, 23, 16, 18, 6, 7, 21, 22, 3, 4, 14, 15, 19, 10, 11, 1, 2, 5, 17],
      decorIds: ['bell', 'envelope', 'snowflake', 'candy', 'moon', 'pinecone', 'ball', 'bell'],
      decorSlots: [1, 4, 6, 9, 11, 14, 16, 22],
      tiers: [
        { top: 300, base: 468, hw: 168, grad: 'url(#treeTierGrad)', lights: [[92, 378, 2, ''], [308, 388, 2.2, '#f4eee0'], [144, 408, 2.1, ''], [256, 414, 2.3, ''], [200, 436, 2, '#f4eee0'], [120, 452, 2.1, ''], [280, 456, 2.2, '']] },
        { top: 236, base: 402, hw: 140, grad: 'url(#treeTierGrad2)', lights: [[124, 300, 2, ''], [276, 312, 2.2, '#f4eee0'], [160, 332, 2.1, ''], [240, 352, 2.2, ''], [200, 370, 2, '#f4eee0']] },
        { top: 172, base: 326, hw: 110, grad: 'url(#treeTierGrad)', lights: [[148, 236, 2.1, ''], [252, 244, 2.2, ''], [176, 282, 2, '#f4eee0'], [224, 290, 2.1, ''], [200, 310, 2.2, '']] },
        { top: 120, base: 258, hw: 80, grad: 'url(#treeTierGrad2)', lights: [[168, 170, 2.1, ''], [232, 186, 2.2, '#f4eee0'], [200, 222, 2, '']] },
        { top: 76, base: 192, hw: 52, grad: 'url(#treeTierGrad)', lights: [[200, 104, 2, '#f4eee0'], [184, 136, 2.1, ''], [216, 148, 2.2, '']] }
      ],
      base: {
        snow: true,
        gifts: [
          { x: 110, y: 494, w: 48, h: 34, color: '#9f373a', ribbon: '#e7c88f', rot: -5 },
          { x: 200, y: 504, w: 58, h: 42, color: '#1f4b34', ribbon: '#e7c88f', rot: 0 },
          { x: 294, y: 496, w: 42, h: 30, color: '#d9c39b', ribbon: '#9a3a3c', rot: 5 }
        ]
      }
    },
    ornaments: ['ball', 'star', 'bell', 'candy', 'envelope', 'snowflake', 'pinecone', 'moon'],
    decor: {
      emoji: [],
      images: []
    },
    emoji: {
      // Emoji need review before being added to the scene. No emoji artwork is enabled in P0.
      review: 'pending',
      items: []
    },
    snow: {
      enabled: true,
      opacity: 0.86,
      colors: ['#eef3e8', '#f0dfbd'],
      densityScale: 1,
      speedScale: 1
    },
    copy: {
      brand: '树下',
      eyebrow: 'SHUXIA · 树下'
    }
  });

  root.ShuxiaThemes = {
    DEFAULT_ID: DEFAULT_ID,
    normalizeId: normalizeId,
    register: register,
    has: has,
    get: resolve,
    list: list,
    current: current,
    currentId: currentId,
    apply: apply
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
