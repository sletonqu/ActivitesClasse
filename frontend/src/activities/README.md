# Documentation des activités

Ce dossier contient les activités interactives affichées dans la vue élève via `ActivityContainer.jsx`.

---

## 🧱 Contrat commun des activités

Chaque activité React reçoit généralement les props suivantes :

- `content` : configuration JSON de l'activité ;
- `student` : élève courant, ou `null` en **mode démo** ;
- `onComplete(scoreOrPayload, completionMeta)` : callback **optionnel**, appelé seulement si l'activité comporte une validation ou un score.

### Bonnes pratiques actuelles

- une activité doit fonctionner même avec un `content` vide (`{}`) en retombant sur ses valeurs par défaut ;
- si l'activité gère des niveaux, elle doit transmettre :
  - `levelKey`
  - `levelLabel`
- en mode démo, aucun résultat n'est enregistré côté application ;
- le bouton `Recommencer` doit rester utilisable en mode démo, même après validation ;
- `student` ne doit jamais être supposé obligatoire.
- le composant partagé `ActivitySummaryCard` célèbre automatiquement tout score parfait de `20 / 20` avec une animation de confettis.
- pour régler la durée de cette célébration, modifier la durée en millisecondes (`2900ms` actuellement) dans la déclaration `animation` de `.activity-summary-confetti-piece`, dans `frontend/src/index.css`.

### Compétence affichée dans les réglages

Les activités qui utilisent le bandeau `ActivityHero` peuvent recevoir une compétence dans leur contenu JSON. Le badge est visible dans l'aperçu de l'activité et masqué pendant la réalisation par un élève.

- `skill` à la racine du contenu définit la compétence générale de l'activité ;
- `levels.levelX.skill` définit une compétence propre au niveau et est prioritaire pour ce niveau ; si elle est absente ou vide, la compétence générale est utilisée ;
- la compétence peut être une chaîne ou un objet. Pour un objet, le badge affiche la première valeur textuelle non vide parmi `description`, `label` et `name`.

Exemple :

```json
{
  "skill": {
    "id": "math.addition",
    "description": "Calculer une addition"
  },
  "levels": {
    "level1": {
      "label": "Sans retenue",
      "skill": "Additionner sans retenue"
    },
    "level2": {
      "label": "Avec retenue",
      "skill": {
        "id": "math.addition.retenue",
        "description": "Additionner avec retenue"
      }
    }
  }
}
```

Le badge est mis à jour automatiquement lors d'un changement de niveau. Les activités sans compétence configurée n'affichent aucun badge supplémentaire.

### Standard interactions de placement

Pour les activités de placement (tri, association, classement), le comportement cible est désormais **hybride** :

