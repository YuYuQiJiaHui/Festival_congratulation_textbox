/*!
 * 树下 · store.js
 * Local-only IndexedDB persistence. No network, no sync.
 */
(function (root) {
  'use strict';
  var DB_NAME = 'shuxia_local';
  var DB_VERSION = 2;
  var dbPromise = null;

  function open() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise(function (resolve, reject) {
      if (!root.indexedDB) { reject(new Error('这个浏览器不支持本地保存（IndexedDB）。')); return; }
      var req;
      try { req = root.indexedDB.open(DB_NAME, DB_VERSION); } catch (e) { reject(e); return; }
      req.onupgradeneeded = function () {
        var db = req.result;
        if (!db.objectStoreNames.contains('trees')) db.createObjectStore('trees', { keyPath: 'id' });
        if (!db.objectStoreNames.contains('messages')) {
          var ms = db.createObjectStore('messages', { keyPath: 'id' });
          ms.createIndex('treeId', 'treeId', { unique: false });
        }
        if (!db.objectStoreNames.contains('outbox')) db.createObjectStore('outbox', { keyPath: 'id' });
        if (!db.objectStoreNames.contains('drafts')) db.createObjectStore('drafts', { keyPath: 'id' });
      };
      req.onsuccess = function () {
        var db = req.result;
        db.onversionchange = function () { try { db.close(); } catch (e) {} dbPromise = null; };
        resolve(db);
      };
      req.onerror = function () { reject(new Error('打不开本地数据库：' + (req.error && req.error.message || '未知错误'))); };
      req.onblocked = function () { reject(new Error('本地数据库被另一个标签页占用，请关闭其他标签页再试。')); };
    });
    dbPromise.catch(function () { dbPromise = null; });
    return dbPromise;
  }

  function txDone(tx) {
    return new Promise(function (resolve, reject) {
      tx.oncomplete = function () { resolve(); };
      tx.onerror = function () { reject(tx.error || new Error('本地数据库写入失败。')); };
      tx.onabort = function () { reject(tx.error || new Error('本地数据库操作被中止。')); };
    });
  }
  function requestDone(req) {
    return new Promise(function (resolve, reject) {
      req.onsuccess = function () { resolve(req.result); };
      req.onerror = function () { reject(req.error || new Error('本地数据库读取失败。')); };
    });
  }
  function asArray(x) { return x ? Array.prototype.slice.call(x) : []; }
  function sortByDesc(list, key) {
    return asArray(list).sort(function (a, b) { return (b[key] || 0) - (a[key] || 0); });
  }

  async function getAllTrees() {
    var db = await open();
    var tx = db.transaction('trees', 'readonly');
    var result = await requestDone(tx.objectStore('trees').getAll());
    return sortByDesc(result, 'plantedAt');
  }
  async function getTree(id) {
    var db = await open();
    var tx = db.transaction('trees', 'readonly');
    return requestDone(tx.objectStore('trees').get(id));
  }
  async function putTree(tree) {
    var db = await open();
    var tx = db.transaction('trees', 'readwrite');
    tx.objectStore('trees').put(tree);
    await txDone(tx);
    return tree;
  }
  async function deleteTree(id) {
    var db = await open();
    var tx = db.transaction(['trees', 'messages'], 'readwrite');
    tx.objectStore('trees').delete(id);
    var index = tx.objectStore('messages').index('treeId');
    var cursorReq = index.openCursor(id);
    cursorReq.onsuccess = function () {
      var cursor = cursorReq.result;
      if (cursor) { cursor.delete(); cursor.continue(); }
    };
    await txDone(tx);
  }
  async function getMessages(treeId) {
    var db = await open();
    var tx = db.transaction('messages', 'readonly');
    var result = await requestDone(tx.objectStore('messages').index('treeId').getAll(treeId));
    return asArray(result).sort(function (a, b) { return (a.receivedAt || 0) - (b.receivedAt || 0); });
  }
  async function getMessage(id) {
    var db = await open();
    var tx = db.transaction('messages', 'readonly');
    return requestDone(tx.objectStore('messages').get(id));
  }
  async function putMessage(msg) {
    var db = await open();
    var tx = db.transaction('messages', 'readwrite');
    tx.objectStore('messages').put(msg);
    await txDone(tx);
    return msg;
  }
  async function deleteMessage(id) {
    var db = await open();
    var tx = db.transaction('messages', 'readwrite');
    tx.objectStore('messages').delete(id);
    await txDone(tx);
  }
  async function getAllOutbox() {
    var db = await open();
    var tx = db.transaction('outbox', 'readonly');
    var result = await requestDone(tx.objectStore('outbox').getAll());
    return sortByDesc(result, 'sentAt');
  }
  async function putOutbox(record) {
    var db = await open();
    var tx = db.transaction('outbox', 'readwrite');
    tx.objectStore('outbox').put(record);
    await txDone(tx);
    return record;
  }
  async function deleteOutbox(id) {
    var db = await open();
    var tx = db.transaction('outbox', 'readwrite');
    tx.objectStore('outbox').delete(id);
    await txDone(tx);
  }
  async function getAllDrafts() {
    var db = await open();
    var tx = db.transaction('drafts', 'readonly');
    var result = await requestDone(tx.objectStore('drafts').getAll());
    return sortByDesc(result, 'sentAt');
  }
  async function getDraft(id) {
    var db = await open();
    var tx = db.transaction('drafts', 'readonly');
    return requestDone(tx.objectStore('drafts').get(id));
  }
  async function putDraft(draft) {
    var db = await open();
    var tx = db.transaction('drafts', 'readwrite');
    tx.objectStore('drafts').put(draft);
    await txDone(tx);
    return draft;
  }
  async function deleteDraft(id) {
    var db = await open();
    var tx = db.transaction('drafts', 'readwrite');
    tx.objectStore('drafts').delete(id);
    await txDone(tx);
  }

  async function putMany(trees, messages) {
    var db = await open();
    var tx = db.transaction(['trees', 'messages'], 'readwrite');
    (trees || []).forEach(function (t) { tx.objectStore('trees').put(t); });
    (messages || []).forEach(function (m) { tx.objectStore('messages').put(m); });
    await txDone(tx);
  }

  root.ShuxiaStore = {
    open: open,
    getAllTrees: getAllTrees, getTree: getTree, putTree: putTree, deleteTree: deleteTree,
    getMessages: getMessages, getMessage: getMessage, putMessage: putMessage, deleteMessage: deleteMessage,
    getAllOutbox: getAllOutbox, putOutbox: putOutbox, deleteOutbox: deleteOutbox,
    getAllDrafts: getAllDrafts, getDraft: getDraft, putDraft: putDraft, deleteDraft: deleteDraft,
    putMany: putMany
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
