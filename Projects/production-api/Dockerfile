# syntax=docker/dockerfile:1

# --- 1. the packages ---
FROM node:26-slim AS packages
WORKDIR /app
# Only the package files. As long as they stay the same, Docker skips this slow part.
COPY package.json package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci --no-audit --no-fund

# --- 2. the build ---
FROM packages AS build
COPY tsconfig.json tsconfig.build.json prisma.config.ts ./
COPY prisma ./prisma
COPY src ./src
RUN npx prisma generate && npm run build

# changes the tables, once, before the new version starts
FROM build AS migrate
USER node
CMD ["npx", "prisma", "migrate", "deploy"]

# --- 3. the packages again, without what's only for developing ---
FROM packages AS runtime-packages
# "optional" as well: @prisma/client names the command line tool as an optional companion, and it's 270 MB
RUN npm prune --omit=dev --omit=optional --no-audit --no-fund

# --- 4. what goes out: no compiler, no tests, no TypeScript ---
FROM node:26-slim
ENV NODE_ENV=production
WORKDIR /app
COPY --from=runtime-packages /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY package.json ./
USER node
EXPOSE 4000
# The list form starts node directly, so node gets the stop signal.
CMD ["node", "--enable-source-maps", "dist/server.js"]
