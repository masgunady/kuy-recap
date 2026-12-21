# syntax=docker/dockerfile:1
# Image kuy-recap (Next.js standalone). Satu image dipakai untuk container web
# dan initContainer migrasi Drizzle (lihat ricap-staging/deployment.yaml).

ARG NODE_VERSION=24

# ---- deps: install semua dependensi sesuai lockfile ----
FROM node:${NODE_VERSION}-bookworm-slim AS deps
WORKDIR /app
ARG PNPM_VERSION=10.24.0
RUN corepack enable && corepack prepare pnpm@${PNPM_VERSION} --activate
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN --mount=type=cache,id=pnpm,target=/root/.local/share/pnpm/store \
    pnpm install --frozen-lockfile

# ---- build ----
FROM deps AS build
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY . .
# DATABASE_URL dummy hanya agar lib/db dapat dimuat saat build (tidak ada koneksi).
# Env asli dibaca saat runtime.
RUN DATABASE_URL=postgresql://build:build@localhost:5432/build pnpm build

# ---- migrator: drizzle-kit saja (devDependency tidak ikut standalone) ----
FROM node:${NODE_VERSION}-bookworm-slim AS migrator
WORKDIR /migrate
COPY package.json /tmp/package.json
RUN npm init -y >/dev/null \
    && npm install --no-audit --no-fund --omit=dev \
       "drizzle-kit@$(node -p "require('/tmp/package.json').devDependencies['drizzle-kit']")" \
       "drizzle-orm@$(node -p "require('/tmp/package.json').dependencies['drizzle-orm']")" \
       "dotenv@$(node -p "require('/tmp/package.json').dependencies.dotenv")" \
       "postgres@$(node -p "require('/tmp/package.json').dependencies.postgres")"

# ---- runner ----
FROM node:${NODE_VERSION}-bookworm-slim AS runner
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    HOSTNAME=0.0.0.0 \
    PORT=3000

# Bundel migrasi, dijalankan initContainer:
#   node /migrate/node_modules/drizzle-kit/bin.cjs migrate
COPY --from=migrator --chown=node:node /migrate /migrate
COPY --chown=node:node drizzle.config.ts /migrate/drizzle.config.ts
COPY --chown=node:node drizzle /migrate/drizzle

COPY --from=build --chown=node:node /app/.next/standalone ./
COPY --from=build --chown=node:node /app/.next/static ./.next/static
COPY --from=build --chown=node:node /app/public ./public

USER node
EXPOSE 3000
CMD ["node", "server.js"]
