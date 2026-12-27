# Pono in one image (spec 059): the console on :3000, the only port exposed, and the API beside it
# on :8787, reached through the console's relay. Migrations run at start, as the tables' owner.
# The secrets arrive through environment variables at start, never through this image.
FROM node:22-bookworm-slim

ENV CI=true COREPACK_ENABLE_DOWNLOAD_PROMPT=0
# The build server's IPv6 route to the npm registry has stalled before: IPv4 first, more retries.
ENV NODE_OPTIONS=--dns-result-order=ipv4first npm_config_fetch_retries=5 npm_config_fetch_retry_mintimeout=20000

# The same for Debian's packages: 10 kB/s over IPv6 on the test server, 27 MB/s over IPv4.
# git: the projects' mirrors. chromium: the pictures of the works. pg_dump 17: the database copies.
RUN echo 'Acquire::ForceIPv4 "true";' > /etc/apt/apt.conf.d/99ipv4 \
 && apt-get update \
 && apt-get install -y --no-install-recommends ca-certificates curl git chromium fonts-liberation \
 && install -d /usr/share/postgresql-common/pgdg \
 && curl -4 -fsSL -o /usr/share/postgresql-common/pgdg/apt.asc https://www.postgresql.org/media/keys/ACCC4CF8.asc \
 && echo "deb [signed-by=/usr/share/postgresql-common/pgdg/apt.asc] https://apt.postgresql.org/pub/repos/apt bookworm-pgdg main" > /etc/apt/sources.list.d/pgdg.list \
 && apt-get update \
 && apt-get install -y --no-install-recommends postgresql-client-17 \
 && rm -rf /var/lib/apt/lists/*

RUN corepack enable
WORKDIR /app
COPY . .
RUN pnpm install --frozen-lockfile
RUN pnpm --filter @pono/web build
RUN install -d -o node -g node /data/mirrors

ENV NODE_ENV=production
ENV PONO_MIRRORS_DIR=/data/mirrors PONO_BROWSER_PATH=/usr/bin/chromium PONO_PG_DUMP_PATH=/usr/lib/postgresql/17/bin/pg_dump
USER node
EXPOSE 3000
# Neither address touches the database: it sleeps when nobody uses Pono.
HEALTHCHECK --interval=30s --timeout=5s --start-period=60s --retries=3 \
  CMD curl -fsS http://127.0.0.1:3000/health && curl -fsS http://127.0.0.1:8787/health || exit 1
CMD ["node", "deploy/start.mjs"]
