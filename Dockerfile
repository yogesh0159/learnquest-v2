# LearnQuest server for Railway (also runs anywhere Docker runs)
FROM node:24-bookworm-slim
ENV NODE_ENV=production
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts --no-audit --no-fund
# exactly the package versions that were tested (backend/package-lock.json); install scripts of packages are not run
COPY backend/package.json backend/package-lock.json ./backend/
RUN npm --prefix backend ci --omit=dev --omit=optional --ignore-scripts --no-audit --no-fund
COPY backend ./backend
COPY frontend ./frontend
EXPOSE 4000
# server.js starts, then gives up administrator rights and continues as the user "node"
CMD ["node", "backend/server.js"]
