# Image de l'API. Construire depuis la racine du dépôt :
#   docker build -f apps/api/Dockerfile -t covoiturage-api .
FROM node:22-slim AS base
ENV PNPM_HOME=/pnpm PATH=/pnpm:$PATH
RUN corepack enable && apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /repo

FROM base AS build
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json ./
COPY apps/api/package.json apps/api/
COPY apps/admin/package.json apps/admin/
COPY packages packages
RUN pnpm install --frozen-lockfile --filter @covoiturage/api...
COPY apps/api apps/api
RUN pnpm --filter @covoiturage/api prisma:generate && pnpm --filter @covoiturage/api build
RUN pnpm --filter @covoiturage/api deploy --prod --legacy /out && cp -r apps/api/dist apps/api/prisma /out/ \
 && cp -r apps/api/node_modules/.prisma /out/node_modules/.prisma 2>/dev/null || true

FROM base AS runtime
ENV NODE_ENV=production PORT=3000
WORKDIR /app
COPY --from=build /out ./
# La CLI Prisma (devDependency, absente de l'image de production) sert à générer le client et à migrer (prisma migrate deploy).
RUN npm install -g prisma@6.19.3 && prisma generate && useradd --system --uid 10001 app && chown -R app /app
USER app
EXPOSE 3000
HEALTHCHECK --interval=15s --timeout=3s --start-period=30s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+process.env.PORT+'/api/v1/health/live').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "dist/main"]