- Drag&Drop (souris) ;
- Select&Point (sélection d'une tuile puis clic sur la cible), utile sur tablette.

Base partagée recommandée :

- `frontend/src/hooks/useHybridPlacementInteraction.js` : interaction hybride item -> cible ;
- `frontend/src/hooks/useSlotPoolPlacement.js` : logique pool/slots avec swap, retour au pool et sélection ;
- `frontend/src/components/PlacementTileButton.jsx` : primitive de tuile sélectionnable/drag ;
- `frontend/src/components/PlacementDropZone.jsx` : primitive de zone cible drop/click.

Objectif : réduire la duplication des handlers de drag/click entre activités et garder un comportement cohérent sur desktop et tactile.

Exemple de validation avec niveau :

```js
onComplete(score, {
  levelKey: currentLevel,
  levelLabel: configuredLevels[currentLevel]?.label || currentLevel,
});
```

---

## ➕ Ajouter une activité

Pour brancher une nouvelle activité dans l'application :

1. créer le composant dans ce dossier ;
2. exporter une configuration par défaut nommée ;
3. prévoir des valeurs de repli si `content` vaut `{}` ;
4. l'enregistrer dans `ActivityContainer.jsx` ;
5. l'ajouter au registre partagé dans `frontend/src/utils/activityManagement.js` ;
6. compléter dans ce même fichier `ACTIVITY_FILES` et `getDefaultActivityContentText()` ;
7. si l'activité utilise des niveaux, renvoyer aussi `levelKey` / `levelLabel` dans `onComplete(...)`.

> `ActivityContainer.jsx` ajoute aussi un bouton d'impression PDF commun à toutes les activités.

---

## Activités existantes

Les activités sont organisées par **discipline** (ex: Mathématiques, Français) et **catégorie** (ex: Nombres, Calcul, Grammaire). Cette classification peut être modifiée depuis l'espace Administration pour faciliter le filtrage dans les vues Enseignant et Élève.

### 1. `SortNumbersActivity.jsx`

**But** : ranger des nombres dans l'ordre croissant ou décroissant.

Exemple de configuration :

```json
{
  "defaultLevel": "level1",
  "levels": {
    "level1": { "label": "Niveau 1", "count": 5, "min": 1, "max": 99, "order": "asc" },
    "level2": { "label": "Niveau 2", "count": 7, "min": 1, "max": 999, "order": "asc" },
    "level3": { "label": "Niveau 3", "count": 9, "min": 1, "max": 9999, "order": "desc" }
  }
}
```

Options utiles :

- `title`
- `instruction`
- `defaultLevel`
- `levels.levelX.label`
- `levels.levelX.count`
- `levels.levelX.min`
- `levels.levelX.max`
- `levels.levelX.order` avec `asc`/`croissant` ou `desc`/`décroissant` ; les alias `sortOrder` et `direction` sont aussi acceptés
- `numbersByLevel.levelX` pour imposer une série précise

Comportement :

- interface en glisser-déposer avec en-tête, barre de progression, réserve de tuiles et zone `? < ? < ?` ou `? > ? > ?` selon l'ordre configuré ;
- tuiles légèrement inclinées grâce à une rotation aléatoire ;
- affichage des nombres avec espace comme séparateur des milliers pour les valeurs supérieures à `999` ;
- score enregistré sur 20 ;
- niveau sélectionnable ;
- renvoi du niveau au moment du `onComplete(...)`.

---

### 2. `ReadNumbersActivity.jsx`

**But** : afficher un nombre à lire à voix haute ou à observer selon le niveau choisi.

Exemple de configuration :

```json
{
  "title": "Lecture de nombres",
  "instruction": "",
  "defaultLevel": "level1",
  "levels": {
    "level1": { "label": "Niveau 1", "min": 1, "max": 99 },
    "level2": { "label": "Niveau 2", "min": 100, "max": 999 },
    "level3": { "label": "Niveau 3", "min": 1000, "max": 9999 }
  },
  "numbersByLevel": {
    "level1": [12, 45, 87],
    "level2": [124, 508],
    "level3": [1234, 4567]
  }
}
```

Options utiles :

- `title`
- `instruction`
- `defaultLevel`
- `levels.levelX.label`
- `levels.levelX.min`
- `levels.levelX.max`
- `numbersByLevel.levelX` pour proposer une liste précise de nombres

Quatre niveaux (`level1` à `level4`) sont prévus par défaut ; l'exemple ci-dessus n'en configure que trois.

Comportement :

- section `hero` avec le titre, l'instruction et les niveaux disponibles ;
- une seule tuile centrale dans la section `pool` ;
- aucun glisser-déposer, aucune zone de dépôt, aucune validation et aucun score ;
- bouton `Recommencer` pour afficher un nouveau nombre du niveau courant.

---

### 3. `MatchAdditionsActivity.jsx`

**But** : associer chaque opération (addition, soustraction) à son bon résultat.

Exemple de configuration à trois niveaux :

```json
{
  "defaultLevel": "level2",
  "levels": {
    "level1": { "label": "Niveau 1", "count": 6, "min": 1, "max": 20 },
    "level2": { "label": "Niveau 2", "count": 5, "min": 10, "max": 99 },
    "level3": { "label": "Niveau 3", "count": 4, "min": 10, "max": 999 }
  }
}
```

Champs globaux : `title`, `instruction`, `defaultLevel`, `fake` (tuile imposteur) et `skill` (compétence affichée dans les réglages).

Paramètres disponibles par niveau :

- `label` : libellé affiché pour le niveau.
- `count` : nombre de paires à associer.
- `min` : borne minimale pour le tirage aléatoire des termes.
- `max` : borne maximale pour le tirage aléatoire des termes.
- `step` *(défaut : `1`)* : pas de progression du tirage aléatoire.
- `fixedRight` *(optionnel)* : force le deuxième terme de l'opération à une valeur fixe (ex: `9`). Si défini, l'opérande devient cliquable pour afficher l'astuce de calcul par la dizaine (ex: `+ 10 - 1` pour `9`).
- `mode` *(défaut : `"addition"`)* : définit le type d'opération générée.
  - `"addition"` : les deux termes sont tirés indépendamment dans `[min, max]` avec le pas `step`.
  - `"soustraction"` : une soustraction est générée où le résultat est garanti strictement positif. Si les termes tirés sont dans le mauvais ordre, ils sont inversés.
  - `"double"` : les deux termes sont identiques (`a + a = résultat`), permettant d'associer un nombre et son double.
  - `"moitie"` : demande de trouver la moitié d'un nombre généré. Le nombre généré sera toujours rendu pair pour garantir un résultat entier. La question s'affichera sous la forme `la moitié de X`.
- `fake` *(défaut : `false`)* : si activé, ajoute une tuile imposteur (un résultat plausible mais erroné) dans la réserve pour augmenter la difficulté. Peut être défini globalement ou spécifiquement par niveau.

L'activité supporte jusqu'à **4 niveaux** (`level1` à `level4`). Les niveaux affichés sont déduits dynamiquement de ceux présents dans la configuration JSON.

---

#### Cas particulier : Associer un nombre et son double

Avec `"mode": "double"`, les deux termes de l'addition sont toujours égaux (`a + a`). Le paramètre `step` permet de contraindre les valeurs tirées.

Exemples :

```json
{
  "title": "Associe chaque nombre à son double",
  "instruction": "Fais glisser chaque résultat vers la bonne addition, puis valide.",
  "defaultLevel": "level1",
  "levels": {
    "level1": {
      "label": "Doubles de 1 à 15",
      "count": 5,
      "min": 1,
      "max": 15,
      "step": 1,
      "mode": "double"
    },
    "level2": {
      "label": "Doubles de 20 à 50 (multiples de 5)",
      "count": 5,
      "min": 20,
      "max": 50,
      "step": 5,
      "mode": "double"
    },
    "level3": {
      "label": "Doubles de 100 à 150 (pas de 50)",
      "count": 3,
      "min": 100,
      "max": 150,
      "step": 50,
      "mode": "double"
    },
    "level4": {
      "label": "Doubles de 26 à 99",
      "count": 6,
      "min": 26,
      "max": 99,
      "step": 1,
      "mode": "double"
    }
  }
}
```

Résultats produits par chaque niveau :
- **Niveau 1** (`min=1, max=15, step=1`) → 1+1=2, 2+2=4, … jusqu'à 15+15=30
- **Niveau 2** (`min=20, max=50, step=5`) → 20+20=40, 25+25=50, … jusqu'à 50+50=100
- **Niveau 3** (`min=100, max=150, step=50`) → 100+100=200, 150+150=300
- **Niveau 4** (`min=26, max=99, step=1`) → 26+26=52, 27+27=54, … jusqu'à 99+99=198

---

#### Cas particulier : Trouver la moitié d'un nombre

Avec `"mode": "moitie"`, le système génère un nombre cible (rendu pair automatiquement) et demande de glisser le résultat correspondant à sa moitié. On utilise souvent l'attribut `"fake": true` pour ajouter un intrus parmi les réponses proposées.

Exemple :

```json
{
  "title": "Associe chaque nombre à sa moitié",
  "instruction": "Fais glisser la bonne moitié vers le nombre correspondant.",
  "defaultLevel": "level1",
  "levels": {
    "level1": {
      "label": "Moitiés simples",
      "count": 4,
      "min": 10,
      "max": 50,
      "step": 2,
      "mode": "moitie",
      "fake": true
    }
  }
}
```

---

Personnalisation avancée possible via :

- `challenges`
- `challengesByLevel.level1|2|3|4`

Chaque défi suit le format :

```json
{ "id": 1, "left": 12, "right": 7, "result": 19 }
```

`id` est facultatif et `result` peut être omis : il est alors calculé comme `left + right`.

Comportement :

- score calculé automatiquement ;
- niveau transmis au backend ;
- `Recommencer` reste actif en mode démo.

---

### 4. `CountPencilsByTensActivity.jsx`

**But** : manipuler les unités, dizaines et centaines à partir de crayons groupés.

Exemple de configuration :

```json
{
  "defaultLevel": "level1",
  "levels": {
    "level1": {
      "label": "Niveau 1",
      "exerciseCount": 4,
      "minCartons": 0,
      "maxCartons": 0,
      "minPouches": 1,
      "maxPouches": 5,
      "minUnits": 0,
      "maxUnits": 9
    }
  }
}
```

Paramètres disponibles au niveau de l'activité :

- `title`, `instruction` et `defaultLevel` ;
- `inputType` : `"NumberPad"` (par défaut), `"OCR"` pour utiliser Tesseract.js ou `"MyScript"` pour la reconnaissance d'écriture manuscrite MyScript.

Paramètres disponibles par niveau :

- `exerciseCount`
- `minCartons` / `maxCartons`
- `minPouches` / `maxPouches`
- `minUnits` / `maxUnits`

Interaction actuelle :

- **clic gauche sur 10 crayons** → regroupe en **1 pochette** ;
- **clic gauche sur 10 pochettes** → regroupe en **1 carton** ;
- **double-clic sur 1 pochette** → sépare en **10 crayons** ;
- **double-clic sur 1 carton** → sépare en **10 pochettes**.

Comportement :

- score enregistré avec le niveau courant ;
- niveaux 1, 2 et 3 configurables ;
- `Recommencer` reste actif en mode démo.

---

### 5. `CompareNumbersActivity.jsx`

**But** : comparer deux nombres et, si besoin, afficher l'un des deux en écriture décomposée.

Exemple de configuration :

```json
{
  "title": "Comparaison de nombres",
  "instruction": "Observe les deux écritures puis choisis le bon signe.",
  "defaultLevel": "level3",
  "levels": {
    "level1": {
      "label": "Niveau 1",
      "min": 0,
      "max": 20,
      "allowEquality": true,
      "equalityChance": 0.2,
      "decompositionMode": "none"
    },
    "level3": {
      "label": "Niveau 3",
      "min": 100,
      "max": 999,
      "allowEquality": true,
      "equalityChance": 0.2,
      "decompositionMode": "random",
      "decompositionStyle": "moyenne"
    }
  },
  "pairsByLevel": {
    "level3": [
      { "left": 764, "right": 768, "decompositionMode": "left" },
      { "left": 493, "right": 500, "decompositionMode": "left" }
    ]
  }
}
```

Paramètres utiles :

- `title`, `instruction` et `defaultLevel` ;
- `levels.levelX.min` / `levels.levelX.max`
- `levels.levelX.allowEquality`
- `levels.levelX.equalityChance` : probabilité d'obtenir une égalité, entre `0` et `1`
- `levels.levelX.decompositionMode` : `none`, `left`, `right` ou `random`
- `levels.levelX.decompositionStyle` : `strict`/`stricte` ou `medium`/`moyenne` (ignoré si `decompositionMode` vaut `none`)
- `pairsByLevel.levelX` pour imposer des couples précis
- `pairsByLevel.levelX[].left` et `right` pour définir les deux nombres à comparer
- `pairsByLevel.levelX[].decompositionMode` pour surcharger le côté décomposé sur une paire donnée
- `pairsByLevel.levelX[].decompositionStyle` pour imposer un style précis sur une paire

Comportement :

- comparaison avec les signes `<`, `=` et `>` ;
- un des deux nombres peut être affiché sous forme de tuiles de centaines, dizaines et unités ;
- `stricte` : `763 = 700 + 60 + 3` ;
- `moyenne` : seule la partie `unités` peut dépasser 9, par exemple `752 = 700 + 40 + 12` ;
- les centaines et les dizaines restent strictement décomposées ;
- score enregistré sur 20 avec le niveau courant.

Quatre niveaux (`level1` à `level4`) sont disponibles par défaut.

---

### 6. `InteractiveWhiteboardActivity.jsx`

**But** : offrir un tableau blanc interactif pour écrire, dessiner, insérer une image puis exporter le résultat.

Fonctions principales :

- dessin libre et formes géométriques ;
- règle graduée interactive optimisée TBI avec aimantation magnétique du tracé ;
- ajout de texte et reconnaissance d'écriture cursive ;
- import d'image ;
- export JSON ;
- export PNG avec le nom de l'élève ;
- barre d'outils flottante ;
- fond quadrillé/ligné configurable.

#### Règle graduée interactive (`WhiteboardRuler.jsx`)

Le tableau blanc intègre un outil de règle géométrique interactive, conçu pour un usage tactile sur Tableau Blanc Interactif (TBI) :

- **Étalonnage métrique** : échelle calibrée à $1\text{ mm} = 5\text{ px}$ et $1\text{ cm} = 50\text{ px}$.
- **Dimensions** : longueur initiale de $10\text{ cm}$ ($500\text{ px}$), redimensionnable entre $7\text{ cm}$ ($350\text{ px}$) et $24\text{ cm}$ ($1200\text{ px}$) grâce à la poignée d'extrémité droite `⇥` ; hauteur fixe de $80\text{ px}$.
- **Positionnement par défaut** : centrée horizontalement sur l'écran et positionnée juste au-dessus de la barre d'outils (au premier affichage ou lors de la fermeture par le bouton `✕`). La règle mémorise sa position si elle est déplacée puis masquée/réaffichée depuis la barre d'outils.
- **Manipulation tactile & multi-touch** :
  - Déplacement direct : toute la surface de la règle est saisissable pour la glisser sur le tableau.
  - Poignée gauche `⦿` : ancrage au point fixe $0\text{ cm}$ pour maintenir ou déplacer d'une main.
  - Poignée droite `⤸` : poignée élargie ($56\text{ px}$) pour orienter et pivoter la règle au doigt ou au stylet.
  - Multi-touch à deux doigts simultanés : maintien au point 0 et pivotement fluide en direct sans saccade (rendu 60 FPS+).
- **Contrôle d'angle** : micro-ajustements pas à pas ($\pm 5^\circ$) et bouton de bascule rapide $0^\circ / 90^\circ$ effectuant une rotation depuis le **milieu de la règle** (le centre reste fixe à l'écran).
- **Transparence** : bouton cyclique `◐` alternant $80\% \to 50\% \to 25\% \to 100\%$ d'opacité pour observer les tracés ou fonds sous la règle.
- **Aimantation magnétique** : les tracés au crayon ou au surligneur s'aimantent automatiquement le long du bord supérieur gradué dans une zone de tolérance de $15\text{ px}$.

