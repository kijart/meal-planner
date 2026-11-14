# Planner image: deps -> build -> runtime. Node is pinned to a minor version (bump deliberately).
FROM node:24.22-bookworm-slim AS deps
WORKDIR /app
COPY package.json package-lock.json .npmrc ./
RUN npm ci

FROM deps AS build
COPY . .
RUN npm run build

# adapter-node bundles the app but keeps `dependencies` (zod) external, so the runtime stage
# installs production deps only. Scripts are skipped: `prepare` needs the dev-only svelte-kit CLI.
FROM node:24.22-bookworm-slim AS runtime
ENV NODE_ENV=production DATA_DIR=/data PORT=3000
WORKDIR /app
COPY package.json package-lock.json .npmrc ./
RUN npm ci --omit=dev --ignore-scripts && npm cache clean --force
COPY --from=build /app/build ./build
# /data is owned by `node` so a fresh named volume mounted there inherits that owner.
RUN mkdir /data && chown node:node /data
USER node
EXPOSE 3000
# /ajustes/export reads the local database only, so the check does not depend on Mealie.
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
	CMD ["node", "-e", "fetch('http://localhost:3000/ajustes/export').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"]
CMD ["node", "build"]
