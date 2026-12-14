FROM oven/bun@sha256:ec06c3b6cea04192ae6770c434f668ca41d343ad19fa6472216c7b48be39c598 AS dependencies

WORKDIR /app
COPY package.json bun.lock ./
RUN bun install --frozen-lockfile --production --ignore-scripts
RUN mkdir /data && chown 10001:10001 /data

# oven/bun:1.4.3-distroless, the Bun version of the dependencies stage.
FROM oven/bun@sha256:1aaa515018b0b37d95dbdebd55d1b7f37ad258a6289ba63e4bc3b9c9e3038697

WORKDIR /app
ENV NODE_ENV=production

COPY --from=dependencies /app/node_modules ./node_modules
COPY --from=dependencies --chown=10001:10001 /data /data
COPY package.json tsconfig.json ./
COPY drizzle ./drizzle
COPY src ./src
# Resolved through the "@ocazbike/billing-documents" path of tsconfig.json.
COPY --from=billing-documents src /packages/billing-documents/src
COPY --from=billing-documents assets /packages/billing-documents/assets
COPY release-entrypoint.ts ./
USER 10001:10001

EXPOSE 3000

ENTRYPOINT ["/usr/local/bin/bun"]
CMD ["run", "src/server.ts"]