Exemple de configuration :

```json
{
  "defaultTitle": "Écriture du jour",
  "width": 1240,
  "height": 1754,
  "backgroundColor": "#ffffff",
  "paperStyle": "seyes",
  "defaultZoom": 2.0,
  "storageKey": "TBTS_INTERACTIVE_WHITEBOARD",
  "color-select": "blue",
  "size-select": "2"
}
```

Valeurs de `paperStyle` :

- `blank` : fond blanc
- `seyes` : lignage Seyès pour l'écriture (interlignes de $8\text{ px}$)
- `grid` : carreaux géométrie, parfaitement alignés avec la graduation de la règle : petits carreaux de $0,5\text{ cm}$ ($25\text{ px}$) et grands carreaux renforcés de $3\text{ cm}$ ($150\text{ px}$, soit 6 petits carreaux)
- `millimeter` : papier millimétré avec subdivisions à $1\text{ mm}$ ($5\text{ px}$), $5\text{ mm}$ ($25\text{ px}$) et $10\text{ mm}$ ($50\text{ px}$)

Paramètres de contenu :

- `defaultTitle` : titre initial du tableau ;
- `width` / `height` : dimensions du tableau ;
- `backgroundColor` : couleur de fond ;
- `paperStyle` : type de papier parmi les valeurs ci-dessus ; l'ancien booléen `showGrid: true` active aussi le quadrillage si `paperStyle` n'est pas défini ;
- `fontFamily` : police du texte (`Cursif`, `Cursive Standard` ou `Inter, Arial, sans-serif`) ;
- `defaultZoom` : zoom initial (valeur de la configuration par défaut : `2.0`) ;
- `storageKey` : clé de sauvegarde dans `localStorage` ;
- `color-select` : couleur initiale du crayon (`"blue"` par défaut, ex: `"blue"`, `"black"`, `"red"`, `"green"`, etc.) ;
- `size-select` : taille initiale du trait du crayon (`"2"` par défaut, ex: `"1"`, `"2"`, `"3"`, `"5"`, `"8"`, etc.).

Notes :

- `width` / `height` définissent la taille utile du tableau ;
- `storageKey` sert à la sauvegarde `localStorage` ;
- la prop `student` permet de personnaliser les exports ;
- cette activité peut être utilisée avec ou sans élève sélectionné selon le contexte.
- Utilise la dépendance npm `fabric` en version `7.4.0`.

---

### 7. `WordClassificationActivity.jsx`

**But** : classer des mots dans la bonne catégorie grammaticale.

Exemple de configuration :

```json
{
  "title": "Classe les mots dans la bonne catégorie",
  "instruction": "Fais glisser chaque mot dans la bonne catégorie.",
  "defaultLevel": "level1",
  "levels": {
    "level1": {
      "label": "Niveau 1",
      "totalWords": 10,
      "wordsPerRound": 3,
      "maxWordLevel": 2,
      "classifications": ["nom", "verbe"]
    }
  }
}
```

Paramètres :

- `title`, `instruction` et `defaultLevel` ;
- `levels.levelX.label` : libellé du niveau ;
- `totalWords`
- `wordsPerRound`
- `maxWordLevel`
- `classifications`

Natures grammaticales disponibles (valeurs recommandées pour `classifications`) :

- `nom` mais aussi `Nom masculin`, `Nom féminin`, `nom commun`
- `verbe` mais aussi `verbe 3eme groupe`, etc.
- `adverbe`
- `adjectif`
- `pronom`
- `determinant`
- `preposition`, `conjonction`, `interjection`

Comportement :

- chargement dynamique de mots depuis l'API selon le niveau et les catégories demandées ;
- classement possible par **glisser-déposer** ou par **clic** (sélection d'un mot puis d'une catégorie) ;
- tuiles de mots avec **rotation aléatoire** pour un rendu plus vivant ;
- bilan final par catégorie avec affichage des erreurs et symbole `✓` lorsqu'il n'y a aucune erreur ;
- score enregistré sur 20 avec renvoi du `levelKey` et du `levelLabel` via `onComplete(...)`.

---

### 8. `SentenceWordClassificationActivity.jsx`

**But** : analyser une ou plusieurs phrases issues de la base, puis classer uniquement certains mots dans la bonne catégorie grammaticale.

Exemple de configuration :

```json
{
  "title": "Classification des mots d'une phrase",
  "instruction": "Lis chaque phrase puis classe les mots demandés dans la bonne catégorie grammaticale.",
  "defaultLevel": "level1",
  "levels": {
    "level1": {
      "label": "Niveau 1",
      "sentenceCount": 1,
      "sourceLevel": "CE1",
      "sourceTheme": "animaux",
      "requiredNatures": ["nom", "verbe"]
    },
    "level2": {
      "label": "Niveau 2",
      "sentenceCount": 2,
      "sourceLevel": "CE1",
      "sourceTheme": "école",
      "requiredNatures": ["nom", "verbe", "determinant"]
    }
  }
}
```

Paramètres utiles :

- `title`, `instruction` et `defaultLevel` ;
- `levels[].sentenceCount`
- `levels[].sourceLevel`
- `levels[].sourceTheme`
- `levels[].requiredNatures`

Comportement :

- sélection aléatoire de phrases stockées en base avec priorité aux compteurs les plus bas ;
- filtrage optionnel par niveau, thème et natures de mots attendues ;
- affichage de la phrase en cours avec les mots à classer sous forme de petites tuiles ;
- classement par glisser-déposer ou par clic, puis passage automatique à la phrase suivante ;
- bilan final avec score sur 20 et affichage des erreurs par catégorie.

