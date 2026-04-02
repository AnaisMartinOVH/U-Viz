// ══ ÉTAT ══
var datacentres = [];
var _dremioSession = null;
try{ var _s=sessionStorage.getItem('dremioDataset'); if(_s){ _dremioSession=JSON.parse(_s); datacentres=_dremioSession.data; } }catch(e){}
var state = { explDcId:"", explRackId:"", explHlRackId:"", explHlUs:[], auditMode:false };
var filterState = { zone:"", sousZone:"", dcId:"", dcName:"", rackId:"", rackName:"", machineState:"" };
// _dataLoaderReady est créé par js/data-loader.js (chargé avant ce fichier)
// Si une session Dremio est active elle prend le dessus immédiatement
var _datasetReady = _dremioSession
  ? Promise.resolve(datacentres)
  : window._dataLoaderReady.then(function(){
      return hydrateDataset(window.AppData.datasetJSON);
    }).then(function(dcs){ datacentres = dcs; return dcs; });
_datasetReady.then(function(dcs){ state.explDcId = dcs[0] ? dcs[0].id : ""; });
