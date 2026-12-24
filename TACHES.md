# Duo Cut Studio : suivi pour le prochain développeur ou la prochaine IA

## Projet
Éditeur vidéo (React, Vite, Express, Electron). Dépôt : github.com/mistersamy003/Duo-Cut-Studio. Propriétaire francophone, sous Windows (PowerShell).
- `server.ts` : `/api/chat`, `/api/review`, génération de script, voix
- `electron-main.cjs`, `preload.cjs`, `vault.cjs` : fenêtre, mises à jour, veille, clés chiffrées
- `src/components/AssistantChat.tsx`, `agent.ts` (clique sur les éléments `data-agent`), `review.ts`, `FlowImages.tsx`, `UpdateButton.tsx`
- Vérifier : `npx tsc --noEmit`, `npm run build`, `npm run build:server`, puis `npm run dist:win`
- Publier : release GitHub `vX.Y.Z` avec `DuoCut-Studio-Installation.exe`, son `.blockmap` et `latest.yml`

## Règles
Chaque vidéo est liée à la Parole de Dieu (Louis Segond 1910, aucun verset inventé). Publication publique confirmée par l’utilisateur. Clés chiffrées, jamais sur GitHub.

## Fait (compilé, à tester sous Windows)
- [x] Clés API, chat, voix, curseur, pause et arrêt, séries, YouTube, images Flow, mise à jour
- [x] v1.8.0 : bouton MAJ permanent, liste des tâches, choix multiples, contrôle visuel (12 premières scènes)

- [x] v1.9.0 : voix Gemini TTS, onglet Paramètres, indicateur d’écoute, SEO et tags automatiques, design (skill apple-design), bouton MAJ

- [x] v1.10.0 : voix off Gemini de toutes les scènes (bouton et assistant), durées calées, pauses, bruitages de chapitre

## À faire
- [ ] Baisser la musique sous la voix ; faire écouter le rendu final à Gemini
- [ ] Voix hors ligne open source (Piper)
- [ ] Ressorts et gestes avec vélocité (design)
- [ ] **YouTube** : ajouter `localhost` aux domaines autorisés Firebase. Si Google refuse ensuite la fenêtre Electron : OAuth « application de bureau » (PKCE) dans le navigateur
- [ ] Contrôle audio : générer la voix off, mesurer durées et silences, ajuster les scènes, faire écouter à Gemini
- [ ] Bruitages (`ADD_SFX`), pauses dans le récit, musique baissée sous la voix, sous-titres, filtres
- [ ] Miniature et SEO par l’assistant ; pause avant export pour les images Flow
- [ ] Reprise d’une série après erreur ; contrôle de plus de 12 scènes
- [ ] Voix en direct (Gemini Live) ; assistant sur tablette
