# syntax=docker/dockerfile:1

# Production image for any container host (VPS, Coolify, Fly.io, ...).
#
#   docker build --build-arg NEXT_PUBLIC_APP_URL=https://yourdomain.com -t solosass .
#   docker run -p 3000:3000 --env-file .env.production solosass

FROM node:22-alpine AS base
ENV NEXT_TELEMETRY_DISABLED=1
WORKDIR /app

FROM base AS deps
# Keep in sync with "packageManager" in package.json
RUN npm install --global pnpm@10.0.0
COPY package.json pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile

FROM deps AS builder
COPY . .
# Next.js writes NEXT_PUBLIC_* values into the build output. They cannot be changed at runtime.
ARG NEXT_PUBLIC_APP_URL=http://localhost:3000
ARG NEXT_PUBLIC_TURNSTILE_SITE_KEY=
ARG NEXT_PUBLIC_POSTHOG_KEY=
ARG NEXT_PUBLIC_POSTHOG_HOST=https://us.i.posthog.com
ARG NEXT_PUBLIC_PLAUSIBLE_DOMAIN=
# Secrets are not needed here: pass them when the container starts
RUN NEXT_PUBLIC_APP_URL="$NEXT_PUBLIC_APP_URL" \
    NEXT_PUBLIC_TURNSTILE_SITE_KEY="$NEXT_PUBLIC_TURNSTILE_SITE_KEY" \
    NEXT_PUBLIC_POSTHOG_KEY="$NEXT_PUBLIC_POSTHOG_KEY" \
    NEXT_PUBLIC_POSTHOG_HOST="$NEXT_PUBLIC_POSTHOG_HOST" \
    NEXT_PUBLIC_PLAUSIBLE_DOMAIN="$NEXT_PUBLIC_PLAUSIBLE_DOMAIN" \
    pnpm build

FROM base AS runner
ENV NODE_ENV=production
ENV HOSTNAME=0.0.0.0
ENV PORT=3000
COPY --from=builder --chown=node:node /app/public ./public
COPY --from=builder --chown=node:node /app/.next/standalone ./
COPY --from=builder --chown=node:node /app/.next/static ./.next/static
COPY --from=builder --chown=node:node /app/scripts/check-release.mjs ./scripts/check-release.mjs
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s \
  CMD ["node","scripts/check-release.mjs","--health-only"]
CMD ["node", "server.js"]
