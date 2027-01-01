# syntax=docker/dockerfile:1

FROM node:22-slim AS base
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1

# Nur die Paketlisten: Solange sie gleich bleiben, muss npm nicht neu installieren.
FROM base AS manifests
COPY package.json package-lock.json ./
COPY apps/web/package.json apps/web/
COPY apps/extension/package.json apps/extension/
COPY packages/shared/package.json packages/shared/

FROM manifests AS deps
RUN --mount=type=cache,target=/root/.npm npm ci --no-audit --no-fund

# Installationsskripte braucht hier kein Paket. Ohne sie stört auch kein halb installiertes Entwicklerwerkzeug.
FROM manifests AS web-deps
RUN --mount=type=cache,target=/root/.npm npm ci --omit=dev --ignore-scripts --workspace apps/web --no-audit --no-fund

FROM deps AS web-build
COPY tsconfig.base.json ./
COPY packages packages
COPY apps/web apps/web
# Next.js verlangt beim Vorrendern einen Schlüssel. Der echte kommt erst beim Start dazu und nie ins Image.
RUN --mount=type=cache,target=/app/apps/web/.next/cache \
  AUTH_SECRET=platzhalter-nur-fuer-den-build-schritt npm run build -w apps/web

# Plugins für die Adresse dieser Webseite, zum Laden unter /plugin.
FROM deps AS plugin-zip
COPY tsconfig.base.json ./
COPY packages packages
COPY apps/extension apps/extension
ARG PLUGIN_URL=http://localhost:3000
RUN WXT_APP_URL="$PLUGIN_URL" npm run zip -w apps/extension \
  && mkdir /plugin && cp apps/extension/.output/telejam-chrome.zip apps/extension/.output/telejam-firefox.zip /plugin/

# Webseite, API und Live-Server in einem Prozess. Migrationen laufen beim Start.
FROM base AS web
ENV NODE_ENV=production PORT=3000
COPY --from=web-deps /app ./
COPY tsconfig.base.json ./
COPY packages packages
COPY apps/web apps/web
COPY --from=plugin-zip /plugin apps/web/public/plugin
COPY --from=web-build --chown=node:node /app/apps/web/.next apps/web/.next
WORKDIR /app/apps/web
USER node
EXPOSE 3000
HEALTHCHECK --interval=15s --timeout=5s --start-period=60s --start-interval=2s --retries=3 \
  CMD ["node", "-e", "fetch(`http://127.0.0.1:${process.env.PORT}/api/health`).then((r) => process.exit(r.ok ? 0 : 1), () => process.exit(1))"]
CMD ["node", "--import", "tsx", "server.ts"]

# Baut das Browser-Plugin beim Ausführen, weil die Adresse der Webseite fest hineinkommt.
# /out ist der Ordner apps/extension auf dem Rechner. Das Ergebnis gehört danach dessen Besitzer.
FROM deps AS plugin
COPY tsconfig.base.json ./
COPY packages packages
COPY apps/extension apps/extension
CMD ["sh", "-ec", "npm run build -w apps/extension; mkdir -p /out/.output; rm -rf /out/.output/chrome-mv3; cp -r apps/extension/.output/chrome-mv3 /out/.output/; chown -R \"$(stat -c %u:%g /out)\" /out/.output; echo \"Plugin für $WXT_APP_URL liegt in apps/extension/.output/chrome-mv3\""]
