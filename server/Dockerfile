# Builds and runs ONLY the relay (server/relay.ts) — it has no dependency
# on the Expo app and is meant to be deployed on its own, to a small
# always-on host (Fly.io, Railway, a $5 VPS). See server/relay.ts's module
# doc for why it's intentionally this small.
#
# Build from the repo root so this can reach package.json/package-lock.json:
#   docker build -f server/Dockerfile -t mergeboard-relay .
#   docker run -p 4444:4444 mergeboard-relay
FROM node:22-slim AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --legacy-peer-deps --ignore-scripts

FROM node:22-slim
WORKDIR /app
ENV NODE_ENV=production
COPY --from=deps /app/node_modules ./node_modules
COPY package.json ./
COPY server/relay.ts ./server/relay.ts

# tsx is a devDependency (it's only needed to run relay.ts's TypeScript
# directly without a build step) — install it standalone in the runtime
# image rather than pulling all devDependencies into the final layer.
RUN npm install --no-save tsx@4 --legacy-peer-deps

EXPOSE 4444
CMD ["npx", "tsx", "server/relay.ts"]
