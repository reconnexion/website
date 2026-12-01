# Site Reconnexion : Astro (pages pré-rendues + serveur Node pour les server islands et /api).
FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY vendor ./vendor
RUN npm ci
COPY . .
# SITE_URL : adresse publique, utilisée pour la connexion GitHub du CMS (cf. src/cms/config.ts).
ARG SITE_URL=https://reconnexion.coop
ENV SITE_URL=$SITE_URL
RUN npm run build

FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production HOST=0.0.0.0 PORT=4321
COPY --from=build /app/package.json /app/package-lock.json ./
COPY --from=build /app/vendor ./vendor
RUN npm ci --omit=dev && npm cache clean --force
COPY --from=build /app/dist ./dist
# Clé de l'agent et porte-données choisi : à monter en volume pour les garder entre deux déploiements.
RUN mkdir data && chown node:node data
EXPOSE 4321
USER node
CMD ["node", "dist/server/entry.mjs"]
