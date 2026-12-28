# LEVEL UP

Application Windows 11 d'organisation pour un élève de 3e : emploi du temps, devoirs, planning hebdomadaire, habitudes, notes, progression et séances facultatives au poids du corps. En français et en anglais. Tout reste sur l'ordinateur.

L'application aide à construire des habitudes réalistes. Elle ne promet aucun résultat scolaire ou physique, ne propose ni régime ni complément, et ne demande ni poids, ni mensurations, ni photos.

## Lancer l'application sur le PC de développement

L'installateur y est bloqué. Pour utiliser l'application, double-cliquer sur `release\win-unpacked\LevelUp.exe`, ou exécuter depuis le dossier du projet :

```powershell
& ".\release\win-unpacked\LevelUp.exe"
```

- Laisser `LevelUp.exe` dans son dossier : il a besoin des fichiers qui l'entourent.
- **Ne pas supprimer le dossier `release`** : tant que Windows bloque l'outil de construction, il ne peut pas être recréé sur ce PC.
- Les données vont dans `%APPDATA%\LevelUpPlanner\`, l'emplacement prévu aussi pour la version installée.
- Au lancement, un raccourci « LEVEL UP » est ajouté au menu Démarrer.
- `npm start` ne fonctionne pas sur ce PC (voir [Vérifications](#vérifications)).
- Si Windows bloque un jour ce fichier, ne pas contourner la protection.

## Installer (utilisation normale)

> **L'installateur n'est pas signé, et Windows peut le bloquer.** Quand le **Contrôle intelligent des applications** (Smart App Control) de Windows 11 est activé, il refuse de le lancer. C'est le cas sur le PC de développement (essai du 30 novembre 2026). Microsoft indique qu'on ne peut pas autoriser une seule application : il faut qu'elle soit signée, ou désactiver cette protection ([FAQ Microsoft](https://support.microsoft.com/windows/smart-app-control-faq-285ea03d-fa88-4d56-882e-6698afdb7003)). La désactiver réduit la protection de tout l'ordinateur. Ce n'est pas recommandé pour installer cette application, et la décision revient à l'adulte responsable du PC.

Les étapes suivantes, la mise à jour et la désinstallation **n'ont pas pu être essayées**.

1. Lancer `release\LevelUp-Setup-1.0.0.exe`.
2. Même sans le Contrôle intelligent des applications, Windows peut afficher un avertissement parce que le fichier n'est pas signé. En cas de doute, demander à un adulte.
3. Suivre l'assistant. L'installation est prévue pour le compte Windows actuel, avec des raccourcis sur le Bureau et dans le menu Démarrer.

**Mettre à jour :** lancer le nouvel installateur par-dessus. Les données sont conservées.

**Désinstaller :** Paramètres Windows → Applications → Applications installées → LEVEL UP → Désinstaller. La désinstallation **ne supprime pas les données**. Pour les effacer aussi, utiliser avant « Supprimer toutes les données » dans l'application, ou supprimer ensuite le dossier `%APPDATA%\LevelUpPlanner`.

**Signature de code :** aucune signature n'est configurée ni essayée. Le Contrôle intelligent des applications ne tient compte que des certificats émis par un fournisseur de confiance (RSA ou ECC). Microsoft recommande son service Artifact Signing ([documentation](https://learn.microsoft.com/en-us/windows/apps/develop/smart-app-control/code-signing-for-smart-app-control)). Le prix, les conditions d'inscription et le réglage dans electron-builder dépendent du fournisseur et restent à étudier avec un adulte. Ne jamais placer de certificat, de mot de passe ou de jeton dans le projet.

## Fonctionnalités

| Écran | Contenu |
|---|---|
| Première ouverture | Configuration en 6 étapes, passable et modifiable : langue, thème, semaine habituelle, activités fixes, préférences, résumé |
| Accueil | « Piste de la journée », prochains engagements, tâches et échéances, travail prévu et enregistré, sport ou repos, sommeil, habitudes, ajouts rapides |
| Planning | Vues semaine, jour et liste, glisser-déposer, chevauchements, réglage d'un seul jour, copie d'une semaine, générateur |
| Calendrier | Mois, semaine, jour, agenda, filtres, fiche modifiable au clic |
| Tâches | Devoirs et tâches, sous-tâches, priorité, durée, répétition sans doublon, report, annulation, historique, filtres, tri, regroupement |
| École | Emploi du temps, semaine habituelle (bloc simple ou cours détaillés, semaines A/B, trajets, pauses, copie d'un jour), contrôles et révisions réparties, matières, vacances |
| Entraînement | 5 séances débutant et 22 exercices (technique, variantes, pauses, supports), séances et exercices personnels, journal |
| Habitudes | Tous les jours, certains jours ou x fois par semaine ; accompli, ignoré, non prévu ; historique modifiable |
| Notes | Notes rapides, bilans, idées, réussites, points à améliorer, objectifs, 4 modèles |
| Progression | Graphiques sur 4, 8 ou 12 semaines (avec tableau), comparaison avec ses propres semaines, niveaux désactivables |
| Paramètres | Langue, thème clair, sombre ou système, 5 couleurs, animations réduites, préférences, rappels, catégories, exemples, export, import, sauvegardes, suppression |

Clavier : les commandes sont des éléments standards (`Tab`, `Entrée`, `Espace`, `Échap`, flèches pour les onglets et le calendrier des dates). Le glisser-déposer a une alternative : ouvrir l'élément et changer sa date ou son heure. Aucun parcours complet sans souris n'a été testé. Zoom : `Ctrl` `+`, `Ctrl` `-`, `Ctrl` `0`.

### Comment le générateur décide

Code : [src/domain/planner.ts](src/domain/planner.ts). Il est déterministe et n'écrit rien avant validation.

1. Il bloque d'abord le sommeil (avec une marge après le lever et avant le coucher), l'école et les trajets, le repos après l'école, les activités, les repas protégés et 10 minutes autour des engagements.
2. Il garde les séances existantes. Le mode « réorganiser » ne peut remplacer que les séances qu'il a créées, non modifiées, non faites et à venir. Les retraits sont listés avant validation.
3. Il place le travail scolaire par échéance la plus proche (la priorité ajuste l'ordre), réparti sur les jours les moins chargés. Un devoir sans heure limite doit être fini la veille.
4. Il respecte la durée maximale par jour et laisse toujours une part du temps libre (50 % par défaut, jamais moins de 25 %).
5. Il place ensuite le sport : jours choisis, jamais deux jours de suite, au moins 2 jours sans sport par semaine, fin au moins 2 h avant le coucher.
6. Il annonce ce qui ne tient pas, avec la raison, et suggère de choisir quoi déplacer ou d'en parler à un parent ou un professeur.

### Niveaux

Les points sont recalculés à partir de l'historique, donc le repos n'en retire jamais. Des plafonds quotidiens évitent de récompenser la surcharge : **une seule séance de sport compte par jour**, quels que soient sa durée et son effort. Une séance adaptée ou interrompue compte autant. Les règles sont affichées dans l'écran Progression. Supprimer une ancienne entrée retire les points correspondants.

## Données et confidentialité

- **Emplacement :** `%APPDATA%\LevelUpPlanner\` (base `levelup.sqlite`, sauvegardes dans `backups\`). Avec `npm run dev` et `npm start` : `%APPDATA%\LevelUpPlanner-dev\`. Le chemin exact est affiché dans les paramètres, avec un bouton pour ouvrir le dossier.
- Aucun compte, serveur, traceur ni publicité. Les polices sont embarquées. La version installée bloque les connexions réseau de l'application.
- **La base et les exports ne sont pas chiffrés.** Un export contient les notes : le garder dans un endroit sûr.
- **Sauvegardes :** une par jour d'utilisation (7 conservées), avant chaque import (5) et avant une suppression (3), plus les sauvegardes manuelles. Elles sont sur le même disque : exporter aussi ailleurs.
- **Export :** fichier JSON lisible.
- **Import et restauration :** le fichier est entièrement validé, un aperçu compare les quantités, une sauvegarde est créée, puis le remplacement se fait en une seule transaction. Un fichier invalide ne modifie rien.
- **Suppression :** il faut écrire `SUPPRIMER` (ou `DELETE`). Les sauvegardes sont conservées sauf si la case correspondante est cochée. Les exports enregistrés ailleurs ne sont pas touchés.

## Choix technique

| Option | Constat sur le PC de développement | Décision |
|---|---|---|
| WPF / WinUI (.NET) | SDK .NET et outil d'installateur absents | Écartée |
| Tauri | Rust et Visual Studio Build Tools absents (plusieurs Go) | Écartée. Installateur plus léger si un jour ces outils sont installés |
| **Electron + React + TypeScript** | Node.js suffit | **Retenue** |

- **SQLite via `node:sqlite`**, intégré à Electron 45 : aucun module natif à compiler. Transactions, `PRAGMA user_version` pour les migrations, `VACUUM INTO` pour les sauvegardes.
- **zod** valide chaque écriture et chaque import ; les types TypeScript en sont déduits.
- **Dates en heure locale « murale »** (`AAAA-MM-JJ`, `HH:MM`) : un changement d'heure ou de fuseau ne déplace pas un cours.
- **lucide-react** pour les icônes SVG, **Barlow** et **Barlow Condensed** pour le texte, graphiques écrits sur mesure.
- Fenêtre isolée (`contextIsolation`, `sandbox`, sans Node dans l'interface), politique de sécurité de contenu stricte, une seule instance.

La direction visuelle s'appuie sur le skill `ui-ux-pro-max`. Sa génération globale proposait un style pour enfants puis un style de tableau de bord financier : seuls les résultats ciblés adaptés ont été retenus (typographie « Sports/Fitness », palette « Fitness », règles d'ergonomie).

## Développer et compiler

**Prérequis :** Windows 11 64 bits, Node.js 22.12 ou plus récent (testé avec 26.13.1 et npm 11.20.0). Internet est nécessaire pour installer les outils et lors du premier packaging. L'application elle-même n'en a pas besoin.

```powershell
npm ci
```

Electron 45 ne télécharge pas toujours son moteur pendant l'installation :

```powershell
npx install-electron
```

| But | Commande |
|---|---|
| Développement avec rechargement | `npm run dev` |
| Tests de la logique | `npm test` |
| Vérification des types | `npm run typecheck` |
| Build de production | `npm run build` |
| Lancer le build de production | `npm start` |
| Contrôles dans la vraie application | `npm run build` puis `npm run e2e` |
| **Créer l'installateur** | `npm run dist` |
| Dossier d'application sans installateur | `npm run pack:dir` |
| Régénérer l'icône après modification de `build/icon.svg` | `npm run icon` |

`npm run dist` produit `release\LevelUp-Setup-1.0.0.exe`. Contrôles sur l'application empaquetée :

```powershell
node scripts/e2e.mjs --exe release/win-unpacked/LevelUp.exe
```

Les contrôles `e2e` utilisent un dossier de données temporaire, neutralisent les pop-ups de notification et ignorent la souris physique. Ne pas manipuler la fenêtre de test. Les captures sont écrites dans `.e2e\`.

**Traces des essais hors du projet :** après les premiers essais, deux raccourcis du menu Démarrer (« Electron » et « LEVEL UP ») pointaient vers le projet, avec deux clés « Electron Notification Activator » sous `HKCU\Software\Classes\CLSID`. Le dossier de données temporaire ne les empêche pas, et le script `e2e` ne les retire pas. Elles ont été retirées à la main le 30 novembre 2026. Relancer l'application depuis le projet peut les recréer.

**Si `npm run dist` échoue avec `Can't open output file` :** relancer la commande. C'est arrivé une fois ; trois reconstructions puis une exécution complète ont ensuite réussi. Un verrou temporaire sur le fichier est probable (synchronisation OneDrive ou antivirus), sans que le responsable ait été identifié. **Attention :** après cet échec, le `.exe` présent dans `release\` est un fragment d'environ 170 Ko à ne pas utiliser. L'installateur complet pèse environ 108 Mo.

**OneDrive :** ce projet se trouve dans OneDrive, qui synchronise alors `node_modules`, `dist` et `release` (plusieurs centaines de Mo). Déplacer le projet hors de OneDrive évite ces envois et réduit le risque de fichiers verrouillés.

### Changer le nom

Modifier `productName` dans [branding.json](branding.json), puis relancer `npm run dist`. **Ne pas changer `dataDirName` ni `appId`** après la première installation : le premier désigne le dossier des données, le second permet à Windows de reconnaître une mise à jour. `executableName` fixe le nom du `.exe`.

Pour une nouvelle version, augmenter `version` dans `package.json`. Pour changer la structure de la base, **ajouter** une étape à `MIGRATIONS` dans [src/main/db.ts](src/main/db.ts) sans modifier les précédentes.

### Organisation du code

```
src/shared/    types et validation (schema.ts), dates, export/import, contrat IPC
src/domain/    logique pure et testée : générateur, récurrences, tâches, habitudes, niveaux, rappels
src/content/   exercices et séances (français et anglais)
src/i18n/      traductions ; une clé manquante dans une langue bloque la compilation
src/main/      processus principal : fenêtre, SQLite, sauvegardes, notifications
src/preload/   pont sécurisé
src/renderer/  interface React : composants, formulaires, écrans, styles
tests/         tests unitaires
scripts/       développement, build, icône, contrôles de bout en bout
```

## Limites connues

**Rappels**
- Ils fonctionnent **seulement quand l'application est ouverte** (éventuellement près de l'horloge avec l'option dédiée). Pas de démarrage automatique avec Windows.
- L'affichage réel d'une notification Windows dépend de ses réglages (« Ne pas déranger »…). Les contrôles automatiques confirment que l'application **envoie** la notification, sans vérifier son affichage à l'écran. Utiliser « Envoyer une notification de test » après installation.
- Si l'ordinateur est en veille plus de 10 minutes après l'heure prévue, le rappel est abandonné. Les rappels placés dans la période silencieuse ne sont pas rejoués.

**Fonctions non incluses**
- Pas de pièces jointes aux tâches.
- Pas de synchronisation, d'import de calendrier (`.ics`) ni d'impression.
- Un coucher après minuit est traité comme minuit par le générateur, et un événement ne peut pas passer minuit.
- La répétition personnalisée des événements correspond à « jours choisis, toutes les 1 à 8 semaines, avec date de fin » (l'écran propose 1 à 4 semaines).
- Une tâche répétée crée l'occurrence suivante quand la précédente est terminée ou annulée.
- Les titres saisis, les exercices personnels et les exemples déjà chargés ne sont pas traduits quand on change de langue.
- Les fenêtres Windows d'ouverture et d'enregistrement de fichiers suivent la langue de Windows.

**Générateur**
- C'est une suggestion par règles, pas une optimisation parfaite. Pour un travail dû bien après la semaine, seule une part est planifiée. « Régénérer » propose d'autres arrangements, qui peuvent parfois se ressembler.

**Distribution**
- Windows 64 bits uniquement, installateur d'environ 108 Mo, sans mise à jour automatique.
- Non signé : bloqué quand le Contrôle intelligent des applications est activé (voir [Installer](#installer-utilisation-normale)).
- La petite fenêtre minimale est de 760 × 560. La grille de la semaine défile alors horizontalement dans son cadre.

**Accessibilité**
- Les noms accessibles, le clavier de base et les contrastes des couleurs du thème sont contrôlés. Aucun test avec un lecteur d'écran n'a été réalisé.

## Vérifications

Réalisées le 30 novembre 2026 sur Windows 11 Pro (build 26300) :

- `npm run typecheck` et `npm test` : 104 tests réussis (logique : dates et changements d'heure, récurrences, générateur, tâches, habitudes, niveaux, rappels, migrations, sauvegardes, export et import, contenu sportif).
- `npm run e2e` sur le build, puis les 56 contrôles réussis sur `release\win-unpacked\LevelUp.exe` : configuration initiale, ajout, modification et suppression d'une tâche, événement scolaire et alerte de chevauchement, glisser-déposer, copie de semaine, révisions, générateur (proposition, régénération, modification refusée pendant le sommeil, acceptation, annulation) sur des données d'exemple marquées, habitude, note, journal sportif, tous les écrans en thème sombre, clair et à 760 × 560, contrastes pour les 5 couleurs, passage en anglais, export, import, fichier invalide, sauvegardes, envoi et affichage d'un rappel, erreur d'écriture simulée, blocage réseau (version empaquetée), redémarrage, suppression totale.
- `npm run dev` : démarrage sans erreur.
- `npm run dist` : installateur construit.
- **Essai d'installation : bloqué.** Le Contrôle intelligent des applications a refusé de lancer l'installateur (règle `VerifiedAndReputableDesktop`, événements 3033 et 3077 du journal CodeIntegrity). La comparaison du registre, du menu Démarrer, du Bureau et des dossiers d'applications avant et après n'a montré aucun écart. **Installation, mise à jour et désinstallation restent à vérifier.**
- **`npm start` : échec, ensuite.** Le Contrôle intelligent des applications a refusé `rolldown-binding.win32-x64-msvc.node`, dont Vite a besoin pour construire. Le message affiché, « Cannot find native binding », est trompeur : réinstaller les paquets n'est pas la solution indiquée par le journal de Windows. `npm run dev`, `npm test` et `npm run dist` utilisent aussi Vite et n'ont pas été relancés. Les réussites ci-dessus datent d'avant ce blocage.
- `release\win-unpacked\LevelUp.exe` relancé ensuite, avec des données temporaires : écran de bienvenue affiché, base créée, aucun blocage dans le journal. Il a été lancé par PowerShell ; le double-clic n'a pas été essayé.
