# Audit technique & Feuille de route — *ActivitesClasse*

*Dernière mise à jour : 5 décembre 2026 — intégrant les arbitrages validés pour le cycle CE1–CE2, l'usage hybride TBI local / tablettes via ngrok, la standardisation visuelle et ergonomique des activités sur TBI (1024x768) et la mise en place du suivi d'atelier (Niveau 1).*

Cet audit s'appuie sur l'inspection du code source (backend Express/SQLite, frontend React/Vite/Tailwind, configuration Docker et documentation) et sur l'exécution complète des suites de tests (`72/72` tests backend via `node --test`, `189/189` tests frontend sur `22` fichiers via `vitest run`).

---

## Décisions actées (Cadrage produit & technique)

1. **Niveaux scolaires** : maintien exclusif sur **CE1–CE2**.
2. **Contexte réseau & sécurité** :
   - Le PC de l'enseignante (connecté au TBI) fait tourner l'application localement (parfois **sans Internet**) en mode démo ou groupe sans aucune restriction ni blocage de mot de passe.
   - Les **tablettes individuelles en atelier (Mode Focus)** passent par Internet via `ngrok` → **accès strictement isolé au seul mode Focus** par jetons signés HMAC-SHA256 (valables 24h), avec blocage étanche (403 Forbidden) des vues et APIs de gestion Enseignant/Admin/Résultats.
