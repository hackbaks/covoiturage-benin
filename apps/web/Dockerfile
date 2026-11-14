# Image du site public et de la PWA (Next.js, sortie « standalone »). Construire depuis la racine :
#   docker build -f apps/web/Dockerfile -t covoiturage-web .
FROM node:22-slim AS base
ENV PNPM_HOME=/pnpm PATH=/pnpm:$PATH
RUN corepack enable
WORKDIR /repo

FROM base AS build
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json ./
COPY apps/web/package.json apps/web/
COPY apps/api/package.json apps/api/
COPY apps/admin/package.json apps/admin/
COPY packages packages
RUN pnpm install --frozen-lockfile --filter @covoiturage/web...
COPY apps/web apps/web
ENV NEXT_TELEMETRY_DISABLED=1 NEXT_OUTPUT=standalone
RUN pnpm --filter @covoiturage/web build

FROM node:22-slim AS runtime
ENV NODE_ENV=production PORT=3002 HOSTNAME=0.0.0.0 NEXT_TELEMETRY_DISABLED=1
WORKDIR /app
COPY --from=build /repo/apps/web/.next/standalone ./
COPY --from=build /repo/apps/web/.next/static ./apps/web/.next/static
# Le mode standalone ne copie ni public/ (icônes, manifeste, service worker) ni les fichiers statiques : sans eux la PWA n'est pas installable.
COPY --from=build /repo/apps/web/public ./apps/web/public
RUN useradd --system --uid 10001 app && chown -R app /app
USER app
EXPOSE 3002
HEALTHCHECK --interval=15s --timeout=3s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+process.env.PORT+'/hors-ligne').then(r=>process.exit(r.status<500?0:1)).catch(()=>process.exit(1))"
CMD ["node", "apps/web/server.js"]
