
// ══ FILTRE MACRO ══
function getFilteredDCs(){
  var fz=filterState.zone, fsz=filterState.sousZone, fdc=filterState.dcId;
  return datacentres.filter(function(dc){
    if(fz && dc.zone!==fz) return false;
    if(fsz && dc.sousZone!==fsz) return false;
    if(fdc && dc.id!==fdc) return false;
    return true;
  });
}
function getFilteredRacks(){
  var dcs=getFilteredDCs(), fr=filterState.rackId, all=[];
  for(var i=0;i<dcs.length;i++)for(var j=0;j<dcs[i].racks.length;j++)all.push({dc:dcs[i],rack:dcs[i].racks[j]});
  if(!fr) return all;
  return all.filter(function(x){return x.rack.id===fr;});
}
function dcNameToId(name){ for(var i=0;i<datacentres.length;i++)if(datacentres[i].name===name)return datacentres[i]; return null; }
function rackNameToId(name){ var dcs=getFilteredDCs(); for(var i=0;i<dcs.length;i++)for(var j=0;j<dcs[i].racks.length;j++){if(dcs[i].racks[j].name===name)return {id:dcs[i].racks[j].id,name:name,dcId:dcs[i].id};} return null; }
// ── Dropdown custom ──
function fbMakeDropdown(inputId, getVals, onPick){
  var inp = document.getElementById(inputId);
  if(!inp) return;
  var field = inp.parentElement;

  var dd = document.createElement("div");
  dd.className = "fb-dropdown";

  var search = document.createElement("input");
  search.className = "fb-dd-search";
  search.type = "text";
  search.placeholder = "Filtrer…";
  search.setAttribute("autocomplete","off");

  var list = document.createElement("div");
  list.className = "fb-dd-list";

  dd.appendChild(search);
  dd.appendChild(list);
  field.appendChild(dd);

  function renderList(filter){
    list.innerHTML = "";
    var vals = getVals();
    var f = (filter||"").toLowerCase();
    var shown = f ? vals.filter(function(v){return v.toLowerCase().indexOf(f)!==-1;}) : vals;
    if(!shown.length){
      var empty = document.createElement("div");
      empty.className = "fb-dd-empty";
      empty.textContent = "Aucun résultat";
      list.appendChild(empty);
      return;
    }
    shown.forEach(function(v){
      var item = document.createElement("div");
      item.className = "fb-dd-item";
      if(v === inp.value) item.classList.add("selected");
      item.textContent = v;
      item.addEventListener("mousedown", function(e){
        e.preventDefault();
        inp.value = v;
        onPick(v);
        closeDD();
      });
      list.appendChild(item);
    });
  }

  function openDD(){
    // Fermer les autres dropdowns
    document.querySelectorAll(".fb-dropdown.open").forEach(function(d){if(d!==dd)d.classList.remove("open");});
    search.value = "";
    renderList("");
    dd.classList.add("open");
    search.focus();
  }
  function closeDD(){ dd.classList.remove("open"); }

  inp.addEventListener("click", openDD);
  inp.addEventListener("focus", openDD);
  inp.addEventListener("input", function(){
    // Aussi filtrer la liste si on tape directement dans le champ principal
    dd.classList.add("open");
    search.value = "";
    renderList(this.value);
  });

  search.addEventListener("input", function(){ renderList(this.value); });
  search.addEventListener("keydown", function(e){
    if(e.key==="Escape") closeDD();
    if(e.key==="Enter"){
      var first = list.querySelector(".fb-dd-item");
      if(first){ inp.value=first.textContent; onPick(first.textContent); closeDD(); }
    }
  });

  document.addEventListener("mousedown", function(e){
    if(!field.contains(e.target)) closeDD();
  });

  // Exposer refresh pour mise à jour externe
  inp._ddRefresh = function(){ if(dd.classList.contains("open")) renderList(search.value); };
}

