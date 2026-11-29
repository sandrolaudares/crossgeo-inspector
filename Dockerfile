# CrossGeo Inspector
# WORKDIR is /srv/inspector on purpose. A WORKDIR of /app collides with the
# Next.js route segment named app when the standalone server resolves files.
# The runner keeps the full (pruned) node_modules because pdfkit and sharp load
# data files at runtime (PDF report preview).

FROM node:22-bookworm-slim AS deps
WORKDIR /srv/inspector
RUN apt-get update \
  && apt-get install -y --no-install-recommends python3 make g++ \
  && rm -rf /var/lib/apt/lists/*
COPY package.json package-lock.json ./
RUN npm ci

FROM node:22-bookworm-slim AS builder
WORKDIR /srv/inspector
ENV NEXT_TELEMETRY_DISABLED=1
COPY --from=deps /srv/inspector/node_modules ./node_modules
COPY . .
RUN npm run build && npm prune --omit=dev

FROM node:22-bookworm-slim AS runner
WORKDIR /srv/inspector
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV PORT=8080
ENV HOSTNAME=0.0.0.0
ENV DATA_DIR=/data
RUN apt-get update \
  && apt-get install -y --no-install-recommends libstdc++6 ffmpeg fonts-dejavu-core \
  && rm -rf /var/lib/apt/lists/* \
  && mkdir -p /data \
  && chown -R node:node /srv/inspector /data
COPY --from=builder --chown=node:node /srv/inspector/package.json ./package.json
COPY --from=builder --chown=node:node /srv/inspector/next.config.ts ./next.config.ts
COPY --from=builder --chown=node:node /srv/inspector/public ./public
COPY --from=builder --chown=node:node /srv/inspector/.next ./.next
COPY --from=builder --chown=node:node /srv/inspector/node_modules ./node_modules
USER node
EXPOSE 8080
CMD ["npm", "start"]
