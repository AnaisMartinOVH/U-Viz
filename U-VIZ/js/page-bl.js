// ══ PAGE 4 : BON DE LIVRAISON ══

var blLineCount = 0;

function blGetDcById(id){ for(var i=0;i<datacentres.length;i++)if(datacentres[i].id===id)return datacentres[i]; return null; }

function blSetDc(dcId, dcName){
  document.getElementById("blDcSelect").value = dcId;
  var badge = document.getElementById("blDcBadge");
  if(dcId && dcName){
    badge.textContent = "✓ " + dcName;
    badge.style.color = "var(--accent)";
  } else {
    badge.textContent = "⚠ Non défini — charger un BL ou saisir un N°";
    badge.style.color = "var(--muted)";
  }
}

function blAddLine(prefill){
  blLineCount++;
  var id = "bl-line-" + blLineCount;
  var div = document.createElement("div");
  div.className = "bl-line";
  div.id = id;
  div.innerHTML =
    "<div class='bl-line-row'>"
    + "<div class='bl-field' style='flex:2'><label>Référence / modèle</label>"
    +   "<input class='bl-input' type='text' placeholder='Ex: SRV-1U-STD, R640...' value='"+(prefill&&prefill.model||"")+"' data-field='model'/>"
    + "</div>"
    + "<div class='bl-field' style='flex:1'><label>Qté</label>"
    +   "<input class='bl-input' type='number' min='1' max='999' value='"+(prefill&&prefill.qty||1)+"' data-field='qty'/>"
    + "</div>"
    + "<div class='bl-field' style='flex:1'><label>Format</label>"
    +   "<select class='bl-select' data-field='heightU'>"
    +     "<option value='1'"+((!prefill||prefill.heightU==1)?" selected":"")+"  >1U</option>"
    +     "<option value='2'"+(prefill&&prefill.heightU==2?" selected":"")+"  >2U</option>"
    +     "<option value='4'"+(prefill&&prefill.heightU==4?" selected":"")+"  >4U</option>"
    +   "</select>"
    + "</div>"
    + "<div class='bl-field' style='flex:1'><label>Puissance (W)</label>"
    +   "<input class='bl-input' type='number' min='0' value='"+(prefill&&prefill.powerW||400)+"' data-field='powerW'/>"
    + "</div>"
    + "<button class='bl-line-del' onclick='document.getElementById(\""+id+"\").remove()' title='Supprimer'>✕</button>"
    + "</div>";
  document.getElementById("blLines").appendChild(div);
}

function blGetLines(){
  var lines = [], divs = document.getElementById("blLines").querySelectorAll(".bl-line");
  for(var i=0;i<divs.length;i++){
    var d = divs[i];
    lines.push({
      model:   d.querySelector("[data-field=model]").value.trim()||("Serveur "+(i+1)),
      qty:     parseInt(d.querySelector("[data-field=qty]").value)||1,
      heightU: parseInt(d.querySelector("[data-field=heightU]").value)||1,
      powerW:  parseInt(d.querySelector("[data-field=powerW]").value)||400
    });
  }
  return lines;
}

function blGetFreeSlots(rack, heightU){
  var rt = rackTypePortMapping[rack.rackType];
  if(!rt) return [];
  var rows = buildURows(rack), slots = [];
  for(var u=1; u<=rt.capacityU-heightU+1; u++){
    if(heightU>1 && u%2===0) continue;
    var ok=true;
    for(var k=0;k<heightU;k++) if(rows[u-1+k].status!=="free"){ok=false;break;}
    if(ok) slots.push(u);
  }
  return slots;
}

function blScoreRack(rack, dc, strategy, ratio, rackTypeFilter){
  var rt = rackTypePortMapping[rack.rackType];
  if(!rt) return -1;
  if(rackTypeFilter && rack.rackType !== rackTypeFilter) return -1;
  var stats = getRackStats(rack);
  var occRate = stats.occupied / rt.capacityU;
  var freeRate = 1 - occRate;
  var pue = dc.pue || 1.5;
  var energyScore = Math.max(0, Math.min(1, (2.0-pue)/1.0));
  var r = ratio/100; // 0=équilibre pur, 1=proximité pure
  if(strategy==="proximity")  return freeRate * r + (1-occRate) * (1-r);
  if(strategy==="energy")     return energyScore * 0.6 + freeRate * 0.4;
  // balanced
  return freeRate * 0.5 + energyScore * 0.3 + (1-r) * 0.2;
}

