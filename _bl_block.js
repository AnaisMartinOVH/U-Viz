
// ══ PAGE 4 : BON DE LIVRAISON ══

// --- État BL ---
var blCurrentDcId = "";
var blPlanResult = [];   // [{server, rackId, uStart, heightU}]

// --- Init BL ---
function initBL(){
  // Peupler le select des BL de test
  var sel=document.getElementById("blPresetSelect");
  if(!sel) return;
  sel.innerHTML="<option value=''>— Choisir un BL de test —</option>";
  for(var i=0;i<sampleBonsDeLivraison.length;i++){
    var bl=sampleBonsDeLivraison[i];
    var o=document.createElement("option");o.value=i;o.textContent=bl.numero+" — "+bl.description;
    sel.appendChild(o);
  }
  // Peupler le filtre type de baie
  var rtSel=document.getElementById("blRackTypeFilter");
  if(rtSel){
    rtSel.innerHTML="<option value=''>— Tous types de baies —</option>";
    var seen={};
    for(var k in rackTypePortMapping){
      if(!seen[k]){seen[k]=1;var o2=document.createElement("option");o2.value=k;o2.textContent=rackTypePortMapping[k].label||k;rtSel.appendChild(o2);}
    }
  }
}

// --- Chargement preset ---
document.getElementById("blPresetLoad").addEventListener("click",function(){
  var sel=document.getElementById("blPresetSelect");
  var idx=parseInt(sel.value);
  if(isNaN(idx)||idx<0||idx>=sampleBonsDeLivraison.length) return;
  var bl=sampleBonsDeLivraison[idx];
  document.getElementById("blNumber").value=bl.numero||"";
  document.getElementById("blDate").value=bl.date||"";
  blCurrentDcId=bl.dcId||"";
  blRefreshDcBadge();
  blRenderLines(bl.lignes||[]);
  document.getElementById("blPresetDesc").textContent=bl.description||"";
});

function blRefreshDcBadge(){
  var badge=document.getElementById("blDcBadge");
  var hidden=document.getElementById("blDcSelect");
  if(blCurrentDcId){
    var dc=getDC(blCurrentDcId);
    badge.textContent=dc?(dc.name+" — "+dc.location):"DC inconnu ("+blCurrentDcId+")";
    badge.style.color="var(--text)";
    if(hidden)hidden.value=blCurrentDcId;
  } else {
    badge.textContent="⚠ Non défini — charger un BL ou saisir un N°";
    badge.style.color="var(--muted)";
    if(hidden)hidden.value="";
  }
}

// --- Lignes BL ---
var blLinesData = [];  // [{model, qty, heightU}]

