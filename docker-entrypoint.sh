#!/bin/sh
# Container start: apply the pending migrations to the SQLite database (DATABASE_URL, on the /data
# volume by default), then replace this shell with the server so that it receives SIGTERM directly.
set -eu
cd "$(dirname "$0")"

# Next.js only logs a failing instrumentation hook and keeps serving errors: stop here instead.
: "${LOCAL_MODE_TOKEN_SECRET:?must be set, see docs/release.md}"

node prisma-cli/node_modules/prisma/build/index.js migrate deploy --schema prisma/schema.prisma

exec node apps/web/server.js
