# syntax=docker/dockerfile:1

FROM node:22-alpine AS deps
WORKDIR /app
RUN corepack enable && corepack prepare pnpm@10.33.0 --activate

COPY package.json pnpm-workspace.yaml pnpm-lock.yaml tsconfig.base.json ./
COPY packages/contract/package.json ./packages/contract/package.json
COPY apps/api/package.json ./apps/api/package.json

RUN pnpm install --frozen-lockfile --filter @h5-games/api...

FROM node:22-alpine AS runner
WORKDIR /app

ENV NODE_ENV=production
ENV PORT=3100
ENV HOST=0.0.0.0
ENV STORE_DRIVER=postgres-redis
ENV PARTICIPANT_AUTH_MODE=signed
ENV TRUST_PROXY=true

RUN addgroup -S app && adduser -S app -G app

COPY --from=deps /app/package.json /app/pnpm-workspace.yaml /app/tsconfig.base.json ./
COPY --from=deps /app/node_modules ./node_modules
COPY --from=deps /app/packages/contract/node_modules ./packages/contract/node_modules
COPY --from=deps /app/apps/api/node_modules ./apps/api/node_modules

COPY packages/contract ./packages/contract
COPY apps/api ./apps/api
COPY templates ./templates

RUN chown -R app:app /app
USER app

EXPOSE 3100

HEALTHCHECK --interval=15s --timeout=3s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:' + (process.env.PORT || 3100) + '/health').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["./apps/api/node_modules/.bin/tsx", "apps/api/src/index.ts"]
