# Production image for Voiceform. Builds every workspace, then runs the server
# — which also serves the built admin SPA and the widget bundle from one port.
#
# For local development use docker-compose.yml (hot reload) or `npm run dev`.
# To build/run this image:  docker compose -f docker-compose.prod.yml up -d --build
FROM node:22-slim

WORKDIR /app

# Install with the lockfile first so this layer is cached until deps change.
# NODE_ENV stays unset here so devDependencies (vite, tsc, tsx) are available
# for the build; it's flipped to production below for the runtime.
COPY package.json package-lock.json ./
COPY packages/core/package.json ./packages/core/
COPY packages/widget/package.json ./packages/widget/
COPY apps/server/package.json ./apps/server/
COPY apps/admin/package.json ./apps/admin/
RUN npm ci

# Build core -> widget -> admin -> server (see root "build" script).
COPY . .
RUN npm run build

ENV NODE_ENV=production
EXPOSE 4000
CMD ["node", "apps/server/dist/index.js"]
