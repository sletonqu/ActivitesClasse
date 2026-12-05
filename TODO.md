### TODO

# [FAIT] Optimiser le chargement initial du JavaScript
- Code-splitting des vues (Admin, Enseignant, Résultats, Élève) via React.lazy() et Suspense.
- Chargement asynchrone des 22 activités dans ActivityContainer via React.lazy().
- Chargement asynchrone à la demande des modales lourdes (Fabric.js ~359 Ko, MyScript/iink ~568 Ko, Tesseract/OCR).
- Chunks séparés et isolés (`vendor` React/Router mis en cache, bundle initial d'un élève réduit de 1,73 Mo / 459 Ko gzip à ~118 Ko gzip).


# Jeu du ticket de caisse
https://classeadeux.forge.apps.education.fr/mathematickets/eleve.html


# Se repérer sur un quadrillage
https://maitrelucas.b-cdn.net/wp-content/uploads/quadrillage-1-768x1093.png

# Copie cachée / Copie rapide
Catégorie OUtil
Paramètre avec la liste des 5 mots de la semaine à copier
affiche (assés haut, visible pour les élève) en grosse taille (paramètrable) les mots en bleu ou noir (dictée), aléatoirement pendant 3s (parmaètre) puis efface pendant 15s (paramètre)
à la fin affiche en vert (correction) la liste des mots qui sont passés
bouton 'pause' / 'continue'

---

# Propositions d'évolution (Cible CE1–CE2)

> Document complet d'audit technique, feuille de route et architecture sécurité : voir [`docs/AUDIT_ET_PROPOSITIONS.md`](docs/AUDIT_ET_PROPOSITIONS.md).

## 1. Nouvelles activités pédagogiques proposées (CE1–CE2)

### Mathématiques
- **Mesurer des longueurs avec la règle graduée** (`cm` puis `cm + mm`)
  - *Brique réutilisable* : `WhiteboardRuler.jsx` (déjà développé et testé dans le tableau blanc).
  - *Principe* : déplacer et faire pivoter la règle sur tablette/TNI pour mesurer ou comparer des segments, puis saisir la mesure via `FloatingNumberPad`.
- **L'horloge interactive & durées simples**
  - *Principe* : 2 modes — lire l'heure (horloge à aiguilles → saisie numérique) et régler les aiguilles au doigt sur tablette (`heures piles`, `demies / quarts`, `multiples de 5 min`, puis calculs simples de durée en CE2).
- **Défi Chrono — Calcul mental ciblé**
  - *Brique réutilisable* : `FloatingNumberPad`, notation sur 20 et bilan d'erreurs.
  - *Principe* : séries courtes de 10 calculs paramétrables par JSON (compléments à 10 / 100, doubles et moitiés, tables d'addition ou de multiplication CE1–CE2) avec suivi des faits numériques réussis/erronés.
- **Problèmes additifs et multiplicatifs guidés (Schéma en barres)**
  - *Brique réutilisable* : `BaseTenBlocksVisuals` / barres de proportion + `FloatingNumberPad`.
  - *Principe* : associer un court énoncé CE1–CE2 au bon schéma (partie/tout ou groupes égaux), puis calculer et rédiger la réponse numérique.

### Français
- **Chaîne d'accords dans le groupe nominal (GN)**
  - *Briques réutilisables* : `CharacterSprite` (`Déterminant`, `Nom`, `Adjectif`) + base `generated_sentences`.
  - *Principe* : repérer les donneurs d'accord et choisir/compléter les marques du féminin et du pluriel (`-e`, `-s`, `-es`, `-x`) selon le déterminant et le nom noyau.
- **Constructeur de phrases (Ordre, sens & ponctuation)**
  - *Briques réutilisables* : `useSlotPoolPlacement` + `CharacterSprite` + `generated_sentences`.
  - *Principe* : remettre des étiquettes-mots dans l'ordre pour construire une phrase cohérente (majuscule, sens, point final), avec indices visuels optionnels sur la nature des mots.
- **Dictée à trous / Orthographe d'usage ciblée (CE1–CE2)**
  - *Brique réutilisable* : table `words` (échelle Dubois-Buyse filtrée par classe/échelon).
  - *Principe* : compléter des graphèmes pièges fréquents en CE1–CE2 (`m` devant `m/b/p`, `c/ç`, `g/gu/ge`, `s/ss`, lettres muettes finales, mots invariables).

### Questionner le monde / Logique
- **Frise chronologique & Repérage temporel**
  - *Brique réutilisable* : `useSlotPoolPlacement`.
  - *Principe* : ordonner des événements (journée, semaine, saisons, grandes périodes étudiées au cycle 2) ou placer des repères sur une frise graduée.

## 2. Nouvelles pages & fonctionnalités prioritaires (Ateliers Tablettes & TNI)

- **[NIVEAU 1 FAIT] Suivi d'atelier en direct (Live Classroom)** dans `/teacher` (`WorkshopManagementPanel`) :
  - **[FAIT — Niveau 1]** : remplacement de l'URL brute par le suivi par élève (statut *En attente / Terminé*, frise chronologique des scores & niveaux, tendance `↗/↘`, détail d'essai au clic avec résumé et capture), bandeau de synthèse du groupe (KPIs + barre d'avancement), filtres de période (*Aujourd'hui* / *Cette séance* / *Tout*), filtres de statut, tri et rafraîchissement automatique toutes les 8 s (`workshopProgress.js`).
  - **[À FAIRE — Niveau 2]** : détection en direct *Connecté / En cours* (heartbeat léger côté backend) et barre de progression en cours d'exercice avant validation finale.
- **Parcours / Séquences d'ateliers** : enchaîner 2 à 3 activités ciblées derrière un même QR code / lien Focus pour éviter les manipulations sur tablette entre deux exercices.
- **Progression participative en atelier & Classement alternatif** : garder le classement actuel (`LeaderboardPanel`), tout en ajoutant un mode **objectif collectif d'atelier** (jauge participative de classe/groupe) et un mode **progression personnelle** (comparaison avec ses propres essais précédents).
- **Séparation « Outils de classe » (TNI)** : isoler tableau blanc, sonomètre et future *Copie cachée* dans un tiroir outils dédié, enrichi d'un minuteur visuel et d'un tirage au sort d'élèves.
- **[FAIT] Sécurisation de l'accès réseau hybride (TBI local + Mode Focus tablettes via ngrok)** :
  - Isolation stricte des accès externes par middleware backend (`restrictExternalAccess.js`) : blocage 403 des routes `/teacher`, `/admin`, `/results`, `/api/export`, `/api/teachers`, etc. et du mode libre.
  - Sessions d'atelier protégées par jetons éphémères signés HMAC-SHA256 (`focusToken.js`, validité 24h) : la tablette charge exclusivement les données de l'élève et de l'activité ciblée (respect strict du RGPD, zéro fuite de l'annuaire).
  - Garde de navigation frontend (`RestrictedRouteGuard.jsx`) pour les vues de gestion et écran d'attente sécurisé sur `/` si aucun jeton n'est fourni.
  - Panneau Atelier Enseignant (`WorkshopManagementPanel`) : bascule Réseau Local / Tablettes Internet, normalisation automatique des URLs en HTTPS et génération des liens signés.
  - Fonctionnement local au TBI / PC maître préservé à 100% sans aucune restriction ni mot de passe.

