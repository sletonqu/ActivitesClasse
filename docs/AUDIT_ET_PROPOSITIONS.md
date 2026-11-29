# Audit technique & Feuille de route — *ActivitesClasse*

*Dernière mise à jour : 29 novembre 2026 — intégrant les arbitrages validés pour le cycle CE1–CE2, l'usage hybride TBI local / tablettes via ngrok, la standardisation visuelle et ergonomique des activités sur TBI (1024x768) et la priorité donnée à la stabilisation avant toute mise en production.*

Cet audit s'appuie sur l'inspection du code source (backend Express/SQLite, frontend React/Vite/Tailwind, configuration Docker et documentation) et sur l'exécution complète des suites de tests (`29/29` tests backend via `node --test`, `180/180` tests frontend sur `20` fichiers via `vitest run`).

---

## Décisions actées (Cadrage produit & technique)

1. **Niveaux scolaires** : maintien exclusif sur **CE1–CE2**.
2. **Contexte réseau & sécurité** :
   - Le PC de l'enseignante (connecté au TBI) fait tourner l'application localement (parfois **sans Internet**) en mode démo ou groupe.
   - Les **tablettes individuelles en atelier (Mode Focus)** passent par Internet via `ngrok` → nécessité d'une **protection externe par code PIN tournant / jeton QR d'atelier**, en plus d'un verrouillage des espaces Enseignant/Admin.
