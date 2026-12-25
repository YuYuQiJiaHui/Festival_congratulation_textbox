// Browser smoke test for 《树下》. Requires a running Chromium/Edge with --remote-debugging-port
// and the app served locally, e.g.:
//   python -m http.server 8787 --bind 127.0.0.1
//   msedge --headless=new --remote-debugging-port=9333 --user-data-dir=...
//   node tests/browser-smoke.mjs
// Optional env: CDP_URL=http://127.0.0.1:9333 APP_URL=http://127.0.0.1:8787/
import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';

const CDP_URL = process.env.CDP_URL || 'http://127.0.0.1:9333';
const APP_URL = process.env.APP_URL || 'http://127.0.0.1:8787/';
const ARTIFACTS = path.resolve('tests/artifacts');
const DOWNLOADS = path.join(ARTIFACTS, 'downloads');
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

class Cdp {
  constructor(wsUrl) {
    this.wsUrl = wsUrl;
    this.nextId = 1;
    this.pending = new Map();
    this.events = new Map();
    this.listeners = [];
  }
  async open() {
    this.ws = new WebSocket(this.wsUrl);
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('CDP websocket open timeout')), 10000);
      this.ws.addEventListener('open', () => { clearTimeout(timer); resolve(); }, { once: true });
      this.ws.addEventListener('error', (event) => { clearTimeout(timer); reject(new Error('CDP websocket error: ' + event.message)); }, { once: true });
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
      const list = this.events.get(message.method) || [];
      list.push(message.params);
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
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error('CDP timeout: ' + method));
      }, timeoutMs);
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
  constructor(cdp, label) {
    this.cdp = cdp;
    this.label = label;
    this.errors = [];
  }
  async init() {
    this.cdp.on((method, params) => {
      if (method === 'Runtime.exceptionThrown') {
        const details = params.exceptionDetails || {};
        this.errors.push('exception: ' + (details.exception?.description || details.text || 'unknown'));
      } else if (method === 'Runtime.consoleAPICalled' && params.type === 'error') {
        this.errors.push('console: ' + (params.args || []).map((a) => a.value ?? a.description ?? '').join(' '));
      } else if (method === 'Log.entryAdded' && params.entry.level === 'error') {
        this.errors.push('log: ' + params.entry.text + (params.entry.url ? ' @ ' + params.entry.url : ''));
      }
    });
    await this.cdp.send('Page.enable');
    await this.cdp.send('Runtime.enable');
    await this.cdp.send('Log.enable');
  }
  async eval(expression) {
    const result = await this.cdp.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true, userGesture: true });
    if (result.exceptionDetails) {
      throw new Error('[' + this.label + '] eval failed: ' + (result.exceptionDetails.exception?.description || result.exceptionDetails.text) + '\n' + expression.slice(0, 300));
    }
    return result.result.value;
  }
  async drag(x1, y1, x2, y2) {
    await this.cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: x1, y: y1, button: 'left', clickCount: 1 });
    for (let i = 1; i <= 4; i += 1) {
      await this.cdp.send('Input.dispatchMouseEvent', {
        type: 'mouseMoved',
        x: x1 + (x2 - x1) * i / 4,
        y: y1 + (y2 - y1) * i / 4,
        button: 'left',
        buttons: 1
      });
      await sleep(25);
    }
    await this.cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: x2, y: y2, button: 'left', clickCount: 1 });
  }
  async waitFor(expression, label = expression, timeoutMs = 15000) {
    const started = Date.now();
    let last;
    while (Date.now() - started < timeoutMs) {
      try {
        last = await this.eval('Boolean(' + expression + ')');
        if (last) return;
      } catch (error) { last = error.message; }
      await sleep(120);
    }
    let excerpt = '';
    try { excerpt = await this.eval("(document.body && document.body.innerText || '').slice(0, 240)"); } catch { /* ignore */ }
    throw new Error('[' + this.label + '] timeout waiting for ' + label + ' (last=' + last + ') errors=' + this.errors.join(' | ') + ' body=' + excerpt);
  }
  async navigate(url) {
    await this.cdp.send('Page.navigate', { url });
    await this.waitFor("document.readyState === 'complete'", 'document ready');
  }
  async screenshot(name, { width, height, mobile = false } = {}) {
    if (width && height) {
      await this.cdp.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile });
    }
    const shot = await this.cdp.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
    await writeFile(path.join(ARTIFACTS, name), Buffer.from(shot.data, 'base64'));
  }
}

async function newContext(browser, label, { width = 1365, height = 900, mobile = false } = {}) {
  const { browserContextId } = await browser.send('Target.createBrowserContext', { disposeOnDetach: false });
  const { targetId } = await browser.send('Target.createTarget', { url: 'about:blank', browserContextId });
  let info;
  for (let i = 0; i < 40; i++) {
    const list = await (await fetch(CDP_URL + '/json/list')).json();
    info = list.find((t) => t.id === targetId);
    if (info) break;
    await sleep(100);
  }
  if (!info) throw new Error('Target not found: ' + targetId);
  const cdp = new Cdp(info.webSocketDebuggerUrl);
  await cdp.open();
  const page = new Page(cdp, label);
  await page.init();
  await cdp.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile });
  await cdp.send('Page.setDownloadBehavior', { behavior: 'allow', downloadPath: DOWNLOADS }).catch(() => {});
  await browser.send('Browser.setDownloadBehavior', { behavior: 'allow', browserContextId, downloadPath: DOWNLOADS, eventsEnabled: true }).catch(() => {});
  return { browserContextId, targetId, page };
}

function setValueScript(selector, value) {
  return `(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (!el) throw new Error('missing ' + ${JSON.stringify(selector)}); el.value = ${JSON.stringify(value)}; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); return true; })()`;
}

async function uploadFile(page, selector, filePath) {
  await page.cdp.send('DOM.enable');
  const { root } = await page.cdp.send('DOM.getDocument', { depth: -1, pierce: true });
  const { nodeId } = await page.cdp.send('DOM.querySelector', { nodeId: root.nodeId, selector });
  if (!nodeId) throw new Error('File input not found: ' + selector);
  await page.cdp.send('DOM.setFileInputFiles', { nodeId, files: [filePath] });
}

