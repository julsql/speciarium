# Speciarium API

Quarkus (Java) API of [Speciarium](../README.md), with PostgreSQL (schema managed by Flyway) and Redis.

## Features

- Species, observations and photo uploads
- Accounts, shared collections, progress notifications over WebSocket

## Getting started

### Prerequisites

JDK 21, Maven, Docker, and the [`.env` file](../README.md#configuration) at the repository root.

### Run

From the repository root:

```bash
docker compose up -d postgres redis
set -a; . ./.env; set +a
export POSTGRES_PORT=5433    # port published by docker compose
cd backend && mvn quarkus:dev   # http://localhost:8000
```

## Configuration

See the [root README](../README.md#configuration).

## Tests

From `backend/`:

```bash
mvn clean test   # Docker required: throwaway PostgreSQL and Redis containers
```
