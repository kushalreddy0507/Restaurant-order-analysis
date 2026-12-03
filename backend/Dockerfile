FROM node:20-alpine
WORKDIR /workspace
COPY backend/package.json backend/package-lock.json ./backend/
COPY backend/tsconfig.json ./backend/tsconfig.json
COPY backend/src ./backend/src
COPY prisma ./prisma
COPY lib/management/sample-data.json ./lib/management/sample-data.json
WORKDIR /workspace/backend
RUN npm ci --include=dev && npx prisma generate --schema ../prisma/schema.prisma && npm run build
ENV NODE_ENV=production
EXPOSE 4100
CMD ["sh", "-c", "npx prisma migrate deploy --schema ../prisma/schema.prisma && node dist/server.js"]