function blCompute(){
  var dcId = document.getElementById("blDcSelect").value;
  var dc = blGetDcById(dcId);
  if(!dc){ alert("Sélectionnez d'abord un datacentre de destination."); return; }

  var lines = blGetLines();
  if(!lines.length){ alert("Ajoutez au moins une ligne au BL."); return; }

  var strategy = document.getElementById("blStrategy").value;
  var ratio = parseInt(document.getElementById("blRatioSlider").value)||80;
  var rackTypeFilter = document.getElementById("blRackTypeFilter").value;
  var blNum = document.getElementById("blNumber").value.trim()||"BL";
  var blDate = document.getElementById("blDate").value;

  // Construire le plan : pour chaque serveur, trouver la meilleure baie+U
  // On travaille avec un snapshot des U libres (simulation)
  var racks = dc.racks;
  var freeMap = {}; // rackId -> [uStart libres simulés]
  for(var i=0;i<racks.length;i++){
    freeMap[racks[i].id] = {};
    var slots1 = blGetFreeSlots(racks[i], 1);
    var slots2 = blGetFreeSlots(racks[i], 2);
    var slots4 = blGetFreeSlots(racks[i], 4);
    freeMap[racks[i].id][1] = slots1.slice();
    freeMap[racks[i].id][2] = slots2.slice();
    freeMap[racks[i].id][4] = slots4.slice();
  }

  var plan = []; // {model, uStart, rackId, rackName, heightU}
  var usedU = {}; // rackId -> Set of used U (simulation)
  for(var i=0;i<racks.length;i++) usedU[racks[i].id] = [];

  function isUFreeSimulated(rackId, u, heightU){
    var used = usedU[rackId];
    for(var k=0;k<heightU;k++) if(used.indexOf(u+k)!==-1) return false;
    return true;
  }
  function markUsed(rackId, u, heightU){
    for(var k=0;k<heightU;k++) usedU[rackId].push(u+k);
  }

  var totalServers = 0;
  var racksUsed = {};
  var unplaced = [];

  for(var li=0;li<lines.length;li++){
    var line = lines[li];
    for(var q=0;q<line.qty;q++){
      totalServers++;
      // Scorer les racks et trier
      var scored = [];
      for(var ri=0;ri<racks.length;ri++){
        var rack = racks[ri];
        var score = blScoreRack(rack, dc, strategy, ratio, rackTypeFilter);
        if(score < 0) continue;
        scored.push({rack:rack, score:score});
      }
      scored.sort(function(a,b){return b.score-a.score;});

      var placed = false;
      for(var si=0;si<scored.length;si++){
        var rack = scored[si].rack;
        var rt = rackTypePortMapping[rack.rackType];
        if(!rt) continue;
        var rows = buildURows(rack);
        // Chercher le premier U libre (tenant compte simulation)
        for(var u=1; u<=rt.capacityU-line.heightU+1; u++){
          if(line.heightU>1 && u%2===0) continue;
          if(!isUFreeSimulated(rack.id, u, line.heightU)){continue;}
          // Vérifier que dans le rack réel ces U sont libres
          var reallyFree = true;
          for(var k=0;k<line.heightU;k++) if(rows[u-1+k].status!=="free"){reallyFree=false;break;}
          if(!reallyFree) continue;
          // Placer
          plan.push({model:line.model, heightU:line.heightU, powerW:line.powerW, uStart:u, rackId:rack.id, rackName:rack.name, rackType:rack.rackType, port:rt.mapPortByU(u)});
          markUsed(rack.id, u, line.heightU);
          racksUsed[rack.id] = rack.name;
          placed = true;
          break;
        }
        if(placed) break;
      }
      if(!placed) unplaced.push(line.model);
    }
  }

  blRenderPlan(plan, unplaced, dc, blNum, blDate, totalServers, racksUsed);
}

