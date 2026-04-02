// ══ TABS ══
var tabs=document.querySelectorAll(".tab");
var pages={locate:document.getElementById("page-locate"),explore:document.getElementById("page-explore"),place:document.getElementById("page-place")};
function switchTab(name){
  for(var i=0;i<tabs.length;i++)tabs[i].classList.toggle("active",tabs[i].dataset.tab===name);
  for(var k in pages)pages[k].classList.toggle("active",k===name);
  if(name==="explore")renderExplore();
  if(name==="place")initPlaceDcOptions();
}
for(var _ti=0;_ti<tabs.length;_ti++){(function(t){t.addEventListener("click",function(){switchTab(t.dataset.tab);});})(tabs[_ti]);}

// ══ PAGE 1 : LOCALISER ══
var locateInput=document.getElementById("locateInput");
var acDiv=document.getElementById("autocomplete");
var locateClear=document.getElementById("locateClear");
var locateResult=document.getElementById("locateResult");
var serverCard=document.getElementById("serverCard");
var lrwTitle=document.getElementById("lrwTitle");
var lrwMeta=document.getElementById("lrwMeta");
var lrwChassisWrap=document.getElementById("lrwChassisWrap");
var acFocused=-1;

function getAllServers(){
  var list=[],dcs=getFilteredDCs();
  for(var d=0;d<dcs.length;d++)for(var r=0;r<dcs[d].racks.length;r++)for(var s=0;s<dcs[d].racks[r].servers.length;s++)
    list.push({srv:dcs[d].racks[r].servers[s],rack:dcs[d].racks[r],dc:dcs[d]});
  return list;
}
function renderAutocomplete(q){
  acDiv.innerHTML="";acFocused=-1;
  if(!q||q.length<2){acDiv.classList.remove("open");return;}
  var all=getAllServers(),matches=[],qu=q.toUpperCase();
  for(var i=0;i<all.length;i++)if(all[i].srv.name&&all[i].srv.name.toUpperCase().indexOf(qu)!==-1)matches.push(all[i]);
  if(matches.length===0){acDiv.classList.remove("open");return;}
  matches=matches.slice(0,8);
  for(var j=0;j<matches.length;j++){
    (function(m){
      var item=document.createElement("div");item.className="ac-item";
      var units=expandUnits(m.srv);
      item.innerHTML="<span class='ac-id'>"+m.srv.name+"</span><span class='ac-loc'>"+m.dc.name+" / "+m.rack.name+" / U"+units[0]+"</span><span class='ac-badge'>"+m.srv.heightU+"U</span>";
      item.addEventListener("click",function(){locateInput.value=m.srv.name;acDiv.classList.remove("open");showLocateResult(m);});
      acDiv.appendChild(item);
    })(matches[j]);
  }
  acDiv.classList.add("open");
}
locateInput.addEventListener("input",function(){renderAutocomplete(locateInput.value.trim());});
locateInput.addEventListener("keydown",function(e){
  var items=acDiv.querySelectorAll(".ac-item");
  if(e.key==="ArrowDown"){acFocused=Math.min(acFocused+1,items.length-1);for(var i=0;i<items.length;i++)items[i].classList.toggle("focused",i===acFocused);e.preventDefault();}
  else if(e.key==="ArrowUp"){acFocused=Math.max(acFocused-1,0);for(var i=0;i<items.length;i++)items[i].classList.toggle("focused",i===acFocused);e.preventDefault();}
  else if(e.key==="Enter"){
    if(acFocused>=0&&items[acFocused]){items[acFocused].click();}
    else{var q=locateInput.value.trim().toUpperCase(),found=null,all=getAllServers();for(var p=0;p<2&&!found;p++)for(var i=0;i<all.length;i++){var m=all[i];if(p===0?((m.srv.name||"").toUpperCase()===q):((m.srv.name||"").toUpperCase().indexOf(q)!==-1)){found=m;break;}}if(found){locateInput.value=found.srv.name;acDiv.classList.remove("open");showLocateResult(found);}}
  }
  else if(e.key==="Escape"){acDiv.classList.remove("open");}
});
locateClear.addEventListener("click",function(){locateInput.value="";acDiv.classList.remove("open");locateResult.classList.remove("visible");});
document.addEventListener("click",function(e){if(!e.target.closest(".search-wrap"))acDiv.classList.remove("open");});

