var serverHistory = {};

// ══ BL DE TEST ══
// IDs serveurs fictifs = numéros > 2000000 (hors plage parc réel G4 ~1800000)
var sampleBonsDeLivraison = [
  {
    blNumber: "BL-2026-0042",
    blDate:   "2026-03-25",
    label:    "48 serveurs compute 1U — G404 (Arista 48U)",
    description: "Livraison compute standard pour extension G404. Baies Arista 48U pleine largeur.",
    dcId:     "dc-g4-04",
    strategy: "proximity",
    ratio:    80,
    rackTypeFilter: "TYPE_48U_ARISTA_E1",
    lines: [
      {
        qty: 24,
        modelId: "SAP-1000100",
        tag: "PROJ-ATLAS-2026",
        ids: "2000101,2000102,2000103,2000104,2000105,2000106,2000107,2000108,2000109,2000110,2000111,2000112,2000113,2000114,2000115,2000116,2000117,2000118,2000119,2000120,2000121,2000122,2000123,2000124"
      },
      {
        qty: 24,
        modelId: "SAP-1000101",
        tag: "PROJ-ATLAS-2026-HF",
        ids: "2000201,2000202,2000203,2000204,2000205,2000206,2000207,2000208,2000209,2000210,2000211,2000212,2000213,2000214,2000215,2000216,2000217,2000218,2000219,2000220,2000221,2000222,2000223,2000224"
      }
    ]
  },
  {
    blNumber: "BL-2026-0043",
    blDate:   "2026-04-02",
    label:    "96 serveurs slim 0,5U — G404 (Arista 96U halfU)",
    description: "Densification G404 en baies 96U demi-largeur. Serveurs slim uniquement.",
    dcId:     "dc-g4-04",
    strategy: "fill",
    ratio:    60,
    rackTypeFilter: "TYPE_96U_ARISTA_E1",
    lines: [
      {
        qty: 64,
        modelId: "SAP-1000050",
        tag: "PROJ-ORION-STD",
        ids: "2001001,2001002,2001003,2001004,2001005,2001006,2001007,2001008,2001009,2001010,2001011,2001012,2001013,2001014,2001015,2001016,2001017,2001018,2001019,2001020,2001021,2001022,2001023,2001024,2001025,2001026,2001027,2001028,2001029,2001030,2001031,2001032,2001033,2001034,2001035,2001036,2001037,2001038,2001039,2001040,2001041,2001042,2001043,2001044,2001045,2001046,2001047,2001048,2001049,2001050,2001051,2001052,2001053,2001054,2001055,2001056,2001057,2001058,2001059,2001060,2001061,2001062,2001063,2001064"
      },
      {
        qty: 32,
        modelId: "SAP-1000051",
        tag: "PROJ-ORION-HF",
        ids: "2001101,2001102,2001103,2001104,2001105,2001106,2001107,2001108,2001109,2001110,2001111,2001112,2001113,2001114,2001115,2001116,2001117,2001118,2001119,2001120,2001121,2001122,2001123,2001124,2001125,2001126,2001127,2001128,2001129,2001130,2001131,2001132"
      }
    ]
  },
  {
    blNumber: "BL-2026-0044",
    blDate:   "2026-04-10",
    label:    "Mixte 1U/2U/4U GPU — G401 (Cisco 48U)",
    description: "Livraison mixte pour G401 : compute web, stockage 2U et GPU 4U watercooling.",
    dcId:     "dc-g4-01",
    strategy: "proximity",
    ratio:    70,
    rackTypeFilter: "",
    lines: [
      {
        qty: 16,
        modelId: "SAP-1000102",
        tag: "PROJ-WEB-FRONTAL",
        ids: "2002001,2002002,2002003,2002004,2002005,2002006,2002007,2002008,2002009,2002010,2002011,2002012,2002013,2002014,2002015,2002016"
      },
      {
        qty: 8,
        modelId: "SAP-1000103",
        tag: "PROJ-DB-REPLICA",
        ids: "2002101,2002102,2002103,2002104,2002105,2002106,2002107,2002108"
      },
      {
        qty: 6,
        modelId: "SAP-1000200",
        tag: "PROJ-HPC-NODE",
        ids: "2002201,2002202,2002203,2002204,2002205,2002206"
      },
      {
        qty: 2,
        modelId: "SAP-1000400",
        tag: "PROJ-GPU-INFERENCE",
        ids: "2002301,2002302"
      }
    ]
  }
];

