# ETIGES Notes Manager

Application de bureau construite avec **Electron + React + SQLite** pour gérer:

- les groupes
- les étudiants
- la saisie des notes
- les résultats annuels
- le tableau diplôme en année finale

## Connexion par défaut

- **Nom d’utilisateur**: `admin`
- **Mot de passe**: `admin123`

## Démarrage

```bash
npm install
npm run dev
```

## Architecture

- `electron/` : fenêtre Electron, preload IPC, base SQLite
- `src/pages/` : écrans de l’application
- `src/components/` : composants réutilisables
- `src/data/programs.js` : matières et coefficients par filière / année

## Règles métier intégrées

- Filières supportées: **polyvalent**, **auxiliaire**, **aide soignant**
- Types d’examen supportés: **contrôle continu**, **examen théorique**, **examen pratique**
- Les matières sont générées automatiquement selon la filière et l’année.
- Les moyennes sont calculées automatiquement à partir des coefficients.
- Les résultats diplôme sont calculés sur la base des moyennes annuelles disponibles pour la filière.

## Point important

Les images fournies montrent aussi un bloc **TIFF / Travail individuel** dans certains tableaux historiques. Dans cette première version, l’application implémente strictement les **3 types d’examen demandés**. L’architecture permet d’ajouter facilement un 4ème bloc plus tard si vous le souhaitez.