async function run() {
  await rm(ARTIFACTS, { recursive: true, force: true });
  await mkdir(DOWNLOADS, { recursive: true });
  const version = await (await fetch(CDP_URL + '/json/version')).json();
  const browserCdp = new Cdp(version.webSocketDebuggerUrl);
  await browserCdp.open();
  browserCdp.on((method, params) => {
    if (method === 'Browser.downloadWillBegin') console.log('  download begins: ' + params.suggestedFilename);
    if (method === 'Browser.downloadProgress' && params.state !== 'inProgress') console.log('  download ' + params.state + ': ' + params.state);
  });
  const contexts = [];
  const checks = [];
  const ok = (name) => { checks.push(name); console.log('  ok  ' + name); };
  try {
    const owner = await newContext(browserCdp, 'owner');
    // Theme foundation: default theme applies, unknown IDs fall back, invite carries themeId.

    contexts.push(owner);
    const guest = await newContext(browserCdp, 'guest', { width: 390, height: 844, mobile: true });
    contexts.push(guest);
    const writer = await newContext(browserCdp, 'writer', { width: 390, height: 844, mobile: true });
    contexts.push(writer);

    // Writing starts from the home page, with no invitation needed.
    await writer.page.navigate(APP_URL);
    await writer.page.waitFor("document.querySelector('a[href=\"#/write\"]')", 'write entry');
    await writer.page.eval("document.querySelector('a[href=\"#/write\"]').click(); true");
    await writer.page.waitFor("location.hash === '#/write' && document.querySelector('#write-form')", 'write page');
    await writer.page.eval(setValueScript('#write-name', '阿草'));
    await writer.page.eval(setValueScript('#write-text', '写下的字先留在本机。'));
    for (const sticker of ['heart', 'star', 'snow', 'holly', 'bell', 'gift', 'candy']) {
      await writer.page.eval(`document.querySelector('input[name="sticker"][value="${sticker}"]').click(); true`);
    }
    const writerStickerCount = await writer.page.eval("document.querySelectorAll('input[name=\"sticker\"]:checked').length");
    if (writerStickerCount !== 6) throw new Error('sticker max not enforced: ' + writerStickerCount);
    if (await writer.page.eval("!!document.querySelector('#write-show-message')")) throw new Error('plaintext checkbox should be gone');
    await writer.page.eval("document.querySelector('#write-form').requestSubmit(); true");
    await writer.page.waitFor("location.hash.startsWith('#/write/dr_') && document.querySelector('#write-form .form-actions [data-action=open-seal-draft]')", 'draft saved');
    await writer.page.cdp.send('Page.reload');
    await writer.page.waitFor("document.querySelector('#write-form') && document.querySelector('#write-text').value === '写下的字先留在本机。'", 'draft persisted', 15000);
    const writerStickerPersisted = await writer.page.eval("document.querySelectorAll('input[name=\"sticker\"]:checked').length");
    if (writerStickerPersisted !== 6) throw new Error('stickers not persisted: ' + writerStickerPersisted);
    await writer.page.screenshot('writer-draft-mobile.png');
    ok('local draft saved and persists without invite');
    ok('sticker selection (max 6) saved with draft');

    // Home loads
    await owner.page.navigate(APP_URL);
    await owner.page.waitFor("document.querySelector('#app .view') && !document.querySelector('.view-loading')", 'home view');
    await owner.page.waitFor("document.querySelector('[data-action=\"open-create\"]')", 'create button');
    const themeState = await owner.page.eval("(() => ({ id: document.documentElement.getAttribute('data-theme'), pageBg: getComputedStyle(document.documentElement).getPropertyValue('--page-bg').trim(), meta: (document.querySelector('meta[name=\"theme-color\"]') || {}).content || '', has: !!(window.ShuxiaThemes && window.ShuxiaThemes.has('christmas')), fallback: window.ShuxiaThemes ? window.ShuxiaThemes.get('not-a-theme').id : '' }))()");
    if (themeState.id !== 'christmas' || themeState.pageBg.indexOf('gradient') === -1 || themeState.meta !== '#07110c' || !themeState.has || themeState.fallback !== 'christmas') throw new Error('theme foundation state wrong: ' + JSON.stringify(themeState));
    ok('theme foundation applies + unknown theme falls back');
    const audioState = await owner.page.eval("(() => ({ christmas: window.ShuxiaThemes.audio('christmas', 'tree'), newyear: window.ShuxiaThemes.audio('newyear', 'lantern'), audioEls: document.querySelectorAll('audio').length, audioUi: document.querySelectorAll('[data-audio], [data-action*=audio], button[aria-label*=声音], button[aria-label*=音乐]').length }))()");
    if (!audioState.christmas || audioState.christmas.enabled !== false || audioState.christmas.src !== '' || !audioState.newyear || audioState.newyear.enabled !== false || audioState.audioEls !== 0 || audioState.audioUi !== 0) throw new Error('audio interface should stay unconnected: ' + JSON.stringify(audioState));
    ok('audio interface declared but not connected');
    const registryState = await owner.page.eval("(() => { const packs = window.ShuxiaArt.cardAssetPacks(); const byId = {}; packs.forEach(function (p) { byId[p.id] = p; }); return { ids: packs.map(function (p) { return p.id; }), labels: packs.map(function (p) { return p.label; }), ornaments: byId.ornaments ? byId.ornaments.items.length : 0, emoji: byId.emoji ? byId.emoji.items.length : 0, spring: byId['birthday-spring'] ? byId['birthday-spring'].items.length : 0, autumn: byId['birthday-autumn'] ? byId['birthday-autumn'].items.length : 0, folders: packs.every(function (p) { return p.folder && p.folder.indexOf('assets/') === 0; }), lanSrc: (window.ShuxiaArt.findAsset('ornaments', 'orn-lantern') || {}).src || '', reg: window.ShuxiaArt.ASSET_REGISTRY_URL || '' }; })()");
    if (!registryState.folders || registryState.ornaments !== 12 || registryState.emoji < 4 || registryState.spring < 5 || registryState.autumn < 5 || registryState.lanSrc !== 'assets/common/ornaments/orn-lantern.svg' || registryState.ids.indexOf('newyear') === -1 || registryState.ids.indexOf('birthday-spring') === -1 || registryState.ids.indexOf('birthday-autumn') === -1) throw new Error('asset registry state wrong: ' + JSON.stringify(registryState));
    ok('asset packs load from editable JSON registry with folder-relative assets');
    const sceneState = await owner.page.eval("(() => { const host = document.getElementById('scene-bg'); const hero = document.querySelector('.hero'); const imgs = Array.from(document.querySelectorAll('#scene-bg img, .hero-deco img')); const snow = (window.ShuxiaThemes && window.ShuxiaThemes.current().snow) || {}; return { hasScene: !!host && host.querySelectorAll('.scene-asset').length >= 6, hasApi: !!(window.ShuxiaScene && window.ShuxiaScene.heroDecor), heroScene: !!hero && hero.classList.contains('hero-scene') && !hero.classList.contains('glass'), heroDeco: document.querySelectorAll('.hero-deco-asset').length >= 2, localAssets: imgs.length >= 4 && imgs.every(function (i) { return i.getAttribute('src').indexOf('assets/themes/christmas/') === 0; }), loaded: imgs.every(function (i) { return i.complete; }), btnScene: document.querySelectorAll('.hero-actions .btn-scene').length >= 3, treeBase: document.querySelectorAll('.tree-svg rect').length >= 3, snowCanvas: !!document.getElementById('snow'), snowParams: snow.enabled === true && snow.densityScale === 1 && snow.speedScale === 1 && getComputedStyle(document.documentElement).getPropertyValue('--snow-opacity').trim() === '0.86' }; })()");
    if (!sceneState.hasScene || !sceneState.hasApi || !sceneState.heroScene || !sceneState.heroDeco || !sceneState.localAssets || !sceneState.loaded || !sceneState.btnScene || !sceneState.treeBase || !sceneState.snowCanvas || !sceneState.snowParams) throw new Error('theme scene state wrong: ' + JSON.stringify(sceneState));
    ok('scene + hero decorations + scene buttons + snow params render from local assets');
    const lazyHome = await owner.page.eval("(() => { const scripts = Array.from(document.querySelectorAll('script[src]')).map(function (s) { return s.getAttribute('src'); }); const styles = Array.from(document.querySelectorAll('link[rel=stylesheet]')).map(function (l) { return l.getAttribute('href'); }); return { qrcode: typeof window.qrcode, jsqr: typeof window.jsQR, qrScripts: scripts.filter(function (s) { return /^vendor\\//.test(s); }), themeScripts: scripts.filter(function (s) { return /^js\\/(themes|styles)\\//.test(s); }).sort(), themeStyles: styles.filter(function (s) { return s === 'styles/tree.css' || /^styles\\/themes\\//.test(s); }), newyearLoaded: window.ShuxiaThemes.has('newyear'), birthdayLoaded: window.ShuxiaThemes.has('birthday'), loader: !!window.ShuxiaThemeLoader }; })()");
    if (lazyHome.qrcode !== 'undefined' || lazyHome.jsqr !== 'undefined' || lazyHome.qrScripts.length !== 0 || lazyHome.newyearLoaded || lazyHome.birthdayLoaded || !lazyHome.loader || lazyHome.themeScripts.join(',') !== 'js/styles/christmas/tree.js,js/themes/christmas.js' || lazyHome.themeStyles.join(',') !== 'styles/tree.css') throw new Error('first paint lazy state wrong: ' + JSON.stringify(lazyHome));
    ok('first paint loads only the current theme; theme and QR scripts are lazy');
    await owner.page.screenshot('owner-home.png');

    // Create tree
    await owner.page.eval("document.querySelector('[data-action=\"open-create\"]').click(); true");
    await owner.page.waitFor("document.querySelector('#create-form')", 'create form');
    await owner.page.eval(setValueScript('#create-owner', '测试树主'));
    await owner.page.eval(setValueScript('#create-name', '第一棵测试树'));
    await owner.page.eval("document.querySelector('#create-form').requestSubmit(); true");
    await owner.page.waitFor("location.hash.startsWith('#/tree/tx_') && document.querySelector('.tree-layout')", 'tree route', 20000);
    const treeId = await owner.page.eval("location.hash.split('/')[2]");
    if (!/^tx_[0-9a-f]{32}$/.test(treeId)) throw new Error('bad treeId: ' + treeId);
    const treeText = await owner.page.eval("document.querySelector('.tree-side').innerText");
    if (!treeText.includes('测试树主') || !treeText.includes('第一棵测试树')) throw new Error('tree metadata missing');
    ok('tree created: ' + treeId);

    // Invite modal + poster
    await owner.page.eval("document.querySelector('[data-action=\"open-share\"]').click(); true");
    await owner.page.waitFor("document.querySelector('#share-url')", 'share modal');
    const inviteUrl = await owner.page.eval("document.querySelector('#share-url').value");
    if (!inviteUrl.startsWith(APP_URL) || !inviteUrl.includes('#/invite/')) throw new Error('bad invite url: ' + inviteUrl);
    const inviteToken = inviteUrl.split('#/invite/')[1];
    const inviteThemeId = await owner.page.eval("window.ShuxiaCore.parseInviteToken(" + JSON.stringify(inviteToken) + ").then(function (invite) { return invite.themeId; })");
    if (inviteThemeId !== 'christmas') throw new Error('bad invite themeId: ' + inviteThemeId);
    const invitePosterOk = await owner.page.eval("(() => { const img = document.querySelector('.poster-frame img'); return !!img && img.src.startsWith('data:image/png;base64,') && img.src.length > 20000; })()");
    if (!invitePosterOk) throw new Error('invite poster missing');
    ok('invite link + poster generated (themeId: ' + inviteThemeId + ')');
    const lazyEncoder = await owner.page.eval("({ qrcode: typeof window.qrcode, jsqr: typeof window.jsQR, scripts: Array.from(document.querySelectorAll('script[src]')).map(function (s) { return s.getAttribute('src'); }).filter(function (s) { return /^vendor\\//.test(s); }) })");
    if (lazyEncoder.qrcode !== 'function' || lazyEncoder.jsqr !== 'undefined' || lazyEncoder.scripts.length !== 1 || lazyEncoder.scripts[0] !== 'vendor/qrcode.js') throw new Error('QR encoder lazy load state wrong: ' + JSON.stringify(lazyEncoder));
    ok('QR encoder vendor loads on demand when a poster is generated');
    await owner.page.eval("document.querySelector('.modal-close').click(); true");
    await owner.page.waitFor("document.querySelector('#modal-root').hidden", 'invite modal closed');

    // Guest opens invite and writes letter
    await guest.page.navigate(inviteUrl);
    await guest.page.waitFor("document.querySelector('.invite-view')", 'invite page');
    const guestTheme = await guest.page.eval("({ id: document.documentElement.getAttribute('data-theme'), active: window.ShuxiaThemes.currentId() })");
    if (guestTheme.id !== 'christmas' || guestTheme.active !== 'christmas') throw new Error('guest theme not applied: ' + JSON.stringify(guestTheme));
    const inviteText = await guest.page.eval("document.querySelector('.invite-view').innerText");
    if (!inviteText.includes('@测试树主') || !inviteText.includes('第一棵测试树')) throw new Error('invite text mismatch');
    const inviteCta = await guest.page.eval("(() => { const a = document.querySelector('#invite-write'); return a ? a.textContent.trim() : ''; })()");
    if (inviteCta !== '写一封祝福') throw new Error('invite write CTA missing');
    await guest.page.screenshot('guest-invite-mobile.png');
    await guest.page.eval("document.querySelector('#invite-write').click(); true");
    await guest.page.waitFor("location.hash === '#/write' && document.querySelector('#write-form')", 'write form');
    if (await guest.page.eval("!!document.querySelector('#write-show-message')")) throw new Error('plaintext message option should not exist');
    await guest.page.eval(setValueScript('#write-name', '小鹿'));
    await guest.page.eval(setValueScript('#write-text', '圣诞快乐，愿你被这世界温柔以待。'));
    await guest.page.eval("document.querySelector('input[name=\"ornament\"][value=\"candy\"]').click(); true");
    await guest.page.eval("document.querySelector('input[name=\"sticker\"][value=\"heart\"]').click(); document.querySelector('input[name=\"sticker\"][value=\"gift\"]').click(); true");
    const counts = await guest.page.eval("document.querySelector('#write-count-text').textContent + ' | ' + document.querySelector('#write-count-bytes').textContent");
    if (!counts.includes('16 / 300') || !counts.includes('48 / 1200')) throw new Error('counter wrong: ' + counts);
    await guest.page.screenshot('guest-compose-mobile.png');
    await guest.page.eval("document.querySelector('#write-form').requestSubmit(); true");
    await guest.page.waitFor("location.hash.startsWith('#/write/dr_') && document.querySelector('#write-form .form-actions [data-action=open-seal-draft]')", 'first draft saved');
    await guest.page.eval("document.querySelector('.form-actions [data-action=\"open-seal-draft\"]').click(); true");
    await guest.page.waitFor("document.querySelector('#seal-draft-form')", 'seal modal');
    const prefilled = await guest.page.eval("document.querySelector('#seal-draft-invite').value");
    if (prefilled !== inviteUrl) throw new Error('invite hint not prefilled: ' + prefilled);
    await guest.page.eval("document.querySelector('#seal-draft-form').requestSubmit(); true");
    await guest.page.waitFor("location.hash.startsWith('#/result/') && document.querySelector('#result-field')", 'result page', 20000);
    const firstField = await guest.page.eval("document.querySelector('#result-field').value");
    const firstImg = await guest.page.eval("document.querySelector('.result-art img').src");
    if (!firstField.startsWith('XT1.') || !firstImg.startsWith('data:image/png;base64,')) throw new Error('result malformed');
    const firstStickers = await guest.page.eval("document.querySelectorAll('.result-stickers .sticker-choice.is-on').length");
    if (firstStickers !== 2) throw new Error('result stickers not preserved: ' + firstStickers);
    const overlayCount = await guest.page.eval("document.querySelectorAll('.sticker-node').length");
    if (overlayCount !== 2) throw new Error('sticker overlay count wrong: ' + overlayCount);
    const basePngPath = path.join(ARTIFACTS, 'letter-card-base.png');
    await writeFile(basePngPath, Buffer.from(firstImg.split(',')[1], 'base64'));
    await guest.page.eval("window.scrollTo(0, 160); window.__editorSide = document.querySelector('.result-side'); window.__editorScroll = window.scrollY; true");
    await guest.page.eval("document.querySelector('[data-action=\"toggle-result-sticker\"][data-sticker=\"heart\"]').click(); true");
    await guest.page.waitFor("!document.querySelector('[data-action=\"toggle-result-sticker\"][data-sticker=\"heart\"]').classList.contains('is-on') && document.querySelectorAll('.sticker-node').length === 1", 'heart sticker removed');
    await guest.page.eval("document.querySelector('[data-action=\"toggle-result-sticker\"][data-sticker=\"snow\"]').click(); true");
    await guest.page.waitFor("document.querySelector('[data-action=\"toggle-result-sticker\"][data-sticker=\"snow\"]').classList.contains('is-on') && document.querySelectorAll('.sticker-node').length === 2", 'snow sticker added');
    const localEdit = await guest.page.eval("({ sameSide: document.querySelector('.result-side') === window.__editorSide, scrollKept: Math.abs(window.scrollY - window.__editorScroll) <= 2 })");
    if (!localEdit.sameSide || !localEdit.scrollKept) throw new Error('sticker toggle rerendered the result page: ' + JSON.stringify(localEdit));
    ok('stickers can be added and removed on the result card without a full rerender');

    await guest.page.eval("document.querySelector('#card-preview').scrollIntoView({ block: 'center' }); true");
    await sleep(200);
    const beforeDrag = await guest.page.eval("(() => { const n = document.querySelector('.sticker-node'); const r = n.getBoundingClientRect(); return { cx: r.x + r.width / 2, cy: r.y + r.height / 2, left: n.style.left, top: n.style.top, width: n.style.width }; })()");
    await guest.page.drag(beforeDrag.cx, beforeDrag.cy, beforeDrag.cx + 30, beforeDrag.cy + 40);
    await sleep(250);
    const afterDrag = await guest.page.eval("(() => { const n = document.querySelector('.sticker-node'); return { left: n.style.left, top: n.style.top, width: n.style.width }; })()");
    if (afterDrag.left === beforeDrag.left && afterDrag.top === beforeDrag.top) throw new Error('sticker drag did not move the sticker');
    const handle = await guest.page.eval("(() => { const r = document.querySelector('.sticker-node.is-selected .sticker-resize').getBoundingClientRect(); return { cx: r.x + r.width / 2, cy: r.y + r.height / 2 }; })()");
    await guest.page.drag(handle.cx, handle.cy, handle.cx + 35, handle.cy + 35);
    await sleep(300);
    const afterScale = await guest.page.eval("(() => { const n = document.querySelector('.sticker-node'); return { left: n.style.left, top: n.style.top, width: n.style.width }; })()");
    if (afterScale.width === afterDrag.width) throw new Error('sticker resize did not change the sticker size');
    await guest.page.cdp.send('Page.reload');
    await guest.page.waitFor("document.querySelector('#card-preview') && document.querySelectorAll('.sticker-node').length === 2", 'result after sticker reload');
    const afterReload = await guest.page.eval("(() => { const n = document.querySelector('.sticker-node'); return { left: n.style.left, top: n.style.top, width: n.style.width }; })()");
    if (afterReload.left !== afterScale.left || afterReload.top !== afterScale.top || afterReload.width !== afterScale.width) {
      throw new Error('sticker position/size not persisted: ' + JSON.stringify({ afterScale, afterReload }));
    }
    ok('stickers can be dragged and resized; position persists after reload');

    await guest.page.eval("document.querySelector('[data-action=\"set-card-ratio\"][data-ratio=\"1:1\"]').click(); true");
    await guest.page.waitFor("document.querySelector('.card-ratio-btn.is-on')?.textContent.includes('1 : 1') && document.querySelectorAll('.sticker-node').length === 2", 'card ratio changed');
    await guest.page.eval("document.querySelector('[data-action=\"switch-card-pack\"][data-pack=\"newyear\"]').click(); true");
    await guest.page.waitFor("document.querySelector('.asset-pack-tab.is-on')?.getAttribute('data-pack') === 'newyear'", 'asset pack switched');
    await guest.page.eval("document.querySelector('.asset-choice[data-asset=\"scene-fireworks\"]').click(); true");
    await guest.page.waitFor("document.querySelectorAll('.deco-node').length === 1", 'free decoration added');
    const initialLayer = await guest.page.eval("(() => { const d = document.querySelector('.deco-node'); const stickers = Array.from(document.querySelectorAll('.sticker-node')).map(n => Number(n.style.zIndex)); window.__layerScroll = window.scrollY; window.__layerSide = document.querySelector('.result-side'); return { selected: d.classList.contains('is-selected'), label: document.querySelector('#layer-selection')?.textContent || '', decoZ: Number(d.style.zIndex), stickerZ: Math.max(...stickers), sameSide: document.querySelector('.result-side') === window.__editorSide }; })()");
    if (!initialLayer.selected || !initialLayer.label.includes('烟花') || !(initialLayer.decoZ > initialLayer.stickerZ)) throw new Error('new decoration layer state wrong: ' + JSON.stringify(initialLayer));
    await guest.page.eval("document.querySelector('[data-action=\"move-layer\"][data-order=\"back\"]').click(); true");
    await guest.page.waitFor("(() => { const d = Number(document.querySelector('.deco-node').style.zIndex); const zs = Array.from(document.querySelectorAll('.sticker-node')).map(n => Number(n.style.zIndex)); return d < Math.min(...zs); })()", 'decoration moved to back');
    await guest.page.eval("document.querySelector('[data-action=\"move-layer\"][data-order=\"front\"]').click(); true");
    await guest.page.waitFor("(() => { const d = Number(document.querySelector('.deco-node').style.zIndex); const zs = Array.from(document.querySelectorAll('.sticker-node')).map(n => Number(n.style.zIndex)); return d > Math.max(...zs); })()", 'decoration moved to front');
    const layerResult = await guest.page.eval("({ label: document.querySelector('#layer-selection')?.textContent || '', sameSide: document.querySelector('.result-side') === window.__layerSide, scrollKept: Math.abs(window.scrollY - window.__layerScroll) <= 2 })");
    if (!layerResult.sameSide || !layerResult.scrollKept || !layerResult.label.includes('第 3 / 3 层')) throw new Error('layer change rerendered page or lost selection: ' + JSON.stringify(layerResult));
    ok('layer order can be moved to back/front locally, without rerendering');
    await guest.page.eval("document.querySelector('#card-preview').scrollIntoView({ block: 'center' }); true");
    await sleep(250);
    const decoBefore = await guest.page.eval("(() => { const n = document.querySelector('.deco-node'); const r = n.getBoundingClientRect(); const pts = [[0.5, 0.5], [0.2, 0.5], [0.8, 0.5], [0.5, 0.15], [0.5, 0.85], [0.1, 0.5], [0.9, 0.5]]; let pt = null; for (const p of pts) { const x = r.x + r.width * p[0], y = r.y + r.height * p[1]; const el = document.elementFromPoint(x, y); if (el === n || n.contains(el)) { pt = { x, y }; break; } } if (!pt) throw new Error('decoration is fully covered by stickers'); return { cx: pt.x, cy: pt.y, left: n.style.left, top: n.style.top }; })()");
    await guest.page.drag(decoBefore.cx, decoBefore.cy, decoBefore.cx - 25, decoBefore.cy + 25);
    await sleep(250);
    const decoAfter = await guest.page.eval("(() => { const n = document.querySelector('.deco-node'); return { left: n.style.left, top: n.style.top }; })()");
    if (decoAfter.left === decoBefore.left && decoAfter.top === decoBefore.top) throw new Error('decoration drag did not move it');
    await guest.page.eval("(() => { const c = document.querySelector('#card-paper-color'); c.value = '#2b3a4a'; c.dispatchEvent(new Event('change', { bubbles: true })); return true; })()");
    await guest.page.waitFor("document.querySelector('.card-color-value')?.textContent.includes('#2b3a4a')", 'card paper color changed');
    await guest.page.cdp.send('Page.reload');
    await guest.page.waitFor("document.querySelector('#card-preview') && document.querySelectorAll('.deco-node').length === 1", 'card editor persisted after reload');
    const editorReload = await guest.page.eval("({ ratio: document.querySelector('.card-ratio-btn.is-on')?.textContent || '', deco: document.querySelectorAll('.deco-node').length, color: document.querySelector('.card-color-value')?.textContent || '', decoLeft: document.querySelector('.deco-node')?.style.left || '' })");
    if (!editorReload.ratio.includes('1 : 1') || editorReload.deco !== 1 || !editorReload.color.includes('#2b3a4a')) {
      throw new Error('card editor state not persisted: ' + JSON.stringify(editorReload));
    }
    ok('card editor: ratio, paper color and asset-pack decoration persist');
    await guest.page.eval("document.querySelector('#card-preview').scrollIntoView({ block: 'center' }); true");
    await sleep(200);
    const previewRect = await guest.page.eval("(() => { const r = document.querySelector('#card-preview').getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; })()");
    const previewShot = await guest.page.cdp.send('Page.captureScreenshot', {
      format: 'png',
      clip: { x: previewRect.x, y: previewRect.y, width: previewRect.width, height: previewRect.height, scale: 1 },
      captureBeyondViewport: false
    });
    await writeFile(path.join(ARTIFACTS, 'letter-card.png'), Buffer.from(previewShot.data, 'base64'));
    const pngPath = basePngPath;
    ok('guest generated encrypted field + card image');
    await guest.page.screenshot('guest-result-mobile.png', { width: 390, height: 844, mobile: true });

    // Owner imports via card image (tests QR encode + decode)
    await owner.page.eval("document.querySelector('[data-action=\"open-import\"]').click(); true");
    await owner.page.waitFor("document.querySelector('#import-form')", 'import modal');
    await uploadFile(owner.page, '#import-file', pngPath);
    const chosen = await owner.page.eval("document.querySelector('#import-file').files[0]?.name || ''");
    if (chosen !== path.basename(pngPath)) throw new Error('file not set: ' + chosen);
    await owner.page.eval("document.querySelector('#import-form').requestSubmit(); true");
    await owner.page.waitFor("document.querySelector('.confirm-letter') || !document.querySelector('#import-error').hidden", 'import result', 30000);
    const importError = await owner.page.eval("(() => { const e = document.querySelector('#import-error'); return e && !e.hidden ? e.textContent : (document.querySelector('.confirm-letter') ? '' : 'no confirm and no error'); })()");
    if (importError) throw new Error('image import failed: ' + importError);
    const confirmInspect = await owner.page.eval("({ quote: !!document.querySelector('.confirm-letter .letter-quote'), text: document.querySelector('.confirm-letter').innerText })");
    if (!confirmInspect.text.includes('小鹿') || !confirmInspect.text.includes('还封着') || confirmInspect.quote || confirmInspect.text.includes('圣诞快乐')) {
      throw new Error('sealed import confirm wrong: ' + JSON.stringify(confirmInspect));
    }
    await owner.page.eval("document.querySelector('[data-action=\"confirm-import\"]').click(); true");
    await owner.page.waitFor("document.querySelectorAll('.letter-card').length === 1", 'first letter on tree');
    const sealedCard = await owner.page.eval("document.querySelector('.letter-card .letter-sealed')?.textContent || ''");
    if (!sealedCard.includes('还封着')) throw new Error('first letter should be sealed on tree: ' + sealedCard);
    ok('QR image import -> sealed confirm -> tree has 1 sealed letter');
    const lazyDecoder = await owner.page.eval("({ jsqr: typeof window.jsQR, scripts: Array.from(document.querySelectorAll('script[src]')).map(function (s) { return s.getAttribute('src'); }).filter(function (s) { return /^vendor\\//.test(s); }) })");
    if (lazyDecoder.jsqr !== 'function' || !lazyDecoder.scripts.includes('vendor/jsQR.js') || !lazyDecoder.scripts.includes('vendor/qrcode.js')) throw new Error('QR decoder lazy load state wrong: ' + JSON.stringify(lazyDecoder));
    ok('QR decoder vendor loads on demand when an image is imported');

    // Second letter via field: write, save, then seal with pasted invite
    await guest.page.eval("document.querySelector('a[href=\"#/write\"]').click(); true");
    await guest.page.waitFor("location.hash === '#/write' && document.querySelector('#write-form')", 'second write');
    await guest.page.eval(setValueScript('#write-name', '匿名测试'));
    await guest.page.eval(setValueScript('#write-text', '第二封信：用密文字段寄出。'));
    await guest.page.eval("document.querySelector('input[name=\"ornament\"][value=\"envelope\"]').click(); true");
    await guest.page.eval("document.querySelector('input[name=\"sticker\"][value=\"moon\"]').click(); true");
    await guest.page.eval("document.querySelector('#write-form').requestSubmit(); true");
    await guest.page.waitFor("location.hash.startsWith('#/write/dr_') && document.querySelector('#write-form .form-actions [data-action=open-seal-draft]')", 'second draft saved');
    await guest.page.eval("document.querySelector('.form-actions [data-action=\"open-seal-draft\"]').click(); true");
    await guest.page.waitFor("document.querySelector('#seal-draft-form')", 'second seal modal');
    await guest.page.eval(setValueScript('#seal-draft-invite', inviteUrl));
    await guest.page.eval("document.querySelector('#seal-draft-form').requestSubmit(); true");
    await guest.page.waitFor("location.hash.startsWith('#/result/') && document.querySelector('#result-field')", 'second result', 20000);
    const secondHiddenNote = await guest.page.eval("document.querySelector('.result-side .privacy-line').textContent");
    if (!secondHiddenNote.includes('不会显示留言')) throw new Error('card privacy note missing');
    const secondField = await guest.page.eval("document.querySelector('#result-field').value");
    await owner.page.eval("document.querySelector('[data-action=\"open-import\"]').click(); true");
    await owner.page.waitFor("document.querySelector('#import-field')", 'import modal 2');
    await owner.page.eval(setValueScript('#import-field', secondField));
    await owner.page.eval("document.querySelector('#import-form').requestSubmit(); true");
    await owner.page.waitFor("document.querySelector('.confirm-letter')", 'second confirm', 20000);
    await owner.page.eval("document.querySelector('[data-action=\"confirm-import\"]').click(); true");
    await owner.page.waitFor("document.querySelectorAll('.letter-card').length === 2", 'second letter on tree');
    ok('pasted field import -> tree has 2 letters');

    // Max-length letter (300 four-byte code points = 1200 bytes) must still fit one QR card.
    await guest.page.eval("document.querySelector('a[href=\"#/write\"]').click(); true");
    await guest.page.waitFor("location.hash === '#/write' && document.querySelector('#write-form')", 'third write');
    const longText = String.fromCodePoint(0x1F600).repeat(300);
    await guest.page.eval(setValueScript('#write-text', longText));
    await guest.page.eval("document.querySelector('input[name=\"ornament\"][value=\"moon\"]').click(); true");
    const longCounts = await guest.page.eval("document.querySelector('#write-count-text').textContent + ' | ' + document.querySelector('#write-count-bytes').textContent");
    if (!longCounts.includes('300 / 300') || !longCounts.includes('1200 / 1200')) throw new Error('long counter wrong: ' + longCounts);
    await guest.page.eval("document.querySelector('#write-form').requestSubmit(); true");
    await guest.page.waitFor("location.hash.startsWith('#/write/dr_') && document.querySelector('#write-form .form-actions [data-action=open-seal-draft]')", 'third draft saved');
    await guest.page.eval("document.querySelector('.form-actions [data-action=\"open-seal-draft\"]').click(); true");
    await guest.page.waitFor("document.querySelector('#seal-draft-form')", 'third seal modal');
    await guest.page.eval(setValueScript('#seal-draft-invite', inviteUrl));
    await guest.page.eval("document.querySelector('#seal-draft-form').requestSubmit(); true");
    await guest.page.waitFor("location.hash.startsWith('#/result/') && document.querySelector('#result-field')", 'third result', 20000);
    const thirdField = await guest.page.eval("document.querySelector('#result-field').value");
    const thirdImg = await guest.page.eval("document.querySelector('.result-art img').src");
    if (!thirdField.startsWith('XT1.') || !thirdImg.startsWith('data:image/png;base64,')) throw new Error('max result malformed');
    const longPngPath = path.join(ARTIFACTS, 'letter-card-max.png');
    await writeFile(longPngPath, Buffer.from(thirdImg.split(',')[1], 'base64'));
    ok('max-length letter card generated (field ' + thirdField.length + ' chars)');
    await owner.page.eval("document.querySelector('[data-action=\"open-import\"]').click(); true");
    await owner.page.waitFor("document.querySelector('#import-form')", 'import modal max');
    await uploadFile(owner.page, '#import-file', longPngPath);
    await owner.page.eval("document.querySelector('#import-form').requestSubmit(); true");
    await owner.page.waitFor("document.querySelector('.confirm-letter') || !document.querySelector('#import-error').hidden", 'max import result', 30000);
    const longImportError = await owner.page.eval("(() => { const e = document.querySelector('#import-error'); return e && !e.hidden ? e.textContent : (document.querySelector('.confirm-letter') ? '' : 'no confirm and no error'); })()");
    if (longImportError) throw new Error('max-length image import failed: ' + longImportError);
    await owner.page.eval("document.querySelector('[data-action=\"confirm-import\"]').click(); true");
    await owner.page.waitFor("document.querySelectorAll('.letter-card').length === 3", 'third letter on tree');
    ok('max-length QR image import -> tree has 3 letters');

    // Duplicate field is rejected
    await owner.page.eval("document.querySelector('[data-action=\"open-import\"]').click(); true");
    await owner.page.waitFor("document.querySelector('#import-field')", 'import modal 3');
    await owner.page.eval(setValueScript('#import-field', secondField));
    await owner.page.eval("document.querySelector('#import-form').requestSubmit(); true");
    await owner.page.waitFor("!document.querySelector('#import-error').hidden || document.querySelector('.confirm-letter')", 'duplicate result', 15000);
    const dupError = await owner.page.eval("document.querySelector('#import-error').hidden ? '' : document.querySelector('#import-error').textContent");
    if (!dupError.includes('已经在这台设备上了')) throw new Error('duplicate not rejected: ' + dupError);
    await owner.page.eval("document.querySelector('.modal-close').click(); true");
    await owner.page.waitFor("document.querySelector('#modal-root').hidden", 'duplicate modal closed');
    ok('duplicate letter rejected');

    // Sealed letters must not open before reveal time
    await owner.page.eval("document.querySelector('.letter-card').click(); true");
    await owner.page.waitFor("document.querySelector('.confirm-letter') && document.body.innerText.includes('还没到拆封时刻')", 'sealed warning');
    const locked = await owner.page.eval("({ quote: !!document.querySelector('.letter-quote'), force: !!document.querySelector('[data-action=\"force-open-letter\"]'), text: document.querySelector('.confirm-letter').innerText })");
    if (locked.quote || locked.force || !locked.text.includes('还没到拆封时刻')) throw new Error('early open was possible: ' + JSON.stringify(locked));
    await owner.page.eval("document.querySelector('.modal-close').click(); true");
    await owner.page.waitFor("document.querySelector('#modal-root').hidden", 'sealed warning closed');
    await owner.page.screenshot('owner-tree-sealed.png');
    ok('sealed letter cannot be opened before reveal time');

    // Simulate reveal time passing; the page should unseal automatically
    await owner.page.eval(`new Promise((resolve, reject) => {
      const req = indexedDB.open('shuxia_local');
      req.onerror = () => reject(req.error);
      req.onsuccess = () => {
        const db = req.result;
        const tx = db.transaction('trees', 'readwrite');
        const store = tx.objectStore('trees');
        const get = store.get(${JSON.stringify(treeId)});
        get.onerror = () => reject(get.error);
        get.onsuccess = () => {
          const tree = get.result;
          tree.revealAt = Date.now() - 1000;
          store.put(tree);
        };
        tx.oncomplete = () => { db.close(); resolve(true); };
        tx.onerror = () => reject(tx.error);
      };
    })`);
    await owner.page.cdp.send('Page.reload');
    await owner.page.waitFor("document.querySelector('.letter-card') && !document.querySelector('.letter-sealed')", 'letters unsealed after reveal', 20000);
    await owner.page.eval("document.querySelector('.letter-card').click(); true");
    await owner.page.waitFor("document.querySelector('.letter-quote')", 'letter quote');
    const quote = await owner.page.eval("document.querySelector('.letter-quote').textContent");
    if (!quote.includes('圣诞快乐') && !quote.includes('第二封信')) throw new Error('unexpected quote: ' + quote);
    await owner.page.screenshot('owner-letter-modal.png');
    await owner.page.eval("document.querySelector('.modal-close').click(); true");
    await owner.page.waitFor("document.querySelector('#modal-root').hidden", 'letter modal closed');
    await owner.page.screenshot('owner-tree.png');
    ok('letters open after reveal time');

    // Promo poster on home
    await owner.page.navigate(APP_URL + '#/');
    await owner.page.waitFor("document.querySelector('[data-action=\"open-promo\"]')", 'promo button');
    await owner.page.waitFor("document.querySelector('.tree-card') && document.querySelector('.tree-grid')", 'existing tree listed on home after reload', 20000);
    await owner.page.waitFor("document.querySelector('.hero-tree-chip') && document.querySelector('.hero-trees-label').textContent.includes('我的树')", 'quick tree entry visible above the fold on home');
    await owner.page.screenshot('owner-home-with-tree.png');
    await owner.page.eval("document.querySelector('[data-action=\"open-promo\"]').click(); true");
    await owner.page.waitFor("document.querySelector('#promo-url')", 'promo modal');
    const promoUrl = await owner.page.eval("document.querySelector('#promo-url').value");
    if (promoUrl !== APP_URL) throw new Error('promo url mismatch: ' + promoUrl);
    await owner.page.eval("document.querySelector('.modal-close').click(); true");
    await owner.page.waitFor("document.querySelector('#modal-root').hidden", 'promo modal closed');
    ok('promo QR modal works');

    // Owner also writes a local draft; it must be included in backup, still plaintext.
    await owner.page.eval("location.hash = '#/write'; true");
    await owner.page.waitFor("location.hash === '#/write' && document.querySelector('#write-form')", 'owner write page');
    await owner.page.eval(setValueScript('#write-name', '树主草稿'));
    await owner.page.eval(setValueScript('#write-text', '备份里的存稿。'));
    await owner.page.eval("document.querySelector('#write-form').requestSubmit(); true");
    await owner.page.waitFor("location.hash.startsWith('#/write/dr_') && document.querySelector('#write-form .form-actions [data-action=open-seal-draft]')", 'owner draft saved');
    ok('owner local draft saved');

    // Backup export via UI
    await owner.page.eval("document.querySelector('header [data-action=\"open-backup\"]').click(); true");
    await owner.page.waitFor("document.querySelector('#backup-export-form')", 'backup modal');
    await owner.page.eval(setValueScript('#backup-export-pass', 'correct-horse-9'));
    await owner.page.eval(setValueScript('#backup-export-pass2', 'correct-horse-9'));
    await owner.page.eval("document.querySelector('#backup-export-form').requestSubmit(); true");
    await owner.page.waitFor("document.querySelector('#backup-export-status').textContent.includes('加密备份已生成') || document.querySelector('#backup-export-status').classList.contains('bad')", 'backup export status', 20000);
    const exportStatus = await owner.page.eval("document.querySelector('#backup-export-status').textContent");
    if (!exportStatus.includes('加密备份已生成')) throw new Error('backup export failed: ' + exportStatus);
    let backupPath;
    for (let i = 0; i < 60; i++) {
      const files = (await readdir(DOWNLOADS)).filter((f) => /^shuxia-backup-.*\.json$/.test(f));
      if (files.length) { backupPath = path.join(DOWNLOADS, files[0]); break; }
      await sleep(150);
    }
    if (!backupPath) throw new Error('backup download not found');
    const backupText = await readFile(backupPath, 'utf8');
    const backupJson = JSON.parse(backupText);
    if (backupJson.format !== 'shuxia-tree-backup') throw new Error('unexpected backup format: ' + backupJson.format);
    if (!backupJson.cipher || !backupJson.cipher.data) throw new Error('backup missing cipher');
    ok('encrypted backup export downloaded');

    // Restore in a fresh browser context
    const restore = await newContext(browserCdp, 'restore');
    contexts.push(restore);
    await restore.page.navigate(APP_URL);
    await restore.page.waitFor("document.querySelector('#app .view')", 'restore home');
    await restore.page.eval("document.querySelector('header [data-action=\"open-backup\"]').click(); true");
    await restore.page.waitFor("document.querySelector('#backup-import-form')", 'restore backup modal');
    await uploadFile(restore.page, '#backup-import-file', backupPath);
    await restore.page.eval(setValueScript('#backup-import-pass', 'correct-horse-9'));
    await restore.page.eval("document.querySelector('#backup-import-form').requestSubmit(); true");
    await restore.page.waitFor("document.querySelector('.tree-card') && document.querySelector('#modal-root').hidden", 'restored tree on home', 30000);
    await restore.page.eval("document.querySelector('.tree-card').click(); true");
    await restore.page.waitFor("location.hash.startsWith('#/tree/tx_') && document.querySelectorAll('.letter-card').length === 3", 'restored letters', 15000);
    const restoredText = await restore.page.eval("document.querySelector('.tree-side').innerText");
    if (!restoredText.includes('测试树主')) throw new Error('restored tree mismatch');
    await restore.page.eval("location.hash = '#/write'; true");
    await restore.page.waitFor("location.hash === '#/write' && document.querySelector('#write-form')", 'restore write page');
    await restore.page.waitFor("document.querySelector('.outbox-card') && document.querySelector('.outbox-list').innerText.includes('备份里的存稿。')", 'restored draft', 15000);
    ok('backup restored in fresh context with 3 letters');
    ok('backup restored plaintext drafts');

    // Theme picker: homepage brand opens the gallery; create inherits the selected theme.
    const ny = await newContext(browserCdp, 'newyear');
    contexts.push(ny);
    await ny.page.navigate(APP_URL);
    await ny.page.waitFor("document.querySelector('[data-action=\"open-create\"]')", 'newyear home');
    const defaultHomeIcon = await ny.page.eval("(document.querySelector('[data-action=\"open-create\"] .btn-icon') || {}).getAttribute ? document.querySelector('[data-action=\"open-create\"] .btn-icon').getAttribute('data-icon') : null");
    if (defaultHomeIcon !== 'tree') throw new Error('default home primary icon mismatch: ' + defaultHomeIcon);
    const lazyBeforeGallery = await ny.page.eval("({ newyear: window.ShuxiaThemes.has('newyear'), birthday: window.ShuxiaThemes.has('birthday'), qrcode: typeof window.qrcode, jsqr: typeof window.jsQR })");
    if (lazyBeforeGallery.newyear || lazyBeforeGallery.birthday || lazyBeforeGallery.qrcode !== 'undefined' || lazyBeforeGallery.jsqr !== 'undefined') throw new Error('unused themes loaded before gallery: ' + JSON.stringify(lazyBeforeGallery));
    await ny.page.eval("document.querySelector('.brand').click(); true");
    await ny.page.waitFor("document.querySelector('.theme-gallery-card')", 'site theme gallery');
    const lazyGallery = await ny.page.eval("(() => { const hrefs = Array.from(document.querySelectorAll('link[rel=stylesheet]')).map(function (l) { return l.getAttribute('href'); }); return { newyear: window.ShuxiaThemes.has('newyear'), birthday: window.ShuxiaThemes.has('birthday'), newyearStyle: window.ShuxiaThemeLoader.isStyleLoaded('newyear', 'lantern'), birthdaySpring: window.ShuxiaThemeLoader.isStyleLoaded('birthday', 'spring'), birthdayAutumn: window.ShuxiaThemeLoader.isStyleLoaded('birthday', 'autumn'), css: ['styles/tree.css', 'styles/themes/newyear.css', 'styles/themes/birthday.css'].every(function (h) { return hrefs.indexOf(h) !== -1; }) }; })()");
    if (!lazyGallery.newyear || !lazyGallery.birthday || !lazyGallery.newyearStyle || !lazyGallery.birthdaySpring || !lazyGallery.birthdayAutumn || !lazyGallery.css) throw new Error('theme gallery lazy load state wrong: ' + JSON.stringify(lazyGallery));
    ok('theme gallery opens: all themes, styles and theme CSS load on demand');
    const galleryState = await ny.page.eval("({ count: document.querySelectorAll('.theme-gallery-card').length, hasNewyear: !!document.querySelector('[data-action=\"pick-site-theme\"][data-theme-id=\"newyear\"]'), previewStages: document.querySelectorAll('.theme-gallery-stage .tree-stage, .theme-gallery-stage .lantern-stage').length, hash: location.hash })");
    if (galleryState.count < 2 || !galleryState.hasNewyear || galleryState.previewStages < 2) throw new Error('site theme gallery mismatch: ' + JSON.stringify(galleryState));
    await ny.page.screenshot('theme-picker.png');
    await ny.page.eval("document.querySelector('[data-action=\"pick-site-theme\"][data-theme-id=\"newyear\"]').click(); true");
    await ny.page.waitFor("document.querySelector('#modal-root').hidden && document.documentElement.getAttribute('data-theme') === 'newyear' && document.querySelector('.lantern-stage') && document.querySelector('.brand-cn').innerText === '灯河' && document.querySelector('[data-action=\"open-create\"] .btn-icon[data-icon=\"lantern\"]')", 'home switched to newyear', 15000);
    const newyearChrome = await ny.page.eval("({ brandIcon: document.querySelector('.brand-mark').getAttribute('data-icon'), favicon: document.querySelector('#site-favicon').getAttribute('href'), treeIcons: document.querySelectorAll('.brand-mark [data-icon=\"tree\"]').length })");
    if (newyearChrome.brandIcon !== 'lantern' || newyearChrome.treeIcons !== 0 || !newyearChrome.favicon.endsWith('assets/themes/newyear/favicon.svg')) throw new Error('newyear chrome icon mismatch: ' + JSON.stringify(newyearChrome));
    await ny.page.screenshot('owner-home-newyear.png');
    await ny.page.navigate(APP_URL);
    await ny.page.waitFor("document.documentElement.getAttribute('data-theme') === 'newyear' && document.querySelector('.lantern-stage')", 'home keeps newyear after reload', 15000);
    await ny.page.eval("document.querySelector('[data-action=\"open-create\"]').click(); true");
    await ny.page.waitFor("document.querySelector('#create-form')", 'newyear create modal');
    const nyCreateState = await ny.page.eval("(() => { const t = window.ShuxiaThemes.get('newyear'); const expected = window.ShuxiaCore.toLocalInputValue(window.ShuxiaCore.defaultRevealTime(Date.now(), window.ShuxiaThemes.defaultRevealRule('newyear'))); return { hasThemeSelect: !!document.querySelector('#create-theme'), hasStyleSelect: !!document.querySelector('#create-style'), hint: (document.querySelector('.create-theme-hint') || {}).innerText || '', reveal: document.querySelector('#create-reveal').value, expected: expected, defaultTheme: t.id }; })()");
    if (nyCreateState.hasThemeSelect || nyCreateState.hasStyleSelect || nyCreateState.reveal !== nyCreateState.expected || nyCreateState.hint.indexOf('灯火夜') === -1) throw new Error('newyear create state mismatch: ' + JSON.stringify(nyCreateState));
    ok('home brand opens theme gallery over previews; create inherits the selected theme');
    await ny.page.eval(setValueScript('#create-owner', '灯河测试'));
    await ny.page.eval(setValueScript('#create-name', '千灯测试'));
    await ny.page.eval("document.querySelector('#create-form').requestSubmit(); true");
    await ny.page.waitFor("location.hash.indexOf('#/tree/tx_') === 0 && document.documentElement.getAttribute('data-theme') === 'newyear' && document.querySelector('.lantern-stage')", 'newyear tree stage', 20000);
    await ny.page.waitFor("(() => { const imgs = Array.from(document.querySelectorAll('#scene-bg img')); return imgs.length >= 7 && imgs.every(img => img.complete && img.naturalWidth > 0); })()", 'newyear scene assets loaded');
    const nyState = await ny.page.eval("({ theme: document.documentElement.getAttribute('data-theme'), style: document.documentElement.getAttribute('data-style'), brand: document.querySelector('.brand-cn').innerText, deco: document.querySelectorAll('.lantern-deco').length, triggers: document.querySelectorAll('.lantern-trigger').length, heading: document.querySelector('.tree-side h1').innerText, postGroups: document.querySelectorAll('.lantern-post-group').length, posts: document.querySelectorAll('.lantern-post').length, charms: document.querySelectorAll('.lantern-charm').length, charmSvgs: document.querySelectorAll('.lantern-charm > svg').length, ghosts: document.querySelectorAll('.lantern-ghost').length, sceneImgs: Array.from(document.querySelectorAll('#scene-bg img')).map(img => img.getAttribute('src') + ':' + (img.complete && img.naturalWidth > 0)) })");
    if (nyState.theme !== 'newyear' || nyState.style !== 'lantern' || nyState.brand !== '灯河' || nyState.deco !== 0 || nyState.triggers !== 0 || nyState.postGroups < 10 || nyState.posts < 10 || nyState.charms < 4 || nyState.charmSvgs < 4 || nyState.ghosts < 8) throw new Error('newyear tree state mismatch: ' + JSON.stringify(nyState));
    await ny.page.screenshot('owner-tree-newyear.png');
    ok('newyear theme creates a lantern stage with new brand, timber posts and vector charms');

    await ny.page.eval("document.querySelector('[data-action=\"open-share\"]').click(); true");
    await ny.page.waitFor("document.querySelector('#share-url')", 'newyear share modal');
    const nyInviteUrl = await ny.page.eval("document.querySelector('#share-url').value");
    await ny.page.eval("document.querySelector('.modal-close').click(); true");
    const nyGuest = await newContext(browserCdp, 'newyear-guest');
    contexts.push(nyGuest);
    await nyGuest.page.navigate(nyInviteUrl);
    await nyGuest.page.waitFor("document.documentElement.getAttribute('data-theme') === 'newyear' && document.querySelector('.lantern-stage') && document.querySelector('#invite-write')", 'newyear invite page', 20000);
    const nyGuestLazy = await nyGuest.page.eval("({ newyear: window.ShuxiaThemes.has('newyear'), birthday: window.ShuxiaThemes.has('birthday'), qrcode: typeof window.qrcode, jsqr: typeof window.jsQR })");
    if (!nyGuestLazy.newyear || nyGuestLazy.birthday || nyGuestLazy.qrcode !== 'undefined' || nyGuestLazy.jsqr !== 'undefined') throw new Error('newyear invite loaded unused themes/QR: ' + JSON.stringify(nyGuestLazy));
    const nyInviteState = await nyGuest.page.eval("({ brand: document.querySelector('.brand-cn').innerText, cta: document.querySelector('#invite-write').innerText, title: document.title })");
    if (nyInviteState.brand !== '灯河' || nyInviteState.cta.indexOf('写一封') === -1) throw new Error('newyear invite state mismatch: ' + JSON.stringify(nyInviteState));
    await nyGuest.page.screenshot('guest-invite-newyear-mobile.png');
    await nyGuest.page.eval("document.querySelector('#invite-write').click(); true");
    await nyGuest.page.waitFor("location.hash === '#/write' && document.querySelector('#write-form')", 'newyear write page from invite');
    await nyGuest.page.waitFor("document.documentElement.getAttribute('data-theme') === 'newyear' && document.querySelector('.lantern-stage')", 'newyear write page keeps theme', 10000);
    await nyGuest.page.eval(setValueScript('#write-name', '灯客'));
    await nyGuest.page.eval(setValueScript('#write-text', '愿新年的灯一直亮着。'));
    await nyGuest.page.eval("document.querySelector('#write-form').requestSubmit(); true");
    await nyGuest.page.waitFor("location.hash.startsWith('#/write/dr_') && document.querySelector('#write-form .form-actions [data-action=open-seal-draft]')", 'newyear draft saved');
    await nyGuest.page.eval("document.querySelector('.form-actions [data-action=\"open-seal-draft\"]').click(); true");
    await nyGuest.page.waitFor("document.querySelector('#seal-draft-form')", 'newyear seal modal');
    const nyPrefilled = await nyGuest.page.eval("document.querySelector('#seal-draft-invite').value");
    if (nyPrefilled !== nyInviteUrl) throw new Error('newyear invite hint not prefilled');
    await nyGuest.page.eval("document.querySelector('#seal-draft-form').requestSubmit(); true");
    await nyGuest.page.waitFor("location.hash.startsWith('#/result/') && document.querySelector('#result-field')", 'newyear result page', 20000);
    const nyResult = await nyGuest.page.eval("({ brand: document.querySelector('.brand-cn').innerText, field: document.querySelector('#result-field').value, img: (document.querySelector('.result-art img') || {}).src || '' })");
    if (nyResult.brand !== '灯河' || nyResult.field.indexOf('XT1.') !== 0 || nyResult.img.indexOf('data:image/png;base64,') !== 0) throw new Error('newyear result mismatch: ' + JSON.stringify({ brand: nyResult.brand, field: nyResult.field.slice(0, 8), hasImg: !!nyResult.img }));
    await nyGuest.page.screenshot('guest-result-newyear.png');
    await nyGuest.page.eval("location.hash = '#/outbox'; true");
    await nyGuest.page.waitFor("location.hash === '#/outbox' && document.querySelector('.outbox-card') && document.querySelector('.brand-cn').innerText === '灯河'", 'newyear outbox keeps invitation theme', 15000);
    const nyOutbox = await nyGuest.page.eval("({ cards: document.querySelectorAll('.outbox-card').length, brand: document.querySelector('.brand-cn').innerText })");
    if (nyOutbox.cards !== 1 || nyOutbox.brand !== '灯河') throw new Error('newyear outbox mismatch: ' + JSON.stringify(nyOutbox));
    ok('newyear invite/write flow keeps theme through card result');

    // Switching an existing tree's theme keeps its key and reveal time.
    const nyBefore = await ny.page.eval("window.ShuxiaStore.getAllTrees().then(function (list) { const t = list[0]; return { revealAt: t.revealAt, key: JSON.stringify(t.privateKeyJwk), themeId: t.themeId, styleId: t.styleId }; })");
    await ny.page.eval("document.querySelector('[data-action=\"open-switch-theme\"]').click(); true");
    await ny.page.waitFor("document.querySelector('.theme-gallery-card[data-action=\"pick-tree-theme\"]')", 'tree theme gallery');
    await ny.page.eval("document.querySelector('[data-action=\"pick-tree-theme\"][data-theme-id=\"christmas\"][data-style-id=\"tree\"]').click(); true");
    await ny.page.waitFor("document.querySelector('#modal-root').hidden && document.documentElement.getAttribute('data-theme') === 'christmas' && document.querySelector('.tree-svg') && document.querySelector('.brand-cn').innerText === '树下'", 'tree after theme switch', 15000);
    const nyAfter = await ny.page.eval("window.ShuxiaStore.getAllTrees().then(function (list) { const t = list[0]; return { revealAt: t.revealAt, key: JSON.stringify(t.privateKeyJwk), themeId: t.themeId, styleId: t.styleId }; })");
    if (nyAfter.themeId !== 'christmas' || nyAfter.styleId !== 'tree' || nyAfter.revealAt !== nyBefore.revealAt || nyAfter.key !== nyBefore.key) throw new Error('switch theme changed protected fields: ' + JSON.stringify({ before: nyBefore, after: nyAfter }));
    const siteAfterTreeSwitch = await ny.page.eval("window.localStorage.getItem('wishbox_site_theme_v1') || ''");
    if (siteAfterTreeSwitch.indexOf('newyear') === -1) throw new Error('switching tree theme changed homepage theme: ' + siteAfterTreeSwitch);
    await ny.page.screenshot('owner-tree-switched-theme.png');
    ok('existing tree switches theme and style without touching key or reveal time');

    // Homepage only lists trees that belong to the active site theme.
    await ny.page.navigate(APP_URL);
    await ny.page.waitFor("document.querySelector('#app .view') && !document.querySelector('.view-loading')", 'home after tree theme switched', 15000);
    const isolatedHome = await ny.page.eval("({ cards: document.querySelectorAll('.tree-card').length, brandIcon: document.querySelector('.brand-mark').getAttribute('data-icon'), brand: document.querySelector('.brand-cn').innerText })");
    if (isolatedHome.cards !== 0 || isolatedHome.brandIcon !== 'lantern' || isolatedHome.brand !== '灯河') throw new Error('homepage leaked another theme tree: ' + JSON.stringify(isolatedHome));
    await ny.page.eval("document.querySelector('.brand').click(); true");
    await ny.page.waitFor("document.querySelector('[data-action=\"pick-site-theme\"][data-theme-id=\"christmas\"]')", 'site gallery after tree switch');
    await ny.page.eval("document.querySelector('[data-action=\"pick-site-theme\"][data-theme-id=\"christmas\"]').click(); true");
    await ny.page.waitFor("document.querySelector('#modal-root').hidden && document.documentElement.getAttribute('data-theme') === 'christmas' && document.querySelector('.tree-card') && document.querySelector('.brand-mark').getAttribute('data-icon') === 'tree' && document.querySelector('#site-favicon').getAttribute('href').endsWith('assets/themes/christmas/favicon.svg')", 'home only shows christmas after site switch', 15000);
    const isolatedHomeChristmas = await ny.page.eval("({ cards: document.querySelectorAll('.tree-card').length, treeIcons: document.querySelectorAll('.tree-card .mini-tree[data-icon=\"tree\"]').length, brandIcon: document.querySelector('.brand-mark').getAttribute('data-icon') })");
    if (isolatedHomeChristmas.cards !== 1 || isolatedHomeChristmas.treeIcons !== 1 || isolatedHomeChristmas.brandIcon !== 'tree') throw new Error('homepage christmas isolation mismatch: ' + JSON.stringify(isolatedHomeChristmas));
    await ny.page.screenshot('owner-home-christmas-isolated.png');
    ok('homepage cards are isolated by active theme; brand icon and favicon follow theme icons');

    // Birthday theme: one theme package with two selectable styles (spring / autumn).
    const bd = await newContext(browserCdp, 'birthday');
    contexts.push(bd);
    await bd.page.navigate(APP_URL);
    await bd.page.waitFor("document.querySelector('[data-action=\"open-create\"]')", 'birthday initial home');
    await bd.page.eval("document.querySelector('.brand').click(); true");
    await bd.page.waitFor("document.querySelector('.theme-gallery-card')", 'theme gallery with birthday');
    const bdGallery = await bd.page.eval("({ cards: document.querySelectorAll('.theme-gallery-card').length, spring: !!document.querySelector('[data-action=\"pick-site-theme\"][data-theme-id=\"birthday\"][data-style-id=\"spring\"]'), autumn: !!document.querySelector('[data-action=\"pick-site-theme\"][data-theme-id=\"birthday\"][data-style-id=\"autumn\"]'), previews: document.querySelectorAll('.theme-gallery-stage .birthday-stage').length })");
    if (bdGallery.cards < 4 || !bdGallery.spring || !bdGallery.autumn || bdGallery.previews < 2) throw new Error('birthday gallery mismatch: ' + JSON.stringify(bdGallery));
    await bd.page.screenshot('theme-picker-birthday.png');
    await bd.page.eval("document.querySelector('[data-action=\"pick-site-theme\"][data-theme-id=\"birthday\"][data-style-id=\"spring\"]').click(); true");
    await bd.page.waitFor("document.querySelector('#modal-root').hidden && document.documentElement.getAttribute('data-theme') === 'birthday' && document.documentElement.getAttribute('data-style') === 'spring' && document.querySelector('.birthday-spring-stage') && document.querySelector('.brand-cn').innerText === '岁时'", 'home switched to birthday spring', 15000);
    await bd.page.waitFor("Array.from(document.querySelectorAll('.hero-deco img')).every(i => i.complete && i.naturalWidth > 0)", 'birthday hero art loaded', 15000);
    const bdSpringHome = await bd.page.eval("({ brand: document.querySelector('.brand-cn').innerText, title: document.title, homeText: document.querySelector('.hero-copy h1').innerText, icon: document.querySelector('.brand-mark').getAttribute('data-icon'), favicon: document.querySelector('#site-favicon').getAttribute('href'), items: document.querySelectorAll('.birthday-spring-stage .birthday-item').length, decoImgs: Array.from(document.querySelectorAll('.hero-deco img')).map(i => i.getAttribute('src') + ':' + (i.complete && i.naturalWidth > 0)), treeStage: document.querySelectorAll('.tree-stage, .lantern-stage').length })");
    if (bdSpringHome.brand !== '岁时' || bdSpringHome.homeText.indexOf('春天') === -1 || bdSpringHome.icon !== 'flower' || !bdSpringHome.favicon.endsWith('assets/themes/birthday/spring/favicon.svg') || bdSpringHome.items !== 0 || bdSpringHome.decoImgs.length < 3 || bdSpringHome.decoImgs.some(s => s.endsWith(':false')) || bdSpringHome.treeStage !== 0 || bdSpringHome.title.indexOf('岁时') === -1) throw new Error('birthday spring home mismatch: ' + JSON.stringify(bdSpringHome));
    await bd.page.screenshot('owner-home-birthday-spring.png');
    await bd.page.eval("document.querySelector('[data-action=\"open-create\"]').click(); true");
    await bd.page.waitFor("document.querySelector('#create-form')", 'birthday create modal');
    const bdCreate = await bd.page.eval("(() => { const rule = window.ShuxiaThemes.defaultRevealRule('birthday'); const now = Date.now(); const got = new Date(document.querySelector('#create-reveal').value).getTime(); return { hint: (document.querySelector('.create-theme-hint') || {}).innerText || '', immediate: rule.immediate === true, delta: Math.abs(got - now) }; })()");
    if (!bdCreate.immediate || bdCreate.delta > 120000 || bdCreate.hint.indexOf('春日森系') === -1) throw new Error('birthday create state mismatch: ' + JSON.stringify(bdCreate));
    await bd.page.eval(setValueScript('#create-owner', '春寿星'));
    await bd.page.eval(setValueScript('#create-name', '春日花海'));
    await bd.page.eval("document.querySelector('#create-form').requestSubmit(); true");
    await bd.page.waitFor("location.hash.indexOf('#/tree/tx_') === 0 && document.documentElement.getAttribute('data-theme') === 'birthday' && document.documentElement.getAttribute('data-style') === 'spring' && document.querySelector('.birthday-spring-stage')", 'birthday spring tree', 20000);
    await bd.page.waitFor("(() => { const imgs = Array.from(document.querySelectorAll('#scene-bg img, .birthday-stage-bg')); return imgs.length >= 2 && imgs.every(i => i.complete && i.naturalWidth > 0); })()", 'birthday spring assets loaded');
    const bdSpringTree = await bd.page.eval("({ heading: document.querySelector('.tree-side h1').innerText, stageBg: (document.querySelector('.birthday-stage-bg') || {}).getAttribute ? document.querySelector('.birthday-stage-bg').getAttribute('src') : '', deco: document.querySelectorAll('.spring-deco').length, trellis: document.querySelectorAll('.spring-trellis').length, title: document.title })");
    if (bdSpringTree.heading !== '春日花海' || !/birthday\/spring\/scene-flowersea\.svg$/.test(bdSpringTree.stageBg) || bdSpringTree.deco !== 0 || bdSpringTree.trellis !== 0 || bdSpringTree.title.indexOf('岁时') === -1) throw new Error('birthday spring tree mismatch: ' + JSON.stringify(bdSpringTree));
    await bd.page.screenshot('owner-tree-birthday-spring.png');
    ok('birthday theme spring style: blue sky, kites, flower sea and butterflies with icon/favicon mapping and immediate reveal');

    await bd.page.navigate(APP_URL);
    await bd.page.waitFor("document.querySelector('.brand') && document.documentElement.getAttribute('data-theme') === 'birthday'", 'birthday home after spring tree');
    await bd.page.eval("document.querySelector('.brand').click(); true");
    await bd.page.waitFor("document.querySelector('[data-action=\"pick-site-theme\"][data-theme-id=\"birthday\"][data-style-id=\"autumn\"]')", 'birthday gallery after spring tree');
    await bd.page.eval("document.querySelector('[data-action=\"pick-site-theme\"][data-theme-id=\"birthday\"][data-style-id=\"autumn\"]').click(); true");
    await bd.page.waitFor("document.querySelector('#modal-root').hidden && document.documentElement.getAttribute('data-theme') === 'birthday' && document.documentElement.getAttribute('data-style') === 'autumn' && document.querySelector('.birthday-autumn-stage') && document.querySelector('.brand-mark').getAttribute('data-icon') === 'leaf' && document.querySelector('#site-favicon').getAttribute('href').endsWith('assets/themes/birthday/autumn/favicon.svg')", 'home switched to birthday autumn', 15000);
    await bd.page.screenshot('owner-home-birthday-autumn.png');
    await bd.page.eval("document.querySelector('[data-action=\"open-create\"]').click(); true");
    await bd.page.waitFor("document.querySelector('#create-form')", 'birthday autumn create modal');
    await bd.page.eval(setValueScript('#create-owner', '秋寿星'));
    await bd.page.eval(setValueScript('#create-name', '银杏树下'));
    await bd.page.eval("document.querySelector('#create-form').requestSubmit(); true");
    await bd.page.waitFor("location.hash.indexOf('#/tree/tx_') === 0 && document.documentElement.getAttribute('data-theme') === 'birthday' && document.documentElement.getAttribute('data-style') === 'autumn' && document.querySelector('.birthday-autumn-stage')", 'birthday autumn tree', 20000);
    const bdAutumnTree = await bd.page.eval("({ heading: document.querySelector('.tree-side h1').innerText, stageBg: (document.querySelector('.birthday-stage-bg') || {}).getAttribute ? document.querySelector('.birthday-stage-bg').getAttribute('src') : '', table: document.querySelectorAll('.autumn-table').length, lines: document.querySelectorAll('.autumn-lines').length, items: document.querySelectorAll('.birthday-autumn-stage .birthday-item').length })");
    if (bdAutumnTree.heading !== '银杏树下' || !/birthday\/autumn\/scene-ginkgo\.svg$/.test(bdAutumnTree.stageBg) || bdAutumnTree.table !== 0 || bdAutumnTree.lines !== 0 || bdAutumnTree.items !== 0) throw new Error('birthday autumn tree mismatch: ' + JSON.stringify(bdAutumnTree));
    await bd.page.screenshot('owner-tree-birthday-autumn.png');
    await bd.page.eval("document.querySelector('[data-action=\"open-share\"]').click(); true");
    await bd.page.waitFor("document.querySelector('#share-url')", 'birthday autumn share modal');
    const bdInviteUrl = await bd.page.eval("document.querySelector('#share-url').value");
    await bd.page.eval("document.querySelector('.modal-close').click(); true");
    const bdGuest = await newContext(browserCdp, 'birthday-guest');
    contexts.push(bdGuest);
    await bdGuest.page.navigate(bdInviteUrl);
    await bdGuest.page.waitFor("document.documentElement.getAttribute('data-theme') === 'birthday' && document.documentElement.getAttribute('data-style') === 'autumn' && document.querySelector('.birthday-autumn-stage') && document.querySelector('#invite-write')", 'birthday autumn invite', 20000);
    const bdInvite = await bdGuest.page.eval("({ brand: document.querySelector('.brand-cn').innerText, cta: document.querySelector('#invite-write').innerText, title: document.title, items: document.querySelectorAll('.birthday-autumn-stage .birthday-item').length })");
    if (bdInvite.brand !== '岁时' || bdInvite.cta.indexOf('写一封生日祝福') === -1 || bdInvite.title.indexOf('岁时') === -1 || bdInvite.items !== 0) throw new Error('birthday autumn invite mismatch: ' + JSON.stringify(bdInvite));
    await bdGuest.page.screenshot('guest-invite-birthday-autumn.png');
    // Only real letters are hung: empty stages stay empty, and ornaments are isolated by season.
    await bdGuest.page.eval("document.querySelector('#invite-write').click(); true");
    await bdGuest.page.waitFor("location.hash === '#/write' && document.querySelector('#write-form')", 'birthday write page from invite');
    await bdGuest.page.waitFor("document.documentElement.getAttribute('data-theme') === 'birthday' && document.documentElement.getAttribute('data-style') === 'autumn' && document.querySelector('.birthday-autumn-stage')", 'birthday write keeps autumn');
    const autumnChoices = await bdGuest.page.eval("Array.from(document.querySelectorAll('input[name=\"ornament\"]')).map(i => i.value)");
    if (autumnChoices.length < 4 || autumnChoices.some(v => v.indexOf('ginkgo-') !== 0)) throw new Error('autumn ornament choices tried to leak: ' + JSON.stringify(autumnChoices));
    await bdGuest.page.eval(setValueScript('#write-name', '秋客'));
    await bdGuest.page.eval(setValueScript('#write-text', '生日快乐，愿秋风把好消息都吹给你。'));
    await bdGuest.page.eval("document.querySelector('#write-form').requestSubmit(); true");
    await bdGuest.page.waitFor("location.hash.startsWith('#/write/dr_') && document.querySelector('.form-actions [data-action=open-seal-draft]')", 'birthday autumn draft saved');
    await bdGuest.page.eval("document.querySelector('.form-actions [data-action=\"open-seal-draft\"]').click(); true");
    await bdGuest.page.waitFor("document.querySelector('#seal-draft-form')", 'birthday seal modal');
    await bdGuest.page.eval(setValueScript('#seal-draft-invite', bdInviteUrl));
    await bdGuest.page.eval("document.querySelector('#seal-draft-form').requestSubmit(); true");
    await bdGuest.page.waitFor("location.hash.startsWith('#/result/') && document.querySelector('#result-field')", 'birthday result page', 20000);
    const bdField = await bdGuest.page.eval("document.querySelector('#result-field').value");
    await bdGuest.page.screenshot('guest-result-birthday-autumn.png');
    // Opening the QR deep link on the owner's browser should show the import confirmation.
    await bd.page.eval("location.hash = '#/import/' + encodeURIComponent(arguments[0]); true".replace("arguments[0]", JSON.stringify(bdField)));
    await bd.page.waitFor("location.hash.indexOf('#/tree/') === 0 && document.querySelector('.confirm-letter [data-action=\"confirm-import\"]')", 'deep link import confirmation', 20000);
    await bd.page.eval("document.querySelector('[data-action=\"confirm-import\"]').click(); true");
    await bd.page.waitFor("document.querySelectorAll('.birthday-autumn-stage .birthday-item').length === 1", 'one real autumn letter on stage', 20000);
    const bdAutumnLetter = await bd.page.eval("(() => { const n = document.querySelector('.birthday-autumn-stage .birthday-item'); return { cls: n.className, deco: document.querySelectorAll('.autumn-deco').length }; })()");
    if (!/orn-ginkgo-(gold|amber|jade|pale)/.test(bdAutumnLetter.cls) || bdAutumnLetter.deco !== 0) throw new Error('autumn letter stage mismatch: ' + JSON.stringify(bdAutumnLetter));
    await bd.page.screenshot('owner-tree-birthday-autumn-letter.png');
    // Spring stage: deterministic per-letter randomness, butterflies only, never pre-hung.
    const springCheck = await bd.page.eval("(() => { const theme = window.ShuxiaThemes.get('birthday', 'spring'); const items = [{ id: 'seed-letter-a', treeId: 't', name: 'A', ornament: 'butterfly-pink', sealed: false }, { id: 'seed-letter-b', treeId: 't', name: 'B', ornament: 'butterfly-gold', sealed: false }]; const a = window.ShuxiaSpringStage.render(items, theme); const b = window.ShuxiaSpringStage.render(items, theme); const d = document.createElement('div'); d.innerHTML = a; const nodes = Array.from(d.querySelectorAll('.birthday-item')); return { same: a === b, count: nodes.length, deco: d.querySelectorAll('.spring-deco').length, classes: nodes.map(n => n.className), pos: nodes.map(n => n.style.getPropertyValue('--x') + ',' + n.style.getPropertyValue('--y') + ',' + n.style.getPropertyValue('--r')) }; })()");
    if (!springCheck.same || springCheck.count !== 2 || springCheck.deco !== 0 || springCheck.classes.some(c => !/orn-butterfly-(pink|blue|gold|white)/.test(c)) || springCheck.pos[0] === springCheck.pos[1]) throw new Error('spring random stage mismatch: ' + JSON.stringify(springCheck));
    ok('birthday template: spring and autumn styles switch independently, and invite preserves birthday style');

    const allErrors = [...owner.page.errors, ...guest.page.errors, ...writer.page.errors, ...restore.page.errors, ...ny.page.errors, ...nyGuest.page.errors, ...bd.page.errors, ...bdGuest.page.errors].filter((e) => !e.includes('favicon'));
    if (allErrors.length) throw new Error('Browser errors:\n' + allErrors.join('\n'));

    console.log('browser test OK (' + checks.length + ' checks)');
  } finally {
    for (const context of contexts) {
      try { await browserCdp.send('Target.disposeBrowserContext', { browserContextId: context.browserContextId }); } catch { /* ignore */ }
      context.page.cdp.close();
    }
    browserCdp.close();
  }
}

run().catch((error) => { console.error('BROWSER TEST FAILED:', error.message); process.exitCode = 1; });
