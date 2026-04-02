// ══ PAGE 2 : EXPLORER ══
var explDcSelect={innerHTML:"",value:"",appendChild:function(){},disabled:false}; // supprimé - remplacé par barre filtre globale
var explRackSelect={innerHTML:"",value:"",appendChild:function(){},disabled:false}; // supprimé - remplacé par barre filtre globale
var explRackGrid=document.getElementById("explRackGrid");
var explRackTitle=document.getElementById("explRackTitle");
var explRackMeta=document.getElementById("explRackMeta");
var explRackStats=document.getElementById("explRackStats");
var explRackVisualizer=document.getElementById("explRackVisualizer");

function fillColor(pct){
  var t=Math.min(pct,100)/100,r,g,b;
  if(t<=0.6){var u=t/0.6;r=Math.round(34+u*(184-34));g=Math.round(197+u*(92-197));b=Math.round(94+u*(0-94));}
  else{var u=(t-0.6)/0.4;r=Math.round(184+u*(139-184));g=Math.round(92+u*(26-92));b=Math.round(0+u*(26-0));}
  return"rgb("+r+","+g+","+b+")";
}
function renderExplore(){
  var dcs=getFilteredDCs();
  if(!dcs.some(function(d){return d.id===state.explDcId;}))state.explDcId=dcs[0]?dcs[0].id:"";
  renderExplRacks();
}
function renderExplRacks(){
  var dc=getDC(state.explDcId);explRackGrid.innerHTML="";if(!dc)return;
  if(!getRack(dc,state.explRackId))state.explRackId=dc.racks[0]?dc.racks[0].id:"";
  for(var i=0;i<dc.racks.length;i++){
    var rack=dc.racks[i];
    var rt=rackTypePortMapping[rack.rackType];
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
  var dc=getDC(state.explDcId),rack=getRack(dc,state.explRackId);
  explRackStats.innerHTML="";explRackMeta.textContent="";
  if(!rack){explRackTitle.textContent="Selectionnez une baie";explRackVisualizer.innerHTML="";return;}
  var rt=rackTypePortMapping[rack.rackType];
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

