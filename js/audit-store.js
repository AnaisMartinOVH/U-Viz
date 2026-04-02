// ══ AUDIT STORE ══
// Stockage des corrections utilisateur via lwid.store (partagé entre tous les visiteurs).
// Fallback sur localStorage si lwid.store n'est pas disponible (dev local).
// Ne modifie jamais le dataset source.
//
// Clé de stockage : "uviz_audit"
// Structure :
// {
//   version: 1,
//   racks: {
//     "G101A02": {
//       status: "pending" | "reviewed" | "validated",
//       comment: "...",
//       overrides: { "13": {serverId:"322482", uStart:13} | null },
//       moves: [ {from:6, to:14, serverId:"322448"} ],
//       updatedAt: "ISO date"
//     }
//   }
// }

var AuditStore = (function() {
  var STORAGE_KEY = 'uviz_audit';

  // ── Backend : lwid.store si dispo, sinon localStorage ──
  function _hasLwid() {
    return typeof window !== 'undefined' && window.lwid && window.lwid.store;
  }

  async function _load() {
    try {
      if (_hasLwid()) {
        var val = await window.lwid.store.get(STORAGE_KEY);
        if (val) return val;
      } else {
        var raw = localStorage.getItem(STORAGE_KEY);
        if (raw) return JSON.parse(raw);
      }
    } catch(e) { console.warn('AuditStore._load:', e); }
    return { version: 1, racks: {} };
  }

  async function _save(data) {
    try {
      if (_hasLwid()) {
        await window.lwid.store.set(STORAGE_KEY, data);
      } else {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
      }
    } catch(e) {
      console.error('AuditStore._save:', e);
    }
  }

  function _emptyRack() {
    return { status: 'pending', comment: '', overrides: {}, moves: [] };
  }

  async function getRack(rackId) {
    var data = await _load();
    return data.racks[rackId] || _emptyRack();
  }

  async function setComment(rackId, comment) {
    var data = await _load();
    if (!data.racks[rackId]) data.racks[rackId] = _emptyRack();
    data.racks[rackId].comment = comment;
    if (data.racks[rackId].status === 'pending' && comment && comment.trim()) {
      data.racks[rackId].status = 'reviewed';
    }
    data.racks[rackId].updatedAt = new Date().toISOString();
    await _save(data);
  }

  async function setStatus(rackId, status) {
    var data = await _load();
    if (!data.racks[rackId]) data.racks[rackId] = _emptyRack();
    data.racks[rackId].status = status;
    data.racks[rackId].updatedAt = new Date().toISOString();
    await _save(data);
  }

  async function setOverride(rackId, uNum, serverData) {
    var data = await _load();
    if (!data.racks[rackId]) data.racks[rackId] = _emptyRack();
    if (!data.racks[rackId].overrides) data.racks[rackId].overrides = {};
    data.racks[rackId].overrides[String(uNum)] = serverData === null ? null : serverData;
    if (data.racks[rackId].status === 'pending') data.racks[rackId].status = 'reviewed';
    data.racks[rackId].updatedAt = new Date().toISOString();
    await _save(data);
  }

  async function removeOverride(rackId, uNum) {
    var data = await _load();
    if (!data.racks[rackId] || !data.racks[rackId].overrides) return;
    delete data.racks[rackId].overrides[String(uNum)];
    data.racks[rackId].updatedAt = new Date().toISOString();
    await _save(data);
  }

  async function addMove(rackId, fromU, toU, serverId, originalUStart) {
    var data = await _load();
    if (!data.racks[rackId]) data.racks[rackId] = _emptyRack();
    if (!data.racks[rackId].moves) data.racks[rackId].moves = [];
    data.racks[rackId].moves = data.racks[rackId].moves.filter(function(m){ return m.serverId !== serverId; });
    var originU = (originalUStart !== undefined) ? originalUStart : fromU;
    if (toU !== originU) {
      data.racks[rackId].moves.push({ from: originU, to: toU, serverId: serverId, at: new Date().toISOString() });
      if (data.racks[rackId].status === 'pending') data.racks[rackId].status = 'reviewed';
    }
    data.racks[rackId].updatedAt = new Date().toISOString();
    await _save(data);
  }

  async function resetRack(rackId) {
    var data = await _load();
    delete data.racks[rackId];
    await _save(data);
  }

  // Synchrone — appelé depuis le rendu, utilise un cache en mémoire
  // Le cache est mis à jour par _refreshCache() après chaque _save()
  var _cache = { version: 1, racks: {} };

  async function _refreshCache() {
    _cache = await _load();
  }

  // Initialiser le cache au chargement
  _refreshCache();

  function getRackSync(rackId) {
    return _cache.racks[rackId] || _emptyRack();
  }

  function applyToServers(rackId, servers) {
    var audit = getRackSync(rackId);
    var result = servers.map(function(s){ return Object.assign({}, s); });

    if (audit.moves) {
      audit.moves.forEach(function(mv) {
        for (var i = 0; i < result.length; i++) {
          if (result[i].name === mv.serverId || result[i].id === 'srv-' + mv.serverId) {
            for (var j = 0; j < result.length; j++) {
              if (j !== i && result[j].uStart === mv.to) { result[j].uStart = null; break; }
            }
            result[i].uStart = mv.to;
            result[i]._moved = true;
            break;
          }
        }
      });
      result = result.filter(function(s){ return s.uStart !== null && s.uStart !== undefined; });
    }

    if (audit.overrides) {
      Object.keys(audit.overrides).forEach(function(uStr) {
        var uNum = parseInt(uStr, 10);
        var ov = audit.overrides[uStr];
        if (ov === null) {
          result = result.filter(function(s){ return s.uStart !== uNum; });
        } else if (ov.serverId) {
          var existing = false;
          for (var i = 0; i < result.length; i++) {
            if (result[i].uStart === uNum) {
              result[i] = Object.assign({}, result[i], { name: ov.serverId, id: 'srv-' + ov.serverId, _overridden: true });
              existing = true; break;
            }
          }
          if (!existing) {
            result.push({ id: 'srv-' + ov.serverId, name: ov.serverId, uStart: uNum, heightU: ov.heightU || 1, _overridden: true, _manual: true });
          }
        }
      });
    }
    return result;
  }

  async function exportAll() {
    var data = await _load();
    var json = JSON.stringify(data, null, 2);
    var blob = new Blob([json], { type: 'application/json' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = 'corrections-uviz-' + new Date().toISOString().slice(0,10) + '.json';
    document.body.appendChild(a); a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  async function importAll(jsonStr) {
    try {
      var data = JSON.parse(jsonStr);
      if (data && data.racks) {
        await _save(data);
        _cache = data;
        return true;
      }
    } catch(e) {}
    return false;
  }

  async function getStats() {
    var data = await _load();
    var total = 0, validated = 0, reviewed = 0, pending = 0, withComment = 0;
    Object.keys(data.racks).forEach(function(id) {
      total++;
      var r = data.racks[id];
      if (r.status === 'validated') validated++;
      else if (r.status === 'reviewed') reviewed++;
      else pending++;
      if (r.comment && r.comment.trim()) withComment++;
    });
    return { total: total, validated: validated, reviewed: reviewed, pending: pending, withComment: withComment };
  }

  return {
    getRack: getRack,           // async
    getRackSync: getRackSync,   // sync, utilise le cache
    setComment: setComment,     // async
    setStatus: setStatus,       // async
    setOverride: setOverride,   // async
    removeOverride: removeOverride, // async
    addMove: addMove,           // async
    resetRack: resetRack,       // async
    applyToServers: applyToServers, // sync (utilise cache)
    exportAll: exportAll,       // async
    importAll: importAll,       // async
    getStats: getStats,         // async
    refreshCache: _refreshCache // async — à appeler après un import externe
  };
})();

// ── Fin de audit-store.js ──