#!/usr/bin/env bash
# Targeted delta-sync: re-migrate ONLY the reference_books namespace to Qdrant, without
# touching production's checkpoint entry (already done:true, 46,246 points, left alone).
#
# The migration script skips any namespace already marked done:true on resume, so picking up
# vectors added after the original run (English book, plus the ~100 reference_books vectors the
# first pass came up short on) means clearing that one namespace's checkpoint entry first.
# Point IDs are UUIDv5(namespace:pineconeId) — idempotent, so this overwrites in place, no dupes.
set -euo pipefail
cd /var/www/sadhya/backend-firestore

BACKUP=".migration/pinecone-to-qdrant.json.bak-$(date +%s)"
cp .migration/pinecone-to-qdrant.json "$BACKUP"
echo "backed up checkpoint -> $BACKUP"

node -e '
const fs = require("fs");
const p = ".migration/pinecone-to-qdrant.json";
const cp = JSON.parse(fs.readFileSync(p, "utf8"));
const before = cp.namespaces.reference_books;
delete cp.namespaces.reference_books;
cp.status = "running";
fs.writeFileSync(p, JSON.stringify(cp, null, 2));
console.log("cleared reference_books checkpoint entry (was:", JSON.stringify(before) + ")");
console.log("production entry left untouched:", JSON.stringify(cp.namespaces.production));
'

echo
echo "=== migrating reference_books (Pinecone -> Qdrant) ==="
npx tsx scripts/migrate-pinecone-to-qdrant.ts --namespace reference_books

echo
echo "=== verifying reference_books parity ==="
npx tsx scripts/verify-migration.ts --namespace reference_books --sample 150
