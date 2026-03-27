import { datacentres as seedDatacentres, rackTypePortMapping } from "./data/sampleData.js";
import { testDatacentres } from "./data/testData.js";

let datacentres = deepClone(seedDatacentres);

const dom = {
  datacentreSelect: document.getElementById("datacentreSelect"),
  rackSelect: document.getElementById("rackSelect"),
  serverSearch: document.getElementById("serverSearch"),
  searchButton: document.getElementById("searchButton"),
  loadTestDataButton: document.getElementById("loadTestDataButton"),
  importDataButton: document.getElementById("importDataButton"),
  importDataInput: document.getElementById("importDataInput"),
  dataSource: document.getElementById("dataSource"),
  searchResult: document.getElementById("searchResult"),
  rackGrid: document.getElementById("rackGrid"),
  rackTitle: document.getElementById("rackTitle"),
  rackMeta: document.getElementById("rackMeta"),
  rackVisualizer: document.getElementById("rackVisualizer")
};

const state = {
  selectedDatacentreId: datacentres[0]?.id ?? "",
  selectedRackId: "",
  highlightedServerId: "",
  highlightedRackId: "",
  highlightedUs: new Set(),
  dataSourceLabel: "Données intégrées (`sampleData.js`)"
};

const isFileProtocol = window.location.protocol === "file:";

function deepClone(value) {
  if (typeof structuredClone === "function") {
    return structuredClone(value);
  }

  return JSON.parse(JSON.stringify(value));
}

function normalizeRack(rack) {
  return {
    id: String(rack.id),
    name: String(rack.name),
    rackType: String(rack.rackType),
    servers: Array.isArray(rack.servers) ? rack.servers : [],
    blocked: Array.isArray(rack.blocked) ? rack.blocked : [],
    reserved: Array.isArray(rack.reserved) ? rack.reserved : []
  };
}

function normalizeDatacentres(inputDatacentres) {
  return inputDatacentres.map((dc) => ({
    id: String(dc.id),
    name: String(dc.name),
    racks: Array.isArray(dc.racks) ? dc.racks.map(normalizeRack) : []
  }));
}

function isPositiveInteger(value) {
  return Number.isInteger(value) && value > 0;
}

function validateDataset(inputDatacentres) {
  if (!Array.isArray(inputDatacentres) || inputDatacentres.length === 0) {
    return { valid: false, message: "Le dataset doit être un tableau non vide de datacentres." };
  }

  for (const dc of inputDatacentres) {
    if (!dc || typeof dc !== "object") {
      return { valid: false, message: "Un datacentre n'est pas un objet valide." };
    }

    if (!dc.id || !dc.name) {
      return { valid: false, message: "Chaque datacentre doit contenir `id` et `name`." };
    }

    if (!Array.isArray(dc.racks)) {
      return { valid: false, message: `Le datacentre ${dc.id} doit contenir un tableau \`racks\`.` };
    }

    for (const rack of dc.racks) {
      if (!rack.id || !rack.name || !rack.rackType) {
        return { valid: false, message: `Un rack du datacentre ${dc.id} n'a pas les champs obligatoires.` };
      }

      const rackType = rackTypePortMapping[rack.rackType];
      if (!rackType) {
        return {
          valid: false,
          message: `Le rack ${rack.id} utilise un rackType inconnu (${rack.rackType}).`
        };
      }

      const servers = Array.isArray(rack.servers) ? rack.servers : [];
      const blocked = Array.isArray(rack.blocked) ? rack.blocked : [];
      const reserved = Array.isArray(rack.reserved) ? rack.reserved : [];

      for (const serverItem of servers) {
        if (!serverItem.id || !isPositiveInteger(serverItem.uStart) || !isPositiveInteger(serverItem.heightU)) {
          return { valid: false, message: `Le rack ${rack.id} contient un serveur invalide.` };
        }

        const maxU = serverItem.uStart + serverItem.heightU - 1;
        if (maxU > rackType.capacityU) {
          return {
            valid: false,
            message: `Le serveur ${serverItem.id} dépasse la capacité du rack ${rack.id}.`
          };
        }
      }

      for (const blockedU of blocked) {
        if (!isPositiveInteger(blockedU) || blockedU > rackType.capacityU) {
          return { valid: false, message: `Le rack ${rack.id} contient une valeur bloquée hors plage.` };
        }
      }

      for (const reservedU of reserved) {
        if (!isPositiveInteger(reservedU) || reservedU > rackType.capacityU) {
          return { valid: false, message: `Le rack ${rack.id} contient une valeur réservée hors plage.` };
        }
      }
    }
  }

  return { valid: true, message: "OK" };
}

function clearHighlight() {
  state.highlightedServerId = "";
  state.highlightedRackId = "";
  state.highlightedUs = new Set();
}

