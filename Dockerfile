# One image with the API and the React pages.
# Alpine version pinned: it must have a pg_dump that matches the Postgres server (17).
FROM node:22-alpine3.25 AS base

# npm says nothing when it cannot download an optional package, so both stages check that theirs work.

# The packages that the API uses. Their install scripts do not run.
FROM base AS dependencies
WORKDIR /app
COPY apps/backend/package.json apps/backend/package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts --no-audit --no-fund && node -e "require('sharp')"

# Builds the React pages.
FROM base AS pages
WORKDIR /app
COPY apps/frontend/package.json apps/frontend/package-lock.json ./
RUN npm ci --ignore-scripts --no-audit --no-fund && node -e "require('esbuild').transformSync('1'); require('rollup')"
COPY apps/frontend ./
RUN npm run build

# What really runs: pg_dump for the Backup button, Tesseract for receipts.
FROM base
# npm and yarn are not needed to run the app and bring their own vulnerable packages.
RUN apk upgrade --no-cache \
  && apk add --no-cache postgresql17-client tesseract-ocr tesseract-ocr-data-eng tesseract-ocr-data-msa \
  && rm -rf /usr/local/lib/node_modules /opt/yarn-* \
    /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack /usr/local/bin/yarn /usr/local/bin/yarnpkg
# One thread for each Tesseract job: the app runs two at once, and more threads only slow each other down.
ENV NODE_ENV=production OMP_THREAD_LIMIT=1
WORKDIR /app
COPY apps/backend/package.json ./
COPY --from=dependencies /app/node_modules node_modules
COPY --from=pages /app/dist public
COPY apps/backend/src src
# The user "node" has number 1000.
USER node
EXPOSE 4004
HEALTHCHECK --interval=15s --timeout=5s --start-period=10s --start-interval=1s \
  CMD wget -qO /dev/null "http://127.0.0.1:${PORT:-4004}/api/health/live" || exit 1
CMD ["node", "src/index.js"]
