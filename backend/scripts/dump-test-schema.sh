#!/usr/bin/env bash
# Régénère le schéma SQL utilisé par les tests d'intégration (Dev Services Postgres).
# Source de vérité : les migrations Django appliquées sur la base locale (docker compose).
set -euo pipefail
cd "$(dirname "$0")/.."
docker exec speciarium-postgres pg_dump -U "${POSTGRES_USER:-user}" -d "${POSTGRES_DB:-speciarium}" \
  --schema-only --no-owner --no-privileges \
  | grep -v '^\\restrict\|^\\unrestrict' > src/test/resources/schema.sql
echo "schema.sql régénéré ($(grep -c 'CREATE TABLE' src/test/resources/schema.sql) tables)"