function applyDataset(inputDatacentres, sourceLabel) {
  datacentres = normalizeDatacentres(deepClone(inputDatacentres));
  state.dataSourceLabel = sourceLabel;
  state.selectedDatacentreId = datacentres[0]?.id ?? "";
  state.selectedRackId = "";
  clearHighlight();
  dom.serverSearch.value = "";
  dom.searchResult.textContent = `Jeu chargé: ${sourceLabel}.`;
  renderAll();
}

function getSelectedDatacentre() {
  return datacentres.find((dc) => dc.id === state.selectedDatacentreId);
}

function getSelectedRack() {
  const dc = getSelectedDatacentre();
  return dc?.racks.find((rack) => rack.id === state.selectedRackId);
}

function expandServerUnits(serverItem) {
  return Array.from({ length: serverItem.heightU }, (_, index) => serverItem.uStart + index);
}

function buildURows(rack) {
  const rackType = rackTypePortMapping[rack.rackType];
  const capacityU = rackType.capacityU;
  const rows = [];

  for (let u = 1; u <= capacityU; u += 1) {
    rows.push({
      u,
      status: "free",
      serverId: "",
      rackTypePort: rackType.mapPortByU(u)
    });
  }

  for (const blockedU of rack.blocked) {
    if (rows[blockedU - 1]) {
      rows[blockedU - 1].status = "blocked";
      rows[blockedU - 1].serverId = "-";
    }
  }

  for (const reservedU of rack.reserved) {
    if (rows[reservedU - 1]) {
      rows[reservedU - 1].status = "reserved";
      rows[reservedU - 1].serverId = "-";
    }
  }

  for (const serverItem of rack.servers) {
    for (const occupiedU of expandServerUnits(serverItem)) {
      if (rows[occupiedU - 1]) {
        rows[occupiedU - 1].status = "occupied";
        rows[occupiedU - 1].serverId = serverItem.id;
      }
    }
  }

  return rows;
}

function getRackStats(rack) {
  const rows = buildURows(rack);
  return rows.reduce(
    (acc, row) => {
      acc[row.status] += 1;
      return acc;
    },
    { occupied: 0, free: 0, blocked: 0, reserved: 0 }
  );
}

function updateDatacentreOptions() {
  dom.datacentreSelect.innerHTML = "";

  if (datacentres.length === 0) {
    state.selectedDatacentreId = "";
    return;
  }

  if (!datacentres.some((dc) => dc.id === state.selectedDatacentreId)) {
    state.selectedDatacentreId = datacentres[0].id;
  }

  for (const dc of datacentres) {
    const option = document.createElement("option");
    option.value = dc.id;
    option.textContent = dc.name;
    dom.datacentreSelect.appendChild(option);
  }

  dom.datacentreSelect.value = state.selectedDatacentreId;
}

function updateRackOptions() {
  const dc = getSelectedDatacentre();
  dom.rackSelect.innerHTML = "";

  if (!dc || dc.racks.length === 0) {
    state.selectedRackId = "";
    return;
  }

  if (!dc.racks.some((rack) => rack.id === state.selectedRackId)) {
    state.selectedRackId = dc.racks[0].id;
  }

  for (const rack of dc.racks) {
    const rackType = rackTypePortMapping[rack.rackType];
    const option = document.createElement("option");
    option.value = rack.id;
    option.textContent = `${rack.name} (${rackType.capacityU}U)`;
    dom.rackSelect.appendChild(option);
  }

  dom.rackSelect.value = state.selectedRackId;
}

function renderRackGrid() {
  const dc = getSelectedDatacentre();
  dom.rackGrid.innerHTML = "";

  if (!dc) {
    dom.rackGrid.innerHTML = "<p>Aucune baie à afficher.</p>";
    return;
  }

  for (const rack of dc.racks) {
    const rackType = rackTypePortMapping[rack.rackType];
    const stats = getRackStats(rack);

    const card = document.createElement("article");
    card.className = "rack-card";

    if (rack.id === state.selectedRackId) {
      card.classList.add("active");
    }

    if (rack.id === state.highlightedRackId) {
      card.classList.add("found");
    }

    card.innerHTML = `
      <h3>${rack.name}</h3>
      <p>${rackType.label} • ${rackType.capacityU}U</p>
      <p>Occupé: ${stats.occupied} • Libre: ${stats.free}</p>
      <p>Bloqué: ${stats.blocked} • Réservé: ${stats.reserved}</p>
    `;

    card.addEventListener("click", () => {
      state.selectedRackId = rack.id;
      renderAll();
    });

    dom.rackGrid.appendChild(card);
  }
}

