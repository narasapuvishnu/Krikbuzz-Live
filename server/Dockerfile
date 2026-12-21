FROM node:22-alpine AS builder
WORKDIR /app
COPY package*.json ./
COPY shared/package.json shared/
COPY server/package.json server/
RUN npm install --workspace=shared --workspace=server
COPY shared/ shared/
COPY server/ server/
RUN npm run build --workspace=shared && npm run build --workspace=server

FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/shared/dist ./shared/dist
COPY --from=builder /app/shared/package.json ./shared/
COPY --from=builder /app/server/dist ./server/dist
COPY --from=builder /app/server/package.json ./server/
EXPOSE 5000
CMD ["node", "server/dist/index.js"]
