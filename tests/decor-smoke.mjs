// Browser smoke test for 布置模式 (decor.js + decor.css).
// Requires the same local server and headless Edge as browser-smoke.mjs:
//   CDP_URL=http://127.0.0.1:9333 APP_URL=http://127.0.0.1:8787/ node tests/decor-smoke.mjs
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';

const CDP_URL = process.env.CDP_URL || 'http://127.0.0.1:9333';
const APP_URL = process.env.APP_URL || 'http://127.0.0.1:8787/';
const ARTIFACTS = path.resolve('tests/artifacts-decor');
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

class Cdp {
  constructor(wsUrl) { this.wsUrl = wsUrl; this.nextId = 1; this.pending = new Map(); this.events = new Map(); this.listeners = []; }
  async open() {
    this.ws = new WebSocket(this.wsUrl);
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('CDP websocket open timeout')), 10000);
      this.ws.addEventListener('open', () => { clearTimeout(timer); resolve(); }, { once: true });
      this.ws.addEventListener('error', () => { clearTimeout(timer); reject(new Error('CDP websocket error')); }, { once: true });
    });
    this.ws.addEventListener('message', (event) => {
      const message = JSON.parse(String(event.data));
      if (message.id) {
        const entry = this.pending.get(message.id);
        if (!entry) return;
        this.pending.delete(message.id);
        if (message.error) entry.reject(new Error(message.error.message + ' (' + message.error.code + ')'));
        else entry.resolve(message.result);
        return;
      }
      (this.events.get(message.method) || []).push(message.params);
      this.listeners.forEach((fn) => fn(message.method, message.params));
    });
    this.ws.addEventListener('close', () => {
      for (const entry of this.pending.values()) entry.reject(new Error('CDP websocket closed'));
      this.pending.clear();
    });
  }
  on(fn) { this.listeners.push(fn); }
  send(method, params = {}, timeoutMs = 20000) {
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => { this.pending.delete(id); reject(new Error('CDP timeout: ' + method)); }, timeoutMs);
      this.pending.set(id, {
        resolve: (value) => { clearTimeout(timer); resolve(value); },
        reject: (error) => { clearTimeout(timer); reject(error); }
      });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
  close() { try { this.ws.close(); } catch { /* ignore */ } }
}

class Page {
  constructor(cdp, label) { this.cdp = cdp; this.label = label; this.errors = []; }
  async init() {
    this.cdp.on((method, params) => {
      if (method === 'Runtime.exceptionThrown') {
        this.errors.push('exception: ' + (params.exceptionDetails?.exception?.description || params.exceptionDetails?.text || 'unknown'));
      } else if (method === 'Runtime.consoleAPICalled' && params.type === 'error') {
        this.errors.push('console: ' + (params.args || []).map((a) => a.value ?? a.description ?? '').join(' '));
      } else if (method === 'Log.entryAdded' && params.entry.level === 'error') {
        this.errors.push('log: ' + params.entry.text);
      }
    });
    await this.cdp.send('Page.enable');
    await this.cdp.send('Runtime.enable');
    await this.cdp.send('Log.enable');
  }
  async eval(expression) {
    const result = await this.cdp.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true, userGesture: true });
    if (result.exceptionDetails) throw new Error('[' + this.label + '] eval failed: ' + (result.exceptionDetails.exception?.description || result.exceptionDetails.text));
    return result.result.value;
  }
  async waitFor(expression, label = expression, timeoutMs = 15000) {
    const started = Date.now();
    let last;
    while (Date.now() - started < timeoutMs) {
      try { last = await this.eval('Boolean(' + expression + ')'); if (last) return; } catch (error) { last = error.message; }
      await sleep(120);
    }
    throw new Error('[' + this.label + '] timeout waiting for ' + label + ' last=' + last + ' errors=' + this.errors.join(' | '));
  }
  async navigate(url) {
    await this.cdp.send('Page.navigate', { url });
    await this.waitFor("document.readyState === 'complete'", 'document ready');
  }
  async reload() {
    await this.cdp.send('Page.reload');
    await sleep(150);
    await this.waitFor("document.readyState === 'complete'", 'reload ready');
  }
  async screenshot(name) {
    const shot = await this.cdp.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
    await writeFile(path.join(ARTIFACTS, name), Buffer.from(shot.data, 'base64'));
  }
}

async function waitValue(fn, label, timeoutMs = 15000) {
  const started = Date.now();
  let last;
  while (Date.now() - started < timeoutMs) {
    last = await fn();
    if (last) return last;
    await sleep(140);
  }
  throw new Error('timeout waiting for value: ' + label + ' last=' + JSON.stringify(last));
}

