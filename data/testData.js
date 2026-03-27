export const testDatacentres = [
  {
    id: "dc-paris-prod",
    name: "DC Paris PROD",
    racks: [
      {
        id: "R-PAR-P-001", name: "R-PAR-P-001", rackType: "TYPE_A_48",
        servers: [
          { id: "SRV-PAR-10001", uStart: 1, heightU: 2 },
          { id: "SRV-PAR-10002", uStart: 8, heightU: 4 },
          { id: "SRV-PAR-10003", uStart: 20, heightU: 3 },
          { id: "SRV-PAR-10004", uStart: 33, heightU: 2 }
        ],
        blocked: [6, 7], reserved: [45, 46, 47, 48]
      },
      {
        id: "R-PAR-P-002", name: "R-PAR-P-002", rackType: "TYPE_A_48",
        servers: [
          { id: "SRV-PAR-11001", uStart: 4, heightU: 1 },
          { id: "SRV-PAR-11002", uStart: 10, heightU: 2 },
          { id: "SRV-PAR-11003", uStart: 14, heightU: 6 },
          { id: "SRV-PAR-11004", uStart: 30, heightU: 8 }
        ],
        blocked: [1], reserved: [39, 40]
      },
      {
        id: "R-PAR-P-003", name: "R-PAR-P-003", rackType: "TYPE_B_96",
        servers: [
          { id: "SRV-PAR-12001", uStart: 3, heightU: 10 },
          { id: "SRV-PAR-12002", uStart: 24, heightU: 6 },
          { id: "SRV-PAR-12003", uStart: 52, heightU: 12 },
          { id: "SRV-PAR-12004", uStart: 86, heightU: 4 }
        ],
        blocked: [31, 32, 33], reserved: [91, 92, 93, 94, 95, 96]
      },
      {
        id: "R-PAR-P-004", name: "R-PAR-P-004", rackType: "TYPE_A_48",
        servers: [
          { id: "SRV-PAR-13001", uStart: 2, heightU: 2 },
          { id: "SRV-PAR-13002", uStart: 12, heightU: 2 },
          { id: "SRV-PAR-13003", uStart: 22, heightU: 2 },
          { id: "SRV-PAR-13004", uStart: 42, heightU: 3 }
        ],
        blocked: [16, 17, 18], reserved: [28, 29]
      },
      {
        id: "R-PAR-P-005", name: "R-PAR-P-005", rackType: "TYPE_B_96",
        servers: [
          { id: "SRV-PAR-14001", uStart: 5, heightU: 4 },
          { id: "SRV-PAR-14002", uStart: 18, heightU: 8 },
          { id: "SRV-PAR-14003", uStart: 40, heightU: 10 },
          { id: "SRV-PAR-14004", uStart: 70, heightU: 16 }
        ],
        blocked: [60, 61], reserved: [88, 89, 90]
      },
      {
        id: "R-PAR-P-006", name: "R-PAR-P-006", rackType: "TYPE_A_48",
        servers: [], blocked: [], reserved: [1, 2, 3, 4]
      }
    ]
  },
  {
    id: "dc-lyon-preprod",
    name: "DC Lyon PREPROD",
    racks: [
      {
        id: "R-LYO-T-011", name: "R-LYO-T-011", rackType: "TYPE_A_48",
        servers: [
          { id: "SRV-LYO-21001", uStart: 6, heightU: 2 },
          { id: "SRV-LYO-21002", uStart: 15, heightU: 3 },
          { id: "SRV-LYO-21003", uStart: 26, heightU: 6 }
        ],
        blocked: [41, 42], reserved: [47, 48]
      },
      {
        id: "R-LYO-T-012", name: "R-LYO-T-012", rackType: "TYPE_B_96",
        servers: [
          { id: "SRV-LYO-22001", uStart: 1, heightU: 12 },
          { id: "SRV-LYO-22002", uStart: 28, heightU: 6 },
          { id: "SRV-LYO-22003", uStart: 46, heightU: 8 }
        ],
        blocked: [64, 65, 66], reserved: [80, 81, 82]
      },
      {
        id: "R-LYO-T-013", name: "R-LYO-T-013", rackType: "TYPE_A_48",
        servers: [
          { id: "SRV-LYO-23001", uStart: 3, heightU: 1 },
          { id: "SRV-LYO-23002", uStart: 9, heightU: 2 },
          { id: "SRV-LYO-23003", uStart: 19, heightU: 2 },
          { id: "SRV-LYO-23004", uStart: 29, heightU: 2 },
          { id: "SRV-LYO-23005", uStart: 37, heightU: 1 }
        ],
        blocked: [], reserved: [44]
      },
      {
        id: "R-LYO-T-014", name: "R-LYO-T-014", rackType: "TYPE_B_96",
        servers: [
          { id: "SRV-LYO-24001", uStart: 14, heightU: 10 },
          { id: "SRV-LYO-24002", uStart: 56, heightU: 12 },
          { id: "SRV-LYO-24003", uStart: 90, heightU: 4 }
        ],
        blocked: [68, 69, 70], reserved: [94, 95, 96]
      },
      {
        id: "R-LYO-T-015", name: "R-LYO-T-015", rackType: "TYPE_A_48",
        servers: [
          { id: "SRV-LYO-25001", uStart: 5, heightU: 4 },
          { id: "SRV-LYO-25002", uStart: 23, heightU: 5 }
        ],
        blocked: [30, 31, 32], reserved: [40, 41]
      },
      {
        id: "R-LYO-T-016", name: "R-LYO-T-016", rackType: "TYPE_B_96",
        servers: [
          { id: "SRV-LYO-26001", uStart: 8, heightU: 6 },
          { id: "SRV-LYO-26002", uStart: 36, heightU: 10 },
          { id: "SRV-LYO-26003", uStart: 74, heightU: 8 }
        ],
        blocked: [2, 3], reserved: [83, 84, 85]
      }
    ]
  }
];
