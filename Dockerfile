# Stage 1: base image with Node and Yarn
FROM node:22-alpine AS base
# Prisma's engines need OpenSSL, and detect its version from it. Alpine's own version is wanted.
# hadolint ignore=DL3018
RUN apk add --no-cache openssl && corepack enable

# Stage 2: install all dependencies
FROM base AS deps
WORKDIR /app
COPY package.json yarn.lock .yarnrc.yml ./
COPY apps/web/package.json ./apps/web/
COPY packages/db/package.json ./packages/db/
COPY packages/ui/package.json ./packages/ui/
COPY packages/query/package.json ./packages/query/
RUN yarn install --immutable

# Development server, only built by docker-compose.yml, which mounts the sources over this copy.
# Runs as node (uid 1000), so that the files written to the mounts (new migrations) belong to the usual user.
FROM base AS dev
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
ENV CHECKPOINT_DISABLE=1
RUN mkdir /data && chown node:node /app /data
USER node
COPY --from=deps --chown=node:node /app/node_modules ./node_modules
COPY --chown=node:node . .
# Also caches Yarn in the image: no download at startup.
RUN yarn db:generate
EXPOSE 3000
# The schema may have changed since the build: generate the client and apply the migrations first.
CMD ["sh", "-c", "yarn db:generate && yarn db:migrate && exec yarn workspace @fabulo/web dev"]

# Stage 3: build the monorepo
FROM base AS builder
WORKDIR /app
# Yarn 4 (nodeLinker: node-modules) hoists all packages to the root node_modules.
# Per-workspace node_modules directories are not created, so only root is needed.
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN yarn db:generate
ENV NEXT_TELEMETRY_DISABLED=1
RUN yarn build
# The installed Prisma CLI and its dependencies, for the migrations at startup (no download at runtime).
RUN node -e 'const fs = require("fs"); const all = new Set(["prisma"]); \
  for (const name of all) { \
    const dir = "node_modules/" + name; \
    for (const dep of Object.keys(require("./" + dir + "/package.json").dependencies ?? {})) all.add(dep); \
    fs.cpSync(dir, "/prisma-cli/" + dir, { recursive: true, verbatimSymlinks: true }); \
  }'

# Stage 4: minimal runtime image
FROM base AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
# No update check from the Prisma CLI.
ENV CHECKPOINT_DISABLE=1
RUN addgroup --system --gid 1001 nodejs \
  && adduser --system --uid 1001 nextjs

COPY --from=builder --chown=nextjs:nodejs /app/apps/web/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/apps/web/.next/static ./apps/web/.next/static
COPY --from=builder --chown=nextjs:nodejs /app/apps/web/public ./apps/web/public
COPY --from=builder /prisma-cli ./prisma-cli
COPY --from=builder /app/packages/db/prisma/schema.prisma ./prisma/
COPY --from=builder /app/packages/db/prisma/migrations ./prisma/migrations
COPY docker-entrypoint.sh ./

RUN mkdir -p /data && chown nextjs:nodejs /data
VOLUME /data

USER 1001:1001
EXPOSE 3000
ENV PORT=3000
ENV HOSTNAME="0.0.0.0"
ENV DATABASE_URL="file:/data/fabulo.db"
# Set by the release workflow, reported by /api/health.
ARG APP_VERSION=dev
ENV APP_VERSION=$APP_VERSION

# The first checks run every 2s during the start period, then every 30s. Shell form for $PORT.
# hadolint ignore=DL3025
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --start-interval=2s --retries=3 \
  CMD wget -q -O /dev/null "http://127.0.0.1:${PORT}/api/health" || exit 1

# Applies the migrations, then runs the server.
CMD ["./docker-entrypoint.sh"]
