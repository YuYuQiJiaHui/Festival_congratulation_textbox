/*!
 * 树下 · core.js
 * Copyright (C) 2026 树下 contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 *
 * Pure, DOM-free helpers: IDs, invite tokens, WebCrypto envelopes and backups.
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.ShuxiaCore = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var ENVELOPE_PREFIX = 'XT1.';
  var ENVELOPE_MAGIC = new Uint8Array([0x58, 0x54, 0x30, 0x31]); // XT01
  var MAX_TEXT_CHARS = 300;
  var MAX_TEXT_BYTES = 1200;
  var MAX_NAME_CHARS = 24;
  var MAX_NAME_BYTES = 80;
  var MAX_TREE_NAME_CHARS = 24;
  var DEFAULT_TREE_NAME = '未命名的树';
  var DEFAULT_THEME_ID = 'christmas';
  var THEME_ID_PATTERN = /^[a-z0-9][a-z0-9_-]{0,31}$/;
  var PBKDF2_ITERATIONS = 250000;
  var ORNAMENTS = [
    { id: 'ball', label: '红莓球' },
    { id: 'star', label: '星星' },
    { id: 'bell', label: '铃铛' },
    { id: 'candy', label: '拐杖糖' },
    { id: 'envelope', label: '信封' },
    { id: 'snowflake', label: '雪片' },
    { id: 'pinecone', label: '松果' },
    { id: 'moon', label: '月亮' },
    { id: 'lantern', label: '红灯笼' },
    { id: 'sky', label: '孔明灯' },
    { id: 'flower', label: '小花' },
    { id: 'leaf', label: '枫叶' },
    { id: 'butterfly-pink', label: '粉蝶' },
    { id: 'butterfly-blue', label: '蓝蝶' },
    { id: 'butterfly-gold', label: '金蝶' },
    { id: 'butterfly-white', label: '白蝶' },
    { id: 'ginkgo-gold', label: '金杏叶' },
    { id: 'ginkgo-amber', label: '蜜杏叶' },
    { id: 'ginkgo-jade', label: '青杏叶' },
    { id: 'ginkgo-pale', label: '淡杏叶' }
  ];
  var ORNAMENT_IDS = ORNAMENTS.map(function (o) { return o.id; });

  var B64_LOOKUP = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
  var B32_LOOKUP = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

  function getSubtle() {
    var c = (typeof globalThis !== 'undefined' && globalThis.crypto) || null;
    if (!c || !c.subtle) throw new Error('当前环境不支持 WebCrypto；请使用现代浏览器并通过 HTTPS 打开。');
    return c.subtle;
  }
  function utf8(str) { return new TextEncoder().encode(String(str)); }
  function fromUtf8(bytes) { return new TextDecoder('utf-8', { fatal: true }).decode(bytes); }
  function randomBytes(n) {
    var out = new Uint8Array(n);
    var c = (typeof globalThis !== 'undefined' && globalThis.crypto) || null;
    if (!c || !c.getRandomValues) throw new Error('当前环境无法生成安全随机数。');
    c.getRandomValues(out);
    return out;
  }
  function concatBytes(parts) {
    var total = 0, i;
    for (i = 0; i < parts.length; i++) total += parts[i].length;
    var out = new Uint8Array(total);
    var offset = 0;
    for (i = 0; i < parts.length; i++) {
      out.set(parts[i], offset);
      offset += parts[i].length;
    }
    return out;
  }
  function bytesEqual(a, b) {
    if (!a || !b || a.length !== b.length) return false;
    var diff = 0;
    for (var i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
    return diff === 0;
  }
  function b64urlEncode(bytes) {
    var out = '', i;
    for (i = 0; i + 2 < bytes.length; i += 3) {
      var n = (bytes[i] << 16) | (bytes[i + 1] << 8) | bytes[i + 2];
      out += B64_LOOKUP[(n >>> 18) & 63] + B64_LOOKUP[(n >>> 12) & 63] + B64_LOOKUP[(n >>> 6) & 63] + B64_LOOKUP[n & 63];
    }
    var rem = bytes.length - i;
    if (rem === 1) {
      var n1 = bytes[i] << 16;
      out += B64_LOOKUP[(n1 >>> 18) & 63] + B64_LOOKUP[(n1 >>> 12) & 63];
    } else if (rem === 2) {
      var n2 = (bytes[i] << 16) | (bytes[i + 1] << 8);
      out += B64_LOOKUP[(n2 >>> 18) & 63] + B64_LOOKUP[(n2 >>> 12) & 63] + B64_LOOKUP[(n2 >>> 6) & 63];
    }
    return out;
  }
  function b64urlDecode(str) {
    str = String(str).trim().replace(/=+$/g, '');
    if (!/^[A-Za-z0-9_-]*$/.test(str)) throw new Error('编码格式不对。');
    var pad = (4 - (str.length % 4)) % 4;
    if (str.length % 4 === 1) throw new Error('编码长度不对。');
    var s = str.replace(/-/g, '+').replace(/_/g, '/') + new Array(pad + 1).join('=');
    var bin;
    try { bin = atob(s); } catch (e) { throw new Error('编码格式不对。'); }
    var out = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }
  function hex(bytes) {
    var out = '';
    for (var i = 0; i < bytes.length; i++) out += bytes[i].toString(16).padStart(2, '0');
    return out;
  }
  function base32Code(bytes, length) {
    var out = '', buffer = 0, bits = 0;
    for (var i = 0; i < bytes.length && out.length < length; i++) {
      buffer = (buffer << 8) | bytes[i];
      bits += 8;
      while (bits >= 5 && out.length < length) {
        bits -= 5;
        out += B32_LOOKUP[(buffer >>> bits) & 31];
        buffer &= (1 << bits) - 1;
      }
    }
    if (out.length < length && bits > 0) out += B32_LOOKUP[(buffer << (5 - bits)) & 31];
    return out.slice(0, length);
  }
  async function sha256(bytes) {
    return new Uint8Array(await getSubtle().digest('SHA-256', bytes));
  }
  function codePointCount(str) { return Array.from(String(str)).length; }
  function utf8Length(str) { return utf8(str).length; }
  function normalizeName(str) {
    return String(str == null ? '' : str).normalize('NFC').trim().replace(/\s+/g, ' ');
  }
  function normalizeTreeName(str) {
    var s = normalizeName(str);
    if (!s) return DEFAULT_TREE_NAME;
    if (codePointCount(s) > MAX_TREE_NAME_CHARS) throw new Error('树的名字最多 ' + MAX_TREE_NAME_CHARS + ' 个字符。');
    return s;
  }
  function normalizeThemeId(value) {
    var id = String(value == null ? '' : value).trim().toLowerCase();
    return THEME_ID_PATTERN.test(id) ? id : DEFAULT_THEME_ID;
  }
  function normalizeStyleId(value) {
    var id = String(value == null ? '' : value).trim().toLowerCase();
    return id && THEME_ID_PATTERN.test(id) ? id : '';
  }
  function validateMessageInput(input) {
    var senderName = normalizeName(input && input.senderName);
    var text = String((input && input.text) == null ? '' : input.text).replace(/\r\n?/g, '\n').trim();
    if (codePointCount(senderName) > MAX_NAME_CHARS || utf8Length(senderName) > MAX_NAME_BYTES) {
      throw new Error('名字最多 ' + MAX_NAME_CHARS + ' 个字符（' + MAX_NAME_BYTES + ' 字节）。');
    }
    if (!text) throw new Error('信的内容不能为空。');
    if (codePointCount(text) > MAX_TEXT_CHARS) throw new Error('正文最多 ' + MAX_TEXT_CHARS + ' 个字符。');
    if (utf8Length(text) > MAX_TEXT_BYTES) throw new Error('正文最多 ' + MAX_TEXT_BYTES + ' 字节（约 400 个汉字），请精简一下。');
    var ornament = input && input.ornament;
    if (ORNAMENT_IDS.indexOf(ornament) === -1) ornament = 'ball';
    return { senderName: senderName, text: text, ornament: ornament };
  }
  function isOrnament(id) { return ORNAMENT_IDS.indexOf(id) !== -1; }
  function ornamentLabel(id) {
    for (var i = 0; i < ORNAMENTS.length; i++) if (ORNAMENTS[i].id === id) return ORNAMENTS[i].label;
    return '挂饰';
  }

  // ---------- IDs ----------
  async function deriveTreeId(publicKeyB64) {
    var raw = b64urlDecode(publicKeyB64);
    if (raw.length !== 65 || raw[0] !== 4) throw new Error('树公钥格式不对。');
    var digest = await sha256(raw);
    return 'tx_' + hex(digest.slice(0, 16));
  }
  async function deriveSourceCode(ownerName, plantedAt, treeId) {
    var msg = normalizeName(ownerName) + '\u0000' + String(plantedAt) + '\u0000' + String(treeId);
    var digest = await sha256(utf8(msg));
    var code = base32Code(digest, 10);
    return code.slice(0, 5) + '-' + code.slice(5);
  }
  function formatLocalDateTime(ts) {
    var d = new Date(ts);
    if (isNaN(d.getTime())) return '';
    function p(n) { return String(n).padStart(2, '0'); }
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
  }
  function toLocalInputValue(ts) {
    var d = new Date(ts);
    function p(n) { return String(n).padStart(2, '0'); }
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + 'T' + p(d.getHours()) + ':' + p(d.getMinutes());
  }
  async function generateTreeKeys() {
    var subtle = getSubtle();
    var pair = await subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
    var raw = new Uint8Array(await subtle.exportKey('raw', pair.publicKey));
    var jwk = await subtle.exportKey('jwk', pair.privateKey);
    return {
      publicKey: b64urlEncode(raw),
      privateKeyJwk: { kty: 'EC', crv: 'P-256', x: jwk.x, y: jwk.y, d: jwk.d }
    };
  }
  async function importPublicRaw(publicKeyB64) {
    var raw = b64urlDecode(publicKeyB64);
    if (raw.length !== 65 || raw[0] !== 4) throw new Error('树公钥格式不对。');
    return getSubtle().importKey('raw', raw, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  }
  async function importPrivateJwk(jwk) {
    if (!jwk || jwk.kty !== 'EC' || jwk.crv !== 'P-256' || !jwk.d || !jwk.x || !jwk.y) {
      throw new Error('树私钥损坏，无法读取。');
    }
    return getSubtle().importKey('jwk', { kty: 'EC', crv: 'P-256', x: jwk.x, y: jwk.y, d: jwk.d },
      { name: 'ECDH', namedCurve: 'P-256' }, false, ['deriveBits']);
  }
  async function deriveMessageKey(privateKey, publicKey, nonce, treeId) {
    var subtle = getSubtle();
    var bits = new Uint8Array(await subtle.deriveBits({ name: 'ECDH', public: publicKey }, privateKey, 256));
    var hkdfKey = await subtle.importKey('raw', bits, 'HKDF', false, ['deriveKey']);
    return subtle.deriveKey(
      { name: 'HKDF', hash: 'SHA-256', salt: nonce, info: utf8('shuxia-msg-v1|' + treeId) },
      hkdfKey,
      { name: 'AES-GCM', length: 256 },
      false,
      ['encrypt', 'decrypt']
    );
  }
  async function envelopeTag(treeId) {
    return (await sha256(utf8(String(treeId)))).slice(0, 8);
  }

  // ---------- Invite tokens ----------
  async function buildInviteToken(tree) {
    var payload = {
      v: 1,
      id: tree.id,
      pk: tree.publicKey,
      n: normalizeName(tree.ownerName),
      p: tree.plantedAt,
      r: tree.revealAt,
      tn: tree.treeName || '',
      th: normalizeThemeId(tree.themeId),
      st: normalizeStyleId(tree.styleId)
    };
    return b64urlEncode(utf8(JSON.stringify(payload)));
  }
  async function parseInviteToken(token) {
    var obj;
    try {
      obj = JSON.parse(fromUtf8(b64urlDecode(String(token).trim())));
    } catch (e) {
      throw new Error('邀请链接已经损坏或不完整。');
    }
    if (!obj || obj.v !== 1) throw new Error('这是未知版本的邀请链接。');
    if (typeof obj.pk !== 'string' || typeof obj.id !== 'string') throw new Error('邀请信息缺少树的信息。');
    if (typeof obj.n !== 'string' || typeof obj.p !== 'number' || !isFinite(obj.p) || typeof obj.r !== 'number' || !isFinite(obj.r)) {
      throw new Error('邀请信息格式不对。');
    }
    var ownerName = normalizeName(obj.n);
    if (!ownerName || codePointCount(ownerName) > MAX_NAME_CHARS || utf8Length(ownerName) > MAX_NAME_BYTES) {
      throw new Error('邀请里的名字不合法。');
    }
    var treeId = await deriveTreeId(obj.pk);
    if (treeId !== obj.id) throw new Error('邀请里的树编号对不上，链接可能被改动过。');
    var treeName = normalizeTreeName(typeof obj.tn === 'string' ? obj.tn : '');
    var sourceCode = await deriveSourceCode(ownerName, obj.p, treeId);
    return {
      v: 1, id: treeId, publicKey: obj.pk, ownerName: ownerName, treeName: treeName,
      plantedAt: obj.p, revealAt: obj.r, sourceCode: sourceCode,
      themeId: normalizeThemeId(typeof obj.th === 'string' ? obj.th : ''),
      styleId: normalizeStyleId(typeof obj.st === 'string' ? obj.st : '')
    };
  }

  // ---------- Envelopes ----------
  async function encryptMessage(options) {
    var tree = options && options.tree;
    if (!tree || typeof tree.id !== 'string' || typeof tree.publicKey !== 'string') throw new Error('没有可用的树公钥。');
    var cleaned = validateMessageInput(options);
    var sentAt = typeof options.now === 'number' ? options.now : Date.now();
    var subtle = getSubtle();
    var ownerPublic = await importPublicRaw(tree.publicKey);
    var ephemeral = await subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
    var ephemeralRaw = new Uint8Array(await subtle.exportKey('raw', ephemeral.publicKey));
    var nonce = randomBytes(12);
    var key = await deriveMessageKey(ephemeral.privateKey, ownerPublic, nonce, tree.id);
    var messageId = b64urlEncode(randomBytes(16));
    var payload = { v: 1, id: messageId, n: cleaned.senderName, m: cleaned.text, o: cleaned.ornament, t: sentAt };
    var aad = utf8('shuxia-envelope-v1|' + tree.id);
    var ciphertext = new Uint8Array(await subtle.encrypt(
      { name: 'AES-GCM', iv: nonce, additionalData: aad, tagLength: 128 },
      key,
      utf8(JSON.stringify(payload))
    ));
    var tag = await envelopeTag(tree.id);
    var version = new Uint8Array([1]);
    var out = concatBytes([ENVELOPE_MAGIC, version, tag, ephemeralRaw, nonce, ciphertext]);
    return {
      field: ENVELOPE_PREFIX + b64urlEncode(out),
      payload: payload,
      messageId: messageId,
      sentAt: sentAt
    };
  }
  function parseEnvelopeField(field) {
    var s = String(field == null ? '' : field).trim();
    if (s.indexOf(ENVELOPE_PREFIX) !== 0) throw new Error('这不是《树下》的密文字段（应以 XT1. 开头）。');
    s = s.slice(ENVELOPE_PREFIX.length).replace(/\s+/g, '');
    var raw = b64urlDecode(s);
    if (raw.length < 4 + 1 + 8 + 65 + 12 + 16) throw new Error('密文字段太短，可能没有复制完整。');
    if (!bytesEqual(raw.slice(0, 4), ENVELOPE_MAGIC)) throw new Error('密文字段开头标记不对，可能复制错了。');
    var version = raw[4];
    if (version !== 1) throw new Error('这封信来自未知版本，无法读取。');
    return {
      raw: raw,
      version: version,
      tag: raw.slice(5, 13),
      ephemeralPublicKey: b64urlEncode(raw.slice(13, 78)),
      nonce: raw.slice(78, 90),
      ciphertext: raw.slice(90)
    };
  }
  async function decryptMessage(options) {
    var tree = options && options.tree;
    if (!tree || typeof tree.id !== 'string') throw new Error('没有当前树。');
    var env = parseEnvelopeField(options.field);
    var expectedTag = await envelopeTag(tree.id);
    if (!bytesEqual(env.tag, expectedTag)) throw new Error('这封信不是寄给当前这棵树的（树编号对不上）。');
    var subtle = getSubtle();
    var privateKey = await importPrivateJwk(tree.privateKeyJwk);
    var ephemeralPublic = await subtle.importKey('raw', b64urlDecode(env.ephemeralPublicKey),
      { name: 'ECDH', namedCurve: 'P-256' }, false, []);
    var key = await deriveMessageKey(privateKey, ephemeralPublic, env.nonce, tree.id);
    var plain;
    try {
      plain = await subtle.decrypt(
        { name: 'AES-GCM', iv: env.nonce, additionalData: utf8('shuxia-envelope-v1|' + tree.id), tagLength: 128 },
        key,
        env.ciphertext
      );
    } catch (e) {
      throw new Error('无法解开这封信：内容可能被改动过，或者这棵树不匹配。');
    }
    var payload;
    try { payload = JSON.parse(fromUtf8(new Uint8Array(plain))); } catch (e) { throw new Error('信封内容损坏。'); }
    if (!payload || payload.v !== 1 || typeof payload.id !== 'string' || payload.id.length < 8 || payload.id.length > 64) {
      throw new Error('信封格式不对。');
    }
    if (typeof payload.n !== 'string' || typeof payload.m !== 'string' || typeof payload.o !== 'string' || typeof payload.t !== 'number' || !isFinite(payload.t)) {
      throw new Error('信封字段不完整。');
    }
    var cleaned = validateMessageInput({ senderName: payload.n, text: payload.m, ornament: payload.o });
    return {
      id: payload.id,
      senderName: cleaned.senderName,
      text: cleaned.text,
      ornament: cleaned.ornament,
      sentAt: payload.t
    };
  }

  // ---------- Encrypted backups ----------
  async function deriveBackupKey(passphrase, salt, iterations) {
    var subtle = getSubtle();
    var base = await subtle.importKey('raw', utf8(passphrase), 'PBKDF2', false, ['deriveKey']);
    return subtle.deriveKey(
      { name: 'PBKDF2', salt: salt, iterations: iterations, hash: 'SHA-256' },
      base,
      { name: 'AES-GCM', length: 256 },
      false,
      ['encrypt', 'decrypt']
    );
  }
  async function encryptBackup(payload, passphrase) {
    if (typeof passphrase !== 'string' || passphrase.length < 8) throw new Error('备份口令至少 8 位。');
    var subtle = getSubtle();
    var salt = randomBytes(16);
    var iv = randomBytes(12);
    var key = await deriveBackupKey(passphrase, salt, PBKDF2_ITERATIONS);
    var ciphertext = new Uint8Array(await subtle.encrypt(
      { name: 'AES-GCM', iv: iv, additionalData: utf8('shuxia-tree-backup-v1'), tagLength: 128 },
      key,
      utf8(JSON.stringify(payload))
    ));
    return {
      format: 'shuxia-tree-backup',
      v: 1,
      kdf: { name: 'PBKDF2', hash: 'SHA-256', iterations: PBKDF2_ITERATIONS, salt: b64urlEncode(salt) },
      cipher: { name: 'AES-GCM', iv: b64urlEncode(iv), data: b64urlEncode(ciphertext) }
    };
  }
  async function decryptBackup(envelope, passphrase) {
    if (!envelope || envelope.format !== 'shuxia-tree-backup' || envelope.v !== 1) {
      throw new Error('这不是《树下》的备份文件。');
    }
    if (!envelope.kdf || envelope.kdf.name !== 'PBKDF2' || envelope.kdf.hash !== 'SHA-256' || !envelope.cipher ||
        envelope.cipher.name !== 'AES-GCM' || typeof envelope.kdf.salt !== 'string' || typeof envelope.cipher.iv !== 'string' ||
        typeof envelope.cipher.data !== 'string') {
      throw new Error('备份文件格式不完整。');
    }
    var iterations = envelope.kdf.iterations;
    if (typeof iterations !== 'number' || iterations < 10000 || iterations > 1000000) throw new Error('备份文件的加密参数不合法。');
    var salt, iv, data;
    try {
      salt = b64urlDecode(envelope.kdf.salt);
      iv = b64urlDecode(envelope.cipher.iv);
      data = b64urlDecode(envelope.cipher.data);
    } catch (e) { throw new Error('备份文件编码损坏。'); }
    if (salt.length !== 16 || iv.length !== 12) throw new Error('备份文件参数不对。');
    var key = await deriveBackupKey(String(passphrase || ''), salt, iterations);
    var plain;
    try {
      plain = await getSubtle().decrypt(
        { name: 'AES-GCM', iv: iv, additionalData: utf8('shuxia-tree-backup-v1'), tagLength: 128 },
        key,
        data
      );
    } catch (e) { throw new Error('备份口令不对，或备份文件已经损坏。'); }
    try { return JSON.parse(fromUtf8(new Uint8Array(plain))); } catch (e) { throw new Error('备份内容损坏。'); }
  }

  function defaultRevealTime(now, rule) {
    var base = new Date(typeof now === 'number' ? now : Date.now());
    var y = base.getFullYear();
    var src = (rule && typeof rule === 'object') ? rule : {};
    if (src.immediate === true) return base.getTime();
    var month = Number(src.month), day = Number(src.day);
    var hour = Number(src.hour), minute = Number(src.minute);
    if (!Number.isInteger(month) || month < 1 || month > 12) month = 12;
    if (!Number.isInteger(day) || day < 1 || day > 31) day = 25;
    if (!Number.isInteger(hour) || hour < 0 || hour > 23) hour = 0;
    if (!Number.isInteger(minute) || minute < 0 || minute > 59) minute = 0;
    var d = new Date(y, month - 1, day, hour, minute, 0, 0);
    if (d.getTime() <= base.getTime()) d = new Date(y + 1, month - 1, day, hour, minute, 0, 0);
    return d.getTime();
  }

  return {
    ENVELOPE_PREFIX: ENVELOPE_PREFIX,
    MAX_TEXT_CHARS: MAX_TEXT_CHARS,
    MAX_TEXT_BYTES: MAX_TEXT_BYTES,
    MAX_NAME_CHARS: MAX_NAME_CHARS,
    MAX_NAME_BYTES: MAX_NAME_BYTES,
    MAX_TREE_NAME_CHARS: MAX_TREE_NAME_CHARS,
    DEFAULT_TREE_NAME: DEFAULT_TREE_NAME,
    DEFAULT_THEME_ID: DEFAULT_THEME_ID,
    ORNAMENTS: ORNAMENTS,
    ORNAMENT_IDS: ORNAMENT_IDS,
    utf8: utf8,
    fromUtf8: fromUtf8,
    randomBytes: randomBytes,
    concatBytes: concatBytes,
    bytesEqual: bytesEqual,
    b64urlEncode: b64urlEncode,
    b64urlDecode: b64urlDecode,
    hex: hex,
    sha256: sha256,
    codePointCount: codePointCount,
    utf8Length: utf8Length,
    normalizeName: normalizeName,
    normalizeTreeName: normalizeTreeName,
    normalizeThemeId: normalizeThemeId,
    normalizeStyleId: normalizeStyleId,
    validateMessageInput: validateMessageInput,
    isOrnament: isOrnament,
    ornamentLabel: ornamentLabel,
    deriveTreeId: deriveTreeId,
    deriveSourceCode: deriveSourceCode,
    formatLocalDateTime: formatLocalDateTime,
    toLocalInputValue: toLocalInputValue,
    generateTreeKeys: generateTreeKeys,
    importPublicRaw: importPublicRaw,
    importPrivateJwk: importPrivateJwk,
    deriveMessageKey: deriveMessageKey,
    buildInviteToken: buildInviteToken,
    parseInviteToken: parseInviteToken,
    encryptMessage: encryptMessage,
    parseEnvelopeField: parseEnvelopeField,
    decryptMessage: decryptMessage,
    encryptBackup: encryptBackup,
    decryptBackup: decryptBackup,
    defaultRevealTime: defaultRevealTime
  };
});
