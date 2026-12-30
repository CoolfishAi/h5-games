# syntax=docker/dockerfile:1

FROM node:22-alpine AS builder
WORKDIR /app
RUN corepack enable && corepack prepare pnpm@10.33.0 --activate

COPY package.json pnpm-workspace.yaml pnpm-lock.yaml tsconfig.base.json ./
COPY packages ./packages
COPY apps/h5-player ./apps/h5-player
COPY templates ./templates

RUN pnpm install --frozen-lockfile --filter @h5-games/h5-player...
RUN pnpm --filter @h5-games/h5-player build

FROM nginx:1.27-alpine AS runner

COPY apps/h5-player/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=builder /app/apps/h5-player/dist /usr/share/nginx/html

EXPOSE 80

HEALTHCHECK --interval=15s --timeout=3s --start-period=5s --retries=3 \
  CMD wget -q -O /dev/null http://127.0.0.1:80/ || exit 1
