# Tableau de bord de Natacha

Worker Cloudflare qui gère les articles, la liste de sujets et les images
de natachalaurevoyance.fr et tarot-events.ch (commits via l'API GitHub).

- Déploiement : Workers Builds, branche `backoffice`, dossier racine `backoffice`.
- Connexion : Cloudflare Access (code par e-mail), revérifiée dans `src/acces.js`.
- Secret à créer dans Cloudflare : `GITHUB_JETON` (jamais dans le code).
- Tests : `npm test` ; essai local sans GitHub : `node test/serveur-local.mjs`.

Ce dossier est exclu du site Jekyll (`_config.yml`).
