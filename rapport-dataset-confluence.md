# U-VIZ — Rapport de couverture du dataset GRA

> Généré le 24 mars 2026 — Source : `park-gra-pour-claude-full.csv` → `data/dataset.json`

---

## 1. Source CSV

| Métrique | Valeur |
|---|---|
| Lignes totales | **104 235** |
| Serveurs uniques | **104 157** |
| Baies référencées | **2 771** |

### Répartition des états serveurs (CSV source)

| État | Nombre | % |
|---|---|---|
| `delivered` | 76 946 | 73,8 % |
| `connected` | 8 979 | 8,6 % |
| `recycled` | 8 201 | 7,9 % |
| `recyclingfailed` | 4 970 | 4,8 % |
| `checkfailed` | 3 245 | 3,1 % |
| `benchfailed` | 1 117 | 1,1 % |
| `reserved` | 409 | 0,4 % |
| `blocked` | 210 | 0,2 % |
| `hacked` | 64 | 0,1 % |
| `discoveryfailed` | 38 | < 0,1 % |
| `recycling` | 29 | < 0,1 % |
| Autres (`tocustomize`, `toreinstall`, `tobench`…) | 26 | < 0,1 % |
| **Total** | **104 235** | **100 %** |

---

## 2. Dataset final (après traitement)

| Métrique | Valeur |
|---|---|
| Salles (datacenters) | **88** |
| Baies totales | **3 168** |
| Baies **mappées** (type de câblage connu) | **3 135** — 98,9 % |
| Baies **non mappées** (câblage inconnu) | **33** — 1,1 % |
| Serveurs placés | **122 412** |

> **Note sur l'écart de volume** : le dataset contient ~18 000 serveurs de plus que le CSV source et ~400 baies supplémentaires. Cela s'explique par l'intégration d'un second fichier source pour la sous-zone G4 (script `generate-g4-dataset.ps1`), qui couvre des salles non présentes dans le CSV principal.

---

## 3. Répartition des baies par famille

| Famille | Nb baies | Caractéristiques |
|---|---|---|
| **48U** | 2 766 | Baies standard 1U — majoritaires |
| **96U** | 188 | Baies halfU (0,5U/slot) — serveurs slim |
| **12U** | 58 | Petits racks Cisco |
| **24U** | 46 | Racks Cisco / Slash2 |
| **28U** | 42 | Racks Cisco |
| **32U** | 25 | Racks Cisco |
| **44U** | 10 | Racks spécifiques |
| **Non mappées** | 33 | Type inconnu — voir §4 |
| **Total** | **3 168** | |

---

## 4. Baies non mappées (33)

Ces baies sont présentes dans le dataset avec leurs serveurs et états, mais le câblage réseau (numéro de port physique par position U) est inconnu. Elles sont visibles dans l'outil avec un badge ⚠️.

| `rack_type_id` CSV | Nb baies | Raison |
|---|---|---|
| `69` | 15 | Type non documenté |
| `1311` | 5 | Type non documenté |
| `1589` | 5 | Type non documenté |
| `129` | 3 | Type non documenté |
| *(vide)* | 3 | Champ `rack_type_id` absent du CSV |
| `2` | 2 | Type non documenté |
| **Total** | **33** | |

> Ces types n'ont pas été intégrés au mapping car le schéma de câblage n'est pas connu. Un inventaire physique ou une consultation Dremio permettrait de les compléter.

---

## 5. Couverture du mapping de ports

Le mapping de ports (position U → port switch) est défini pour **tous les types de baies mappées**. Il couvre :

- Les baies **Arista** 3 niveaux (`Ethernet1/slot/subport`) — types 96U halfU (1962, 1723) et 48U (1773, 1774)
- Les baies **Cisco** EthernetXX/Y — types 48U (13, 1816, 1817, 1905, 1906…)
- Les baies **chassis flat_48** — types 48U (98, 220, 225, 252, 267…) et variantes 96U halfU
- Les baies **slash2** (24U, format `X/Y`) et **Cisco E2** (32U)
- Les baies **12U Cisco** (type 56)

---

## 6. Lien vers l'outil

🔗 **[U-VIZ — Visualisation des baies GRA](https://lookwhatidid.ovh/p/DBxYr0Zr-Eec#UJJWtvML_CNgzVEHPo1t0O9xy_WS7N7WiRTWQjdxQGU)**

| Fonctionnalité | Disponibilité |
|---|---|
| Explorer les baies par famille / standard U | ✅ |
| Filtrer par zone / sous-zone / salle | ✅ |
| Visualiser l'occupation U par U avec port | ✅ |
| Repérer les baies non mappées | ✅ |
| Localiser un serveur par numéro | ✅ |
| Vue cross-DC (toutes salles d'une sous-zone) | ✅ |
