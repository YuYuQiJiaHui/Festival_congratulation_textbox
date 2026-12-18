/* Node smoke tests for js/core.js (no dependencies). */
'use strict';
const assert = require('assert');
const core = require('../js/core.js');
global.window = global;
require('../js/themes.js');
require('../js/themes/christmas.js');
require('../js/themes/newyear.js');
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
  console.log('core tests OK; max field length =', maxMsg.field.length, '; sourceCode =', sourceCode);
})().catch((err) => { console.error(err); process.exit(1); });
