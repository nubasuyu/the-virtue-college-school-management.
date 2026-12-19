# 1. Base image
FROM node:20-alpine

# 2. Working directory
WORKDIR /app

# 3. pnpm globally# 1. Base image (Debian-based for Prisma OpenSSL compatibility)
FROM node:20-slim

# 2. Install OpenSSL and CA certificates
RUN apt-get update -y && apt-get install -y openssl ca-certificates && rm -rf /var/lib/apt/lists/*

# 3. Working directory
WORKDIR /app

# 4. pnpm globally
RUN npm install -g pnpm

# 5. Copy the ENTIRE repo first
COPY . .

# 6. Install all dependencies
RUN pnpm install --frozen-lockfile

# 7. Generate the Prisma client
RUN pnpm --filter api exec prisma generate

# 8. Build the API
RUN pnpm --filter api build

# 9. Run it
EXPOSE 10000
CMD ["node", "apps/api/dist/main.js"]
RUN npm install -g pnpm

# 4. Copy the ENTIRE repo first (so pnpm sees the full workspace + matching lockfile)
COPY . .

# 5. Install all dependencies (root + every workspace package)
RUN pnpm install --frozen-lockfile

# 6. Generate the Prisma client (safety net — prevents a runtime "Cannot find module '.prisma/client'" crash)
RUN pnpm --filter api exec prisma generate

# 7. Build the API
RUN pnpm --filter api build

# 8. Run it
EXPOSE 10000
CMD ["node", "apps/api/dist/main.js"]