function fbFillDatalist(id, vals){ var dl=document.getElementById(id); if(!dl)return; dl.innerHTML=""; for(var i=0;i<vals.length;i++){var o=document.createElement("option");o.value=vals[i];dl.appendChild(o);} }
function fbRefreshAll(){
  var seenZ={},lz=[]; for(var i=0;i<datacentres.length;i++){var z=datacentres[i].zone;if(z&&!seenZ[z]){seenZ[z]=1;lz.push(z);}} fbFillDatalist("fbZoneList",lz.sort());
  var seenSZ={},lsz=[]; for(var i=0;i<datacentres.length;i++){var d=datacentres[i];if(filterState.zone&&d.zone!==filterState.zone)continue;if(d.sousZone&&!seenSZ[d.sousZone]){seenSZ[d.sousZone]=1;lsz.push(d.sousZone);}} fbFillDatalist("fbSousZoneList",lsz.sort());
  var ldc=[]; for(var i=0;i<datacentres.length;i++){var d=datacentres[i];if(filterState.zone&&d.zone!==filterState.zone)continue;if(filterState.sousZone&&d.sousZone!==filterState.sousZone)continue;ldc.push(d.name);} fbFillDatalist("fbDcList",ldc.sort());
  var seenR={},lr=[]; var dcs=getFilteredDCs(); for(var i=0;i<dcs.length;i++)for(var j=0;j<dcs[i].racks.length;j++){var n=dcs[i].racks[j].name;if(!seenR[n]){seenR[n]=1;lr.push(n);}} fbFillDatalist("fbRackList",lr.sort());
  var filtered=getFilteredDCs(), totalRacks=0, totalSrvs=0;
  for(var i=0;i<filtered.length;i++){totalRacks+=filtered[i].racks.length;for(var r=0;r<filtered[i].racks.length;r++)totalSrvs+=filtered[i].racks[r].servers.length;}
  var scope=document.getElementById("fbScope"), cnt=document.getElementById("fbCount");
  if(!filterState.zone&&!filterState.sousZone&&!filterState.dcId&&!filterState.rackId){scope.textContent="Monde entier";scope.classList.remove("active");}
  else if(filterState.rackId){scope.textContent="Baie "+filterState.rackName;scope.classList.add("active");}
  else if(filterState.dcId){scope.textContent=filterState.dcName;scope.classList.add("active");}
  else if(filterState.sousZone){scope.textContent="Sous-zone "+filterState.sousZone;scope.classList.add("active");}
  else{scope.textContent=filterState.zone;scope.classList.add("active");}
  cnt.textContent=filtered.length+" Salles - "+totalRacks+" baies - "+totalSrvs+" serveurs";
  var sdt=document.getElementById("explSidebarDc");
  if(sdt){if(filterState.dcId)sdt.textContent=filterState.dcName;else if(filterState.sousZone)sdt.textContent="Sous-zone "+filterState.sousZone;else if(filterState.zone)sdt.textContent=filterState.zone;else sdt.textContent="Toutes les salles";}
}
function fbApplyAndRefresh(){
  fbRefreshAll();
  var fDCs=getFilteredDCs();
  // Si le DC sélectionné n'est plus dans le périmètre, revenir au mode "tous les DCs" (explDcId="")
  if(state.explDcId&&!fDCs.some(function(d){return d.id===state.explDcId;})){state.explDcId="";state.explRackId="";}
  renderExplore(); initPlaceDcOptions();
}
var _fbInit=false;
function initFilterBar(){
  fbRefreshAll();
  if(_fbInit)return; _fbInit=true;

  // Dropdowns custom (ouvrent au clic)
  fbMakeDropdown("fbZone", function(){
    var seen={},out=[];
    for(var i=0;i<datacentres.length;i++){var z=datacentres[i].zone;if(z&&!seen[z]){seen[z]=1;out.push(z);}}
    return out.sort();
  }, function(v){
    filterState.zone=v; filterState.sousZone=""; document.getElementById("fbSousZone").value="";
    filterState.dcId=""; filterState.dcName=""; document.getElementById("fbDc").value="";
    filterState.rackId=""; filterState.rackName=""; document.getElementById("fbRack").value="";
    fbApplyAndRefresh(); _ddRefreshAll();
  });
  fbMakeDropdown("fbSousZone", function(){
    var seen={},out=[];
    for(var i=0;i<datacentres.length;i++){var d=datacentres[i];if(filterState.zone&&d.zone!==filterState.zone)continue;if(d.sousZone&&!seen[d.sousZone]){seen[d.sousZone]=1;out.push(d.sousZone);}}
    return out.sort();
  }, function(v){
    filterState.sousZone=v;
    filterState.dcId=""; filterState.dcName=""; document.getElementById("fbDc").value="";
    filterState.rackId=""; filterState.rackName=""; document.getElementById("fbRack").value="";
    fbApplyAndRefresh(); _ddRefreshAll();
  });
  fbMakeDropdown("fbDc", function(){
    var out=[];
    for(var i=0;i<datacentres.length;i++){var d=datacentres[i];if(filterState.zone&&d.zone!==filterState.zone)continue;if(filterState.sousZone&&d.sousZone!==filterState.sousZone)continue;out.push(d.name);}
    return out.sort();
  }, function(v){
    var found=dcNameToId(v);
    filterState.dcId=found?found.id:""; filterState.dcName=found?found.name:"";
    filterState.rackId=""; filterState.rackName=""; document.getElementById("fbRack").value="";
    if(found){state.explDcId=found.id;state.explRackId="";}
    fbApplyAndRefresh(); _ddRefreshAll();
  });
  fbMakeDropdown("fbRack", function(){
    var seen={},out=[],dcs=getFilteredDCs();
    for(var i=0;i<dcs.length;i++)for(var j=0;j<dcs[i].racks.length;j++){var n=dcs[i].racks[j].name;if(!seen[n]){seen[n]=1;out.push(n);}}
    return out.sort();
  }, function(v){
    var found=rackNameToId(v);
    filterState.rackId=found?found.id:""; filterState.rackName=found?found.name:"";
    if(found){state.explDcId=found.dcId;state.explRackId=found.id;}
    fbApplyAndRefresh();
  });

  function _ddRefreshAll(){
    var ids=["fbZone","fbSousZone","fbDc","fbRack"];
    for(var i=0;i<ids.length;i++){var el=document.getElementById(ids[i]);if(el&&el._ddRefresh)el._ddRefresh();}
  }

  document.getElementById("fbReset").addEventListener("click",function(){
    filterState={zone:"",sousZone:"",dcId:"",dcName:"",rackId:"",rackName:"",machineState:""};
    document.getElementById("fbZone").value=""; document.getElementById("fbSousZone").value="";
    document.getElementById("fbDc").value=""; document.getElementById("fbRack").value="";
    var stSel=document.getElementById("fbState"); if(stSel) stSel.value="";
    fbApplyAndRefresh();
  });

  // Filtre par machine_state
  var stateSelect=document.getElementById("fbState");
  if(stateSelect){
    stateSelect.addEventListener("change",function(){
      filterState.machineState=this.value;
      fbApplyAndRefresh();
    });
  }
}

