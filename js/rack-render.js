// ══ HELPERS ══
function getDC(id){for(var i=0;i<datacentres.length;i++)if(datacentres[i].id===id)return datacentres[i];return null;}
function getRack(dc,id){if(!dc)return null;for(var i=0;i<dc.racks.length;i++)if(dc.racks[i].id===id)return dc.racks[i];return null;}
function expandUnits(srv){var r=[];for(var i=0;i<srv.heightU;i++)r.push(srv.uStart+i);return r;}
function normEntries(arr){var r=[];for(var i=0;i<arr.length;i++){if(typeof arr[i]==="object"&&arr[i]!==null)r.push({u:arr[i].u,label:arr[i].label||""});else r.push({u:arr[i],label:""});}return r;}
function resolveRackType(typeName){
  if(!typeName)return null;
  var rt=rackTypePortMapping[typeName];
  if(rt)return rt;
  // Fallback : résoudre dynamiquement les types non définis par leur forme
  // TYPE_48U_XXXX → câblage 48U identique (ports 1-48)
  var m48=typeName.match(/^TYPE_48U_(\d+)$/);
  if(m48){return {label:"48U ("+m48[1]+")",capacityU:48,mapPortByU:function(u){return String(u);}};}
  // TYPE_96U_XXXX → 96U halfU
  var m96=typeName.match(/^TYPE_96U_(\d+)$/);
  if(m96){return {label:"96U ("+m96[1]+")",capacityU:96,halfUSlots:true,mapPortByU:function(u){return String(u);}};}
  // TYPE_44U_XXXX → 44U
  var m44=typeName.match(/^TYPE_44U_(\d+)$/);
  if(m44){return {label:"44U ("+m44[1]+")",capacityU:44,mapPortByU:function(u){return String(u);}};}
  // TYPE_28U_XXXX → 28U
  var m28=typeName.match(/^TYPE_28U_(\d+)$/);
  if(m28){return {label:"28U ("+m28[1]+")",capacityU:28,mapPortByU:function(u){return String(u);}};}
  // TYPE_24U_XXXX → câblage 24U 2U servers (même que CISCO_211)
  var m24=typeName.match(/^TYPE_24U_(\d+)$/);
  if(m24){return rackTypePortMapping["TYPE_24U_CISCO_211"]||{label:"24U ("+m24[1]+")",capacityU:48,serverHeightU:2,mapPortByU:function(u){return String(u);}};}
  return null;
}
function buildURows(rack){
  var rt=resolveRackType(rack.rackType),rows=[];
  if(!rt){rt={capacityU:48,halfUSlots:false,mapPortByU:function(u){return String(u);}}; rack.unmapped=true;}
  var srvH=rt.serverHeightU||1;
  var slotsPerRack=Math.round(rt.capacityU/srvH); // nb de slots logiques par baie
  // Initialiser les rows : slots vides fusionnés si srvH>1
  for(var u=1;u<=rt.capacityU;u++){
    var slotIdx=Math.ceil(u/srvH); // numéro de slot logique (1-based)
    var isSlotStart=(((u-1)%srvH)===0);
    if(srvH>1&&!isSlotStart){
      // U secondaire d'un slot multi-U : marqué sub (sera masqué dans la colonne)
      rows.push({u:u,status:"free-sub",serverId:"",label:"",port:rt.mapPortByU(slotIdx),heightU:1,slotStart:u-((u-1)%srvH)});
    } else {
      rows.push({u:u,status:"free",serverId:"",label:"",port:rt.mapPortByU(slotIdx),heightU:srvH});
    }
  }
  var blk=normEntries(rack.blocked),res=normEntries(rack.reserved);
  for(var i=0;i<blk.length;i++){var e=blk[i];var ph=((e.u-1)%slotsPerRack)*srvH+1;if(rows[ph-1]){rows[ph-1].status="blocked";rows[ph-1].label=e.label;rows[ph-1].serverId="-";}}
  for(var i=0;i<res.length;i++){var e=res[i];var ph=((e.u-1)%slotsPerRack)*srvH+1;if(rows[ph-1]){rows[ph-1].status="reserved";rows[ph-1].label=e.label;rows[ph-1].serverId="-";rows[ph-1].linkedServers=e.servers&&e.servers.length?e.servers:[];}}
  for(var i=0;i<rack.servers.length;i++){
    var srv=rack.servers[i];
    var physStart=((srv.uStart-1)%slotsPerRack)*srvH+1;
    var physH=srv.heightU; // heightU est toujours en U physiques réels
    var mFiltered=(filterState.machineState&&srv.state!==filterState.machineState);
    // Si un serveur 1U occupe un U secondaire d'un slot 2U, annuler la fusion du slot
    if(srvH>1&&physH<srvH){
      // Trouver le début de slot et réinitialiser la fusion
      var slotStartU=physStart-((physStart-1)%srvH);
      if(rows[slotStartU-1]&&rows[slotStartU-1].status==="free"){
        rows[slotStartU-1].heightU=1; // défusionner le slot
        // Remettre les sub-rows en free normal
        for(var sk=1;sk<srvH;sk++){if(rows[slotStartU-1+sk])rows[slotStartU-1+sk].status="free",rows[slotStartU-1+sk].heightU=1;}
      }
    }
    for(var j=0;j<physH;j++){
      var u=physStart+j;
      if(rows[u-1]){
        if(j===0){
          // Tête du serveur : porte le heightU complet
          rows[u-1].status=mFiltered?"filtered":"occupied";
          rows[u-1].serverId=srv.name||srv.id;rows[u-1].label=srv.name||srv.id;
          rows[u-1].heightU=physH;rows[u-1].machineState=srv.state||'';
          rows[u-1].port=srv.port||rt.mapPortByU(srv.uStart);
        } else {
          // U secondaires : marqués sub pour être absorbés par la tête
          rows[u-1].status=mFiltered?"filtered-sub":"occupied-sub";
          rows[u-1].serverId=srv.name||srv.id;rows[u-1].heightU=1;
        }
      }
    }
  }
  return rows;
}
// Machine state helpers
var stateColors={delivered:'#2563eb',connected:'#16a34a',recycled:'#6b7280',recyclingfailed:'#ef4444',checkfailed:'#f97316',benchfailed:'#f59e0b',reserved:'#8b5cf6',blocked:'#d946ef',hacked:'#dc2626',recycling:'#78716c',discoveryfailed:'#fb923c',tocustomize:'#0ea5e9',toreinstall:'#06b6d4',tobench:'#14b8a6',ready:'#22c55e',installed:'#3b82f6',checkparis:'#a855f7'};
var stateLabels={delivered:'Livré',connected:'Connecté',recycled:'Recyclé',recyclingfailed:'Recyclage échoué',checkfailed:'Check échoué',benchfailed:'Bench échoué',reserved:'Réservé',blocked:'Bloqué',hacked:'Hacké',recycling:'En recyclage',discoveryfailed:'Découverte échouée',tocustomize:'À customiser',toreinstall:'À réinstaller',tobench:'À benchmarker',ready:'Prêt',installed:'Installé',checkparis:'Check Paris',unknown:'Inconnu'};
function stateColor(st){return stateColors[st]||'#4b5563';}
function stateLabel(st){return stateLabels[st]||st||'?';}
function getRackStats(rack){var rows=buildURows(rack),s={occupied:0,free:0,blocked:0,reserved:0,filtered:0};for(var i=0;i<rows.length;i++){var st=rows[i].status;if(st==="free-sub"||st==="occupied-sub"||st==="filtered-sub")continue;var sk=st==="occupied"||st==="filtered"?"occupied":st;s[sk]=(s[sk]||0)+1;}return s;}
function translateStatus(s){return{occupied:"Occupé",blocked:"Bloqué",reserved:"Réservé",free:"Libre",filtered:"Filtré"}[s]||s;}
function buildColumnSegments(rows,colUStart,nbRows){
  var segs=[],r=0;
  while(r<nbRows){
    var uNum=colUStart+r;
    if(uNum>rows.length){segs.push({uStart:uNum,span:1,rd:null});r++;continue;}
    var rd=rows[uNum-1],h=rd.heightU;
    // Sauter les U secondaires (absorbés par la tête du slot/serveur)
    if(rd.status==="free-sub"||rd.status==="occupied-sub"||rd.status==="filtered-sub"){r++;continue;}
    if((rd.status==="occupied"||rd.status==="filtered"||rd.status==="free")&&h>1){
      // Calculer combien de U de ce bloc tiennent dans cette colonne
      var maxSpan=Math.min(h,nbRows-r);
      var ok=true;
      if(rd.status==="occupied"||rd.status==="filtered"){
        for(var k=1;k<maxSpan;k++){var uCk=colUStart+r+k;if(uCk>rows.length||rows[uCk-1].serverId!==rd.serverId){ok=false;break;}}
      }
      // Pour les slots libres fusionn\u00e9s, v\u00e9rifier que les U suivants sont bien "free-sub"
      if(rd.status==="free"){
        for(var k=1;k<maxSpan;k++){var uCk=colUStart+r+k;if(uCk>rows.length||rows[uCk-1].status!=="free-sub"){ok=false;break;}}
      }
      if(ok&&maxSpan>1){segs.push({uStart:uNum,span:maxSpan,rd:rd});r+=maxSpan;continue;}
    }
    segs.push({uStart:uNum,span:1,rd:rd});r++;
  }
  return segs;
}
var tooltip=document.getElementById("rackTooltip");
function posTooltip(e){var x=e.clientX+14,y=e.clientY-10;if(x+260>window.innerWidth)x=e.clientX-264;tooltip.style.left=x+"px";tooltip.style.top=y+"px";}

