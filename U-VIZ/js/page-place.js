// ══ PAGE 3 : PLACER ══
var placeDcSelect=document.getElementById("placeDc");
var placeModel=document.getElementById("placeModel");
var placePower=document.getElementById("placePower");
var placeHeat=document.getElementById("placeHeat");
var placePriority=document.getElementById("placePriority");
var suggestionsList=document.getElementById("suggestionsList");
var placeResultsTitle=document.getElementById("placeResultsTitle");
var placeRefInput=document.getElementById("placeRefInput");
var placeRefAc=document.getElementById("placeRefAc");
var placeRefCard=document.getElementById("placeRefCard");
var placeRefSelect=document.getElementById("placeRefSelect");
var currentPlaceMode="manual";
var currentRefModel=null;
var placeRefAcFocused=-1;

function setPlaceMode(mode){
  currentPlaceMode=mode;
  document.getElementById("modeManual").classList.toggle("active",mode==="manual");
  document.getElementById("modeRef").classList.toggle("active",mode==="ref");
  document.getElementById("placeManualPanel").style.display=mode==="manual"?"":"none";
  document.getElementById("placeRefPanel").style.display=mode==="ref"?"":"none";
}
function getCatalogModel(id){for(var i=0;i<serverCatalog.length;i++)if(serverCatalog[i].id===id)return serverCatalog[i];return null;}
function renderRefCard(m){
  if(!m){placeRefCard.style.display="none";currentRefModel=null;return;}
  currentRefModel=m;
  var uCls="u"+m.heightU;
  var compatTags="";
  if(m.cooling==="watercooling")compatTags+="<span class='compat-tag'>Watercooling requis</span>";
  if(m.powerW>1500)compatTags+="<span class='compat-tag'>PDU haute puissance</span>";
  if(m.powerW<=350)compatTags+="<span class='compat-tag'>Basse consommation</span>";
  if(m.heightU===4)compatTags+="<span class='compat-tag'>Espace 4U requis</span>";
  if(m.heightU===2)compatTags+="<span class='compat-tag'>Format 2U</span>";
  placeRefCard.innerHTML=
    "<div style='font-weight:800;color:#fff;margin-bottom:.2rem'>"+m.label+"</div>"
    +"<div style='color:var(--muted);font-size:.7rem;margin-bottom:.4rem'>"+m.notes+"</div>"
    +"<div style='display:flex;gap:.5rem;flex-wrap:wrap;margin-bottom:.3rem'>"
      +"<span class='ref-badge "+uCls+"'>"+m.heightU+"U</span>"
      +"<span class='ref-badge' style='background:#0c1835;color:#94a3b8;border:1px solid #1e2e58'>"+m.powerW+" W</span>"
      +"<span class='ref-badge' style='background:#0c1835;color:#94a3b8;border:1px solid #1e2e58'>"+m.heatBTU+" BTU/h</span>"
    +"</div>"
    +"<div class='ref-compat'>"+compatTags+"</div>";
  placeRefCard.style.display="block";
  placeModel.value=String(m.heightU);placePower.value=String(m.powerW);placeHeat.value=String(m.heatBTU);
}
function renderPlaceRefAc(q){
  placeRefAc.innerHTML="";placeRefAcFocused=-1;
  if(!q||q.length<1){placeRefAc.classList.remove("open");return;}
  var qu=q.toLowerCase(),matches=[];
  for(var i=0;i<serverCatalog.length;i++){var m=serverCatalog[i];if(m.label.toLowerCase().indexOf(qu)!==-1||m.id.toLowerCase().indexOf(qu)!==-1)matches.push(m);}
  if(matches.length===0){placeRefAc.classList.remove("open");return;}
  for(var j=0;j<matches.length;j++){(function(m){
    var item=document.createElement("div");item.className="ac-item";
    item.innerHTML="<span class='ac-id'>"+m.label+"</span><span class='ac-loc'>"+m.notes+"</span><span class='ac-badge'>"+m.heightU+"U "+m.powerW+"W</span>";
    item.addEventListener("click",function(){placeRefInput.value=m.label;placeRefAc.classList.remove("open");renderRefCard(m);placeRefSelect.value=m.id;});
    placeRefAc.appendChild(item);
  })(matches[j]);}
  placeRefAc.classList.add("open");
}
placeRefInput.addEventListener("input",function(){renderPlaceRefAc(placeRefInput.value.trim());});
placeRefInput.addEventListener("keydown",function(e){
  var items=placeRefAc.querySelectorAll(".ac-item");
  if(e.key==="ArrowDown"){placeRefAcFocused=Math.min(placeRefAcFocused+1,items.length-1);for(var i=0;i<items.length;i++)items[i].classList.toggle("focused",i===placeRefAcFocused);e.preventDefault();}
  else if(e.key==="ArrowUp"){placeRefAcFocused=Math.max(placeRefAcFocused-1,0);for(var i=0;i<items.length;i++)items[i].classList.toggle("focused",i===placeRefAcFocused);e.preventDefault();}
  else if(e.key==="Enter"&&placeRefAcFocused>=0&&items[placeRefAcFocused]){items[placeRefAcFocused].click();}
  else if(e.key==="Escape"){placeRefAc.classList.remove("open");}
});
placeRefSelect.addEventListener("change",function(){var m=getCatalogModel(placeRefSelect.value);if(m){placeRefInput.value=m.label;renderRefCard(m);}});
document.addEventListener("click",function(e){if(!e.target.closest("#placeRefPanel"))placeRefAc.classList.remove("open");});

