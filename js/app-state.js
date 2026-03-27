// ══ ÉTAT ══
var datacentres = [];
var _dremioSession = null;
try{ var _s=sessionStorage.getItem('dremioDataset'); if(_s){ _dremioSession=JSON.parse(_s); datacentres=_dremioSession.data; } }catch(e){}
var state = { explDcId:"", explRackId:"", explHlRackId:"", explHlUs:[] };
var filterState = { zone:"", sousZone:"", dcId:"", dcName:"", rackId:"", rackName:"", machineState:"" };
var _datasetReady = _dremioSession
  ? Promise.resolve(datacentres)
  : loadCompactDataset("data/dataset.json").then(function(dcs){ datacentres = dcs; return dcs; });
_datasetReady.then(function(dcs){ state.explDcId = dcs[0] ? dcs[0].id : ""; });
