// ================================================================
// mapping-tool.js  —  Logique de l'outil de mapping U⟷Réseau
// Dépend de : js/dataset-loader.js  (loadCompactUnknownRacks)
//             mapping-network-u.json  (chargé via /api/get-mapping)
// ================================================================

(function () {
  'use strict';

  // ── État global ──────────────────────────────────────────────
  let allMappings   = [];      // depuis mapping-network-u.json
  let currentTypeId = null;    // type sélectionné
  let currentTab    = 'unknown';
  let racksByType   = {};      // { typeId: [ {rack, servers:[{id,port}]} ] }
  let typeStatus    = {};      // { typeId: 'unknown'|'wip'|'mapped'|'incomplete' }
  let unknownRacksData = null;  // loaded from compact JSON in init()

  // ── Init ────────────────────────────────────────────────────
  async function init() {
    unknownRacksData = await loadCompactUnknownRacks('data/unknown-racks.json');
    await loadMapping();
    await buildRacksByType();
    buildTypeCounts();
    renderTypeList();
    bindTabs();
    bindSearch();
    bindChatbot();
    bindRegen();
    bindRuleForm();
  }

  // ── Charger le JSON de mapping depuis le serveur ─────────────
  async function loadMapping() {
    // Priorité aux données chargées via data-loader (FileReader)
    if (window.AppData && window.AppData.mappingNetworkJSON) {
      allMappings = window.AppData.mappingNetworkJSON.mappings || [];
      return;
    }
    try {
      const r = await fetch('/mapping-network-u.json');
      const j = await r.json();
      allMappings = j.mappings || [];
    } catch (e) {
      allMappings = [];
      toast('Impossible de charger mapping-network-u.json', 'error');
    }
  }

  // ── Construire un index typeId → status depuis le mapping ────
  function getMappedTypeIds() {
    const mapped = {};
    for (const m of allMappings) {
      const status = m.status === 'incomplete' ? 'incomplete' : 'mapped';
      for (const tid of (m.racktypes || [])) {
        mapped[tid] = status;
      }
    }
    return mapped;
  }

  // ── Grouper les racks du CSV par type_id ─────────────────────
  // unknownRacksData is loaded in init() from compact JSON
  async function buildRacksByType() {
    racksByType = {};
    if (!unknownRacksData || !unknownRacksData.length) return;

    const mappedIds = getMappedTypeIds();

    for (const entry of unknownRacksData) {
      const tid = String(entry.typeId);
      if (!racksByType[tid]) racksByType[tid] = [];
      racksByType[tid].push(entry);
    }

    // Déterminer le status de chaque type
    const wipTypes = await getWipTypes();
    typeStatus = {};
    for (const tid of Object.keys(racksByType)) {
      if (mappedIds[tid] === 'incomplete') typeStatus[tid] = 'incomplete';
      else if (mappedIds[tid] === 'mapped') typeStatus[tid] = 'mapped';
      else if (wipTypes.includes(tid)) typeStatus[tid] = 'wip';
      else typeStatus[tid] = 'unknown';
    }

    // Ajouter aussi les types mappés sans racks inconnus
    for (const tid of Object.keys(mappedIds)) {
      if (!typeStatus[tid]) typeStatus[tid] = mappedIds[tid];
    }
  }

  async function getWipTypes() {
    return await lwid.store.get('wipTypes') ?? [];
  }

  async function setWipType(tid) {
    const wip = await getWipTypes();
    if (!wip.includes(tid)) { wip.push(tid); await lwid.store.set('wipTypes', wip); }
  }

  // ── Compter par statut ────────────────────────────────────────
  function buildTypeCounts() {
    const counts = { unknown: 0, wip: 0, mapped: 0, incomplete: 0 };
    for (const s of Object.values(typeStatus)) counts[s] = (counts[s] || 0) + 1;
    document.getElementById('countUnknown').textContent = counts.unknown;
    document.getElementById('countWip').textContent     = counts.wip + counts.incomplete;
    document.getElementById('countMapped').textContent  = counts.mapped;

    const total = Object.keys(racksByType).length;
    const rackTotal = Object.values(racksByType).reduce((s, arr) => s + arr.length, 0);
    document.getElementById('statsBadge').textContent =
      `${total} types · ${rackTotal} baies`;
  }

  // ── Rendu liste des types ─────────────────────────────────────
  function renderTypeList(filter = '') {
    const container = document.getElementById('typeList');
    container.innerHTML = '';

    const tabStatuses = {
      unknown:  ['unknown'],
      wip:      ['wip', 'incomplete'],
      mapped:   ['mapped'],
    };
    const allowedStatuses = tabStatuses[currentTab] || ['unknown'];

    // Trier par nb de baies desc
    const types = Object.keys(racksByType)
      .filter(tid => allowedStatuses.includes(typeStatus[tid]))
      .filter(tid => !filter || tid.includes(filter) || String(racksByType[tid]?.length).includes(filter))
      .sort((a, b) => (racksByType[b]?.length || 0) - (racksByType[a]?.length || 0));

    if (types.length === 0) {
      container.innerHTML = '<div style="padding:20px;color:#475569;font-size:0.83rem;text-align:center">Aucun type</div>';
      return;
    }

    for (const tid of types) {
      const racks = racksByType[tid] || [];
      const status = typeStatus[tid] || 'unknown';
      const div = document.createElement('div');
      div.className = 'type-item' + (tid === currentTypeId ? ' active' : '');
      div.dataset.tid = tid;
      div.innerHTML = `
        <span class="status-dot ${status}"></span>
        <span class="type-id">${tid}</span>
        <span class="type-racks">${racks.length} baie${racks.length > 1 ? 's' : ''}</span>
      `;
      div.addEventListener('click', () => selectType(tid));
      container.appendChild(div);
    }
  }

  // ── Sélectionner un type ──────────────────────────────────────
  function selectType(tid) {
    currentTypeId = tid;
    document.querySelectorAll('.type-item').forEach(el => {
      el.classList.toggle('active', el.dataset.tid === tid);
    });

    document.getElementById('detailPlaceholder').style.display = 'none';
    document.getElementById('detailContent').style.display = 'flex';
    document.getElementById('detailContent').style.flexDirection = 'column';
    document.getElementById('detailContent').style.gap = '16px';

    const racks  = racksByType[tid] || [];
    const status = typeStatus[tid] || 'unknown';
    const mapping = getMappingForType(tid);

    // En-tête
    document.getElementById('detailTypeId').textContent = `TYPE_${tid}`;
    const badge = document.getElementById('detailStatusBadge');
    badge.textContent = status;
    badge.className = `detail-status-badge ${status}`;

    const meta = document.getElementById('detailMeta');
    const portSample = racks[0]?.servers?.[0]?.port || '?';
    meta.innerHTML = `
      <span>🏗 ${racks.length} baie${racks.length > 1 ? 's' : ''}</span>
      <span>🔌 Port exemple : <code>${portSample}</code></span>
      ${mapping ? `<span>⚙️ ${mapping.cabling_type}</span>` : ''}
    `;

    document.getElementById('rackCountLabel').textContent = racks.length;

    // Analyse auto
    renderAutoAnalysis(tid, racks);

    // Baies
    renderRackSamples(tid, racks);

    // Pre-remplir la règle si mapping existant
    if (mapping) {
      document.getElementById('ruleCablingType').value = mapping.cabling_type;
      updateRuleSimulation(tid);
    } else {
      document.getElementById('ruleCablingType').value = '';
      document.getElementById('ruleSimulation').textContent = '← choisissez un cabling_type pour simuler';
    }

    // Reset chat
    document.getElementById('chatMessages').innerHTML = '';
    appendChatMsg('assistant', `Je vais vous aider à identifier le type de rack **TYPE_${tid}**.
Voici ce que je sais : ${racks.length} baie(s), exemple de port : <code>${portSample}</code>.
Vous pouvez me décrire le rack, me dire combien de serveurs il contient, ou quel équipement réseau l'alimente.`);

    // Reset validation
    document.getElementById('btnSaveValidate').disabled = (status === 'unknown' || status === 'wip');
  }

  // ── Analyse automatique des ports ───────────────────────────
  function renderAutoAnalysis(tid, racks) {
    const container = document.getElementById('autoAnalysis');
    const allPorts = racks.flatMap(r => r.servers.map(s => s.port));
    const uniqPorts = [...new Set(allPorts)];

    const rules = detectCablingRules(uniqPorts);
    if (rules.length === 0) {
      container.innerHTML = '<div style="color:#475569;font-size:0.83rem">Pas assez de données pour une suggestion automatique.</div>';
      return;
    }

    container.innerHTML = rules.map(r => `
      <div class="analysis-rule ${r.confidence}">
        <span class="analysis-score">${r.score}%</span>
        <span class="analysis-desc">${r.description}</span>
        <button class="analysis-btn" data-cabling="${r.cabling_type}">Utiliser</button>
      </div>
    `).join('');

    container.querySelectorAll('.analysis-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        document.getElementById('ruleCablingType').value = btn.dataset.cabling;
        updateRuleSimulation(currentTypeId);
        document.getElementById('btnSaveValidate').disabled = false;
      });
    });
  }

  // ── Détection heuristique des cabling_type ───────────────────
  function detectCablingRules(ports) {
    const rules = [];

    // flat_48 : ports sont des entiers purs
    const flatPorts = ports.filter(p => /^\d+$/.test(p));
    if (flatPorts.length > 0 && flatPorts.length / ports.length > 0.8) {
      const max = Math.max(...flatPorts.map(Number));
      const score = Math.round((flatPorts.length / ports.length) * 100);
      rules.push({ cabling_type: 'flat_48', description: `Ports numériques purs (ex: ${flatPorts.slice(0,3).join(', ')}), max=${max}`, score, confidence: score > 90 ? 'high' : 'medium' });
    }

    // slash2_flat_48 : format 1/N
    const s2flat = ports.filter(p => /^1\/\d+$/.test(p));
    if (s2flat.length > 0 && s2flat.length / ports.length > 0.8) {
      const subs = s2flat.map(p => parseInt(p.split('/')[1]));
      const maxSub = Math.max(...subs);
      const score = Math.round((s2flat.length / ports.length) * 100);
      rules.push({ cabling_type: 'slash2_flat_48', description: `Format 1/N (ex: ${s2flat.slice(0,3).join(', ')}), N max=${maxSub}`, score, confidence: score > 90 ? 'high' : 'medium' });
    }

    // slash2 slot/sub pattern
    const slash2 = ports.filter(p => /^\d+\/\d+$/.test(p) && !/^1\/\d+$/.test(p));
    if (slash2.length > 0 && slash2.length / ports.length > 0.5) {
      const parsed = slash2.map(p => { const [s,u]=p.split('/').map(Number); return {s,u}; });
      const slots = [...new Set(parsed.map(x=>x.s))].sort((a,b)=>a-b);
      const minSlot = slots[0], maxSlot = slots[slots.length-1];
      const subs = [...new Set(parsed.map(x=>x.u))].sort((a,b)=>a-b);
      const score = Math.round((slash2.length / ports.length) * 100);

      if (subs.every(s => s === 1 || s === 3)) {
        // odd pattern
        if (minSlot >= 3 && maxSlot <= 14) rules.push({ cabling_type: 'slash2_3to14_24ports_odd', description: `Slots ${minSlot}-${maxSlot}, sub /1 /3 uniquement`, score, confidence: 'high' });
        else if (minSlot >= 3) rules.push({ cabling_type: 'slash2_3to26_48ports_odd', description: `Slots ${minSlot}-${maxSlot}, sub /1 /3 uniquement`, score, confidence: 'medium' });
      } else if (subs.length <= 4) {
        if (minSlot >= 15) rules.push({ cabling_type: 'slash2_15to26_48ports', description: `Slots ${minSlot}-${maxSlot}, 4 subports`, score, confidence: 'medium' });
        else if (minSlot >= 3 && maxSlot <= 14) rules.push({ cabling_type: 'slash2_3to14_48ports', description: `Slots ${minSlot}-${maxSlot}, 4 subports`, score, confidence: 'medium' });
      }
    }

    // eth_slash2 : EthernetXX/Y
    const eth2 = ports.filter(p => /^Ethernet\d+\/\d+$/.test(p));
    if (eth2.length > 0 && eth2.length / ports.length > 0.5) {
      const parsed = eth2.map(p => { const m=p.match(/Ethernet(\d+)\/(\d+)/); return {s:+m[1],u:+m[2]}; });
      const slots = [...new Set(parsed.map(x=>x.s))].sort((a,b)=>a-b);
      const minSlot = slots[0], maxSlot = slots[slots.length-1];
      const subs = [...new Set(parsed.map(x=>x.u))].sort((a,b)=>a-b);
      const score = Math.round((eth2.length / ports.length) * 100);

      if (minSlot >= 15 && maxSlot <= 20) rules.push({ cabling_type: 'eth_slash2_15to20_24ports', description: `Ethernet slots ${minSlot}-${maxSlot}`, score, confidence: 'high' });
      else if (minSlot >= 15 && maxSlot <= 26 && subs.every(s => s <= 3)) rules.push({ cabling_type: 'eth_slash2_15to26_36ports_sub123', description: `Ethernet slots ${minSlot}-${maxSlot}, sub /1/2/3`, score, confidence: 'medium' });
      else if (minSlot >= 15 && maxSlot <= 26) rules.push({ cabling_type: 'eth_slash2_15to26_48ports', description: `Ethernet slots ${minSlot}-${maxSlot}, 4 subports`, score, confidence: score > 90 ? 'high' : 'medium' });
      else if (minSlot >= 16 && maxSlot <= 26) rules.push({ cabling_type: 'eth_slash2_16to26_44ports', description: `Ethernet slots ${minSlot}-${maxSlot}`, score, confidence: 'medium' });
      else if (minSlot >= 12 && maxSlot <= 19) rules.push({ cabling_type: 'eth_slash2_12to19_32ports', description: `Ethernet slots ${minSlot}-${maxSlot}`, score, confidence: 'medium' });
      else if (subs.every(s => s === 1 || s === 3)) rules.push({ cabling_type: 'eth_slash2_3to26_48ports_odd', description: `Ethernet slots ${minSlot}-${maxSlot}, sub /1 /3`, score, confidence: 'medium' });
    }

    // eth_slash3 : Ethernet1/slot/sub
    const eth3 = ports.filter(p => /^(?:Ethernet)?1\/\d+\/\d+$/.test(p));
    if (eth3.length > 0 && eth3.length / ports.length > 0.5) {
      const score = Math.round((eth3.length / ports.length) * 100);
      rules.push({ cabling_type: 'eth_slash3_7to30_96ports', description: `Format Ethernet1/slot/sub (0.5U), ${eth3.length} ports`, score, confidence: score > 80 ? 'high' : 'medium' });
    }

    // chassis SW/1/N : format NNN/1/N (switch_id / 1 / port)
    const chassis = ports.filter(p => /^\d+\/1\/\d+$/.test(p));
    if (chassis.length > 0 && chassis.length / ports.length > 0.7) {
      const subs = chassis.map(p => parseInt(p.split('/')[2]));
      const maxSub = Math.max(...subs);
      const switchIds = [...new Set(chassis.map(p => p.split('/')[0]))];
      const score = Math.round((chassis.length / ports.length) * 100);
      rules.push({
        cabling_type: 'chassis_sw1n',
        description: `Format SW/1/N (ex: ${chassis.slice(0,3).join(', ')}), N max=${maxSub}, switch(es): ${switchIds.slice(0,3).join(', ')}`,
        score,
        confidence: score > 90 ? 'high' : 'medium'
      });
    }

    return rules.sort((a, b) => b.score - a.score).slice(0, 4);
  }

  // ── Rendu liste des baies ─────────────────────────────────────
  function renderRackSamples(tid, racks) {
    const container = document.getElementById('rackSamples');
    container.innerHTML = '';
    for (const rack of racks.slice(0, 50)) {
      const portList = rack.servers.map(s => s.port).join(', ');
      const div = document.createElement('div');
      div.className = 'rack-sample';
      div.dataset.rack = rack.rack;
      div.innerHTML = `
        <span class="rack-sample-name">${rack.rack}</span>
        <span class="rack-sample-ports" title="${portList}">${rack.servers.length} serv. — ${portList}</span>
      `;
      div.addEventListener('click', () => showRackPreview(rack, tid));
      container.appendChild(div);
    }
    if (racks.length > 50) {
      container.insertAdjacentHTML('beforeend', `<div style="color:#475569;font-size:0.8rem;padding:6px 12px">… et ${racks.length - 50} autres baies</div>`);
    }
  }

  // ── Aperçu d'une baie avec simulation de placement ───────────
  function showRackPreview(rack, tid) {
    document.querySelectorAll('.rack-sample').forEach(el => el.classList.remove('active'));
    const el = document.querySelector(`.rack-sample[data-rack="${rack.rack}"]`);
    if (el) el.classList.add('active');

    const cablingType = document.getElementById('ruleCablingType').value;
    const panel = document.getElementById('rackPreviewContent');

    const servers = rack.servers.map(s => {
      const u = cablingType ? computeU(s.port, cablingType) : null;
      return { id: s.id, port: s.port, u };
    }).sort((a, b) => (a.u || 999) - (b.u || 999));

    panel.innerHTML = `
      <div class="preview-rack">
        <div class="preview-rack-name">${rack.rack}</div>
        <div class="preview-server-list">
          ${servers.map(s => `
            <div class="preview-server">
              <span class="srv-port">${s.port}</span>
              <span class="srv-id">${s.id}</span>
              ${s.u ? `<span class="srv-u">U${s.u}</span>` : '<span class="srv-u" style="color:#475569">?</span>'}
            </div>
          `).join('')}
        </div>
      </div>
    `;
  }

  // ── Calculer U depuis port + cabling_type (logique locale) ───
  function computeU(port, cablingType) {
    switch (cablingType) {
      case 'flat_48':
        if (/^\d+$/.test(port)) return parseInt(port);
        break;
      case 'slash2_flat_48':
        if (/^1\/(\d+)$/.test(port)) return parseInt(port.split('/')[1]);
        if (/^\d+$/.test(port)) return parseInt(port);
        break;
      case 'slash2_3to14_48ports': {
        const m = port.match(/^(\d+)\/(\d+)$/);
        if (m) return (parseInt(m[1]) - 3) * 4 + parseInt(m[2]);
        break;
      }
      case 'slash2_3to14_24ports_odd': {
        const m = port.match(/^(\d+)\/(\d+)$/);
        if (m) return (parseInt(m[1]) - 3) * 2 + (parseInt(m[2]) === 1 ? 1 : 2);
        break;
      }
      case 'slash2_3to26_48ports_odd': {
        const m = port.match(/^(\d+)\/(\d+)$/);
        if (m) return (parseInt(m[1]) - 3) * 2 + (parseInt(m[2]) === 1 ? 1 : 2);
        break;
      }
      case 'slash2_1to24_48ports_odd': {
        const m = port.match(/^(\d+)\/(\d+)$/);
        if (m) return (parseInt(m[1]) - 1) * 2 + (parseInt(m[2]) === 1 ? 1 : 2);
        break;
      }
      case 'slash2_15to26_48ports': {
        const m = port.match(/^(\d+)\/(\d+)$/);
        if (m) return (parseInt(m[1]) - 15) * 4 + parseInt(m[2]);
        break;
      }
      case 'eth_slash2_12to19_32ports': {
        const m = port.match(/^Ethernet(\d+)\/(\d+)$/);
        if (m) return (parseInt(m[1]) - 12) * 4 + parseInt(m[2]);
        break;
      }
      case 'eth_slash2_15to20_24ports': {
        const m = port.match(/^Ethernet(\d+)\/(\d+)$/);
        if (m) return (parseInt(m[1]) - 15) * 4 + parseInt(m[2]);
        break;
      }
      case 'eth_slash2_15to26_48ports': {
        const m = port.match(/^Ethernet(\d+)\/(\d+)$/);
        if (m) return (parseInt(m[1]) - 15) * 4 + parseInt(m[2]);
        break;
      }
      case 'eth_slash2_15to26_36ports_sub123': {
        const m = port.match(/^Ethernet(\d+)\/(\d+)$/);
        if (m) return (parseInt(m[1]) - 15) * 3 + parseInt(m[2]);
        break;
      }
      case 'eth_slash2_16to26_44ports': {
        const m = port.match(/^Ethernet(\d+)\/(\d+)$/);
        if (m) return (parseInt(m[1]) - 16) * 4 + parseInt(m[2]);
        break;
      }
      case 'eth_slash3_7to30_96ports': {
        const m = port.match(/^(?:Ethernet)?1\/(\d+)\/(\d+)$/);
        if (m) return (parseInt(m[1]) - 7) * 4 + parseInt(m[2]);
        break;
      }
      case 'eth_slash2_3to26_48ports_odd': {
        const m = port.match(/^Ethernet(\d+)\/(\d+)$/);
        if (m) return (parseInt(m[1]) - 3) * 2 + (parseInt(m[2]) === 1 ? 1 : 2);
        break;
      }
      case 'slash2_1to28_2u_servers': {
        const m = port.match(/^(\d+)\/1$/);
        if (m) { const sl = parseInt(m[1]); if (sl >= 1 && sl <= 24) return (sl - 1) * 2 + 1; }
        break;
      }
      case 'chassis_sw1n': {
        // Format SW/1/N → U = N
        const m = port.match(/^\d+\/1\/(\d+)$/);
        if (m) return parseInt(m[1]);
        break;
      }
    }
    return null;
  }

  // ── Simulation de règle dans le form ─────────────────────────
  function updateRuleSimulation(tid) {
    const ct = document.getElementById('ruleCablingType').value;
    const sim = document.getElementById('ruleSimulation');
    const racks = racksByType[tid] || [];
    if (!ct || ct === 'wip' || racks.length === 0) {
      sim.textContent = ct === 'wip' ? '🔧 Sera sauvé comme WIP' : '← choisissez un cabling_type pour simuler';
      document.getElementById('btnSaveValidate').disabled = (ct === 'wip' || !ct);
      return;
    }

    const rack = racks[0];
    const examples = rack.servers.slice(0, 6).map(s => {
      const u = computeU(s.port, ct);
      return `${s.port} → U${u ?? '?'}`;
    });

    const allOk = rack.servers.every(s => computeU(s.port, ct) !== null);
    sim.innerHTML = examples.join(' &nbsp;|&nbsp; ') +
      (rack.servers.length > 6 ? ' …' : '') +
      `<br><span style="color:${allOk ? '#4ade80' : '#f87171'};font-size:0.78rem">${allOk ? '✅ Tous les ports résolus' : '⚠️ Certains ports non résolus'}</span>`;

    document.getElementById('btnSaveValidate').disabled = false;

    // Mettre à jour le preview si visible
    if (document.querySelector('.rack-sample.active')) {
      showRackPreview(rack, tid);
    }
  }

  // ── Obtenir le mapping existant pour un type ─────────────────
  function getMappingForType(tid) {
    return allMappings.find(m => (m.racktypes || []).includes(tid)) || null;
  }

  // ── Tabs ─────────────────────────────────────────────────────
  function bindTabs() {
    document.querySelectorAll('.tabs .tab').forEach(tab => {
      tab.addEventListener('click', () => {
        document.querySelectorAll('.tabs .tab').forEach(t => t.classList.remove('active'));
        tab.classList.add('active');
        currentTab = tab.dataset.tab;
        currentTypeId = null;
        document.getElementById('detailPlaceholder').style.display = '';
        document.getElementById('detailContent').style.display = 'none';
        renderTypeList(document.getElementById('typeSearch').value);
      });
    });
  }

  function bindSearch() {
    document.getElementById('typeSearch').addEventListener('input', e => {
      renderTypeList(e.target.value.trim());
    });
  }

  // ── Boutons sauvegarder ───────────────────────────────────────
  function bindRuleForm() {
    document.getElementById('ruleCablingType').addEventListener('change', () => {
      if (currentTypeId) updateRuleSimulation(currentTypeId);
    });

    document.getElementById('btnSaveWip').addEventListener('click', () => saveRule('wip'));
    document.getElementById('btnSaveValidate').addEventListener('click', () => saveRule('validated'));
  }

  async function saveRule(mode) {
    if (!currentTypeId) return;
    const ct = document.getElementById('ruleCablingType').value || 'wip';
    const isWip = (mode === 'wip' || ct === 'wip');

    // Mettre à jour le mapping en mémoire
    let targetMapping = allMappings.find(m => m.cabling_type === ct);
    if (!targetMapping && !isWip) {
      toast('cabling_type inconnu dans le mapping', 'error');
      return;
    }

    if (isWip) {
      await setWipType(currentTypeId);
      typeStatus[currentTypeId] = 'wip';
    } else {
      // Ajouter le typeId dans la liste racktypes du cabling_type choisi
      if (!targetMapping.racktypes.includes(currentTypeId)) {
        targetMapping.racktypes.push(currentTypeId);
      }
      typeStatus[currentTypeId] = 'mapped';
    }

    // Sauvegarder le JSON via le serveur
    try {
      const payload = { mappings: allMappings };
      const r = await fetch('/api/save-mapping', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      if (!r.ok) throw new Error(await r.text());

      toast(isWip ? `TYPE_${currentTypeId} sauvé en WIP` : `TYPE_${currentTypeId} → ${ct} validé !`, 'success');

      if (!isWip) {
        // Relancer la régénération du dataset pour ce type
        regenDataset(currentTypeId);
      }

      buildTypeCounts();
      renderTypeList(document.getElementById('typeSearch').value);
    } catch (e) {
      toast('Erreur sauvegarde : ' + e.message, 'error');
    }
  }

  // ── Régénération dataset ─────────────────────────────────────
  function bindRegen() {
    document.getElementById('btnRegen').addEventListener('click', () => regenDataset(null));
    document.getElementById('btnRegenClose').addEventListener('click', () => {
      document.getElementById('regenModal').style.display = 'none';
    });
  }

  async function regenDataset(specificTypeId) {
    const modal = document.getElementById('regenModal');
    const status = document.getElementById('regenStatus');
    const log = document.getElementById('regenLog');
    const closeBtn = document.getElementById('btnRegenClose');

    modal.style.display = 'flex';
    status.textContent = specificTypeId
      ? `Régénération pour TYPE_${specificTypeId}…`
      : 'Régénération complète du dataset…';
    log.textContent = '';
    closeBtn.style.display = 'none';

    try {
      const r = await fetch('/api/regen-dataset', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ typeId: specificTypeId })
      });

      const text = await r.text();
      log.textContent = text;

      if (r.ok) {
        status.textContent = '✅ Régénération terminée';
        toast('Dataset régénéré !', 'success');
      } else {
        status.textContent = '❌ Erreur lors de la régénération';
      }
    } catch (e) {
      status.textContent = '❌ ' + e.message;
      log.textContent = e.toString();
    }
    closeBtn.style.display = '';
  }

  // ── Chatbot local ─────────────────────────────────────────────
  function bindChatbot() {
    const input = document.getElementById('chatInput');
    document.getElementById('chatSend').addEventListener('click', () => sendChat(input.value.trim()));
    input.addEventListener('keydown', e => { if (e.key === 'Enter') sendChat(input.value.trim()); });
  }

  function sendChat(text) {
    if (!text) return;
    const input = document.getElementById('chatInput');
    input.value = '';
    appendChatMsg('user', text);

    const racks = currentTypeId ? (racksByType[currentTypeId] || []) : [];
    const allPorts = racks.flatMap(r => r.servers.map(s => s.port));
    const response = localChatResponse(text, allPorts, currentTypeId);
    setTimeout(() => appendChatMsg('assistant', response), 150);
  }

  function localChatResponse(text, allPorts, tid) {
    const t = text.toLowerCase();
    const uniq = [...new Set(allPorts)];
    const detected = detectCablingRules(uniq);

    // Analyse des ports observés
    const portSummary = summarizePorts(uniq);

    if (t.includes('flat') || t.includes('numérique') || t.includes('numerique') || t.includes('direct')) {
      if (uniq.every(p => /^\d+$/.test(p))) return `✅ Les ports sont bien des entiers purs (${uniq.slice(0,3).join(', ')}…). **flat_48** est le bon choix. Cliquez "Utiliser" dans l'analyse ou sélectionnez-le dans le menu.`;
      if (uniq.every(p => /^1\/\d+$/.test(p))) return `✅ Les ports sont au format **1/N** (ex: ${uniq.slice(0,3).join(', ')}). **slash2_flat_48** est le bon choix.`;
      return `Les ports observés sont : ${uniq.slice(0,5).join(', ')}. ${portSummary}`;
    }

    if (t.includes('slot') || t.includes('mellanox') || t.includes('chassis')) {
      if (detected.length > 0) return `D'après les ports observés, la meilleure correspondance est **${detected[0].cabling_type}** (score: ${detected[0].score}%). ${detected[0].description}`;
      return `Je vois des ports de type ${portSummary}. Pouvez-vous préciser la plage de slots ?`;
    }

    if (t.includes('ethernet') || t.includes('arista') || t.includes('cisco')) {
      const ethRules = detected.filter(r => r.cabling_type.startsWith('eth'));
      if (ethRules.length > 0) return `Pour les ports Ethernet, le meilleur match est **${ethRules[0].cabling_type}** (score: ${ethRules[0].score}%). ${ethRules[0].description}`;
      return `Ports Ethernet observés : ${uniq.filter(p => /^Ethernet/.test(p)).slice(0,5).join(', ')}. Précisez la plage de slots (ex: 15-26).`;
    }

    if (t.includes('chassis') || t.includes('sw/1') || t.includes('switch') || /\d+\/1\/\d+/.test(text)) {
      const chassisPorts = allPorts.filter(p => /^\d+\/1\/\d+$/.test(p));
      if (chassisPorts.length > 0) {
        const subs = chassisPorts.map(p => parseInt(p.split('/')[2]));
        const maxSub = Math.max(...subs);
        return `✅ Format **chassis SW/1/N** détecté (ex: ${chassisPorts.slice(0,3).join(', ')}). U = 3ème partie du port. Max observé : U${maxSub}. Utilisez **chassis_sw1n**.`;
      }
    }

    if (t.includes('0.5') || t.includes('half') || t.includes('demi')) {
      return `Pour les serveurs 0.5U, utilisez **eth_slash3_7to30_96ports** (format Ethernet1/slot/sub, 96 ports). Les ports doivent ressembler à 1/7/1, 1/7/2, etc.`;
    }

    if (t.includes('2u') || t.includes('2 u')) {
      return `Pour les serveurs 2U, utilisez **slash2_1to28_2u_servers**. Chaque serveur occupe 2U, port format N/1 où N = numéro de slot (1-24).`;
    }

    if (t.includes('combien') || t.includes('nombre')) {
      return `TYPE_${tid} : ${(racksByType[tid]||[]).length} baies, ${uniq.length} ports distincts observés. ${portSummary}`;
    }

    // Réponse générique basée sur la détection
    if (detected.length > 0) {
      return `Analyse des ${uniq.length} ports observés :\n${detected.slice(0,2).map(r => `• **${r.cabling_type}** — ${r.description} (${r.score}%)`).join('\n')}\n\nSouhaitez-vous utiliser l'une de ces règles ?`;
    }

    return `Ports observés pour TYPE_${tid} : ${portSummary}\nJe n'ai pas trouvé de règle évidente. Pouvez-vous décrire le type de switch qui alimente ces baies, ou le nombre de serveurs par baie ?`;
  }

  function summarizePorts(ports) {
    if (ports.length === 0) return 'aucun port observé.';
    const sample = ports.slice(0, 5).join(', ');
    if (ports.every(p => /^\d+$/.test(p))) return `entiers purs (ex: ${sample})`;
    if (ports.every(p => /^1\/\d+$/.test(p))) return `format 1/N (ex: ${sample})`;
    if (ports.every(p => /^\d+\/\d+$/.test(p))) return `format slot/sub (ex: ${sample})`;
    if (ports.every(p => /^Ethernet\d+\/\d+$/.test(p))) return `format EthernetXX/Y (ex: ${sample})`;
    if (ports.every(p => /^(?:Ethernet)?1\/\d+\/\d+$/.test(p))) return `format Ethernet1/slot/sub (ex: ${sample})`;
    return `format mixte (ex: ${sample})`;
  }

  function appendChatMsg(role, text) {
    const div = document.createElement('div');
    div.className = `chat-msg ${role}`;
    div.innerHTML = text
      .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
      .replace(/`(.*?)`/g, '<code>$1</code>')
      .replace(/\n/g, '<br>');
    document.getElementById('chatMessages').appendChild(div);
    div.scrollIntoView({ behavior: 'smooth' });
  }

  // ── Toast ─────────────────────────────────────────────────────
  function toast(msg, type = '') {
    const el = document.getElementById('toast');
    el.textContent = msg;
    el.className = 'toast show ' + type;
    clearTimeout(el._t);
    el._t = setTimeout(() => { el.className = 'toast'; }, 3000);
  }

  // ── Start ─────────────────────────────────────────────────────
  document.addEventListener('DOMContentLoaded', init);

})();