function renderRackDetail() {
  const rack = getSelectedRack();
  dom.rackVisualizer.innerHTML = "";

  if (!rack) {
    dom.rackTitle.textContent = "Contenu de la baie";
    dom.rackMeta.textContent = "Aucune baie sélectionnée";
    return;
  }

  const rackType = rackTypePortMapping[rack.rackType];
  const rows = buildURows(rack).sort((a, b) => b.u - a.u);

  dom.rackTitle.textContent = `Contenu de la baie ${rack.name}`;
  dom.rackMeta.textContent = `Datacentre: ${getSelectedDatacentre().name} • Type: ${rackType.label} • Mapping ports standardisé en U`;

  for (const row of rows) {
    const rowElement = document.createElement("div");
    rowElement.className = "u-row";

    if (state.highlightedUs.has(row.u)) {
      rowElement.classList.add("highlight");
    }

    rowElement.innerHTML = `
      <strong>U${String(row.u).padStart(2, "0")}</strong>
      <span class="status-badge status-${row.status}">${translateStatus(row.status)}</span>
      <span>${row.serverId || "-"}</span>
      <span>${row.rackTypePort}</span>
    `;

    dom.rackVisualizer.appendChild(rowElement);
  }
}

function translateStatus(status) {
  switch (status) {
    case "occupied":
      return "Occupé";
    case "blocked":
      return "Bloqué";
    case "reserved":
      return "Réservé";
    default:
      return "Libre";
  }
}

function findServer(serverIdQuery) {
  const normalizedQuery = serverIdQuery.trim().toUpperCase();

  for (const dc of datacentres) {
    for (const rack of dc.racks) {
      for (const serverItem of rack.servers) {
        if (serverItem.id.toUpperCase() === normalizedQuery) {
          return {
            datacentreId: dc.id,
            datacentreName: dc.name,
            rackId: rack.id,
            rackName: rack.name,
            units: expandServerUnits(serverItem),
            serverId: serverItem.id
          };
        }
      }
    }
  }

  return null;
}

function onSearchServer() {
  const query = dom.serverSearch.value;

  if (!query.trim()) {
    clearHighlight();
    dom.searchResult.textContent = "Saisis un numéro de serveur.";
    renderAll();
    return;
  }

  const found = findServer(query);

  if (!found) {
    clearHighlight();
    dom.searchResult.textContent = `Aucun serveur trouvé pour "${query}".`;
    renderAll();
    return;
  }

  state.selectedDatacentreId = found.datacentreId;
  state.selectedRackId = found.rackId;
  state.highlightedServerId = found.serverId;
  state.highlightedRackId = found.rackId;
  state.highlightedUs = new Set(found.units);

  dom.searchResult.textContent = `${found.serverId} trouvé: ${found.datacentreName} / ${found.rackName} / U${found.units.join(", U")}`;

  renderAll();
}

function onLoadBundledTestData() {
  const validation = validateDataset(testDatacentres);

  if (!validation.valid) {
    dom.searchResult.textContent = `Données de test invalides: ${validation.message}`;
    return;
  }

  applyDataset(testDatacentres, "Jeu de test intégré (testData.js)");
}

async function onImportDataInputChange() {
  const selectedFile = dom.importDataInput.files?.[0];

  if (!selectedFile) {
    return;
  }

  try {
    const rawText = await selectedFile.text();
    const parsed = JSON.parse(rawText);
    const validation = validateDataset(parsed);

    if (!validation.valid) {
      dom.searchResult.textContent = `JSON invalide: ${validation.message}`;
      return;
    }

    applyDataset(parsed, `Fichier importé (${selectedFile.name})`);
  } catch (error) {
    dom.searchResult.textContent = "Import impossible: JSON non valide.";
  } finally {
    dom.importDataInput.value = "";
  }
}

function wireEvents() {
  dom.datacentreSelect.addEventListener("change", (event) => {
    state.selectedDatacentreId = event.target.value;
    state.selectedRackId = "";
    state.highlightedRackId = "";
    state.highlightedUs = new Set();
    dom.searchResult.textContent = "";
    renderAll();
  });

  dom.rackSelect.addEventListener("change", (event) => {
    state.selectedRackId = event.target.value;
    renderAll();
  });

  dom.searchButton.addEventListener("click", onSearchServer);
  dom.serverSearch.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
      onSearchServer();
    }
  });

  dom.loadTestDataButton.addEventListener("click", onLoadBundledTestData);
  dom.importDataButton.addEventListener("click", () => dom.importDataInput.click());
  dom.importDataInput.addEventListener("change", onImportDataInputChange);
}

function renderAll() {
  const protocolHint = isFileProtocol
    ? " • Mode fichier détecté: privilégie \"Importer JSON...\""
    : "";
  dom.dataSource.textContent = `Source active: ${state.dataSourceLabel}${protocolHint}`;
  updateDatacentreOptions();
  updateRackOptions();
  renderRackGrid();
  renderRackDetail();
}

wireEvents();
renderAll();
