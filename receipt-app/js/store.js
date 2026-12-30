/*
 * store.js — saving receipts in this browser.
 *
 * Receipts and their preview images are kept in IndexedDB (browser storage).
 * They stay on this computer and in this browser only; nothing is uploaded.
 * Use Export / Import in Settings to move data between people or computers.
 */
var RA = window.RA;

(function () {
  var DB_NAME = "receipt-checker", VERSION = 1;
  var dbPromise = null;
  var memory = { receipts: new Map(), images: new Map() };   // fallback if IndexedDB is blocked
  RA.storageOk = true;

  function open() {
    if (!dbPromise) {
      dbPromise = new Promise(function (resolve) {
        try {
          var req = indexedDB.open(DB_NAME, VERSION);
          req.onupgradeneeded = function () {
            var db = req.result;
            if (!db.objectStoreNames.contains("receipts")) db.createObjectStore("receipts", { keyPath: "id" });
            if (!db.objectStoreNames.contains("images")) db.createObjectStore("images");
          };
          req.onsuccess = function () { resolve(req.result); };
          req.onerror = function () { RA.storageOk = false; resolve(null); };
        } catch (e) { RA.storageOk = false; resolve(null); }
      });
    }
    return dbPromise;
  }

  function tx(storeName, mode, fn) {
    return open().then(function (db) {
      if (!db) return fn(null);
      return new Promise(function (resolve, reject) {
        var t = db.transaction(storeName, mode);
        var result = fn(t.objectStore(storeName));
        t.oncomplete = function () { resolve(result && result.result !== undefined ? result.result : result); };
        t.onerror = function () { reject(t.error); };
      });
    });
  }

  RA.store = {
    all: function () {
      return tx("receipts", "readonly", function (s) { return s ? s.getAll() : null; })
        .then(function (r) { return r || Array.from(memory.receipts.values()); })
        .then(function (list) { return list.sort(function (a, b) { return (b.createdAt || "").localeCompare(a.createdAt || ""); }); });
    },
    get: function (id) {
      return tx("receipts", "readonly", function (s) { return s ? s.get(id) : null; })
        .then(function (r) { return r || memory.receipts.get(id) || null; });
    },
    put: function (rec) {
      return tx("receipts", "readwrite", function (s) { if (s) s.put(rec); else memory.receipts.set(rec.id, rec); });
    },
    remove: function (id) {
      return Promise.all([
        tx("receipts", "readwrite", function (s) { if (s) s.delete(id); else memory.receipts.delete(id); }),
        tx("images", "readwrite", function (s) { if (s) s.delete(id); else memory.images.delete(id); })
      ]);
    },
    putImage: function (id, dataUrl) {
      return tx("images", "readwrite", function (s) { if (s) s.put(dataUrl, id); else memory.images.set(id, dataUrl); });
    },
    getImage: function (id) {
      return tx("images", "readonly", function (s) { return s ? s.get(id) : null; })
        .then(function (r) { return r || memory.images.get(id) || null; });
    },
    clear: function () {
      memory.receipts.clear(); memory.images.clear();
      return Promise.all([
        tx("receipts", "readwrite", function (s) { if (s) s.clear(); }),
        tx("images", "readwrite", function (s) { if (s) s.clear(); })
      ]);
    }
  };

  /* Small settings live in localStorage. */
  RA.settings = {
    get: function (key, fallback) {
      try { var v = localStorage.getItem("rc." + key); return v === null ? fallback : JSON.parse(v); }
      catch (e) { return fallback; }
    },
    set: function (key, value) {
      try { localStorage.setItem("rc." + key, JSON.stringify(value)); } catch (e) { /* storage blocked */ }
    }
  };

  RA.thresholds = function () {
    return Object.assign({}, RA.DEFAULT_THRESHOLDS, RA.settings.get("thresholds", {}));
  };
})();
