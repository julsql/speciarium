# Speciarium API

Quarkus (Java 21) API of [Speciarium](../README.md): species, observations, photo uploads, accounts
and progress notifications over WebSocket. PostgreSQL (schema managed by Flyway) and Redis.

## Prerequisites

JDK 21, Maven, Docker, and the [`.env` file](../README.md#configuration) at the repository root.

## Run

From the repository root:

```bash
docker compose up -d postgres redis
set -a; . ./.env; set +a
export POSTGRES_PORT=5433    # port published by docker compose
cd backend && mvn quarkus:dev   # http://localhost:8000
```

## Tests

From `backend/`:

```bash
mvn clean test   # Docker required: throwaway PostgreSQL and Redis containers
```
