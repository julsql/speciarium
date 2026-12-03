# Déploiement v2 : coexistence avec la v1, puis bascule

Ce document décrit **ce qui a été mis en place pour faire coexister la v1 (Django) et la v2
(Quarkus + React)**, et la **checklist complète pour supprimer la v1** et passer la v2 sur
`speciarium.julsql.fr`. Tout ce qui est marqué 🧹 est temporaire et doit être défait à la bascule.

## 1. État pendant la coexistence

| | v1 (Django) | v2 (Quarkus + React) |
|---|---|---|
| URL | https://speciarium.julsql.fr | https://speciarium-v2.julsql.fr |
| Images GHCR | `ghcr.io/julsql/speciarium` | `ghcr.io/julsql/speciarium-backend`, `ghcr.io/julsql/speciarium-frontend` |
| Manifests k3s (`~/dev/server/k3s`) | `speciarium/django.yaml`, `ingress.yaml`, `config.yaml` (ConfigMaps `speciarium-config`, `speciarium-nginx`) | `speciarium/v2.yaml` (Deployment/Service/Ingress `speciarium-v2`, Middleware `noindex`) |
| Indexation | indexée (robots.txt, sitemap) | 🧹 **non indexée** : en-tête `X-Robots-Tag: noindex, nofollow` (Middleware Traefik `speciarium/noindex`) |
| Sessions | Django | Redis (`speciarium:session:*`), indépendantes de la v1 |

**Partagé entre les deux** (même namespace `speciarium`) : Postgres (`postgres`), Redis (`redis`),
volume des photos (PVC `speciarium-media`, monté en `/app/src/media` en v1 et `/media` en v2),
Secret `speciarium-secrets` (même `SECRET_KEY`, mêmes identifiants DB et SMTP).

**Schéma de la base** : 🧹 piloté par les **migrations Django** (initContainer `migrate` de la v1).
La v2 valide le schéma au démarrage (`hibernate-orm.database.generation=validate`) et son
initContainer `wait-schema` attend que la migration `main.0016_photo_pinned` (à monter à chaque nouvelle migration utilisée par la v2) soit
appliquée. Contraintes de compatibilité tenues pendant la coexistence :
- nouvelles colonnes avec `db_default` (la v1 insère sans les connaître : migration 0014) ;
- thème `dark` ajouté en base (0013) mais masqué dans le profil Django ; `modern` = clair côté v2.

**CI** (`.github/workflows/docker.yml`) : 🧹 à chaque push sur `main`, matrice de 3 images
(`speciarium`, `speciarium-backend`, `speciarium-frontend`) puis webhook Keel pour chacune.
🧹 Le frontend est construit avec `SITE_URL=https://speciarium-v2.julsql.fr` (canonical, sitemap,
robots.txt, Open Graph).

**Monitoring** : 🧹 sonde blackbox `speciarium-v2` dans `monitoring/prometheus.yaml`.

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
- [ ] Choisir le nouveau propriétaire des migrations, la v1 disparaissant avec son initContainer
      `migrate` : **Flyway** dans le backend Quarkus (`quarkus-flyway`, baseline = schéma actuel
      après `0016`, `baseline-on-migrate`) — recommandé.
- [ ] Retirer l'initContainer `wait-schema` de `speciarium/v2.yaml` (il attend une migration Django).
- [ ] Migration de données : utilisateurs sur le thème `modern` → `default`, puis supprimer la ligne
      `modern` de `main_theme` et le code `Theme.LEGACY` / `Theme.effectiveName` du backend.
- [ ] `db_default` des colonnes d'upload : peuvent rester (inoffensifs).

### Infra (`~/dev/server/k3s`)
- [ ] Ingress : faire pointer `speciarium.julsql.fr` vers le Service `speciarium-v2`
      (ou renommer `speciarium-v2` → `speciarium` dans `v2.yaml` et supprimer l'ancien).
- [ ] **Réouvrir l'indexation** : supprimer l'annotation
      `traefik.ingress.kubernetes.io/router.middlewares: speciarium-noindex@kubernetescrd`
      et le Middleware `noindex`. Vérifier :
      `curl -sI https://speciarium.julsql.fr | grep -i x-robots-tag` → **rien**.
- [ ] `speciarium-v2.julsql.fr` → redirection **301** vers `speciarium.julsql.fr` (Middleware
      `redirectRegex`, comme `portfolio.yaml`), puis la retirer après quelques mois.
- [ ] Redirections 301 des anciennes URL Django encore référencées (favoris, Google) :
      `/accounts/login/` → `/login`, `/accounts/signup/` → `/signup`, `/accounts/demo-login/` → `/`,
      `/password-reset/` → `/forgot-password`, `/reset/*` → `/forgot-password`, `/profile` → `/profil`,
      `/photos/` → `/photos`, `/carte/` → `/carte`, `/blog/` → `/`.
      `/profile/retrospective/<token>` est déjà compatible.
- [ ] Supprimer la v1 : Deployment/Service `speciarium` (`django.yaml`), ConfigMaps
      `speciarium-config` et `speciarium-nginx` (`config.yaml`, garder `postgres-init`),
      ancien Ingress `speciarium` (`ingress.yaml`) et son secret TLS si non réutilisé.
- [ ] `jobs/update-taxonomy.yaml` utilise l'image Django (`manage.py update_species_taxonomy`) :
      le porter côté Quarkus (endpoint admin ou commande) ou le supprimer.
- [ ] `v2.yaml` : `SITE_URL=https://speciarium.julsql.fr` (env du backend : liens des emails).
- [ ] Renommer `speciarium-v2-backend` → `speciarium-backend` (et `BACKEND_UPSTREAM` du frontend).
- [ ] Monitoring : sonde `speciarium` gardée (bonne URL), sonde `speciarium-v2` supprimée.
- [ ] README k3s : mettre à jour la liste des Deployments annotés Keel (`speciarium` → `speciarium-v2`).

### Repo applicatif
- [ ] Workflow `docker.yml` : retirer l'image `speciarium` (Django) de la matrice ; frontend avec
      `SITE_URL=https://speciarium.julsql.fr` (c'est la valeur par défaut du Dockerfile).
- [ ] CI `ci.yml` : retirer le job `python-check` ; ajouter un job backend (`mvn clean test`).
- [ ] Supprimer la v1 : `src/` (Django), `requirements.txt`, `Dockerfile` racine, `etetoolkit/`,
      composes Django, lignes `frontend/` `backend/` de `.dockerignore`, règle `lib/` Python du
      `.gitignore` (et son exception `!frontend/src/lib/`).
- [ ] `backend/scripts/dump-test-schema.sh` : ne plus dépendre de la base migrée par Django
      (schéma de test issu de Flyway).
- [ ] Mettre à jour `README.md`, `REFONTE.md`, `docs/upload-contract.md`, ce fichier.
- [ ] GHCR : supprimer le package `speciarium` (v1) une fois la bascule stabilisée.

### Après
- [ ] SEO : `robots.txt` et `sitemap.xml` servis sur `speciarium.julsql.fr` avec les bonnes URL ;
      Google Search Console : soumettre le sitemap, inspecter `/` (plus de `noindex`).
- [ ] Vérifier Open Graph / JSON-LD (URL canoniques en `speciarium.julsql.fr`).
- [ ] Surveiller Grafana (sonde, erreurs 5xx) et les logs du backend quelques jours.
