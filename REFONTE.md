# Speciarium — refonte React + Quarkus

Branche : `feat/refonte-react-quarkus`

## Architecture

```
speciarium/
├── backend/        Quarkus 3 (Java 21) — REST + WebSocket + upload
├── frontend/      React 18 + Vite + TS — design « Cabinet »
└── docker-compose.yml
```

- **Base de données** : Postgres 18, schéma hérité de Django (mode JPA `validate`).
  Le schéma est géré par **Flyway** (`backend/src/main/resources/db/migration`, `V1__baseline.sql` =
  schéma hérité de Django ; bases existantes baselinées en version 1).
  Les nouvelles entités JPA dans `backend/src/main/java/fr/speciarium/model/`
  pointent sur les tables `main_*` existantes.
- **Hash de mot de passe** : `pbkdf2_sha256$<iter>$<salt>$<hash>` — compatible
  avec les comptes Django existants (`DjangoPasswordHasher`).
- **Sessions** : cookie HttpOnly + token côté Redis (`SessionStore`).
- **Médias** : volume partagé `src/media/` ; `MediaResource` sert `/media/**`
  avec sandbox sur le chemin racine.
- **WebSocket progress** : `/ws/progress` (port unique 8000), broadcast simple.

## Backend (Quarkus)

| Endpoint | Description |
|---|---|
| `POST /api/auth/login` | login user/password |
| `POST /api/auth/demo` | session sur le compte démo |
| `POST /api/auth/signup` | inscription + collection initiale |
| `POST /api/auth/logout` | invalide le token Redis |
| `GET /api/auth/me` | utilisateur courant |
| `GET /api/species` | liste paginée + filtres + tri |
| `GET /api/species/{id}/photos` | photos d'une espèce dans la collection courante |
| `GET /api/photos` | mur de photos paginé + filtres |
| `GET /api/photos/hash?collection_id=` | clés `<path>:<hash>` (propriétaire ou membre ; défaut : collection active) |
| `GET /api/collections` | collections accessibles |
| `POST /api/collections` | créer |
| `POST /api/collections/{id}/select` | définir la collection courante |
| `GET /api/filter-options?field=` | options filtrées (port de `get_filtered_options`) |
| `POST /api/upload-images/{collectionId}` | lot multipart `images[]`, `metadata`, `upload_id` → 202 `{uploadId, accepted, skipped}` |
| `POST /api/upload-images/{collectionId}/finalize` | JSON `{upload_id, imageToDelete}` → 202, suppressions après traitement |
| `GET /api/upload-images/status/{uploadId}` | `UploadStatus` (auteur de l'envoi uniquement) |
| `PATCH /api/collections/{id}` | renommer (propriétaire) |
| `DELETE /api/collections/{id}` | supprimer (vide, pas la dernière) |
| `POST /api/collections/share` | ajouter un spectateur (propriétaire) |
| `DELETE /api/collections/{id}/members/{username}` | retirer un spectateur |
| `POST /api/collections/{id}/clean` | réconcilier fichiers et base (après upload) |
| `GET /api/retrospective` | récap de l'année (session) |
| `GET /api/retrospective/season` | saison du récap (1er déc. → 1er janv.) |
| `GET /api/retrospective/shared/{token}` | récap public partagé |
| `POST /api/retrospective/regenerate` | nouveau lien de partage |
| `POST /api/auth/password-reset` | envoi du lien de réinitialisation |
| `GET/POST /api/auth/password-reset/{uid}/{token}` | vérifier / définir le mot de passe |
| `GET /media/{path}` | fichiers médias |
| `WS  /ws/progress/{uploadId}` | `{"type":"status", ...UploadStatus}` à chaque étape |

Règles de droits (portées de Django) : le compte témoin est en lecture seule ;
upload, renommage, partage, retrait et nettoyage sont réservés au propriétaire.

### Upload v2 (contrat : `docs/upload-contract.md`)

Asynchrone : le lot est déplacé dans un staging persistant
`${media}/staging/{uploadId}/` (`{clé}.bin` + `{clé}.json`, `finalize.json`) puis
traité par `UploadQueue` (pool `speciarium.upload.workers`, défaut 3) ; statut et
compteurs persistés dans `main_uploadaction` (migration Django `0014`).

1. Lot : garde de chemin (`normalize` + `startsWith`, sinon 400), idempotence
   `(collection, vignette, hash)` déjà en base ou déjà en staging → `skipped`.
2. Espèces inconnues du lot résolues avant traitement, en parallèle (4), hors
   transaction ; création find-or-create (retry sur violation d'unicité).
3. Par image (une transaction) : chemin → pays/région/continent, latin/détails ;
   date + GPS depuis `metadata` du client (EXIF serveur lu une fois en repli) ;
   le fichier reçu (déjà 1000px) devient « small » tel quel, seule la vignette 300
   est générée (webp lu via TwelveMonkeys, vignette encodée en PNG). Fichiers
   écrits en temporaire et déplacés après commit.
4. Compteurs : « modifié » = hash déjà présent hors de cet upload (les suppressions
   n'ayant lieu qu'à la finalisation, un renommage est compté modifié).
5. Finalisation, quand la file de l'upload est vide : suppressions (lignes en lots,
   fichiers après commit et seulement s'ils ne sont plus référencés),
   `reassign_rename_origins`, `CollectionCleaner.clean`, statut `done`.
6. Au démarrage, les uploads `running`/`finalizing` sont repris depuis le staging.

Taxonomie (`TaxonomyService`, port de `info_species.py`) : taxon iNaturalist à
correspondance exacte (nom ou `matched_term`), lignée via `/taxa/{id}`, puis GBIF
`/species/match` (indice de règne iNat) pour combler les rangs vides. HTTP derrière
`TaxonomyApi` (timeouts 5 s / 10 s), cache mémoire borné ; en cas d'erreur réseau
l'espèce est créée sans taxonomie (non mise en cache).

## Frontend (React)

- `Vite + React 18 + TypeScript + react-router 6`
- Design tokens dans `src/design/tokens.ts` (paper/ink/oklch + textures SVG)
- Polices Google : EB Garamond, Cormorant Garamond, Italianno, JetBrains Mono
- Composants partagés :
  - `Paper`, `DoubleFrame`, `Divider`, `CornerFlourish`, `Logo`, `Engraving`
  - `ChipBtn`, `InkButton`, `IconBtn`, `CatalogTag`, `Latin`
  - `PhotoThumb` (vraie image, cadre vintage + overlay catalogue) + `PhotoGrid` adaptatif
  - `Lightbox` (raccourcis clavier ←/→/Esc, thumbs strip, `MiniLocator`)
  - `MiniLocator` (mini-globe orthographique SVG centré sur les coordonnées)
- Pages :
  - `/` — landing publique, pré-rendue au build pour le SEO
  - `/login`, `/signup`, `/forgot-password`, `/reset-password/:uid/:token`
  - `/recap` — rétrospective ; `/profile/retrospective/:token` — récap public
    (même URL que les liens partagés depuis Django)
  - `/especes` — table + sidebar filtres + panneau droit (photos + bouton Carte)
  - `/photos` — mur groupé (Année/Espèce/Lieu), 3 tailles, lightbox
  - `/carte` — fond parchemin sépia + pins de cluster + callout + rose des vents
  - `/profil` — bannière + stats (4 cartes), collections, répartition par classe

### Persistance des préférences de vue

`localStorage` key `speciarium:visibleColumns:v1` — à terme, migrer dans le
profil serveur (champ JSON sur `AppUser`).

## Lancement local (dev)

```bash
# 1. Postgres + Redis
docker compose up postgres redis

# 2. Backend (port 8000 par défaut ; -Dquarkus.http.port=8080 si Django tourne)
cd backend && mvn quarkus:dev

# 3. Frontend
cd frontend && npm install && npm run dev
# → http://localhost:5173 (proxy /api, /media, /ws vers BACKEND_URL, défaut :8000)
```

## Tests

```bash
cd backend && mvn test     # JUnit + @QuarkusTest (Postgres/Redis éphémères via Docker)
cd frontend && npm test    # Vitest + Testing Library
```

Les tests d'intégration démarrent un Postgres éphémère migré par Flyway. Tout changement de
schéma = un nouveau `V<n>__description.sql`.

## SEO

`npm run build` pré-rend la landing (`/`) et génère `login/`, `signup/`,
`robots.txt`, `sitemap.xml` (URL du site : variable `SITE_URL`). Les routes
privées sont servies par `spa.html` (noindex) via nginx.

## Lancement production

```bash
docker compose up -d --build
# → http://localhost:8003 (nginx sert le build React + proxy l'API)
```

## Reste à faire

- Administration : l'admin Django (`/admin/`) a disparu avec la v1, pas d'équivalent.
- Thèmes : la sélection est stockée mais le design « Cabinet » n'applique pas
  encore les feuilles de style des thèmes Django.
- Migration de données : utilisateurs sur le thème `modern` → `default`, puis supprimer la ligne
  `modern` de `main_theme` et `Theme.LEGACY` / `Theme.effectiveName` du backend (Flyway).
- Supprimer le package GHCR `speciarium` (v1) ; Search Console : soumettre le sitemap.

## Déploiement

Manifests k3s : repo `k3s-manifests` (`speciarium/v2.yaml`). Rattrapage des embranchements : [docs/backfill-phylum.md](docs/backfill-phylum.md).