function blRenderPlan(plan, unplaced, dc, blNum, blDate, totalServers, racksUsed){
  var planList = document.getElementById("blPlanList");
  var title = document.getElementById("blResultsTitle");
  var summary = document.getElementById("blSummary");
  var actionsBar = document.getElementById("blActionsBar");
  planList.innerHTML = "";

  if(plan.length===0 && unplaced.length>0){
    title.textContent = "Aucun emplacement disponible dans " + dc.name;
    title.style.color = "var(--occupied)";
    summary.style.display = "none"; actionsBar.style.display = "none";
    return;
  }

  title.textContent = blNum + (blDate?" — "+blDate:"") + " → " + dc.name;
  title.style.color = "var(--text)";

  // Stats
  var nRacks = Object.keys(racksUsed).length;
  var fills = {};
  for(var i=0;i<plan.length;i++) fills[plan[i].rackId]=(fills[plan[i].rackId]||0)+plan[i].heightU;
  var avgFill = plan.length>0 ? Math.round(plan.reduce(function(s,p){return s+p.heightU;},0)/plan.length) : 0;

  summary.style.display = "";
  document.getElementById("blStatServers").textContent = plan.length + " serveur(s) placé(s)";
  document.getElementById("blStatRacks").textContent = nRacks + " baie(s) utilisée(s)";
  document.getElementById("blStatMoves").textContent = unplaced.length + " non placé(s)";
  document.getElementById("blStatFill").textContent = "BL: " + blNum;
  actionsBar.style.display = "";

  // Grouper par rack
  var byRack = {};
  for(var i=0;i<plan.length;i++){
    var p = plan[i];
    if(!byRack[p.rackId]) byRack[p.rackId] = {rackName:p.rackName, rackType:p.rackType, items:[]};
    byRack[p.rackId].items.push(p);
  }

  for(var rackId in byRack){
    var group = byRack[rackId];
    group.items.sort(function(a,b){return a.uStart-b.uStart;});
    var rt = rackTypePortMapping[group.rackType];
    var rtLabel = rt?rt.label:group.rackType;

    var card = document.createElement("div");
    card.className = "bl-rack-group";
    var rows = "";
    for(var i=0;i<group.items.length;i++){
      var it = group.items[i];
      rows += "<div class='bl-plan-row'>"
        + "<span class='bl-plan-u'>U"+String(it.uStart).padStart(2,"0")+(it.heightU>1?"–U"+String(it.uStart+it.heightU-1).padStart(2,"0"):"")+"</span>"
        + "<span class='bl-plan-model'>"+it.model+"</span>"
        + "<span class='bl-plan-port'>"+it.port+"</span>"
        + "<span class='bl-plan-hu'>"+it.heightU+"U</span>"
        + "</div>";
    }
    card.innerHTML = "<div class='bl-rack-group-title'>"
      + "<span class='bl-rack-name'>"+group.rackName+"</span>"
      + "<span class='bl-rack-type'>"+rtLabel+"</span>"
      + "<span class='bl-rack-count'>"+group.items.length+" serveur(s)</span>"
      + "</div>"
      + "<div class='bl-plan-header'><span>U</span><span>Modèle</span><span>Port</span><span>Fmt</span></div>"
      + rows;
    planList.appendChild(card);
  }

  if(unplaced.length>0){
    var warn = document.createElement("div");
    warn.className = "bl-unplaced";
    warn.innerHTML = "⚠ Non placés ("+unplaced.length+") : "+unplaced.join(", ");
    planList.appendChild(warn);
  }

  // Stocker le plan pour les actions confirm/print
  document.getElementById("blConfirmAll")._plan = plan;
  document.getElementById("blConfirmAll")._dc = dc;
  document.getElementById("blConfirmAll")._blNum = blNum;
}

