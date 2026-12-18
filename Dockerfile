# 1. Use Node 20 (Alpine is lightweight and fast)
FROM node:20-alpine

# 2. Set the working directory inside the container
WORKDIR /app

# 3. Install pnpm globally
RUN npm install -g pnpm

# 4. Copy workspace configuration and package.json files first (for caching)
COPY package.json pnpm-lock.yaml* pnpm-workspace.yaml ./
COPY apps/api/package.json ./apps/api/

# 5. Install all dependencies (root + workspace packages)
RUN pnpm install --frozen-lockfile

# 6. Copy the rest of your code
COPY . .

# 7. Build the API specifically
RUN pnpm --filter api build

# 8. Command to start the server
EXPOSE 10000
CMD ["node", "apps/api/dist/main.js"]