function showLocateResult(m){
  var srv=m.srv,rack=m.rack,dc=m.dc;
  var rt=rackTypePortMapping[rack.rackType];
  if(!rt)rt={capacityU:48,label:"Type inconnu",mapPortByU:function(u){return String(u);}};
  var units=expandUnits(srv),stats=getRackStats(rack);
  var hist=((window.AppData && window.AppData.serverHistory) || {})[srv.id]||[];
  var histHtml="";
  if(hist.length===0)histHtml="<div class='tl-item'><span class='tl-date'>--</span><span class='tl-txt' style='color:var(--muted)'>Aucun historique</span></div>";
  else for(var h=0;h<hist.length;h++)histHtml+="<div class='tl-item'><div class='tl-dot'></div><span class='tl-date'>"+hist[h].d+"</span><span class='tl-txt'>"+hist[h].t+"</span></div>";
  var colNum=Math.ceil(units[0]/16),uInCol=((units[0]-1)%16)+1;
  serverCard.innerHTML=
    "<div class='sc-title'>"+srv.name+"</div>"
    +"<div class='sc-sub'>"+dc.name+" &bull; "+rack.name+"</div>"
    +"<div class='sc-section'><h4>Localisation</h4>"
      +"<div class='sc-row'><span class='k'>Datacentre</span><span class='v'>"+dc.name+"</span></div>"
      +"<div class='sc-row'><span class='k'>Lieu</span><span class='v'>"+(dc.location||"--")+"</span></div>"
      +"<div class='sc-row'><span class='k'>Baie</span><span class='v'>"+rack.name+"</span></div>"
      +"<div class='sc-row'><span class='k'>Type baie</span><span class='v'>"+rt.label+"</span></div>"
      +"<div class='sc-row'><span class='k'>Position</span><span class='v'>U"+units[0]+(units.length>1?" -> U"+units[units.length-1]:"")+"</span></div>"
      +"<div class='sc-row'><span class='k'>Colonne / ligne</span><span class='v'>Col "+colNum+" / pos "+uInCol+"</span></div>"
      +"<div class='sc-row'><span class='k'>Port cable</span><span class='v'>"+(srv.port||rt.mapPortByU(units[0]))+"</span></div>"
    +"</div>"
    +"<div class='sc-section'><h4>Equipement</h4>"
      +"<div class='sc-row'><span class='k'>Hauteur</span><span class='v'>"+srv.heightU+"U</span></div>"
      +"<div class='sc-row'><span class='k'>Statut</span><span class='v'><span class='sc-status active'>&#x25CF; Actif</span></span></div>"
    +"</div>"
    +"<div class='sc-section'><h4>Occupation de la baie</h4>"
      +"<div class='sc-row'><span class='k'>Occupes</span><span class='v'>"+stats.occupied+" U / "+rt.capacityU+"U</span></div>"
      +"<div class='sc-row'><span class='k'>Libres</span><span class='v'>"+stats.free+" U</span></div>"
    +"</div>"
    +"<div class='sc-section'><h4>Historique d'interventions</h4><div class='timeline'>"+histHtml+"</div></div>";
  lrwTitle.textContent=rack.name;
  lrwMeta.textContent=dc.name+" \u2022 "+rt.label;
  // Légende dynamique : statuts cellule + états machine présents dans la baie
  var legendEl=document.getElementById("lrwLegend");
  if(legendEl){
    var cellStatuses=[
      {cls:"dot occupied",label:"Occupé"},
      {cls:"dot free",label:"Libre"},
      {cls:"dot blocked",label:"Bloqué"},
      {cls:"dot reserved",label:"Réservé"}
    ];
    // Collecter les états machine présents
    var seenStates={delivered:true,connected:true};
    for(var _si=0;_si<rack.servers.length;_si++){var _st=rack.servers[_si].state;if(_st)seenStates[_st]=true;}
    var html="<span class='lrw-legend-group-label'>État U :</span>";
    for(var _ci=0;_ci<cellStatuses.length;_ci++)
      html+="<span class='lrw-legend-cell'><i class='"+cellStatuses[_ci].cls+"'></i>"+cellStatuses[_ci].label+"</span>";
    if(Object.keys(seenStates).length){
      html+="<span class='lrw-legend-sep'></span><span class='lrw-legend-group-label'>État serveur :</span>";
      for(var _k in seenStates)
        html+="<span class='lrw-legend-srv'><i style='width:.52rem;height:.52rem;border-radius:50%;display:inline-block;flex-shrink:0;background:"+stateColor(_k)+"'></i>"+stateLabel(_k)+"</span>";
    }
    legendEl.innerHTML=html;
  }
  renderRack(lrwChassisWrap,rack,units,null);
  locateResult.classList.add("visible");
  setTimeout(function(){var hl=lrwChassisWrap.querySelector(".u-cell.highlight");if(hl)hl.scrollIntoView({block:"center",behavior:"smooth"});},80);
}

