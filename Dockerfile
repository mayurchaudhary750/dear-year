FROM node:22-bookworm-slim AS base

RUN apt-get update && apt-get install -y --no-install-recommends \
    openssl \
    ca-certificates \
    curl \
  && rm -rf /var/lib/apt/lists/*

RUN corepack enable && corepack prepare pnpm@12.26.0 --activate

WORKDIR /app

# Build everything in one stage to keep pnpm workspace links intact for Next.js, NestJS, and Prisma
FROM base AS builder

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY packages/config/package.json ./packages/config/package.json
COPY packages/shared-types/package.json ./packages/shared-types/package.json
COPY packages/validation/package.json ./packages/validation/package.json
COPY apps/api/package.json ./apps/api/package.json
COPY apps/web/package.json ./apps/web/package.json

RUN pnpm install --frozen-lockfile

COPY packages ./packages
COPY apps/api ./apps/api
COPY apps/web ./apps/web

# Next.js bakes rewrites from API_PROXY_TARGET during build
ENV NEXT_TELEMETRY_DISABLED=1
ENV NEXT_PUBLIC_API_BASE_URL=/api/v1
ENV API_PROXY_TARGET=http://127.0.0.1:4000

RUN pnpm --filter @life-tracker/api prisma:generate \
 && pnpm --filter @life-tracker/shared-types build \
 && pnpm --filter @life-tracker/validation build \
 && pnpm --filter @life-tracker/api build \
 && pnpm --filter @life-tracker/web build \
 && rm -rf /app/apps/web/.next/cache /app/apps/web/e2e /app/apps/api/test

FROM base AS runner

WORKDIR /app
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV API_PROXY_TARGET=http://127.0.0.1:4000

COPY --from=builder /app /app
COPY docker-entrypoint.sh /app/docker-entrypoint.sh
RUN chmod +x /app/docker-entrypoint.sh

EXPOSE 3000

CMD ["/app/docker-entrypoint.sh"]
