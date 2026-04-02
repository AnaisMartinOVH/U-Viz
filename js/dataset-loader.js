// ══ DATASET LOADER ══
// Loads compact dataset.json and hydrates into the full datacentres[] structure
// that the rest of the app expects.

/**
 * Hydrate compact JSON into the legacy datacentres[] format.
 *
 * Compact format:
 *   states: string[]           — state lookup table
 *   dcs:    [id, name, location, zone, sousZone, pue, cooling][]
 *   racks:  [id, dcIndex, rackType][]
 *   srvs:   [numId, rackIndex, uStart, heightU, port, flags][]
 *
 * flags: lower 4 bits = state index, bit 4 = slimHalfU
 * heightU: 0 means 1 (default)
 */
function hydrateDataset(compact) {
  var states = compact.states;

  // 1. Build DC shells
  var dcs = [];
  for (var i = 0; i < compact.dcs.length; i++) {
    var d = compact.dcs[i];
    dcs.push({
      id:       d[0],
      name:     d[1],
      location: d[2],
      zone:     d[3],
      sousZone: d[4],
      pue:      d[5],
      cooling:  d[6],
      racks:    []
    });
  }

  // 2. Build rack shells, attach to DCs
  // Compact racks format: [id, dcIndex, rackType]
  var rackList = [];
  for (var r = 0; r < compact.racks.length; r++) {
    var rk = compact.racks[r];
    var rack = {
      id:       rk[0],
      name:     rk[0],
      rackType: rk[2],
      servers:  [],
      blocked:  [],
      reserved: []
    };
    rackList.push(rack);
    dcs[rk[1]].racks.push(rack);
  }

  // 3. Populate servers
  for (var s = 0; s < compact.srvs.length; s++) {
    var sv = compact.srvs[s];
    var numId   = sv[0];
    var rackIdx = sv[1];
    var uStart  = sv[2];
    var heightU = sv[3] === 0 ? 1 : sv[3];
    var port    = String(sv[4]);
    var flags   = sv[5];

    var stateIdx = flags & 0x0F;
    var slim     = (flags & 16) !== 0;

    var server = {
      id:      "srv-" + numId,
      name:    String(numId),
      uStart:  uStart,
      heightU: heightU,
      port:    port,
      state:   states[stateIdx] || "delivered"
    };
    if (slim) server.slimHalfU = true;

    rackList[rackIdx].servers.push(server);
  }

  return dcs;
}

/**
 * Load the compact dataset and set the global datacentres variable.
 * Returns a Promise that resolves with the hydrated data.
 */
function loadCompactDataset(url) {
  // Priorité aux données déjà chargées via le data-loader (FileReader)
  if (window.AppData && window.AppData.datasetJSON) {
    return Promise.resolve(hydrateDataset(window.AppData.datasetJSON));
  }
  url = url || "data/dataset.json";
  return fetch(url)
    .then(function(resp) {
      if (!resp.ok) throw new Error("Failed to load dataset: " + resp.status);
      return resp.json();
    })
    .then(function(compact) {
      return hydrateDataset(compact);
    });
}

/**
 * Hydrate compact unknown-racks.json into the legacy unknownRacksData[] format.
 *
 * Compact format:
 *   racks: [typeId, rackName, "id1,id2,...", "port1,port2,..."][]
 *
 * Legacy format:
 *   [{typeId, rack, servers:[{id,port}]}]
 */
function hydrateUnknownRacks(compact) {
  var result = [];
  for (var i = 0; i < compact.racks.length; i++) {
    var r = compact.racks[i];
    var ids   = String(r[2]).split(",");
    var ports = String(r[3]).split(",");
    var servers = [];
    for (var j = 0; j < ids.length; j++) {
      servers.push({ id: ids[j], port: ports[j] || "" });
    }
    result.push({ typeId: String(r[0]), rack: r[1], servers: servers });
  }
  return result;
}

/**
 * Load compact unknown-racks.json.
 * Returns a Promise resolving with the hydrated array.
 */
function loadCompactUnknownRacks(url) {
  // Priorité aux données chargées via le data-loader (FileReader)
  if (window.AppData && window.AppData.unknownRacksJSON) {
    return Promise.resolve(hydrateUnknownRacks(window.AppData.unknownRacksJSON));
  }
  url = url || "data/unknown-racks.json";
  return fetch(url)
    .then(function(resp) {
      if (!resp.ok) throw new Error("Failed to load unknown racks: " + resp.status);
      return resp.json();
    })
    .then(function(compact) {
      return hydrateUnknownRacks(compact);
    });
}
