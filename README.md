# Speciarium

> Web platform to catalogue and explore biodiversity — manage your species observations, photos and
> collections, all on an interactive map.

[![Quarkus](https://img.shields.io/badge/Quarkus-4695EB?logo=quarkus&logoColor=white)](https://quarkus.io/)
[![React](https://img.shields.io/badge/React-61DAFB?logo=react&logoColor=black)](https://react.dev/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-18-4169E1?logo=postgresql&logoColor=white)](https://www.postgresql.org/)
[![Docker](https://img.shields.io/badge/Docker-ready-2496ED?logo=docker&logoColor=white)](https://www.docker.com/)

---

## 📸 Preview

<p align="center">
  <img src="docs/screenshots/species.png" alt="Species list" width="49%">
  <img src="docs/screenshots/map.png" alt="Observation map, hovering a point" width="49%">
</p>

<sub>Screenshots taken in demo mode, with sample data.</sub>

## ✨ Features

- 🌿 **Species catalogue** — full taxonomy (kingdom, class, order, family, genus, species)
  synchronised with [iNaturalist](https://www.inaturalist.org/) and [GBIF](https://www.gbif.org/).
- 🗺️ **Interactive map** — view your geolocated observations on several base maps.
- 📸 **Photo gallery** — bulk image upload (up to 1000 files, 200 MB) with automatic metadata
  extraction.
- 👥 **Collaborative collections** — share your observations with other users.
- 🔍 **Advanced search** — dynamic filters by taxon, date, location, etc.
- 🔔 **Real-time notifications** — over WebSockets (Redis).
- 📊 **Yearly retrospective** — personalised statistics about your observations.
- 🎨 **Customisable themes** — adapt the interface to your taste.
- 🌐 **Internationalisation** — the interface is in French.

---

## 🛠️ Tech stack

| Layer | Technology |
| --- | --- |
| Backend | Quarkus (Java 21), Hibernate ORM, Flyway |
| Database | PostgreSQL 18 |
| Cache / Pub-Sub | Redis 8 |
| Frontend | React, TypeScript, Vite, Leaflet |
| Scientific data | GBIF API, iNaturalist API |
| Containers | Docker, Docker Compose |

---

## 🚀 Quick start

### Prerequisites

- [Docker](https://www.docker.com/) and [Docker Compose](https://docs.docker.com/compose/)
- A `.env` file at the root (see [Configuration](#configuration))

### Run locally

```bash
# 1. Clone the repository
git clone https://github.com/julsql/speciarium.git
cd speciarium

# 2. Configure the environment variables
cp .env.example .env  # then edit

# 3. Start the stack (backend, frontend, Postgres, Redis)
docker compose up -d --build

# 4. The app is available on http://localhost:8003
```

The database schema is created at first startup (Flyway), and media are stored in `src/media/`.
The stack also publishes PostgreSQL on port 5433 and Redis on port 6379.

### Development with hot reload

Requires JDK 21, Maven, and Node.js 24 (the version used by CI and the Docker image).

```bash
# Database and cache only
docker compose up -d postgres redis

# Backend, on http://localhost:8000
set -a; . ./.env; set +a     # export the database credentials of .env
export POSTGRES_PORT=5433    # port published by docker compose
cd backend && mvn quarkus:dev
```

```bash
# Frontend, on http://localhost:5173, in another terminal
cd frontend
npm ci
npm run dev
```

The Vite server proxies `/api`, `/media` and `/ws` to `http://localhost:8000` (override with
`BACKEND_URL`).

---

## Configuration

All the required environment variables are listed in [`.env.example`](./.env.example) —
`cp .env.example .env` then editing it is enough to get started.

| Variable | Role |
| --- | --- |
| `SECRET_KEY` | Signs the password reset links (required in production) |
| `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB`, `POSTGRES_PORT` | Database |
| `EMAIL_HOST_USER`, `EMAIL_HOST_PASSWORD` | SMTP account (Gmail in production; in development mode, emails only go to the console) |
| `SITE_URL` | Public URL of the site |

The Docker Compose stack runs the backend with the production profile: password reset emails need a
working SMTP account there.

---

## 🧪 Tests

```bash
# Backend (Docker required: the tests start throwaway PostgreSQL and Redis containers)
cd backend && mvn clean test
```

```bash
# Frontend
cd frontend
npm ci
npm run lint    # ESLint + i18n (missing / unused keys, hardcoded strings)
npx tsc -b
npm test
```

CI runs these on every pull request and push to `main`.

---

## 📦 Migration / initial setup

Before the first start in production, copy the database and the media (`src/media/` locally, the
`speciarium-media` volume in production).

`scripts/backup.sh` dumps the database and archives the media of a server
(`BACKUP_DIR=/backup/current ./scripts/backup.sh`, typically from cron; see the script for its other
variables).

Other documentation (in French): [phylum backfill](docs/backfill-phylum.md),
[upload contract](docs/upload-contract.md).

---

## 📁 Project structure

| Path | Role |
| --- | --- |
| [`backend/`](backend/README.md) | Quarkus API (Java) |
| [`frontend/`](frontend/README.md) | React SPA, served by nginx |
| `database/` | PostgreSQL extensions (`pg_trgm`, `unaccent`…) |
| `scripts/` | Backup |
| `docs/` | Additional documentation |

---

## 🌍 Production

The application is deployed on [speciarium.julsql.fr](https://speciarium.julsql.fr).

Deployment is fully automated:

1. A push to `main` triggers the [`docker.yml`](./.github/workflows/docker.yml) CI workflow, which
   builds the backend and frontend images and pushes them to **GHCR**
   (`ghcr.io/julsql/speciarium-backend`, `ghcr.io/julsql/speciarium-frontend`).
2. After the push, CI notifies the server (Keel webhook), which updates its pods. No manual SSH or
   `kubectl`.
3. The Kubernetes manifests live in the `k3s-manifests` repository.

---

## 📝 License

Personal project — © JulSql
