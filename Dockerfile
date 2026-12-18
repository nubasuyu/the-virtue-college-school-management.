# 1. Use Node 20 (Alpine is lightweight and fast)
FROM node:20-alpine

# 2. Set the working directory inside the container
WORKDIR /app

# 3. Copy package files first (for better caching)
COPY package.json pnpm-lock.yaml* ./

# 4. Install pnpm globally and install dependencies
RUN npm install -g pnpm
RUN pnpm install

# 5. Copy the rest of your code
COPY . .

# 6. Build the API specifically
RUN pnpm --filter api build

# 7. Command to start the server
# Note: We use port 10000 because your logs showed it running there
EXPOSE 10000
CMD ["node", "apps/api/dist/main.js"]