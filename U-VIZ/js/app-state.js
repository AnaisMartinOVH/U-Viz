// ══ ÉTAT ══
var datacentres = testDataGZ;
var _dremioSession = null;
try{ var _s=sessionStorage.getItem('dremioDataset'); if(_s){ _dremioSession=JSON.parse(_s); datacentres=_dremioSession.data; } }catch(e){}
var state = { explDcId:"", explRackId:"", explHlRackId:"", explHlUs:[] };
var filterState = { zone:"", sousZone:"", dcId:"", dcName:"", rackId:"", rackName:"", machineState:"" };
state.explDcId = datacentres[0]?datacentres[0].id:"";
