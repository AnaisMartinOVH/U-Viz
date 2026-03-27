// ══ RÉSERVATION ══
var reserveState={rack:null,dc:null,onConfirm:null,linkedServers:[]};
var reserveModal=document.getElementById("reserveModal");
var reserveLabel=document.getElementById("reserveLabel");
var reserveModalContext=document.getElementById("reserveModalContext");
var reserveUGrid=document.getElementById("reserveUGrid");
var reserveUCount=document.getElementById("reserveUCount");
var reserveUHint=document.getElementById("reserveUHint");
var srvTagsList=document.getElementById("srvTagsList");
var srvTagsInput=document.getElementById("srvTagsInput");
var srvAc=document.getElementById("srvAc");
var reserveOkBtn=document.getElementById("reserveOk");

function getCheckedUs(){
  var cbs=reserveUGrid.querySelectorAll("input[type=checkbox]"),us=[];
  for(var i=0;i<cbs.length;i++)if(cbs[i].checked)us.push(parseInt(cbs[i].value));
  return us;
}
function updateReserveUMeta(){
  var us=getCheckedUs();
  reserveUCount.textContent=us.length>0?"("+us.length+" sélectionné"+(us.length>1?"s":"")+")":"";
  var sorted=us.slice().sort(function(a,b){return a-b;});
  var allContig=true;for(var j=1;j<sorted.length;j++)if(sorted[j]-sorted[j-1]!==1)allContig=false;
  if(us.length>1&&!allContig)reserveUHint.textContent="⚠ U non contigus";
  else reserveUHint.textContent="";
  reserveOkBtn.disabled=(us.length===0);
}
function buildReserveUGrid(rack,preselUs){
  reserveUGrid.innerHTML="";
  var rt=rackTypePortMapping[rack.rackType];
  if(!rt)rt={capacityU:48,mapPortByU:function(u){return String(u);}};
  var rows=buildURows(rack),freeUs=[];
  for(var u=1;u<=rt.capacityU;u++)if(rows[u-1]&&rows[u-1].status==="free")freeUs.push(u);
  if(freeUs.length===0){reserveUGrid.innerHTML="<span style='color:var(--muted);font-size:.75rem;padding:.3rem'>Aucun U libre dans cette baie.</span>";return;}
  for(var i=0;i<freeUs.length;i++){(function(u){
    var checked=preselUs&&preselUs.indexOf(u)!==-1;
    var item=document.createElement("label");item.className="u-checkbox-item"+(checked?" checked":"");
    item.innerHTML="<input type='checkbox' value='"+u+"'"+(checked?" checked":"")+"><span class='u-ck-num'>U"+String(u).padStart(2,"0")+"</span>";
    item.querySelector("input").addEventListener("change",function(){item.classList.toggle("checked",this.checked);updateReserveUMeta();});
    reserveUGrid.appendChild(item);
  })(freeUs[i]);}
  updateReserveUMeta();
}
document.getElementById("reserveSelAll").addEventListener("click",function(){
  var cbs=reserveUGrid.querySelectorAll("input[type=checkbox]");
  for(var i=0;i<cbs.length;i++){cbs[i].checked=true;cbs[i].closest(".u-checkbox-item").classList.add("checked");}
  updateReserveUMeta();
});
document.getElementById("reserveSelNone").addEventListener("click",function(){
  var cbs=reserveUGrid.querySelectorAll("input[type=checkbox]");
  for(var i=0;i<cbs.length;i++){cbs[i].checked=false;cbs[i].closest(".u-checkbox-item").classList.remove("checked");}
  updateReserveUMeta();
});
function renderSrvTags(){
  srvTagsList.innerHTML="";
  for(var i=0;i<reserveState.linkedServers.length;i++){(function(id){
    var tag=document.createElement("span");tag.className="srv-tag";
    tag.innerHTML=id+"<span class='rm' title='Retirer'>&#x2715;</span>";
    tag.querySelector(".rm").addEventListener("click",function(){reserveState.linkedServers=reserveState.linkedServers.filter(function(x){return x!==id;});renderSrvTags();});
    srvTagsList.appendChild(tag);
  })(reserveState.linkedServers[i]);}
}
function addSrvTag(id){
  var clean=id.trim().toUpperCase();if(!clean)return;
  if(reserveState.linkedServers.indexOf(clean)===-1)reserveState.linkedServers.push(clean);
  renderSrvTags();srvTagsInput.value="";srvAc.classList.remove("open");srvAc.innerHTML="";
}
function getAllServerIds(){
  var list=[],dcs=getFilteredDCs();
  for(var d=0;d<dcs.length;d++)for(var r=0;r<dcs[d].racks.length;r++){
    var rack=dcs[d].racks[r];
    for(var s=0;s<rack.servers.length;s++)list.push({id:rack.servers[s].id,rack:rack.name,dc:dcs[d].name});
  }
  return list;
}
function renderSrvAc(q){
  srvAc.innerHTML="";if(!q||q.length<2){srvAc.classList.remove("open");return;}
  var all=getAllServerIds(),matches=[],qu=q.toUpperCase();
  for(var i=0;i<all.length;i++)if(all[i].id.toUpperCase().indexOf(qu)!==-1)matches.push(all[i]);
  matches=matches.slice(0,8);
  if(matches.length===0){srvAc.classList.remove("open");return;}
  for(var j=0;j<matches.length;j++){(function(m){
    var item=document.createElement("div");item.className="srv-ac-item";
    item.innerHTML="<span class='srv-ac-id'>"+m.id+"</span> <span class='srv-ac-rack'>"+m.dc+" / "+m.rack+"</span>";
    item.addEventListener("mousedown",function(e){e.preventDefault();addSrvTag(m.id);});
    srvAc.appendChild(item);
  })(matches[j]);}
  srvAc.classList.add("open");
}
srvTagsInput.addEventListener("input",function(){renderSrvAc(this.value.trim());});
srvTagsInput.addEventListener("keydown",function(e){
  if(e.key==="Enter"||e.key===","){e.preventDefault();var parts=this.value.split(",");for(var i=0;i<parts.length;i++)addSrvTag(parts[i]);}
  else if(e.key==="Backspace"&&this.value===""&&reserveState.linkedServers.length>0){reserveState.linkedServers.pop();renderSrvTags();}
});
srvTagsInput.addEventListener("blur",function(){setTimeout(function(){srvAc.classList.remove("open");},150);});
document.getElementById("srvTagsWrap").addEventListener("click",function(){srvTagsInput.focus();});
function openReserveModal(rack,dc,firstU,onConfirm){
  reserveState.rack=rack;reserveState.dc=dc;reserveState.onConfirm=onConfirm;reserveState.linkedServers=[];
  reserveLabel.value="";
  reserveModalContext.textContent=(dc?dc.name+" \u2022 ":"")+rack.name;
  buildReserveUGrid(rack,firstU!=null?[firstU]:[]);
  renderSrvTags();srvTagsInput.value="";srvAc.classList.remove("open");
  reserveModal.classList.add("open");
  setTimeout(function(){reserveLabel.focus();},60);
}
function closeReserveModal(){
  reserveModal.classList.remove("open");
  reserveState={rack:null,dc:null,onConfirm:null,linkedServers:[]};
}
document.getElementById("reserveCancel").addEventListener("click",closeReserveModal);
reserveModal.addEventListener("click",function(e){if(e.target===reserveModal)closeReserveModal();});
document.getElementById("reserveOk").addEventListener("click",function(){
  var us=getCheckedUs().sort(function(a,b){return a-b;});
  if(!reserveState.rack||us.length===0)return;
  var lbl=reserveLabel.value.trim()||"Réservé";
  var srvs=reserveState.linkedServers.slice();
  for(var i=0;i<us.length;i++)reserveState.rack.reserved.push({u:us[i],label:lbl,servers:srvs});
  var cb=reserveState.onConfirm;closeReserveModal();
  if(cb)cb();
});
function toggleReserveU(rack,dc,u,onConfirm){
  if(reserveModal.classList.contains("open")&&reserveState.rack===rack){
    reserveState.onConfirm=onConfirm;
    var cb=reserveUGrid.querySelector("input[value='"+u+"']");
    if(cb){cb.checked=!cb.checked;cb.closest(".u-checkbox-item").classList.toggle("checked",cb.checked);updateReserveUMeta();}
  } else {openReserveModal(rack,dc,u,onConfirm);}
}

