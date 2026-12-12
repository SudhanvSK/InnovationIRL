FROM node:22-slim
WORKDIR /app
COPY package.json package-lock.json ./
COPY packages/core/package.json packages/core/
COPY packages/reports/package.json packages/reports/
COPY packages/seed/package.json packages/seed/
COPY packages/scenarios/package.json packages/scenarios/
COPY apps/server/package.json apps/server/
COPY apps/mobile/package.json apps/mobile/
RUN npm ci --workspace @khata/server --workspace @khata/core --workspace @khata/scenarios --workspace @khata/seed --include-workspace-root --ignore-scripts
COPY packages packages
COPY apps/server apps/server
ENV NODE_ENV=production DATA_DIR=/data PORT=8080
EXPOSE 8080
CMD ["npm", "run", "start", "-w", "@khata/server"]