Structure des phrases en base de données (`generated_sentences`) :
Les phrases chargées depuis la base disposent d'un `payload` JSON détaillé :
- `sentence` : phrase complète avec ponctuation ;
- `level` : niveau scolaire (`"CE1"`, `"CE2"`) ;
- `theme` : thème lexical ;
- `words[]` : liste ordonnée des tokens analysés :
  - `position` : index du mot dans la phrase (à partir de 1) ;
  - `word` : mot ou signe de ponctuation ;
  - `nature` : nature grammaticale (ex. `verbe`, `nom commun`, `déterminant`, `adjectif qualificatif`) ;
  - `category` : classification (`mot variable`, `mot invariable`, `ponctuation`) ;
  - `temps` : *(spécifique aux verbes)* temps verbal identifié (`présent`, `imparfait`, `futur simple`, `passé composé`, `infinitif`) ;
  - `infinitif` : *(spécifique aux verbes)* forme à l'infinitif en minuscules (ex. `chanter`, `dormir`).

---

### 9. `FractionsVisualSelectionActivity.jsx`

**But** : reconnaître la bonne fraction à partir d'un visuel découpé en parts égales.

Exemple de configuration :

```json
{
  "title": "Reconnais la bonne fraction",
  "instruction": "Observe la figure colorée à gauche puis clique sur la fraction qui lui correspond.",
  "defaultLevel": "level1",
  "levels": {
    "level1": {
      "label": "Niveau 1",
      "answerCount": 3,
      "fractions": [
        { "numerator": 1, "denominator": 2 },
        { "numerator": 1, "denominator": 3 },
        { "numerator": 1, "denominator": 4 }
      ],
      "visualTypes": ["circle", "bar", "square"]
    },
    "level2": {
      "label": "Niveau 2",
      "answerCount": 6,
      "fractions": [
        { "numerator": 1, "denominator": 2 },
        { "numerator": 1, "denominator": 3 },
        { "numerator": 1, "denominator": 4 },
        { "numerator": 1, "denominator": 5 }
      ]
    },
    "level3": {
      "label": "Niveau 3",
      "answerCount": 6,
      "minDenominator": 2,
      "maxDenominator": 10,
      "maxNumerator": 9,
      "visualTypes": ["circle", "bar", "square"]
    }
  }
}
```

Paramètres utiles :

- `title`, `instruction` et `defaultLevel` ;
- `levels.levelX.label` : libellé du niveau ;
- `levels.levelX.answerCount` : nombre de choix de réponse ;
- `levels.levelX.fractions[]` : fractions proposées, chacune avec `numerator` et `denominator` ;
- `levels.levelX.minDenominator`, `maxDenominator` et `maxNumerator` : bornes de génération automatique si aucune liste de fractions n'est fournie ;
- `levels.levelX.visualTypes` : figures autorisées (`circle`, `bar`, `square`, ou leurs alias français `cercle`, `barre`, `carre`/`carré`).

Comportement :

- visuel affiché à gauche et réponses sur tuiles cliquables à droite ;
- fractions toujours **strictement inférieures à 1** ;
- une seule réponse correcte par série ;
- score sur 20 avec renvoi du niveau courant dans `onComplete(...)`.

---

### 10. `HomophonesActivity.jsx`

**But** : compléter des phrases à trou avec le bon homophone (mot au même son) parmi plusieurs propositions.

Exemple de configuration :

```json
{
  "title": "Homophones",
  "instruction": "Sélectionne le mot correct pour compléter la phrase.",
  "defaultLevel": "level1",
  "levels": {
    "level1": {
      "label": "es / est / et",
      "sentenceCount": 10,
      "sounds": ["es", "est", "et"]
    },
    "level2": {
      "label": "à / a / as",
      "sentenceCount": 10,
      "sounds": ["à", "a", "as"]
    },
    "level3": {
      "label": "on / ont",
      "sentenceCount": 10,
      "sounds": ["on", "ont"]
    }
  }
}
```

Paramètres :

- `title`, `instruction` et `defaultLevel` ;
- `levels.levelX.label` : libellé du niveau ;
- `sentenceCount` : nombre de phrases à compléter pour ce niveau (au moins 1) ;
- `sounds` : liste des mots/homophones proposés comme boutons (ex: `["à", "a", "as"]`).

Interaction :

- **Premier clic** : sélectionne un homophone et le **prévisualise** dans le blanc de la phrase ;
- **Deuxième clic** sur le même bouton : **valide** la réponse ;
- Si juste : message d'encouragement "Bravo ! Bonne réponse." ;
- Si faux : affichage de la bonne réponse "Erreur. La bonne réponse était : [son]".

Comportement :

