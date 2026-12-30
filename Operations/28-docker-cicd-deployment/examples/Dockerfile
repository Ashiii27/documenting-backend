# syntax=docker/dockerfile:1

# --- 1. everything needed to build and test ---
FROM node:26-alpine AS build
WORKDIR /app
# Only the package files first. As long as they don't change, Docker reuses the slow install step.
COPY package*.json ./
RUN if [ -f package-lock.json ]; then npm ci; fi
COPY . .
RUN node --test

# --- 2. only what's needed to run ---
FROM node:26-alpine
ENV NODE_ENV=production
WORKDIR /app
COPY package*.json ./
RUN if [ -f package-lock.json ]; then npm ci --omit=dev; fi
COPY --from=build /app/server.mjs ./
# Not root. If someone breaks in, they get very little.
USER node
EXPOSE 3000
HEALTHCHECK --interval=10s --timeout=2s CMD wget -qO- http://127.0.0.1:3000/live || exit 1
# The list form starts node directly, so node receives the stop signal.
CMD ["node", "server.mjs"]
