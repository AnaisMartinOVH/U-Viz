// ══ DREMIO LIVE FETCH ══

var DREMIO_URL_KEY   = 'dremio_url';
var DREMIO_TOKEN_KEY = 'dremio_token';
var DREMIO_LOGIN_KEY = 'dremio_login';

// ── Cookie helpers ────────────────────────────────────────────────────────────
function setCookie(name, val, days){
  var exp = new Date(Date.now() + days*864e5).toUTCString();
  document.cookie = name+'='+encodeURIComponent(val)+';expires='+exp+';path=/;SameSite=Strict';
}
function getCookie(name){
  var m = document.cookie.match('(?:^|; )'+name+'=([^;]*)');
  return m ? decodeURIComponent(m[1]) : '';
}
function delCookie(name){ setCookie(name,'',0); }

// ── Proxy helper ──────────────────────────────────────────────────────────────
// Routes Dremio API calls through serve.ps1 /dremio-proxy/ to bypass CORS.
// https://dremio.example.com/apiv2/login → /dremio-proxy/dremio.example.com/apiv2/login
function proxyUrl(dremioBaseUrl, path){
  var host = dremioBaseUrl.replace(/^https?:\/\//,'').replace(/\/$/,'');
  return '/dremio-proxy/' + host + path;
}

// ── Modal open/close ──────────────────────────────────────────────────────────
function dremioOpenModal(){
  document.getElementById('dremioUrl').value   = getCookie(DREMIO_URL_KEY)   || 'https://dremio-prod-silver.ovh.tools';
  document.getElementById('dremioLogin').value = getCookie(DREMIO_LOGIN_KEY) || '';
  document.getElementById('dremioPass').value  = '';
  document.getElementById('dremioStatus').textContent = '';
  document.getElementById('dremioStatus').className   = 'dremio-status';
  // Show token badge if already authenticated
  var tok = getCookie(DREMIO_TOKEN_KEY);
  var badge = document.getElementById('dremioTokenBadge');
  if(tok){ badge.textContent='✓ Token actif'; badge.style.display=''; }
  else   { badge.style.display='none'; }
  document.getElementById('dremioModal').classList.add('open');
}
function dremioCloseModal(){
  document.getElementById('dremioModal').classList.remove('open');
}

// ── Step 1 : Auth → get token ─────────────────────────────────────────────────
function dremioAuth(url, login, pass){
  return fetch(proxyUrl(url,'/apiv2/login'), {
    method:'POST',
    headers:{'Content-Type':'application/json'},
    body: JSON.stringify({userName:login, password:pass})
  })
  .then(function(r){
    if(!r.ok) throw new Error('Auth HTTP '+r.status);
    return r.json();
  })
  .then(function(j){
    if(!j.token) throw new Error('Pas de token dans la réponse');
    return j.token;
  });
}

// ── Step 2 : Submit SQL ───────────────────────────────────────────────────────
var DREMIO_SQL =
  'SELECT id_machine, rack, rack_type_id, rack_capacity, datacenter, u_size, port ' +
  'FROM CINO.Fleet."park_machine_rack_type_port_with_usize" ' +
  'ORDER BY datacenter, rack, port';

function dremioSubmitSQL(url, token){
  return fetch(proxyUrl(url,'/api/v3/sql'), {
    method:'POST',
    headers:{'Content-Type':'application/json','Authorization':'_dremio'+token},
    body: JSON.stringify({sql: DREMIO_SQL, context:[]})
  })
  .then(function(r){ if(!r.ok) throw new Error('SQL HTTP '+r.status); return r.json(); })
  .then(function(j){ if(!j.id) throw new Error('Pas de jobId'); return j.id; });
}

// ── Step 3 : Poll job ─────────────────────────────────────────────────────────
function dremioPollJob(url, token, jobId, onProgress){
  return new Promise(function(resolve, reject){
    var elapsed = 0;
    var iv = setInterval(function(){
      elapsed += 2;
      fetch(proxyUrl(url,'/api/v3/job/'+jobId), {
        headers:{'Authorization':'_dremio'+token}
      })
      .then(function(r){ return r.json(); })
      .then(function(j){
        onProgress('Job: '+j.jobState+' ('+elapsed+'s)');
        if(j.jobState==='COMPLETED'){ clearInterval(iv); resolve(j.rowCount); }
        else if(j.jobState==='FAILED'||j.jobState==='CANCELED'){
          clearInterval(iv); reject(new Error('Job '+j.jobState));
        }
        if(elapsed>=180){ clearInterval(iv); reject(new Error('Timeout')); }
      })
      .catch(function(e){ clearInterval(iv); reject(e); });
    }, 2000);
  });
}

// ── Step 4 : Fetch results (paginated) ────────────────────────────────────────
function dremioFetchResults(url, token, jobId, rowCount, onProgress){
  var allRows = [], offset = 0, pageSize = 500;
  function fetchPage(){
    if(offset >= rowCount) return Promise.resolve(allRows);
    return fetch(proxyUrl(url,'/api/v3/job/'+jobId+'/results?offset='+offset+'&limit='+pageSize), {
      headers:{'Authorization':'_dremio'+token}
    })
    .then(function(r){ return r.json(); })
    .then(function(j){
      allRows = allRows.concat(j.rows||[]);
      offset += pageSize;
      onProgress('Téléchargement: '+Math.min(offset,rowCount)+' / '+rowCount);
      return fetchPage();
    });
  }
  return fetchPage();
}

// ── Step 5 : Transform rows → DCRack dataset ──────────────────────────────────
function dremioTransform(rows){
  var dcMap = {};
  for(var i=0; i<rows.length; i++){
    var row = rows[i];
    var dcId   = (row.datacenter||'unknown').replace(/\s+/g,'-').toLowerCase();
    var dcName = row.datacenter||'?';
    if(!dcMap[dcId]){
      dcMap[dcId] = {id:dcId, name:dcName, zone:'', sousZone:'', pue:1.5, racks:{}};
    }
    var rackId   = (row.rack||'unknown').replace(/\s+/g,'-').toLowerCase();
    var rackName = row.rack||'?';
    if(!dcMap[dcId].racks[rackId]){
      var cap=48; try{cap=parseInt(row.rack_capacity)||48;}catch(e){}
      dcMap[dcId].racks[rackId] = {
        id:rackId, name:rackName,
        rackType:'TYPE_'+(row.rack_type_id||'UNKNOWN'),
        servers:[], blocked:[], reserved:[]
      };
    }
    var uSize=1; try{uSize=parseInt(row.u_size)||1;}catch(e){}
    var uStart=1, port=row.port||'';
    var m = port.match(/\/(\d+)$/);
    if(m) uStart=parseInt(m[1]);
    else { m=port.match(/^(\d+)$/); if(m) uStart=parseInt(m[1]); }

    var srvId = 'srv-'+row.id_machine;
    var rack  = dcMap[dcId].racks[rackId];
    var dup   = false;
    for(var k=0;k<rack.servers.length;k++) if(rack.servers[k].id===srvId){dup=true;break;}
    if(!dup){
      rack.servers.push({id:srvId, name:String(row.id_machine), uStart:uStart, heightU:uSize, port:port});
    }
  }
  // Convert to array, sort servers by uStart
  var result = [];
  for(var dcId in dcMap){
    var dc = dcMap[dcId];
    var racks = [];
    for(var rId in dc.racks){
      var r = dc.racks[rId];
      r.servers.sort(function(a,b){return a.uStart-b.uStart;});
      racks.push(r);
    }
    racks.sort(function(a,b){return a.name<b.name?-1:1;});
    dc.racks = racks;
    result.push(dc);
  }
  result.sort(function(a,b){return a.name<b.name?-1:1;});
  return result;
}

// ── Main : full pipeline ───────────────────────────────────────────────────────
function dremioFetch(){
  var url   = document.getElementById('dremioUrl').value.trim().replace(/\/$/,'');
  var login = document.getElementById('dremioLogin').value.trim();
  var pass  = document.getElementById('dremioPass').value;
  var rememberToken = document.getElementById('dremioRemember').checked;
  if(!url||!login||!pass){ dremioSetStatus('Remplissez tous les champs','error'); return; }

  setCookie(DREMIO_URL_KEY, url, 90);
  setCookie(DREMIO_LOGIN_KEY, login, 90);

  var btn = document.getElementById('dremioBtnFetch');
  btn.disabled = true;
  dremioSetStatus('Authentification…','info');

  var _token, _jobId;
  dremioAuth(url, login, pass)
  .then(function(tok){
    _token = tok;
    if(rememberToken){ setCookie(DREMIO_TOKEN_KEY, tok, 1); }
    else             { delCookie(DREMIO_TOKEN_KEY); }
    document.getElementById('dremioTokenBadge').textContent = '✓ Token actif';
    document.getElementById('dremioTokenBadge').style.display = '';
    dremioSetStatus('Soumission SQL…','info');
    return dremioSubmitSQL(url, _token);
  })
  .then(function(jobId){
    _jobId = jobId;
    dremioSetStatus('Job en cours…','info');
    return dremioPollJob(url, _token, _jobId, dremioSetStatus);
  })
  .then(function(rowCount){
    return dremioFetchResults(url, _token, _jobId, rowCount, dremioSetStatus);
  })
  .then(function(rows){
    dremioSetStatus('Transformation ('+rows.length+' lignes)…','info');
    var dataset = dremioTransform(rows);
    var label = 'Dremio live — '+new Date().toLocaleString('fr-FR');
    sessionStorage.setItem('dremioDataset', JSON.stringify({data:dataset, label:label}));
    applyDataset(dataset, label);
    dremioSetStatus('✓ '+rows.length+' serveurs / '+dataset.length+' DCs','ok');
    btn.disabled = false;
    setTimeout(dremioCloseModal, 1800);
  })
  .catch(function(e){
    dremioSetStatus('Erreur : '+e.message,'error');
    btn.disabled = false;
  });
}

function dremioSetStatus(msg, type){
  var el = document.getElementById('dremioStatus');
  el.textContent = msg;
  el.className = 'dremio-status'+(type?' dremio-status-'+type:'');
}

// ── Try with saved token (skip password) ──────────────────────────────────────
function dremioFetchWithSavedToken(){
  var url   = getCookie(DREMIO_URL_KEY);
  var token = getCookie(DREMIO_TOKEN_KEY);
  if(!url||!token) return false;
  dremioOpenModal();
  dremioSetStatus('Token sauvegardé trouvé — lancement…','info');
  var btn = document.getElementById('dremioBtnFetch');
  btn.disabled = true;
  var _jobId;
  dremioSubmitSQL(url, token)
  .then(function(jobId){
    _jobId = jobId;
    return dremioPollJob(url, token, jobId, dremioSetStatus);
  })
  .then(function(rowCount){
    return dremioFetchResults(url, token, _jobId, rowCount, dremioSetStatus);
  })
  .then(function(rows){
    var dataset = dremioTransform(rows);
    var label = 'Dremio live — '+new Date().toLocaleString('fr-FR');
    sessionStorage.setItem('dremioDataset', JSON.stringify({data:dataset, label:label}));
    applyDataset(dataset, label);
    dremioSetStatus('✓ '+rows.length+' serveurs / '+dataset.length+' DCs','ok');
    btn.disabled = false;
    setTimeout(dremioCloseModal, 1800);
  })
  .catch(function(e){
    // Token expired — show modal for re-auth
    dremioSetStatus('Token expiré — reconnectez-vous','error');
    delCookie(DREMIO_TOKEN_KEY);
    document.getElementById('dremioTokenBadge').style.display='none';
    btn.disabled = false;
  });
  return true;
}

function initDremio(){
  document.getElementById('dremioBtnOpen').addEventListener('click', function(){
    // If saved token exists, try it directly
    if(!dremioFetchWithSavedToken()) dremioOpenModal();
  });
  document.getElementById('dremioBtnFetch').addEventListener('click', dremioFetch);
  document.getElementById('dremioBtnClose').addEventListener('click', dremioCloseModal);
  document.getElementById('dremioModal').addEventListener('click', function(e){
    if(e.target===this) dremioCloseModal();
  });
  document.getElementById('dremioPass').addEventListener('keydown', function(e){
    if(e.key==='Enter') dremioFetch();
  });
}
