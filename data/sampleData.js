export const rackTypePortMapping = {
  TYPE_A_48: {
    label: "Type A (48U)",
    capacityU: 48,
    mapPortByU: (u) => `A-P${String(u).padStart(2, "0")}`
  },
  TYPE_B_96: {
    label: "Type B (96U)",
    capacityU: 96,
    mapPortByU: (u) => `B-SLOT-${String(97 - u).padStart(2, "0")}`
  }
};

const rack = (id, name, rackType, servers = [], blocked = [], reserved = []) => ({
  id,
  name,
  rackType,
  servers,
  blocked,
  reserved
});

const server = (id, uStart, heightU = 1) => ({ id, uStart, heightU });

export const datacentres = [
  {
    id: "dc-paris-1",
    name: "DC Paris 1",
    racks: [
      rack(
        "R-PAR-001",
        "R-PAR-001",
        "TYPE_A_48",
        [
          server("SRV-10001", 1, 2),
          server("SRV-10024", 12, 4),
          server("SRV-10032", 26, 2),
          server("SRV-10045", 40, 1)
        ],
        [6, 7, 8],
        [30, 31]
      ),
      rack(
        "R-PAR-002",
        "R-PAR-002",
        "TYPE_A_48",
        [server("SRV-20001", 5, 2), server("SRV-20099", 18, 6)],
        [1],
        [47, 48]
      ),
      rack(
        "R-PAR-003",
        "R-PAR-003",
        "TYPE_B_96",
        [server("SRV-30001", 20, 8), server("SRV-30055", 72, 3)],
        [10, 11, 12, 13],
        [90]
      )
    ]
  },
  {
    id: "dc-lyon-1",
    name: "DC Lyon 1",
    racks: [
      rack(
        "R-LYO-011",
        "R-LYO-011",
        "TYPE_A_48",
        [server("SRV-41000", 3, 1), server("SRV-41003", 21, 4)],
        [44, 45],
        []
      ),
      rack(
        "R-LYO-012",
        "R-LYO-012",
        "TYPE_B_96",
        [server("SRV-52001", 1, 10), server("SRV-52009", 60, 8)],
        [52],
        [53, 54, 55]
      )
    ]
  }
];
