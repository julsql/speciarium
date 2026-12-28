# Operations

## Database and media

The schema is created and migrated by Flyway at backend startup; an existing database is baselined at
version 1. Uploads are limited to 200 MB per request. Locally, media are stored in `src/media/`.

Before the first start in production, copy the database and the media.

## Backup

`scripts/backup.sh` dumps the database and archives `src/media/`, typically from cron:

```bash
BACKUP_DIR=/backup/current ./scripts/backup.sh
```

| Variable | Default | Role |
| --- | --- | --- |
| `BACKUP_DIR` | `/backup/current` | Output directory |
| `RETENTION` | `7` | Backups kept of each type |
| `DB_CONTAINER` | `postgres_speciarium` | PostgreSQL container |

With the Docker Compose stack of this repository, set `DB_CONTAINER=speciarium-postgres`.