function initPlaceDcOptions(){
  var dcs=getFilteredDCs();
  placeDcSelect.innerHTML="<option value=''>-- Tous --</option>";
  for(var i=0;i<dcs.length;i++){var o=document.createElement("option");o.value=dcs[i].id;o.textContent=dcs[i].name;placeDcSelect.appendChild(o);}
  placeRefSelect.innerHTML="<option value=''>-- Selectionner --</option>";
  for(var j=0;j<serverCatalog.length;j++){var o2=document.createElement("option");o2.value=serverCatalog[j].id;o2.textContent=serverCatalog[j].label+" ("+serverCatalog[j].heightU+"U, "+serverCatalog[j].powerW+"W)";placeRefSelect.appendChild(o2);}
}
function findFreeSlots(rack,heightU){
  var rt=rackTypePortMapping[rack.rackType];
  if(!rt)return[];
  var rows=buildURows(rack),slots=[];
  for(var u=1;u<=rt.capacityU-heightU+1;u++){
    if(heightU>1&&u%2===0)continue;
    var ok=true;for(var k=0;k<heightU;k++)if(rows[u-1+k].status!=="free"){ok=false;break;}
    if(ok)slots.push(u);
  }
  return slots;
}
function scoreSuggestion(dc,rack,priority){
  var rt=rackTypePortMapping[rack.rackType];
  if(!rt)return{energy:0,cooling:0,compat:0,global:0};
  var stats=getRackStats(rack),occRate=stats.occupied/rt.capacityU;
  var pue=dc.pue||1.5;
  var energyScore=Math.max(0,Math.min(1,(2.0-pue)/1.0));
  var cStr=(dc.cooling||"").toLowerCase();var coolingType=(cStr.indexOf("water")!==-1||cStr.indexOf("eau")!==-1||cStr.indexOf("froide")!==-1||cStr.indexOf("free")!==-1)?0.9:0.5;
  var coolingScore=coolingType*0.6+(1-occRate)*0.4;
  var compatScore=(1-occRate)*0.7+0.3;
  var global;
  if(priority==="energy")global=energyScore*0.6+coolingScore*0.2+compatScore*0.2;
  else if(priority==="cooling")global=energyScore*0.2+coolingScore*0.6+compatScore*0.2;
  else if(priority==="proximity")global=compatScore*0.7+energyScore*0.15+coolingScore*0.15;
  else global=energyScore*0.35+coolingScore*0.35+compatScore*0.3;
  return{energy:energyScore,cooling:coolingScore,compat:compatScore,global:global};
}
document.getElementById("placeSearch").addEventListener("click",function(){
  if(currentPlaceMode==="ref"&&!currentRefModel){
    placeResultsTitle.textContent="Veuillez selectionner une reference de serveur";placeResultsTitle.style.color="var(--blocked)";suggestionsList.innerHTML="";return;
  }
  var heightU=parseInt(placeModel.value)||2,filterDc=placeDcSelect.value,priority=placePriority.value;
  var candidates=[],_dcs=getFilteredDCs();
  for(var d=0;d<_dcs.length;d++){
    var dc=_dcs[d];if(filterDc&&dc.id!==filterDc)continue;
    for(var r=0;r<dc.racks.length;r++){
      var rack=dc.racks[r],slots=findFreeSlots(rack,heightU);if(slots.length===0)continue;
      var scores=scoreSuggestion(dc,rack,priority);
      candidates.push({dc:dc,rack:rack,uStart:slots[0],heightU:heightU,slots:slots,scores:scores});
    }
  }
  candidates.sort(function(a,b){return b.scores.global-a.scores.global;});
  candidates=candidates.slice(0,6);
  suggestionsList.innerHTML="";
  if(candidates.length===0){
    placeResultsTitle.textContent="Aucun emplacement disponible";placeResultsTitle.style.color="var(--occupied)";
    suggestionsList.innerHTML="<div class='no-results'>Aucune baie ne peut accueillir un serveur "+heightU+"U.</div>";return;
  }
  var modelLabel=currentPlaceMode==="ref"&&currentRefModel?currentRefModel.label:heightU+"U generique";
  placeResultsTitle.textContent=candidates.length+" emplacement(s) pour "+modelLabel+" -- cliquez pour visualiser";
  placeResultsTitle.style.color="var(--text)";
  var ranks=["#1","#2","#3","4","5","6"],rankCls=["gold","silver","bronze","","",""];
  for(var i=0;i<candidates.length;i++){
    (function(c,rank,rankC,idx){
      var sc=c.scores,pct=function(v){return Math.round(v*100);};
      var div=document.createElement("div");div.className="suggestion-card"+(idx===0?" best":"");
      div.style.cursor="default";
      div.innerHTML=
        "<div class='sg-rank "+rankC+"'>"+rank+"</div>"
        +"<div>"
          +"<div class='sg-name'>"+c.rack.name+" -- U"+c.uStart+(c.heightU>1?"--U"+(c.uStart+c.heightU-1):"")+"</div>"
          +"<div class='sg-detail'>"+c.dc.name+" &bull; "+c.slots.length+" slot(s) &bull; PUE "+(c.dc.pue||"?")+" &bull; "+(c.dc.cooling||"")+"</div>"
        +"</div>"
        +"<div class='sg-actions'>"
          +"<div class='sg-scores'>"
            +"<div class='sg-score-bar'><span class='sbl'>Energie</span><div class='sg-bar'><div class='sg-bar-fill energy' style='width:"+pct(sc.energy)+"%'></div></div></div>"
            +"<div class='sg-score-bar'><span class='sbl'>Refroid.</span><div class='sg-bar'><div class='sg-bar-fill cooling' style='width:"+pct(sc.cooling)+"%'></div></div></div>"
            +"<div class='sg-score-bar'><span class='sbl'>Compat.</span><div class='sg-bar'><div class='sg-bar-fill compat' style='width:"+pct(sc.compat)+"%'></div></div></div>"
            +"<div class='sg-global'>"+pct(sc.global)+"%</div>"
          +"</div>"
          +"<button class='btn-reserve-sg'>Reserver</button>"
          +"<button class='btn-expl-sg'>Explorer</button>"
        +"</div>";
      div.querySelector(".btn-reserve-sg").addEventListener("click",function(e){
        e.stopPropagation();
        var sugUs=[];for(var k=0;k<c.heightU;k++)sugUs.push(c.uStart+k);
        openReserveModal(c.rack,c.dc,null,function(){document.getElementById("placeSearch").click();});
        for(var k=0;k<sugUs.length;k++){var cb=reserveUGrid.querySelector("input[value='"+sugUs[k]+"']");if(cb){cb.checked=true;cb.closest(".u-checkbox-item").classList.add("checked");}}
        updateReserveUMeta();
      });
      div.querySelector(".btn-expl-sg").addEventListener("click",function(e){
        e.stopPropagation();
        var sugUs=[];for(var k=0;k<c.heightU;k++)sugUs.push(c.uStart+k);
        state.explDcId=c.dc.id;state.explRackId=c.rack.id;
        switchTab("explore");
        setTimeout(function(){renderRack(explRackVisualizer,c.rack,[],sugUs);},60);
      });
      suggestionsList.appendChild(div);
    })(candidates[i],ranks[i],rankCls[i],i);
  }
});
document.getElementById("placeReset").addEventListener("click",function(){
  placeModel.value="2";placePower.value="400";placeHeat.value="1400";placeDcSelect.value="";placePriority.value="balanced";
  placeRefInput.value="";placeRefAc.classList.remove("open");placeRefCard.style.display="none";placeRefSelect.value="";
  currentRefModel=null;setPlaceMode("manual");
  suggestionsList.innerHTML="";placeResultsTitle.textContent="Renseignez les criteres puis lancez la recherche";placeResultsTitle.style.color="var(--muted)";
});