function blRenderLines(lines){
  blLinesData=lines?lines.slice():[];
  var container=document.getElementById("blLines");
  container.innerHTML="";
  for(var i=0;i<blLinesData.length;i++){(function(idx,line){
    var row=document.createElement("div");row.className="bl-line-row";
    row.innerHTML=
      "<span class='bl-line-num'>"+(idx+1)+"</span>"
      +"<div class='bl-line-fields'>"
        +"<input class='bl-input' placeholder='Modèle / référence' value='"+(line.model||"").replace(/'/g,"&#39;")+"' data-field='model'/>"
        +"<input class='bl-input bl-qty' type='number' min='1' placeholder='Qté' value='"+(line.qty||1)+"' data-field='qty'/>"
        +"<select class='bl-select bl-hu' data-field='heightU'>"
          +"<option value='1'"+(line.heightU==1?" selected":"")+" >1U</option>"
          +"<option value='2'"+(line.heightU==2?" selected":"")+" >2U</option>"
          +"<option value='4'"+(line.heightU==4?" selected":"")+" >4U</option>"
          +"<option value='0.5'"+(line.heightU==0.5?" selected":"")+" >0.5U</option>"
        +"</select>"
        +"<button class='bl-btn-rm' title='Supprimer'>✕</button>"
      +"</div>";
    row.querySelector(".bl-btn-rm").addEventListener("click",function(){blLinesData.splice(idx,1);blRenderLines(blLinesData);});
    row.querySelectorAll("[data-field]").forEach(function(inp){
      inp.addEventListener("input",function(){
        var f=inp.dataset.field, v=inp.value;
        blLinesData[idx][f]=(f==="qty"||f==="heightU")?parseFloat(v)||1:v;
      });
    });
    container.appendChild(row);
  })(i,blLinesData[i]);}
}

document.getElementById("blAddLine").addEventListener("click",function(){
  blLinesData.push({model:"",qty:1,heightU:1});
  blRenderLines(blLinesData);
});

// --- Calcul plan de racking ---
document.getElementById("blCompute").addEventListener("click",function(){
  if(!blCurrentDcId){alert("Aucun datacentre de destination défini.");return;}
  var dc=getDC(blCurrentDcId);
  if(!dc){alert("Datacentre introuvable.");return;}
  var strategy=document.getElementById("blStrategy").value;
  var ratio=parseInt(document.getElementById("blRatioSlider").value)/100;
  var rackTypeFilter=document.getElementById("blRackTypeFilter").value;

  // Construire la liste des serveurs à placer
  var toPlace=[];
  for(var i=0;i<blLinesData.length;i++){
    var line=blLinesData[i];
    var qty=Math.max(1,parseInt(line.qty)||1);
    var hu=parseFloat(line.heightU)||1;
    var blNum=document.getElementById("blNumber").value||"BL";
    for(var q=0;q<qty;q++){
      toPlace.push({model:line.model||("Srv-"+(i+1)),heightU:hu,lineIdx:i,seqInLine:q,blRef:blNum});
    }
  }
  if(toPlace.length===0){alert("Aucune ligne dans le BL.");return;}

  // Scorer les baies
  var racks=dc.racks.slice();
  if(rackTypeFilter) racks=racks.filter(function(r){return r.rackType===rackTypeFilter;});

  function scoreRack(rack,strategy,ratio){
    var rt=rackTypePortMapping[rack.rackType];
    if(!rt) return -1;
    var rows=buildURows(rack);
    var free=0; for(var u=0;u<rows.length;u++)if(rows[u].status==="free")free++;
    if(free===0) return -1;
    var fillRate=1-(free/rt.capacityU);
    if(strategy==="proximity") return fillRate*ratio+(Math.random()*0.01);
    if(strategy==="energy"){ var pue=dc.pue||1.5; return (2-pue)*0.5+(1-fillRate)*0.5;}
    return (1-fillRate)*ratio+Math.random()*(1-ratio);
  }

  // Simuler le placement
  var plan=[];
  var rackStates={};
  // Copie des états de baies (blocked/reserved/occupied)
  for(var ri=0;ri<racks.length;ri++){
    rackStates[racks[ri].id]=buildURows(racks[ri]).map(function(r){return {status:r.status};});
  }

  function findSlotInRack(rack, heightU){
    var rt=rackTypePortMapping[rack.rackType]; if(!rt) return -1;
    var rows=rackStates[rack.id];
    var hu=heightU<1?1:Math.ceil(heightU);
    for(var u=1;u<=rt.capacityU-hu+1;u++){
      if(hu>1&&u%2===0) continue;
      var ok=true;
      for(var k=0;k<hu;k++){if(rows[u-1+k]&&rows[u-1+k].status!=="free"){ok=false;break;}}
      if(ok) return u;
    }
    return -1;
  }
  function markSlot(rackId, uStart, heightU){
    var rows=rackStates[rackId]; if(!rows) return;
    var hu=heightU<1?1:Math.ceil(heightU);
    for(var k=0;k<hu;k++){if(rows[uStart-1+k])rows[uStart-1+k].status="reserved";}
  }

  var unplaced=[];
  for(var pi=0;pi<toPlace.length;pi++){
    var srv=toPlace[pi];
    var hu=srv.heightU<1?1:Math.ceil(srv.heightU);
    // Trier les baies selon la stratégie
    var sorted=racks.slice().sort(function(a,b){return scoreRack(b,strategy,ratio)-scoreRack(a,strategy,ratio);});
    var placed=false;
    for(var si=0;si<sorted.length;si++){
      var rack=sorted[si];
      var slot=findSlotInRack(rack,hu);
      if(slot>0){
        markSlot(rack.id,slot,hu);
        plan.push({server:srv,rackId:rack.id,rackName:rack.name,uStart:slot,heightU:hu});
        placed=true; break;
      }
    }
    if(!placed) unplaced.push(srv);
  }

  blPlanResult=plan;
  blRenderPlan(plan,unplaced,dc);
});

function blRenderPlan(plan, unplaced, dc){
  var title=document.getElementById("blResultsTitle");
  var summary=document.getElementById("blSummary");
  var actBar=document.getElementById("blActionsBar");
  var list=document.getElementById("blPlanList");
  list.innerHTML="";

  if(plan.length===0&&unplaced.length===0){title.textContent="Aucun serveur à placer.";title.style.color="var(--muted)";summary.style.display="none";actBar.style.display="none";return;}

  // Regrouper par baie
  var byRack={};
  for(var i=0;i<plan.length;i++){
    var p=plan[i];
    if(!byRack[p.rackId])byRack[p.rackId]={rackName:p.rackName,items:[]};
    byRack[p.rackId].items.push(p);
  }
  var rackIds=Object.keys(byRack);

  title.textContent="Plan de racking — "+plan.length+" serveur(s) placé(s) dans "+rackIds.length+" baie(s)";
  title.style.color="var(--text)";
  document.getElementById("blStatServers").textContent=plan.length+" serveurs";
  document.getElementById("blStatRacks").textContent=rackIds.length+" baies";
  document.getElementById("blStatMoves").textContent=(unplaced.length>0?unplaced.length+" non placés":"Tous placés");
  document.getElementById("blStatFill").textContent=dc.name;
  summary.style.display="flex";
  actBar.style.display="flex";

  // Rendu par baie
  for(var ri=0;ri<rackIds.length;ri++){
    var rackId=rackIds[ri];
    var rg=byRack[rackId];
    var rack=getRack(dc,rackId);
    var rt=rack?rackTypePortMapping[rack.rackType]:null;
    if(!rt)rt={capacityU:48,label:"?"};
    var div=document.createElement("div");div.className="bl-plan-rack";
    var itemsHtml="";
    for(var ii=0;ii<rg.items.length;ii++){
      var it=rg.items[ii];
      var port=rt.mapPortByU?rt.mapPortByU(it.uStart):"—";
      itemsHtml+="<div class='bl-plan-item'>"
        +"<span class='bl-pi-u'>U"+String(it.uStart).padStart(2,"0")+(it.heightU>1?"→U"+String(it.uStart+it.heightU-1).padStart(2,"0"):"")+"</span>"
        +"<span class='bl-pi-model'>"+it.server.model+"</span>"
        +"<span class='bl-pi-hu'>"+it.heightU+"U</span>"
        +"<span class='bl-pi-port'>"+port+"</span>"
        +"</div>";
    }
    div.innerHTML="<div class='bl-plan-rack-header'><b>"+rg.rackName+"</b> <span style='color:var(--muted);font-size:.72rem'>"+rt.label+" · "+rg.items.length+" serveur(s)</span></div>"
      +"<div class='bl-plan-items'>"+itemsHtml+"</div>";
    list.appendChild(div);
  }

  // Non placés
  if(unplaced.length>0){
    var warn=document.createElement("div");warn.className="bl-plan-unplaced";
    warn.innerHTML="<b style='color:#f87171'>⚠ "+unplaced.length+" serveur(s) non placés faute de place :</b> "
      +unplaced.map(function(s){return s.model+" ("+s.heightU+"U)";}).join(", ");
    list.appendChild(warn);
  }
}

// --- Tout réserver ---
document.getElementById("blConfirmAll").addEventListener("click",function(){
  if(!blCurrentDcId||blPlanResult.length===0) return;
  var dc=getDC(blCurrentDcId); if(!dc) return;
  var blNum=document.getElementById("blNumber").value||"BL";
  var blDate=document.getElementById("blDate").value||"";
  var label=blNum+(blDate?" ("+blDate+")":"");
  var placed=0;
  for(var i=0;i<blPlanResult.length;i++){
    var p=blPlanResult[i];
    var rack=getRack(dc,p.rackId); if(!rack) continue;
    // Vérifier que les U sont encore libres
    var rows=buildURows(rack);
    var ok=true;
    for(var k=0;k<p.heightU;k++){var u=p.uStart+k-1;if(rows[u]&&rows[u].status!=="free"){ok=false;break;}}
    if(ok){
      for(var k=0;k<p.heightU;k++)rack.reserved.push({u:p.uStart+k,label:label+" — "+p.server.model,servers:[]});
      placed++;
    }
  }
  alert(placed+" emplacement(s) réservé(s) dans le DC "+dc.name+". Allez dans Explorer pour vérifier.");
  blPlanResult=[];
  document.getElementById("blPlanList").innerHTML="<div style='color:var(--free);padding:.5rem'>✓ Réservations appliquées.</div>";
  document.getElementById("blActionsBar").style.display="none";
  document.getElementById("blSummary").style.display="none";
});

// --- Impression étiquettes ---
document.getElementById("blPrintLabels").addEventListener("click",function(){
  if(blPlanResult.length===0) return;
  var modal=document.getElementById("blPrintModal");
  document.getElementById("blPrintModalTitle").textContent="Étiquettes de racking";
  document.getElementById("blPrintModalSub").textContent=document.getElementById("blNumber").value||"";
  var preview=document.getElementById("blPrintPreview");
  preview.innerHTML="";
  for(var i=0;i<blPlanResult.length;i++){
    var p=blPlanResult[i];
    var tag=document.createElement("div");
    tag.className="print-label";
    tag.innerHTML="<div class='pl-rack'>"+p.rackName+"</div>"
      +"<div class='pl-u'>U"+String(p.uStart).padStart(2,"0")+(p.heightU>1?"–U"+String(p.uStart+p.heightU-1).padStart(2,"0"):"")+"</div>"
      +"<div class='pl-model'>"+p.server.model+"</div>"
      +"<div class='pl-bl'>"+(document.getElementById("blNumber").value||"")+"</div>";
    preview.appendChild(tag);
  }
  modal.classList.add("open");
});

// --- Impression fiche racking ---
document.getElementById("blPrintRacking").addEventListener("click",function(){
  if(blPlanResult.length===0) return;
  var modal=document.getElementById("blPrintModal");
  document.getElementById("blPrintModalTitle").textContent="Fiche de racking";
  document.getElementById("blPrintModalSub").textContent=(document.getElementById("blNumber").value||"")+" — "+getDC(blCurrentDcId).name;
  var preview=document.getElementById("blPrintPreview");
  preview.innerHTML="";
  var dc=getDC(blCurrentDcId); if(!dc) return;
  var byRack={};
  for(var i=0;i<blPlanResult.length;i++){var p=blPlanResult[i];if(!byRack[p.rackId])byRack[p.rackId]={name:p.rackName,items:[]};byRack[p.rackId].items.push(p);}
  var html="<table style='width:100%;border-collapse:collapse;font-size:.8rem'><thead><tr><th style='text-align:left;padding:.25rem .4rem;border-bottom:1px solid #1e2e58'>Baie</th><th>U</th><th>Modèle</th><th>Port</th></tr></thead><tbody>";
  for(var rackId in byRack){
    var rack=getRack(dc,rackId);
    var rt=rack?rackTypePortMapping[rack.rackType]:null;
    for(var ii=0;ii<byRack[rackId].items.length;ii++){
      var it=byRack[rackId].items[ii];
      var port=rt&&rt.mapPortByU?rt.mapPortByU(it.uStart):"—";
      html+="<tr><td style='padding:.2rem .4rem'>"+byRack[rackId].name+"</td><td>U"+String(it.uStart).padStart(2,"0")+"</td><td>"+it.server.model+"</td><td>"+port+"</td></tr>";
    }
  }
  html+="</tbody></table>";
  preview.innerHTML=html;
  modal.classList.add("open");
});

document.getElementById("blPrintCancel").addEventListener("click",function(){document.getElementById("blPrintModal").classList.remove("open");});
document.getElementById("blPrintModal").addEventListener("click",function(e){if(e.target===this)this.classList.remove("open");});

// --- Reset BL ---
document.getElementById("blReset").addEventListener("click",function(){
  document.getElementById("blNumber").value="";
  document.getElementById("blDate").value="";
  blCurrentDcId=""; blRefreshDcBadge();
  blLinesData=[]; blRenderLines([]);
  blPlanResult=[];
  document.getElementById("blPlanList").innerHTML="";
  document.getElementById("blResultsTitle").textContent="Renseignez le BL puis calculez le plan";
  document.getElementById("blResultsTitle").style.color="var(--muted)";
  document.getElementById("blSummary").style.display="none";
  document.getElementById("blActionsBar").style.display="none";
  document.getElementById("blPresetSelect").value="";
  document.getElementById("blPresetDesc").textContent="";
});

// --- Slider ratio ---
document.getElementById("blRatioSlider").addEventListener("input",function(){
  var v=parseInt(this.value);
  document.getElementById("blRatioLabel").textContent=v+" / "+(100-v);
});

// Init
initBL();

