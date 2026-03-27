// ══ PAGE 2 : EXPLORER ══
var explDcSelect={innerHTML:"",value:"",appendChild:function(){},disabled:false};
var explRackSelect={innerHTML:"",value:"",appendChild:function(){},disabled:false};
var explRackGrid=document.getElementById("explRackGrid");
var explRackTitle=document.getElementById("explRackTitle");
var explRackMeta=document.getElementById("explRackMeta");
var explRackStats=document.getElementById("explRackStats");
var explRackVisualizer=document.getElementById("explRackVisualizer");
var explFilterFamily=document.getElementById("explFilterFamily");
var explFilterSlotU=document.getElementById("explFilterSlotU");
var explFilterUnmapped=document.getElementById("explFilterUnmapped");
var explFilterCount=document.getElementById("explFilterCount");

function getRackFamily(rackType){
  if(!rackType)return"UNKNOWN";
  // Utiliser le type résolu pour avoir la vraie capacité (ex: TYPE_96U_1773 = vrai 48U)
  var rt=resolveRackType(rackType);
  if(rt&&rt.capacityU){return String(rt.capacityU)+"U";}
  var m=rackType.match(/^TYPE_(\d+)U_/);
  if(m)return m[1]+"U";
  if(rackType.indexOf("UNKNOWN")!==-1)return"UNKNOWN";
  return"UNKNOWN";
}
function getRackSlotU(rack){
  var rt=resolveRackType(rack.rackType);
  if(!rt)return null;
  if(rt.halfUSlots)return"0.5";
  var srvH=rt.serverHeightU||1;
  return String(srvH);
}
function filterExplRacks(racks){
  var fam=explFilterFamily?explFilterFamily.value:"";
  var slotU=explFilterSlotU?explFilterSlotU.value:"";
  var unmappedOnly=explFilterUnmapped?explFilterUnmapped.checked:false;
  return racks.filter(function(rack){
    if(unmappedOnly&&!rack.unmapped)return false;
    if(fam==="UNKNOWN"&&!rack.unmapped)return false;
    if(fam&&fam!=="UNKNOWN"&&getRackFamily(rack.rackType)!==fam)return false;
    if(slotU&&getRackSlotU(rack)!==slotU)return false;
    return true;
  });
}

var explFilterReset=document.getElementById("explFilterReset");
var explFilterBanner=document.getElementById("explFilterBanner");
var explFilterBannerText=document.getElementById("explFilterBannerText");

function updateExplFilterUI(){
  var fam=explFilterFamily?explFilterFamily.value:"";
  var slotU=explFilterSlotU?explFilterSlotU.value:"";
  var unmapped=explFilterUnmapped?explFilterUnmapped.checked:false;
  var active=fam||slotU||unmapped;
  // Bouton reset
  if(explFilterReset)explFilterReset.style.display=active?"":"none";
  // Surbrillance des selects actifs
  if(explFilterFamily){if(fam)explFilterFamily.classList.add("is-filtered");else explFilterFamily.classList.remove("is-filtered");}
  if(explFilterSlotU){if(slotU)explFilterSlotU.classList.add("is-filtered");else explFilterSlotU.classList.remove("is-filtered");}
  if(explFilterUnmapped&&explFilterUnmapped.parentElement){if(unmapped)explFilterUnmapped.parentElement.classList.add("is-filtered");else explFilterUnmapped.parentElement.classList.remove("is-filtered");}
  // Bandeau
  if(explFilterBanner&&explFilterBannerText){
    if(active){
      var parts=[];
      if(fam)parts.push("Famille : "+fam);
      if(slotU)parts.push("Slot : "+slotU+"U");
      if(unmapped)parts.push("Non mappées seulement");
      explFilterBannerText.textContent="⚠\xA0Vue filtrée — "+parts.join(" · ");
      explFilterBanner.style.display="flex";
    } else {
      explFilterBanner.style.display="none";
    }
  }
}

