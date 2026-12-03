FROM node:24-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY tsconfig.json vite.config.ts index.html ./
COPY public public
COPY scripts scripts
COPY src src
ARG SITE_URL=https://speciarium.julsql.fr
ENV SITE_URL=$SITE_URL
RUN npm run build

FROM nginx:alpine
COPY --from=build /app/dist /usr/share/nginx/html
# Modèle traité par l'entrypoint nginx (envsubst) : seul BACKEND_UPSTREAM est substitué.
COPY nginx.conf /etc/nginx/templates/default.conf.template
ENV BACKEND_UPSTREAM=backend:8000
ENV NGINX_ENVSUBST_FILTER=^BACKEND_UPSTREAM$
EXPOSE 80
