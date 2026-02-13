FROM node:22-alpine

WORKDIR /app

COPY package.json package-lock.json* ./
RUN npm ci --production

COPY server.js ./

USER node

EXPOSE 3000

CMD ["node", "server.js"]
