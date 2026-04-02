// ══ DATA LOADER ══
// Gère le chargement des fichiers de données via FileReader (côté client uniquement).
// Les données ne transitent jamais par un serveur — elles restent sur la machine de l'utilisateur.
//
// Fichiers attendus :
//   dataset.csv / dataset.json  — inventaire des baies/serveurs  [REQUIS]
//       CSV : colonnes isSystem, id_machine, machine_state, port, rack, rack_type_id, sizeU, datacenter
//       JSON : format compact (produit par compact-dataset.ps1)
//   bl-data.json          — bons de livraison { bonsDeLivraison:[], serverHistory:{} }  [optionnel]
//   unknown-racks.json    — baies à typer  [optionnel]
//   mapping-network-u.json — mapping réseau (auto-fetché, sinon chargeable manuellement)  [optionnel]
//
// Expose :
//   window.AppData          — objet données hydraté
//   window._dataLoaderReady — Promise résolue quand les données sont prêtes

(function () {
  'use strict';

  // Stockage des données chargées (accès global pour les autres modules)
  window.AppData = {
    datasetJSON:       null,   // compact JSON brut
    unknownRacksJSON:  null,
    mappingNetworkJSON: null,
    bonsDeLivraison:   [],
    serverHistory:     {}
  };

  // Promesse que les autres modules attendent
  var _resolve, _reject;
  window._dataLoaderReady = new Promise(function (res, rej) {
    _resolve = res;
    _reject  = rej;
  });

  // ── État des fichiers sélectionnés ──────────────────────────
  var pending = {
    dataset:        null,
    blData:         null,
    unknownRacks:   null,
    mappingNetwork: null
  };

  // ── Lecture FileReader ──────────────────────────────────────
  function readFileAsText(file) {
    return new Promise(function (resolve, reject) {
      var reader = new FileReader();
      reader.onload  = function (e) { resolve(e.target.result); };
      reader.onerror = function ()  { reject(new Error('Impossible de lire : ' + file.name)); };
      reader.readAsText(file, 'UTF-8');
    });
  }

  // ── Mise à jour visuelle ────────────────────────────────────
  function updateUI() {
    var allReady = pending.dataset !== null;
    var btn = document.getElementById('dl-launch-btn');
    if (btn) btn.disabled = !allReady;

    setStatus('dl-status-dataset',        pending.dataset,       'dataset.json');
    setStatus('dl-status-bl',             pending.blData,        'bl-data.json');
    setStatus('dl-status-unknownracks',   pending.unknownRacks,  'unknown-racks.json');
    setStatus('dl-status-mapping',        pending.mappingNetwork,'mapping-network-u.json');
  }

  function setStatus(id, file, expected) {
    var el = document.getElementById(id);
    if (!el) return;
    if (file) {
      el.textContent = '\u2713 ' + file.name;
      el.className   = 'dl-file-status dl-ok';
    } else {
      el.textContent = expected;
      el.className   = 'dl-file-status dl-waiting';
    }
  }

  function showWarnings(list) {
    if (!list || !list.length) return;
    var el = document.getElementById('dl-warnings');
    if (!el) return;
    el.textContent = list.length + ' avertissement(s) lors du parsing CSV:\n' + list.slice(0, 20).join('\n');
    el.style.display = 'block';
  }

  // ── Lancement de l'application ──────────────────────────────
  async function launch() {
    var btn = document.getElementById('dl-launch-btn');
    if (btn) { btn.disabled = true; btn.textContent = 'Chargement…'; }

    try {
      // Requis : dataset (JSON compact ou CSV Dremio)
      var datasetText = await readFileAsText(pending.dataset);
      var fname       = pending.dataset.name.toLowerCase();

      if (fname.endsWith('.csv')) {
        // CSV Dremio : récupérer mapping-network-u.json (depuis fichier user OU auto-fetch)
        var mappingJson = null;
        if (pending.mappingNetwork) {
          var mapText2 = await readFileAsText(pending.mappingNetwork);
          mappingJson  = JSON.parse(mapText2);
          window.AppData.mappingNetworkJSON = mappingJson;
        } else {
          // Auto-fetch depuis l'app déployée (fichier non sensible)
          try {
            var resp = await fetch('mapping-network-u.json');
            if (resp.ok) mappingJson = await resp.json();
          } catch (e) { /* silencieux */ }
        }
        // Convertir CSV → compact JSON
        if (!window.CsvParser) throw new Error('csv-parser.js non chargé');
        var result = window.CsvParser.csvToCompact(datasetText, mappingJson);
        if (!result.compact) throw new Error(result.warnings.join('; '));
        window.AppData.datasetJSON = result.compact;
        showWarnings(result.warnings);
      } else {
        // JSON compact standard
        window.AppData.datasetJSON = JSON.parse(datasetText);
      }

      // Optionnel : BL
      if (pending.blData) {
        var blText   = await readFileAsText(pending.blData);
        var blParsed = JSON.parse(blText);
        window.AppData.bonsDeLivraison = blParsed.bonsDeLivraison || (Array.isArray(blParsed) ? blParsed : []);
        window.AppData.serverHistory   = blParsed.serverHistory   || {};
      }

      // Optionnel : unknown-racks
      if (pending.unknownRacks) {
        var urText = await readFileAsText(pending.unknownRacks);
        window.AppData.unknownRacksJSON = JSON.parse(urText);
      }

      // Optionnel : mapping-network-u (si pas déjà chargé pour CSV)
      if (pending.mappingNetwork && !window.AppData.mappingNetworkJSON) {
        var mapText = await readFileAsText(pending.mappingNetwork);
        window.AppData.mappingNetworkJSON = JSON.parse(mapText);
      }

      // Masquer le loader, révéler l'app
      var overlay = document.getElementById('data-loader-overlay');
      if (overlay) overlay.style.display = 'none';

      // Mettre à jour le badge dans le header
      var badge = document.getElementById('dsBadge');
      if (badge) badge.textContent = pending.dataset.name.replace(/\.json$/i, '');

      _resolve();

    } catch (e) {
      if (btn) { btn.disabled = false; btn.textContent = 'Lancer l\'application'; }
      showLoaderError(e.message);
    }
  }

  function showLoaderError(msg) {
    var el = document.getElementById('dl-error');
    if (el) { el.textContent = '⚠ ' + msg; el.style.display = 'block'; }
  }

  // ── Wiring des inputs ───────────────────────────────────────
  document.addEventListener('DOMContentLoaded', function () {
    // Si une session Dremio est déjà active → skip le loader
    try {
      var _ds = sessionStorage.getItem('dremioDataset');
      if (_ds) {
        var _parsed = JSON.parse(_ds);
        if (_parsed && _parsed.data) {
          var overlay = document.getElementById('data-loader-overlay');
          if (overlay) overlay.style.display = 'none';
          _resolve();
          return;
        }
      }
    } catch(e) {}

    bindInput('dl-input-dataset',        'dataset');
    bindInput('dl-input-bl',             'blData');
    bindInput('dl-input-unknownracks',   'unknownRacks');
    bindInput('dl-input-mapping',        'mappingNetwork');

    var btn = document.getElementById('dl-launch-btn');
    if (btn) btn.addEventListener('click', launch);

    updateUI();
  });

  function bindInput(inputId, key) {
    var el = document.getElementById(inputId);
    if (!el) return;
    el.addEventListener('change', function (e) {
      pending[key] = e.target.files[0] || null;
      var err = document.getElementById('dl-error');
      if (err) err.style.display = 'none';
      updateUI();
    });
  }

})();