3. **Priorité technique immédiate** : corriger les points bloquants (CSV, cascades, bugs IA/SQLite, fuite de mots de passe) et assainir la structure du code ; **ne pas basculer le frontend Docker sur un build de production pour le moment**.
4. **Configuration des activités** : conservation du **paramétrage par JSON** (pas d'éditeur graphique à court terme).
5. **Priorités fonctionnelles** : outils d'atelier sur tablettes (**suivi en direct**, **parcours séquencés**), **progression participative** en atelier, **mode de classement alternatif** (tout en conservant le classement actuel) et enrichissement de [TODO.md](../TODO.md) pour le CE1–CE2.

---

## Synthèse des priorités techniques (P0 → P2)

| Priorité | Domaine | Constat vérifié | Impact / Action recommandée |
| :--- | :--- | :--- | :--- |
| **P0** | Persistance / CSV | **[RÉSOLU]** Export/import CSV global incompatible | Alignement des 25 colonnes (`color` et IDs inclus), fonction `buildGlobalCsvRow`, mapping dynamique d'IDs/réconciliation, transaction SQLite et tests round-trip validés ([export.js](../backend/routes/export.js), [import.js](../backend/routes/import.js), [export_import.test.js](../backend/routes/export_import.test.js)). |
| **P0** | Sécurité réseau & Exposition `ngrok` | **[RÉSOLU]** Exposition des vues d'administration et de l'annuaire complet via le tunnel ngrok | Accès ngrok restreint au mode Focus par jetons signés HMAC-SHA256 (valables 24h), blocage 403 des vues et APIs d'administration, garde de routes frontend (`RestrictedRouteGuard`), écran d'attente d'atelier sécurisé et bascule Réseau Local / Tablettes Internet dans `WorkshopManagementPanel` ([focusToken.js](../backend/utils/focusToken.js), [restrictExternalAccess.js](../backend/middlewares/restrictExternalAccess.js), [RestrictedRouteGuard.jsx](../frontend/src/components/RestrictedRouteGuard.jsx)). |
| **P1** | Bugs métier & Intégrité | **[RÉSOLU]** Regex double-échappée dans l'enrichissement verbes ([ai.js](../backend/routes/ai.js#L2130)) ; index unique global `(name, firstname)` ([init_db.sql](../backend/init_db.sql#L37-L38)), cascades côté client + `screenshots/` orphelins | Corrigé `/\bverbe\b/` ; scoper l'unicité élève à `(class_id, name, firstname)`, déplacer les cascades en SQLite transactionnel et supprimer les fichiers disque associés. |
| **P1** | Perf & Maintenabilité | **[PARTIELLEMENT RÉSOLU]** Code-splitting restauré sur `/teacher` et `/admin` via [registry.js](../frontend/src/activities/registry.js) + `activities/defaults/*.defaults.js` (`-61 %` sur `/teacher`, `-58 %` sur `/admin`) ; vues [AdminView.jsx](../frontend/src/views/AdminView.jsx) (`1 092 → 213` l.) et [TeacherView.jsx](../frontend/src/views/TeacherView.jsx) (`1 175 → 307` l.) allégées avec panneaux autonomes + [ActivityFormFields.jsx](../frontend/src/components/ActivityFormFields.jsx) ; restent les monolithes [ai.js](../backend/routes/ai.js) (2 478 l.) et les activités > 1 000 l. ([InteractiveWhiteboardActivity.jsx](../frontend/src/activities/InteractiveWhiteboardActivity.jsx) 3 198 l., etc.) | Découper `ai.js` et séparer la logique pure (`*.engine.js`) des grosses activités. |
| **P2** | Qualité, Ergonomie & Tests | **[RÉSOLU]** Ergonomie TBI 1024x768, fusion Hero/Status, uniformisation des IDs `*-status` et composant standardisé `ActivityFeedbackMessage` ; Vitest en `environment: "node"` ([vite.config.mjs](../frontend/vite.config.mjs#L31-L34)), `isFocusedMode` géré dans 2 activités sur 22 + contournement CSS ([StudentView.jsx](../frontend/src/views/StudentView.jsx#L770), [index.css](../frontend/src/index.css#L322-L324)) | Conteneur 100% hauteur sans scroll sur TBI, fusion Hero/Status (`gap: 0`), 100% des jauges harmonisées en `*-status`, création de `ActivityFeedbackMessage` au-dessus des actions, calage des actions (`mt-auto !important`) et règles CSS globales d'espacement (`mt-2 = 8px`) ; 180 tests frontend passants. Reste à ajouter le hook commun `useActivityLifecycle` et les tests d'interactions DOM avec `jsdom` + `@testing-library/react`. |

---

## Partie 1 — Audit technique détaillé : Bugs, Structure & Maintenabilité

### 1. Bugs concrets et fragilités de données

1. **[RÉSOLU] Export / Import CSV global incompatible (P0)**
   - Corrigé : Alignement à **25 colonnes**, fonction `buildGlobalCsvRow(data, headers)`, intégration de `color`, mapping dynamique et réconciliation relationnelle des clés étrangères (anciennes bases et bases neuves), transaction SQLite transactionnelle atomique (`BEGIN` / `COMMIT` / `ROLLBACK`), et couverture par test automatisé round-trip ([backend/routes/export_import.test.js](../backend/routes/export_import.test.js)).

2. **[RÉSOLU] Regex doublement échappée dans l'enrichissement IA des verbes (P1)**
   - Corrigé : Remplacement de `/\\bverbe\\b/` par `/\bverbe\b/` avec exclusion explicite de `adverbe` dans [backend/routes/ai.js](../backend/routes/ai.js#L2130), permettant la détection et l'enrichissement de toutes les natures verbales simples et composées (`verbe d'action`, `verbe d'état`, etc.). Couvert par un test unitaire dédié dans [backend/routes/ai.test.js](../backend/routes/ai.test.js).

3. **[RÉSOLU] Unicité globale des élèves inter-classes (P1)**
   - Corrigé : Migration de l'index d'unicité de `(name, firstname)` vers `(class_id, name, firstname)` dans [backend/init_db.sql](../backend/init_db.sql) et via l'auto-migration `ensureStudentsSchema()` au démarrage dans [backend/db.js](../backend/db.js). Gestion d'erreurs 400 explicites en français dans [backend/routes/students.js](../backend/routes/students.js). Prise en compte du `class_id` lors de la détection de doublons dans [backend/routes/import.js](../backend/routes/import.js) (import par classe et import CSV global). Couvert par [backend/routes/students.test.js](../backend/routes/students.test.js) et [backend/routes/export_import.test.js](../backend/routes/export_import.test.js).

4. **[RÉSOLU] Intégrité référentielle et nettoyage disque délégués au frontend (P1)**
   - Corrigé :
     - `DELETE /api/teachers/:id` ([teachers.js](../backend/routes/teachers.js)) détache automatiquement les classes de l'enseignant (`classes.teacher_id = NULL`).
     - `DELETE /api/classes/:id` ([classes.js](../backend/routes/classes.js)) cascade proprement côté serveur dans une séquence ordonnée (suppression des screenshots sur disque, résultats, progression vocabulaire, élèves, groupes, puis classe).
     - `DELETE /api/students/:id` ([students.js](../backend/routes/students.js)) supprime les captures de résultats sur le disque dur ainsi que les résultats et la progression vocabulaire.
     - `DELETE /api/results/:id` et `PUT /api/results/:id` ([results.js](../backend/routes/results.js)) suppriment physiquement le fichier PNG/SVG du dossier `screenshots/` via le module centralisé [backend/utils/screenshotStorage.js](../backend/utils/screenshotStorage.js).
     - [AdminView.jsx](../frontend/src/views/AdminView.jsx) et [TeacherView.jsx](../frontend/src/views/TeacherView.jsx) ont été allégés : suppression des cascades manuelles côté navigateur au profit d'un appel direct sécurisé à l'API.
     - Couvert par la suite de tests automatisés [backend/routes/cascade_cleanup.test.js](../backend/routes/cascade_cleanup.test.js).

5. **[RÉSOLU] Code mort, routage fragile et host ngrok codé en dur (P2)**
   - Corrigé :
     - Suppression de la route en doublon `router.get("/", ...)` dans [backend/routes/teachers.js](../backend/routes/teachers.js).
     - Réorganisation de l'ordre de routage dans [backend/routes/ai.js](../backend/routes/ai.js) : les routes statiques (`/generated-sentences/practice`, `/generated-sentences/next`, `/generated-sentences/export` et `DELETE /generated-sentences`) sont désormais déclarées avant les routes paramétrées dynamiques `/:id`. Les rustines manuelles `!/^\d+$/.test(id)` appelant `next()` ont été nettoyées.
     - Dans [frontend/vite.config.mjs](../frontend/vite.config.mjs), l'hôte unique ngrok en dur a été remplacé par la lecture stricte de la variable d'environnement `VITE_ALLOWED_HOSTS` (sans fallback en son absence), documenté dans [.env.example](../.env.example).

6. **[RÉSOLU] Ergonomie TBI 1024x768, rupture visuelle Hero/Status et dispersion du feedback (P2)**
   - Corrigé :
     - **Hauteur plein écran sans scroll** : Lorsque le bandeau élève est replié, `#student-view-main-layout`, `#student-view-activity-panel` et `#activity-container` exploitent 100% de la hauteur disponible. Suppression des contraintes artificielles de largeur (`max-w-4xl` $\rightarrow$ `max-w-full`).
     - **Fusion intégrée Hero + Status** : Espacement réduit à `0px` entre le Hero (`*-hero`) et la jauge (`*-status`) avec bords droits raccords et suppression de la bordure inférieure du Hero. Rétablissement automatique des arrondis et bordures dès que le Status disparaît (fin de tour/score ou activité sans jauge).
     - **Uniformisation des identifiants** : Remplacement systématique de `*-status-panel` par `*-status` sur les 17 activités qui utilisaient l'ancienne appellation (100% de parité sur les 23 activités).
     - **Composant standardisé de feedback** : Création de [ActivityFeedbackMessage.jsx](../frontend/src/components/ActivityFeedbackMessage.jsx) et de sa suite de tests [ActivityFeedbackMessage.test.jsx](../frontend/src/components/ActivityFeedbackMessage.test.jsx). Repositionnement systématique du message entre le contenu manipulable et la barre d'actions (au lieu de s'intercaler sous le Status).
     - **Espacement uniforme global** : Verrouillage de `margin: 0 !important` sur Status pour ne jamais pousser d'espace parasite vers le bas, et application globale d'un espacement standardisé `mt-2 = 8px` après le bloc Hero/Status via [index.css](../frontend/src/index.css).
     - **Ancrage des actions au bas de l'écran** : Verrouillage systématique de `[id$="-actions"]` avec `mt-auto !important`.
     - **Pérennité des standards** : Formalisation complète du gabarit à 6 blocs dans [AGENTS.md](../AGENTS.md) et dans le skill [.agents/skills/creation-activite/SKILL.md](../.agents/skills/creation-activite/SKILL.md). Couvert par 180 tests frontend validés.

---

### 2. Sécurité & Architecture d'accès hybride (TBI hors-ligne + Tablettes `ngrok`)

#### Constats et arbitrage
- **Usage en classe** : au TBI / PC maître, l'accès doit être 100% direct et sans friction (pas de mot de passe ni de code PIN bloquant le travail de l'enseignant).
- **Usage en atelier tablettes (`ngrok`)** : l'accès via ngrok est **strictement réservé au Mode Focus** pour l'activité et l'élève désignés. Aucune vue d'administration (`/teacher`, `/admin`, `/results`), aucun accès au mode libre (`/`) et aucune route d'API sensible (`/api/teachers`, `/api/export`, etc.) ne doit être accessible depuis l'extérieur.

#### Architecture implémentée : Isolation stricte du tunnel ngrok par jetons Focus signés

```mermaid
flowchart TD
    Req["Requête entrante"] --> IsLocal{"Origine locale (PC TBI / LAN) ?"}
    IsLocal -- "Oui (TBI / Réseau classe)" --> LocalAccess["Accès complet sans restriction"]
    IsLocal -- "Non (via tunnel ngrok / Internet)" --> CheckRoute{"Route demandée ?"}
    CheckRoute -- "/teacher, /admin, /results ou API de gestion" --> DenyExternal["403 Forbidden / Écran d'accès réservé"]
    CheckRoute -- "/ (Vue élève sans jeton)" --> WaitingScreen["Écran d'attente Atelier Tablette"]
    CheckRoute -- "Mode Focus avec focusToken signé" --> ValidateToken{"Signature HMAC & Expiration valides ?"}
    ValidateToken -- "Non" --> InvalidToken["401 / 403 Jeton invalide ou expiré"]
    ValidateToken -- "Oui" --> FocusOnly["Activité & Élève ciblés uniquement (POST score autorisé)"]
```

1. **Génération de jetons Focus éphémères signés HMAC-SHA256 (`backend/utils/focusToken.js`)** :
   - Dans le panneau Atelier de `/teacher`, l'enseignant bascule sur « Tablettes Internet (ngrok) » : le backend génère des jetons contenant `{ studentId, activityId, classId, groupId, exp }` signés avec un secret local.
   - Les URLs générées intègrent l'hôte ngrok (`VITE_NGROK_PUBLIC_URL`) : `https://mon-tunnel.ngrok-free.app/?focusToken=...`.
   - Zéro friction pour l'élève : l'enseignant pousse l'URL directement sur la tablette via l'outil de gestion de classe (MDM / ENT).

2. **Middleware backend de restriction externe (`backend/middlewares/restrictExternalAccess.js`)** :
   - Détecte toute requête provenant de ngrok (`ngrok-trace-id`, `x-forwarded-host`).
   - Seules les requêtes de session focus (`GET /api/focus/session`), d'envoi de résultat concordant (`POST /api/results` avec jeton valide) et les assets statiques sont autorisés.
   - Toutes les autres routes d'API (`/api/teachers`, `/api/classes`, `/api/students`, `/api/export`, etc.) renvoient `403 Forbidden`.

3. **Garde de routes Frontend (`RestrictedRouteGuard.jsx` & `networkEnvironment.js`)** :
   - Bloque toute tentative d'ouverture des interfaces `/admin`, `/teacher`, `/results`, `/vocabulary-evaluation` depuis l'extérieur.
   - Sur `/`, si aucun jeton `focusToken` n'est fourni, affiche un écran d'attente d'atelier sécurisé plutôt que l'annuaire complet des élèves de l'école.
   - En mode `focusToken`, `StudentView` ne télécharge que les données de l'élève et de l'activité concernés (respect strict du RGPD).

2. **Protection des interfaces de gestion (`/teacher`, `/admin`, `/results`)** :
   - Hasher les mots de passe des enseignants avec `crypto.scryptSync` + sel aléatoire et retirer `password` des réponses `GET /api/teachers`.
   - Protéger les routes de mutation (`POST/PUT/DELETE` sur `teachers`, `classes`, `groups`, `students`, `activities`, `words`, `import`, `export`, `system/request-update`, `ai/generate`) par un middleware vérifiant le cookie de session Enseignant/Admin.
   - Déplacer la persistance des réglages du sonomètre (`ClassSoundMeterActivity`) vers un `localStorage` client en mode démo/élève (ou une route dédiée réservée à l'enseignant).
   - Remplacer `dangerouslySetInnerHTML` dans [ResultsView.jsx](../frontend/src/views/ResultsView.jsx#L767) par un rendu React typé à partir de `game_state`.

---

### 3. Architecture Backend & Base de données

1. **Supprimer la fausse couche asynchrone ([backend/sqliteDatabase.js](../backend/sqliteDatabase.js))**
   - `sqliteDatabase.js` encapsule `better-sqlite3` (synchrone) dans des callbacks simulés via `queueMicrotask`. Cela génère des pyramides de callbacks ([export.js](../backend/routes/export.js#L68-L256), `groups.js`, `students.js`) et oblige `words.js`, `import.js` et `ai.js` à dupliquer chacun leurs propres wrappers `allAsync`/`getAsync`/`runAsync`.
   - *Action* : passer à des appels `better-sqlite3` synchrones directs, utiliser `db.transaction(...)` pour les écritures complexes et activer `PRAGMA foreign_keys = ON`.

2. **Unifier les 3 définitions de schéma**
   - [init_db.sql](../backend/init_db.sql), [db.js](../backend/db.js) et [init_db.js](../backend/init_db.js) se recoupent et divergent (`init_db.js` omet `ensureActivitiesSchema` et `ensureGeneratedSentencesSchema`). Unifier en migrations séquentielles versionnées (`PRAGMA user_version`).

3. **Découper le monolithe [backend/routes/ai.js](../backend/routes/ai.js) (2 478 lignes)**
   - Séparer en `services/llmClient.js`, `services/sentenceSelector.js` (factoriser `selectBalancedSentencesByEnding` et `selectBalancedSentencesByWord` qui partagent la même logique de round-robin équilibré) et `routes/ai.js` (HTTP uniquement, avec routes statiques `/practice` et `/next` déclarées avant `/:id`).
   - Ajouter des colonnes SQL indexées (nombre de verbes, temps) pour éviter de charger et parser l'intégralité de `generated_sentences` en mémoire à chaque requête.

4. **[RÉSOLU] Filtrage SQL des résultats**
   - `GET /api/results` ([results.js](../backend/routes/results.js)) supporte désormais les filtres SQL optionnels validés (`?classId=`, `?studentId=`, `?activityId=`, `?groupId=`, `?includeGameState=false`, ainsi que leurs alias `snake_case`) avec jointure conditionnelle sur `students` et index SQLite sur `results(student_id)` et `results(activity_id)` ([init_db.sql](../backend/init_db.sql), [db.js](../backend/db.js)).
   - Côté frontend, [dataLoaders.js](../frontend/src/utils/dataLoaders.js) (`fetchResults(filters)`), [ResultsView.jsx](../frontend/src/views/ResultsView.jsx) (`classId` + `includeGameState: false`) et [ResultsManagementPanel.jsx](../frontend/src/components/ResultsManagementPanel.jsx) (`studentId` + `includeGameState: false`) exploitent directement ces filtres pour ne plus rapatrier toute la table ni `game_state`. Couvert par [results.test.js](../backend/routes/results.test.js) et [dataLoaders.test.js](../frontend/src/utils/dataLoaders.test.js).

---

### 4. Architecture Frontend, Code-Splitting & Contrat des Activités

1. **[RÉSOLU] Restaurer l'efficacité réelle du code-splitting sur `/teacher` et `/admin`**
   - Corrigé :
     - Extraction des 23 configurations `default*ActivityContent` dans des modules purement déclaratifs `frontend/src/activities/defaults/<NomActivite>Activity.defaults.js` (ré-exportés par chaque `*Activity.jsx` pour préserver la rétrocompatibilité des tests).
     - Création du registre unique [frontend/src/activities/registry.js](../frontend/src/activities/registry.js) (source unique de vérité pour [ActivityContainer.jsx](../frontend/src/activities/ActivityContainer.jsx), [activityManagement.js](../frontend/src/utils/activityManagement.js) et [activityDiscipline.js](../frontend/src/utils/activityDiscipline.js)).
     - Couvert par la suite de tests [frontend/src/activities/registry.test.js](../frontend/src/activities/registry.test.js) (garantie anti-régression contre tout import statique de composant d'activité) et mise à jour du skill [.agents/skills/creation-activite/SKILL.md](../.agents/skills/creation-activite/SKILL.md).
     - Gain mesuré via `vite build` : `/teacher` passe de `47` chunks (`1 084,6 Ko`, `23` activités) à `13` chunks (`425,1 Ko`, `0` activité, soit `-61 %`) ; `/admin` passe de `47` chunks (`1 129,2 Ko`, `23` activités) à `14` chunks (`470,3 Ko`, `0` activité, soit `-58 %`), avec `fabric` (`358,9 Ko`) totalement isolé dans le chunk lazy du tableau blanc.

2. **Alléger les vues et monolithes d'activités**
   - **[RÉSOLU]** Allègement de [AdminView.jsx](../frontend/src/views/AdminView.jsx) (`1 092 → 213` l.) et [TeacherView.jsx](../frontend/src/views/TeacherView.jsx) (`1 175 → 307` l.) : extraction de [ActivityFormFields.jsx](../frontend/src/components/ActivityFormFields.jsx), autonomisation des 7 panneaux historiques (`Activities`, `Teachers`, `Classes`, `Students`, `Group`, `Results`, `Workshop`) avec modale de confirmation partagée par vue (`confirmAction`), suppression du code mort résiduel et ajout de suites de tests dédiées.
   - Découper les activités de plus de 1 000 lignes ([InteractiveWhiteboardActivity.jsx](../frontend/src/activities/InteractiveWhiteboardActivity.jsx) 3 198 l., [VerbConjugationActivity.jsx](../frontend/src/activities/VerbConjugationActivity.jsx) 1 708 l., [FindVerbAndInfinitiveActivity.jsx](../frontend/src/activities/FindVerbAndInfinitiveActivity.jsx) 1 167 l., [BaseTenBlocksActivity.jsx](../frontend/src/activities/BaseTenBlocksActivity.jsx) 1 129 l., [ClassSoundMeterActivity.jsx](../frontend/src/activities/ClassSoundMeterActivity.jsx) 1 055 l.) en séparant la logique pure (`*.engine.js`) du rendu React/Canvas.

3. **[RÉSOLU] Unifier les utilitaires et le cycle de vie Focus / Groupe / Démo**
   - Enrichissement de [activityUtils.js](../frontend/src/utils/activityUtils.js) avec `shuffleArray`, `normalizeMinMaxRange`, `getConfiguredLevelKeys` et `buildConfiguredLevels` (couvert par [activityUtils.test.js](../frontend/src/utils/activityUtils.test.js)).
   - Création du hook partagé [useActivityLifecycle.js](../frontend/src/hooks/useActivityLifecycle.js) (couvert par [useActivityLifecycle.test.js](../frontend/src/hooks/useActivityLifecycle.test.js)) et migration complète des **19 activités notées** (11 Mathématiques + 8 Français, en conservant les 4 outils de classe hors flux noté), avec alignement strict sur la structure visuelle unifiée (`ActivityHero` → `!finished && ActivityStatus` → Contenu + `ActivityFeedbackMessage` → `finished && ActivitySummaryCard` → `ActivityActionsBar`).
   - Suppression du contournement CSS `.focused-mode-hide-restart` dans [StudentView.jsx](../frontend/src/views/StudentView.jsx) et [index.css](../frontend/src/index.css), couvert par les suites transverses [mathActivitiesLifecycle.test.jsx](../frontend/src/activities/mathActivitiesLifecycle.test.jsx) et [frenchActivitiesLifecycle.test.jsx](../frontend/src/activities/frenchActivitiesLifecycle.test.jsx).

---

### 5. Tests, Documentation & Environnement Docker

- **Tests backend** (`81/81` passants) : couvrent `ai.js`, `groups.js`, `sqliteDatabase.js`, `cascade_cleanup.test.js`, `export_import.test.js` (round-trip CSV), `students.test.js`, `focusToken.test.js`, `focus.test.js` (isolation ngrok et validité des scores) et `results.test.js` (filtrage SQL et `includeGameState`).
- **Tests frontend** (`257/257` passants sur `34` fichiers) : suite Vitest enrichie avec `RestrictedRouteGuard`, `networkEnvironment`, `StudentView` (gestion `focusToken`), `WorkshopManagementPanel` (bascule Local / Internet et suivi d'évolution par élève), `workshopProgress`, `dataLoaders`, `useActivityLifecycle`, `activityUtils`, `mathActivitiesLifecycle` et `frenchActivitiesLifecycle`. L'ajout ciblé de `jsdom` + `@testing-library/react` permettra de tester les scénarios de clic complexes.
- **Documentation** : synchroniser le `README.md` racine (19 activités mentionnées contre 23 enregistrées dans `ActivityContainer.jsx`).
- **Docker** : conformément à la décision prise, [frontend/Dockerfile](../frontend/Dockerfile#L10) (`CMD ["npm", "start"]`) reste en mode développement tant que la base n'est pas stabilisée.

---

## Partie 2 — Propositions fonctionnelles retenues (CE1–CE2 & Tablettes)

### 1. Nouvelles pages et fonctionnalités d'atelier (Prioritaires)

1. **[NIVEAU 1 RÉSOLU] Suivi d'atelier en direct (« Live Classroom ») dans `/teacher`**
   - **Niveau 1 (implémenté)** : dans [WorkshopManagementPanel.jsx](../frontend/src/components/WorkshopManagementPanel.jsx) et [workshopProgress.js](../frontend/src/utils/workshopProgress.js), l'URL brute est remplacée par le suivi d'évolution de chaque élève (statut *En attente* / *Terminé*, frise chronologique des essais/niveaux, tendance `↗/↘`, détail d'essai au clic), un bandeau de synthèse du groupe (KPIs + barre d'avancement), des filtres de période (*Aujourd'hui* / *Cette séance* / *Tout*), de statut et de tri, avec actualisation automatique toutes les 8 s (polling léger sur `/api/results` mis en pause si l'onglet est inactif).
   - **Niveau 2 (optionnel, à venir)** : détection en direct *Connecté / En cours* via un ping léger (`POST /api/workshops/heartbeat`) et barre de progression en cours d'exercice avant validation finale.

2. **Parcours / Séquences d'ateliers sur tablettes**
   - Possibilité de grouper 2 ou 3 activités ciblées derrière **un seul QR code / lien Focus** (ex. *1. Trier nom/verbe → 2. Trouver le verbe et son infinitif → 3. Conjugaison au présent*). À la validation d'une étape, un bouton « Passer à l'étape suivante » enchaîne directement l'activité suivante sur la tablette sans manipulation complexe pour un élève de CE1–CE2.

3. **Progression participative en atelier & Mode de classement alternatif**
   - **Conserver tel quel** le classement existant dans [LeaderboardPanel.jsx](../frontend/src/components/LeaderboardPanel.jsx).
   - **Ajouter deux modes complémentaires paramétrables** :
     - **Progression participative d'atelier** : barre ou jauge collective en direct sur le TNI (ex. « La classe a complété 14/20 défis » ou « 340 bonnes réponses en équipe »), motivant les élèves sans les mettre en compétition individuelle pendant l'atelier tablette ;
     - **Classement / suivi par progression personnelle** : comparaison avec ses propres scores antérieurs ou affichage par compétence (`activitySkills.js`) pour valoriser les progrès de chaque élève.

4. **Tiroir « Outils de classe » (TNI) séparé des exercices notés**
   - Isoler `InteractiveWhiteboardActivity`, `ClassSoundMeterActivity` et la future **Copie cachée / Copie rapide** (déjà décrite dans `TODO.md` comme *Catégorie Outil*) hors du flux des exercices notés.
   - Ajouter deux outils de pilotage TNI simples : **minuteur visuel d'atelier** et **tirage au sort équitable d'élèves**.

5. **Résilience Wi-Fi / Réseau sur tablettes**
   - File d'attente `localStorage` pour `POST /api/results` si une requête échoue momentanément sur tablette (micro-coupure Wi-Fi / tunnel), avec renvoi automatique dès reconnexion.

6. **Aides d'accessibilité CE1 / DYS (optionnelles)**
   - Bouton de lecture vocale locale de la consigne (`window.speechSynthesis` en `fr-FR`, 100 % hors-ligne sans appel API externe) et option de confort de lecture (espacement / interligne) activable sur tablette.

---

### 2. Nouvelles activités pédagogiques (CE1–CE2)

Toutes les propositions détaillées (notamment celles exploitant `WhiteboardRuler`, `FloatingNumberPad`, `CharacterSprite`, la table `words` et `generated_sentences`, ainsi que les 3 idées initiales *Jeu du ticket de caisse*, *Se repérer sur un quadrillage* et *Copie cachée / Copie rapide*) sont recensées dans [TODO.md](../TODO.md).

---

## Plan d'action recommandé par vagues

1. **Vague 1 — Correctifs bloquants, Standardisation UI & Sécurité** :
   - **[RÉSOLU]** Réparer l'export/import CSV global (`export.js` / `import.js`) + tests ;
   - **[RÉSOLU]** Corriger la regex `/\bverbe\b/` (`ai.js:2124`), scoper l'index élève à la classe, passer les cascades + suppression `screenshots/` en SQLite côté backend ;
   - **[RÉSOLU]** Ergonomie TBI 1024x768 (plein écran sans scroll), fusion Hero/Status (`gap: 0px`), uniformisation des identifiants `*-status`, création de `ActivityFeedbackMessage` au-dessus des actions, et marges globales `mt-2 = 8px` ;
   - Hasher les mots de passe (`scrypt`), sécuriser `/teacher`, `/admin`, `/results` et mettre en place le **code PIN tournant / jeton QR Focus** pour les accès externes `ngrok` (tout en préservant l'accès local TBI sans Internet).
2. **Vague 2 — Assainissement structurel** :
   - **[RÉSOLU]** Extraire les `defaultContent` hors des composants React (`activities/defaults/` + `activities/registry.js`) pour restaurer le code-splitting ;
   - Unifier le schéma/migrations SQLite et supprimer le wrapper `queueMicrotask` de `sqliteDatabase.js` ;
   - **[RÉSOLU]** Alléger `TeacherView` et `AdminView` (panneaux autonomes alignés sur les panneaux récents, `ActivityFormFields`, modale de confirmation partagée) ;
   - **[RÉSOLU]** Extraire `useActivityLifecycle` + utilitaires partagés (Mode Focus / Groupe / Démo unifié sur les 19 activités notées, suppression du contournement CSS `.focused-mode-hide-restart`) ; reste à découper `ai.js`.
3. **Vague 3 — Outils Ateliers Tablettes & Nouvelles activités CE1–CE2** :
   - **[PARTIEL — Niveau 1 RÉSOLU]** Suivi d'atelier en direct (suivi des essais/scores/tendances implémenté ; reste le Niveau 2 *En cours* via heartbeat), puis implémenter la **progression participative** et les **parcours séquencés** ;
   - Développer les prochaines activités priorisées dans [TODO.md](../TODO.md) (*Copie cachée*, *Jeu du ticket de caisse*, *Quadrillage*, *Mesure à la règle*, *Horloge*).