- **Chargement dynamique** : les phrases sont récupérées via l'API `/api/ai/sentences-by-word` en fonction du niveau et des sons demandés ;
- **Sélection intelligente** : les phrases les moins utilisées sont prioritaires (compteur bas) pour favoriser la diversité ;
- **Gestion multi-niveaux** : le changement de niveau charge automatiquement de nouvelles phrases ;
- **Bilan des erreurs** : en cas d'erreurs, le récapitulatif final liste chaque phrase erronée avec le mot utilisé par l'élève et la bonne réponse attendue (idéal pour la consultation de la capture d'écran du résultat) ;
- Score enregistré sur 20 avec renvoi du `levelKey` et du `levelLabel` via `onComplete(...)` ;
- En mode démo (`student=null`), aucun résultat n'est enregistré et le bouton "Recommencer" reste actif.

---

### 11. `MakeChangeActivity.jsx`

**But** : préparer la somme exacte demandée en manipulant des pièces et des billets.

Exemple de configuration :

```json
{
  "title": "Le Jeu de la Monnaie",
  "instruction": "Prépare la somme demandée en utilisant le moins de pièces et billets possible.",
  "mode": "deposer",
  "defaultLevel": "level1",
  "levels": {
    "level1": {
      "label": "Euros uniquement",
      "min": 1,
      "max": 10,
      "useCents": false
    },
    "level2": {
      "label": "Euros et centimes (pas de 5)",
      "min": 11,
      "max": 40,
      "useCents": true,
      "centsStep": 5
    },
    "level3": {
      "label": "Euros et centimes (pas de 1)",
      "min": 41,
      "max": 100,
      "useCents": true,
      "centsStep": 1
    }
  }
}
```

Paramètres :

- `title`, `instruction` et `defaultLevel` ;
- `levels.levelX.label` : libellé du niveau ;
- `min` : valeur minimale de la somme à générer (en euros).
- `max` : valeur maximale de la somme à générer (en euros).
- `useCents` : `true` pour activer les centimes, `false` pour rester sur des sommes rondes en euros.
- `centsStep` : définit le multiple des centimes (`1` pour tous les centimes, `5` pour des multiples de 0,05 €).

Paramètres globaux utiles :

- `mode` : `deposer` (mode classique) ou `calculer` (mode inversé).

Comportement :

- **Rendu réaliste** : Les pièces de centimes utilisent des couleurs distinctes (cuivré pour 1c/2c/5c, doré pour 10c/20c/50c).
- **Précision** : La logique interne utilise des calculs en centimes entiers pour éviter les erreurs de virgule flottante.
- **Mode `deposer`** : L'élève reçoit un montant cible et ajoute/retire des pièces et billets depuis la réserve.
- **Mode `calculer`** : L'élève voit directement des pièces et billets déposés, puis saisit la somme via `FloatingNumberPad`.
- **Saisie décimale** : La touche `,` est affichée sur le pavé numérique uniquement si le niveau courant active `useCents`.
- **Validation** : Le bouton "Valider" compare la réponse saisie (mode `calculer`) ou la somme déposée (mode `deposer`).
- **Réinitialisation** : Le bouton "Vider" permet de retirer tout l'argent déposé pour recommencer.
- **Score** : Enregistré avec le niveau courant via `onComplete(...)`.

---

### 12. `EvenOddClassificationActivity.jsx`

**But** : classer des nombres aléatoires dans la bonne catégorie (Pair ou Impair).

Exemple de configuration :

```json
{
  "title": "Tri de nombres pairs ou impairs",
  "instruction": "Fais glisser chaque nombre dans la bonne colonne (Pair ou Impair).",
  "defaultLevel": "level1",
  "levels": {
    "level1": {
      "label": "Niveau 1",
      "totalNumbers": 10,
      "numbersPerRound": 1,
      "min": 0,
      "max": 20,
      "classifications": [
        "Pair",
        "Impair"
      ]
    },
    "level2": {
      "label": "Niveau 2",
      "totalNumbers": 12,
      "numbersPerRound": 2,
      "min": 20,
      "max": 99,
      "classifications": [
        "Pair",
        "Impair"
      ]
    },
    "level3": {
      "label": "Niveau 3",
      "totalNumbers": 15,
      "numbersPerRound": 4,
      "min": 100,
      "max": 999,
      "classifications": [
        "Pair",
        "Impair"
      ]
    }
  }
}
```

Paramètres :

- `title`, `instruction` et `defaultLevel` ;
- `levels.levelX.label` : libellé du niveau ;
- `totalNumbers` : Nombre total de nombres à trier pour le niveau.
- `numbersPerRound` : Nombre maximum de tuiles affichées simultanément dans le pool.
- `min` : Borne minimale pour la génération des nombres.
- `max` : Borne maximale pour la génération des nombres.
- `classifications` : Catégories à afficher (par défaut `["Pair", "Impair"]`).

Comportement :

- **Génération dynamique** : Les nombres sont tirés de manière aléatoire côté client selon le range `[min, max]`.
- **Rounds de jeu** : Le pool affiche `numbersPerRound` tuiles. Dès qu'un nombre est placé, il est remplacé par un nombre restant.
- **Interactions hybrides** : Support du glisser-déposer ainsi que de la sélection au clic tactile (tuile puis catégorie).
- **Affichage des erreurs** : Bilan final avec score sur 20 et affichage pour chaque catégorie des nombres mal classés ainsi que de leur catégorie attendue.
- **Mode Démo** : Si aucun élève n'est actif, l'activité tourne en mode démo et le bouton "Recommencer" est toujours accessible.

---

### 13. `NumberLineActivity.jsx`

**But** : Compléter les nombres manquants placés aléatoirement sous une droite graduée en s'aidant des repères déjà affichés au-dessus.

Exemple de configuration :

```json
{
  "title": "Droite graduée",
  "instruction": "Complète les nombres manquants placés en dessous de la droite graduée.",
  "defaultLevel": "level1",
  "levels": {
    "level1": {
      "label": "Pas de 1 (10 à 100)",
      "min": 10,
      "max": 100,
      "step": 1,
      "ticksCount": 20,
      "readonlyCount": 3,
      "inputsCount": 5
    }
  }
}
```

Paramètres :

- `title`, `instruction` et `defaultLevel` ;
- `levels.levelX.label` : libellé du niveau ;
- `min` : Borne minimale de valeur autorisée pour le tirage de la première graduation à gauche.
- `max` : Borne maximale de valeur autorisée pour la droite graduée.
- `step` : Le pas de graduation (ex: `1`, `2`, `5`, `10`, `100`).
- `ticksCount` : Nombre total de graduations affichées (défaut : `20`).
- `readonlyCount` : Nombre de repères déjà placés et visibles au-dessus de la droite (défaut : `3`).
- `inputsCount` : Nombre de repères vides à compléter en dessous de la droite (défaut : `5`).

Quatre niveaux (`level1` à `level4`) sont préconfigurés ; chaque niveau peut redéfinir ces paramètres.

Comportement :

- **Calcul de plage et contraintes** : La première graduation de gauche $V_0$ est tirée aléatoirement de sorte que $V_0 \ge \text{min}$, que $V_0$ soit un multiple de `step`, et que la dernière graduation à droite $V_{N-1} = V_0 + (ticksCount - 1) \times step \le \text{max}$. Si ces contraintes ne sont pas applicables, un message d'erreur en français s'affiche à la place de la droite graduée.
- **Tirage des repères** : Les index des repères affichés au-dessus et des repères à compléter en dessous sont tirés de manière aléatoire et sont strictement disjoints.
- **Saisie et validation** : Au clic sur une zone "?", un pavé numérique s'ouvre. Le bouton "Valider" apparaît lorsque toutes les cases sont complétées. Après validation, les réponses correctes sont affichées en vert, les incorrectes en rouge avec la bonne réponse affichée en noir sous la case.

---

### 14. `AlphabeticalSortActivity.jsx`

**But** : ranger une série de mots dans l'ordre alphabétique, en comparant les lettres selon le niveau choisi.

Exemple de configuration :

```json
{
  "title": "Classe les mots dans l'ordre alphabétique",
  "instruction": "Fais glisser chaque étiquette dans la bonne case numérotée pour ranger les mots de A à Z.",
  "defaultLevel": "level1",
  "levels": {
    "level1": { "label": "Niveau 1", "description": "Première lettre différente", "wordCount": 4 },
    "level2": { "label": "Niveau 2", "description": "Même première lettre", "wordCount": 5 },
    "level3": { "label": "Niveau 3", "description": "Mêmes deux premières lettres", "wordCount": 5 },
    "level4": { "label": "Niveau 4", "description": "Mélange des niveaux", "wordCount": 6 }
  }
}
```

Paramètres :

- `title`, `instruction` et `defaultLevel` ;
- `levels.levelX.label` : nom du niveau ;
- `levels.levelX.description` : règle de comparaison affichée ;
- `levels.levelX.wordCount` : nombre de mots à ordonner.

Les mots sont chargés depuis l'API. L'activité propose quatre niveaux et enregistre le score avec le niveau courant.

---

### 15. `ClassSoundMeterActivity.jsx`

**But** : visualiser le niveau sonore ambiant et aider la classe à respecter une durée de travail calme.

Exemple de configuration :

```json
{
  "title": "Sonomètre de Classe",
  "subtitle": "Outil visuel pour garder une ambiance de travail calme.",
  "timerMinutes": 3,
  "paletteName": "Ocean",
  "sensitivityMultiplier": 1,
  "sensitivityMin": 0.5,
  "sensitivityMax": 5
}
```

Paramètres :

- `title` et `subtitle` : titre et texte descriptif ;
- `timerMinutes` : durée du minuteur, limitée de 1 à 60 minutes ;
- `paletteName` : palette `Classique`, `Ocean` ou `Crépuscule` ;
- `sensitivityMin` et `sensitivityMax` : limites de sensibilité ;
- `sensitivityMultiplier` : sensibilité utilisée, bornée par les limites configurées.

L'activité mesure le son avec le microphone ; le navigateur doit autoriser son accès.

---

### 16. `CodeJuniorActivity.jsx`

**But** : proposer un jeu interactif pour découvrir la programmation et suivre la progression de l'élève.

Exemple de configuration :

```json
{
  "title": "Code Junior",
  "description": "Découvre la programmation en t'amusant !"
}
```

Paramètres :

- `title` : titre affiché au-dessus du jeu ;
- `description` : texte descriptif affiché sous le titre.

Ces champs sont facultatifs et reprennent leurs valeurs par défaut s'ils sont absents.

---

### 17. `VerbEndingCompletionActivity.jsx`

**But** : choisir la terminaison correcte d'un verbe selon sa terminaison à l'infinitif (ex: verbes en `-er`, en `-ir`) pour compléter une phrase.

Exemple de configuration :

```json
{
  "title": "Verbes finissant par 'er'",
  "instruction": "Sélectionne la terminaison correcte pour compléter le verbe dans la phrase.",
  "infinitiveEnding": "er",
  "defaultLevel": "level1",
  "levels": {
    "level1": { "label": "Niveau 1", "sentenceCount": 4, "conjugatedEndings": ["es", "ent"] },
    "level2": { "label": "Niveau 2", "sentenceCount": 6, "conjugatedEndings": ["e", "es", "ent"] },
    "level3": { "label": "Niveau 3", "sentenceCount": 8, "conjugatedEndings": ["e", "es", "ez", "ent"] }
  }
}
```

Paramètres :

- `title`, `instruction` et `defaultLevel` ;
- `infinitiveEnding` *(défaut : `""`)* : terminaison du verbe à l'infinitif recherchée dans la base de données (ex: `"er"` pour chercher `manger`, `"ir"` pour chercher `courir`, ou `""` pour accepter tous les verbes) ;
- `tense` *(ou `temps`, défaut : `""`)* : temps du verbe recherché dans la base de données (ex: `"présent"`, `"imparfait"`, `"futur"`, ou `""` pour accepter tous les temps) ;
- `levels.levelX.label` : nom du niveau ;
- `levels.levelX.sentenceCount` : nombre de phrases de la série ;
- `levels.levelX.conjugatedEndings` : liste des terminaisons attendues des verbes conjugués proposées à l'élève.

Les phrases sont chargées depuis la base selon la terminaison d'infinitif, le temps du verbe et les terminaisons conjuguées demandées. Le score est enregistré sur 20 avec le niveau courant. En cas d'erreurs, le récapitulatif final liste chaque phrase erronée avec le verbe complété par l'élève et la forme attendue (idéal pour la consultation de la capture d'écran du résultat).

