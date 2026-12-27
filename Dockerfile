# Stage 1: Build the React application
FROM node:22-bookworm-slim AS builder

WORKDIR /app

RUN apt-get update \
    && apt-get install -y --no-install-recommends python3 make g++ \
    && rm -rf /var/lib/apt/lists/*

COPY package*.json ./
RUN npm ci

COPY . .
RUN npm run build

# Install production dependencies separately so build tools stay out of the runtime image.
FROM node:22-bookworm-slim AS production-dependencies

WORKDIR /app

RUN apt-get update \
    && apt-get install -y --no-install-recommends python3 make g++ \
    && rm -rf /var/lib/apt/lists/*

COPY package*.json ./
RUN npm ci --omit=dev

# Stage 2: Serve the application and persistent API
FROM node:22-bookworm-slim

WORKDIR /app

ENV NODE_ENV=production
ENV DATA_DIR=/data
ENV PORT=80

COPY package.json ./
COPY --from=production-dependencies /app/node_modules ./node_modules
COPY --from=builder /app/dist ./dist
COPY server ./server

RUN mkdir -p /data && chown node:node /data
USER node

VOLUME ["/data"]
EXPOSE 80

CMD ["node", "server/index.js"]
