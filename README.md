# Speciarium

> Plateforme web de catalogage et d'exploration de la biodiversité — gérez vos observations d'espèces, vos photos et vos collections, le tout sur une carte interactive.

[![Quarkus](https://img.shields.io/badge/Quarkus-4695EB?logo=quarkus&logoColor=white)](https://quarkus.io/)
[![React](https://img.shields.io/badge/React-61DAFB?logo=react&logoColor=black)](https://react.dev/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-18-4169E1?logo=postgresql&logoColor=white)](https://www.postgresql.org/)
[![Docker](https://img.shields.io/badge/Docker-ready-2496ED?logo=docker&logoColor=white)](https://www.docker.com/)

---

## 📸 Aperçu

<p align="center">
  <img src="docs/screenshots/species.png" alt="Liste des espèces" width="49%">
  <img src="docs/screenshots/map.png" alt="Carte des observations, survol d'un point" width="49%">
</p>

<sub>Captures réalisées en mode témoin, avec des données de démonstration.</sub>

## ✨ Fonctionnalités

- 🌿 **Catalogue d'espèces** — taxonomie complète (règne, classe, ordre, famille, genre, espèce) synchronisée avec [iNaturalist](https://www.inaturalist.org/) et [GBIF](https://www.gbif.org/).
- 🗺️ **Carte interactive** — visualisez vos observations géolocalisées avec différents fonds cartographiques.
- 📸 **Galerie photo** — upload massif d'images (jusqu'à 1000 fichiers, 200 Mo) avec extraction automatique des métadonnées.
- 👥 **Collections collaboratives** — partagez vos observations avec d'autres utilisateurs.
- 🔍 **Recherche avancée** — filtres dynamiques par taxon, date, localisation, etc.
- 🔔 **Notifications temps réel** — via WebSockets (Redis).
- 📊 **Rétrospective annuelle** — statistiques personnalisées de vos observations.
- 🎨 **Thèmes personnalisables** — adaptez l'interface à vos préférences.
- 🌐 **Internationalisation** — interface en français.

---

## 🛠️ Stack technique

| Couche | Technologie |
| --- | --- |
| Backend | Quarkus (Java 21), Hibernate ORM |
| Base de données | PostgreSQL 18 |
| Cache / Pub-Sub | Redis 8 |
| Frontend | React, TypeScript, Vite |
| Données scientifiques | API GBIF, API iNaturalist |
| Conteneurisation | Docker, Docker Compose |

---

## 🚀 Démarrage rapide

### Prérequis

- [Docker](https://www.docker.com/) et [Docker Compose](https://docs.docker.com/compose/)
- Un fichier `.env` à la racine (voir [Configuration](#configuration))

### Lancement (développement local)

```bash
# 1. Cloner le repo
git clone <repo-url>
cd speciarium

# 2. Configurer les variables d'environnement
cp .env.example .env  # puis éditer

# 3. Démarrer la stack (backend, frontend, Postgres, Redis)
docker compose up -d --build

# 4. L'app est disponible sur http://localhost:8003
```

---

## Configuration

Toutes les variables d'environnement requises sont listées dans
[`.env.example`](./.env.example) — `cp .env.example .env` puis éditer
suffit pour démarrer.

---

## 📦 Migration / setup initial

Avant le premier démarrage en production, copier la base de données et les médias
(`src/media/` en local, volume `speciarium-media` en production).

---

## 📁 Structure du projet

```
speciarium/
├── backend/             # API Quarkus (Java)
├── frontend/            # SPA React + nginx
├── database/init.sql    # Extensions Postgres (pg_trgm, unaccent…)
├── docker-compose.yml   # Stack dev
└── docs/
```

---

## 🌍 Production

L'application est déployée sur [speciarium.julsql.fr](https://speciarium.julsql.fr).

Le déploiement est entièrement automatisé :

1. Un push sur `main` déclenche le workflow CI [`docker.yml`](./.github/workflows/docker.yml),
   qui build les images backend et frontend et les pousse sur **GHCR**
   (`ghcr.io/julsql/speciarium-backend`, `ghcr.io/julsql/speciarium-frontend`).
2. Le déploiement est automatique : après le push, la CI notifie le serveur
   (webhook Keel), qui met à jour ses pods. Pas de SSH ni de `kubectl` manuel.
3. Les manifests Kubernetes vivent dans le repo `k3s-manifests`.

---

## 📝 Licence

Projet personnel — © JulSql