function blConfirmAll(plan, dc, blNum){
  if(!plan||!plan.length) return;
  for(var i=0;i<plan.length;i++){
    var p = plan[i];
    for(var j=0;j<dc.racks.length;j++){
      if(dc.racks[j].id===p.rackId){
        dc.racks[j].reserved = dc.racks[j].reserved||[];
        for(var k=0;k<p.heightU;k++){
          dc.racks[j].reserved.push({u:p.uStart+k, label:blNum+" — "+p.model, servers:[]});
        }
        break;
      }
    }
  }
  renderExplore();
  alert("✓ "+plan.length+" emplacement(s) réservé(s) dans les baies.");
}

function blPrintLabels(plan, blNum){
  if(!plan||!plan.length) return;
  var html = "<style>@media print{body{font-family:monospace;font-size:11px;}}.lbl{border:1px solid #000;padding:8px;margin:4px;display:inline-block;width:200px;vertical-align:top;}</style>";
  html += "<h3>Étiquettes — "+blNum+"</h3>";
  for(var i=0;i<plan.length;i++){
    var p=plan[i];
    html+="<div class='lbl'><b>"+p.rackName+"</b><br>U"+String(p.uStart).padStart(2,"0")+(p.heightU>1?"–U"+String(p.uStart+p.heightU-1).padStart(2,"0"):"")+"<br>"+p.model+"<br>Port: "+p.port+"</div>";
  }
  document.getElementById("blPrintModalTitle").textContent = "Étiquettes — "+blNum;
  document.getElementById("blPrintModalSub").textContent = plan.length+" étiquettes";
  document.getElementById("blPrintPreview").innerHTML = html;
  document.getElementById("blPrintModal").classList.add("open");
}

function blPrintRacking(plan, blNum, dc){
  if(!plan||!plan.length) return;
  var byRack = {};
  for(var i=0;i<plan.length;i++){var p=plan[i];if(!byRack[p.rackId])byRack[p.rackId]={name:p.rackName,items:[]};byRack[p.rackId].items.push(p);}
  var html = "<style>@media print{body{font-family:sans-serif;font-size:11px;}}table{border-collapse:collapse;width:100%;margin-bottom:1rem;}td,th{border:1px solid #ccc;padding:4px 8px;}</style>";
  html += "<h2>Fiche racking — "+blNum+(dc?" — "+dc.name:"")+"</h2>";
  for(var rid in byRack){
    var g=byRack[rid];
    g.items.sort(function(a,b){return a.uStart-b.uStart;});
    html+="<h3>Baie "+g.name+"</h3><table><tr><th>U</th><th>Modèle</th><th>Port</th><th>Format</th></tr>";
    for(var i=0;i<g.items.length;i++){var p=g.items[i];html+="<tr><td>U"+String(p.uStart).padStart(2,"0")+(p.heightU>1?"–"+String(p.uStart+p.heightU-1).padStart(2,"0"):"")+"</td><td>"+p.model+"</td><td>"+p.port+"</td><td>"+p.heightU+"U</td></tr>";}
    html+="</table>";
  }
  document.getElementById("blPrintModalTitle").textContent = "Fiche racking — "+blNum;
  document.getElementById("blPrintModalSub").textContent = plan.length+" serveurs / "+Object.keys(byRack).length+" baies";
  document.getElementById("blPrintPreview").innerHTML = html;
  document.getElementById("blPrintModal").classList.add("open");
}

function blLoadSample(bl){
  document.getElementById("blNumber").value = bl.number||"";
  document.getElementById("blDate").value = bl.date||"";
  blSetDc(bl.dcId||"", bl.dcName||"");
  document.getElementById("blLines").innerHTML = "";
  blLineCount = 0;
  for(var i=0;i<(bl.lines||[]).length;i++) blAddLine(bl.lines[i]);
}

function blPopulateRackTypeFilter(dc){
  var sel = document.getElementById("blRackTypeFilter");
  sel.innerHTML = "<option value=''>— Tous types de baies —</option>";
  if(!dc) return;
  var seen = {};
  for(var i=0;i<dc.racks.length;i++){
    var t=dc.racks[i].rackType;
    if(!seen[t]){seen[t]=1;var o=document.createElement("option");o.value=t;var rt=rackTypePortMapping[t];o.textContent=rt?rt.label:t;sel.appendChild(o);}
  }
}

