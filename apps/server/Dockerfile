# syntax=docker/dockerfile:1
FROM node:22-slim AS build
RUN corepack enable
WORKDIR /repo
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json turbo.json tsconfig.base.json ./
COPY packages ./packages
COPY apps/server ./apps/server
RUN pnpm install --frozen-lockfile --filter @hollowmere/server...
RUN pnpm --filter @hollowmere/server... build
RUN pnpm --filter @hollowmere/server deploy --prod /out && cp -r apps/server/drizzle /out/drizzle

FROM node:22-slim
ENV NODE_ENV=production
# the commit this image was built from, shown by /healthz; the website build waits for it
ARG GIT_SHA
ENV GIT_SHA=$GIT_SHA
WORKDIR /app
COPY --from=build /out ./
USER node
EXPOSE 8080
# exec, so that node itself receives the stop signal and can save before it exits.
CMD ["sh", "-c", "node dist/db/migrate.js && exec node dist/main.js"]
