# 1. Base image (Debian-based for Prisma OpenSSL compatibility)
FROM node:20-slim

# 2. Install OpenSSL and CA certificates
RUN apt-get update -y && apt-get install -y openssl ca-certificates && rm -rf /var/lib/apt/lists/*

# 3. Working directory
WORKDIR /app

# 4. pnpm globally
RUN npm install -g pnpm

# 5. Copy the ENTIRE repo
COPY . .

# 6. Install all dependencies
RUN pnpm install --frozen-lockfile

# 7. Generate the Prisma client
RUN pnpm --filter api exec prisma generate

# 8. Build the API
RUN pnpm --filter api build

# 9. Run it — but KEEP THE CONTAINER ALIVE on crash so logs appear
EXPOSE 10000
CMD ["sh", "-c", "node apps/api/dist/main.js; echo '--- APP EXITED, CODE:' $?; sleep 3600"]