---

### 18. `VerbConjugationActivity.jsx`

**But** : conjuguer les verbes **être** et **avoir** au **présent**, au **futur** ou à **l'imparfait** de l'indicatif en déplaçant des étiquettes ou en écrivant la réponse.

Exemple de configuration :

```json
{
  "title": "Conjugaison : être et avoir",
  "instruction": "Complète la conjugaison du verbe avec les bonnes formes.",
  "verb": "être",
  "tense": "present",
  "randomOrder": false,
  "target": "verb",
  "mode": "drag",
  "defaultLevel": "level1",
  "levels": {
    "level1": {
      "label": "Niveau 1",
      "verb": "être",
      "tense": "present",
      "randomOrder": false,
      "target": "verb",
      "mode": "drag",
      "instruction": "Déplace les étiquettes de verbes en rouge pour compléter la conjugaison dans l'ordre."
    },
    "level2": {
      "label": "Niveau 2",
      "verb": "être",
      "tense": "present",
      "randomOrder": true,
      "target": "verb",
      "mode": "drag",
      "instruction": "Déplace les étiquettes de verbes en rouge pour compléter la conjugaison dans le désordre."
    },
    "level3": {
      "label": "Niveau 3",
      "verb": "être",
      "tense": "present",
      "randomOrder": true,
      "target": "pronoun",
      "mode": "drag",
      "instruction": "Déplace les étiquettes de pronoms en violet devant chaque verbe conjugué."
    },
    "level4": {
      "label": "Niveau 4",
      "verb": "être",
      "tense": "present",
      "randomOrder": false,
      "target": "verb",
      "mode": "input",
      "instruction": "Écris au clavier le verbe conjugué qui correspond à chaque pronom."
    }
  }
}
```

Paramètres :

- `verb` : `'être'`, `'avoir'`, `'verbe 1er groupe'` ou `'verbe du 1er groupe'` (ainsi que les variantes comme `'premier groupe'`, ou un verbe spécifique en `-er` tel que `'chanter'`, `'manger'`, `'tracer'`) ;
- `tense` (ou `temps`) : `'present'`, `'futur'` ou `'imparfait'` (définit le temps de conjugaison) ;
- `randomOrder` : `false` (ordre canonique `je, tu, il/elle, nous, vous, ils/elles`) ou `true` (ordre aléatoire des pronoms/verbes) ;
- `target` : `'verb'` (verbes à placer/écrire) ou `'pronoun'` (pronoms à placer/écrire) ;
- `mode` : `'drag'` (glisser-déposer ou clic hybride des étiquettes depuis le pool) ou `'input'` (saisie au clavier directement dans les cases) ;
- `defaultLevel` : niveau sélectionné par défaut (`level1` à `level4`).

Temps et verbes supportés :
- **Verbes auxiliaires** :
  - **Présent** : *être* (`suis, es, est, sommes, êtes, sont`) / *avoir* (`ai, as, a, avons, avez, ont`) ;
  - **Futur** : *être* (`serai, seras, sera, serons, serez, seront`) / *avoir* (`aurai, auras, aura, aurons, aurez, auront`) ;
  - **Imparfait** : *être* (`étais, étais, était, étions, étiez, étaient`) / *avoir* (`avais, avais, avait, avions, aviez, avaient`).
