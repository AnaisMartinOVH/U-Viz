# Datacentre U VIZ (V1)

Application web légère pour visualiser des baies de datacentre et l’occupation des U.

## Fonctionnalités livrées

- Sélection d’un **Datacentre** puis d’un **Rack**
- Visualisation du contenu de la baie en U (haut vers bas)
- Statuts par U: **Libre**, **Occupé**, **Bloqué**, **Réservé**
- Support de plusieurs **types de baies** avec mapping de ports spécifique
- Standardisation d’affichage sur numéro de **U** (48U / 96U)
- Chargement d’un jeu de test depuis `data/testData.json`
- Import manuel d’un fichier `.json` depuis l’interface
- Recherche par numéro de serveur avec:
  - changement automatique de datacentre/rack
  - surbrillance de la baie et des U occupés
- Grille des baies en **3 colonnes**

## Structure

- `index.html` : UI principale
- `app.css` : style application
- `app.js` : logique métier et rendu
- `data/sampleData.js` : données d’exemple + mapping port/U
- `data/testData.json` : jeu de test réaliste (12 racks)
- `images/baie-type-exemple.png` : visuel de référence métier

## Intégrer des données de test

### Option A — chargement direct du fichier fourni

1. Cliquer sur **Charger `testData.json`**
2. Si le navigateur bloque l’accès direct (mode fichier), utiliser l’option B

### Option B — import manuel JSON (toujours disponible)

1. Cliquer sur **Importer JSON...**
2. Sélectionner votre fichier `.json` (ex: `data/testData.json`)
3. L’application valide la structure et active la nouvelle source de données

Format racine attendu:

```json
[
  {
    "id": "dc-id",
    "name": "DC Name",
    "racks": [
      {
        "id": "rack-id",
        "name": "Rack Name",
        "rackType": "TYPE_A_48",
        "servers": [{ "id": "SRV-1", "uStart": 10, "heightU": 2 }],
        "blocked": [1, 2],
        "reserved": [47, 48]
      }
    ]
  }
]
```

## Lancer l’application

Option 1 (simple):
- Ouvrir `index.html` dans un navigateur moderne.

Option 2 (recommandée, serveur local PowerShell):

```powershell
Set-Location "c:\Users\aamartin\Documents\VibeCode U VIZ"
powershell -ExecutionPolicy Bypass -File .\serve.ps1 -Port 8080
```

Puis ouvrir `http://localhost:8080`.

Option 3 (si Python est installé):

```powershell
Set-Location "c:\Users\aamartin\Documents\VibeCode U VIZ"
python -m http.server 8080
```

Puis ouvrir `http://localhost:8080`.

### Dépannage chargement des données

- En mode `file://`, certains navigateurs bloquent `fetch` local de `data/testData.json`
- Dans ce cas, utilise **Importer JSON...** (fonctionne en mode fichier)
- Le mode serveur local (`http://localhost:8080`) évite cette limitation

## Personnalisation métier

1. Adapter les types de baie dans `rackTypePortMapping` (`data/sampleData.js`)
2. Brancher votre mapping exact port ↔ U dans `mapPortByU`
3. Remplacer les datacentres/racks/serveurs d’exemple par vos données réelles
4. Ajouter les règles métier spécifiques (verrouillages, réservations, contrôles)

## Prochaine étape recommandée

- Passer à une V2 avec backend API (persistant), authentification et import de données (CSV/CMDB).
