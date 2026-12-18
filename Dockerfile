# 1. Base image
FROM node:20-alpine

# 2. Working directory
WORKDIR /app

# 3. pnpm globally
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