- **Verbes du 1er groupe (`verb: "verbe du 1er groupe"` ou `"verbe 1er groupe"`) aux 3 temps (présent, imparfait, futur)** :
  - Récupération aléatoire d'un verbe dans la base de données via la route `/api/words?nature=verbe 1er groupe` (avec repli local si hors-ligne) ;
  - **Présent** : terminaisons `-e, -es, -e, -ons, -ez, -ent` (ou `-eons` pour les verbes en `-ger`, et `ç` pour les verbes en `-cer` devant le `o` : `tra[ç][ons]`) ;
  - **Imparfait** : terminaisons `-ais, -ais, -ait, -ions, -iez, -aient` :
    - Verbes en `-ger` (ex: *manger*) : ajout d'un `e` muet devant `a` (`mang[eais]`, `mang[eais]`, `mang[eait]`, `mang[eaient]`), mais `mang[ions]`, `mang[iez]` devant `i` ;
    - Verbes en `-cer` (ex: *tracer*) : cédille sous le `c` devant `a` (`tra[ç][ais]`, `tra[ç][ais]`, `tra[ç][ait]`, `tra[ç][aient]`), mais sans cédille devant `i` (`trac[ions]`, `trac[iez]`) ;
  - **Futur simple** : radical = infinitif entier (`chanter`, `manger`, `tracer`), terminaisons `-ai, -as, -a, -ons, -ez, -ont` (`chanter[ai]`, `manger[ai]`, `tracer[ai]`) ;
  - Étiquettes du pool contenant uniquement les terminaisons correspondantes sans le radical ;
  - Une fois l'étiquette placée dans la case de dépôt, affichage du verbe complet combinant le radical légèrement moins gras et la terminaison légèrement plus grasse (avec cédille mise en valeur) ;
  - Affichage du radical avec pointillés (ex: `chant...`, `manger...`, `traç...`) dans la case vide et comme placeholder de saisie ;
  - Élision automatique du pronom `j'` devant une voyelle ou un h muet (ex: *aimer*, *écouter*) à tous les temps (`j'aime`, `j'aimais`, `j'aimerai`) ;
  - **Exclusion des verbes pronominaux** : les verbes précédés d'un `s'` (ex: *s'envoler*, *s'amuser*) ou de `se` sont automatiquement ignorés lors de la sélection aléatoire et de la validation ;
  - Au **Niveau 3** (placement des pronoms), tolérance ergonomique acceptant indifféremment :
    - `je` ou `il / elle` au présent pour les verbes du 1er groupe (`chante`) ;
    - `je` ou `tu` à l'imparfait pour tous les verbes (`chantais`, `étais`, `avais`) ;
  - Bouton **Recommencer** : tire un nouveau verbe aléatoire dans la base de données à chaque nouvelle partie.

Niveaux prédéfinis :

- **Niveau 1** : pronoms dans l'ordre classique, verbes à compléter avec étiquettes rouges pulsantes à droite ;
- **Niveau 2** : pronoms dans un ordre aléatoire, verbes à compléter avec étiquettes rouges pulsantes à droite ;
- **Niveau 3** : verbes dans un ordre aléatoire, pronoms à compléter avec étiquettes violettes pulsantes à droite ;
- **Niveau 4** : verbes à écrire au clavier (cases avec pulsation rouge), pas d'étiquettes à placer.

Code couleur et animations :

- Les pronoms sont affichés en **violet** (`bg-purple-100 text-purple-800` et `animate-pulse-slow-purple`) ;
- Les verbes sont affichés en **rouge** (`bg-red-100 text-red-700` et `animate-pulse-slow-red`) avec terminaisons et particularités en gras ;
- Le choix du verbe (*être*, *avoir*, ou *verbe 1er groupe*) et du temps peut être défini globalement ou par niveau.

---

### 23. `VerbEndingCompletionActivity.jsx`

**Discipline** : Français  
**Catégorie** : Conjugaison / Orthographe  
**But** : compléter la terminaison d'un verbe conjugué dans une phrase en choisissant parmi les terminaisons autorisées.

Exemple de configuration :

```json
{
  "title": "Terminaison des verbes",
  "instruction": "Sélectionne la terminaison correcte pour compléter le verbe dans la phrase.",
  "infinitiveEnding": "er",
  "tense": "present",
  "strict": false,
  "defaultLevel": "level1",
  "levels": {
    "level1": {
      "label": "Niveau 1",
      "sentenceCount": 4,
      "conjugatedEndings": ["es", "ent"]
    },
    "level2": {
      "label": "Niveau 2",
      "sentenceCount": 6,
      "conjugatedEndings": ["e", "es", "ent"]
    },
    "level3": {
      "label": "Niveau 3",
      "sentenceCount": 8,
      "conjugatedEndings": ["e", "es", "ez", "ent"]
    }
  }
}
```

Options utiles :

- `infinitiveEnding` (global ou par niveau, optionnel, par défaut `""`) : filtre les verbes dont l'infinitif se termine par cette chaîne (ex: `"er"`, `"ir"`). Si vide `""`, accepte tous les verbes.
- `tense` ou `temps` (global ou par niveau, optionnel, par défaut `""`) : filtre les verbes sur le temps (ex: `"present"`, `"futur"`, `"imparfait"`, `"passe compose"`). Insensible à la casse et aux accents.
- `strict` ou `strictConstraints` (booléen, optionnel, par défaut `false`) :
  - `false` (souple) : sélectionne au moins une phrase par terminaison disponible en base de données, adapte le nombre si nécessaire et ne bloque pas l'activité.
  - `true` (strict) : bloque l'activité avec un message d'erreur explicite si une des terminaisons demandées n'a aucune phrase en base de données ou si le nombre total de phrases demandées (`sentenceCount`) n'est pas atteint.
- `levels.levelX.conjugatedEndings` (obligatoire par niveau) : liste des terminaisons attendues pour les verbes conjugués (ex: `["es", "ent"]`).
- `levels.levelX.sentenceCount` : nombre de phrases à proposer dans la manche.
- `levels.levelX.label` : intitulé lisible du niveau.
- `defaultLevel` : niveau pré-sélectionné à l'ouverture.

---

### 24. `HomophonesActivity.jsx`

**Discipline** : Français  
**Catégorie** : Orthographe grammaticale  
**But** : compléter la phrase en sélectionnant le bon homophone grammatical (ex: *a / à*, *est / es / et*, *on / ont*).

Exemple de configuration :

```json
{
  "title": "Homophones",
  "instruction": "Sélectionne le mot correct pour compléter la phrase.",
  "strict": false,
  "defaultLevel": "level1",
  "levels": {
    "level1": {
      "label": "es / est / et",
      "sentenceCount": 10,
      "sounds": ["es", "est", "et"]
    },
    "level2": {
      "label": "à / a / as",
      "sentenceCount": 10,
      "sounds": ["à", "a", "as"]
    },
    "level3": {
      "label": "on / ont",
      "sentenceCount": 10,
      "sounds": ["on", "ont"]
    }
  }
}
```

Options utiles :

- `strict` ou `strictConstraints` (booléen, optionnel, par défaut `false`) :
  - `false` (souple) : garantit la présence d'au moins une phrase pour chaque homophone disponible en base de données avec une répartition équilibrée (round-robin), et ne bloque pas si certaines phrases manquent.
  - `true` (strict) : bloque l'activité avec un message d'erreur explicite si l'un des homophones demandés n'a aucune phrase en base de données (Cas 2) ou si le nombre total de phrases demandées (`sentenceCount`) n'est pas atteint (Cas 3).
- `levels.levelX.sounds` : liste des homophones à différencier (ex: `["es", "est", "et"]`).
- `levels.levelX.sentenceCount` : nombre de phrases à proposer dans la manche.
- `levels.levelX.label` : intitulé lisible du niveau.
- `defaultLevel` : niveau pré-sélectionné à l'ouverture.

---

### 25. `WriteFractionsActivity.jsx`

**Discipline** : Mathématiques  
**Catégorie** : Nombres et calculs / Fractions  
**But** : observer des disques fractionnés en parts égales et écrire la fraction correspondante (nombre de parts coloriées au numérateur, nombre total de parts au dénominateur).

Exemple de configuration JSON :

```json
{
  "title": "Écris les fractions",
  "instruction": "Écris la fraction qui correspond à chaque dessin (le nombre de parts coloriées en haut, le nombre total de parts en bas).",
  "skill": "Écrire une fraction et identifier le numérateur et le dénominateur",
  "defaultLevel": "level2",
  "levels": {
    "level1": {
      "label": "Niveau 1",
      "skill": "Identifier le numérateur d'une fraction",
      "cardCount": 6,
      "prefillDenominator": true,
      "fractions": [
        { "numerator": 1, "denominator": 2, "color": "#0ea5e9" },
        { "numerator": 2, "denominator": 3, "color": "#8b5cf6" },
        { "numerator": 3, "denominator": 4, "color": "#22c55e" },
        { "numerator": 2, "denominator": 5, "color": "#f97316" },
        { "numerator": 4, "denominator": 6, "color": "#ec4899" },
        { "numerator": 1, "denominator": 4, "color": "#ef4444" }
      ]
    },
    "level2": {
      "label": "Niveau 2",
      "skill": "Écrire une fraction (numérateur et dénominateur)",
      "cardCount": 9,
      "prefillDenominator": false,
      "fractions": [
        { "numerator": 4, "denominator": 5, "color": "#8b5cf6" },
        { "numerator": 3, "denominator": 6, "color": "#f97316" },
        { "numerator": 2, "denominator": 6, "color": "#ec4899" },
        { "numerator": 3, "denominator": 6, "color": "#22c55e" },
        { "numerator": 2, "denominator": 3, "color": "#0ea5e9" },
        { "numerator": 6, "denominator": 10, "color": "#be185d" },
        { "numerator": 2, "denominator": 4, "color": "#ef4444" },
        { "numerator": 2, "denominator": 8, "color": "#eab308" },
        { "numerator": 1, "denominator": 6, "color": "#b45309" }
      ]
    },
    "level3": {
      "label": "Niveau 3",
      "skill": "Identifier et écrire des fractions variées",
      "cardCount": 9,
      "prefillDenominator": false,
      "minDenominator": 3,
      "maxDenominator": 12,
      "fractions": []
    }
  }
}
```

#### Options de configuration utiles :

- `title` : Titre de l'activité affiché dans le bandeau `ActivityHero`.
- `instruction` : Consigne textuelle pour l'élève.
- `skill` (global ou par niveau) : Compétence pédagogique affichée dans le badge vert de réglages (mode démo).
- `defaultLevel` : Clé du niveau sélectionné par défaut (`"level1"`, `"level2"`, `"level3"`).
- `levels.levelX.label` : Nom lisible du niveau (ex: `"Niveau 1"`, `"Débutant"`, etc.).
- `levels.levelX.cardCount` : Nombre de cartes/figures affichées dans la grille (ex: 6 ou 9).
- `levels.levelX.prefillDenominator` : Si `true`, le dénominateur est déjà pré-rempli et grisé (l'élève n'a que le numérateur à dénombrer). Idéal pour un apprentissage progressif.
- `levels.levelX.fractions[]` : Liste fixe de fractions composées de :
  - `numerator` : nombre de parts coloriées ;
  - `denominator` : nombre total de parts du disque ;
  - `color` (optionnel) : code hexadécimal de la couleur des parts coloriées.
- `levels.levelX.minDenominator` et `maxDenominator` : bornes pour la génération aléatoire automatique de fractions (utilisé si `fractions` est vide).

#### Fonctionnalités & ergonomie :

- **Rendu vectoriel des disques** : Dessin SVG dynamique avec quartiers contigus, point de départ aléatoire sur le cercle et sens de remplissage horaire ou anti-horaire aléatoire.
- **Paramètres visuels centralisés (`PIE_STYLE`)** : Séparations sombres nettes (`#334155`), fond blanc pour les parts non coloriées et contour extérieur précis pour un dénombrement aisé par les enfants.
- **Pavé numérique tactile flottant (`FloatingNumberPad`)** : S'ouvre automatiquement au clic/focus sur une case de numérateur ou dénominateur pour faciliter la saisie sur tablette, avec navigation avant/arrière (`<`, `>`, `=`).
- **Barre de progression dynamique (`ActivityStatus`)** : Positionnée sous l'en-tête, elle avance en temps réel à chaque case complétée.
- **Notation scolaire sur 20** : Calcul du score normalisé sur 20 ($\text{correctCount} / \text{total} \times 20$), détails des fractions réussies et erreurs, célébration de confettis en cas de score parfait (20/20).
- **Mode Démo (`student = null`)** : Aucun appel réseau d'enregistrement, affichage des badges pédagogiques et boutons de niveaux, bouton « Recommencer » toujours actif.

---

### 26. `FindVerbAndInfinitiveActivity.jsx`

