# Déploiement v2 : coexistence avec la v1, puis bascule

Ce document décrit **ce qui a été mis en place pour faire coexister la v1 (Django) et la v2
(Quarkus + React)**, et la **checklist complète pour supprimer la v1** et passer la v2 sur
`speciarium.julsql.fr`. Tout ce qui est marqué 🧹 est temporaire et doit être défait à la
suppression de la v1.

> **Code v1 supprimé du repo le 2026-12-12** (`src/`, `requirements.txt`, `Dockerfile`, `etetoolkit/`,
> composes Django, CI Python, image `speciarium` de la matrice). Reste côté infra (`~/dev/server/k3s`)
> et schéma (Flyway), cases non cochées ci-dessous.
>
> **Bascule faite le 2026-12-03** : la v2 est servie sur `speciarium.julsql.fr` (indexée), la v1
> sur `speciarium-v2.julsql.fr` (non indexée). Les deux coexistent encore jusqu'à la suppression
> de la v1 (§ 2).

## 1. État pendant la coexistence (après bascule)

| | v1 (Django) | v2 (Quarkus + React) |
|---|---|---|
| URL | 🧹 https://speciarium-v2.julsql.fr | https://speciarium.julsql.fr |
| Images GHCR | `ghcr.io/julsql/speciarium` | `ghcr.io/julsql/speciarium-backend`, `ghcr.io/julsql/speciarium-frontend` |
| Manifests k3s (`~/dev/server/k3s`) | `speciarium/django.yaml`, `ingress.yaml` (TLS `speciarium-v2-tls`), `config.yaml` (ConfigMaps `speciarium-config` avec 🧹 `SERVER_HOST=speciarium-v2.julsql.fr` et `EXTRA_CSRF_TRUSTED_ORIGINS`, `speciarium-nginx`) | `speciarium/v2.yaml` (Deployments `speciarium-v2` et `speciarium-v2-backend`, Ingress `speciarium-v2` sur speciarium.julsql.fr, TLS `speciarium-tls`, Middleware `noindex`) |
| Indexation | 🧹 **non indexée** : `X-Robots-Tag: noindex, nofollow` (Middleware Traefik `speciarium/noindex`, posé sur l'Ingress v1) | indexée (robots.txt, sitemap en speciarium.julsql.fr) |
| Sessions | Django | Redis (`speciarium:session:*`), indépendantes de la v1 |

**Partagé entre les deux** (même namespace `speciarium`) : Postgres (`postgres`), Redis (`redis`),
volume des photos (PVC `speciarium-media`, monté en `/app/src/media` en v1 et `/media` en v2),
Secret `speciarium-secrets` (même `SECRET_KEY`, mêmes identifiants DB et SMTP).

**Schéma de la base** : 🧹 piloté par les **migrations Django** (initContainer `migrate` de la v1).
La v2 valide le schéma au démarrage (`hibernate-orm.database.generation=validate`) et son
initContainer `wait-schema` attend que la migration `main.0017_species_phylum` (à monter à chaque nouvelle migration utilisée par la v2) soit
appliquée. Contraintes de compatibilité tenues pendant la coexistence :
- nouvelles colonnes avec `db_default` (la v1 insère sans les connaître : migration 0014) ;
- thème `dark` ajouté en base (0013) mais masqué dans le profil Django ; `modern` = clair côté v2.

**CI** (`.github/workflows/docker.yml`) : 🧹 à chaque push sur `main`, matrice de 3 images
(`speciarium`, `speciarium-backend`, `speciarium-frontend`) puis webhook Keel pour chacune.
Le frontend est construit avec `SITE_URL=https://speciarium.julsql.fr` (canonical, sitemap,
robots.txt, Open Graph) ; le backend a `SITE_URL=https://speciarium.julsql.fr` (liens des emails).

**Monitoring** : sonde blackbox `speciarium` (speciarium.julsql.fr, la v2) et 🧹 `speciarium-v1`
(speciarium-v2.julsql.fr) dans `monitoring/prometheus.yaml`.

**Déploiement sans coupure** : deux Deployments, `speciarium-v2-backend` (Service
`speciarium-v2-backend:8000`) et `speciarium-v2` (nginx, Service/Ingress `speciarium-v2`), en
`RollingUpdate` maxSurge 1 / maxUnavailable 0, avec `preStop: sleep 5`. nginx joint le backend via
`BACKEND_UPSTREAM` (défaut `backend:8000` pour docker compose). La file d'upload reste en mémoire
mais un seul backend la traite : celui qui tient le verrou consultatif Postgres (`UploadLeader`).
L'autre répond 503 aux écritures d'upload, le client réessaie (jusqu'à ~33 s). À l'arrêt
(SIGTERM), le backend abandonne les tâches en file (elles restent en staging), laisse 15 s aux
tâches en cours, puis libère le verrou ; le nouveau le prend et reprend le staging.

## 2. Checklist de bascule (suppression de la v1)

### Avant
- [ ] Parité fonctionnelle validée sur speciarium-v2 (imports, partage, récap, reset mot de passe).
- [ ] Sauvegarde de la base **et** du volume media (CronJobs `backups/cronjobs.yaml` + dump manuel).
- [ ] Prévenir les utilisateurs : ils devront **se reconnecter une fois** (les sessions Django ne
      sont pas reprises ; les mots de passe, eux, restent valides : `DjangoPasswordHasher`).
- [ ] Les liens de réinitialisation déjà envoyés par la v1 (`/reset/<uid>/<token>/`) ne seront plus
      valides (format de jeton différent) : rediriger vers `/forgot-password`.

### Schéma de la base (à faire AVANT de supprimer Django)
- [x] (Flyway en place, baseline V1, 2026-12-12) Choisir le nouveau propriétaire des migrations, la v1 disparaissant avec son initContainer
      `migrate` : **Flyway** dans le backend Quarkus (`quarkus-flyway`, baseline = schéma actuel
      après `0016`, `baseline-on-migrate`) — recommandé.
- [x] Retirer l'initContainer `wait-schema` de `speciarium/v2.yaml` (il attend une migration Django).
- [ ] Migration de données : utilisateurs sur le thème `modern` → `default`, puis supprimer la ligne
      `modern` de `main_theme` et le code `Theme.LEGACY` / `Theme.effectiveName` du backend.
- [ ] `db_default` des colonnes d'upload : peuvent rester (inoffensifs).

### Infra (`~/dev/server/k3s`)
- [x] Ingress : `speciarium.julsql.fr` pointe vers le Service `speciarium-v2` (bascule du 2026-12-03).
- [x] **Indexation réouverte** sur speciarium.julsql.fr (plus de `X-Robots-Tag`, vérifié).
- [x] À la suppression de la v1 : supprimer le Middleware `noindex` (`v2.yaml`) et l'annotation
      de l'Ingress v1.
- [x] (redirection retirée directement, 2026-12-13) `speciarium-v2.julsql.fr` (sert la v1 pour l'instant) → redirection **301** vers `speciarium.julsql.fr` (Middleware
      `redirectRegex`, comme `portfolio.yaml`), puis la retirer après quelques mois.
- [x] Redirections 301 des anciennes URL Django encore référencées (favoris, Google) :
      `/accounts/login/` → `/login`, `/accounts/signup/` → `/signup`, `/accounts/demo-login/` → `/`,
      `/password-reset/` → `/forgot-password`, `/reset/*` → `/forgot-password`, `/profile` → `/profil`,
      `/photos/` → `/photos`, `/carte/` → `/carte`, `/blog/` → `/`.
      `/profile/retrospective/<token>` est déjà compatible.
- [x] Supprimer la v1 : Deployment/Service `speciarium` (`django.yaml`), ConfigMaps
      `speciarium-config` et `speciarium-nginx` (`config.yaml`, garder `postgres-init`),
      ancien Ingress `speciarium` (`ingress.yaml`) et son secret TLS si non réutilisé.
- [x] `jobs/update-taxonomy.yaml` supprimé avec la v1 (le backfill phylum Quarkus reste, cf. annexe).
- [x] `v2.yaml` : `SITE_URL=https://speciarium.julsql.fr` (env du backend : liens des emails).
- [ ] (reporté, risque de coupure/Keel) Renommer `speciarium-v2-backend` → `speciarium-backend` (et `BACKEND_UPSTREAM` du frontend).
- [x] Monitoring : sonde `speciarium` = v2 ; supprimer la sonde `speciarium-v1` avec la v1.
- [x] README k3s : Deployments annotés Keel à jour (retirer `speciarium` avec la v1).

### Repo applicatif
- [x] Frontend construit avec `SITE_URL=https://speciarium.julsql.fr`.
- [x] Workflow `docker.yml` : retirer l'image `speciarium` (Django) de la matrice.
- [x] CI `ci.yml` : retirer le job `python-check` ; ajouter un job backend (`mvn clean test`).
- [x] Supprimer la v1 : `src/` (Django), `requirements.txt`, `Dockerfile` racine, `etetoolkit/`,
      composes Django, lignes `frontend/` `backend/` de `.dockerignore`, règle `lib/` Python du
      `.gitignore` (et son exception `!frontend/src/lib/`).
- [x] `backend/scripts/dump-test-schema.sh` (supprimé) : ne plus dépendre de la base migrée par Django
      (schéma de test issu de Flyway).
- [x] Mettre à jour `README.md`, `REFONTE.md`, `docs/upload-contract.md`, ce fichier.
- [ ] GHCR : supprimer le package `speciarium` (v1) une fois la bascule stabilisée.

### Après
- [ ] SEO : `robots.txt` et `sitemap.xml` servis sur `speciarium.julsql.fr` avec les bonnes URL ;
      Google Search Console : soumettre le sitemap, inspecter `/` (plus de `noindex`).
- [ ] Vérifier Open Graph / JSON-LD (URL canoniques en `speciarium.julsql.fr`).
- [ ] Surveiller Grafana (sonde, erreurs 5xx) et les logs du backend quelques jours.

## Annexe : rattrapage des embranchements (phylum)

Les nouvelles espèces reçoivent leur embranchement à l'upload (iNaturalist, puis GBIF pour les
rangs manquants). Pour les espèces créées avant la migration `0017_species_phylum`, un
superutilisateur lance le rattrapage depuis le navigateur connecté (console, même origine) :

```js
// 1. Simulation (rien n'est écrit) : 2 s entre deux espèces (limite iNaturalist)
await fetch('/api/admin/taxonomy/phylum?dry_run=true', { method: 'POST' })
// 2. Avancement et rapport : UPDATED / MISMATCH / NOT_FOUND / UNVERIFIABLE / ERROR
await (await fetch('/api/admin/taxonomy/phylum')).json()
// 3. Écriture réelle, une fois le rapport relu
await fetch('/api/admin/taxonomy/phylum?dry_run=false', { method: 'POST' })
```

L'embranchement n'est écrit que si la lignée retrouvée concorde avec la base (règne, classe,
ordre, famille identiques quand ils sont renseignés des deux côtés, au moins un comparé), et
seulement s'il est encore vide. Les écarts sont listés (`MISMATCH`) pour correction manuelle.
Côté serveur, sans session : variable `SPECIARIUM_BACKFILL_PHYLUM=dry-run` (ou `apply`) sur le
Deployment `speciarium-v2-backend`, rapport dans les logs, puis retirer la variable.

Le traitement tourne en mémoire dans le backend : un redéploiement l'interrompt, il suffit de le
relancer (il ne reprend que les espèces encore sans embranchement).
