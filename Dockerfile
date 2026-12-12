# syntax=docker/dockerfile:1
# A single image: the Hono server serves the API, the photos (/media) and the Vite build,
# and starts the Python bridge to Garmin Connect when needed.

FROM node:26-bookworm-slim AS base
WORKDIR /app

# ---- deps (dev included, needed for the build) ----
FROM base AS deps
COPY package.json package-lock.json ./
COPY client/package.json client/
COPY server/package.json server/
RUN npm ci

# ---- build client + server ----
FROM base AS builder
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npm run build

# ---- production deps only ----
FROM base AS prod-deps
COPY package.json package-lock.json ./
COPY client/package.json client/
COPY server/package.json server/
RUN npm ci --omit=dev --workspace server

# ---- Garmin: Python bridge to Garmin Connect ----
# garminconnect needs Python >= 3.12, which Debian bookworm does not ship: uv installs
# a standalone Python and the library in /opt, copied as they are into the runner.
FROM base AS garmin
COPY --from=ghcr.io/astral-sh/uv:0.13.14 /uv /usr/local/bin/uv
ENV UV_PYTHON_INSTALL_DIR=/opt/python \
    UV_LINK_MODE=copy
COPY server/garmin/requirements.txt /tmp/requirements.txt
RUN uv venv --python 3.13 /opt/garmin \
    && uv pip install --python /opt/garmin/bin/python --no-cache --compile-bytecode -r /tmp/requirements.txt

# ---- runner ----
FROM base AS runner
ENV NODE_ENV=production \
    PORT=3000 \
    DATA_DIR=/data \
    STATIC_DIR=/app/client/dist \
    GARMIN_PYTHON=/opt/garmin/bin/python
RUN groupadd -r app && useradd -r -g app app \
    && mkdir -p /data && chown -R app:app /data

COPY --from=prod-deps --chown=app:app /app/node_modules ./node_modules
COPY --from=builder --chown=app:app /app/server/dist ./server/dist
COPY --from=builder --chown=app:app /app/server/package.json ./server/package.json
COPY --from=builder --chown=app:app /app/client/dist ./client/dist
COPY --from=garmin /opt/python /opt/python
COPY --from=garmin /opt/garmin /opt/garmin
COPY --chown=app:app server/garmin/bridge.py ./server/garmin/bridge.py

USER app
EXPOSE 3000
VOLUME ["/data"]

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --start-interval=2s --retries=3 \
    CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||3000)+'/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["node", "server/dist/index.js"]