3. **Priorité technique immédiate** : corriger les points bloquants (CSV, cascades, bugs IA/SQLite, fuite de mots de passe) et assainir la structure du code ; **ne pas basculer le frontend Docker sur un build de production pour le moment**.
4. **Configuration des activités** : conservation du **paramétrage par JSON** (pas d'éditeur graphique à court terme).
5. **Priorités fonctionnelles** : outils d'atelier sur tablettes (**suivi en direct**, **parcours séquencés**), **progression participative** en atelier, **mode de classement alternatif** (tout en conservant le classement actuel) et enrichissement de [TODO.md](../TODO.md) pour le CE1–CE2.

---

## Synthèse des priorités techniques (P0 → P2)

| Priorité | Domaine | Constat vérifié | Impact / Action recommandée |
| :--- | :--- | :--- | :--- |
| **P0** | Persistance / CSV | **[RÉSOLU]** Export/import CSV global incompatible | Alignement des 25 colonnes (`color` et IDs inclus), fonction `buildGlobalCsvRow`, mapping dynamique d'IDs/réconciliation, transaction SQLite et tests round-trip validés ([export.js](../backend/routes/export.js), [import.js](../backend/routes/import.js), [export_import.test.js](../backend/routes/export_import.test.js)). |
| **P0** | Sécurité & Exposition `ngrok` | Mots de passe en clair, zéro middleware d'auth, `StudentView` écrit via `PUT /api/activities/:id` ([App.jsx](../frontend/src/App.jsx#L23-L28), [teachers.js](../backend/routes/teachers.js#L9-L57), [StudentView.jsx](../frontend/src/views/StudentView.jsx#L487-L534)) | Hasher les mots de passe (`scrypt`), protéger `/teacher`, `/admin`, `/results` et les routes mutantes, et ajouter un verrouillage PIN tournant pour les accès externes `ngrok`. |
| **P1** | Bugs métier & Intégrité | **[RÉSOLU]** Regex double-échappée dans l'enrichissement verbes ([ai.js](../backend/routes/ai.js#L2130)) ; index unique global `(name, firstname)` ([init_db.sql](../backend/init_db.sql#L37-L38)), cascades côté client + `screenshots/` orphelins | Corrigé `/\bverbe\b/` ; scoper l'unicité élève à `(class_id, name, firstname)`, déplacer les cascades en SQLite transactionnel et supprimer les fichiers disque associés. |
| **P1** | Perf & Maintenabilité | [activityManagement.js](../frontend/src/utils/activityManagement.js#L1-L23) importe statiquement les 22 activités (dont `fabric`) et annule le lazy-loading sur `/teacher` et `/admin` ; monolithes [ai.js](../backend/routes/ai.js) (2 478 l.), [InteractiveWhiteboardActivity.jsx](../frontend/src/activities/InteractiveWhiteboardActivity.jsx) (3 198 l.), [TeacherView.jsx](../frontend/src/views/TeacherView.jsx) (1 257 l.), [AdminView.jsx](../frontend/src/views/AdminView.jsx) (1 106 l.) | Extraire les `default*ActivityContent` hors des composants React, factoriser les vues et découper `ai.js` et le tableau blanc. |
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

#### Constats actuels
- [frontend/src/App.jsx](../frontend/src/App.jsx#L23-L28) n'a ni route `/login` ni garde d'accès sur `/admin`, `/teacher` et `/results` ; aucun composant frontend n'appelle `/api/auth/login` ([backend/routes/auth.js](../backend/routes/auth.js)).
- `SELECT * FROM teachers` dans [backend/routes/teachers.js](../backend/routes/teachers.js) expose les mots de passe en clair.
- [frontend/src/views/StudentView.jsx](../frontend/src/views/StudentView.jsx#L487-L534) (`handleActivityContentChange`) appelle `PUT /api/activities/:id` depuis la vue élève (utilisé pour sauvegarder les réglages du sonomètre).
- [frontend/src/views/ResultsView.jsx](../frontend/src/views/ResultsView.jsx#L767) rend `game_state_summary` via `dangerouslySetInnerHTML={{ __html: gameStateSummary }}` (sûr aujourd'hui avec `CodeJuniorActivity.jsx:50`, mais non assaini si altéré via CSV/API).

#### Architecture recommandée : Verrouillage à deux niveaux (sans Internet requis au TBI)

```mermaid
flowchart TD
    Req["Requête entrante"] --> IsLocal{"Origine locale (PC TBI / LAN) ?"}
    IsLocal -- "Oui (mode classe / démo hors-ligne)" --> RoleCheck{"Route /api/admin, /teacher, /results, /system ?"}
    IsLocal -- "Non (via tunnel ngrok / Internet)" --> HasToken{"Jeton QR atelier ou Cookie PIN du jour valide ?"}
    HasToken -- "Non" --> PinScreen["Écran Code PIN tournant (4 chiffres) / 401 API"]
    HasToken -- "Oui (Session élève/atelier)" --> RoleCheck
    RoleCheck -- "Non (Espace Élève / Activités / POST score)" --> AllowStudent["Accès autorisé"]
    RoleCheck -- "Oui" --> TeacherAuth{"Cookie Session Enseignant/Admin valide ?"}
    TeacherAuth -- "Non" --> LoginModal["Écran / Modal Connexion Enseignant (scrypt)"]
    TeacherAuth -- "Oui" --> AllowAdmin["Accès Gestion autorisé"]
```

1. **Protection externe des ateliers (`ngrok`) par code PIN tournant + QR Focus** :
   - Dès que la requête provient de l'extérieur (détectée via `Host` / `X-Forwarded-Host` différent de `localhost`/`127.0.0.1`/IP LAN privée, ou via un flag de configuration `EXTERNAL_PIN_ENABLED`), le backend exige une **session atelier valide** (cookie `HttpOnly` signé HMAC avec le secret local du serveur).
   - **Code PIN tournant à 4 chiffres** : un bouton dans `/teacher` (« Code d'accès tablettes ») génère ou affiche un code à 4 chiffres valable pour la séance/journée (renouvelable à la demande). L'élève qui arrive sur l'URL `ngrok` saisit ces 4 chiffres sur un grand pavé numérique adapté aux CE1–CE2.
   - **Zéro friction via QR code Mode Focus** : les liens/QR codes générés dans `WorkshopManagementPanel` peuvent embarquer un jeton court signé (`?atelierToken=...`, validé et échangé contre le cookie de session dès l'ouverture) afin que les tablettes qui scannent un QR code entrent directement dans l'atelier sans retaper le code, tout en bloquant toute personne extérieure visitant l'URL `ngrok` au hasard (RGPD respecté).
   - **Fonctionnement hors-ligne préservé** : sur le PC de la maîtresse (`localhost` au TBI), aucune vérification Internet ni blocage élève en mode démo/groupe ; toute la cryptographie (HMAC + `crypto.scrypt`) utilise le module standard `node:crypto`.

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

4. **Filtrage SQL des résultats**
   - `GET /api/results` ([results.js](../backend/routes/results.js)) renvoie aujourd'hui toute la base avec `game_state`. Ajouter des filtres optionnels (`?classId=`, `?studentId=`, `?activityId=`, `?groupId=`, `?includeGameState=false`).

---

### 4. Architecture Frontend, Code-Splitting & Contrat des Activités

1. **Restaurer l'efficacité réelle du code-splitting sur `/teacher` et `/admin`**
   - [frontend/src/utils/activityManagement.js](../frontend/src/utils/activityManagement.js#L1-L23) importe statiquement les **22 composants d'activités** (dont [InteractiveWhiteboardActivity.jsx](../frontend/src/activities/InteractiveWhiteboardActivity.jsx#L2) qui importe `* as fabric from "fabric"`), uniquement pour lire leurs objets `default*ActivityContent`.
   - *Action* : extraire les configurations par défaut JSON dans un registre léger (`activities/registry.js` + `*.defaults.js`) sans import de composants React, et dériver dynamiquement les `lazy()` de [ActivityContainer.jsx](../frontend/src/activities/ActivityContainer.jsx) depuis ce même registre.

2. **Alléger les vues et monolithes d'activités**
   - [TeacherView.jsx](../frontend/src/views/TeacherView.jsx) (1 257 l.) et [AdminView.jsx](../frontend/src/views/AdminView.jsx) (1 106 l.) dupliquent la gestion du formulaire d'activité et pratiquent un prop-drilling massif : extraire `useActivityForm`, `useRosterManagement` et un composant partagé `ActivityEditorForm`.
   - Découper les activités de plus de 1 000 lignes ([InteractiveWhiteboardActivity.jsx](../frontend/src/activities/InteractiveWhiteboardActivity.jsx) 3 198 l., [VerbConjugationActivity.jsx](../frontend/src/activities/VerbConjugationActivity.jsx) 1 708 l., [FindVerbAndInfinitiveActivity.jsx](../frontend/src/activities/FindVerbAndInfinitiveActivity.jsx) 1 167 l., [BaseTenBlocksActivity.jsx](../frontend/src/activities/BaseTenBlocksActivity.jsx) 1 129 l., [ClassSoundMeterActivity.jsx](../frontend/src/activities/ClassSoundMeterActivity.jsx) 1 055 l.) en séparant la logique pure (`*.engine.js`) du rendu React/Canvas.

3. **Unifier les utilitaires et le cycle de vie Focus / Groupe / Démo**
   - Factoriser `normalizeLevelRule` (actuellement dupliqué dans 18 activités) et `shuffleArray` (dupliqué dans 3 activités) dans [activityUtils.js](../frontend/src/utils/activityUtils.js).
   - Remplacer le contournement CSS `.focused-mode-hide-restart` ([StudentView.jsx](../frontend/src/views/StudentView.jsx#L770), [index.css](../frontend/src/index.css#L286-L288)) et le support partiel de `isFocusedMode` (2 activités sur 22) par un hook partagé `useActivityLifecycle(...)` respectant strictement les 3 modes documentés dans `AGENTS.md`.

---

### 5. Tests, Documentation & Environnement Docker

- **Tests backend** (`29/29` passants) : couvrent uniquement `ai.js`, `groups.js` et `sqliteDatabase.js`. À compléter prioritairement par des tests sur `export.js` / `import.js` (round-trip CSV), `students.js`, `results.js` (suppression fichiers) et future couche auth/PIN.
- **Tests frontend** (`180/180` passants sur `20` fichiers) : Vitest tourne en `environment: "node"` ([vite.config.mjs](../frontend/vite.config.mjs#L33)) ; la suite a été enrichie de tests pour `ActivityFeedbackMessage`, `ActivitySummaryCard`, etc. L'ajout ciblé de `jsdom` + `@testing-library/react` permettra de tester les vrais scénarios de clic, pavé numérique et Mode Focus.
- **Documentation** : synchroniser le `README.md` racine (19 activités mentionnées contre 23 enregistrées dans `ActivityContainer.jsx`).
- **Docker** : conformément à la décision prise, [frontend/Dockerfile](../frontend/Dockerfile#L10) (`CMD ["npm", "start"]`) reste en mode développement tant que la base n'est pas stabilisée.

---

## Partie 2 — Propositions fonctionnelles retenues (CE1–CE2 & Tablettes)

### 1. Nouvelles pages et fonctionnalités d'atelier (Prioritaires)

1. **Suivi d'atelier en direct (« Live Classroom ») dans `/teacher`**
   - Tableau temps réel (polling léger 3–5 s ou SSE) montrant pour un atelier/groupe donné l'état de chaque élève sur tablette : *En attente* (QR non ouvert), *En cours* (activité démarrée via un ping léger `POST /api/workshops/heartbeat`), *Terminé (score /20)*. Permet à l'enseignante d'aider immédiatement un élève bloqué sans quitter son bureau ni rafraîchir `/results`.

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
   - Extraire les `defaultContent` hors des composants React ([activityManagement.js](../frontend/src/utils/activityManagement.js)) pour restaurer le code-splitting ;
   - Unifier le schéma/migrations SQLite et supprimer le wrapper `queueMicrotask` de `sqliteDatabase.js` ;
   - Découper `ai.js`, extraire `useActivityLifecycle` (Mode Focus unifié) et alléger `TeacherView`/`AdminView`.
3. **Vague 3 — Outils Ateliers Tablettes & Nouvelles activités CE1–CE2** :
   - Implémenter le **suivi d'atelier en direct**, la **progression participative** et les **parcours séquencés** ;
   - Développer les prochaines activités priorisées dans [TODO.md](../TODO.md) (*Copie cachée*, *Jeu du ticket de caisse*, *Quadrillage*, *Mesure à la règle*, *Horloge*).

