/*!
 * 灯河 / stages.js
 * Copyright (C) 2026 树下 contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 *
 * Stage renderer registry. Each style package registers one or more stage
 * renderers by id (tree, lantern, ...), and the app renders whichever stage
 * the active theme + style resolves to.
 */
(function (root) {
  'use strict';

  var stages = Object.create(null);

  function register(name, renderer) {
    if (typeof name !== 'string' || !name) throw new Error('舞台名称不合法。');
    if (typeof renderer !== 'function') throw new Error('舞台渲染器必须是函数：' + name);
    stages[name] = renderer;
  }

  function has(name) { return typeof stages[name] === 'function'; }

  function render(items, theme, options) {
    if (!theme) return '';
    var name = theme.stage || (theme.tree ? 'tree' : '');
    var renderer = stages[name];
    if (typeof renderer !== 'function') {
      return '<div class="stage-missing"><p>这个样式还没有注册舞台：' + String(name || '未命名') + '</p></div>';
    }
    return renderer(items || [], theme, options || {});
  }

  function list() { return Object.keys(stages); }

  root.ShuxiaStages = {
    register: register,
    has: has,
    render: render,
    list: list
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