async function main() {
  await mkdir(ARTIFACTS, { recursive: true });
  const version = await (await fetch(CDP_URL + '/json/version')).json();
  const browser = new Cdp(version.webSocketDebuggerUrl);
  await browser.open();
  const { browserContextId } = await browser.send('Target.createBrowserContext', { disposeOnDetach: false });
  const { targetId } = await browser.send('Target.createTarget', { url: 'about:blank', browserContextId });
  let info;
  for (let i = 0; i < 50; i++) {
    info = (await (await fetch(CDP_URL + '/json/list')).json()).find((t) => t.id === targetId);
    if (info) break;
    await sleep(100);
  }
  if (!info) throw new Error('Target not found');
  const cdp = new Cdp(info.webSocketDebuggerUrl);
  await cdp.open();
  const page = new Page(cdp, 'decor');
  await page.init();
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1365, height: 1000, deviceScaleFactor: 1, mobile: false });
  const checks = [];
  const ok = (name) => { checks.push(name); console.log('  ok  ' + name); };
  try {
    await page.navigate(APP_URL);
    await page.waitFor("document.querySelector('[data-action=\"open-create\"]')", 'home');
    await page.eval("document.querySelector('[data-action=\"open-create\"]').click(); true");
    await page.waitFor("document.querySelector('#create-form')", 'create form');
    await page.eval("(() => { const set = (s, v) => { const el = document.querySelector(s); el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); }; set('#create-owner', '布置测试'); set('#create-name', '布置测试树'); return true; })()");
    await page.eval("document.querySelector('#create-form').requestSubmit(); true");
    await page.waitFor("location.hash.startsWith('#/tree/tx_') && document.querySelector('.tree-layout')", 'tree created', 20000);
    const treeId = await page.eval("location.hash.split('/')[2]");
    ok('tree created: ' + treeId);

    await page.eval(`(async () => {
      const tree = await ShuxiaStore.getTree(${JSON.stringify(treeId)});
      const seeds = [['小鹿', '圣诞快乐，愿你被这世界温柔以待。', 'gift'], ['阿草', '愿你来年顺遂，平安喜乐。', 'star']];
      window.__decorSeen = [];
      for (const [name, text, orn] of seeds) {
        const r = await ShuxiaCore.encryptMessage({ tree, senderName: name, text, ornament: orn });
        await ShuxiaStore.putMessage({ id: r.messageId, treeId: tree.id, field: r.field, receivedAt: Date.now() });
        window.__decorSeen.push(r.messageId);
      }
      return window.__decorSeen;
    })()`);
    await page.reload();
    await page.waitFor("document.querySelectorAll('.tree-panel .ornament[data-message-id]').length === 2", 'two ornaments', 20000);
    const before = await page.eval("Array.from(document.querySelectorAll('.tree-panel .ornament[data-message-id]')).map(function (el) { return { id: el.dataset.messageId, x: el.style.getPropertyValue('--x'), y: el.style.getPropertyValue('--y') }; })");
    ok('two letters render as stage ornaments before decorating');

    await page.eval("document.querySelector('[data-action=\"enter-decorate\"]').click(); true");
    await page.waitFor("document.querySelector('.tree-panel.is-decorating') && document.querySelector('.decor-panel') && document.querySelector('.decor-badge')", 'decor mode');
    const chipInfo = await page.eval("({ chips: document.querySelectorAll('.decor-chip').length, badge: document.querySelector('.decor-badge').textContent, caption: document.querySelector('.tree-caption').textContent })");
    if (!(chipInfo.chips >= 4) || !chipInfo.badge.includes('布置中') || !chipInfo.caption.includes('拖动')) throw new Error('decor mode chrome wrong: ' + JSON.stringify(chipInfo));
    ok('decor mode opens with ' + chipInfo.chips + ' palette ornaments');
    await page.screenshot('decor-christmas-on.png');

    // Drag the first letter's ornament by +90 / +55 px.
    const firstId = before[0].id;
    async function dragSelector(selector, dx, dy) {
      const rect = await page.eval(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (!el) throw new Error('missing ${selector}'); el.scrollIntoView({ block: 'center', inline: 'center' }); const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height }; })()`);
      await sleep(200);
      const x1 = rect.x, y1 = rect.y, x2 = x1 + dx, y2 = y1 + dy;
      await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: x1, y: y1, button: 'none' });
      await cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: x1, y: y1, button: 'left', clickCount: 1 });
      for (let i = 1; i <= 8; i++) {
        await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: x1 + (x2 - x1) * i / 8, y: y1 + (y2 - y1) * i / 8, button: 'left', buttons: 1 });
        await sleep(20);
      }
      await cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: x2, y: y2, button: 'left', clickCount: 1 });
    }
    const getLayout = () => page.eval(`ShuxiaStore.getTree(${JSON.stringify(treeId)}).then(function (t) { return (t.decor && t.decor['christmas:tree']) || null; })`);
    await dragSelector('.tree-panel [data-message-id="' + firstId + '"]', 90, 55);
    const moved = await waitValue(async () => {
      const layout = await getLayout();
      return layout && layout.positions && layout.positions[firstId] ? layout.positions[firstId] : null;
    }, 'stored manual position');
    await page.waitFor("!document.querySelector('.is-dragging') && document.querySelector('.tree-panel.is-decorating') && !!document.querySelector('.tree-panel [data-message-id=\"" + firstId + "\"]')", 'drag rerender settled');
    const afterDragStyle = await page.eval("(() => { const el = document.querySelector('.tree-panel [data-message-id=\"" + firstId + "\"]'); return el ? { x: el.style.getPropertyValue('--x'), y: el.style.getPropertyValue('--y'), dragging: document.querySelectorAll('.is-dragging').length } : null; })()");
    if (!afterDragStyle) throw new Error('dragged ornament disappeared after save');
    if (await page.eval("!!document.querySelector('#modal-root:not([hidden]) .modal-backdrop, #modal-root:not([hidden]) .modal')")) throw new Error('dragging opened a modal');
    ok('letter ornament drag persisted: ' + JSON.stringify(moved));
    await page.screenshot('decor-christmas-after-drag.png');

    // Add an extra ornament, drag it, then remove it.
    const chipKind = await page.eval("document.querySelector('.decor-chip').dataset.kind");
    await page.eval("document.querySelector('.decor-chip').click(); true");
    await page.waitFor("document.querySelectorAll('.tree-panel .deco-extra').length === 1 && document.querySelectorAll('.decor-extras .decor-extra-row').length === 1", 'extra added');
    const extra = (await getLayout()).extras[0];
    if (!extra || !extra.id || extra.kind !== chipKind) throw new Error('extra not stored: ' + JSON.stringify(extra));
    ok('palette adds a decorative ornament: ' + extra.id);
    await page.screenshot('decor-christmas-extra.png');
    await dragSelector('.tree-panel [data-deco-id="' + extra.id + '"]', -70, 30);
    const movedExtra = await waitValue(async () => {
      const layout = await getLayout();
      const found = layout && layout.extras && layout.extras.find((e) => e.id === extra.id);
      return found && (found.x !== extra.x || found.y !== extra.y) ? found : null;
    }, 'extra moved');
    await sleep(250);
    await page.eval("(() => { const btn = document.querySelector('.decor-remove'); if (!btn) throw new Error('no remove button'); btn.click(); return true; })()");
    await page.waitFor("document.querySelectorAll('.tree-panel .deco-extra').length === 0 && document.querySelectorAll('.decor-extras .decor-extra-row').length === 0", 'extra removed');
    const afterRemove = await getLayout();
    if (afterRemove.extras.length !== 0) throw new Error('extra removal did not persist');
    ok('extra dragged and removed: ' + JSON.stringify(movedExtra));

    // Reset positions only, then reset everything through the confirm modal.
    await page.eval("document.querySelector('[data-action=\"auto-decor-positions\"]').click(); true");
    await page.waitFor("document.querySelector('.tree-panel.is-decorating') && !document.querySelector('[data-action=\"auto-decor-positions\"]')", 'positions cleared');
    const autoLayout = await getLayout();
    if (Object.keys(autoLayout.positions || {}).length !== 0) throw new Error('auto positions did not clear manual positions');
    const restored = await page.eval("(() => { const el = document.querySelector('.tree-panel [data-message-id=\"" + firstId + "\"]'); return { x: el.style.getPropertyValue('--x'), y: el.style.getPropertyValue('--y') }; })()");
    if (restored.x !== before[0].x || restored.y !== before[0].y) throw new Error('auto position did not restore original slot: ' + JSON.stringify(restored) + ' vs ' + JSON.stringify(before[0]));
    ok('挂饰回到自动位置 restores the slot-based layout');

    await page.eval("document.querySelector('.decor-chip').click(); true");
    await page.waitFor("document.querySelectorAll('.tree-panel .deco-extra').length === 1", 'extra again');
    await page.eval("document.querySelector('[data-action=\"reset-deco\"]').click(); true");
    await page.waitFor("document.querySelector('#modal-root [data-action=\"confirm-yes\"]')", 'reset confirm');
    await page.eval("document.querySelector('#modal-root [data-action=\"confirm-yes\"]').click(); true");
    await page.waitFor("document.querySelectorAll('.tree-panel .deco-extra').length === 0 && !document.querySelector('[data-action=\"reset-deco\"]')", 'reset done');
    const afterReset = await getLayout();
    if (afterReset && (Object.keys(afterReset.positions).length || afterReset.extras.length)) throw new Error('reset left layout behind: ' + JSON.stringify(afterReset));
    ok('恢复默认布置 clears this style layout after confirmation');

    // Add decoration again, leave decor mode, reload: it should still be on the tree.
    await page.eval("document.querySelector('.decor-chip').click(); true");
    await page.waitFor("document.querySelectorAll('.tree-panel .deco-extra').length === 1", 'extra for persistence');
    await page.eval("document.querySelector('[data-action=\"exit-decorate\"]').click(); true");
    await page.waitFor("!document.querySelector('.tree-panel.is-decorating') && document.querySelectorAll('.tree-panel .deco-extra').length === 1", 'exit decor mode');
    await page.reload();
    await page.waitFor("document.querySelectorAll('.tree-panel .deco-extra').length === 1", 'decoration persists after reload', 20000);
    ok('owner decorations stay on stage after leaving decor mode and reloading');
    await page.screenshot('decor-christmas-owner-view.png');

    // Other three styles: switch the local tree, decorate one extra, verify renderer-specific extra classes.
    for (const [themeId, styleId, selector] of [
      ['newyear', 'lantern', '.lantern-deco.deco-extra'],
      ['birthday', 'spring', '.birthday-deco.deco-extra'],
      ['birthday', 'autumn', '.birthday-deco.deco-extra']
    ]) {
      await page.eval(`(async () => { const t = await ShuxiaStore.getTree(${JSON.stringify(treeId)}); t.themeId = ${JSON.stringify(themeId)}; t.styleId = ${JSON.stringify(styleId)}; await ShuxiaStore.putTree(t); return true; })()`);
      await page.reload();
      await page.waitFor(`location.hash.startsWith('#/tree/tx_') && document.documentElement.getAttribute('data-theme') === ${JSON.stringify(themeId)} && !!document.querySelector('.tree-layout')`, 'theme loaded ' + themeId + ':' + styleId, 30000);
      await page.waitFor("!!document.querySelector('[data-action=\"enter-decorate\"]')", 'decor button ' + styleId);
      await page.eval("document.querySelector('[data-action=\"enter-decorate\"]').click(); true");
      await page.waitFor("!!document.querySelector('.tree-panel.is-decorating') && !!document.querySelector('.decor-panel') && !document.querySelector('" + selector + "')", 'decor mode ' + styleId);
      const chips = await page.eval("Array.from(document.querySelectorAll('.decor-chip')).map(function (b) { return b.dataset.kind; })");
      if (!chips.length) throw new Error('no palette for ' + styleId);
      await page.eval("document.querySelector('.decor-chip').click(); true");
      await page.waitFor("document.querySelectorAll('" + selector + "').length === 1", 'extra rendered ' + styleId);
      const styleKey = styleId === 'lantern' ? 'newyear:lantern' : 'birthday:' + styleId;
      const layout = await page.eval(`ShuxiaStore.getTree(${JSON.stringify(treeId)}).then(function (t) { return (t.decor && t.decor[${JSON.stringify(styleKey)}]) || null; })`);
      if (!layout || layout.extras.length !== 1) throw new Error('layout not stored for ' + styleKey);
      ok(styleId + ' style decorates independently: ' + JSON.stringify(layout.extras[0]));
      await page.screenshot('decor-' + styleId + '-extra.png');
      await page.eval("document.querySelector('[data-action=\"exit-decorate\"]').click(); true");
      await page.waitFor("!document.querySelector('.tree-panel.is-decorating')", 'exit ' + styleId);
    }

    // Returning to christmas keeps its own layout and the original messages.
    await page.eval(`(async () => { const t = await ShuxiaStore.getTree(${JSON.stringify(treeId)}); t.themeId = 'christmas'; t.styleId = 'tree'; await ShuxiaStore.putTree(t); return true; })()`);
    await page.reload();
    await page.waitFor("document.documentElement.getAttribute('data-theme') === 'christmas' && document.querySelectorAll('.tree-panel .ornament[data-message-id]').length === 2", 'christmas again', 30000);
    const backExtra = await page.eval("document.querySelectorAll('.tree-panel .deco-extra').length");
    if (backExtra !== 1) throw new Error('christmas layout lost after theme round-trip');
    ok('returning to christmas keeps its own decoration and both letters');
    if (page.errors.length) throw new Error('page errors: ' + page.errors.join(' | '));
    console.log('decor browser test OK (' + checks.length + ' checks)');
  } finally {
    await browser.send('Browser.disposeBrowserContext', { browserContextId }).catch(() => {});
    cdp.close();
    browser.close();
  }
}

await main();
