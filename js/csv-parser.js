// ══ CSV PARSER ══
// Converts a Dremio CSV export into the compact dataset format
// expected by hydrateDataset() in dataset-loader.js.
//
// Expected CSV columns:
//   isSystem, id_machine, machine_state, port, rack, rack_type_id, sizeU, datacenter
//
// The "port" column contains the network switch port name (e.g. Ethernet1/7/1).
// The mapping port → U position is computed using rack_type_id + mapping-network-u.json.
//
// Exposes: window.CsvParser.csvToCompact(csvText, mappingJson)
//   mappingJson: parsed content of mapping-network-u.json (or null for heuristic fallback)
//   Returns: { compact: <compactDataset>, warnings: string[] }
//
// The compact format matches the output of compact-dataset.ps1:
//   { states[], dcs[][], racks[][], srvs[][] }
// and is directly consumable by hydrateDataset().

(function () {
  'use strict';

  // ── CSV tokenizer ──────────────────────────────────────────────────
  function parseCsvText(text) {
    var lines = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
    if (!lines.length) return [];
    var headers = parseCsvLine(lines[0]);
    var rows = [];
    for (var i = 1; i < lines.length; i++) {
      var line = lines[i];
      if (!line.trim()) continue;
      var fields = parseCsvLine(line);
      var obj = {};
      for (var j = 0; j < headers.length; j++) {
        obj[headers[j].trim()] = (fields[j] !== undefined ? fields[j] : '').trim();
      }
      rows.push(obj);
    }
    return rows;
  }

  function parseCsvLine(line) {
    var fields = [], cur = '', inQ = false;
    for (var i = 0; i < line.length; i++) {
      var ch = line[i];
      if (ch === '"') {
        if (inQ && line[i + 1] === '"') { cur += '"'; i++; }
        else inQ = !inQ;
      } else if (ch === ',' && !inQ) {
        fields.push(cur); cur = '';
      } else {
        cur += ch;
      }
    }
    fields.push(cur);
    return fields;
  }

  // ── State normalization (FR labels → EN keys) ───────────────────────
  var FR_STATES = {
    'Livree': 'delivered', 'Connectee': 'connected', 'Prete': 'ready',
    'Installee': 'installed', 'Recycled': 'recycled', 'Recycling': 'recycling',
    'recyclingFailed': 'recyclingfailed', 'CheckFailed': 'checkfailed',
    'benchFailed': 'benchfailed', 'CheckParis': 'checkparis',
    'Hackee': 'hacked', 'BloqueeEnAttente': 'blocked', 'Reservee': 'reserved',
    'toBench': 'tobench', 'toCustomize': 'tocustomize',
    'AReinstaller': 'toreinstall', 'ADeracker': 'recycling',
    'Deracke': 'recycled', 'Arretee': 'blocked',
    'EnAttenteDeMontage': 'reserved', 'EnReinstallation': 'toreinstall',
    'Reinstallee': 'installed', 'ReinstallFailed': 'checkfailed',
    'Discovery': 'delivered', 'DiscoveryFailed': 'discoveryfailed',
    'exploded': 'recycled', 'spare': 'reserved', 'toFind': 'discoveryfailed',
    'benched': 'delivered'
  };

  function normalizeState(s) {
    if (!s) return 'delivered';
    return FR_STATES[s] || s.toLowerCase();
  }

  // ── sizeU → heightU + slimHalfU ────────────────────────────────────
  function parseSizeU(sizeU) {
    switch ((sizeU || '').trim()) {
      case '0.5U': return { h: 1, slim: true };
      case '2U':   return { h: 2, slim: false };
      case '4U':   return { h: 4, slim: false };
      case '5U':   return { h: 5, slim: false };
      default:     return { h: 1, slim: false };
    }
  }

  // ── Port → U (toutes les familles de câblage) ───────────────────────
  // Logique identique à Get-UFromPort / generate-all-dataset.ps1
  function portToU(port, cablingType) {
    if (!port) return null;
    var m;

    switch (cablingType) {

      // U = numéro de port brut (1-48)
      case 'flat_48':
        m = port.match(/^(\d+)$/);
        return m ? parseInt(m[1]) : null;

      // U = subport de "1/N"
      case 'slash2_flat_48':
        m = port.match(/^1\/(\d+)$/);
        if (m) return parseInt(m[1]);
        m = port.match(/^(\d+)$/);
        return m ? parseInt(m[1]) : null;

      // slot/sub — slots 3-14, 4 subports
      case 'slash2_3to14_48ports':
        m = port.match(/^(\d+)\/(\d+)$/);
        return m ? (parseInt(m[1]) - 3) * 4 + parseInt(m[2]) : null;

      // slot/sub — slots 3-14, subports /1 /3 seulement (24 ports)
      case 'slash2_3to14_24ports_odd':
        m = port.match(/^(\d+)\/(\d+)$/);
        if (!m) return null;
        return (parseInt(m[1]) - 3) * 2 + (parseInt(m[2]) === 1 ? 1 : 2);

      // slot/sub — slots 3-26, subports /1 /3
      case 'slash2_3to26_48ports_odd':
        m = port.match(/^(\d+)\/(\d+)$/);
        if (!m) return null;
        return (parseInt(m[1]) - 3) * 2 + (parseInt(m[2]) === 1 ? 1 : 2);

      // slot/sub — slots 1-24, subports /1 /3
      case 'slash2_1to24_48ports_odd':
        m = port.match(/^(\d+)\/(\d+)$/);
        if (!m) return null;
        return (parseInt(m[1]) - 1) * 2 + (parseInt(m[2]) === 1 ? 1 : 2);

      // slot/sub — slots 15-26, 4 subports
      case 'slash2_15to26_48ports':
        m = port.match(/^(\d+)\/(\d+)$/);
        return m ? (parseInt(m[1]) - 15) * 4 + parseInt(m[2]) : null;

      // slot/sub 2U servers (slot = U/2)
      case 'slash2_1to28_2u_servers':
        m = port.match(/^(\d+)\/1$/);
        if (!m) return null;
        var sl = parseInt(m[1]);
        return (sl >= 1 && sl <= 24) ? (sl - 1) * 2 + 1 : null;

      // EthernetXX/Y — slots 12-19
      case 'eth_slash2_12to19_32ports':
        m = port.match(/^Ethernet(\d+)\/(\d+)$/);
        return m ? (parseInt(m[1]) - 12) * 4 + parseInt(m[2]) : null;

      // EthernetXX/Y — slots 15-20, 24 ports
      case 'eth_slash2_15to20_24ports':
        m = port.match(/^Ethernet(\d+)\/(\d+)$/);
        return m ? (parseInt(m[1]) - 15) * 4 + parseInt(m[2]) : null;

      // EthernetXX/Y — slots 15-26, 48 ports
      case 'eth_slash2_15to26_48ports':
        m = port.match(/^Ethernet(\d+)\/(\d+)$/);
        return m ? (parseInt(m[1]) - 15) * 4 + parseInt(m[2]) : null;

      // EthernetXX/Y — slots 15-26, 36 ports, subports 1-2-3
      case 'eth_slash2_15to26_36ports_sub123':
        m = port.match(/^Ethernet(\d+)\/(\d+)$/);
        return m ? (parseInt(m[1]) - 15) * 3 + parseInt(m[2]) : null;

      // EthernetXX/Y — slots 16-26, 44 ports
      case 'eth_slash2_16to26_44ports':
        m = port.match(/^Ethernet(\d+)\/(\d+)$/);
        return m ? (parseInt(m[1]) - 16) * 4 + parseInt(m[2]) : null;

      // Ethernet1/slot/subport — slots 7-30, 96 ports 0.5U (Arista 3 niveaux)
      case 'eth_slash3_7to30_96ports':
        m = port.match(/^(?:Ethernet)?1\/(\d+)\/(\d+)$/);
        return m ? (parseInt(m[1]) - 7) * 4 + parseInt(m[2]) : null;

      // EthernetXX/Y — slots 3-26, subports /1 /3
      case 'eth_slash2_3to26_48ports_odd':
        m = port.match(/^Ethernet(\d+)\/(\d+)$/);
        if (!m) return null;
        return (parseInt(m[1]) - 3) * 2 + (parseInt(m[2]) === 1 ? 1 : 2);

      // Chassis SW/1/N → U = N
      case 'chassis_sw1n':
        m = port.match(/^\d+\/1\/(\d+)$/);
        return m ? parseInt(m[1]) : null;

      // Heuristique universelle (type inconnu)
      default:
        m = port.match(/^\d+\/1\/(\d+)$/);
        if (m) return parseInt(m[1]);              // chassis X/1/N
        m = port.match(/^(?:Ethernet)?1\/(\d+)\/(\d+)$/);
        if (m) return (parseInt(m[1]) - 7) * 4 + parseInt(m[2]); // Arista 3 niveaux
        m = port.match(/^Ethernet(\d+)\/(\d+)$/);
        if (m) return (parseInt(m[1]) - 15) * 4 + parseInt(m[2]); // Ethernet slot 15+
        m = port.match(/^1\/(\d+)$/);
        if (m) return parseInt(m[1]);              // slash2_flat
        m = port.match(/^(\d+)\/(\d+)$/);
        if (m) {
          var s2 = parseInt(m[1]), su = parseInt(m[2]);
          if (s2 === 1) return su;                 // 1/N → flat via module
          if (s2 >= 3 && s2 <= 26) return (s2 - 15) * 4 + su; // slash2 15-26
        }
        m = port.match(/^(\d+)$/);
        if (m) return parseInt(m[1]);              // flat numérique
        return null;
    }
  }

  // ── Hardcoded type aliases (rack_type_id → clé rackTypePortMapping) ─
  var TYPE_ALIASES = {
    '1962': 'TYPE_96U_ARISTA_E1',  '1723': 'TYPE_96U_ARISTA_1723',
    '1774': 'TYPE_48U_ARISTA_E1',  '1773': 'TYPE_48U_ARISTA_1773',
    '1767': 'TYPE_48U_FLAT',
    '1710': 'TYPE_48U_CISCO_E2',   '1941': 'TYPE_44U_CISCO_E2',
    '1819': 'TYPE_32U_CISCO_E2',
    '1588': 'TYPE_48U_MELLANOX_S2','1713': 'TYPE_48U_MELLANOX_SPARSE',
    '1949': 'TYPE_48U_ETH_1949',
    '144':  'TYPE_48U_SLASH2_144', '1550': 'TYPE_48U_SLASH2_1550',
    '6':    'TYPE_24U_SLASH2_6',
    '211':  'TYPE_24U_CISCO_211',  '1769': 'TYPE_24U_CISCO_1769',
    '174':  'TYPE_24U_SLASH2_174', '56':   'TYPE_12U_CISCO_56',
    '13':   'TYPE_48U_CISCO_13',
    '1816': 'TYPE_48U_CISCO_1816', '1817': 'TYPE_48U_CISCO_1817',
    '1952': 'TYPE_48U_CISCO_1952', '1772': 'TYPE_48U_CISCO_1772',
    '220':  'TYPE_48U_220', '225': 'TYPE_48U_225',
    '252':  'TYPE_48U_252', '98':  'TYPE_48U_98'
  };

  function typeIdToRackTypeKey(typeId, cap) {
    if (TYPE_ALIASES[typeId]) return TYPE_ALIASES[typeId];
    return 'TYPE_' + cap + 'U_' + typeId;
  }

  // ── DC metadata from rack name ──────────────────────────────────────
  // Rack : G101A02 → salle G101, zone G1
  function dcMetaFromRack(rack) {
    var r = rack.toUpperCase();
    // Match: G + zone_digit + numeric_suffix + (optional bay letter)
    var m = r.match(/^(G(\d)\d+)[A-Z]/);
    if (!m) m = r.match(/^(G(\d)\d+)$/);
    if (!m) return null;
    var salle   = m[1];
    var zoneNum = m[2];
    var zone    = 'G' + zoneNum;
    return {
      id:       'dc-' + salle.toLowerCase(),
      name:     'DC ' + salle,
      location: 'Zone ' + zone + ' - Salle ' + salle,
      zone:     'Zone ' + zone,
      sousZone: zone,
      pue:      1.4,
      cooling:  'Air froid'
    };
  }

  // ── State priority (pour dédoublonnage par port) ────────────────────
  var STATE_PRIORITY = {
    'delivered': 1, 'connected': 2, 'ready': 3, 'installed': 4,
    'tocustomize': 5, 'toreinstall': 6, 'tobench': 7, 'reserved': 8,
    'benchfailed': 10, 'checkfailed': 11, 'checkparis': 12,
    'recycling': 20, 'recycled': 21, 'recyclingfailed': 22,
    'discoveryfailed': 23, 'hacked': 24, 'blocked': 25
  };

  // ── Main: CSV text + optional mappingJson → compact dataset ─────────
  function csvToCompact(csvText, mappingJson) {
    var warnings = [];
    var rows     = parseCsvText(csvText);

    if (!rows.length) return { compact: null, warnings: ['CSV vide ou illisible'] };

    // Index typeId → mapping entry (from mapping-network-u.json)
    var typeToMapping = {};
    if (mappingJson && mappingJson.mappings) {
      for (var mi = 0; mi < mappingJson.mappings.length; mi++) {
        var mp = mappingJson.mappings[mi];
        if (mp.status === 'incomplete') continue;
        if (!mp.racktypes) continue;
        for (var ri = 0; ri < mp.racktypes.length; ri++) {
          typeToMapping[String(mp.racktypes[ri])] = mp;
        }
      }
    }

    // Group rows by DC → rack
    var dcMetas  = {};   // dcId → meta
    var dcRacks  = {};   // dcId → rackId → rows[]
    var dcOrder  = [];

    for (var i = 0; i < rows.length; i++) {
      var row  = rows[i];
      var rackRaw = (row.rack || '').trim();
      if (!rackRaw) continue;

      // Add G prefix if rack starts with a digit
      if (/^\d/.test(rackRaw)) rackRaw = 'G' + rackRaw;
      var rackNorm = rackRaw.toUpperCase();

      // Filter: only G1-G4 racks
      if (!/^G[1-4]/.test(rackNorm)) continue;

      var meta = dcMetaFromRack(rackNorm);
      if (!meta) { warnings.push('Format de rack inconnu: ' + rackNorm); continue; }

      var dcId = meta.id;
      if (!dcMetas[dcId]) {
        dcMetas[dcId] = meta;
        dcRacks[dcId] = {};
        dcOrder.push(dcId);
      }
      row._rackNorm = rackNorm;
      if (!dcRacks[dcId][rackNorm]) dcRacks[dcId][rackNorm] = [];
      dcRacks[dcId][rackNorm].push(row);
    }

    // Build compact arrays
    var states      = [];
    var compactDcs  = [];
    var compactRacks = [];
    var compactSrvs = [];

    function stateIndex(s) {
      var idx = states.indexOf(s);
      if (idx === -1) { idx = states.length; states.push(s); }
      return idx;
    }

    var unknownTypes = {};

    for (var di = 0; di < dcOrder.length; di++) {
      var dcId2  = dcOrder[di];
      var dc     = dcMetas[dcId2];
      compactDcs.push([dc.id, dc.name, dc.location, dc.zone, dc.sousZone, dc.pue, dc.cooling]);

      var rackNames = Object.keys(dcRacks[dcId2]).sort();

      for (var ri2 = 0; ri2 < rackNames.length; ri2++) {
        var rackId   = rackNames[ri2];
        var rackRows = dcRacks[dcId2][rackId];
        var typeId   = String((rackRows[0].rack_type_id || '')).trim();

        // Get cabling info from mapping JSON
        var mp2      = typeToMapping[typeId];
        var cabling  = mp2 ? mp2.cabling_type : null;
        var cap      = mp2 ? (parseInt(mp2.port_count) || 48) : 48;
        var rackTypeKey = typeIdToRackTypeKey(typeId, cap);
        var rackIdx     = compactRacks.length;
        compactRacks.push([rackId, di, rackTypeKey]);

        // Dedup by port: keep the row with highest-priority state
        var portBest = {};
        for (var si = 0; si < rackRows.length; si++) {
          var r2    = rackRows[si];
          var port  = (r2.port || '').trim();
          if (!port) continue;
          var state = normalizeState(r2.machine_state);
          var prio  = STATE_PRIORITY[state] !== undefined ? STATE_PRIORITY[state] : 99;
          if (!portBest[port] || prio < portBest[port].prio) {
            portBest[port] = { row: r2, prio: prio, state: state };
          }
        }

        var portKeys = Object.keys(portBest);
        var rackHasPlaced = false;

        for (var pi = 0; pi < portKeys.length; pi++) {
          var port2  = portKeys[pi];
          var best   = portBest[port2];
          var uStart = portToU(port2, cabling);

          if (uStart === null || uStart < 1) {
            if (!unknownTypes[typeId]) {
              unknownTypes[typeId] = true;
              warnings.push('Type ' + typeId + ' (cabling: ' + (cabling || 'inconnu') + '): port non mappé. Ex: ' + port2 + ' rack ' + rackId);
            }
            continue;
          }

          rackHasPlaced = true;
          var sizeInfo = parseSizeU(best.row.sizeU || best.row.u_size || '');
          var numId    = parseInt(best.row.id_machine) || 0;
          var flags    = stateIndex(best.state) | (sizeInfo.slim ? 16 : 0);
          compactSrvs.push([numId, rackIdx, uStart, (sizeInfo.h === 1 ? 0 : sizeInfo.h), port2, flags]);
        }

        if (!rackHasPlaced && portKeys.length > 0) {
          warnings.push('Baie ' + rackId + ' (type ' + typeId + '): aucun serveur placé');
        }
      }
    }

    return {
      compact: { states: states, dcs: compactDcs, racks: compactRacks, srvs: compactSrvs },
      warnings: warnings
    };
  }

  window.CsvParser = { csvToCompact: csvToCompact };

})();
