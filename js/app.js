/*!
 * 树下 · app.js
 * Copyright (C) 2026 树下 contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 *
 * UI, routing and local-only interactions. No network requests.
 */
(function () {
  'use strict';

  var appEl = document.getElementById('app');
  var modalRoot = document.getElementById('modal-root');
  var toastEl = document.getElementById('toast');
  var Core = window.ShuxiaCore;
  var Store = window.ShuxiaStore;
  var Art = window.ShuxiaArt;
  var Themes = window.ShuxiaThemes;
  var ThemeLoader = window.ShuxiaThemeLoader;
  var Scene = window.ShuxiaScene;
  var Stages = window.ShuxiaStages;
  var Decor = window.ShuxiaDecor;

  if (!Core || !Store || !Art || !Themes || !ThemeLoader || !Scene || !Stages || !Decor) {
    if (appEl) appEl.innerHTML = '<section class="view-error glass"><h1>脚本没有完整加载</h1><p>请刷新页面；如果仍然失败，请确认所有 js 与 vendor 文件都已随站点一起部署。</p></section>';
    return;
  }

  // ---------------------------------------------------------------------------
  // Tiny helpers
  // ---------------------------------------------------------------------------
  function esc(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (ch) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
    });
  }
  function errMsg(error) {
    return (error && error.message) ? error.message : '出了点问题，请再试一次。';
  }
  function toast(message, isError) {
    if (!toastEl) return;
    toastEl.textContent = message;
    toastEl.className = 'toast show' + (isError ? ' error' : '');
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(function () { toastEl.className = 'toast'; }, 3200);
  }
  var toastTimer = 0;
  var ticker = null;
  var routeSeq = 0;
  var posters = new Map();
  var pendingConfirm = null;
  var pendingImport = null;
  var lastModalFocus = null;
  var activeCardPackId = '';
  var activeCardEditor = null;
  var pendingDeepImport = null;
  var decorModeTreeId = '';
  var decorDrag = null;

  function parseRoute() {
    var raw = String(location.hash || '').replace(/^#\/?/, '');
    var parts = raw.split('/');
    if (!raw) return { name: 'home' };
    if (parts[0] === 'tree' && parts[1]) return { name: 'tree', id: decodeURIComponent(parts[1]) };
    if (parts[0] === 'invite' && parts[1]) return { name: 'invite', token: parts[1] };
    if (parts[0] === 'compose' && parts[1]) return { name: 'compose', token: parts[1] };
    if (parts[0] === 'write') return { name: 'write', id: parts[1] ? decodeURIComponent(parts[1]) : null };
    if (parts[0] === 'result' && parts[1]) return { name: 'result', id: decodeURIComponent(parts[1]) };
    if (parts[0] === 'import' && parts[1]) return { name: 'import', field: decodeURIComponent(parts.slice(1).join('/')) };
    if (parts[0] === 'outbox') return { name: 'outbox' };
    return { name: 'notfound' };
  }
  function navigate(hash) {
    if (location.hash === hash) renderRoute();
    else location.hash = hash;
  }
  function siteUrl() {
    try { return new URL('./', location.href).href; }
    catch (e) { return location.origin + location.pathname; }
  }
  function inviteUrl(token) { return siteUrl() + '#/invite/' + token; }
  function importDeepLink(field) { return siteUrl() + '#/import/' + encodeURIComponent(field); }
  function fieldFromScanText(text) {
    var raw = String(text || '').trim();
    var mark = '#/import/';
    if (raw.indexOf(mark) !== -1) {
      raw = raw.slice(raw.indexOf(mark) + mark.length);
      try { raw = decodeURIComponent(raw); } catch (e) { /* keep raw */ }
    }
    var m = raw.match(/XT1\.[A-Za-z0-9_-]+/);
    if (m) return m[0];
    return raw;
  }
  function iconSvg(name, className) {
    var icons = {
      tree: '<path d="M12 2 15 7h-2l3.5 6H14l3 6h-4v3h-2v-3H7l3-6H7.5L11 7H9l3-5z" fill="currentColor"/>',
      lantern: '<path d="M9 3h6" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/><path d="M10 6h4" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/><path d="M8 10c0-1.7 1.8-3 4-3s4 1.3 4 3v5c0 1.7-1.8 3-4 3s-4-1.3-4-3v-5Z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/><path d="M12 7v11M9.6 9.3c1.5.5 3.3.5 4.8 0M9.6 15.7c1.5-.5 3.3-.5 4.8 0M12 18v3" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round"/>',
      flower: '<path d="M12 12c-1.2-2.8-.9-5.4 0-7.5 1 2.1 1.2 4.7 0 7.5zm0 0c2.8-1.2 5.4-.9 7.5 0-2.1 1-4.7 1.2-7.5 0zm0 0c2.8 1.2 4.9 3 6 5-2.6-.4-4.8-1.8-6-5zm0 0c1.2 2.8.9 5.4 0 7.5-1-2.1-1.2-4.7 0-7.5zm0 0c-2.8 1.2-5.4.9-7.5 0 2.1-1 4.7-1.2 7.5 0zm0 0c-2.8-1.2-4.9-3-6-5 2.6.4 4.8 1.8 6 5z" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/><circle cx="12" cy="12" r="1.7" fill="currentColor"/>',
      leaf: '<path d="M19.5 4.5C11 4 5 7.8 5 14.2c0 2.4 1.6 4.3 4 4.3 6.2 0 10.2-6.2 10.5-14z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/><path d="M5.5 18.5C8.8 13.7 12.6 10.3 17 7.5" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/>',
      book: '<path d="M4 5.5c2.6-.8 5.3-.3 8 1.3 2.7-1.6 5.4-2.1 8-1.3v12c-2.6-.8-5.3-.3-8 1.3-2.7-1.6-5.4-2.1-8-1.3v-12Z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/><path d="M12 6.8v12" fill="none" stroke="currentColor" stroke-width="1.5"/>',
      letter: '<rect x="3" y="5" width="18" height="14" rx="2" fill="none" stroke="currentColor" stroke-width="1.7"/><path d="m4 7 8 6 8-6" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/>',
      decor: '<path d="M4 20l4.2-1 10.6-10.6-3.2-3.2L5 15.8 4 20Z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/><path d="M13.8 7l3.2 3.2M5 15.8l3.2 3.2M15.5 4.5l1 2 2 1-2 1-1 2-1-2-2-1 2-1 1-2Z" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/>'
    };
    var body = icons[name] || '';
    return body ? '<svg class="' + esc(className || 'btn-icon') + '" data-icon="' + esc(name) + '" viewBox="0 0 24 24" aria-hidden="true">' + body + '</svg>' : '';
  }
  function brandMarkSvg(name) {
    var marks = {
      tree: '<path d="M20 4l7 11h-4l6 10h-5l7 11H9l7-11h-5l6-10h-4L20 4z" fill="#e7c88f"/><rect x="18" y="36" width="4" height="4" rx="1" fill="#8fbf9f"/>',
      lantern: '<path d="M20 4v6" fill="none" stroke="#f2c47b" stroke-width="1.8" stroke-linecap="round"/><rect x="14" y="9" width="12" height="3" rx="1" fill="#f2c47b"/><ellipse cx="20" cy="23" rx="10" ry="11" fill="#d06555"/><ellipse cx="20" cy="23" rx="6.5" ry="8" fill="#ffcf8a" opacity="0.9"/><path d="M20 16l2.2 4.4 4.8.6-3.5 3.2 1 4.8-4.5-2.6-4.5 2.6 1-4.8-3.5-3.2 4.8-.6z" fill="#fff3d2"/><rect x="15" y="34" width="10" height="2.6" rx="1" fill="#f2c47b"/><path d="M18 37v2.6M22 37v2.6" fill="none" stroke="#f2c47b" stroke-width="1.4" stroke-linecap="round"/>',
      flower: '<g transform="translate(20 22)"><g fill="#e8a4ad" stroke="#b86f78" stroke-width="1"><ellipse cx="0" cy="-9" rx="5" ry="8"/><ellipse cx="8.6" cy="-2.8" rx="5" ry="8" transform="rotate(72 8.6 -2.8)"/><ellipse cx="5.3" cy="7.3" rx="5" ry="8" transform="rotate(144 5.3 7.3)"/><ellipse cx="-5.3" cy="7.3" rx="5" ry="8" transform="rotate(216 -5.3 7.3)"/><ellipse cx="-8.6" cy="-2.8" rx="5" ry="8" transform="rotate(288 -8.6 -2.8)"/></g><circle cx="0" cy="0" r="3.8" fill="#e9c27e"/></g><path d="M20 37c0-9 0-13 0-17" fill="none" stroke="#7f9b79" stroke-width="1.6"/><path d="M20 31c-4-1-6-4-6-7 4 0 6 2 6 7z" fill="#8fae8b"/>',
      leaf: '<path d="M20 38C19 25 10 10 6 12c-3 6 3 18 14 26z" fill="#c67e4f"/><path d="M14 17c3 7 6 13 6 19" fill="none" stroke="#864a33" stroke-width="1.4" stroke-linecap="round"/><path d="M35 9c-10 0-17 6-20 15 8 4 17 0 20-15z" fill="#d69652"/><path d="M20 21c5-3 9-6 12-10" fill="none" stroke="#9a5a32" stroke-width="1.2" stroke-linecap="round"/>'
    };
    return marks[name] || marks.tree;
  }
  function themeIcons(theme) {
    var t = theme || Themes.current() || Themes.get(Themes.DEFAULT_ID) || {};
    var icons = t.icons || {};
    var fallback = (t.copy && t.copy.objectIcon) || 'tree';
    return {
      mark: icons.mark || fallback,
      object: icons.object || fallback,
      favicon: icons.favicon || 'favicon.svg'
    };
  }
  function encodeHashPart(value) { return encodeURIComponent(String(value)); }
  function themeCopy(key, fallback) {
    var t = Themes.current();
    var value = t && t.copy ? t.copy[key] : null;
    return (typeof value === 'string' && value) ? value : (fallback || '');
  }
  function themeRevealAt(themeId, now) {
    var rule = Themes.defaultRevealRule ? Themes.defaultRevealRule(themeId) : null;
    return Core.defaultRevealTime(now == null ? Date.now() : now, rule);
  }
  var SITE_THEME_KEY = 'wishbox_site_theme_v1';
  function readSiteThemeSelection() {
    var themeId = Themes.DEFAULT_ID;
    var styleId = '';
    try {
      var saved = JSON.parse(window.localStorage.getItem(SITE_THEME_KEY) || 'null');
      if (saved && typeof saved === 'object') {
        themeId = Themes.normalizeId(saved.themeId);
        styleId = typeof saved.styleId === 'string' ? saved.styleId : '';
      }
    } catch (e) { /* storage unavailable: fall back to default */ }
    return { themeId: themeId, styleId: styleId };
  }
  async function ensureSiteTheme() {
    var raw = readSiteThemeSelection();
    var resolved = await ThemeLoader.ensureTheme(raw.themeId, raw.styleId);
    return Themes.apply(resolved.themeId, resolved.styleId);
  }
  function getSiteThemeSelection() {
    return readSiteThemeSelection();
  }
  function saveSiteThemeSelection(themeId, styleId) {
    try {
      var theme = Themes.get(themeId) || Themes.get(Themes.DEFAULT_ID);
      if (!theme) return;
      window.localStorage.setItem(SITE_THEME_KEY, JSON.stringify({
        themeId: theme.id,
        styleId: Themes.normalizeStyleId(theme.id, styleId)
      }));
    } catch (e) { /* ignore */ }
  }
  function applySiteTheme() {
    var selection = getSiteThemeSelection();
    return Themes.apply(selection.themeId, selection.styleId);
  }
  function themeGalleryHtml(selectedThemeId, selectedStyleId, action, treeId) {
    var cards = [];
    Themes.list().forEach(function (themeSummary) {
      themeSummary.styles.forEach(function (styleSummary) {
        var theme = Themes.get(themeSummary.id, styleSummary.id);
        if (!theme) return;
        var copy = theme.copy || {};
        var bg = theme.background && theme.background.css ? theme.background.css : '';
        var isCurrent = theme.id === selectedThemeId && theme.styleId === selectedStyleId;
        var attrs = ' data-action="' + esc(action) + '" data-theme-id="' + esc(theme.id) + '" data-style-id="' + esc(theme.styleId) + '"';
        if (treeId) attrs += ' data-tree-id="' + esc(treeId) + '"';
        cards.push(
          '<button type="button" class="theme-gallery-card' + (isCurrent ? ' is-current' : '') + '"' + attrs + ' aria-pressed="' + (isCurrent ? 'true' : 'false') + '">' +
            '<span class="theme-gallery-preview">' +
              (bg ? '<span class="theme-gallery-bg" style="background:' + esc(bg) + '"></span>' : '') +
              '<span class="theme-gallery-stage" aria-hidden="true">' + renderStage(null, theme) + '</span>' +
              '<span class="theme-gallery-badge">' + (isCurrent ? '使用中' : '') + '</span>' +
            '</span>' +
            '<span class="theme-gallery-copy">' +
              '<span class="theme-gallery-eyebrow">' + esc(theme.name) + '</span>' +
              '<span class="theme-gallery-name">' + esc(copy.brand || theme.name) + ' · ' + esc(theme.styleName || '默认样式') + '</span>' +
              '<span class="theme-gallery-desc">' + esc(theme.styleDescription || copy.homeLead || '') + '</span>' +
            '</span>' +
          '</button>'
        );
      });
    });
    return '<div class="theme-gallery" role="group" aria-label="可选择的主题">' + cards.join('') + '</div>';
  }
  function themeForRecord(rec) {
    return Themes.get(rec && rec.themeId, rec && rec.styleId) || Themes.get(Themes.DEFAULT_ID);
  }
  function themeWords() {
    var theme = Themes.current() || Themes.get(Themes.DEFAULT_ID) || {};
    var cp = theme.copy || {};
    var object = cp.objectWord || '树';
    return {
      brand: cp.brand || '树下',
      owner: cp.ownerWord || '树主',
      object: object,
      letter: cp.letterNoun || '信',
      source: cp.sourceWord || '树号',
      create: cp.createLabel || '种下这棵树',
      busy: cp.createBusyLabel || '正在种树…',
      rest: cp.createDoneLabel || '种下这棵树',
      created: cp.createToast || '树种好了。请尽快备份密钥。',
      entry: cp.entryLabel || object,
      hang: cp.hangPhrase || ('挂到' + (object === '灯河' ? '灯阵' : '树上')),
      hangButton: cp.hangButton || '挂到树上'
    };
  }
  function applyChrome(theme) {
    theme = theme || Themes.current() || Themes.get(Themes.DEFAULT_ID);
    if (!theme) return;
    var copy = theme.copy || {};
    var brand = copy.brand || '树下';
    var brandEn = copy.brandEn || 'SHUXIA';
    var objectWord = copy.objectWord || '树';
    var ownerWord = copy.ownerWord || '树主';
    var brandCn = document.querySelector('.brand-cn');
    var brandEnEl = document.querySelector('.brand-en');
    if (brandCn) brandCn.textContent = brand;
    if (brandEnEl) brandEnEl.textContent = brandEn;
    var icons = themeIcons(theme);
    var brandMark = document.getElementById('brand-mark');
    if (brandMark) {
      brandMark.innerHTML = brandMarkSvg(icons.mark);
      brandMark.setAttribute('data-icon', icons.mark);
    }
    var favicon = document.getElementById('site-favicon');
    if (favicon) favicon.setAttribute('href', icons.favicon);
    var brandLink = document.querySelector('.brand');
    if (brandLink) brandLink.setAttribute('aria-label', brand + ' · 回到我的' + objectWord);
    var homeNav = document.querySelector('.site-nav a[href="#/"]');
    if (homeNav) homeNav.textContent = '我的' + objectWord;
    var footer = document.querySelector('.footer-inner span');
    if (footer) footer.textContent = brand + ' · ' + (copy.footerTagline || '本地优先的冬日信笺');
    var metaDesc = document.querySelector('meta[name="description"]');
    if (metaDesc) metaDesc.setAttribute('content', brand + '：' + (copy.homeLead || '一棵只属于你的树。朋友把祝福写进加密的贺卡，只有你能在浏览器里拆开。'));
    var noscript = document.querySelector('.noscript');
    if (noscript) noscript.textContent = '《' + brand + '》需要 JavaScript 才能在你的浏览器里加密和保存信件。';
    document.documentElement.style.setProperty('--brand', brand);
    document.documentElement.style.setProperty('--owner-word', ownerWord);
  }


  async function copyText(text) {
    text = String(text);
    if (navigator.clipboard && window.isSecureContext) {
      try { await navigator.clipboard.writeText(text); return; } catch (e) { /* fall through */ }
    }
    var ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.top = '0';
    ta.style.left = '-9999px';
    document.body.appendChild(ta);
    ta.select();
    var ok = false;
    try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
    ta.remove();
    if (!ok) throw new Error('复制失败，请手动选中文字后复制。');
  }
  function downloadBlob(blob, filename) {
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url; a.download = filename; a.rel = 'noopener';
    document.body.appendChild(a); a.click(); a.remove();
    window.setTimeout(function () { URL.revokeObjectURL(url); }, 1500);
  }
  function canvasBlob(canvas) {
    return new Promise(function (resolve, reject) {
      try {
        canvas.toBlob(function (blob) {
          if (blob) resolve(blob);
          else reject(new Error('图片生成失败。'));
        }, 'image/png');
      } catch (e) { reject(e); }
    });
  }
  function inChatWebview() {
    return /MicroMessenger|QQ\/|Weibo/i.test(String(navigator.userAgent || ''));
  }
  function showLongPressImage(blob, filename, title) {
    var url = URL.createObjectURL(blob);
    openModal(
      modalHead(title || '长按保存图片', '保存') +
      '<div class="longpress-box">' +
        '<p class="modal-note">当前是在聊天软件的浏览器里，可能无法直接下载。请<strong>长按下面的图片</strong>，选择「保存图片」或「发送给朋友」；不要点返回，否则图片会丢失。</p>' +
        '<img class="longpress-image" src="' + url + '" alt="待保存的图片">' +
        '<div class="button-row"><a class="btn btn-ghost btn-small" href="' + url + '" download="' + esc(filename) + '">仍然尝试下载</a>' +
        '<button class="btn btn-text btn-small" type="button" data-action="close-modal">保存好了</button></div>' +
      '</div>');
    window.setTimeout(function () { URL.revokeObjectURL(url); }, 60000);
  }
  async function downloadCanvas(canvas, filename) {
    var blob = await canvasBlob(canvas);
    if (inChatWebview()) {
      showLongPressImage(blob, filename, '长按保存贺卡图片');
      return false;
    }
    downloadBlob(blob, filename);
    return true;
  }
  async function shareCanvas(canvas, filename, text) {
    try {
      if (typeof navigator.share !== 'function') throw new Error('这个浏览器不支持直接分享，请长按或保存图片后发送。');
      var blob = await canvasBlob(canvas);
      var file = new File([blob], filename, { type: 'image/png' });
      if (typeof navigator.canShare === 'function' && !navigator.canShare({ files: [file] })) {
        throw new Error('这个浏览器不支持分享图片，请保存图片后发送。');
      }
      var shareBrand = themeCopy('brand', '树下');
      var shareOwner = themeCopy('ownerWord', '树主');
      await navigator.share({ files: [file], title: shareBrand + ' · 一封冬日来信', text: text || ('一封来自' + shareBrand + '的信，请交给' + shareOwner + '。') });
    } catch (e) {
      if (e && e.name === 'AbortError') return;
      toast(errMsg(e), true);
    }
  }
  async function readFileText(file) {
    if (file && typeof file.text === 'function') return file.text();
    return new Promise(function (resolve, reject) {
      var reader = new FileReader();
      reader.onload = function () { resolve(String(reader.result || '')); };
      reader.onerror = function () { reject(new Error('文件读不出来。')); };
      reader.readAsText(file);
    });
  }
  function formatExcerpt(text, limit) {
    var chars = Array.from(String(text || ''));
    return chars.length > limit ? chars.slice(0, limit).join('') + '…' : chars.join('');
  }
  function validateOwnerName(value) {
    var name = Core.normalizeName(value);
    if (!name) throw new Error('请先写下' + themeCopy('ownerWord', '树主') + '的名字。');
    if (Core.codePointCount(name) > Core.MAX_NAME_CHARS || Core.utf8Length(name) > Core.MAX_NAME_BYTES) {
      throw new Error('名字最多 ' + Core.MAX_NAME_CHARS + ' 个字符（' + Core.MAX_NAME_BYTES + ' 字节）。');
    }
    return name;
  }
  function formatCountdown(revealAt, now) {
    var diff = Number(revealAt) - (now == null ? Date.now() : now);
    if (!isFinite(diff)) return '—';
    if (diff <= 0) return '已经可以拆开';
    var total = Math.floor(diff / 1000);
    var days = Math.floor(total / 86400);
    var hours = Math.floor((total % 86400) / 3600);
    var minutes = Math.floor((total % 3600) / 60);
    var seconds = total % 60;
    function pad(n) { return String(n).padStart(2, '0'); }
    return (days > 0 ? days + ' 天 ' : '') + pad(hours) + ':' + pad(minutes) + ':' + pad(seconds);
  }
  function countdownHtml(revealAt) {
    return '<div class="countdown-card"><span class="countdown-label">拆封倒计时 · 本机时间</span>' +
      '<span class="countdown-value" data-countdown="' + esc(revealAt) + '">' + esc(formatCountdown(revealAt)) + '</span>' +
      '<span class="countdown-note">拆封时刻按本机时间计算，不联网校时；到点前不会显示信的内容。</span></div>';
  }
  function stopTicker() {
    if (ticker) { window.clearInterval(ticker); ticker = null; }
  }
  function startTicker(revealAt, onReveal) {
    stopTicker();
    var fired = false;
    function tick() {
      var now = Date.now();
      var nodes = document.querySelectorAll('[data-countdown]');
      for (var i = 0; i < nodes.length; i++) {
        var ts = Number(nodes[i].getAttribute('data-countdown'));
        nodes[i].textContent = formatCountdown(ts, now);
      }
      if (revealAt && !fired && now >= revealAt) {
        if (onReveal && modalRoot.hidden) {
          fired = true;
          onReveal();
        }
      }
    }
    tick();
    ticker = window.setInterval(tick, 1000);
  }
  function loadingHtml() {
    return '<div class="view view-loading"><span class="spinner"></span>正在翻开这一页……</div>';
  }
  function errorView(title, message) {
    var w = themeWords();
    return '<section class="view view-error glass"><p class="eyebrow">' + esc(w.brand) + '</p><h1>' + esc(title) + '</h1>' +
      '<p>' + esc(message) + '</p><div class="button-row" style="justify-content:center"><a class="btn btn-ghost" href="#/">回到我的' + esc(w.object) + '</a></div></section>';
  }
  function miniObjectSvg(name) {
    return iconSvg(name, 'mini-tree');
  }

  // ---------------------------------------------------------------------------
  // Stage rendering helpers (implementations live in js/styles/<theme>/)
  // ---------------------------------------------------------------------------
  function themeOrnaments(theme) {
    theme = theme || Themes.current();
    var allowed = (theme.ornaments || []).filter(Core.isOrnament);
    return allowed.length ? allowed : Core.ORNAMENT_IDS.slice();
  }
  function ornSvg(id, cls, theme) {
    var allowed = themeOrnaments(theme);
    if (allowed.indexOf(id) === -1) id = allowed[0] || 'ball';
    if (!Core.isOrnament(id)) id = 'ball';
    return '<svg' + (cls ? ' class="' + esc(cls) + '"' : '') + ' viewBox="0 0 40 40" aria-hidden="true"><use href="#orn-' + id + '"></use></svg>';
  }
  function renderStage(items, theme, options) {
    theme = theme || Themes.current();
    return Stages.render(items, theme, options || {});
  }

  // ---------------------------------------------------------------------------
  // 布置模式：树主在本机安排挂饰的位置（不改信、密钥或拆封时间）
  // ---------------------------------------------------------------------------
  function decorPanelHtml(tree, theme, layout) {
    var cp = (theme && theme.copy) || {};
    var objectWord = cp.objectWord || '树';
    var w = themeWords();
    var allowed = themeOrnaments(theme);
    var extras = layout.extras || [];
    var positionedCount = Object.keys(layout.positions || {}).length;
    var palette = allowed.map(function (kind) {
      return '<button class="decor-chip" type="button" data-action="add-deco" data-tree-id="' + esc(tree.id) + '" data-kind="' + esc(kind) + '">' +
        ornSvg(kind, '', theme) + esc(Core.ornamentLabel(kind)) + '</button>';
    }).join('');
    var rows = extras.map(function (extra) {
      var label = Core.ornamentLabel(extra.kind);
      return '<li class="decor-extra-row">' + ornSvg(extra.kind, '', theme) + '<span>' + esc(label) + '</span>' +
        '<button class="decor-remove" type="button" aria-label="收走这枚' + esc(label) + '" data-action="remove-deco" data-tree-id="' + esc(tree.id) + '" data-deco-id="' + esc(extra.id) + '">×</button></li>';
    }).join('');
    if (!rows) {
      rows = '<li class="decor-empty">还没有自己放的挂饰。点上面的挂饰，它会出现在舞台上，再拖到喜欢的位置。</li>';
    }
    var hasAny = Decor.hasLayout(layout);
    return '<section class="panel glass decor-panel" aria-label="布置模式">' +
      '<p class="eyebrow">布置模式 · 只在这台设备上</p>' +
      '<h2>把' + esc(objectWord) + '摆成你的样子</h2>' +
      '<p class="decor-lead">直接拖动舞台上的挂饰换位置，松手即保存。' + esc(w.letter) + '、密钥和拆封时间都不会动。</p>' +
      '<div class="decor-block"><span class="decor-sub">自己加挂饰 · ' + extras.length + ' / ' + Decor.MAX_EXTRAS + '</span>' +
        '<div class="decor-palette">' + palette + '</div></div>' +
      '<div class="decor-block"><span class="decor-sub">你放的挂饰</span><ul class="decor-extras">' + rows + '</ul></div>' +
      '<div class="decor-block"><span class="decor-sub">整理</span><div class="decor-actions">' +
        '<button class="btn btn-primary btn-small" type="button" data-action="exit-decorate">布置好了</button>' +
        (positionedCount ? '<button class="btn btn-ghost btn-small" type="button" data-action="auto-decor-positions" data-tree-id="' + esc(tree.id) + '">挂饰回到自动位置</button>' : '') +
        (extras.length ? '<button class="btn btn-text btn-small" type="button" data-action="clear-decor-extras" data-tree-id="' + esc(tree.id) + '">收走自己加的挂饰</button>' : '') +
        (hasAny ? '<button class="btn btn-text btn-small danger" type="button" data-action="reset-deco" data-tree-id="' + esc(tree.id) + '">恢复默认布置</button>' : '') +
      '</div></div>' +
      '<p class="hint">换主题时，每个主题的布置分开保存；切回来还在。' + esc(w.letter) + '和密钥不会因为布置而改变。</p>' +
      '</section>';
  }

  async function saveDecorDrag(drag) {
    var tree = await Store.getTree(drag.treeId);
    if (!tree) { toast('找不到这棵树。', true); return; }
    if (drag.kind === 'message') Decor.setPosition(tree, drag.theme, drag.id, drag.x, drag.y);
    else Decor.moveExtra(tree, drag.theme, drag.id, drag.x, drag.y);
    await Store.putTree(tree);
    if (decorModeTreeId !== drag.treeId) return;
    if (decorDrag) return;
    renderRoute({ keepScroll: true });
  }
  function onDecorPointerDown(e) {
    if (!decorModeTreeId) return;
    if (e.button !== undefined && e.button !== 0) return;
    if (modalRoot && !modalRoot.hidden) return;
    var panel = appEl.querySelector('.tree-panel.is-decorating');
    if (!panel) return;
    var hit = e.target.closest ? e.target.closest('[data-message-id], [data-deco-id]') : null;
    if (!hit || !panel.contains(hit)) return;
    var stage = hit.closest('.tree-stage, .lantern-field, .birthday-field');
    if (!stage) return;
    var rect = stage.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    var ox = parseFloat(hit.style.getPropertyValue('--x'));
    var oy = parseFloat(hit.style.getPropertyValue('--y'));
    if (!isFinite(ox) || !isFinite(oy)) return;
    var isMessage = hit.hasAttribute('data-message-id');
    decorDrag = {
      el: hit, treeId: decorModeTreeId, kind: isMessage ? 'message' : 'extra',
      id: isMessage ? hit.getAttribute('data-message-id') : hit.getAttribute('data-deco-id'),
      theme: Themes.current(), rect: rect, pointerId: e.pointerId,
      startX: e.clientX, startY: e.clientY, originX: ox, originY: oy, x: ox, y: oy, moved: false
    };
    hit.classList.add('is-dragging');
    try { hit.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    e.preventDefault();
  }
  function onDecorPointerMove(e) {
    var drag = decorDrag;
    if (!drag) return;
    if (drag.pointerId !== undefined && e.pointerId !== undefined && e.pointerId !== drag.pointerId) return;
    var dx = (e.clientX - drag.startX) / drag.rect.width * 100;
    var dy = (e.clientY - drag.startY) / drag.rect.height * 100;
    if (!drag.moved && Math.abs(dx) < 0.25 && Math.abs(dy) < 0.25) return;
    drag.moved = true;
    var box = Decor.bounds(drag.theme);
    var nx = Math.max(box.minX, Math.min(box.maxX, drag.originX + dx));
    var ny = Math.max(box.minY, Math.min(box.maxY, drag.originY + dy));
    drag.x = Math.round(nx * 10) / 10;
    drag.y = Math.round(ny * 10) / 10;
    drag.el.style.setProperty('--x', drag.x.toFixed(2) + '%');
    drag.el.style.setProperty('--y', drag.y.toFixed(2) + '%');
    e.preventDefault();
  }
  function onDecorPointerUp(e) {
    var drag = decorDrag;
    if (!drag) return;
    if (drag.pointerId !== undefined && e.pointerId !== undefined && e.pointerId !== drag.pointerId) return;
    decorDrag = null;
    drag.el.classList.remove('is-dragging');
    try { if (drag.el.releasePointerCapture) drag.el.releasePointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    if (!drag.moved) return;
    saveDecorDrag(drag).catch(function (err) {
      toast(errMsg(err), true);
      renderRoute({ keepScroll: true });
    });
  }
  function onDecorPointerCancel() {
    var drag = decorDrag;
    if (!drag) return;
    decorDrag = null;
    drag.el.classList.remove('is-dragging');
    drag.el.style.setProperty('--x', drag.originX.toFixed(2) + '%');
    drag.el.style.setProperty('--y', drag.originY.toFixed(2) + '%');
  }

  // ---------------------------------------------------------------------------
  // Modal management
  // ---------------------------------------------------------------------------
  function modalHead(title, eyebrow) {
    return '<div class="modal-head"><div><p class="eyebrow">' + esc(eyebrow || themeWords().brand) + '</p><h2>' + esc(title) + '</h2></div>' +
      '<button class="modal-close" type="button" data-action="close-modal" aria-label="关闭">×</button></div>';
  }
  function openModal(html, opts) {
    opts = opts || {};
    if (modalRoot.hidden) lastModalFocus = document.activeElement;
    modalRoot.innerHTML = '<div class="modal-backdrop" data-action="close-modal"></div>' +
      '<div class="modal-panel' + (opts.wide ? ' modal-wide' : '') + '" role="dialog" aria-modal="true" tabindex="-1">' + html + '</div>';
    modalRoot.hidden = false;
    document.body.classList.add('modal-open');
    var focusEl = modalRoot.querySelector('.modal-close') || modalRoot.querySelector('.modal-panel');
    if (focusEl) { try { focusEl.focus({ preventScroll: true }); } catch (e) { focusEl.focus(); } }
  }
  function closeModal(skipFocus) {
    if (modalRoot.hidden) return;
    modalRoot.hidden = true;
    modalRoot.innerHTML = '';
    document.body.classList.remove('modal-open');
    pendingConfirm = null;
    if (!skipFocus && lastModalFocus && document.contains(lastModalFocus) && typeof lastModalFocus.focus === 'function') {
      try { lastModalFocus.focus({ preventScroll: true }); } catch (e) { /* ignore */ }
    }
    lastModalFocus = null;
  }
  function openConfirm(options) {
    pendingConfirm = options.onConfirm;
    openModal(modalHead(options.title || '请确认', '请确认') +
      '<p class="lead-small">' + esc(options.message) + '</p>' +
      '<div class="button-row"><button class="btn ' + (options.danger ? 'btn-ghost danger' : 'btn-primary') + '" type="button" data-action="confirm-yes">' + esc(options.confirmText || '确定') + '</button>' +
      '<button class="btn btn-text" type="button" data-action="close-modal">取消</button></div>');
  }

  // ---------------------------------------------------------------------------
  // Snow
  // ---------------------------------------------------------------------------
  function snowConfig() {
    var theme = Themes.current() || {};
    var s = theme.snow || {};
    var colors = Array.isArray(s.colors) && s.colors.length ? s.colors : ['#eef3e8', '#f0dfbd'];
    return {
      enabled: s.enabled !== false,
      colors: colors,
      density: Number(s.densityScale) > 0 ? Number(s.densityScale) : 1,
      speed: Number(s.speedScale) > 0 ? Number(s.speedScale) : 1
    };
  }
  function initSnow() {
    var canvas = document.getElementById('snow');
    if (!canvas || !canvas.getContext) return;
    var ctx = canvas.getContext('2d');
    if (!ctx) return;
    var reduceQuery = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
    var w = 0, h = 0, flakes = [], raf = 0, lastTime = 0, time = 0, resizeRaf = 0;
    var cfg = snowConfig();

    // 预渲染一朵柔和的大雪花，近景飘雪用径向渐变保持轻盈，不逐帧做 blur。
    var softSprite = document.createElement('canvas');
    softSprite.width = 64; softSprite.height = 64;
    var sctx = softSprite.getContext('2d');
    if (sctx) {
      var grad = sctx.createRadialGradient(32, 32, 0, 32, 32, 32);
      grad.addColorStop(0, 'rgba(255, 252, 242, 0.95)');
      grad.addColorStop(0.3, 'rgba(248, 245, 232, 0.58)');
      grad.addColorStop(0.65, 'rgba(231, 236, 224, 0.16)');
      grad.addColorStop(1, 'rgba(231, 236, 224, 0)');
      sctx.fillStyle = grad;
      sctx.fillRect(0, 0, 64, 64);
    }

    function flake(layer, initial) {
      var f = { layer: layer, phase: Math.random() * Math.PI * 2, color: Math.random() < 0.22 ? cfg.colors[1 % cfg.colors.length] : cfg.colors[0] };
      if (layer === 0) {
        f.r = 0.55 + Math.random() * 0.8;
        f.speed = (13 + Math.random() * 20) * cfg.speed;
        f.sway = 5 + Math.random() * 10;
        f.alpha = 0.16 + Math.random() * 0.28;
      } else if (layer === 1) {
        f.r = 1.25 + Math.random() * 1.35;
        f.speed = (26 + Math.random() * 24) * cfg.speed;
        f.sway = 9 + Math.random() * 16;
        f.alpha = 0.28 + Math.random() * 0.32;
      } else {
        f.r = 2.5 + Math.random() * 2.4;
        f.speed = (42 + Math.random() * 34) * cfg.speed;
        f.sway = 14 + Math.random() * 20;
        f.alpha = 0.12 + Math.random() * 0.18;
      }
      f.swayFreq = 0.35 + Math.random() * 0.65;
      f.twinkle = 0.5 + Math.random() * 1.4;
      f.drift = Math.random() * 10 - 5;
      f.x = Math.random() * w;
      f.y = initial ? Math.random() * h : -12 - Math.random() * 40;
      return f;
    }

    function populate() {
      var area = w * h;
      var counts = [
        Math.min(128, Math.max(44, Math.round(area / 14000))),
        Math.min(34, Math.max(11, Math.round(area / 42000))),
        Math.min(10, Math.max(3, Math.round(area / 185000)))
      ];
      flakes = [];
      if (!cfg.enabled) return;
      for (var layer = 0; layer < counts.length; layer++) {
        var count = Math.round(counts[layer] * cfg.density);
        count = Math.max(layer === 2 ? 1 : 4, Math.min(counts[layer] * 2, count));
        for (var i = 0; i < count; i++) flakes.push(flake(layer, true));
      }
      // 让大气泡更可能出现在画面四周，不挡住中间内容。
      flakes.sort(function (a, b) { return a.layer - b.layer; });
    }

    function resize() {
      var dpr = Math.min(2, window.devicePixelRatio || 1);
      w = window.innerWidth; h = window.innerHeight;
      canvas.width = Math.floor(w * dpr); canvas.height = Math.floor(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      populate();
      draw();
    }

    function step(dt) {
      for (var i = 0; i < flakes.length; i++) {
        var f = flakes[i];
        f.y += f.speed * dt;
        f.x += (f.drift + Math.sin(time * f.swayFreq + f.phase) * f.sway) * dt;
        var margin = 10 + f.r * 3;
        if (f.y > h + margin) {
          f.y = -margin;
          f.x = Math.random() * w;
        }
        if (f.x < -margin) f.x = w + margin;
        else if (f.x > w + margin) f.x = -margin;
      }
    }

    function draw() {
      if (!w || !h) return;
      ctx.clearRect(0, 0, w, h);
      for (var i = 0; i < flakes.length; i++) {
        var f = flakes[i];
        var twinkle = 0.82 + 0.18 * Math.sin(time * f.twinkle + f.phase);
        ctx.globalAlpha = f.alpha * twinkle;
        if (f.layer === 2 && sctx) {
          var size = f.r * 5.2;
          ctx.drawImage(softSprite, f.x - size / 2, f.y - size / 2, size, size);
        } else {
          ctx.fillStyle = f.color;
          ctx.beginPath();
          ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
          ctx.fill();
          if (f.layer === 1) {
            // 中景雪花带一点微光，比纯圆点更像真正的雪。
            ctx.globalAlpha = f.alpha * twinkle * 0.28;
            ctx.beginPath();
            ctx.arc(f.x, f.y, f.r * 1.9, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }
      ctx.globalAlpha = 1;
    }

    function frame(now) {
      raf = 0;
      if (!cfg.enabled) { draw(); return; }
      if (reduceQuery && reduceQuery.matches) { draw(); return; }
      if (!lastTime) lastTime = now;
      var dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      time += dt;
      step(dt);
      draw();
      raf = window.requestAnimationFrame(frame);
    }

    function start() {
      if (raf || !cfg.enabled || (reduceQuery && reduceQuery.matches)) return;
      raf = window.requestAnimationFrame(frame);
    }
    function stop() {
      if (raf) { window.cancelAnimationFrame(raf); raf = 0; }
      lastTime = 0;
    }
    function scheduleResize() {
      if (resizeRaf) return;
      resizeRaf = window.requestAnimationFrame(function () { resizeRaf = 0; resize(); });
    }

    resize();
    start();
    window.addEventListener('resize', scheduleResize);
    document.documentElement.addEventListener('shuxia:themechange', function () {
      cfg = snowConfig();
      lastTime = 0;
      populate();
      draw();
      if (cfg.enabled && !document.hidden) start();
      else stop();
    });
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) stop();
      else if (cfg.enabled) { lastTime = 0; start(); }
    });
    if (reduceQuery) {
      var onMotionChange = function () {
        if (reduceQuery.matches) { stop(); draw(); }
        else if (cfg.enabled) { lastTime = 0; start(); }
      };
      if (reduceQuery.addEventListener) reduceQuery.addEventListener('change', onMotionChange);
      else if (reduceQuery.addListener) reduceQuery.addListener(onMotionChange);
    }
  }

  // ---------------------------------------------------------------------------
  // Home
  // ---------------------------------------------------------------------------
  async function routeHome(seq) {
    try { window.sessionStorage.removeItem('shuxia_invite_hint_v1'); } catch (e) { /* ignore */ }
    var theme = await ensureSiteTheme();
    if (seq !== routeSeq) return;
    applyChrome(theme);
    var cp = theme.copy || {};
    var brandLink = document.querySelector('.brand');
    if (brandLink) {
      brandLink.setAttribute('title', '选择主题');
      brandLink.setAttribute('aria-label', (cp.brand || '树下') + ' · 选择主题');
    }
    var objectWord = cp.objectWord || '树';
    var objectIcon = themeIcons(theme).object;
    var allTrees = await Store.getAllTrees();
    var trees = allTrees.filter(function (t) {
      return Themes.normalizeId(t.themeId || Themes.DEFAULT_ID) === theme.id;
    });
    var counts = await Promise.all(trees.map(function (t) { return Store.getMessages(t.id).then(function (m) { return m.length; }); }));
    if (seq !== routeSeq) return;
    document.title = cp.homeDocTitle || ((cp.brand || '树下') + ' · 把祝福挂上' + (cp.objectWord === '灯河' ? '灯火里' : '树'));
    var hasTrees = trees.length > 0;
    var primary = hasTrees
      ? '<a class="btn btn-primary btn-scene" href="#/tree/' + esc(trees[0].id) + '">' + iconSvg(objectIcon) + esc(cp.homeReturn || ('回到我的' + objectWord)) + '</a>'
      : '<button class="btn btn-primary btn-scene" type="button" data-action="open-create">' + iconSvg(objectIcon) + esc(cp.homePrimary || ('种下第一棵' + objectWord)) + '</button>';
    var secondary = hasTrees
      ? '<button class="btn btn-ghost btn-scene" type="button" data-action="open-create">' + iconSvg(objectIcon) + esc(cp.homeSecondary || ('再种一棵' + objectWord)) + '</button>'
      : '<button class="btn btn-ghost btn-scene" type="button" data-action="open-help">' + iconSvg('book') + esc(cp.homeHelp || '先看看它是怎么用的') + '</button>';
    var cards = trees.map(function (t, i) {
      return '<a class="tree-card glass" href="#/tree/' + esc(t.id) + '">' +
        '<div class="tree-card-top">' + miniObjectSvg(objectIcon) + '<span class="tree-card-name">' + esc(t.treeName) + '</span>' +
        '<span class="badge">' + counts[i] + ' 封' + esc(cp.letterNoun || '信') + '</span></div>' +
        '<p class="tree-card-owner">@' + esc(t.ownerName) + ' · ' + esc(t.sourceCode) + '</p>' +
        '<p class="tree-card-code">' + esc(cp.plantedLabel || '种于') + ' ' + esc(Core.formatLocalDateTime(t.plantedAt)) + '</p>' +
        '<p class="tree-card-countdown">' + esc(formatCountdown(t.revealAt)) + '</p></a>';
    }).join('');
    var objectUnit = cp.objectUnit || (objectWord === '灯河' ? '条' : '棵');
    var treeSection = hasTrees
      ? '<section class="section"><div class="section-head"><h2>我的' + esc(objectWord) + '</h2><span>' + trees.length + ' ' + esc(objectUnit) + '本地' + esc(objectWord) + '</span></div><div class="tree-grid">' + cards + '</div></section>'
      : '';
    var quickTrees = hasTrees
      ? '<div class="hero-trees" aria-label="我的' + esc(objectWord) + '快捷入口">' +
          '<span class="hero-trees-label">我的' + esc(objectWord) + ' · ' + trees.length + ' ' + esc(objectUnit) + '</span>' +
          trees.slice(0, 3).map(function (t, i) {
            return '<a class="hero-tree-chip" href="#/tree/' + esc(t.id) + '"><span class="chip-dot" aria-hidden="true"></span><span class="chip-name">' + esc(t.treeName) + '</span><span class="chip-count">' + counts[i] + ' 封</span></a>';
          }).join('') +
          (trees.length > 3 ? '<span class="hero-trees-more">还有 ' + (trees.length - 3) + ' ' + esc(objectUnit) + '</span>' : '') +
        '</div>'
      : '';
    var howSteps = Array.isArray(cp.howSteps) && cp.howSteps.length === 3 ? cp.howSteps : [
      ['种一棵树', '树和私钥在你的浏览器里生成，只存在这台设备上。'],
      ['把邀请发给朋友', '朋友打开链接或扫海报，写下一封寄给你的信，并封进一张贺卡。'],
      ['把信挂回树上', '朋友把生成的贺卡或密文字段发给你；你上传图片或粘贴字段，信就会出现在树上。']
    ];
    var howHtml = howSteps.map(function (step, idx) {
      return '<article class="how-step glass"><span class="step-num">0' + (idx + 1) + '</span><h3>' + esc(step[0]) + '</h3><p>' + esc(step[1]) + '</p></article>';
    }).join('');
    var html =
      '<div class="view">' +
        '<section class="hero hero-scene">' +
          Scene.heroDecor(theme) +
          '<div class="hero-copy">' +
            '<p class="eyebrow">' + esc(cp.eyebrow || 'SHUXIA · 树下') + '</p>' +
            '<h1>' + (cp.homeTitleHtml || '把祝福<br>挂在树上。') + '</h1>' +
            '<p class="lead">' + esc(cp.homeLead || '种一棵只属于你的圣诞树。朋友写下的每一个字，会被封进一张可以寄出的贺卡，再由你亲手挂上枝头。') + '</p>' +
            '<div class="hero-actions">' + primary + secondary + '<a class="btn btn-ghost btn-scene" href="#/write">' + iconSvg('letter') + esc(cp.homeWrite || '写一封') + '</a></div>' +
            quickTrees +
            '<p class="hero-note">' + esc(cp.homeNote || '不用等邀请：随时可以先「写一封」，信会先存在这台设备里；拿到树主的邀请链接后再选它寄出。收到邀请也可以直接在邀请页写。') + '</p>' +
          '</div>' +
          '<div class="hero-art">' + renderStage(null, theme) + '</div>' +
        '</section>' +
        treeSection +
        '<section class="section">' +
          '<div class="section-head"><h2>' + esc(cp.howTitle || '它是怎么运作的') + '</h2><span>三个阶段</span></div>' +
          '<div class="how-grid">' + howHtml + '</div>' +
        '</section>' +
        '<section class="callout glass">' +
          '<div><h3>' + esc(cp.calloutTitle || '把《树下》分享给朋友') + '</h3><p>' + esc(cp.calloutText || '宣传海报上的二维码只编码本站地址；它由你的浏览器本地生成，不经过任何第三方，也不会写死域名。') + '</p></div>' +
          '<button class="btn btn-ghost btn-scene" type="button" data-action="open-promo">生成宣传二维码</button>' +
        '</section>' +
      '</div>';
    appEl.innerHTML = html;
    startTicker();
  }

  // ---------------------------------------------------------------------------
  // Owner tree view
  // ---------------------------------------------------------------------------
  async function routeImport(seq, fieldRaw) {
    var field = fieldFromScanText(fieldRaw);
    var trees = await Store.getAllTrees();
    if (seq !== routeSeq) return;
    var fallbackTheme = await ensureSiteTheme();
    if (seq !== routeSeq) return;
    applyChrome(fallbackTheme);
    var fw = themeWords();
    if (!trees.length) {
      document.title = '没有找到这封信的钥匙 · ' + fw.brand;
      appEl.innerHTML = errorView('没有找到这封信的钥匙', '这张二维码里的信只能用收到它的浏览器里的私钥打开。请让朋友把贺卡图片或密文字段发给' + (fw.owner || '树主') + '，在原来的浏览器里导入。');
      return;
    }
    var match = null;
    for (var i = 0; i < trees.length; i++) {
      try {
        var dec = await Core.decryptMessage({ tree: trees[i], field: field });
        match = { tree: trees[i], dec: dec };
        break;
      } catch (e) { /* try next local tree */ }
    }
    if (seq !== routeSeq) return;
    if (!match) {
      document.title = '打不开这封信 · ' + fw.brand;
      appEl.innerHTML = errorView('打不开这封信', '当前浏览器里的' + (fw.object || '树') + '没有能解开这张二维码的私钥。可能它不是发给这台设备上的' + (fw.object || '树') + '的，或者你换过浏览器、清除过站点数据。');
      return;
    }
    var existing = await Store.getMessage(match.dec.id);
    if (seq !== routeSeq) return;
    if (existing) {
      pendingDeepImport = null;
      navigate('#/tree/' + encodeURIComponent(match.tree.id));
      toast('这封信已经在这台设备上了。');
      return;
    }
    pendingDeepImport = { treeId: match.tree.id, field: field, dec: match.dec };
    navigate('#/tree/' + encodeURIComponent(match.tree.id));
  }

  async function routeTree(seq, id) {
    var tree = await Store.getTree(id);
    if (seq !== routeSeq) return;
    var resolved = await ThemeLoader.ensureTheme(tree ? tree.themeId : Themes.DEFAULT_ID, tree ? tree.styleId : '');
    if (seq !== routeSeq) return;
    var theme = Themes.apply(resolved.themeId, resolved.styleId);
    if (tree) { tree.themeId = theme.id; tree.styleId = theme.styleId; }
    applyChrome(theme);
    var cp = (theme && theme.copy) || {};
    if (!tree) {
      document.title = '找不到这条' + (cp.objectWord || '树') + ' · ' + (cp.brand || '树下');
      appEl.innerHTML = errorView('这条' + (cp.objectWord || '树') + '不在这台设备上', '可能它是在另一个浏览器或设备里种下的，或者本地的站点数据被清除过。若你有备份文件，可以从顶部的「备份」里恢复。');
      return;
    }
    var rawMessages = await Store.getMessages(id);
    var items = [];
    for (var i = 0; i < rawMessages.length; i++) {
      var rec = rawMessages[i];
      try {
        var dec = await Core.decryptMessage({ tree: tree, field: rec.field });
        items.push({
          id: rec.id, treeId: tree.id, name: dec.senderName, ornament: dec.ornament,
          text: dec.text, sentAt: dec.sentAt, receivedAt: rec.receivedAt, dec: dec
        });
      } catch (e) { /* skip unreadable local record */ }
    }
    if (seq !== routeSeq) return;
    document.title = tree.treeName + ' · ' + (cp.brand || '树下');
    var now = Date.now();
    var sealedNow = now < tree.revealAt;
    var isDecorating = decorModeTreeId === tree.id;
    var layout = Decor.layoutFor(tree, theme);
    var stageItems = items.map(function (item) {
      return { id: item.id, treeId: tree.id, name: item.name, ornament: item.ornament, sealed: sealedNow };
    });
    var letters = items.map(function (item) {
      var name = item.name || '匿名朋友';
      var excerpt = sealedNow ? '这封信还封着。到拆封时刻再来读。' : formatExcerpt(item.text, 78);
      return '<button type="button" class="letter-card glass" data-action="open-letter" data-tree-id="' + esc(tree.id) + '" data-message-id="' + esc(item.id) + '">' +
        ornSvg(item.ornament, 'letter-orn') +
        '<span class="letter-main"><strong>' + esc(name) + '</strong>' +
        '<span class="letter-time">' + (sealedNow ? '封存中' : '寄于 ' + esc(Core.formatLocalDateTime(item.sentAt))) + '</span>' +
        '<span class="' + (sealedNow ? 'letter-sealed' : 'letter-excerpt') + '">' + (sealedNow ? '这封信还封着。到拆封时刻再来读。' : esc(excerpt)) + '</span></span></button>';
    }).join('');
    var inbox = items.length
      ? '<div class="message-grid">' + letters + '</div>'
      : '<div class="empty-state"><strong>' + esc(cp.emptyTitle || '树上还空着') + '</strong>' + esc(cp.emptyHint || '把邀请发给朋友，等他们把贺卡寄回来；导入后，信就会挂上枝头。') + '</div>';
    var invalidNote = rawMessages.length > items.length
      ? '<p class="hint">有 ' + (rawMessages.length - items.length) + ' 条本地记录无法读取，已忽略。</p>' : '';
    var revealHint = items.length && sealedNow
      ? '<p class="hint">所有信都还封着。到 ' + esc(Core.formatLocalDateTime(tree.revealAt)) + ' 会自动解封；到点前不会显示正文。</p>' : '';
    var html =
      '<div class="view">' +
        '<div class="view-top tree-view-top">' +
          '<a class="back-link" href="#/">← 我的' + esc(cp.objectWord || '树') + '</a>' +
          '<div class="view-actions">' +
            '<button class="btn btn-ghost btn-small btn-scene" type="button" data-action="open-switch-theme" data-tree-id="' + esc(tree.id) + '">' + iconSvg('book') + '换主题</button>' +
            '<button class="btn btn-ghost btn-small btn-scene" type="button" data-action="open-share" data-tree-id="' + esc(tree.id) + '">' + iconSvg('letter') + '邀请朋友</button>' +
            '<button class="btn btn-ghost btn-small btn-scene" type="button" data-action="open-import" data-tree-id="' + esc(tree.id) + '">' + iconSvg('letter') + '导入回信</button>' +
            (isDecorating
              ? '<span class="decor-badge">布置中</span>'
              : '<button class="btn btn-ghost btn-small btn-scene" type="button" data-action="enter-decorate" data-tree-id="' + esc(tree.id) + '">' + iconSvg('decor') + '布置</button>') +
          '</div>' +
        '</div>' +
        '<div class="tree-layout">' +
          '<section class="tree-panel glass' + (isDecorating ? ' is-decorating' : '') + '">' + renderStage(stageItems, theme, { decor: layout }) + '<p class="tree-caption">' + esc(isDecorating ? '按住挂饰拖动，松手即保存' : (cp.stageCaption || '点击挂饰，读一封信')) + '</p></section>' +
          '<div class="tree-side">' +
            (isDecorating ? decorPanelHtml(tree, theme, layout) : '') +
            '<section class="panel glass">' +
              '<p class="eyebrow">' + esc(cp.ownerEyebrow || '你的树') + '</p>' +
              '<h1>' + esc(tree.treeName) + '</h1>' +
              '<p class="owner-line">@' + esc(tree.ownerName) + '</p>' +
              '<p class="meta">' + esc(cp.sourceWord || '来源码') + ' ' + esc(tree.sourceCode) + ' · ' + esc(cp.plantedLabel || '种于') + ' ' + esc(Core.formatLocalDateTime(tree.plantedAt)) +
                ' · 拆封 ' + esc(Core.formatLocalDateTime(tree.revealAt)) + '</p>' +
              countdownHtml(tree.revealAt) +
              '<p class="side-note">' + esc(cp.sideNote || ('邀请朋友打开链接，写下一封寄给你的信。朋友写好之后，把贺卡或密文字段发给你；你在这里导入，它就会挂到' + (cp.objectWord === '灯河' ? '灯阵' : '树上') + '。贺卡图片只显示 To、贴纸和二维码，不显示正文、发信人、时间或树名。')) + '</p>' +
              '<div class="button-col">' +
                '<button class="btn btn-primary btn-scene" type="button" data-action="open-share" data-tree-id="' + esc(tree.id) + '">' + iconSvg('letter') + esc(cp.shareTitle || ('邀请朋友来' + (cp.objectWord === '灯河' ? '点灯' : '挂祝福'))) + '</button>' +
                '<button class="btn btn-ghost btn-scene" type="button" data-action="open-import" data-tree-id="' + esc(tree.id) + '">' + iconSvg('letter') + '导入朋友的回信</button>' +
              '</div>' +
              '<p class="side-warning">密钥只保存在这台设备的浏览器里。清除站点数据、换设备或换浏览器之前，请先备份；没有备份，' + esc(cp.objectWord || '树') + '和信都找不回来。</p>' +
              '<div class="button-row">' +
                '<button class="btn btn-text btn-small" type="button" data-action="open-backup">' + esc(cp.backupLabel || ('备份这棵' + (cp.objectWord || '树'))) + '</button>' +
                '<button class="btn btn-text btn-small danger" type="button" data-action="delete-tree" data-tree-id="' + esc(tree.id) + '">' + esc(cp.deleteLabel || ('删除这棵' + (cp.objectWord || '树'))) + '</button>' +
              '</div>' +
            '</section>' +
          '</div>' +
        '</div>' +
        '<section class="inbox">' +
          '<div class="section-head"><h2>' + esc(cp.inboxTitle || '树上的信') + '</h2><span>' + items.length + ' 封</span></div>' +
          revealHint + invalidNote + inbox +
        '</section>' +
      '</div>';
    appEl.innerHTML = html;
    startTicker(tree.revealAt, tree.revealAt > now ? function () { if (seq === routeSeq) renderRoute(); } : null);
    if (pendingDeepImport && pendingDeepImport.treeId === tree.id && seq === routeSeq) {
      var deep = pendingDeepImport;
      pendingDeepImport = null;
      openImportConfirm(tree, deep.field, deep.dec);
    }
  }

  // ---------------------------------------------------------------------------
  // Invitation landing + compose
  // ---------------------------------------------------------------------------
  async function routeInvite(seq, token) {
    var invite;
    try { invite = await Core.parseInviteToken(token); }
    catch (e) { if (seq !== routeSeq) return; appEl.innerHTML = errorView('邀请链接打不开', errMsg(e) + ' 请让' + themeWords().owner + '重新发一次邀请链接或海报。'); return; }
    if (seq !== routeSeq) return;
    var ensured = await ThemeLoader.ensureTheme(invite.themeId, invite.styleId);
    if (seq !== routeSeq) return;
    var theme = Themes.apply(ensured.themeId, ensured.styleId);
    applyChrome(theme);
    var cp = (theme && theme.copy) || {};
    document.title = (cp.inviteTitlePrefix || '给 @') + invite.ownerName + (cp.inviteTitleSuffix || ' 的树') + ' · ' + (cp.brand || '树下');
    var html =
      '<div class="view">' +
        '<div class="view-top"><a class="back-link" href="#/">← ' + esc(cp.brand || '树下') + '</a><div class="view-actions">' +
          '<button class="btn btn-text btn-small" type="button" data-action="open-help">怎么用</button></div></div>' +
        '<section class="invite-stage glass invite-view">' +
          '<div class="invite-art">' + renderStage(null, theme) + '</div>' +
          '<div class="invite-copy">' +
            '<p class="eyebrow">你收到一份邀请</p>' +
            '<h1>' + esc(cp.inviteTitlePrefix || '给 @') + esc(invite.ownerName) + esc(cp.inviteTitleSuffix || ' 的树') + '</h1>' +
            '<p class="invite-tree-name">「' + esc(invite.treeName) + '」</p>' +
            '<p class="invite-desc">' + esc(cp.inviteDesc || '树上还空着。写下一份祝福，它会变成一张可以寄出的贺卡——再由你亲手寄给树主。') + '</p>' +
            '<div class="button-row invite-write-row">' +
              '<button id="invite-write" class="btn btn-primary btn-scene" type="button" data-action="start-write-from-invite" data-token="' + esc(token) + '">' + iconSvg('letter') + esc(cp.inviteCta || '写一封祝福') + '</button>' +
              '<button class="btn btn-ghost btn-scene" type="button" data-action="open-help">' + iconSvg('book') + '先看看说明</button>' +
            '</div>' +
            '<div class="source-label"><b>来源</b><span>@' + esc(invite.ownerName) + ' · ' + esc(Core.formatLocalDateTime(invite.plantedAt)) + '</span>' +
              '<span>' + esc(themeWords().source) + ' ' + esc(invite.sourceCode) + '</span></div>' +
            countdownHtml(invite.revealAt) +
            '<p class="invite-privacy">' + esc(cp.invitePrivacy || '没有账号，不用下载，也不会把你的信上传到任何服务器。写好后，把生成的贺卡或密文字段发给树主，才算挂上树。') + '</p>' +
          '</div>' +
        '</section>' +
      '</div>';
    appEl.innerHTML = html;
    startTicker(invite.revealAt, null);
  }

  // ---------------------------------------------------------------------------
  // Local writing / drafts (no invitation needed until sealing)
  // ---------------------------------------------------------------------------
  function makeLocalId(prefix) {
    var bytes = new Uint8Array(8);
    if (window.crypto && window.crypto.getRandomValues) window.crypto.getRandomValues(bytes);
    else for (var i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
    var hex = '';
    for (var j = 0; j < bytes.length; j++) hex += bytes[j].toString(16).padStart(2, '0');
    return prefix + hex;
  }

  function extractInviteToken(value) {
    var text = String(value || '').trim();
    if (!text) throw new Error('请粘贴树主发来的邀请链接。');
    var match = text.match(/#\/invite\/([A-Za-z0-9_-]+)/);
    if (match) return match[1];
    if (/^[A-Za-z0-9_-]{20,}$/.test(text)) return text;
    throw new Error('这不是有效的邀请链接。应该形如 https://…/#/invite/…。');
  }

  function sourceIdentityText(senderName, sentAt) {
    return '@' + (senderName || '匿名朋友') + ' · ' + Core.formatLocalDateTime(sentAt);
  }

  function draftOrnamentChoices(selected) {
    var allowed = themeOrnaments();
    if (allowed.indexOf(selected) === -1) selected = allowed[0] || 'ball';
    return Core.ORNAMENTS.filter(function (o) { return allowed.indexOf(o.id) !== -1; }).map(function (o) {
      var checked = selected === o.id ? ' checked' : '';
      return '<label class="orn-choice"><input type="radio" name="ornament" value="' + esc(o.id) + '"' + checked + '>' +
        '<span class="orn-choice-body">' + ornSvg(o.id) + esc(o.label) + '</span></label>';
    }).join('');
  }
  function stickerInputsHtml(selected) {
    var chosen = Art.normalizeStickers(selected).map(function (s) { return s.id; });
    return Art.STICKERS.map(function (s) {
      var checked = chosen.indexOf(s.id) >= 0 ? ' checked' : '';
      return '<label class="sticker-choice"><input type="checkbox" name="sticker" value="' + esc(s.id) + '"' + checked + '>' +
        '<span class="sticker-choice-body"><img src="' + esc(Art.stickerThumbUrl(s.id, 48)) + '" alt="" width="40" height="40">' + esc(s.label) + '</span></label>';
    }).join('');
  }
  function stickerButtonsHtml(selected, recordId) {
    var chosen = Art.normalizeStickers(selected).map(function (s) { return s.id; });
    return Art.STICKERS.map(function (s) {
      var on = chosen.indexOf(s.id) >= 0;
      return '<button class="sticker-choice' + (on ? ' is-on' : '') + '" type="button" data-action="toggle-result-sticker" data-id="' + esc(recordId) + '" data-sticker="' + esc(s.id) + '" aria-pressed="' + (on ? 'true' : 'false') + '" title="贴上一张贴纸 / 再点一下撕下">' +
        '<span class="sticker-choice-body"><img src="' + esc(Art.stickerThumbUrl(s.id, 48)) + '" alt="" width="40" height="40">' + esc(s.label) + '</span></button>';
    }).join('');
  }
  function checkedStickerIds(form) {
    var inputs = form.querySelectorAll('input[name="sticker"]:checked');
    return Array.prototype.slice.call(inputs).map(function (el) { return el.value; });
  }
  function layerKeyFor(kind, item) {
    return kind === 'deco' ? ('d:' + (item && item.uid || '')) : ('s:' + (item && item.id || ''));
  }
  function layerZFor(kind, item, index) {
    if (item && typeof item.z === 'number' && isFinite(item.z)) return item.z;
    return kind === 'deco' ? index : 1000 + index;
  }
  function stickerNodesHtml(stickers, layout) {
    var L = layout || Art.cardLayout(null);
    return Art.normalizeStickers(stickers, L.zone).map(function (s, index) {
      return '<div class="sticker-node card-node" data-layer-key="' + esc(layerKeyFor('sticker', s)) + '" data-sticker-index="' + index + '" data-sticker-id="' + esc(s.id) + '" tabindex="0" role="button" aria-label="贴纸装饰，拖动调整位置" ' +
        'style="z-index:' + layerZFor('sticker', s, index) + ';left:' + (s.x / L.W * 100).toFixed(4) + '%;top:' + (s.y / L.H * 100).toFixed(4) + '%;width:' + (s.s * 1.06 / L.W * 100).toFixed(4) + '%;transform:translate(-50%,-50%) rotate(' + s.r + 'deg)">' +
        '<img src="' + esc(Art.stickerThumbUrl(s.id, 160)) + '" alt="" draggable="false">' +
        '<span class="sticker-resize" aria-hidden="true" title="拖动缩放"></span>' +
        '<span class="sticker-rotate" aria-hidden="true" title="拖动旋转"></span>' +
        '<button class="sticker-remove" type="button" aria-label="移除贴纸" title="移除">×</button>' +
      '</div>';
    }).join('');
  }
  function decorationNodesHtml(decorations, layout) {
    var L = layout || Art.cardLayout(null);
    return (decorations || []).map(function (d, index) {
      var asset = Art.findAsset(d.pack, d.asset);
      if (!asset) return '';
      return '<div class="deco-node card-node" data-layer-key="' + esc(layerKeyFor('deco', d)) + '" data-deco-index="' + index + '" data-pack="' + esc(d.pack) + '" data-asset="' + esc(d.asset) + '" tabindex="0" role="button" aria-label="素材装饰：' + esc(asset.label) + '，拖动调整位置" ' +
        'style="z-index:' + layerZFor('deco', d, index) + ';left:' + (d.x / L.W * 100).toFixed(4) + '%;top:' + (d.y / L.H * 100).toFixed(4) + '%;width:' + (d.w / L.W * 100).toFixed(4) + '%;aspect-ratio:' + asset.w + ' / ' + asset.h + ';transform:translate(-50%,-50%) rotate(' + d.r + 'deg)">' +
        '<img src="' + esc(asset.src) + '" alt="" draggable="false">' +
        '<span class="deco-resize" aria-hidden="true" title="拖动缩放"></span>' +
        '<span class="deco-rotate" aria-hidden="true" title="拖动旋转"></span>' +
        '<button class="deco-remove" type="button" aria-label="移除素材" title="移除">×</button>' +
      '</div>';
    }).join('');
  }
  function layerControlsHtml() {
    return '<div class="layer-controls" id="layer-controls" role="group" aria-label="调整图层顺序">' +
      '<span class="layer-controls-label" id="layer-selection">图层：点选卡片上的元素</span>' +
      '<div class="layer-buttons">' +
        '<button class="btn btn-ghost btn-small" type="button" data-action="move-layer" data-order="back" disabled>置底</button>' +
        '<button class="btn btn-ghost btn-small" type="button" data-action="move-layer" data-order="down" disabled>下移</button>' +
        '<button class="btn btn-ghost btn-small" type="button" data-action="move-layer" data-order="up" disabled>上移</button>' +
        '<button class="btn btn-ghost btn-small" type="button" data-action="move-layer" data-order="front" disabled>置顶</button>' +
      '</div>' +
      '</div>';
  }
  function cardRatioButtonsHtml(card, recordId) {
    return Art.CARD_RATIOS.map(function (ratio) {
      var on = ratio.id === card.ratio;
      return '<button class="card-ratio-btn' + (on ? ' is-on' : '') + '" type="button" data-action="set-card-ratio" data-id="' + esc(recordId) + '" data-ratio="' + esc(ratio.id) + '" aria-pressed="' + (on ? 'true' : 'false') + '" title="' + esc(ratio.hint) + '">' + esc(ratio.label) + '</button>';
    }).join('');
  }
  function cardPaperControlHtml(card, recordId, theme) {
    var effective = card.paper || (theme && theme.art && theme.art.paper) || '#f6efe0';
    return '<div class="card-color-row">' +
      '<input id="card-paper-color" class="card-color-input" type="color" value="' + esc(effective) + '" aria-label="贺卡底色">' +
      '<span class="card-color-value">' + (card.paper ? esc(card.paper) : '跟随主题') + '</span>' +
      (card.paper ? '<button class="btn btn-text btn-small" type="button" data-action="reset-card-color" data-id="' + esc(recordId) + '">恢复主题底色</button>' : '') +
      '</div>';
  }
  function cardAssetPacksHtml(recordId) {
    var packs = Art.cardAssetPacks();
    if (!packs.length) return '<p class="modal-note">目前没有可用素材。</p>';
    var exists = packs.some(function (p) { return p.id === activeCardPackId; });
    if (!activeCardPackId || !exists) activeCardPackId = packs[0].id;
    var current = packs.find(function (p) { return p.id === activeCardPackId; }) || packs[0];
    var tabs = packs.map(function (p) {
      var on = p.id === current.id;
      return '<button class="asset-pack-tab' + (on ? ' is-on' : '') + '" type="button" data-action="switch-card-pack" data-id="' + esc(recordId) + '" data-pack="' + esc(p.id) + '" aria-pressed="' + (on ? 'true' : 'false') + '">' + esc(p.label) + '</button>';
    }).join('');
    var choices = current.items.map(function (item) {
      return '<button class="asset-choice" type="button" data-action="add-card-decoration" data-id="' + esc(recordId) + '" data-pack="' + esc(current.id) + '" data-asset="' + esc(item.id) + '" title="添加 ' + esc(item.label) + '">' +
        '<span class="asset-thumb"><img src="' + esc(item.src) + '" alt="" loading="lazy" draggable="false"></span><span>' + esc(item.label) + '</span></button>';
    }).join('');
    return '<div class="asset-packs" data-active-pack="' + esc(current.id) + '">' +
      '<div class="asset-pack-tabs" role="group" aria-label="素材包">' + tabs + '</div>' +
      '<p class="asset-pack-folder">当前素材包：<code>' + esc(current.folder) + '</code></p>' +
      '<div class="asset-options">' + choices + '</div>' +
      '</div>';
  }
  function decorationRatio(deco) {
    var asset = Art.findAsset(deco.pack, deco.asset);
    return asset ? (asset.h || 1) / (asset.w || 1) : 1;
  }
  function setupCardEditor(rec, posterKey) {
    var previewEl = document.getElementById('card-preview');
    var layer = document.getElementById('sticker-layer');
    if (!previewEl || !layer) return null;
    var cardTheme = Themes.get(rec.themeId || Themes.currentId(), rec.styleId || Themes.currentStyleId());
    var card = Art.normalizeCard(rec.card);
    var layout = Art.cardLayout(card);
    var stickers = Art.normalizeStickers(rec.stickers, layout.zone);
    var decorations = card.decorations.slice();
    var drag = null;
    var previewSeq = 0, posterSeq = 0;
    var selectedKey = '';
    function layerEntries() {
      return Art.layerEntries(decorations, stickers);
    }
    function entryKey(entry) {
      return layerKeyFor(entry.kind, entry.item);
    }
    function entryLabel(entry) {
      if (entry.kind === 'deco') {
        var asset = Art.findAsset(entry.item.pack, entry.item.asset);
        return asset ? asset.label : '自由素材';
      }
      for (var i = 0; i < Art.STICKERS.length; i++) {
        if (Art.STICKERS[i].id === entry.item.id) return '贴纸 · ' + Art.STICKERS[i].label;
      }
      return '贴纸';
    }
    function selectedPosition(entries) {
      for (var i = 0; i < entries.length; i++) {
        if (entryKey(entries[i]) === selectedKey) return i;
      }
      return -1;
    }
    function updateLayerControls() {
      var host = document.getElementById('layer-controls');
      var label = document.getElementById('layer-selection');
      if (!host || !label) return;
      var entries = layerEntries();
      var pos = selectedPosition(entries);
      if (pos < 0) label.textContent = '图层：点选卡片上的元素';
      else label.textContent = '图层：' + entryLabel(entries[pos]) + '（第 ' + (pos + 1) + ' / ' + entries.length + ' 层）';
      host.querySelectorAll('[data-action="move-layer"]').forEach(function (btn) {
        var order = btn.getAttribute('data-order');
        btn.disabled = pos < 0 || ((order === 'back' || order === 'down') && pos === 0) ||
          ((order === 'up' || order === 'front') && pos === entries.length - 1);
      });
    }
    function syncLayerSelection() {
      layer.querySelectorAll('.card-node').forEach(function (node) {
        node.classList.toggle('is-selected', !!selectedKey && node.getAttribute('data-layer-key') === selectedKey);
      });
      updateLayerControls();
    }
    async function updateBasePreview() {
      var mySeq = ++previewSeq;
      var canvas = await Art.makeMessageCard({
        field: rec.field, qrText: importDeepLink(rec.field), recipient: rec.targetOwner, stickers: [],
        card: { ratio: card.ratio, paper: card.paper, decorations: [] },
        themeId: rec.themeId || Themes.currentId(),
        styleId: rec.styleId || Themes.currentStyleId()
      });
      if (mySeq !== previewSeq) return;
      var imgEl = previewEl.querySelector('img');
      if (imgEl) imgEl.src = canvas.toDataURL('image/png');
    }
    async function updatePoster() {
      var mySeq = ++posterSeq;
      var canvas = await Art.makeMessageCard({
        field: rec.field, qrText: importDeepLink(rec.field), recipient: rec.targetOwner, stickers: stickers,
        card: { ratio: card.ratio, paper: card.paper, decorations: decorations },
        themeId: rec.themeId || Themes.currentId(),
        styleId: rec.styleId || Themes.currentStyleId()
      });
      if (mySeq !== posterSeq) return;
      posters.set(posterKey, { canvas: canvas, filename: 'shuxia-letter-' + rec.id + '.png' });
    }
    function persist() {
      rec.card = { ratio: card.ratio, paper: card.paper, decorations: decorations };
      rec.stickers = stickers;
      return Store.putOutbox(rec);
    }
    function applyNode(node, kind, item) {
      node.style.left = (item.x / layout.W * 100).toFixed(4) + '%';
      node.style.top = (item.y / layout.H * 100).toFixed(4) + '%';
      node.style.width = ((kind === 'deco' ? item.w : item.s * 1.06) / layout.W * 100).toFixed(4) + '%';
      node.style.transform = 'translate(-50%,-50%) rotate(' + item.r + 'deg)';
    }
    function pointFromEvent(ev) {
      var rect = previewEl.getBoundingClientRect();
      return {
        x: (ev.clientX - rect.left) / rect.width * layout.W,
        y: (ev.clientY - rect.top) / rect.height * layout.H
      };
    }
    function clampItem(kind, item) {
      if (kind === 'deco') return Art.clampDecoration(item, layout);
      return Art.clampSticker(item, layout.zone);
    }
    function onMove(ev) {
      if (!drag || ev.pointerId !== drag.pointerId) return;
      ev.preventDefault();
      var pt = pointFromEvent(ev);
      var item;
      if (drag.mode === 'scale') {
        var dx = pt.x - drag.startItem.x, dy = pt.y - drag.startItem.y;
        var dist = Math.sqrt(dx * dx + dy * dy);
        var ratio = dist / drag.startDist;
        if (drag.kind === 'deco') {
          item = Art.clampDecoration({
            uid: drag.startItem.uid, pack: drag.startItem.pack, asset: drag.startItem.asset,
            x: drag.startItem.x, y: drag.startItem.y,
            w: drag.startW * ratio, r: drag.startItem.r
          }, layout);
        } else {
          var nextSize = Math.min(Art.MAX_STICKER_SIZE, Math.max(Art.MIN_STICKER_SIZE, drag.startS * ratio));
          item = Art.clampSticker({
            id: drag.startItem.id, x: drag.startItem.x, y: drag.startItem.y,
            s: nextSize, r: drag.startItem.r
          }, layout.zone);
        }
      } else if (drag.mode === 'rotate') {
        var ang = Math.atan2(pt.y - drag.startItem.y, pt.x - drag.startItem.x) * 180 / Math.PI;
        var nextR = drag.startR + (ang - drag.startAngle);
        if (drag.kind === 'deco') {
          item = Art.clampDecoration({
            uid: drag.startItem.uid, pack: drag.startItem.pack, asset: drag.startItem.asset,
            x: drag.startItem.x, y: drag.startItem.y, w: drag.startItem.w, r: nextR
          }, layout);
        } else {
          item = Art.clampSticker({
            id: drag.startItem.id, x: drag.startItem.x, y: drag.startItem.y,
            s: drag.startItem.s, r: nextR
          }, layout.zone);
        }
      } else {
        if (drag.kind === 'deco') {
          item = Art.clampDecoration({
            uid: drag.startItem.uid, pack: drag.startItem.pack, asset: drag.startItem.asset,
            x: drag.startItem.x + (pt.x - drag.startX),
            y: drag.startItem.y + (pt.y - drag.startY),
            w: drag.startItem.w, r: drag.startItem.r
          }, layout);
        } else {
          item = Art.clampSticker({
            id: drag.startItem.id,
            x: drag.startItem.x + (pt.x - drag.startX),
            y: drag.startItem.y + (pt.y - drag.startY),
            s: drag.startItem.s, r: drag.startItem.r
          }, layout.zone);
        }
      }
      if (!item) return;
      if (typeof drag.startItem.z === 'number' && isFinite(drag.startItem.z)) item.z = drag.startItem.z;
      if (drag.kind === 'deco') decorations[drag.index] = item;
      else stickers[drag.index] = item;
      applyNode(drag.node, drag.kind, item);
    }
    function endDrag(ev) {
      if (!drag) return;
      if (ev && ev.pointerId !== drag.pointerId) return;
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', endDrag);
      window.removeEventListener('pointercancel', endDrag);
      drag = null;
      persist().then(function () {
        updatePoster();
      }).catch(function () { toast('贺卡位置保存失败，请再试一次。', true); });
    }
    function onPointerDown(ev) {
      if (ev.pointerType === 'mouse' && ev.button !== 0) return;
      if (ev.target.closest('.sticker-remove, .deco-remove')) return;
      var node = ev.currentTarget;
      ev.preventDefault();
      layer.querySelectorAll('.card-node.is-selected').forEach(function (n) { n.classList.remove('is-selected'); });
      node.classList.add('is-selected');
      var kind = node.classList.contains('deco-node') ? 'deco' : 'sticker';
      var index = Number(node.getAttribute(kind === 'deco' ? 'data-deco-index' : 'data-sticker-index'));
      var item = kind === 'deco' ? decorations[index] : stickers[index];
      if (!item) return;
      selectedKey = layerKeyFor(kind, item);
      updateLayerControls();
      var pt = pointFromEvent(ev);
      var mode = ev.target.closest('.deco-resize, .sticker-resize') ? 'scale'
        : (ev.target.closest('.deco-rotate, .sticker-rotate') ? 'rotate' : 'drag');
      var dx = pt.x - item.x, dy = pt.y - item.y;
      drag = {
        mode: mode, kind: kind, index: index, node: node,
        startItem: Object.assign({}, item),
        startX: pt.x, startY: pt.y,
        startS: item.s, startW: item.w, startR: item.r,
        startDist: Math.max(20, Math.sqrt(dx * dx + dy * dy)),
        startAngle: Math.atan2(pt.y - item.y, pt.x - item.x) * 180 / Math.PI,
        pointerId: ev.pointerId
      };
      window.addEventListener('pointermove', onMove, { passive: false });
      window.addEventListener('pointerup', endDrag);
      window.addEventListener('pointercancel', endDrag);
    }
    function bindLayerNodes() {
      layer.querySelectorAll('.card-node').forEach(function (node) {
        node.addEventListener('pointerdown', onPointerDown);
      });
    }
    function refreshStickerButtons() {
      var chosen = stickers.map(function (s) { return s.id; });
      document.querySelectorAll('[data-action="toggle-result-sticker"]').forEach(function (btn) {
        var on = chosen.indexOf(btn.getAttribute('data-sticker')) >= 0;
        btn.classList.toggle('is-on', on);
        btn.setAttribute('aria-pressed', on ? 'true' : 'false');
      });
    }
    function renderLayer() {
      layer.innerHTML = decorationNodesHtml(decorations, layout) + stickerNodesHtml(stickers, layout);
      bindLayerNodes();
      syncLayerSelection();
    }
    function bindColorControl() {
      var colorEl = document.getElementById('card-paper-color');
      if (!colorEl) return;
      colorEl.addEventListener('change', async function () {
        var hex = Art.normalizeHex(colorEl.value);
        if (!hex) return;
        card.paper = hex;
        try {
          await persist();
          refreshColorControl();
          await updateBasePreview();
          updatePoster();
        } catch (err) { toast('底色保存失败，请再试一次。', true); }
      });
    }
    function refreshColorControl() {
      var host = document.getElementById('card-paper-control');
      if (!host) return;
      host.innerHTML = cardPaperControlHtml(card, rec.id, cardTheme);
      bindColorControl();
    }
    async function toggleSticker(stickerId) {
      if (!Art.isSticker(stickerId)) return;
      var at = stickers.findIndex(function (s) { return s.id === stickerId; });
      if (at >= 0) {
        var removedKey = layerKeyFor('sticker', stickers[at]);
        stickers.splice(at, 1);
        if (selectedKey === removedKey) selectedKey = '';
      } else {
        if (stickers.length >= Art.MAX_STICKERS) { toast('最多贴 ' + Art.MAX_STICKERS + ' 张贴纸。', true); return; }
        var nextStickerZ = Art.nextLayerZ(decorations, stickers);
        var beforeStickerLen = stickers.length;
        stickers = Art.addSticker(stickers, stickerId, layout.zone);
        if (stickers.length > beforeStickerLen) {
          stickers[stickers.length - 1].z = nextStickerZ;
          selectedKey = layerKeyFor('sticker', stickers[stickers.length - 1]);
        }
      }
      renderLayer();
      refreshStickerButtons();
      try {
        await persist();
        updatePoster();
      } catch (err) { toast('贴纸保存失败，请再试一次。', true); }
    }
    async function setRatio(ratioId) {
      if (!Art.getCardRatio(ratioId) || card.ratio === ratioId) return;
      var oldLayout = layout;
      var newCard = Art.normalizeCard({ ratio: ratioId, paper: card.paper, decorations: [] });
      var newLayout = Art.cardLayout(newCard);
      stickers = Art.remapStickers(stickers, oldLayout.zone, newLayout.zone);
      decorations = card.decorations.map(function (d) {
        return Art.remapDecoration(d, oldLayout, newLayout);
      }).filter(Boolean);
      card = newCard;
      card.decorations = decorations;
      layout = newLayout;
      previewEl.style.aspectRatio = layout.W + ' / ' + layout.H;
      document.querySelectorAll('.card-ratio-btn').forEach(function (btn) {
        var on = btn.getAttribute('data-ratio') === ratioId;
        btn.classList.toggle('is-on', on);
        btn.setAttribute('aria-pressed', on ? 'true' : 'false');
      });
      renderLayer();
      try {
        await persist();
        await updateBasePreview();
        updatePoster();
      } catch (err) { toast('长宽比保存失败，请再试一次。', true); }
    }
    async function setPaper(hex) {
      var normalized = hex ? Art.normalizeHex(hex) : '';
      if (hex && !normalized) return;
      card.paper = normalized;
      try {
        await persist();
        refreshColorControl();
        await updateBasePreview();
        updatePoster();
      } catch (err) { toast('底色保存失败，请再试一次。', true); }
    }
    function setPack(packId) {
      var packs = Art.cardAssetPacks();
      if (!packs.some(function (p) { return p.id === packId; })) return;
      activeCardPackId = packId;
      var host = document.getElementById('card-packs');
      if (host) host.innerHTML = cardAssetPacksHtml(rec.id);
    }
    async function addDecoration(pack, assetId) {
      var before = decorations.length;
      var nextZ = Art.nextLayerZ(decorations, stickers);
      var next = Art.addDecoration(decorations, pack, assetId, layout);
      if (next.length === before) {
        toast(decorations.length >= Art.MAX_DECORATIONS ? '最多放 ' + Art.MAX_DECORATIONS + ' 个自由素材。' : '这个素材暂时放不上去。', true);
        return;
      }
      decorations = next;
      decorations[decorations.length - 1].z = nextZ;
      selectedKey = layerKeyFor('deco', decorations[decorations.length - 1]);
      card.decorations = decorations;
      renderLayer();
      try {
        await persist();
        updatePoster();
      } catch (err) { toast('素材保存失败，请再试一次。', true); }
    }
    async function moveLayer(order) {
      var entries = layerEntries();
      var pos = selectedPosition(entries);
      if (pos < 0) return;
      var target = order === 'back' ? 0
        : (order === 'down' ? pos - 1
          : (order === 'up' ? pos + 1 : entries.length - 1));
      if (target < 0 || target >= entries.length || target === pos) return;
      var moved = entries.splice(pos, 1)[0];
      entries.splice(target, 0, moved);
      entries.forEach(function (entry, index) {
        if (entry.kind === 'deco') decorations[entry.index].z = index;
        else stickers[entry.index].z = index;
      });
      renderLayer();
      try {
        await persist();
        updatePoster();
        toast('图层顺序已调整。');
      } catch (err) { toast('图层保存失败，请再试一次。', true); }
    }
    async function removeFromLayer(index, isDeco) {
      if (isDeco) {
        if (!(index >= 0 && index < decorations.length)) return;
        if (selectedKey === layerKeyFor('deco', decorations[index])) selectedKey = '';
        decorations.splice(index, 1);
        card.decorations = decorations;
      } else {
        if (!(index >= 0 && index < stickers.length)) return;
        if (selectedKey === layerKeyFor('sticker', stickers[index])) selectedKey = '';
        stickers.splice(index, 1);
      }
      renderLayer();
      if (!isDeco) refreshStickerButtons();
      try {
        await persist();
        updatePoster();
        toast(isDeco ? '素材已经取下。' : '贴纸已经撕下。');
      } catch (err) { toast('移除失败，请再试一次。', true); }
    }
    layer.addEventListener('click', async function (ev) {
      var removeBtn = ev.target.closest('.sticker-remove, .deco-remove');
      if (!removeBtn) return;
      ev.preventDefault();
      var node = removeBtn.closest('.card-node');
      if (!node) return;
      var isDeco = node.classList.contains('deco-node');
      var index = Number(node.getAttribute(isDeco ? 'data-deco-index' : 'data-sticker-index'));
      await removeFromLayer(index, isDeco);
    });
    bindLayerNodes();
    bindColorControl();
    updateLayerControls();
    updateBasePreview();
    updatePoster();
    activeCardEditor = {
      recId: rec.id,
      toggleSticker: toggleSticker,
      setRatio: setRatio,
      setPaper: setPaper,
      setPack: setPack,
      addDecoration: addDecoration,
      moveLayer: moveLayer
    };
    return activeCardEditor;
  }

  async function routeWrite(seq, draftId) {
    // 从邀请页进入写作时，跟随目标主题；纯本地写作跟随首页当前主题。
    var siteSelection = getSiteThemeSelection();
    var writeThemeId = siteSelection.themeId;
    var writeStyleId = siteSelection.styleId;
    try {
      var hintToken = window.sessionStorage.getItem('shuxia_invite_hint_v1');
      if (hintToken) {
        var hintInvite = await Core.parseInviteToken(hintToken);
        writeThemeId = hintInvite.themeId;
        writeStyleId = hintInvite.styleId;
      }
    } catch (e) { /* ignore stale hint */ }
    if (seq !== routeSeq) return;
    var ensuredWrite = await ThemeLoader.ensureTheme(writeThemeId, writeStyleId);
    if (seq !== routeSeq) return;
    var theme = Themes.apply(ensuredWrite.themeId, ensuredWrite.styleId);
    applyChrome(theme);
    var cp = theme.copy || {};
    var w = themeWords();
    var existing = null;
    var allDrafts = await Store.getAllDrafts();
    var drafts = allDrafts.filter(function (d) {
      return Themes.normalizeId(d.themeId || Themes.DEFAULT_ID) === theme.id;
    });
    if (draftId) {
      existing = await Store.getDraft(draftId);
      if (seq !== routeSeq) return;
      if (!existing) {
        document.title = '找不到这封存稿 · ' + (cp.brand || '树下');
        appEl.innerHTML = errorView('找不到这封存稿', '它可能已经寄出、被删除，或只存在另一台设备里。你可以在本机重新写一封。');
        return;
      }
    }
    if (seq !== routeSeq) return;
    var autoKey = 'shuxia_write_autosave_v1:' + theme.id;
    var draft = { senderName: '', text: '', ornament: 'ball', stickers: [] };
    if (existing) {
      draft.senderName = existing.senderName || '';
      draft.text = existing.text || '';
      draft.ornament = Core.isOrnament(existing.ornament) ? existing.ornament : 'ball';
      draft.stickers = Art.normalizeStickers(existing.stickers);
    } else {
      try {
        var auto = JSON.parse(window.localStorage.getItem(autoKey) || 'null');
        if (auto && typeof auto === 'object') {
          draft.senderName = typeof auto.senderName === 'string' ? auto.senderName : '';
          draft.text = typeof auto.text === 'string' ? auto.text : '';
          draft.ornament = Core.isOrnament(auto.ornament) ? auto.ornament : 'ball';
          draft.stickers = Art.normalizeStickers(auto.stickers);
        }
      } catch (e) { /* ignore */ }
    }
    var draftCards = drafts.length ? drafts.map(function (d) {
      var isCurrent = d.id === draftId;
      return '<article class="outbox-card glass">' +
        ornSvg(d.ornament, 'letter-orn') +
        '<div class="outbox-main">' +
          '<h3>@' + esc(d.senderName || '匿名朋友') + '</h3>' +
          '<p class="meta">' + esc(Core.formatLocalDateTime(d.sentAt)) + ' · 存在本机' + (isCurrent ? ' · 正在编辑' : '') + '</p>' +
          '<p class="outbox-excerpt">' + esc(formatExcerpt(d.text, 110)) + '</p>' +
          '<div class="button-row">' +
            '<a class="btn btn-ghost btn-small" href="#/write/' + esc(encodeURIComponent(d.id)) + '">' + (isCurrent ? '继续改' : '打开') + '</a>' +
            '<button class="btn btn-text btn-small" type="button" data-action="open-seal-draft" data-id="' + esc(d.id) + '">寄给' + esc(w.owner) + '</button>' +
            '<button class="btn btn-text btn-small danger" type="button" data-action="delete-draft" data-id="' + esc(d.id) + '">删除</button>' +
          '</div>' +
        '</div></article>';
    }).join('') : '<div class="empty-state"><strong>还没有存稿</strong>写完点「存下这封信」，它会留在本机。等拿到' + esc(w.owner) + '的邀请链接，再把它封口寄出。</div>';
    var html =
      '<div class="view">' +
        '<div class="view-top"><a class="back-link" href="#/">← ' + esc(w.brand) + '</a><div class="view-actions"><a class="btn btn-text btn-small" href="#/write">写新一封</a></div></div>' +
        '<div class="compose-layout">' +
          '<aside class="compose-art glass">' + renderStage(null, theme) +
            '<p>写好的信先留在本机，不加密、不上传；寄出时才用' + esc(w.owner) + '的公钥封口。</p></aside>' +
          '<section class="compose-form glass">' +
            '<p class="eyebrow">' + (existing ? '改一封存稿' : esc(cp.writeLabel || '写一封信')) + '</p>' +
            '<h1>' + (existing ? '改一改这封' + esc(w.letter) : esc(cp.writeHeading || '写一封祝福')) + '</h1>' +
            '<p class="meta">' + (existing
              ? '发信人 ' + esc(sourceIdentityText(existing.senderName, existing.sentAt)) + ' · 这一页不用邀请链接'
              : '不用先拿邀请链接。名字和写信时间就是这封' + esc(w.letter) + '的来处；内容先保存在这台设备里。') + '</p>' +
            '<form id="write-form" class="form-stack" novalidate>' +
              '<label class="field"><span>你的名字 <em>可留空，匿名寄出</em></span>' +
                '<input id="write-name" type="text" maxlength="24" autocomplete="off" placeholder="你的名字或昵称" value="' + esc(draft.senderName) + '"></label>' +
              '<label class="field"><span>' + esc(w.letter) + '的内容 <em>最多 ' + Core.MAX_TEXT_CHARS + ' 字 / ' + Core.MAX_TEXT_BYTES + ' 字节</em></span>' +
                '<textarea id="write-text" rows="6" placeholder="愿你的冬天有热汤和好梦。">' + esc(draft.text) + '</textarea></label>' +
              '<div class="composer-meta"><span id="write-count-text">0 / ' + Core.MAX_TEXT_CHARS + ' 字</span><span id="write-count-bytes">0 / ' + Core.MAX_TEXT_BYTES + ' 字节</span></div>' +
              '<fieldset class="orn-picker"><legend>选一个挂饰</legend><div class="orn-options">' + draftOrnamentChoices(draft.ornament) + '</div></fieldset>' +
              '<fieldset class="sticker-picker"><legend>贴纸装饰 <em>可选，最多 ' + Art.MAX_STICKERS + ' 张；生成贺卡后可拖动、缩放</em></legend><div class="sticker-options">' + stickerInputsHtml(draft.stickers) + '</div></fieldset>' +
              '<p class="form-error" id="write-error" hidden></p>' +
              '<div class="form-actions">' +
                '<button class="btn btn-primary" type="submit" id="write-submit">存下这封' + esc(w.letter) + '</button>' +
                (existing ? '<button class="btn btn-ghost" type="button" data-action="open-seal-draft" data-id="' + esc(existing.id) + '">寄给' + esc(w.owner) + '</button>' : '') +
              '</div>' +
              '<p class="privacy-line">' + (existing
                ? '发信人身份只由「昵称 + 写信时间」确定。改动后先点「存下这封' + esc(w.letter) + '」再寄出；寄出时会删除本地存稿，改存在「寄出的信」里。贺卡图片只显示 To、贴纸和二维码，不显示正文、发信人、时间或' + esc(w.object) + '名。'
                : '这封' + esc(w.letter) + '暂时是明文，只存在这台设备的浏览器里。寄出时只会询问' + esc(w.owner) + '的邀请链接，并在本机完成加密；贺卡图片只显示 To、贴纸和二维码。') + '</p>' +
            '</form>' +
          '</section>' +
        '</div>' +
        '<section class="section"><div class="section-head"><h2>本地存稿</h2><span>' + drafts.length + ' 封</span></div>' +
          '<div class="outbox-list">' + draftCards + '</div></section>' +
      '</div>';
    document.title = (existing ? '改一封' + w.letter : (cp.writeLabel || '写一封')) + ' · ' + (cp.brand || '树下');
    appEl.innerHTML = html;
    startTicker();

    var form = document.getElementById('write-form');
    var nameEl = document.getElementById('write-name');
    var textEl = document.getElementById('write-text');
    var errorEl = document.getElementById('write-error');
    var submitEl = document.getElementById('write-submit');
    var countTextEl = document.getElementById('write-count-text');
    var countBytesEl = document.getElementById('write-count-bytes');
    var stickersState = Art.normalizeStickers(draft.stickers);
    function saveAuto() {
      if (existing) return;
      try {
        window.localStorage.setItem(autoKey, JSON.stringify({
          senderName: nameEl.value, text: textEl.value,
          stickers: stickersState,
          ornament: (form.querySelector('input[name="ornament"]:checked') || {}).value || 'ball'
        }));
      } catch (e) { /* ignore */ }
    }
    function updateCounts() {
      var trimmed = textEl.value.replace(/\r\n?/g, '\n').trim();
      var chars = Core.codePointCount(trimmed);
      var bytes = Core.utf8Length(trimmed);
      countTextEl.textContent = chars + ' / ' + Core.MAX_TEXT_CHARS + ' 字';
      countBytesEl.textContent = bytes + ' / ' + Core.MAX_TEXT_BYTES + ' 字节';
      countTextEl.classList.toggle('over', chars > Core.MAX_TEXT_CHARS);
      countBytesEl.classList.toggle('over', bytes > Core.MAX_TEXT_BYTES);
    }
    function showError(message) { errorEl.textContent = message; errorEl.hidden = !message; }
    nameEl.addEventListener('input', saveAuto);
    textEl.addEventListener('input', function () { updateCounts(); saveAuto(); });
    form.addEventListener('change', function (e) {
      if (e.target && e.target.name === 'sticker') {
        if (e.target.checked && form.querySelectorAll('input[name="sticker"]:checked').length > Art.MAX_STICKERS) {
          e.target.checked = false;
          toast('最多贴 ' + Art.MAX_STICKERS + ' 张贴纸。', true);
        }
        stickersState = Art.syncStickerSelection(stickersState, checkedStickerIds(form));
      }
      saveAuto();
    });
    updateCounts();
    form.addEventListener('submit', async function (e) {
      e.preventDefault();
      showError('');
      var selected = form.querySelector('input[name="ornament"]:checked');
      try {
        var cleaned = Core.validateMessageInput({
          senderName: nameEl.value, text: textEl.value,
          ornament: selected ? selected.value : 'ball'
        });
        var stickers = stickersState;
        submitEl.disabled = true;
        submitEl.textContent = '正在存下…';
        var now = Date.now();
        var record;
        if (existing) {
          record = {
            id: existing.id, senderName: cleaned.senderName, text: cleaned.text,
            ornament: cleaned.ornament, stickers: stickers,
            themeId: theme.id, styleId: theme.styleId,
            sentAt: existing.sentAt, createdAt: existing.createdAt || existing.sentAt, updatedAt: now
          };
        } else {
          record = {
            id: makeLocalId('dr_'), senderName: cleaned.senderName, text: cleaned.text,
            ornament: cleaned.ornament, stickers: stickers,
            themeId: theme.id, styleId: theme.styleId,
            sentAt: now, createdAt: now, updatedAt: now
          };
        }
        await Store.putDraft(record);
        try { window.localStorage.removeItem(autoKey); } catch (err) { /* ignore */ }
        toast('已经存在这台设备里。');
        if (existing) renderRoute();
        else location.hash = '#/write/' + encodeURIComponent(record.id);
      } catch (err) {
        showError(errMsg(err));
        submitEl.disabled = false;
        submitEl.textContent = '存下这封信';
      }
    });
  }

  async function openSealDraftModal(draftId) {
    var w = themeWords();
    var draft = await Store.getDraft(draftId);
    if (!draft) { toast('找不到这封存稿。', true); return; }
    var hintToken = null;
    var defaultInvite = '';
    try {
      hintToken = window.sessionStorage.getItem('shuxia_invite_hint_v1');
      if (hintToken) defaultInvite = inviteUrl(hintToken);
    } catch (e) { /* ignore */ }
    openModal(
      modalHead('把这封' + w.letter + '寄给' + w.owner, '封口') +
      '<p class="modal-note">' + esc(w.letter) + '已经在本机存好了，现在还没有加密。把' + esc(w.owner) + '发来的邀请链接粘贴进来，我们才会用对方的公钥把它封进贺卡；这一步不需要先打开邀请页。</p>' +
      '<p class="hint">这封' + esc(w.letter) + '的来处：' + esc(sourceIdentityText(draft.senderName, draft.sentAt)) + '</p>' +
      '<form id="seal-draft-form" class="form-stack" novalidate>' +
        '<label class="field"><span>' + esc(w.owner) + '的邀请链接 <em>邀请链接或邀请码都可以</em></span>' +
          '<input id="seal-draft-invite" type="text" autocomplete="off" placeholder="粘贴 https://…/#/invite/…" value="' + esc(defaultInvite) + '"></label>' +
        '<p class="form-error" id="seal-draft-error" hidden></p>' +
        '<div class="form-actions">' +
          '<button class="btn btn-primary" type="submit" id="seal-draft-submit">封进贺卡</button>' +
          '<button class="btn btn-text" type="button" data-action="close-modal">先存着</button>' +
        '</div>' +
        '<p class="privacy-line">寄出后，这封存稿会从本地存稿里移除，出现在「寄出的信」中；贺卡图片只显示 To、贴纸、素材装饰和二维码，不显示正文、发信人、时间或' + esc(w.object) + '名。</p>' +
      '</form>');
    var form = document.getElementById('seal-draft-form');
    var input = document.getElementById('seal-draft-invite');
    var errorEl = document.getElementById('seal-draft-error');
    var submitEl = document.getElementById('seal-draft-submit');
    input.focus();
    form.addEventListener('submit', async function (e) {
      e.preventDefault();
      errorEl.hidden = true;
      try {
        var token = extractInviteToken(input.value);
        var invite = await Core.parseInviteToken(token);
        submitEl.disabled = true;
        submitEl.textContent = '正在封缄…';
        var result = await Core.encryptMessage({
          tree: invite, senderName: draft.senderName, text: draft.text,
          ornament: draft.ornament, now: draft.sentAt
        });
        var record = {
          id: result.messageId, field: result.field, inviteToken: token,
          treeId: invite.id, targetOwner: invite.ownerName, targetTreeName: invite.treeName,
          sourceCode: invite.sourceCode, themeId: invite.themeId, styleId: invite.styleId || '',
          senderName: result.payload.n, text: result.payload.m,
          ornament: result.payload.o, sentAt: result.sentAt,
          stickers: Art.normalizeStickers(draft.stickers),
          card: Art.normalizeCard(null)
        };
        await Store.putOutbox(record);
        await Store.deleteDraft(draftId);
        closeModal(true);
        location.hash = '#/result/' + encodeURIComponent(record.id);
      } catch (err) {
        errorEl.textContent = errMsg(err);
        errorEl.hidden = false;
        submitEl.disabled = false;
        submitEl.textContent = '封进贺卡';
      }
    });
  }

  // ---------------------------------------------------------------------------
  // Result
  // ---------------------------------------------------------------------------
  async function routeResult(seq, id) {
    var records = await Store.getAllOutbox();
    var rec = records.find(function (r) { return r.id === id; });
    if (seq !== routeSeq) return;
    if (!rec) {
      var fallbackTheme = await ensureSiteTheme();
      if (seq !== routeSeq) return;
      applyChrome(fallbackTheme);
      document.title = '找不到这封信 · ' + ((fallbackTheme.copy && fallbackTheme.copy.brand) || '树下');
      appEl.innerHTML = errorView('找不到这封信', '它可能只存在于另一台设备的寄件箱里。让朋友重新写一封，或回到你的树。');
      return;
    }
    var ensuredResult = await ThemeLoader.ensureTheme(rec.themeId, rec.styleId);
    if (seq !== routeSeq) return;
    var theme = Themes.apply(ensuredResult.themeId, ensuredResult.styleId);
    applyChrome(theme);
    var cp = (theme && theme.copy) || {};
    var w = themeWords();
    var card = Art.normalizeCard(rec.card);
    var layout = Art.cardLayout(card);
    document.title = '信已经封好 · ' + (cp.brand || '树下');
    var previewCanvas = await Art.makeMessageCard({
      field: rec.field,
      qrText: importDeepLink(rec.field),
      recipient: rec.targetOwner,
      stickers: [],
      card: { ratio: card.ratio, paper: card.paper, decorations: [] },
      themeId: rec.themeId || Themes.currentId(),
      styleId: theme.styleId
    });
    if (seq !== routeSeq) return;
    var posterKey = 'result-' + rec.id;
    var imgUrl = previewCanvas.toDataURL('image/png');
    var canShare = typeof navigator.share === 'function';
    var html =
      '<div class="view">' +
        '<div class="view-top">' +
          '<a class="back-link" href="#/outbox">← 寄出的信</a>' +
          '<div class="view-actions"><button class="btn btn-text btn-small" type="button" data-action="open-help">怎么发给' + esc(w.owner) + '</button></div>' +
        '</div>' +
        '<div class="card-result">' +
          '<div class="result-art glass">' +
            '<div class="card-preview" id="card-preview" style="aspect-ratio:' + layout.W + ' / ' + layout.H + '">' +
              '<img src="' + imgUrl + '" alt="写给 @' + esc(rec.targetOwner) + ' 的' + esc(w.object) + '的贺卡" draggable="false">' +
              '<div class="sticker-layer" id="sticker-layer">' + decorationNodesHtml(card.decorations, layout) + stickerNodesHtml(rec.stickers, layout) + '</div>' +
            '</div>' +
            '<p class="sticker-hint">拖动贴纸或素材调整位置；点一下选中，再拖右下角缩放、拖顶部圆点旋转；× 移除。选中后用下方按钮调整图层前后。</p>' +
            layerControlsHtml() +
          '</div>' +
          '<section class="result-side glass">' +
            '<p class="eyebrow">信已经封好</p>' +
            '<h1>把它交给' + esc(w.owner) + '</h1>' +
            '<p class="lead-small">保存贺卡图片发给' + esc(w.owner) + '本人；或者把下面的「密文字段」发过去。密文字段只有' + esc(w.owner) + '的浏览器能拆开。</p>' +
            '<label class="field"><span>密文字段 <em>备用通道</em></span>' +
              '<textarea id="result-field" class="field-text" readonly>' + esc(rec.field) + '</textarea></label>' +
            '<div class="button-row">' +
              '<button class="btn btn-primary" type="button" data-action="download-poster" data-poster-key="' + esc(posterKey) + '">保存贺卡图片</button>' +
              '<button class="btn btn-ghost" type="button" data-action="copy-target" data-target="result-field">复制密文字段</button>' +
              (canShare ? '<button class="btn btn-ghost" type="button" data-action="share-result" data-poster-key="' + esc(posterKey) + '">分享</button>' : '') +
            '</div>' +
            '<p class="privacy-line">贺卡图片里只有「To」、贴纸、素材装饰和二维码，不会显示留言、发信人、时间或' + esc(w.object) + '名；正文只在加密二维码和密文字段里。发错人没关系，对方没有私钥，读不懂。我们无法得知' + esc(w.owner) + '是否收到。</p>' +
            '<fieldset class="card-editor"><legend>贺卡设计 <em>长宽比、底色和自由素材</em></legend>' +
              '<div class="card-editor-row"><span class="field-label">长宽比</span><div class="card-ratio-options">' + cardRatioButtonsHtml(card, rec.id) + '</div></div>' +
              '<div class="card-editor-row"><span class="field-label">贺卡底色</span><div id="card-paper-control">' + cardPaperControlHtml(card, rec.id, theme) + '</div></div>' +
              '<div class="card-editor-row"><span class="field-label">素材包</span><div class="card-assets" id="card-packs">' + cardAssetPacksHtml(rec.id) + '</div></div>' +
              '<p class="hint">点一下素材放到卡片上，再拖动、缩放、旋转；最多 ' + Art.MAX_DECORATIONS + ' 个自由素材。选中后用卡片下方按钮调整图层前后；固定贴纸仍归下方管理。</p>' +
            '</fieldset>' +
            '<fieldset class="sticker-picker result-stickers"><legend>固定贴纸 <em>最多 ' + Art.MAX_STICKERS + ' 张 · 点一下贴上，再点撕下；卡片上可拖动、缩放、旋转</em></legend><div class="sticker-options">' + stickerButtonsHtml(rec.stickers || [], rec.id) + '</div></fieldset>' +
            '<div class="button-row">' +
              '<a class="btn btn-text" href="#/write">再写一封</a>' +
              '<a class="btn btn-text" href="#/outbox">看看寄出的信</a>' +
            '</div>' +
          '</section>' +
        '</div>' +
      '</div>';
    appEl.innerHTML = html;
    startTicker();
    setupCardEditor(rec, posterKey);
  }

  // ---------------------------------------------------------------------------
  // Outbox
  // ---------------------------------------------------------------------------
  async function routeOutbox(seq) {
    var selection = getSiteThemeSelection();
    try {
      var hintToken = window.sessionStorage.getItem('shuxia_invite_hint_v1');
      if (hintToken) {
        var hintInvite = await Core.parseInviteToken(hintToken);
        if (hintInvite) {
          selection = {
            themeId: Themes.normalizeId(hintInvite.themeId || Themes.DEFAULT_ID),
            styleId: hintInvite.styleId || ''
          };
        }
      }
    } catch (e) { /* ignore */ }
    if (seq !== routeSeq) return;
    var ensuredOutbox = await ThemeLoader.ensureTheme(selection.themeId, selection.styleId);
    if (seq !== routeSeq) return;
    var theme = Themes.apply(ensuredOutbox.themeId, ensuredOutbox.styleId);
    applyChrome(theme);
    var w = themeWords();
    var allRecords = await Store.getAllOutbox();
    var records = allRecords.filter(function (r) {
      return Themes.normalizeId(r.themeId || Themes.DEFAULT_ID) === theme.id;
    });
    if (seq !== routeSeq) return;
    document.title = '寄出的信 · ' + ((theme.copy && theme.copy.brand) || '树下');
    var list = records.length ? records.map(function (r) {
      var rt = themeForRecord(r);
      var rcp = (rt && rt.copy) || {};
      return '<article class="outbox-card glass">' +
        ornSvg(r.ornament, 'letter-orn', rt) +
        '<div class="outbox-main">' +
          '<h3>给 @' + esc(r.targetOwner) + ' 的' + esc(rcp.objectWord || '树') + '</h3>' +
          '<p class="meta">' + (r.targetTreeName ? '「' + esc(r.targetTreeName) + '」 · ' : '') + '寄于 ' + esc(Core.formatLocalDateTime(r.sentAt)) + ' · ' + esc(rcp.sourceWord || '树号') + ' ' + esc(r.sourceCode) + '</p>' +
          '<p class="outbox-excerpt">' + esc(formatExcerpt(r.text, 110)) + '</p>' +
          '<div class="button-row">' +
            '<a class="btn btn-ghost btn-small" href="#/result/' + esc(encodeURIComponent(r.id)) + '">查看贺卡</a>' +
            '<button class="btn btn-text btn-small" type="button" data-action="copy-outbox-field" data-id="' + esc(r.id) + '">复制密文字段</button>' +
            '<button class="btn btn-text btn-small danger" type="button" data-action="delete-outbox" data-id="' + esc(r.id) + '">删除</button>' +
          '</div>' +
        '</div></article>';
    }).join('') : '<div class="empty-state"><strong>还没有寄出的信</strong>先在首页点「写一封」存下文字，再贴上朋友的邀请链接把它寄出。</div>';
    appEl.innerHTML =
      '<div class="view">' +
        '<div class="view-top"><a class="back-link" href="#/">← 我的' + esc(w.object) + '</a><div class="view-actions"><a class="btn btn-text btn-small" href="#/">' + esc(w.create) + '</a></div></div>' +
        '<div class="section-head"><h2>寄出的信</h2><span>' + records.length + ' 封</span></div>' +
        '<p class="hint">寄件箱只保存在这台设备里。寄出的信是加密的，' + esc(w.owner) + '以外的人读不懂；我们无法知道对方是否收到。</p>' +
        '<div class="outbox-list">' + list + '</div>' +
      '</div>';
    startTicker();
  }

  // ---------------------------------------------------------------------------
  // Share / promo posters
  // ---------------------------------------------------------------------------
  async function openShareModal(treeId) {
    try {
      var tree = await Store.getTree(treeId);
      var w = themeWords();
      if (!tree) { toast('找不到这' + w.object + '。', true); return; }
      await ThemeLoader.ensureTheme(tree.themeId, tree.styleId);
      var theme = Themes.get(tree.themeId, tree.styleId) || Themes.current() || Themes.get(Themes.DEFAULT_ID);
      var cp = (theme && theme.copy) || {};
      var token = await Core.buildInviteToken(tree);
      var url = inviteUrl(token);
      var canvas = await Art.makeInvitePoster({
        url: url, ownerName: tree.ownerName, treeName: tree.treeName,
        sourceLabel: '来源 @' + tree.ownerName + ' · ' + (cp.sourceWord || '树号') + ' ' + tree.sourceCode,
        themeId: tree.themeId || Themes.DEFAULT_ID,
        styleId: tree.styleId || ''
      });
      var key = 'invite-' + tree.id;
      posters.set(key, { canvas: canvas, filename: 'shuxia-invite-' + tree.id + '.png' });
      var imgUrl = canvas.toDataURL('image/png');
      openModal(
        modalHead(cp.shareTitle || '邀请朋友挂祝福', '邀请') +
        '<p class="modal-note">把链接或海报发给朋友。朋友写好后会把贺卡/密文字段发回给你；你在' + esc(cp.brand || '树下') + '点「导入回信」，信就会' + esc(w.hang) + '。</p>' +
        '<div class="share-grid">' +
          '<section class="share-col"><h3>邀请链接</h3>' +
            '<textarea id="share-url" class="share-link-box" readonly>' + esc(url) + '</textarea>' +
            '<div class="button-row"><button class="btn btn-primary btn-small" type="button" data-action="copy-target" data-target="share-url">复制邀请链接</button>' +
              '<a class="btn btn-text btn-small" href="' + esc(url) + '" target="_blank" rel="noopener">打开邀请页体验写信</a></div>' +
            '<p class="modal-note">邀请二维码里装着这' + esc(w.entry) + '的公钥和' + esc(w.source) + '，不包含你的私钥。' + esc(w.source) + '：' + esc(tree.sourceCode) + '</p>' +
          '</section>' +
          '<section class="share-col"><h3>邀请海报</h3>' +
            '<div class="poster-frame"><img src="' + imgUrl + '" alt="邀请朋友给 @' + esc(tree.ownerName) + ' 的' + esc(w.object) + '挂祝福的海报"></div>' +
            '<div class="button-row"><button class="btn btn-ghost btn-small" type="button" data-action="download-poster" data-poster-key="' + esc(key) + '">保存海报</button></div>' +
          '</section>' +
        '</div>' +
        '<p class="modal-note">二维码只编码邀请链接，不会写死域名；即使你更换部署位置，已生成的海报仍指向生成时的地址。</p>',
        { wide: true }
      );
    } catch (e) { toast(errMsg(e), true); }
  }

  async function openPromoModal() {
    try {
      var url = siteUrl();
      var w = themeWords();
      var canvas = await Art.makePromoPoster({ url: url, themeId: Themes.currentId(), styleId: Themes.currentStyleId() });
      var key = 'promo';
      posters.set(key, { canvas: canvas, filename: 'shuxia-promo.png' });
      var imgUrl = canvas.toDataURL('image/png');
      openModal(
        modalHead('宣传《' + w.brand + '》', '宣传') +
        '<p class="modal-note">海报上的二维码只编码本站地址，离线由浏览器生成，不经过第三方服务。</p>' +
        '<div class="share-grid">' +
          '<section class="share-col"><h3>本站地址</h3>' +
            '<textarea id="promo-url" class="share-link-box" readonly>' + esc(url) + '</textarea>' +
            '<div class="button-row"><button class="btn btn-primary btn-small" type="button" data-action="copy-target" data-target="promo-url">复制网址</button></div>' +
            '<p class="modal-note">把海报或网址发给朋友，他们就能来创建自己的' + esc(w.object) + '。</p>' +
          '</section>' +
          '<section class="share-col"><h3>宣传海报</h3>' +
            '<div class="poster-frame"><img src="' + imgUrl + '" alt="《' + esc(w.brand) + '》宣传海报"></div>' +
            '<div class="button-row"><button class="btn btn-ghost btn-small" type="button" data-action="download-poster" data-poster-key="' + esc(key) + '">保存海报</button></div>' +
          '</section>' +
        '</div>',
        { wide: true }
      );
    } catch (e) { toast(errMsg(e), true); }
  }

  // ---------------------------------------------------------------------------
  // Create tree
  // ---------------------------------------------------------------------------
  function openCreateModal() {
    var current = Themes.current() || Themes.get(Themes.DEFAULT_ID) || {};
    var defaultThemeId = Themes.normalizeId(current.id || Themes.DEFAULT_ID);
    var defaultStyleId = Themes.normalizeStyleId(defaultThemeId, current.styleId || '');
    var defaultTheme = Themes.get(defaultThemeId, defaultStyleId) || Themes.get(Themes.DEFAULT_ID) || {};
    var cp = defaultTheme.copy || {};
    var defaultReveal = themeRevealAt(defaultThemeId);
    openModal(
      modalHead(cp.createTitle || '种一棵树', cp.createEyebrow || '新的一棵树') +
      '<p class="modal-note" id="create-note">' + esc(cp.createNote || '树的私钥和以后收到的信都只存在这台设备的浏览器里。种好以后请立刻备份。') + '</p>' +
      '<p class="modal-note create-theme-hint">将使用当前主题：' + esc(defaultTheme.name || '') + ' · ' + esc(defaultTheme.styleName || '默认样式') +
        '。要换主题，请先返回首页点左上角的「' + esc(cp.brand || '树下') + '」。</p>' +
      '<form id="create-form" class="form-stack" novalidate>' +
        '<label class="field"><span>你的名字 <em>会显示在邀请上</em></span>' +
          '<input id="create-owner" type="text" maxlength="24" autocomplete="off" placeholder="你的名字或昵称" required></label>' +
        '<label class="field"><span id="create-name-label">' + esc(cp.objectNameLabel || '树的名字') + ' <em>可以留空</em></span>' +
          '<input id="create-name" type="text" maxlength="24" autocomplete="off" placeholder="' + esc(cp.objectNamePlaceholder || '未命名的树') + '"></label>' +
        '<label class="field"><span>拆封时刻 <em>按本机时间</em></span>' +
          '<input id="create-reveal" type="datetime-local" value="' + esc(Core.toLocalInputValue(defaultReveal)) + '"></label>' +
        '<p class="modal-note" id="create-reveal-note">拆封时刻按本机时间计算，不会联网校时；到点前信会封在树上，页面里不会提前拆开。</p>' +
        '<p class="form-error" id="create-error" hidden></p>' +
        '<div class="form-actions">' +
          '<button class="btn btn-primary" type="submit" id="create-submit">' + esc(cp.createLabel || '种下这棵树') + '</button>' +
          '<button class="btn btn-text" type="button" data-action="close-modal">再想想</button>' +
        '</div>' +
      '</form>');
    var form = document.getElementById('create-form');
    var errorEl = document.getElementById('create-error');
    var submitEl = document.getElementById('create-submit');
    form.addEventListener('submit', async function (e) {
      e.preventDefault();
      errorEl.hidden = true;
      try {
        var ownerName = validateOwnerName(document.getElementById('create-owner').value);
        var treeName = Core.normalizeTreeName(document.getElementById('create-name').value);
        var revealValue = document.getElementById('create-reveal').value;
        var revealAt = revealValue ? new Date(revealValue).getTime() : NaN;
        if (!isFinite(revealAt)) throw new Error('请选择一个合法的拆封时刻。');
        submitEl.disabled = true;
        submitEl.classList.add('is-busy');
        submitEl.textContent = cp.createBusyLabel || '正在种树…';
        var keys = await Core.generateTreeKeys();
        var treeId = await Core.deriveTreeId(keys.publicKey);
        var plantedAt = Date.now();
        var chosenThemeId = defaultThemeId;
        var chosenStyleId = defaultStyleId;
        var tree = {
          v: 1, id: treeId, ownerName: ownerName, treeName: treeName,
          themeId: chosenThemeId, styleId: chosenStyleId,
          plantedAt: plantedAt, revealAt: revealAt, publicKey: keys.publicKey,
          privateKeyJwk: keys.privateKeyJwk,
          sourceCode: await Core.deriveSourceCode(ownerName, plantedAt, treeId)
        };
        await Store.putTree(tree);
        closeModal(true);
        var chosenTheme = Themes.get(chosenThemeId, chosenStyleId) || {};
        toast((chosenTheme.copy && chosenTheme.copy.createToast) || '树种好了。请尽快备份密钥。');
        navigate('#/tree/' + encodeURIComponent(tree.id));
      } catch (err) {
        errorEl.textContent = errMsg(err);
        errorEl.hidden = false;
        submitEl.disabled = false;
        submitEl.classList.remove('is-busy');
        submitEl.textContent = cp.createLabel || '种下这棵树';
      }
    });
  }

  // ---------------------------------------------------------------------------
  // Switch the theme / style of an existing tree
  // ---------------------------------------------------------------------------
  async function openSiteThemeModal() {
    await ThemeLoader.ensureAll();
    var selection = getSiteThemeSelection();
    openModal(
      modalHead('选择主题', '首页外观') +
      '<p class="modal-note">点击一个主题卡片，首页会立刻换装，并只展示这个主题的树 / 灯河、寄件和存稿；其他主题的内容各自保存在本机，不会混进来。之后种下的树 / 灯河会沿用这里的主题；已经种下的树仍保留自己的主题，可以在各自页面里换主题。</p>' +
      themeGalleryHtml(selection.themeId, selection.styleId, 'pick-site-theme', ''),
      { wide: true });
  }

  async function openSwitchThemeModal(tree) {
    await ThemeLoader.ensureAll();
    var currentThemeId = Themes.normalizeId(tree.themeId || Themes.DEFAULT_ID);
    var currentStyleId = Themes.normalizeStyleId(currentThemeId, tree.styleId || '');
    var currentTheme = Themes.get(currentThemeId, currentStyleId) || Themes.current() || {};
    var cp = currentTheme.copy || {};
    var objectWord = cp.objectWord || '树';
    openModal(
      modalHead('换一个主题', '外观') +
      '<p class="modal-note">点击一个主题卡片，只换这个' + esc(objectWord) + '的外观和文案；密钥、已有的信和拆封时刻都不会变。</p>' +
      themeGalleryHtml(currentThemeId, currentStyleId, 'pick-tree-theme', tree.id),
      { wide: true });
  }

  // ---------------------------------------------------------------------------
  // Import a letter
  // ---------------------------------------------------------------------------
  function openImportModal(tree) {
    var w = themeForRecord(tree) ? ({ brand: (themeForRecord(tree).copy || {}).brand || '树下', owner: (themeForRecord(tree).copy || {}).ownerWord || '树主', object: (themeForRecord(tree).copy || {}).objectWord || '树', entry: (themeForRecord(tree).copy || {}).entryLabel || (themeForRecord(tree).copy || {}).objectWord || '树', letter: (themeForRecord(tree).copy || {}).letterNoun || '信', hang: (themeForRecord(tree).copy || {}).hangPhrase || '挂到树上', hangButton: (themeForRecord(tree).copy || {}).hangButton || '挂到树上' }) : themeWords();
    openModal(
      modalHead('导入朋友的' + w.letter + '回信', '导入') +
      '<p class="modal-note">把朋友寄来的贺卡图片上传，或粘贴以 XT1. 开头的密文字段。解析和解密都在本机完成；这封' + esc(w.letter) + '会' + esc(w.hang) + '。还没到拆封时刻时，这里不会提前显示正文。</p>' +
      '<form id="import-form" class="form-stack" novalidate>' +
        '<label class="field"><span>贺卡图片</span><input id="import-file" type="file" accept="image/*"></label>' +
        '<label class="field"><span>或者粘贴密文字段</span>' +
          '<textarea id="import-field" class="import-box" placeholder="XT1...."></textarea></label>' +
        '<p class="modal-note">图片和密文字段二选一。图片识别不了时，可以请朋友复制密文字段发过来。</p>' +
        '<p class="form-error" id="import-error" hidden></p>' +
        '<div class="form-actions">' +
          '<button class="btn btn-primary" type="submit" id="import-submit">' + esc(w.hangButton) + '</button>' +
          '<button class="btn btn-text" type="button" data-action="close-modal">先不导入</button>' +
        '</div>' +
      '</form>');
    var form = document.getElementById('import-form');
    var errorEl = document.getElementById('import-error');
    var submitEl = document.getElementById('import-submit');
    form.addEventListener('submit', async function (e) {
      e.preventDefault();
      errorEl.hidden = true;
      var fileInput = document.getElementById('import-file');
      var fieldInput = document.getElementById('import-field');
      var file = fileInput.files && fileInput.files[0];
      var pasted = fieldInput.value.trim();
      if (!file && !pasted) { errorEl.textContent = '请上传朋友发来的贺卡图片，或粘贴密文字段。'; errorEl.hidden = false; return; }
      if (file && pasted) { errorEl.textContent = '图片和密文字段二选一就好。'; errorEl.hidden = false; return; }
      submitEl.disabled = true;
      submitEl.classList.add('is-busy');
      submitEl.textContent = '正在读取这封信…';
      try {
        var field = fieldFromScanText(pasted);
        if (file) field = fieldFromScanText(String(await Art.decodeQrImage(file)).trim());
        var dec = await Core.decryptMessage({ tree: tree, field: field });
        var existing = await Store.getMessage(dec.id);
        if (existing) throw new Error('这封信已经在这台设备上了，同一封信不能挂两次。');
        openImportConfirm(tree, field, dec);
      } catch (err) {
        errorEl.textContent = errMsg(err);
        errorEl.hidden = false;
        submitEl.disabled = false;
        submitEl.classList.remove('is-busy');
        submitEl.textContent = w.hangButton;
      }
    });
  }
  function openImportConfirm(tree, field, dec) {
    pendingImport = { treeId: tree.id, field: field, dec: dec };
    var wt = themeForRecord(tree);
    var cp = (wt && wt.copy) || {};
    var w = { object: cp.objectWord || '树', letter: cp.letterNoun || '信', hang: cp.hangPhrase || '挂到树上', hangButton: cp.hangButton || '挂到树上', owner: cp.ownerWord || '树主', brand: cp.brand || '树下', entry: cp.entryLabel || cp.objectWord || '树' };
    var sender = dec.senderName || '匿名朋友';
    var sealedNow = Date.now() < tree.revealAt;
    var body = sealedNow
      ? '<p class="letter-sealed">这封' + esc(w.letter) + '还封着。它会在 ' + esc(Core.formatLocalDateTime(tree.revealAt)) + ' 之后打开；现在' + esc(w.hang) + '也不会显示正文。</p>'
      : '<blockquote class="letter-quote">' + esc(dec.text) + '</blockquote>';
    openModal(
      modalHead(sealedNow ? ('把' + w.letter + '挂起来？') : ('拆开这封' + w.letter + '？'), sealedNow ? '封存' : '拆信') +
      '<div class="confirm-letter">' +
        ornSvg(dec.ornament, 'letter-orn-big', wt) +
        '<h3>来自 ' + esc(sender) + '</h3>' +
        '<p class="letter-time">' + esc(Core.formatLocalDateTime(dec.sentAt)) + '</p>' +
        body +
        '<p class="modal-note">确认后，它会' + esc(w.hang) + '「' + esc(tree.treeName) + '」。</p>' +
        '<div class="button-row" style="justify-content:center">' +
          '<button class="btn btn-primary" type="button" data-action="confirm-import">' + esc(w.hangButton) + '</button>' +
          '<button class="btn btn-text" type="button" data-action="close-modal">先不挂</button>' +
        '</div>' +
      '</div>');
  }

  // ---------------------------------------------------------------------------
  // Letter detail
  // ---------------------------------------------------------------------------
  async function handleOpenLetter(treeId, messageId) {
    try {
      var tree = await Store.getTree(treeId);
      var rec = await Store.getMessage(messageId);
      if (!tree || !rec) { toast('这封信不在这台设备上了。', true); return; }
      if (Date.now() < tree.revealAt) { openSealWarning(tree); return; }
      var dec = await Core.decryptMessage({ tree: tree, field: rec.field });
      openLetterDetail(tree, rec, dec);
    } catch (e) { toast(errMsg(e), true); }
  }
  function openSealWarning(tree) {
    openModal(
      modalHead('这封信还封着', '封存中') +
      '<div class="confirm-letter">' +
        ornSvg('envelope', 'letter-orn-big') +
        '<h3>还没到拆封时刻</h3>' +
        '<p>还要等<br><strong style="font-family:var(--serif);font-size:24px;color:var(--gold)">' + esc(formatCountdown(tree.revealAt)) + '</strong></p>' +
        '<p class="modal-note">这封信会在 ' + esc(Core.formatLocalDateTime(tree.revealAt)) + ' 自动解封；到点前不会显示正文，页面里也没有提前拆开的入口。</p>' +
        '<div class="button-row" style="justify-content:center">' +
          '<button class="btn btn-primary" type="button" data-action="close-modal">知道了</button>' +
        '</div>' +
      '</div>');
  }
  function openLetterDetail(tree, rec, dec) {
    openModal(
      modalHead('一封信', '树上的信') +
      '<div class="letter-detail">' +
        ornSvg(dec.ornament, 'letter-orn-big') +
        '<h3>' + esc(dec.senderName || '匿名朋友') + '</h3>' +
        '<span class="letter-time">寄于 ' + esc(Core.formatLocalDateTime(dec.sentAt)) + ' · 收于 ' + esc(Core.formatLocalDateTime(rec.receivedAt)) + '</span>' +
        '<blockquote class="letter-quote">' + esc(dec.text) + '</blockquote>' +
        '<div class="button-row">' +
          '<button class="btn btn-text danger btn-small" type="button" data-action="delete-message" data-tree-id="' + esc(tree.id) + '" data-message-id="' + esc(rec.id) + '">从树上取下</button>' +
          '<button class="btn btn-ghost btn-small" type="button" data-action="close-modal">合上</button>' +
        '</div>' +
      '</div>');
  }

  // ---------------------------------------------------------------------------
  // Backup and restore
  // ---------------------------------------------------------------------------
  async function openBackupModal() {
    var trees, outbox, drafts;
    try {
      trees = await Store.getAllTrees();
      outbox = await Store.getAllOutbox();
      drafts = await Store.getAllDrafts();
    } catch (e) { toast(errMsg(e), true); return; }
    openModal(
      modalHead('备份与恢复', '钥匙') +
      '<p class="modal-note">备份包含所有树、私钥、收到的信、本地存稿和寄出的信。整个文件会用口令加密；忘了口令就找不回来，请把口令和文件分开保存。</p>' +
      '<form id="backup-export-form" class="form-stack" novalidate>' +
        '<div class="modal-section"><h3>导出备份</h3>' +
          '<p class="modal-note">当前本地有 ' + trees.length + ' 棵树、存稿 ' + drafts.length + ' 封、寄出的信 ' + outbox.length + ' 封。</p>' +
          '<label class="field"><span>备份口令 <em>至少 8 位</em></span><input id="backup-export-pass" type="password" autocomplete="new-password"></label>' +
          '<label class="field"><span>再输一遍</span><input id="backup-export-pass2" type="password" autocomplete="new-password"></label>' +
          '<p class="status-line" id="backup-export-status"></p>' +
          '<div class="form-actions"><button class="btn btn-primary btn-small" type="submit" id="backup-export-submit"' + ((trees.length || drafts.length) ? '' : ' disabled') + '>下载加密备份</button></div>' +
          ((trees.length || drafts.length) ? '' : '<p class="modal-note">本地还没有树或存稿可以备份；你仍然可以从下面的备份文件恢复。</p>') +
        '</div>' +
      '</form>' +
      '<form id="backup-import-form" class="form-stack" novalidate>' +
        '<div class="modal-section"><h3>导入备份</h3>' +
          '<p class="modal-note">从备份文件恢复。相同树号的树会被覆盖；同一编号的信不会重复添加。请只导入你自己生成或可信来源的备份文件。</p>' +
          '<label class="field"><span>备份文件</span><input id="backup-import-file" type="file" accept=".json,application/json"></label>' +
          '<label class="field"><span>备份口令</span><input id="backup-import-pass" type="password" autocomplete="off"></label>' +
          '<p class="status-line" id="backup-import-status"></p>' +
          '<div class="form-actions"><button class="btn btn-ghost btn-small" type="submit" id="backup-import-submit">从备份恢复</button></div>' +
        '</div>' +
      '</form>');
    bindBackupForms();
  }
  function bindBackupForms() {
    var exportForm = document.getElementById('backup-export-form');
    var exportStatus = document.getElementById('backup-export-status');
    var exportSubmit = document.getElementById('backup-export-submit');
    function setExportStatus(message, kind) {
      exportStatus.textContent = message;
      exportStatus.className = 'status-line' + (kind ? ' ' + kind : '');
    }
    exportForm.addEventListener('submit', async function (e) {
      e.preventDefault();
      setExportStatus('', '');
      try {
        var pass = document.getElementById('backup-export-pass').value;
        var pass2 = document.getElementById('backup-export-pass2').value;
        if (pass.length < 8) throw new Error('备份口令至少 8 位。');
        if (pass !== pass2) throw new Error('两遍口令不一样。');
        var trees = await Store.getAllTrees();
        var drafts = await Store.getAllDrafts();
        if (!trees.length && !drafts.length) throw new Error('本地还没有树或存稿可以备份。');
        for (var ti = 0; ti < trees.length; ti++) trees[ti].themeId = Themes.normalizeId(trees[ti].themeId);
        var messages = [];
        for (var i = 0; i < trees.length; i++) {
          var ms = await Store.getMessages(trees[i].id);
          messages = messages.concat(ms);
        }
        var outbox = await Store.getAllOutbox();
        exportSubmit.disabled = true;
        setExportStatus('正在加密备份…', '');
        var payload = { v: 1, exportedAt: Date.now(), trees: trees, messages: messages, outbox: outbox, drafts: drafts };
        var envelope = await Core.encryptBackup(payload, pass);
        var blob = new Blob([JSON.stringify(envelope)], { type: 'application/json' });
        var d = new Date();
        function p(n) { return String(n).padStart(2, '0'); }
        var filename = 'shuxia-backup-' + d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + '-' + p(d.getHours()) + p(d.getMinutes()) + '.json';
        downloadBlob(blob, filename);
        setExportStatus('加密备份已生成并开始下载。请妥善保存口令。', 'ok');
      } catch (err) {
        setExportStatus(errMsg(err), 'bad');
      } finally {
        exportSubmit.disabled = false;
      }
    });

    var importForm = document.getElementById('backup-import-form');
    var importStatus = document.getElementById('backup-import-status');
    var importSubmit = document.getElementById('backup-import-submit');
    function setImportStatus(message, kind) {
      importStatus.textContent = message;
      importStatus.className = 'status-line' + (kind ? ' ' + kind : '');
    }
    importForm.addEventListener('submit', async function (e) {
      e.preventDefault();
      setImportStatus('', '');
      try {
        var fileInput = document.getElementById('backup-import-file');
        var pass = document.getElementById('backup-import-pass').value;
        var file = fileInput.files && fileInput.files[0];
        if (!file) throw new Error('请先选择备份文件。');
        if (file.size > 30 * 1024 * 1024) throw new Error('备份文件太大了（超过 30MB）。');
        if (!pass) throw new Error('请输入备份口令。');
        importSubmit.disabled = true;
        setImportStatus('正在读取并解密备份…', '');
        var text = await readFileText(file);
        var envelope;
        try { envelope = JSON.parse(text); } catch (err) { throw new Error('这不是有效的备份文件（JSON 解析失败）。'); }
        var payload = await Core.decryptBackup(envelope, pass);
        if (!payload || payload.v !== 1 || !Array.isArray(payload.trees) || !Array.isArray(payload.messages)) throw new Error('备份内容格式不对。');
        var treeIds = new Set();
        for (var i = 0; i < payload.trees.length; i++) {
          var t = payload.trees[i];
          if (!t || typeof t.id !== 'string' || typeof t.publicKey !== 'string' || typeof t.ownerName !== 'string' ||
              typeof t.plantedAt !== 'number' || typeof t.revealAt !== 'number' || !t.privateKeyJwk) {
            throw new Error('备份里的树数据不完整。');
          }
          var expectedId = await Core.deriveTreeId(t.publicKey);
          if (expectedId !== t.id) throw new Error('备份里的树编号校验失败。');
          await Core.importPrivateJwk(t.privateKeyJwk);
          t.treeName = Core.normalizeTreeName(typeof t.treeName === 'string' ? t.treeName : '');
          t.themeId = Themes.normalizeId(t.themeId);
          t.styleId = Themes.normalizeStyleId(t.themeId, t.styleId);
          if (!t.sourceCode) t.sourceCode = await Core.deriveSourceCode(t.ownerName, t.plantedAt, t.id);
          treeIds.add(t.id);
        }
        for (var j = 0; j < payload.messages.length; j++) {
          var m = payload.messages[j];
          if (!m || typeof m.id !== 'string' || typeof m.treeId !== 'string' || typeof m.field !== 'string' || !treeIds.has(m.treeId)) {
            throw new Error('备份里的信件格式不对。');
          }
          if (m.field.indexOf(Core.ENVELOPE_PREFIX) !== 0) throw new Error('备份里的信件不是《树下》的密文字段。');
          if (typeof m.receivedAt !== 'number') m.receivedAt = Date.now();
        }
        var outboxList = Array.isArray(payload.outbox) ? payload.outbox : [];
        for (var k = 0; k < outboxList.length; k++) {
          var o = outboxList[k];
          if (!o || typeof o.id !== 'string' || typeof o.field !== 'string') throw new Error('备份里的寄件箱格式不对。');
          o.themeId = Themes.normalizeId(o.themeId);
          o.styleId = Themes.normalizeStyleId(o.themeId, o.styleId);
          o.card = Art.normalizeCard(o.card);
          var backupLayout = Art.cardLayout(o.card);
          o.stickers = Art.normalizeStickers(o.stickers, backupLayout.zone);
        }
        var draftList = Array.isArray(payload.drafts) ? payload.drafts : [];
        for (var d = 0; d < draftList.length; d++) {
          var dr = draftList[d];
          if (!dr || typeof dr.id !== 'string' || typeof dr.text !== 'string' || typeof dr.sentAt !== 'number') {
            throw new Error('备份里的存稿格式不对。');
          }
          if (typeof dr.senderName !== 'string') dr.senderName = '';
          if (!Core.isOrnament(dr.ornament)) dr.ornament = 'ball';
          dr.stickers = Art.normalizeStickers(dr.stickers);
          if (typeof dr.themeId !== 'string') dr.themeId = '';
          if (typeof dr.styleId !== 'string') dr.styleId = '';
        }
        await Store.putMany(payload.trees, payload.messages);
        for (var q = 0; q < outboxList.length; q++) await Store.putOutbox(outboxList[q]);
        for (var r = 0; r < draftList.length; r++) await Store.putDraft(draftList[r]);
        setImportStatus('已恢复 ' + payload.trees.length + ' 棵树、' + payload.messages.length + ' 封收到的信、' + draftList.length + ' 封存稿和 ' + outboxList.length + ' 封寄出的信。', 'ok');
        closeModal(true);
        toast('备份已恢复。');
        renderRoute();
      } catch (err) {
        setImportStatus(errMsg(err), 'bad');
      } finally {
        importSubmit.disabled = false;
      }
    });
  }

  // ---------------------------------------------------------------------------
  // Help
  // ---------------------------------------------------------------------------
  function openHelpModal() {
    var w = themeWords();
    openModal(
      modalHead('它是怎么运作的', '说明') +
      '<div class="help-section"><h3>把祝福' + (w.object === '灯河' ? '挂进灯里' : '挂在树上') + '</h3>' +
        '<p>这是一个<b>没有服务器</b>的冬日信箱。' + esc(w.object) + '、私钥、收到的' + esc(w.letter) + '、本地存稿和寄出的' + esc(w.letter) + '，全都只保存在你自己的浏览器里；站点本身只托管一份静态页面。</p>' +
        '<ul>' +
          '<li><b>' + esc(w.create) + '：</b>在你的浏览器里生成一对 EC 密钥。私钥只存在本机；请务必在「备份」里导出加密备份。</li>' +
          '<li><b>送邀请：</b>把邀请链接或海报发给朋友。二维码里是这个' + esc(w.entry) + '的公钥、' + esc(w.source) + '和拆封时刻，不含私钥。</li>' +
          '<li><b>写一封：</b>不用先拿邀请链接。朋友在首页点「写一封」，写下名字和文字，先以明文存在这台设备的「本地存稿」里；名字和写信时间就是这封' + esc(w.letter) + '的来处。</li>' +
          '<li><b>寄出：</b>选一封存稿点「寄给' + esc(w.owner) + '」，贴上你的邀请链接，才会在本机用你的公钥加密，得到一张带二维码的贺卡和一段以 XT1. 开头的密文字段。贺卡图片只显示 To、贴纸/素材装饰和二维码，不显示正文、发信人、时间或' + esc(w.object) + '名。生成贺卡后还能换长宽比、改底色、从素材包里添加自由素材，以及拖动、缩放、旋转、删除固定贴纸和素材；固定贴纸也可在写信时先选。</li>' +
          '<li><b>挂' + esc(w.letter) + '：</b>朋友把贺卡或密文字段用微信/QQ 发给你；你在' + esc(w.entry) + '页面点「导入回信」，上传图片或粘贴字段，' + esc(w.letter) + '就会' + esc(w.hang) + '。</li>' +
        '</ul></div>' +
      '<div class="help-section"><h3>存稿和寄出为什么要分开</h3>' +
        '<p>写下来的文字先只给写信的人自己看，所以不需要加密，也不需要先拿邀请。存稿是明文的，只存在本机；点「寄给' + esc(w.owner) + '」时才询问邀请链接，并在本机用' + esc(w.owner) + '公钥把它封成贺卡。这里没有服务器替你传信，微信/QQ只当信封。贺卡正面只有 To、贴纸/素材装饰和二维码，不显示留言原文、发信人、时间或' + esc(w.object) + '名；二维码和密文字段是加密后的内容，只有拥有私钥的' + esc(w.owner) + '能拆开。贺卡的长宽比、底色和自由素材会随卡片一起保存在本机寄件箱里。</p></div>' +
      '<div class="help-section"><h3>拆封时刻</h3>' +
        '<p>倒计时读取这台设备的本地时间，不联网校时。到点前，' + esc(w.entry) + '里的' + esc(w.letter) + '保持封存，页面里不会显示正文，也没有提前拆开的入口；到点后自动解封。注意：这只是页面逻辑，不是密码学时间锁，修改本机时间或直接操作本地数据不在防护范围内。</p></div>' +
      '<div class="help-section"><h3>边界与注意事项</h3>' +
        '<ul>' +
          '<li>正文最多 ' + Core.MAX_TEXT_CHARS + ' 个字符、' + Core.MAX_TEXT_BYTES + ' 字节；发信人名字最多 ' + Core.MAX_NAME_CHARS + ' 个字符。贺卡支持 3:4、4:5、1:1、9:16 四种长宽比，可改底色，最多放 ' + Art.MAX_DECORATIONS + ' 个自由素材和 ' + Art.MAX_STICKERS + ' 张固定贴纸；素材只来自本地 assets 文件夹、页面内联挂饰和主题中已审核的 emoji；暂不支持发送图片、语音和视频。</li>' +
          '<li>清除站点数据、换浏览器或换设备前，请先导出口令加密的备份；没有备份就无法找回' + esc(w.object) + '和私钥。</li>' +
          '<li>发信人的名字是自己填写的，没有身份核验；' + esc(w.owner) + '可以删除任意本地' + esc(w.letter) + '或整个' + esc(w.object) + '。</li>' +
          '<li>贺卡二维码可能在微信/QQ 压缩后变得难扫；请优先保存原图，扫不出来时请朋友复制「密文字段」。</li>' +
          '<li>这张页面不发起网络请求、不统计、不加载外部字体与图片。请从 HTTPS 地址访问；在本地文件或某些内置浏览器中，WebCrypto、IndexedDB 或保存功能可能不可用。</li>' +
        '</ul></div>' +
      '<p class="modal-note">《' + esc(w.brand) + '》以 GPL-3.0-or-later 发布。源码和第三方组件许可见仓库文件。</p>');
  }

  // ---------------------------------------------------------------------------
  // Actions
  // ---------------------------------------------------------------------------
  async function handleAction(action, el, event) {
    switch (action) {
      case 'close-modal': closeModal(); return;
      case 'open-help': openHelpModal(); return;
      case 'start-write-from-invite': {
        var hint = el.getAttribute('data-token');
        try { if (hint) window.sessionStorage.setItem('shuxia_invite_hint_v1', hint); } catch (e) { /* ignore */ }
        location.hash = '#/write';
        return;
      }
      case 'open-backup': await openBackupModal(); return;
      case 'open-create': openCreateModal(); return;
      case 'open-promo': await openPromoModal(); return;
      case 'pick-site-theme': {
        var siteThemeId = Themes.normalizeId(el.getAttribute('data-theme-id'));
        var siteStyleId = Themes.normalizeStyleId(siteThemeId, el.getAttribute('data-style-id'));
        saveSiteThemeSelection(siteThemeId, siteStyleId);
        var pickedSiteTheme = Themes.apply(siteThemeId, siteStyleId);
        closeModal(true);
        toast('主题已经换成「' + ((pickedSiteTheme && pickedSiteTheme.name) || '') + ' · ' + ((pickedSiteTheme && pickedSiteTheme.styleName) || '') + '」。');
        renderRoute();
        return;
      }
      case 'pick-tree-theme': {
        var pickedTreeId = el.getAttribute('data-tree-id');
        var pickedTree = await Store.getTree(pickedTreeId);
        if (!pickedTree) { toast('找不到这棵树。', true); return; }
        var pickedThemeId = Themes.normalizeId(el.getAttribute('data-theme-id'));
        var pickedStyleId = Themes.normalizeStyleId(pickedThemeId, el.getAttribute('data-style-id'));
        if (pickedTree.themeId === pickedThemeId && pickedTree.styleId === pickedStyleId) {
          closeModal(true);
          return;
        }
        var updatedTree = {};
        Object.keys(pickedTree).forEach(function (key) { updatedTree[key] = pickedTree[key]; });
        updatedTree.themeId = pickedThemeId;
        updatedTree.styleId = pickedStyleId;
        await Store.putTree(updatedTree);
        closeModal(true);
        toast('主题已经换了。');
        renderRoute();
        return;
      }
      case 'open-switch-theme': {
        var switchTree = await Store.getTree(el.getAttribute('data-tree-id'));
        if (!switchTree) { toast('找不到这棵树。', true); return; }
        await openSwitchThemeModal(switchTree); return;
      }
      case 'open-share': await openShareModal(el.getAttribute('data-tree-id')); return;
      case 'open-import': {
        var tree = await Store.getTree(el.getAttribute('data-tree-id'));
        if (!tree) { toast('找不到这棵树。', true); return; }
        openImportModal(tree); return;
      }
      case 'open-letter': await handleOpenLetter(el.getAttribute('data-tree-id'), el.getAttribute('data-message-id')); return;
      case 'enter-decorate': {
        var decoTree = await Store.getTree(el.getAttribute('data-tree-id'));
        if (!decoTree) { toast('找不到这棵树。', true); return; }
        decorModeTreeId = decoTree.id;
        renderRoute({ keepScroll: true });
        return;
      }
      case 'exit-decorate': {
        decorModeTreeId = '';
        renderRoute({ keepScroll: true });
        return;
      }
      case 'add-deco': {
        var decoAddTree = await Store.getTree(el.getAttribute('data-tree-id'));
        if (!decoAddTree) { toast('找不到这棵树。', true); return; }
        var decoAddTheme = Themes.current();
        var decoKind = el.getAttribute('data-kind');
        if (themeOrnaments(decoAddTheme).indexOf(decoKind) === -1) { toast('这枚挂饰不属于现在的主题。', true); return; }
        if (!Decor.addExtra(decoAddTree, decoAddTheme, decoKind)) { toast('自己加的挂饰已经放满了（最多 ' + Decor.MAX_EXTRAS + ' 枚）。', true); return; }
        await Store.putTree(decoAddTree);
        if (decorModeTreeId !== decoAddTree.id) return;
        renderRoute({ keepScroll: true });
        return;
      }
      case 'remove-deco': {
        var decoRmTree = await Store.getTree(el.getAttribute('data-tree-id'));
        if (!decoRmTree) { toast('找不到这棵树。', true); return; }
        Decor.removeExtra(decoRmTree, Themes.current(), el.getAttribute('data-deco-id'));
        await Store.putTree(decoRmTree);
        if (decorModeTreeId !== decoRmTree.id) return;
        renderRoute({ keepScroll: true });
        return;
      }
      case 'auto-decor-positions': {
        var decoAutoTree = await Store.getTree(el.getAttribute('data-tree-id'));
        if (!decoAutoTree) { toast('找不到这棵树。', true); return; }
        Decor.clearPositions(decoAutoTree, Themes.current());
        await Store.putTree(decoAutoTree);
        if (decorModeTreeId !== decoAutoTree.id) return;
        renderRoute({ keepScroll: true });
        toast('挂饰回到自动位置了。');
        return;
      }
      case 'clear-decor-extras': {
        var decoClearId = el.getAttribute('data-tree-id');
        openConfirm({
          title: '收走自己加的挂饰？', confirmText: '收走挂饰',
          message: '这棵树上你自己加的挂饰会被收走；信、密钥、拆封时间和手动摆好的挂饰位置都还在。',
          onConfirm: async function () {
            closeModal(true);
            var t = await Store.getTree(decoClearId);
            if (t) { Decor.clearExtras(t, Themes.current()); await Store.putTree(t); }
            toast('自己加的挂饰已经收走。');
            if (decorModeTreeId === decoClearId) renderRoute({ keepScroll: true });
            else renderRoute();
          }
        });
        return;
      }
      case 'reset-deco': {
        var decoResetId = el.getAttribute('data-tree-id');
        openConfirm({
          title: '恢复默认布置？', confirmText: '恢复默认',
          message: '这棵树在现在的主题里的手动位置和自己加的挂饰都会清掉，回到默认的样子。信、密钥和拆封时间不受影响。',
          onConfirm: async function () {
            closeModal(true);
            var t = await Store.getTree(decoResetId);
            if (t) { Decor.reset(t, Themes.current()); await Store.putTree(t); }
            toast('已经恢复默认布置。');
            if (decorModeTreeId === decoResetId) renderRoute({ keepScroll: true });
            else renderRoute();
          }
        });
        return;
      }
      case 'delete-tree': {
        var treeId = el.getAttribute('data-tree-id');
        var treeToDelete = await Store.getTree(treeId);
        if (!treeToDelete) { toast('找不到这棵树。', true); return; }
        openConfirm({
          title: '删除这棵树？', danger: true, confirmText: '删除这棵树',
          message: '「' + treeToDelete.treeName + '」的私钥、树上所有信和它的本地记录都会从这台设备上删除。没有备份就找不回来。',
          onConfirm: async function () {
            closeModal(true);
            await Store.deleteTree(treeId);
            toast('这棵树已经从这台设备上删除。');
            if (location.hash === '#/') renderRoute(); else location.hash = '#/';
          }
        });
        return;
      }
      case 'delete-message': {
        var mTreeId = el.getAttribute('data-tree-id');
        var messageId = el.getAttribute('data-message-id');
        openConfirm({
          title: '把这封信从树上取下？', danger: true, confirmText: '取下这封信',
          message: '这封信的本地记录会从树上移除；如果朋友还留着贺卡或密文字段，以后仍可以重新导入。',
          onConfirm: async function () {
            closeModal(true);
            await Store.deleteMessage(messageId);
            toast('信已经取下。');
            renderRoute();
          }
        });
        return;
      }
      case 'open-seal-draft': await openSealDraftModal(el.getAttribute('data-id')); return;
      case 'delete-draft': {
        var draftId = el.getAttribute('data-id');
        openConfirm({
          title: '删除这封存稿？', danger: true, confirmText: '删除存稿',
          message: '这封信还只存在这台设备的本地存稿里，删除后无法找回。',
          onConfirm: async function () {
            closeModal(true);
            await Store.deleteDraft(draftId);
            toast('存稿已经删除。');
            if (location.hash === '#/write/' + encodeURIComponent(draftId)) location.hash = '#/write';
            else renderRoute();
          }
        });
        return;
      }
      case 'delete-outbox': {
        var outId = el.getAttribute('data-id');
        openConfirm({
          title: '删除这封寄出的信？', danger: true, confirmText: '删除',
          message: '它只会从你的本地寄件箱里消失；你已发给树主的贺卡或密文字段不会被远程删除。',
          onConfirm: async function () {
            closeModal(true);
            await Store.deleteOutbox(outId);
            toast('已从寄件箱删除。');
            renderRoute();
          }
        });
        return;
      }
      case 'toggle-result-sticker': {
        if (!activeCardEditor || activeCardEditor.recId !== el.getAttribute('data-id')) {
          toast('找不到这封寄出的信。', true);
          return;
        }
        await activeCardEditor.toggleSticker(el.getAttribute('data-sticker'));
        return;
      }
      case 'set-card-ratio': {
        if (!activeCardEditor || activeCardEditor.recId !== el.getAttribute('data-id')) {
          toast('找不到这封寄出的信。', true);
          return;
        }
        await activeCardEditor.setRatio(el.getAttribute('data-ratio'));
        return;
      }
      case 'reset-card-color': {
        if (!activeCardEditor || activeCardEditor.recId !== el.getAttribute('data-id')) {
          toast('找不到这封寄出的信。', true);
          return;
        }
        await activeCardEditor.setPaper('');
        return;
      }
      case 'switch-card-pack': {
        if (!activeCardEditor) return;
        activeCardEditor.setPack(el.getAttribute('data-pack'));
        return;
      }
      case 'add-card-decoration': {
        if (!activeCardEditor || activeCardEditor.recId !== el.getAttribute('data-id')) {
          toast('找不到这封寄出的信。', true);
          return;
        }
        await activeCardEditor.addDecoration(el.getAttribute('data-pack'), el.getAttribute('data-asset'));
        return;
      }
      case 'move-layer': {
        if (!activeCardEditor) return;
        await activeCardEditor.moveLayer(el.getAttribute('data-order'));
        return;
      }
      case 'confirm-yes': {
        var fn = pendingConfirm;
        pendingConfirm = null;
        if (typeof fn === 'function') await fn();
        return;
      }
      case 'confirm-import': {
        var p = pendingImport;
        pendingImport = null;
        if (!p) { closeModal(); return; }
        var existing = await Store.getMessage(p.dec.id);
        if (existing) { closeModal(true); toast('这封信已经在这台设备上了。'); return; }
        await Store.putMessage({ id: p.dec.id, treeId: p.treeId, field: p.field, receivedAt: Date.now() });
        closeModal(true);
        toast('信已经挂到树上了。');
        renderRoute();
        return;
      }
      case 'copy-target': {
        var target = document.getElementById(el.getAttribute('data-target'));
        if (!target) { toast('找不到要复制的内容。', true); return; }
        await copyText(typeof target.value === 'string' ? target.value : target.textContent);
        toast('已经复制。');
        return;
      }
      case 'copy-outbox-field': {
        var records = await Store.getAllOutbox();
        var found = records.find(function (r) { return r.id === el.getAttribute('data-id'); });
        if (!found) { toast('找不到这封寄出的信。', true); return; }
        await copyText(found.field);
        toast('密文字段已经复制。');
        return;
      }
      case 'download-poster': {
        var poster = posters.get(el.getAttribute('data-poster-key'));
        if (!poster) { toast('海报还没有生成，请重新打开。', true); return; }
        var downloaded = await downloadCanvas(poster.canvas, poster.filename);
        if (downloaded) toast('开始保存海报。');
        return;
      }
      case 'share-result': {
        var sharePoster = posters.get(el.getAttribute('data-poster-key'));
        if (!sharePoster) { toast('贺卡还没有生成。', true); return; }
        await shareCanvas(sharePoster.canvas, sharePoster.filename);
        return;
      }
      default:
        return;
    }
  }

  // ---------------------------------------------------------------------------
  // Routing + boot
  // ---------------------------------------------------------------------------
  async function renderRoute(options) {
    options = options || {};
    var keepScroll = !!options.keepScroll;
    var scrollBefore = keepScroll ? (window.pageYOffset || document.documentElement.scrollTop || 0) : 0;
    var seq = ++routeSeq;
    stopTicker();
    closeModal(true);
    posters.clear();
    pendingImport = null;
    activeCardEditor = null;
    decorDrag = null;
    var route;
    try { route = parseRoute(); }
    catch (e) { appEl.innerHTML = errorView('这页打不开', '地址格式不对。'); return; }
    if (!(route.name === 'tree' && route.id === decorModeTreeId)) decorModeTreeId = '';
    applyChrome(applySiteTheme());
    appEl.innerHTML = loadingHtml();
    try {
      switch (route.name) {
        case 'home': await routeHome(seq); break;
        case 'tree': await routeTree(seq, route.id); break;
        case 'invite': await routeInvite(seq, route.token); break;
        case 'compose': {
          try { window.sessionStorage.setItem('shuxia_invite_hint_v1', route.token); } catch (e) { /* ignore */ }
          location.hash = '#/write';
          return;
        }
        case 'import': await routeImport(seq, route.field); break;
        case 'write': await routeWrite(seq, route.id); break;
        case 'result': await routeResult(seq, route.id); break;
        case 'outbox': await routeOutbox(seq); break;
        default: {
          var wl = themeWords();
          document.title = '找不到这页 · ' + wl.brand;
          appEl.innerHTML = errorView('雪地里没有这页', '你打开的地址不存在。可以回到我的' + wl.object + '重新开始。');
          break;
        }
      }
      if (seq === routeSeq) window.scrollTo(0, keepScroll ? scrollBefore : 0);
    } catch (e) {
      if (seq !== routeSeq) return;
      var we = themeWords();
      document.title = '这一页出了点问题 · ' + we.brand;
      appEl.innerHTML = errorView('这一页出了点问题', errMsg(e));
    }
  }

  function startApp() {
    initSnow();
    document.addEventListener('click', function (e) {
      if (decorModeTreeId) {
        var decorHit = e.target.closest ? e.target.closest('.tree-panel.is-decorating [data-message-id], .tree-panel.is-decorating [data-deco-id]') : null;
        if (decorHit) { e.preventDefault(); return; }
      }
      var brandClicked = e.target.closest ? e.target.closest('.brand') : null;
      if (brandClicked && !e.defaultPrevented && e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey && parseRoute().name === 'home') {
        e.preventDefault();
        openSiteThemeModal().catch(function (err) { toast(errMsg(err), true); });
        return;
      }
      var el = e.target.closest ? e.target.closest('[data-action]') : null;
      if (!el) return;
      if (el.tagName === 'A') return;
      if (el.disabled) return;
      if (e.type === 'click') { if (el.tagName === 'BUTTON' || el.getAttribute('role') === 'button') e.preventDefault(); }
      var action = el.getAttribute('data-action');
      Promise.resolve().then(function () { return handleAction(action, el, e); }).catch(function (err) { toast(errMsg(err), true); });
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && !modalRoot.hidden) closeModal();
    });
    document.addEventListener('pointerdown', onDecorPointerDown);
    document.addEventListener('pointermove', onDecorPointerMove, { passive: false });
    document.addEventListener('pointerup', onDecorPointerUp);
    document.addEventListener('pointercancel', onDecorPointerCancel);
    window.addEventListener('hashchange', function () { renderRoute(); });
    renderRoute();
  }

  function init() {
    var ready = (Art && typeof Art.loadAssetRegistry === 'function') ? Art.loadAssetRegistry() : Promise.resolve();
    Promise.all([
      ensureSiteTheme(),
      ready.catch(function () { return null; })
    ]).then(startApp, function (err) {
      appEl.innerHTML = errorView('这一页出了点问题', errMsg(err));
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