if(explFilterFamily)explFilterFamily.addEventListener("change",function(){updateExplFilterUI();renderExplRacks();});
if(explFilterSlotU)explFilterSlotU.addEventListener("change",function(){updateExplFilterUI();renderExplRacks();});
if(explFilterUnmapped)explFilterUnmapped.addEventListener("change",function(){updateExplFilterUI();renderExplRacks();});
if(explFilterReset)explFilterReset.addEventListener("click",function(){
  if(explFilterFamily)explFilterFamily.value="";
  if(explFilterSlotU)explFilterSlotU.value="";
  if(explFilterUnmapped)explFilterUnmapped.checked=false;
  updateExplFilterUI();
  renderExplRacks();
});

function fillColor(pct){
  var t=Math.min(pct,100)/100,r,g,b;
  if(t<=0.6){var u=t/0.6;r=Math.round(34+u*(184-34));g=Math.round(197+u*(92-197));b=Math.round(94+u*(0-94));}
  else{var u=(t-0.6)/0.4;r=Math.round(184+u*(139-184));g=Math.round(92+u*(26-92));b=Math.round(0+u*(26-0));}
  return"rgb("+r+","+g+","+b+")";
}
function renderExplore(){
  var dcs=getFilteredDCs();
  // Si le DC sélectionné n'est plus dans le périmètre, le réinitialiser (renderExplRacks gère aussi ça)
  if(state.explDcId&&!dcs.some(function(d){return d.id===state.explDcId;})){
    state.explDcId="";
    state.explRackId="";
  }
  renderExplRacks();
}
// Map rackId -> dc pour retrouver le DC parent depuis n'importe quelle baie
var _explRackDcMap={};