function renderRack(container,rack,highlightUs,suggestedUs,onReserve){
  container.innerHTML="";if(!rack)return;
  // Rack non mappé : afficher liste simple des serveurs sans placement U
  if(rack.unmapped){
    var typeId=rack.rackType?rack.rackType.replace('TYPE_UNKNOWN_',''):'?';
    var wrap=document.createElement('div');wrap.className='unmapped-rack-wrap';
    wrap.innerHTML='<div class="unmapped-banner">⚠️ Baie non mappée — type <code>'+typeId+'</code> — '+rack.servers.length+' serveur(s) sans placement U</div>';
    var list=document.createElement('div');list.className='unmapped-server-list';
    for(var i=0;i<rack.servers.length;i++){
      var s=rack.servers[i];
      var row=document.createElement('div');row.className='unmapped-server-row';
      var stDot=s.state?'<span class="u-state-dot" style="background:'+stateColor(s.state)+'" title="'+stateLabel(s.state)+'"></span>':'';
      var stBadge=s.state?'<span style="display:inline-block;padding:1px 6px;border-radius:4px;font-size:.7rem;background:'+stateColor(s.state)+';color:#fff;margin-left:4px">'+stateLabel(s.state)+'</span>':'';
      row.innerHTML='<span class="u-label">'+stDot+s.name+'</span><span class="u-port">'+s.port+'</span>'+stBadge;
      list.appendChild(row);
    }
    wrap.appendChild(list);
    container.appendChild(wrap);
    return;
  }
  var rt=resolveRackType(rack.rackType);
  if(!rt){rt={capacityU:48,halfUSlots:false,mapPortByU:function(u){return String(u);}};}
  var rows=buildURows(rack);
  var totalU=rt.capacityU;
  // Détecter si la baie contient des serveurs 0.5U (slimHalfU)
  var hasSlim=rt.halfUSlots||false;
  if(!hasSlim){for(var _si=0;_si<rack.servers.length;_si++){if(rack.servers[_si].slimHalfU){hasSlim=true;break;}}}
  // ROWS_PER_COL : colonnes physiques fixes selon capacité, sans vérification de débordement
  // Les serveurs qui débordent entre colonnes sont simplement tronqués visuellement à la colonne
  function bestRpc(total,slim){
    if(slim){
      if(total===48)  return 8;  // 6 colonnes (2 serveurs 0.5U par ligne × 3 groupes)
      if(total===96)  return 16; // 6 colonnes (halfU natif)
      if(total===24)  return 8;  // 3 colonnes
    }
    if(total===48)  return 16; // 3 colonnes
    if(total===96)  return 16; // 6 colonnes (halfU)
    if(total===44)  return 11; // 4 colonnes
    if(total===32)  return 16; // 2 colonnes
    if(total===24)  return 12; // 2 colonnes
    if(total<=16)   return total;
    // fallback générique : viser ~16 lignes par colonne
    var preferred=[16,12,8,24];
    for(var p=0;p<preferred.length;p++){if(total%preferred[p]===0)return preferred[p];}
    return total;
  }
  var ROWS_PER_COL=bestRpc(totalU,hasSlim);
  var COLS=Math.ceil(totalU/ROWS_PER_COL);
  var chassis=document.createElement("div");chassis.className="rack-chassis";
  var inner=document.createElement("div");inner.className="rack-chassis-inner";
  inner.style.gridTemplateColumns="repeat("+COLS+",1fr)";
  inner.style.gridTemplateRows="repeat("+ROWS_PER_COL+",1fr)";
  function isHL(u){if(!highlightUs)return false;for(var i=0;i<highlightUs.length;i++)if(highlightUs[i]===u)return true;return false;}
  function isSG(u){if(!suggestedUs)return false;for(var i=0;i<suggestedUs.length;i++)if(suggestedUs[i]===u)return true;return false;}
  for(var ci=0;ci<COLS;ci++){
    var colUStart=ci*ROWS_PER_COL+1,segs=buildColumnSegments(rows,colUStart,ROWS_PER_COL).slice().reverse(),cssRow=1;
    for(var si=0;si<segs.length;si++){
      var seg=segs[si],span=seg.span,uNum=seg.uStart,rd=seg.rd;
      var cell=document.createElement("div");
      if(rd===null){cell.className="u-cell status-free";cell.style.visibility="hidden";cell.style.gridColumn=(ci+1)+"";cell.style.gridRow=cssRow+" / span "+span;inner.appendChild(cell);cssRow+=span;continue;}
      var hl=false;for(var hk=0;hk<span;hk++)if(isHL(uNum+hk))hl=true;
      var sg=false;for(var sk=0;sk<span;sk++)if(isSG(uNum+sk))sg=true;
      var st=sg?"suggested":rd.status;
      cell.className="u-cell status-"+st+(span>1?" merged":"")+(hl?" highlight":"")+(hasSlim?" slim":"");
      cell.style.gridColumn=(ci+1)+"";cell.style.gridRow=cssRow+" / span "+span;
      var numTxt="U"+String(uNum).padStart(2,"0");if(span>1)numTxt+="\u2011"+String(uNum+span-1).padStart(2,"0");
      var labelTxt="";
      if(rd.status==="occupied")labelTxt=rd.label||rd.serverId;
      else if(rd.status==="blocked")labelTxt=rd.label||"Bloqué";
      else if(rd.status==="reserved")labelTxt=rd.label||"Réservé";
      var portTxt=rd.port||"";
      var portDisplay=(portTxt===String(uNum)||portTxt===String(uNum).padStart(2,"0"))?String(uNum):portTxt||String(uNum);
      var stDot=(rd.status==="occupied"&&rd.machineState)?"<span class='u-state-dot' style='background:"+stateColor(rd.machineState)+"' title='"+stateLabel(rd.machineState)+"'></span>":"";
      var portSpan=(rd.status!=="free")?"<span class='u-port'>"+portDisplay+"</span>":"";
      var freeBtn=(rd.status==="free")?"<span class='u-free-btn'>+Rés</span>":"";
      cell.innerHTML="<span class='u-num'>"+numTxt+"</span>"+portSpan+"<span class='u-label'>"+labelTxt+"</span>"+stDot+freeBtn;
      (function(u,span,rd,portTxt,cell){
        if(rd.status==="free"&&onReserve){
          cell.addEventListener("click",function(e){e.stopPropagation();onReserve(u);});
        }
        cell.addEventListener('mouseenter',function(e){
          var uR=span>1?"U"+String(u).padStart(2,"0")+"\u2011"+String(u+span-1).padStart(2,"0"):"U"+String(u).padStart(2,"0");
          var stBadge=rd.machineState?'<span style="display:inline-block;padding:1px 6px;border-radius:4px;font-size:.7rem;background:'+stateColor(rd.machineState)+';color:#fff;margin-left:4px">'+stateLabel(rd.machineState)+'</span>':'';
          tooltip.innerHTML="<strong>"+uR+"</strong> \u2014 "+translateStatus(rd.status)+stBadge+"<br>"
            +(rd.status==="occupied"?"Serveur\u00a0: <b>"+rd.serverId+"</b><br>":"")
            +(rd.status==="free"&&span>1?"Slot "+span+"U libre<br>":"")
            +(rd.label&&rd.status!=="occupied"?"Projet\u00a0: <b>"+rd.label+"</b><br>":"")
            +(rd.linkedServers&&rd.linkedServers.length?"Serveur(s) lié(s)\u00a0: <b>"+rd.linkedServers.join(", ")+"</b><br>":"")
            +(portTxt?"Port câble\u00a0: "+portTxt+"<br>":"")
            +"";
          tooltip.className="rack-tooltip visible";posTooltip(e);
        });
        cell.addEventListener("mousemove",posTooltip);
        cell.addEventListener("mouseleave",function(){tooltip.className="rack-tooltip";});
      })(uNum,span,rd,portTxt,cell);
      inner.appendChild(cell);cssRow+=span;
    }
  }
  chassis.appendChild(inner);container.appendChild(chassis);
}

