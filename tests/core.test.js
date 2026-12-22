/* Node smoke tests for js/core.js (no dependencies). */
'use strict';
const assert = require('assert');
const core = require('../js/core.js');
global.window = global;
require('../js/themes.js');
require('../js/themes/christmas.js');
require('../js/themes/newyear.js');
require('../js/themes/birthday.js');
const themes = globalThis.ShuxiaThemes;

(async () => {
  const keys = await core.generateTreeKeys();
  assert.strictEqual(core.b64urlDecode(keys.publicKey).length, 65);
  const id = await core.deriveTreeId(keys.publicKey);
  assert.match(id, /^tx_[0-9a-f]{32}$/);
  const plantedAt = 1797263000000;
  const revealAt = core.defaultRevealTime(plantedAt);
  const sourceCode = await core.deriveSourceCode('阿树', plantedAt, id);
  assert.match(sourceCode, /^[0-9A-HJKMNP-TV-Z]{5}-[0-9A-HJKMNP-TV-Z]{5}$/);
  assert.strictEqual(core.normalizeThemeId('CHRISTMAS'), 'christmas');
  assert.strictEqual(core.normalizeThemeId('<script>'), 'christmas');
  assert.strictEqual(core.normalizeThemeId(''), 'christmas');
  const tree = {
    id, publicKey: keys.publicKey, privateKeyJwk: keys.privateKeyJwk,
    ownerName: '阿树', treeName: '深夜的树', plantedAt, revealAt, sourceCode,
    themeId: 'winter_2'
  };
  const token = await core.buildInviteToken(tree);
  const invite = await core.parseInviteToken(token);
  assert.strictEqual(invite.id, id);
  assert.strictEqual(invite.ownerName, '阿树');
  assert.strictEqual(invite.sourceCode, sourceCode);
  assert.strictEqual(invite.treeName, '深夜的树');
  assert.strictEqual(invite.themeId, 'winter_2');
  const legacyPayload = { v: 1, id, pk: keys.publicKey, n: '阿树', p: plantedAt, r: revealAt, tn: '深夜的树' };
  const legacyInvite = await core.parseInviteToken(core.b64urlEncode(core.utf8(JSON.stringify(legacyPayload))));
  assert.strictEqual(legacyInvite.themeId, 'christmas');

  const message = await core.encryptMessage({
    tree, senderName: '朋友', text: '圣诞快乐，\n愿你在雪里也有灯。', ornament: 'bell', now: 1797263100000
  });
  assert.ok(message.field.startsWith('XT1.'));
  const decoded = await core.decryptMessage({ field: message.field, tree });
  assert.strictEqual(decoded.id, message.messageId);
  assert.strictEqual(decoded.senderName, '朋友');
  assert.strictEqual(decoded.text, '圣诞快乐，\n愿你在雪里也有灯。');
  assert.strictEqual(decoded.ornament, 'bell');

  const keys2 = await core.generateTreeKeys();
  const tree2 = { id: await core.deriveTreeId(keys2.publicKey), publicKey: keys2.publicKey, privateKeyJwk: keys2.privateKeyJwk };
  await assert.rejects(() => core.decryptMessage({ field: message.field, tree: tree2 }), /不是寄给当前这棵树/);

  const tampered = message.field.slice(0, -2) + (message.field.endsWith('AA') ? 'BB' : 'AA');
  await assert.rejects(() => core.decryptMessage({ field: tampered, tree }), /无法解开|太短|编码|标记/);

  // Maximum-size payload still fits one QR v40-M (2331 bytes in byte mode).
  const maxText = '雪'.repeat(300); // 900 UTF-8 bytes
  const maxMsg = await core.encryptMessage({ tree, senderName: '雪'.repeat(24), text: maxText, ornament: 'snowflake' });
  assert.ok(maxMsg.field.length <= 2331, 'field length ' + maxMsg.field.length + ' exceeds QR M capacity');
  const maxDecoded = await core.decryptMessage({ field: maxMsg.field, tree });
  assert.strictEqual(maxDecoded.text, maxText);

  const backupPayload = { tree, messages: [{ id: 'm1', text: 'hi' }] };
  const backup = await core.encryptBackup(backupPayload, 'correct horse battery staple');
  assert.strictEqual(backup.format, 'shuxia-tree-backup');
  const restored = await core.decryptBackup(backup, 'correct horse battery staple');
  assert.deepStrictEqual(restored, backupPayload);
  await assert.rejects(() => core.decryptBackup(backup, 'wrong password'), /口令不对/);

  assert.throws(() => core.buildInviteToken && core.normalizeTreeName('x'.repeat(25)), /最多 24/);

  // BGM interface: declared in themes, normalized, and not connected yet.
  const christmasAudio = themes.audio('christmas', 'tree');
  assert.strictEqual(christmasAudio.enabled, false);
  assert.strictEqual(christmasAudio.src, '');
  assert.strictEqual(christmasAudio.loop, true);
  assert.strictEqual(christmasAudio.volume, 0.35);
  assert.strictEqual(christmasAudio.fadeMs, 600);
  assert.strictEqual(christmasAudio.title, '圣诞夜 · 树下');
  assert.strictEqual(themes.audio('newyear', 'lantern').enabled, false);
  const safeAudio = themes.normalizeAudio({ enabled: true, src: 'assets/themes/christmas/audio/bgm.mp3', volume: 1.7, fadeMs: -10, loop: false, type: 'audio/mpeg', title: 't', credit: 'c', license: 'L' });
  assert.strictEqual(safeAudio.enabled, true);
  assert.strictEqual(safeAudio.src, 'assets/themes/christmas/audio/bgm.mp3');
  assert.strictEqual(safeAudio.volume, 1);
  assert.strictEqual(safeAudio.fadeMs, 0);
  assert.strictEqual(safeAudio.loop, false);
  assert.strictEqual(safeAudio.type, 'audio/mpeg');
  ['https://example.com/bgm.mp3', '//cdn.example.com/a.mp3', '/assets/audio.mp3', 'assets/../secret.mp3', 'javascript:alert(1)', ''].forEach(function (bad) {
    const normalized = themes.normalizeAudio({ enabled: true, src: bad });
    assert.strictEqual(normalized.enabled, false);
    assert.strictEqual(normalized.src, '');
  });
  // Birthday theme: a light seasonal package with spring and autumn styles.
  assert.deepStrictEqual(themes.list().map(function (t) { return t.id; }).sort(), ['birthday', 'christmas', 'newyear']);
  assert.deepStrictEqual(themes.styles('birthday').map(function (s) { return s.id; }), ['spring', 'autumn']);
  const spring = themes.get('birthday', 'spring');
  const autumn = themes.get('birthday', 'autumn');
  assert.strictEqual(spring.id, 'birthday');
  assert.strictEqual(spring.styleId, 'spring');
  assert.strictEqual(spring.name, '生日');
  assert.strictEqual(spring.styleName, '春日森系');
  assert.strictEqual(spring.stage, 'birthday-spring');
  assert.strictEqual(spring.icons.mark, 'flower');
  assert.ok(spring.ornaments.length >= 4);
  assert.ok(spring.ornaments.every(function (o) { return o.indexOf('butterfly-') === 0; }));
  assert.strictEqual(spring.ornaments.some(function (o) { return o.indexOf('ginkgo-') === 0; }), false);
  assert.strictEqual(autumn.styleId, 'autumn');
  assert.strictEqual(autumn.stage, 'birthday-autumn');
  assert.strictEqual(autumn.icons.mark, 'leaf');
  assert.ok(autumn.ornaments.length >= 4);
  assert.ok(autumn.ornaments.every(function (o) { return o.indexOf('ginkgo-') === 0; }));
  assert.strictEqual(autumn.ornaments.some(function (o) { return o.indexOf('butterfly-') === 0; }), false);
  const birthdayRule = themes.defaultRevealRule('birthday');
  assert.strictEqual(birthdayRule.immediate, true);
  assert.strictEqual(core.defaultRevealTime(plantedAt, birthdayRule), plantedAt);
  assert.strictEqual(themes.audio('birthday', 'spring').enabled, false);
  assert.strictEqual(themes.audio('birthday', 'autumn').enabled, false);
  assert.strictEqual(themes.normalizeStyleId('birthday', 'winter'), 'spring');

  // 布置模式 helpers: layout is local-only, keyed by theme:style, and validated.
  const decor = require('../js/decor.js');
  const treeTheme = themes.get('christmas', 'tree');
  const lanternTheme = themes.get('newyear', 'lantern');
  const decorTree = { id: 'tx_decor', decor: {} };
  assert.strictEqual(decor.styleKey(treeTheme), 'christmas:tree');
  assert.strictEqual(decor.styleKey(lanternTheme), 'newyear:lantern');
  assert.strictEqual(decor.styleKey(spring), 'birthday:spring');
  assert.deepStrictEqual(decor.bounds(treeTheme), { minX: 10, maxX: 90, minY: 18, maxY: 88 });
  assert.deepStrictEqual(decor.layoutFor(decorTree, treeTheme), { positions: {}, extras: [] });
  assert.strictEqual(decor.hasLayout(decor.layoutFor(decorTree, treeTheme)), false);
  assert.deepStrictEqual(decor.setPosition(decorTree, treeTheme, 'tm_a', 2, 120), { x: 10, y: 88 });
  assert.deepStrictEqual(decor.layoutFor(decorTree, treeTheme).positions.tm_a, { x: 10, y: 88 });
  assert.strictEqual(decor.hasLayout(decor.layoutFor(decorTree, treeTheme)), true);
  assert.deepStrictEqual(decor.setPosition(decorTree, spring, 'tm_s', 120, -5), { x: 92, y: 8 });
  assert.deepStrictEqual(decor.layoutFor(decorTree, spring).positions, { tm_s: { x: 92, y: 8 } });
  assert.strictEqual(decor.layoutFor(decorTree, treeTheme).positions.tm_s, undefined);
  const firstExtra = decor.addExtra(decorTree, treeTheme, 'star');
  assert.ok(firstExtra && firstExtra.id.indexOf('dc_') === 0);
  assert.strictEqual(decor.layoutFor(decorTree, treeTheme).extras.length, 1);
  assert.deepStrictEqual(decor.moveExtra(decorTree, treeTheme, firstExtra.id, 50, 50), { x: 50, y: 50 });
  for (let i = 0; i < 50; i++) decor.addExtra(decorTree, treeTheme, 'ball');
  assert.strictEqual(decor.layoutFor(decorTree, treeTheme).extras.length, decor.MAX_EXTRAS);
  assert.strictEqual(decor.addExtra(decorTree, treeTheme, 'ball'), null);
  assert.strictEqual(decor.removeExtra(decorTree, treeTheme, firstExtra.id), true);
  assert.strictEqual(decor.layoutFor(decorTree, treeTheme).extras.some(function (e) { return e.id === firstExtra.id; }), false);
  decor.clearExtras(decorTree, treeTheme);
  assert.strictEqual(decor.layoutFor(decorTree, treeTheme).extras.length, 0);
  assert.strictEqual(decor.hasLayout(decor.layoutFor(decorTree, treeTheme)), true);
  decor.clearPositions(decorTree, treeTheme);
  assert.strictEqual(decor.hasLayout(decor.layoutFor(decorTree, treeTheme)), false);
  decor.reset(decorTree, spring);
  assert.strictEqual(Object.prototype.hasOwnProperty.call(decorTree.decor, 'birthday:spring'), false);
  const dirty = decor.normalizeLayout({
    positions: { bad: { x: 'a', y: 3 }, good: { x: 50, y: 50 } },
    extras: [{ id: 'x', kind: '<script>', x: 1, y: 1 }, { id: 'ok', kind: 'star', x: 20, y: 20 }]
  }, treeTheme);
  assert.deepStrictEqual(Object.keys(dirty.positions), ['good']);
  assert.strictEqual(dirty.extras.length, 1);
  assert.strictEqual(dirty.extras[0].kind, 'star');
  assert.strictEqual(decor.removeExtra(decorTree, treeTheme, 'nope'), false);

  console.log('core tests OK; max field length =', maxMsg.field.length, '; sourceCode =', sourceCode);
})().catch((err) => { console.error(err); process.exit(1); });