// ── Catalogue de modèles de serveurs internes (codes SAP)
var serverCatalog = [
  // ── Serveurs slim 0,5U (demi-largeur) — compatibles baies 96U halfUSlots ──
  {id:"SAP-1000050",label:"SRV-SLIM-0.5U-STD",    heightU:1, slimHalfU:true,  powerW:180, heatBTU:614,  cooling:"aircooling", notes:"Serveur slim demi-largeur 0,5U — baies 96U uniquement"},
  {id:"SAP-1000051",label:"SRV-SLIM-0.5U-HF",     heightU:1, slimHalfU:true,  powerW:280, heatBTU:956,  cooling:"aircooling", notes:"Serveur slim haute fréq. 0,5U — baies 96U uniquement"},
  // ── Serveurs pleine largeur — incompatibles baies 96U halfUSlots ──
  {id:"SAP-1000100",label:"SRV-COMPUTE-1U-STD",   heightU:1, slimHalfU:false, powerW:320, heatBTU:1092, cooling:"aircooling", notes:"Serveur compute standard 1U — rack générique"},
  {id:"SAP-1000101",label:"SRV-COMPUTE-1U-HF",    heightU:1, slimHalfU:false, powerW:480, heatBTU:1638, cooling:"aircooling", notes:"Serveur compute haute fréquence 1U"},
  {id:"SAP-1000102",label:"SRV-WEB-1U-STD",       heightU:1, slimHalfU:false, powerW:260, heatBTU:887,  cooling:"aircooling", notes:"Serveur web frontal 1U, basse consommation"},
  {id:"SAP-1000103",label:"SRV-DB-1U-STD",        heightU:1, slimHalfU:false, powerW:410, heatBTU:1400, cooling:"aircooling", notes:"Serveur base de données 1U"},
  {id:"SAP-1000104",label:"SRV-CACHE-1U",         heightU:1, slimHalfU:false, powerW:290, heatBTU:990,  cooling:"aircooling", notes:"Serveur cache/Redis 1U"},
  {id:"SAP-1000105",label:"SRV-BACKUP-1U",        heightU:1, slimHalfU:false, powerW:350, heatBTU:1195, cooling:"aircooling", notes:"Serveur backup/archivage 1U"},
  {id:"SAP-1000200",label:"SRV-COMPUTE-2U-HPC",   heightU:2, slimHalfU:false, powerW:780, heatBTU:2663, cooling:"aircooling", notes:"Serveur HPC 2U — usage limité"},
  {id:"SAP-1000201",label:"SRV-STORAGE-2U",       heightU:2, slimHalfU:false, powerW:650, heatBTU:2218, cooling:"aircooling", notes:"Serveur stockage dense 2U — usage limité"},
  {id:"SAP-1000400",label:"SRV-GPU-4U-WC",        heightU:4, slimHalfU:false, powerW:2200,heatBTU:7507, cooling:"watercooling",notes:"Serveur GPU 4U watercooling — très rare"},
  {id:"SAP-1000401",label:"SRV-AI-4U-WC",         heightU:4, slimHalfU:false, powerW:3000,heatBTU:10237,cooling:"watercooling",notes:"Serveur IA/LLM 4U watercooling — très rare"}
];
// Helper : vérifier compatibilité modèle ↔ type de baie
function isModelCompatibleWithRack(model,rackType){
  var rt=rackTypePortMapping[rackType];
  if(!rt)return false;
  if(rt.halfUSlots&&!model.slimHalfU)return false;  // baie 96U 0,5U : modèle pleine largeur interdit
  if(!rt.halfUSlots&&model.slimHalfU)return false;  // baie standard : modèle slim déconseillé (trop petit)
  return true;
}