Activité interactive de grammaire permettant d'identifier le ou les verbes conjugués dans des phrases et, selon le niveau, d'écrire leur forme à l'infinitif. Les phrases proviennent de la base de données (`/api/ai/generated-sentences/practice`).

#### Objectifs pédagogiques :
- Identifier la fonction et la nature du verbe au sein de la phrase.
- Associer un verbe conjugué à son infinitif.
- Développer la précision orthographique (avec tolérance pédagogique sur les accents, tout en rappelant la graphie exacte).

#### Niveaux proposés :
1. **Niveau 1** : L'élève clique sur le verbe dans la phrase (la phrase ne contient qu'un seul verbe). Aucun infinitif n'est demandé.
2. **Niveau 2** : La phrase ne contient qu'un seul verbe. L'élève identifie le verbe en cliquant dessus, puis saisit son infinitif dans la case qui apparaît sous le mot. Les erreurs d'accents sont tolérées pour l'attribution des points, tout en signalant la correction exacte.
3. **Niveau 3** : Les phrases peuvent contenir plusieurs verbes, mais ce n'est pas obligatoire pour toutes les phrases (au moins 20%, soit 2 sur 10 dans une série de 10 phrases, contiennent au moins deux verbes). L'élève identifie chaque verbe et saisit son infinitif.

#### Configuration JSON type :

```json
{
  "title": "Trouver le verbe et son infinitif",
  "instruction": "Trouve le ou les verbes dans chaque phrase et écris leur infinitif.",
  "sentenceCount": 10,
  "defaultLevel": "level1",
  "levels": {
    "level1": {
      "label": "Niveau 1",
      "sentenceCount": 10,
      "verbCount": "single",
      "askInfinitive": false,
      "instruction": "Clique sur le verbe dans chaque phrase pour le sélectionner, puis valide."
    },
    "level2": {
      "label": "Niveau 2",
      "sentenceCount": 10,
      "verbCount": "single",
      "askInfinitive": true,
      "instruction": "Clique sur le verbe et écris son infinitif dans la case sous le mot, puis valide."
    },
    "level3": {
      "label": "Niveau 3",
      "sentenceCount": 10,
      "verbCount": "multiple",
      "minMultiVerbsRatio": 0.2,
      "askInfinitive": true,
      "instruction": "Trouve le ou les verbes de chaque phrase et écris leur infinitif dans chaque case, puis valide."
    }
  }
}
```

#### Fonctionnalités & ergonomie :
- **Sélection interactive et validation rapide** : Chaque mot de la phrase est un bouton cliquable. Les ponctuations sont automatiquement ignorées. Un premier clic sélectionne le verbe, et un **second clic sur le verbe sélectionné valide immédiatement la réponse** (similaire au raccourci clavier Entrée), ce qui permet aux élèves de répondre rapidement.
- **Champ d'infinitif contextuel** : Aux niveaux 2 et 3, le champ de saisie apparaît sous le mot dès qu'il est sélectionné par l'élève.
- **Validation étape par étape** : L'élève valide chaque phrase (par second clic, Entrée ou bouton « Valider »), observe la correction détaillée (verbes trouvés, verbes oubliés, mots non-verbes sélectionnés à tort, corrections d'infinitif et rappels d'accents), puis clique sur « Suivant » pour continuer.
- **Score normalisé sur 20** : Calculé proportionnellement au nombre total de points possibles ($\text{score} = \text{round}((\text{pointsObtenus} / \text{pointsPossibles}) \times 20)$). Chaque verbe trouvé vaut 1 point, et chaque infinitif correct (même avec accent manquant) vaut 1 point.
- **Résumé et rappels d'accents** : En fin d'activité, affichage du score sur 20, des statistiques, de la liste des erreurs éventuelles et d'un bloc récapitulatif bienveillant rappelant l'orthographe exacte des infinitifs où un accent manquait.
- **Mode Démo (`student = null`)** : Aucun résultat envoyé au backend, bouton « Recommencer » disponible à tout moment.

---

### 27. `VocabularyLearningActivity.jsx`

**Discipline** : Français  
**Catégorie** : Lexique / Vocabulaire (avec répétition espacée et génération IA)  
**But** : découvrir des mots nouveaux illustrés et définis simplement, les employer dans 2 phrases en contexte, puis les ancrer à long terme grâce à un algorithme de répétition espacée en jours d'école (J+1, J+3, J+7, J+14, J+30, J+60).

#### Configuration JSON type :

```json
{
  "title": "Apprentissage du vocabulaire",
  "skill": "Comprendre, retenir et utiliser des mots nouveaux en contexte",
  "instruction": "Observe bien la carte de découverte ou la question, puis clique sur le bon mot !",
  "defaultLevel": "level1",
  "level": "CE1",
  "wordCount": 10,
  "maxRevisionsPerSession": 6,
  "evaluationSentenceCount": 6,
  "sequenceId": null,
  "levels": {
    "level1": {
      "label": "CE1",
      "schoolLevel": "CE1",
      "wordCount": 10,
      "maxRevisionsPerSession": 6,
      "skill": "Comprendre et mémoriser le vocabulaire CE1 en contexte"
    },
    "level2": {
      "label": "CE2",
      "schoolLevel": "CE2",
      "wordCount": 10,
      "maxRevisionsPerSession": 6,
      "skill": "Comprendre et mémoriser le vocabulaire CE2 en contexte"
    }
  }
}
```

#### Fonctionnalités & ergonomie :
- **Session adaptative mixte (10 mots par défaut, configurable)** : Combine automatiquement jusqu'à `maxRevisionsPerSession` (`6` par défaut) mots en retard de révision avec au moins `4` nouveaux mots à découvrir (ou jusqu'à 100 % de révision si tous les mots ont été découverts).
- **Phase Découverte (`phase === "discovery"`)** :
  - **Carte Découverte** (mot + nature grammaticale + illustration + définition simple) + bouton « 👍 J'ai compris, je teste dans 2 phrases ! ».
  - **2 phrases à trous (`_____`)** avec QCM à 3 choix (le mot cible + 2 intrus de même nature grammaticale).
  - Un mot passe au statut **Appris (`🔁`)** uniquement s'il obtient **2/2 sans aucune erreur**.
- **Phase Révision (`phase === "revision"`)** :
  - **3 étapes de rappel actif** : 1 QCM de définition illustrée (sans afficher le mot) + 2 phrases à trous.
  - **Répétition espacée infinie en jours d'école (lundi-vendredi)** : paliers `[1, 3, 7, 14, 30, 60]`. Après 3 révisions parfaites consécutives (`3/3`), le mot obtient le badge **Maîtrisé `👑`** tout en restant révisé périodiquement.
- **Feedback immédiat et 2e chance** : 1er essai juste = `1 pt` (vert) ; 1er essai faux = opción barrée + 2e chance ; 2e essai juste = `0,5 pt` (orange) ; 2e échec = `0 pt` et affichage de la bonne réponse.
- **Mode Démo (`student = null`)** :
  - Un bloc dédié (`#vocabulary-learning-demo-sequences`) apparaît centré dans l'en-tête `#vocabulary-learning-workspace-header` et liste de gauche à droite, dans leur ordre de tri, toutes les séquences **actives** du niveau sélectionné (première séquence sélectionnée par défaut).
  - Le parcours d'apprentissage adaptatif (révisions SRS, notation et écran récapitulatif final) est désactivé : l'enseignant visualise uniquement la **phase découverte complète** (carte de découverte + les 2 phrases à trous QCM) sur **tous les mots** de la séquence choisie dans leur ordre de position, avec navigation libre **Précédent / Suivant** (`←` / `→`) et retour au premier mot via **Recommencer** (`↻`).
- **Outils Enseignant / Admin (`VocabularyCreatorPanel`)** :
  - Génération IA des définitions, des 2 phrases complètes (intégrées dans `generated_sentences` avec `type = 'vocabulaire'`), des 2 intrus et des illustrations (ou import externe Drag & Drop / Parcourir dans le dossier dédié `/app/data/vocabulary-images/`).
  - **Vue Évaluation sur cahier (`VocabularyEvaluationView`)** : affiche tous les mots de la séquence en en-tête et tire aléatoirement `6` phrases à trous (configurable) à recopier dans le cahier (sans calcul de score).
  - **Suivi de classe, liens Mode Focus et réinitialisation de début d'année (`VocabularyReviewDashboard`)**.



