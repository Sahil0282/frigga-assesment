# --- build the React client ---
FROM node:22-alpine AS client
WORKDIR /app
COPY package.json package-lock.json ./
COPY client/package.json client/
COPY server/package.json server/
RUN npm ci --workspace client --include-workspace-root=false
COPY client client
RUN npm run build --workspace client

# --- production image: API + built client ---
FROM node:22-alpine
ENV NODE_ENV=production
WORKDIR /app
COPY package.json package-lock.json ./
COPY server/package.json server/
COPY client/package.json client/
RUN npm ci --workspace server --omit=dev --include-workspace-root=false && npm cache clean --force
COPY server/src server/src
COPY --from=client /app/client/dist client/dist
USER node
EXPOSE 5050
CMD ["node", "server/src/server.js"]
