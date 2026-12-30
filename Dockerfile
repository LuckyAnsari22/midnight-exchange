# One server, always on, with a disk at /data. See docs/HOSTING.md.
FROM node:22-slim
ENV NODE_ENV=production PORT=8080 DATA_FILE=/data/state.json
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund && npm cache clean --force
COPY . .
RUN mkdir -p /data && chown node:node /data
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s --start-period=15s CMD ["node", "-e", "fetch(`http://127.0.0.1:${process.env.PORT}/health`).then((r) => process.exit(r.ok ? 0 : 1), () => process.exit(1))"]
# Hosts often mount the disk as root, so hand it to the node user, then stop being root. `exec` lets the stop signal reach Node.
CMD ["sh", "-c", "if [ \"$(id -u)\" = 0 ]; then chown -R node:node /data; exec setpriv --reuid=node --regid=node --init-groups node --import tsx src/server.ts; fi; exec node --import tsx src/server.ts"]
