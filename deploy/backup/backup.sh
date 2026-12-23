#!/usr/bin/env bash
# Dump the database, encrypt it, store it off-site, then prove the stored copy restores.
# Run by .github/workflows/backup-db.yml; see "Database backup and restore" in deploy/DEPLOY.md.
set -euo pipefail

: "${DATABASE_URL:?the database to back up}"
: "${RESTORE_URL:?an EMPTY scratch database for the restore test}"
: "${BACKUP_PASSPHRASE:?}" "${S3_ENDPOINT:?}" "${BACKUP_BUCKET:?}"
KEEP_DAYS="${KEEP_DAYS:-30}"
export AWS_DEFAULT_REGION="${AWS_DEFAULT_REGION:-auto}"
# R2 does not accept the checksums newer AWS CLIs add by default.
export AWS_REQUEST_CHECKSUM_CALCULATION=when_required AWS_RESPONSE_CHECKSUM_VALIDATION=when_required

s3() { aws --endpoint-url "$S3_ENDPOINT" s3 "$@"; }
crypt() { gpg --batch --quiet --yes --pinentry-mode loopback --passphrase-fd 3 "$@" 3<<<"$BACKUP_PASSPHRASE"; }
tables() { psql "$1" -XAtc "select count(*) from information_schema.tables where table_schema = 'public'"; }

umask 077
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT
name="wyrdmere-$(date -u +%Y%m%dT%H%M%SZ).dump.gpg"

# repmgr is Fly's own replication bookkeeping, not game data, and no ordinary Postgres can restore it.
pg_dump -Fc --exclude-schema=repmgr --exclude-extension=repmgr -f "$work/db.dump" "$DATABASE_URL"
crypt --symmetric --cipher-algo AES256 -o "$work/$name" "$work/db.dump"
rm "$work/db.dump"
s3 cp --only-show-errors "$work/$name" "s3://$BACKUP_BUCKET/db/$name"
echo "Stored db/$name ($(stat -c %s "$work/$name") bytes)"

# Restore test, from the copy as downloaded again, so the upload and the passphrase are proven too.
s3 cp --only-show-errors "s3://$BACKUP_BUCKET/db/$name" "$work/check.gpg"
crypt --decrypt -o "$work/check.dump" "$work/check.gpg"
pg_restore --exit-on-error --no-owner --no-privileges -d "$RESTORE_URL" "$work/check.dump"
want="$(tables "$DATABASE_URL")"
got="$(tables "$RESTORE_URL")"
[ "$got" = "$want" ] && [ "$got" -gt 0 ] || { echo "Restore test FAILED: $got tables restored, expected $want"; exit 1; }
psql "$RESTORE_URL" -XAtc "select 'Restore test passed: ' || (select count(*) from accounts) || ' accounts, ' || (select count(*) from characters) || ' characters'"

# Only reached after a good backup, so a broken job never eats the old ones.
cutoff="wyrdmere-$(date -u -d "-$KEEP_DAYS days" +%Y%m%dT%H%M%SZ).dump.gpg"
s3 ls "s3://$BACKUP_BUCKET/db/" | awk '{print $4}' | while read -r old; do
  if [[ "$old" == wyrdmere-*.dump.gpg && "$old" < "$cutoff" ]]; then
    s3 rm --only-show-errors "s3://$BACKUP_BUCKET/db/$old"
    echo "Removed db/$old (older than $KEEP_DAYS days)"
  fi
done
