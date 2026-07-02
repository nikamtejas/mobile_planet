#!/usr/bin/env bash
# MongoDB backup with retention. Requires mongodump (mongodb-database-tools).
#
#   MONGODB_URI="mongodb+srv://…" ./scripts/backup-mongo.sh [backup-dir] [retention-days]
#
# Cron example (02:30 IST daily):
#   30 2 * * * MONGODB_URI="…" /opt/mobile_planet/scripts/backup-mongo.sh /var/backups/mongo 14
#
# NOTE: if you are on MongoDB Atlas M10+, prefer Atlas continuous cloud backups
# (Console → Backup) as the primary mechanism and keep this as a secondary export.
set -euo pipefail

: "${MONGODB_URI:?Set MONGODB_URI to the connection string to back up}"

BACKUP_DIR="${1:-./backups}"
RETENTION_DAYS="${2:-14}"
STAMP="$(date +%Y%m%d-%H%M%S)"
OUT="$BACKUP_DIR/mobile_planet-$STAMP.archive.gz"

mkdir -p "$BACKUP_DIR"

echo "→ Dumping to $OUT"
mongodump --uri="$MONGODB_URI" --archive="$OUT" --gzip

# Verify the archive is restorable (dry-run listing) before trusting it.
mongorestore --uri="$MONGODB_URI" --archive="$OUT" --gzip --dryRun >/dev/null 2>&1 \
  && echo "→ Archive verified (dry-run restore OK)"

echo "→ Pruning backups older than $RETENTION_DAYS days"
find "$BACKUP_DIR" -name 'mobile_planet-*.archive.gz' -mtime +"$RETENTION_DAYS" -delete

echo "✓ Backup complete: $(du -h "$OUT" | cut -f1) — $(ls "$BACKUP_DIR" | wc -l | tr -d ' ') archives retained"