function renderExplRacks(){
  var dcs=getFilteredDCs();
  explRackGrid.innerHTML="";
  _explRackDcMap={};

  // Collecter les racks : DC sélectionné (s'il est dans le périmètre filtré) ou tous les DCs filtrés
  var allRacks=[];
  var totalAll=0;
  // Vérifier que le DC sélectionné est bien dans le périmètre courant
  var dcIdInScope=state.explDcId&&dcs.some(function(d){return d.id===state.explDcId;});
  if(!dcIdInScope)state.explDcId="";
  if(state.explDcId){
    var dc=getDC(state.explDcId);
    if(dc){
      totalAll=dc.racks.length;
      for(var r=0;r<dc.racks.length;r++){allRacks.push({rack:dc.racks[r],dc:dc});}
    }
  } else {
    for(var d=0;d<dcs.length;d++){
      totalAll+=dcs[d].racks.length;
      for(var r=0;r<dcs[d].racks.length;r++){allRacks.push({rack:dcs[d].racks[r],dc:dcs[d]});}
    }
  }

  // Appliquer les filtres explore
  var filtered=allRacks.filter(function(item){return filterExplRacks([item.rack]).length>0;});
  if(explFilterCount)explFilterCount.textContent=filtered.length+" / "+totalAll+" baies";

  // Remettre à jour le rack sélectionné si hors périmètre
  if(!filtered.some(function(item){return item.rack.id===state.explRackId;})){
    state.explRackId=filtered[0]?filtered[0].rack.id:"";
  }

  // Grouper par DC si multi-DC
  var multiDc=!state.explDcId&&dcs.length>1;
  var currentDcId=null;

  for(var i=0;i<filtered.length;i++){
    var rack=filtered[i].rack, dc=filtered[i].dc;
    _explRackDcMap[rack.id]=dc;

    // En mode multi-DC : insérer un séparateur de DC
    if(multiDc&&dc.id!==currentDcId){
      currentDcId=dc.id;
      var sep=document.createElement("div");
      sep.className="expl-dc-separator";
      sep.textContent=dc.name||dc.id;
      explRackGrid.appendChild(sep);
    }

    var rt=resolveRackType(rack.rackType);
    if(!rt){rt={capacityU:48,label:"?",mapPortByU:function(u){return String(u);}};}
    var stats=getRackStats(rack),pct=Math.round(stats.occupied/rt.capacityU*100);
    var cls="rack-card"+(rack.id===state.explRackId?" active":"")+(rack.unmapped?" unmapped-card":"");
    var card=document.createElement("article");card.className=cls;
    var barColor=fillColor(pct);
    if(rack.unmapped){
      card.innerHTML="<h3>"+rack.name+"</h3><p style='color:#f59e0b;font-size:0.75rem'>⚠️ Non mappé</p><p>"+rack.servers.length+" serveurs</p><div class='rack-fill'><div class='rack-fill-bar' style='width:100%;background:#374151'></div></div>";
    } else {
      card.innerHTML="<h3>"+rack.name+"</h3><p>"+rt.label+"</p><p>Occ:"+stats.occupied+" Lib:"+stats.free+"</p><div class='rack-fill'><div class='rack-fill-bar' style='width:"+pct+"%;background:"+barColor+"'></div></div>";
    }
    (function(id){card.addEventListener("click",function(){state.explRackId=id;renderExplDetail();renderExplRacks();});})(rack.id);
    explRackGrid.appendChild(card);
  }
  renderExplDetail();
}
function renderExplDetail(){
  // Trouver le DC : depuis la map (mode cross-DC) ou depuis state.explDcId
  var dc=_explRackDcMap[state.explRackId]||getDC(state.explDcId);
  var rack=getRack(dc,state.explRackId);
  explRackStats.innerHTML="";explRackMeta.textContent="";
  if(!rack){explRackTitle.textContent="Selectionnez une baie";explRackVisualizer.innerHTML="";return;}
  var rt=resolveRackType(rack.rackType);
  if(!rt){rt={capacityU:48,label:"Type inconnu",mapPortByU:function(u){return String(u);}};}
  var stats=getRackStats(rack),pct=Math.round(stats.occupied/rt.capacityU*100);
  explRackTitle.textContent="Baie "+rack.name;
  explRackMeta.textContent=(dc.name||"")+" \u2022 "+rt.label;
  // Légende dynamique sidebar
  var explLegend=document.getElementById("explLegend");
  if(explLegend){
    var _seen={delivered:true,connected:true};
    for(var _xi=0;_xi<rack.servers.length;_xi++){var _xs=rack.servers[_xi].state;if(_xs)_seen[_xs]=true;}
    var _lh="<span class='sb-legend-group-label'>\u00c9tat serveur</span><div class='sb-legend-wrap'>";
    for(var _sk in _seen)_lh+="<span class='sb-legend-srv'><i style='width:.52rem;height:.52rem;border-radius:50%;display:inline-block;flex-shrink:0;background:"+stateColor(_sk)+"'></i>"+stateLabel(_sk)+"</span>";
    _lh+="</div>";
    explLegend.innerHTML=_lh;
  }
  explRackStats.innerHTML=
    "<span class='stat-chip'><i style='background:var(--occupied)'></i>"+stats.occupied+" occup\u00e9s</span>"
   +"<span class='stat-chip'><i style='background:var(--free)'></i>"+stats.free+" libres</span>"
   +(stats.blocked?"<span class='stat-chip'><i style='background:var(--blocked)'></i>"+stats.blocked+" bloqu\u00e9s</span>":"")
   +(stats.reserved?"<span class='stat-chip'><i style='background:var(--reserved)'></i>"+stats.reserved+" r\u00e9serv\u00e9s</span>":"")
   +"<span class='stat-chip pct'>Taux d\u2019occupation\u00a0<b>"+pct+"%</b></span>";
  var _rack=rack,_dc=dc;
  function doRefresh(){renderExplDetail();renderExplRacks();}
  renderRack(explRackVisualizer,_rack,[],null,function(u){toggleReserveU(_rack,_dc,u,doRefresh);});
}
// Les event listeners des selects supprimés sont remplacés par les inputs de la barre de filtre globale

