# Speciarium

Web platform to catalogue and explore biodiversity: species observations, photos and collections on an
interactive map. Quarkus (Java) API, React front end, PostgreSQL and Redis; the interface is in French.

> [speciarium.julsql.fr](https://speciarium.julsql.fr)

<p align="center">
  <img src="docs/screenshots/species.png" alt="Species list" width="49%">
  <img src="docs/screenshots/map.png" alt="Observation map, hovering a point" width="49%">
</p>

## Features

- Species catalogue with full taxonomy, synchronised with [iNaturalist](https://www.inaturalist.org/)
  and [GBIF](https://www.gbif.org/)
- Map of geolocated observations
- Bulk photo upload with metadata extraction
- Shared collections, advanced search, real-time notifications
- Yearly retrospective and themes

## Components

- [`backend/`](backend/README.md) — Quarkus API
- [`frontend/`](frontend/README.md) — React app, served by nginx

## Getting started

### Prerequisites

Docker and Docker Compose. For development: JDK 21, Maven and Node.js 24.

### Installation

```bash
git clone https://github.com/julsql/speciarium.git
cd speciarium
cp .env.example .env  # then edit
```

### Run

```bash
docker compose up -d --build   # http://localhost:8003
```

PostgreSQL is published on port 5433 and Redis on 6379; media are stored in `src/media/`. For hot
reload, see the [backend](backend/README.md#run) and [frontend](frontend/README.md#run).

## Configuration

Listed in [`.env.example`](.env.example).

| Variable | Role |
| --- | --- |
| `SECRET_KEY` | Signs password reset links (required in production) |
| `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB`, `POSTGRES_PORT` | Database |
| `EMAIL_HOST_USER`, `EMAIL_HOST_PASSWORD` | SMTP account (Docker Compose uses the production profile, which needs it) |
| `SITE_URL` | Public URL of the site |

## Tests

See [backend](backend/README.md#tests) and [frontend](frontend/README.md#tests).

## Deployment

A push to `main` pushes the images to GHCR and **redeploys production** (manifests in
`k3s-manifests`). Before a first start in production, copy the database and media; `scripts/backup.sh`
backs them up. Other notes (in French): [phylum backfill](docs/backfill-phylum.md),
[upload contract](docs/upload-contract.md).

Backup and migration: [docs/operations.md](docs/operations.md).
