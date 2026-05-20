# Stage 1: base image with Node and Yarn
FROM node:22-alpine AS base
RUN corepack enable

# Stage 2: install all dependencies
FROM base AS deps
WORKDIR /app
COPY package.json yarn.lock .yarnrc.yml ./
COPY apps/web/package.json ./apps/web/
COPY packages/db/package.json ./packages/db/
COPY packages/ui/package.json ./packages/ui/
COPY packages/query/package.json ./packages/query/
RUN yarn install --frozen-lockfile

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

# Stage 4: minimal runtime image
FROM base AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
RUN addgroup --system --gid 1001 nodejs \
  && adduser --system --uid 1001 nextjs

COPY --from=builder --chown=nextjs:nodejs /app/apps/web/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/apps/web/.next/static ./apps/web/.next/static
COPY --from=builder --chown=nextjs:nodejs /app/apps/web/public ./apps/web/public

RUN mkdir -p /data && chown nextjs:nodejs /data
VOLUME /data

USER nextjs
EXPOSE 3000
ENV PORT=3000
ENV HOSTNAME="0.0.0.0"
ENV DATABASE_URL="file:/data/fabulo.db"

CMD ["node", "apps/web/server.js"]
