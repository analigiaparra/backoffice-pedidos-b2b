FROM node:20-alpine

WORKDIR /app

# Instalacion de dependencias (capa cacheable)
COPY .npmrc package*.json ./
RUN npm install --omit=dev --no-audit --no-fund

# Copia del codigo
COPY src ./src

ENV NODE_ENV=production
EXPOSE 3001

CMD ["node", "src/index.js"]