function initPageBL(){
  // Bouton ajouter ligne
  document.getElementById("blAddLine").addEventListener("click",function(){blAddLine(null);});

  // Ratio slider
  var slider = document.getElementById("blRatioSlider");
  slider.addEventListener("input",function(){
    document.getElementById("blRatioLabel").textContent=this.value+" / "+(100-parseInt(this.value));
  });

  // Calcul
  document.getElementById("blCompute").addEventListener("click", blCompute);

  // Reset
  document.getElementById("blReset").addEventListener("click",function(){
    document.getElementById("blNumber").value="";
    document.getElementById("blDate").value="";
    blSetDc("","");
    document.getElementById("blLines").innerHTML=""; blLineCount=0;
    document.getElementById("blPlanList").innerHTML="";
    document.getElementById("blResultsTitle").textContent="Renseignez le BL puis calculez le plan";
    document.getElementById("blResultsTitle").style.color="var(--muted)";
    document.getElementById("blSummary").style.display="none";
    document.getElementById("blActionsBar").style.display="none";
  });

  // Confirm all
  document.getElementById("blConfirmAll").addEventListener("click",function(){
    blConfirmAll(this._plan, this._dc, this._blNum);
  });

  // Print buttons
  document.getElementById("blPrintLabels").addEventListener("click",function(){
    var btn=document.getElementById("blConfirmAll");
    blPrintLabels(btn._plan, btn._blNum);
  });
  document.getElementById("blPrintRacking").addEventListener("click",function(){
    var btn=document.getElementById("blConfirmAll");
    blPrintRacking(btn._plan, btn._blNum, btn._dc);
  });

  // Fermer modal print
  document.getElementById("blPrintCancel").addEventListener("click",function(){
    document.getElementById("blPrintModal").classList.remove("open");
  });
  document.getElementById("blPrintModal").addEventListener("click",function(e){
    if(e.target===this) this.classList.remove("open");
  });

  // Peupler le select de BLs de démo
  var presetSel = document.getElementById("blPresetSelect");
  var presetDesc = document.getElementById("blPresetDesc");
  for(var i=0;i<sampleBonsDeLivraison.length;i++){
    var bl = sampleBonsDeLivraison[i];
    var opt = document.createElement("option");
    opt.value = i;
    opt.textContent = bl.number + (bl.date?" — "+bl.date:"") + (bl.dcName?" → "+bl.dcName:"");
    presetSel.appendChild(opt);
  }
  presetSel.addEventListener("change",function(){
    var idx=parseInt(this.value);
    if(isNaN(idx)||idx<0) { presetDesc.textContent=""; return; }
    var bl=sampleBonsDeLivraison[idx];
    var lines=bl.lines||[];
    presetDesc.textContent = (bl.dcName||"")+" — "+lines.length+" ligne(s), "
      +lines.reduce(function(s,l){return s+(l.qty||1);},0)+" serveur(s)";
  });
  document.getElementById("blPresetLoad").addEventListener("click",function(){
    var idx=parseInt(presetSel.value);
    if(isNaN(idx)||idx<0){return;}
    var bl=sampleBonsDeLivraison[idx];
    blLoadSample(bl);
    var dc=blGetDcById(bl.dcId);
    blPopulateRackTypeFilter(dc);
    presetDesc.textContent="";
    presetSel.value="";
  });

  // Auto-charger si N° BL saisi correspond à un échantillon
  document.getElementById("blNumber").addEventListener("change",function(){
    var v=this.value.trim(); if(!v) return;
    for(var i=0;i<sampleBonsDeLivraison.length;i++){
      if(sampleBonsDeLivraison[i].number===v){
        blLoadSample(sampleBonsDeLivraison[i]);
        blPopulateRackTypeFilter(blGetDcById(sampleBonsDeLivraison[i].dcId));
        return;
      }
    }
  });
}
